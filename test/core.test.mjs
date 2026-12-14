import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  calculateEstateTax,
  calculateGiftTax,
  calculateLvit,
  calculatePropertyTransfer,
  calculateFutureResaleTax,
  CPI_TABLE,
  evaluateIncomeDividendAndOverseasTax,
  evaluateInsurancePolicies,
  TAX_RULES
} from '../packages/core/src/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const fixturesDoc = JSON.parse(fs.readFileSync(path.join(__dirname, 'golden-fixtures.json'), 'utf8'));

test('canonical JSON rule files match runtime module 100%', () => {
  const rulesJson = JSON.parse(
    fs.readFileSync(path.join(repoRoot, 'packages/core/rules/tax-rules-tw.json'), 'utf8')
  );
  const cpiJson = JSON.parse(
    fs.readFileSync(path.join(repoRoot, 'packages/core/rules/cpi-tw.json'), 'utf8')
  );
  assert.deepEqual(TAX_RULES, rulesJson);
  assert.deepEqual(CPI_TABLE, cpiJson);
});

test('static check: zero float literals in financial calculation source modules', () => {
  const coreFiles = ['math.mjs', 'estate-gift.mjs', 'real-estate.mjs', 'insurance.mjs', 'income-amt.mjs'];
  for (const f of coreFiles) {
    const src = fs.readFileSync(path.join(repoRoot, 'packages/core/src', f), 'utf8');
    // Remove single/multi-line comments and string literals before scanning for decimal float literals
    const stripped = src
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '')
      .replace(/'[^']*'/g, "''")
      .replace(/"[^"]*"/g, '""')
      .replace(/`[\s\S]*?`/g, '``');
    const floatMatches = stripped.match(/\b\d+\.\d+\b/g) || [];
    assert.deepEqual(floatMatches, [], `Unexpected float literal in ${f}: ${floatMatches.join(', ')}`);
  }
});

test('House-Land Tax 2.0 uses inclusive statutory holding-period boundaries', () => {
  const expectedRates = new Map([[1, 45], [2, 45], [3, 35], [5, 35], [6, 20], [10, 20], [11, 15]]);
  for (const [years, expectedRate] of expectedRates) {
    const result = calculateFutureResaleTax({
      transferMode: 'gift', futureSalePrice: 30000000, originalAcquiredBefore2016: false,
      heirHoldingYearsBeforeSale: years, assessedTotalAtTransfer: 10000000, resaleCpiPerMille: 1000
    });
    assert.equal(result.appliedRatePct, expectedRate, `holding years ${years}`);
    const expectedTax = new Map([[2, 8865000], [5, 6895000], [10, 3940000]]).get(years);
    if (expectedTax !== undefined) assert.equal(result.resaleTaxPayable, expectedTax, `holding years ${years} tax`);
  }
  const involuntaryAtFive = calculateFutureResaleTax({
    transferMode: 'inheritance', futureSalePrice: 30000000, originalAcquiredBefore2016: false,
    originalHoldingYears: 0, heirHoldingYearsBeforeSale: 5, assessedTotalAtTransfer: 10000000,
    involuntaryMortgageSale: true
  });
  assert.equal(involuntaryAtFive.appliedRatePct, 20);
  assert.equal(involuntaryAtFive.resaleTaxPayable, 3940000);
});

test('Land Tax Act §33 long-holding reductions start strictly after 20/30/40 years', () => {
  const expected = new Map([
    [19, 'general_20_30_40'], [20, 'general_20_30_40'], [21, 'general_20_28_36'],
    [29, 'general_20_28_36'], [30, 'general_20_28_36'], [31, 'general_20_27_34'],
    [39, 'general_20_27_34'], [40, 'general_20_27_34'], [41, 'general_20_26_32']
  ]);
  for (const [years, schedule] of expected) {
    const result = calculateLvit({
      transferMode: 'gift', currentLandAssessedValue: 20000000, priorLandTransferValue: 5000000,
      cpiPerMilleOverride: 1000, holdingYears: years
    });
    assert.equal(result.appliedSchedule, schedule, `holding years ${years}`);
  }
});

test('second-degree sale uses actualPurchasePrice and deducts seller LVIT from House-Land Tax 2.0 gain', () => {
  const result = calculatePropertyTransfer({
    taxYear: 2027, transferMode: 'sale', currentLandAssessedValue: 18000000, buildingAssessedValue: 2000000,
    priorLandTransferValue: 10000000, cpiPerMilleOverride: 1154,
    originalAcquiredBefore2016: false, originalHoldingYears: 8,
    useSelfUseLvitRate: true, actualPurchasePrice: 40000000,
    sellerOriginalPurchasePrice: 20000000, futureSalePrice: 42000000, heirHoldingYearsBeforeSale: 6
  });
  assert.equal(result.lvit.landGainTotal, 6460000);
  assert.equal(result.sellerIncomeTaxPayable, 2648000);
  assert.equal(result.immediateTransferTaxes, result.lvit.lvitPayable + result.deedTaxPayable + 2648000);
});

test('115/9/11 estate tax credit allocation gives gift tax credit to the corresponding donee first', () => {
  const vectors = [
    { actualCashAndLiquid: 30000000, lookbackGiftsToOtherHeirs: 10000000, lookbackGiftTaxPaid: 727000,
      grossTax: 1705000, credit: 727000, payable: 978000,
      estateHeirsTaxShare: 978000, spouseDoneeTaxShare: 0, otherDoneesTaxShare: 0 },
    { actualCashAndLiquid: 80000000, lookbackGiftsToOtherHeirs: 20000000, lookbackGiftTaxPaid: 1727000,
      grossTax: 8747000, credit: 1727000, payable: 7020000,
      estateHeirsTaxShare: 6997600, spouseDoneeTaxShare: 0, otherDoneesTaxShare: 22400 }
  ];
  vectors.push(
    { actualCashAndLiquid: 0, lookbackGiftsToSpouse: 20000000, lookbackGiftsToOtherHeirs: 20000000,
      lookbackGiftTaxPaid: 1000000, expectedSplit: { estateHeirsTaxShare: 0, spouseDoneeTaxShare: 705000, otherDoneesTaxShare: 0 } },
    { actualCashAndLiquid: 0, lookbackGiftsToSpouse: 15000005, lookbackGiftsToOtherHeirs: 15000005,
      lookbackGiftTaxPaid: 0, expectedSplit: { estateHeirsTaxShare: 0, spouseDoneeTaxShare: 352501, otherDoneesTaxShare: 352500 } }
  );
  for (const vector of vectors) {
    const result = calculateEstateTax({ taxYear: 2027, hasSpouse: true, adultChildrenCount: 2, ...vector });
    if (vector.expectedSplit) {
      assert.deepEqual(result.taxpayerSplit, vector.expectedSplit);
      assert.ok(Object.values(result.taxpayerSplit).every((value) => value >= 0));
      assert.equal(Object.values(result.taxpayerSplit).reduce((sum, value) => sum + value, 0), result.totalEstateTaxPayable);
      assert.ok(result.warnings.some((warning) => warning.code === 'LOOKBACK_CREDIT_ALLOCATION_REVIEW' && warning.severity === 'info'));
      for (const text of [...result.warnings.flatMap((warning) => [warning.law ?? '', warning.message ?? '']), ...result.citations]) {
        assert.doesNotMatch(text, /\?\?\?|\uFFFD/, 'warning/citation text must not contain replacement or question-mark corruption');
      }
      continue;
    }
    assert.equal(result.grossEstateTaxBeforeCredit, vector.grossTax);
    assert.equal(result.lookbackTaxCreditApplied, vector.credit);
    assert.equal(result.totalEstateTaxPayable, vector.payable);
    assert.deepEqual(result.taxpayerSplit, {
      estateHeirsTaxShare: vector.estateHeirsTaxShare,
      spouseDoneeTaxShare: vector.spouseDoneeTaxShare,
      otherDoneesTaxShare: vector.otherDoneesTaxShare
    });
    assert.equal(Object.values(result.taxpayerSplit).reduce((sum, value) => sum + value, 0), result.totalEstateTaxPayable);
    assert.ok(result.warnings.some((warning) => warning.code === 'LOOKBACK_CREDIT_ALLOCATION_REVIEW' && warning.severity === 'info'));
    for (const text of [...result.warnings.flatMap((warning) => [warning.law ?? '', warning.message ?? '']), ...result.citations]) {
      assert.doesNotMatch(text, /\?\?\?|\uFFFD/, 'warning/citation text must not contain replacement or question-mark corruption');
    }
  }
});

test('high-risk insurance AMT output presents mutually exclusive estate reclassification alternative', () => {
  const fixture = fixturesDoc.fixtures.find((f) => f.id === 'I03_insurance_substantive_8_patterns_high_risk');
  const result = evaluateInsurancePolicies(fixture.input);
  assert.equal(result.amtSummary.highRiskRecharacterizationAlternative.mutuallyExclusiveWithPrimaryScenario, true);
  assert.ok(result.amtSummary.highRiskRecharacterizationAlternative.additionalAmtPayable <= result.amtSummary.additionalAmtPayable);
  assert.ok(result.estateInclusionRiskBySubstantiveTaxation > 0);
});

for (const fx of fixturesDoc.fixtures) {
  test(`Golden Fixture ${fx.id}`, () => {
    const exp = fx.expected;
    if (fx.kind === 'gift') {
      const res = calculateGiftTax(fx.input);
      if (exp.giftExemption !== undefined) assert.equal(res.giftExemption, exp.giftExemption);
      if (exp.exclusionsTotal !== undefined) assert.equal(res.exclusionsTotal, exp.exclusionsTotal);
      if (exp.deductibleTransferTaxes !== undefined) assert.equal(res.deductibleTransferTaxes, exp.deductibleTransferTaxes);
      if (exp.taxableGiftNet !== undefined) assert.equal(res.taxableGiftNet, exp.taxableGiftNet);
      if (exp.giftTaxPayable !== undefined) assert.equal(res.giftTaxPayable, exp.giftTaxPayable);
      if (exp.marginalRatePct !== undefined) assert.equal(res.marginalRatePct, exp.marginalRatePct);
      if (exp.warningCode) {
        assert.ok(res.warnings.some((w) => w.code === exp.warningCode), `Missing warning ${exp.warningCode}`);
      }
    } else if (fx.kind === 'estate') {
      const res = calculateEstateTax(fx.input);
      if (exp.exemption !== undefined) assert.equal(res.exemption, exp.exemption);
      if (exp.effectiveCashAndLiquid !== undefined) assert.equal(res.effectiveCashAndLiquid, exp.effectiveCashAndLiquid);
      if (exp.grossEstateTotal !== undefined) assert.equal(res.grossEstateTotal, exp.grossEstateTotal);
      if (exp.linealDescendantDeduction !== undefined) assert.equal(res.deductions.linealDescendant, exp.linealDescendantDeduction);
      if (exp.spouseDeduction !== undefined) assert.equal(res.deductions.spouse, exp.spouseDeduction);
      if (exp.spousalClaim !== undefined) assert.equal(res.deductions.spousalClaim, exp.spousalClaim);
      if (exp.statutorySpousalClaimMax !== undefined) assert.equal(res.spousalClaimDetail.statutoryMax, exp.statutorySpousalClaimMax);
      if (exp.cappedByAntiAbuse !== undefined) assert.equal(res.spousalClaimDetail.cappedByAntiAbuse, exp.cappedByAntiAbuse);
      if (exp.taxableEstateNet !== undefined) assert.equal(res.taxableEstateNet, exp.taxableEstateNet);
      if (exp.marginalRatePct !== undefined) assert.equal(res.marginalRatePct, exp.marginalRatePct);
      if (exp.grossEstateTaxBeforeCredit !== undefined) assert.equal(res.grossEstateTaxBeforeCredit, exp.grossEstateTaxBeforeCredit);
      if (exp.lookbackTaxCreditApplied !== undefined) assert.equal(res.lookbackTaxCreditApplied, exp.lookbackTaxCreditApplied);
      if (exp.totalEstateTaxPayable !== undefined) assert.equal(res.totalEstateTaxPayable, exp.totalEstateTaxPayable);
      if (exp.spouseDoneeTaxShare !== undefined) assert.equal(res.taxpayerSplit.spouseDoneeTaxShare, exp.spouseDoneeTaxShare);
      if (exp.otherDoneesTaxShare !== undefined) assert.equal(res.taxpayerSplit.otherDoneesTaxShare, exp.otherDoneesTaxShare);
      if (exp.estateHeirsTaxShare !== undefined) assert.equal(res.taxpayerSplit.estateHeirsTaxShare, exp.estateHeirsTaxShare);
      if (exp.cashTaxShortfall !== undefined) assert.equal(res.cashTaxShortfall, exp.cashTaxShortfall);
      if (exp.warningCode) {
        assert.ok(res.warnings.some((w) => w.code === exp.warningCode), `Missing warning ${exp.warningCode}`);
      }
    } else if (fx.kind === 'lvit') {
      const res = calculateLvit(fx.input);
      if (exp.cpiPerMille !== undefined) assert.equal(res.cpiPerMille, exp.cpiPerMille);
      if (exp.adjustedPriorValue !== undefined) assert.equal(res.adjustedPriorValue, exp.adjustedPriorValue);
      if (exp.landGainTotal !== undefined) assert.equal(res.landGainTotal, exp.landGainTotal);
      if (exp.lvitPayable !== undefined) assert.equal(res.lvitPayable, exp.lvitPayable);
      if (exp.appliedSchedule !== undefined) assert.equal(res.appliedSchedule, exp.appliedSchedule);
      if (exp.warningCode) {
        assert.ok(res.warnings.some((w) => w.code === exp.warningCode), `Missing warning ${exp.warningCode}`);
      }
    } else if (fx.kind === 'property') {
      const res = calculatePropertyTransfer(fx.input);
      if (exp.lvitPayable !== undefined) assert.equal(res.lvit.lvitPayable, exp.lvitPayable);
      if (exp.deedTaxPayable !== undefined) assert.equal(res.deedTaxPayable, exp.deedTaxPayable);
      if (exp.giftTaxPayable !== undefined) assert.equal(res.giftTaxPayable, exp.giftTaxPayable);
      if (exp.ruling11004529190Deduction !== undefined) assert.equal(res.resale.ruling11004529190Deduction, exp.ruling11004529190Deduction);
      if (exp.ruling10904601200ExtraBurden !== undefined) assert.equal(res.resale.ruling10904601200ExtraBurden, exp.ruling10904601200ExtraBurden);
      if (exp.resaleRegime !== undefined) assert.equal(res.resale.regime, exp.resaleRegime);
      if (exp.effectiveHoldingYears !== undefined) assert.equal(res.resale.effectiveHoldingYears, exp.effectiveHoldingYears);
      if (exp.appliedRatePct !== undefined) assert.equal(res.resale.appliedRatePct, exp.appliedRatePct);
      if (exp.resaleTaxPayable !== undefined) assert.equal(res.resale.resaleTaxPayable, exp.resaleTaxPayable);
      if (exp.propertyLifecycleTaxes !== undefined) assert.equal(res.propertyLifecycleTaxes, exp.propertyLifecycleTaxes);
      if (exp.warningCode) {
        assert.ok(res.warnings.some((w) => w.code === exp.warningCode), `Missing warning ${exp.warningCode}`);
      }
    } else if (fx.kind === 'insurance') {
      const res = evaluateInsurancePolicies(fx.input);
      if (exp.excessDeathBenefitForAmt !== undefined) assert.equal(res.amtSummary.excessDeathBenefitForAmt, exp.excessDeathBenefitForAmt);
      if (exp.basicTaxAmount !== undefined) assert.equal(res.amtSummary.basicTaxAmount, exp.basicTaxAmount);
      if (exp.additionalAmtPayable !== undefined) assert.equal(res.amtSummary.additionalAmtPayable, exp.additionalAmtPayable);
      if (exp.estateInclusionRiskBySubstantiveTaxation !== undefined) {
        assert.equal(res.estateInclusionRiskBySubstantiveTaxation, exp.estateInclusionRiskBySubstantiveTaxation);
      }
      if (exp.triggeredCount !== undefined) assert.equal(res.policyReports[0].triggeredCount, exp.triggeredCount);
      if (exp.substantiveRiskLevel !== undefined) assert.equal(res.policyReports[0].substantiveRiskLevel, exp.substantiveRiskLevel);
    } else if (fx.kind === 'income') {
      const res = evaluateIncomeDividendAndOverseasTax(fx.input);
      if (exp.optimalDividendMode !== undefined) assert.equal(res.optimalDividendMode, exp.optimalDividendMode);
      if (exp.mergedTotalTax !== undefined) assert.equal(res.mergedOption.totalTax, exp.mergedTotalTax);
      if (exp.separateTotalTax !== undefined) assert.equal(res.separateOption.totalTax, exp.separateTotalTax);
      if (exp.dividendModeSaving !== undefined) assert.equal(res.dividendModeSaving, exp.dividendModeSaving);
      if (exp.nhiPayable !== undefined) assert.equal(res.nhiSummary.nhiPayable, exp.nhiPayable);
      if (exp.overseasIncludedInAmt !== undefined) assert.equal(res.overseasSummary.includedInAmt, exp.overseasIncludedInAmt);
      if (exp.optimalAdditionalAmt !== undefined) assert.equal(res.optimalAdditionalAmt, exp.optimalAdditionalAmt);
      if (exp.annualOverseasAmtSaving !== undefined) assert.equal(res.overseasSummary.annualOverseasAmtSaving, exp.annualOverseasAmtSaving);
      if (exp.usSitusAtRisk !== undefined) assert.equal(res.usSitusAudit.atRisk, exp.usSitusAtRisk);
      if (exp.estimatedUsEstateTaxUsd !== undefined) assert.equal(res.usSitusAudit.estimatedUsEstateTaxUsd, exp.estimatedUsEstateTaxUsd);
      if (exp.estimatedUsEstateTaxTwd !== undefined) assert.equal(res.usSitusAudit.estimatedUsEstateTaxTwd, exp.estimatedUsEstateTaxTwd);
      if (exp.totalStockGifted !== undefined) assert.equal(res.crossGenDividendArbitrage.totalStockGifted, exp.totalStockGifted);
      if (exp.warningCode) {
        assert.ok(res.warnings.some((w) => w.code === exp.warningCode), `Missing warning ${exp.warningCode}`);
      }
    } else {
      assert.fail(`Unknown fixture kind: ${fx.kind}`);
    }
  });
}

test('Mr. Wang 65M cross-generational verification: Fair Baseline A1 vs Bad Gift Trap (donor gift tax cash deduction exact)', () => {
  const a1Gen1 = calculateEstateTax(fixturesDoc.fixtures.find((f) => f.id === 'E09_estate_wang_fair_baseline_A1_gen1').input);
  const a1Gen2 = calculateEstateTax(fixturesDoc.fixtures.find((f) => f.id === 'E10_estate_wang_fair_baseline_A1_gen2').input);
  const a1Prop = calculatePropertyTransfer(fixturesDoc.fixtures.find((f) => f.id === 'R11_property_wang_inheritance_old_regime').input);
  const fairBaselineTotal = a1Gen1.totalEstateTaxPayable + a1Gen2.totalEstateTaxPayable + a1Prop.propertyLifecycleTaxes;
  assert.equal(fairBaselineTotal, 3963000);

  const badProp = calculatePropertyTransfer(fixturesDoc.fixtures.find((f) => f.id === 'R10_property_wang_gift_full_lifecycle_11004529190').input);
  const badGen1 = calculateEstateTax({
    taxYear: 2027,
    actualCashAndLiquid: 45000000,
    donorGiftTaxAlreadyPaid: badProp.giftTaxPayable,
    hasSpouse: true,
    adultChildrenCount: 2,
    exerciseSpousalClaim: true,
    spouseMaritalNetAssets: 12000000
  });
  const badGen2 = calculateEstateTax({
    taxYear: 2027,
    actualCashAndLiquid: 12000000 + badGen1.deductions.spousalClaim,
    hasSpouse: false,
    adultChildrenCount: 2
  });
  const badTrapTotal = badProp.propertyLifecycleTaxes + badGen1.totalEstateTaxPayable + badGen2.totalEstateTaxPayable;
  assert.equal(badTrapTotal, 12303860);
  assert.equal(badTrapTotal - fairBaselineTotal, 8340860);
});

test('CLI subprocess execution: rules + estate JSON roundtrip', () => {
  const cliPath = path.join(repoRoot, 'bin/heirroute.mjs');
  const rulesOut = execFileSync(process.execPath, [cliPath, 'rules', '--year', '2027', '--json'], { encoding: 'utf8' });
  const parsedRules = JSON.parse(rulesOut);
  assert.equal(parsedRules.rules.estateExemption, 14920000);
  assert.equal(parsedRules.rules.giftExemption, 2730000);

  const tmpFile = path.join(os.tmpdir(), `heirroute-cli-test-${Date.now()}.json`);
  fs.writeFileSync(
    tmpFile,
    JSON.stringify({
      taxYear: 2027,
      actualCashAndLiquid: 45000000,
      actualRealEstateTaxValue: 20000000,
      hasSpouse: true,
      adultChildrenCount: 2,
      exerciseSpousalClaim: true,
      spouseMaritalNetAssets: 12000000
    }),
    'utf8'
  );
  try {
    const estateOut = execFileSync(process.execPath, [cliPath, 'estate', '--input', tmpFile, '--json'], { encoding: 'utf8' });
    const parsedEstate = JSON.parse(estateOut);
    assert.equal(parsedEstate.totalEstateTaxPayable, 1555000);
  } finally {
    fs.unlinkSync(tmpFile);
  }
});
