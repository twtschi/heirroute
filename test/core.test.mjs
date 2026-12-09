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
