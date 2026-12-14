import { percentOf, requireNonNegInt } from './math.mjs';
import { resolveTaxYear, TAX_RULES } from './rules.mjs';

/**
 * Evaluate life insurance policies under:
 * - Estate & Gift Tax Act §16(9) & Insurance Act §112
 * - Income Basic Tax Act (AMT) §12 I(2) & §13 (37.4M death benefit / 7.5M basic income / 20%)
 * - IRS 8 Substantive Taxation Patterns (實質課稅八大態樣) red-flag scanner
 * - Mutual exclusion: if flagged & recharacterized as estate under substantive taxation,
 *   the benefit enters estate tax rather than double-counting in AMT.
 *
 * @param {{
 *   taxYear?: number|string,
 *   otherBasicIncome?: number,
 *   regularIncomeTax?: number,
 *   totalAssetsForRatioCheck?: number,
 *   policies: Array<{
 *     name?: string,
 *     contractAfter2006?: boolean,
 *     proposerSameAsBeneficiary?: boolean,
 *     hasDesignatedBeneficiary?: boolean,
 *     isDeathBenefit?: boolean,
 *     payoutAmount: number,
 *     totalPremiumPaid: number,
 *     insuredAgeAtPurchase: number,
 *     isLumpSum?: boolean,
 *     yearsFromPurchaseToDeath?: number|null,
 *     policiesBoughtWithin3YearsCount?: number,
 *     diagnosedSevereIllnessAtPurchase?: boolean,
 *     fundedByDebt?: boolean
 *   }>
 * }} input
 */
export function evaluateInsurancePolicies(input) {
  const { adYear, rules } = resolveTaxYear(input.taxYear ?? 2027);
  const otherBasicIncome = requireNonNegInt(input.otherBasicIncome ?? 0, 'otherBasicIncome');
  const regularIncomeTax = requireNonNegInt(input.regularIncomeTax ?? 0, 'regularIncomeTax');
  const totalAssetsForRatioCheck = requireNonNegInt(input.totalAssetsForRatioCheck ?? 0, 'totalAssetsForRatioCheck');
  const policies = Array.isArray(input.policies) ? input.policies : [];

  const patternMap = new Map(TAX_RULES.insuranceSubstantivePatterns.map((p) => [p.code, p]));
  const policyReports = [];

  let totalDeathBenefitEligibleForAmt = 0;
  let totalDeathBenefitEligibleForAmtExcludingHighRisk = 0;
  let totalNonDeathBenefitForAmt = 0;
  let estateInclusionByNoBeneficiary = 0;
  let estateInclusionRiskBySubstantiveTaxation = 0;

  for (const pol of policies) {
    const payout = requireNonNegInt(pol.payoutAmount ?? 0, 'payoutAmount');
    const premium = requireNonNegInt(pol.totalPremiumPaid ?? 0, 'totalPremiumPaid');
    const age = requireNonNegInt(pol.insuredAgeAtPurchase ?? 0, 'insuredAgeAtPurchase');
    const isDeathBenefit = pol.isDeathBenefit !== false;
    const contractAfter2006 = pol.contractAfter2006 !== false;
    const hasDesignatedBeneficiary = pol.hasDesignatedBeneficiary !== false;
    const proposerSameAsBeneficiary = Boolean(pol.proposerSameAsBeneficiary);

    const triggeredFlags = [];
    const addFlag = (code) => {
      const def = patternMap.get(code);
      if (def) triggeredFlags.push(def);
    };

    if (age >= 70) addFlag('ELDERLY_INSURED');
    if (pol.isLumpSum) addFlag('LUMP_SUM_PREMIUM');
    if (
      pol.yearsFromPurchaseToDeath !== undefined &&
      pol.yearsFromPurchaseToDeath !== null &&
      pol.yearsFromPurchaseToDeath <= 3
    ) {
      addFlag('SHORT_TERM_DEATH');
    }
    if ((pol.policiesBoughtWithin3YearsCount ?? 1) >= 3) addFlag('INTENSIVE_POLICIES');
    if (pol.diagnosedSevereIllnessAtPurchase) addFlag('ILLNESS_INSURED');
    if (
      payout >= 30000000 ||
      (totalAssetsForRatioCheck > 0 && payout * 2 >= totalAssetsForRatioCheck && payout >= 10000000)
    ) {
      addFlag('HUGE_COVERAGE');
    }
    if (pol.fundedByDebt) addFlag('DEBT_FUNDED');
    if (payout > 0 && premium * 100 >= payout * 95) addFlag('PREMIUM_GE_BENEFIT');

    const substantiveRiskLevel =
      triggeredFlags.length >= 3
        ? 'high'
        : triggeredFlags.length >= 1
          ? 'medium'
          : 'low';

    if (!hasDesignatedBeneficiary && isDeathBenefit) {
      estateInclusionByNoBeneficiary += payout;
    } else if (substantiveRiskLevel === 'high' && isDeathBenefit) {
      estateInclusionRiskBySubstantiveTaxation += payout;
    }

    // AMT inclusion (when NOT taxed as estate and proposer != beneficiary and contract >= 2006-01-01)
    let amtDeathPart = 0;
    let amtNonDeathPart = 0;
    if (contractAfter2006 && !proposerSameAsBeneficiary && hasDesignatedBeneficiary) {
      if (isDeathBenefit) {
        amtDeathPart = payout;
        totalDeathBenefitEligibleForAmt += payout;
        if (substantiveRiskLevel !== 'high') totalDeathBenefitEligibleForAmtExcludingHighRisk += payout;
      } else {
        amtNonDeathPart = payout;
        totalNonDeathBenefitForAmt += payout;
      }
    }

    policyReports.push({
      name: pol.name || '未命名保單',
      payoutAmount: payout,
      totalPremiumPaid: premium,
      isDeathBenefit,
      hasDesignatedBeneficiary,
      proposerSameAsBeneficiary,
      triggeredFlags,
      triggeredCount: triggeredFlags.length,
      substantiveRiskLevel,
      amtDeathPart,
      amtNonDeathPart
    });
  }

  // Compliant AMT calculation (assuming policies are NOT recharacterized as estate)
  const excessDeathBenefitForAmt = Math.max(
    0,
    totalDeathBenefitEligibleForAmt - rules.amt.deathBenefitExclusion
  );
  const basicIncomeTotal = otherBasicIncome + excessDeathBenefitForAmt + totalNonDeathBenefitForAmt;
  const taxableBasicIncome = Math.max(0, basicIncomeTotal - rules.amt.basicIncomeExemption);
  const basicTaxAmount = percentOf(taxableBasicIncome, rules.amt.ratePct);
  const additionalAmtPayable = Math.max(0, basicTaxAmount - regularIncomeTax);

  // Mutually exclusive alternative: high-risk death benefits are recharacterized as estate assets,
  // so they are removed from AMT for this scenario rather than double-counted.
  const alternativeExcessDeathBenefitForAmt = Math.max(
    0,
    totalDeathBenefitEligibleForAmtExcludingHighRisk - rules.amt.deathBenefitExclusion
  );
  const alternativeBasicIncomeTotal = otherBasicIncome + alternativeExcessDeathBenefitForAmt + totalNonDeathBenefitForAmt;
  const alternativeTaxableBasicIncome = Math.max(0, alternativeBasicIncomeTotal - rules.amt.basicIncomeExemption);
  const alternativeBasicTaxAmount = percentOf(alternativeTaxableBasicIncome, rules.amt.ratePct);
  const alternativeAdditionalAmtPayable = Math.max(0, alternativeBasicTaxAmount - regularIncomeTax);

  const citations = [
    '遺產及贈與稅法 §16(9)、保險法 §112（指定受益人之人壽保險身故給付原則不計入遺產總額）',
    `所得基本稅額條例 §12 I(2)、§13（${adYear} / 民國 ${rules.rocYear} 年死亡給付免計入 NT$${rules.amt.deathBenefitExclusion.toLocaleString('en-US')}、個人基本所得額免稅額 NT$${rules.amt.basicIncomeExemption.toLocaleString('en-US')}、稅率 20%）`,
    '財政部國稅局實質課稅八大態樣審查原則（遭實質課稅併入遺產者，不重複計入基本所得額）'
  ];

  return {
    adYear,
    rocYear: rules.rocYear,
    policyReports,
    estateInclusionByNoBeneficiary,
    estateInclusionRiskBySubstantiveTaxation,
    amtSummary: {
      deathBenefitExclusion: rules.amt.deathBenefitExclusion,
      basicIncomeExemption: rules.amt.basicIncomeExemption,
      totalDeathBenefitEligibleForAmt,
      excessDeathBenefitForAmt,
      totalNonDeathBenefitForAmt,
      basicIncomeTotal,
      taxableBasicIncome,
      basicTaxAmount,
      additionalAmtPayable,
      highRiskRecharacterizationAlternative: {
        mutuallyExclusiveWithPrimaryScenario: true,
        totalDeathBenefitEligibleForAmt: totalDeathBenefitEligibleForAmtExcludingHighRisk,
        excessDeathBenefitForAmt: alternativeExcessDeathBenefitForAmt,
        basicIncomeTotal: alternativeBasicIncomeTotal,
        taxableBasicIncome: alternativeTaxableBasicIncome,
        basicTaxAmount: alternativeBasicTaxAmount,
        additionalAmtPayable: alternativeAdditionalAmtPayable
      }
    },
    citations
  };
}
