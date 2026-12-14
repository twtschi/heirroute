import {
  divFloor,
  mulDivRound,
  percentOf,
  requireNonNegInt
} from './math.mjs';
import { resolveTaxYear, TAX_RULES } from './rules.mjs';

/**
 * Evaluate progressive tax schedule with exact integer TWD arithmetic.
 * @param {number} taxableNet
 * @param {Array<{upTo: number|null, ratePct: number, progressiveDiff: number}>} brackets
 */
export function computeProgressiveTax(taxableNet, brackets) {
  const net = requireNonNegInt(taxableNet, 'taxableNet');
  if (net === 0) {
    return { tax: 0, marginalRatePct: 0, progressiveDiff: 0 };
  }
  for (const b of brackets) {
    if (b.upTo === null || net <= b.upTo) {
      const tax = Math.max(0, percentOf(net, b.ratePct) - b.progressiveDiff);
      return { tax, marginalRatePct: b.ratePct, progressiveDiff: b.progressiveDiff };
    }
  }
  const last = brackets[brackets.length - 1];
  return {
    tax: Math.max(0, percentOf(net, last.ratePct) - last.progressiveDiff),
    marginalRatePct: last.ratePct,
    progressiveDiff: last.progressiveDiff
  };
}

/**
 * Compute Civil Code §1144 statutory shares and §1223 forced heirship (特留分)
 * for spouse + lineal descendants (or parents if no descendants).
 * @param {{
 *   distributableEstate: number,
 *   hasSpouse: boolean,
 *   spouseRenounced?: boolean,
 *   childrenCount: number,
 *   parentsCount?: number,
 *   plannedSpouseInheritance?: number,
 *   plannedChildrenInheritance?: number[]
 * }} input
 */
export function evaluateForcedHeirship(input) {
  const estate = requireNonNegInt(input.distributableEstate ?? 0, 'distributableEstate');
  const hasSpouse = Boolean(input.hasSpouse) && !Boolean(input.spouseRenounced);
  const childrenCount = requireNonNegInt(input.childrenCount ?? 0, 'childrenCount');
  const parentsCount = requireNonNegInt(input.parentsCount ?? 0, 'parentsCount');
  const alerts = [];

  if (estate === 0) {
    return {
      distributableEstate: 0,
      spouseStatutoryShare: 0,
      spouseForcedShare: 0,
      perChildStatutoryShare: 0,
      perChildForcedShare: 0,
      alerts
    };
  }

  let spouseStatutoryShare = 0;
  let spouseForcedShare = 0;
  let perChildStatutoryShare = 0;
  let perChildForcedShare = 0;

  if (childrenCount > 0) {
    const totalHeirs = childrenCount + (hasSpouse ? 1 : 0);
    const each = divFloor(estate, totalHeirs);
    if (hasSpouse) {
      spouseStatutoryShare = each;
      spouseForcedShare = divFloor(spouseStatutoryShare, 2);
    }
    perChildStatutoryShare = each;
    perChildForcedShare = divFloor(perChildStatutoryShare, 2);
  } else if (parentsCount > 0) {
    if (hasSpouse) {
      spouseStatutoryShare = divFloor(estate, 2);
      spouseForcedShare = divFloor(spouseStatutoryShare, 2);
    }
  } else if (hasSpouse) {
    spouseStatutoryShare = estate;
    spouseForcedShare = divFloor(spouseStatutoryShare, 2);
  }

  if (hasSpouse && input.plannedSpouseInheritance !== undefined) {
    const planned = requireNonNegInt(input.plannedSpouseInheritance, 'plannedSpouseInheritance');
    if (planned < spouseForcedShare) {
      alerts.push({
        code: 'CIVIL_CODE_1223_SPOUSE_FORCED_SHARE',
        severity: 'warning',
        law: '民法 §1144、§1223',
        message: `規劃配偶繼承其餘遺產 NT$${planned.toLocaleString('en-US')} 低於配偶特留分 NT$${spouseForcedShare.toLocaleString('en-US')}；此安排須全體繼承人合意簽署「遺產分割協議書」始能成立，切勿誤用「拋棄繼承」（否則立刻喪失 NT$5,530,000 配偶扣除額），若未合意將面臨特留分扣減訴訟。`
      });
    }
  }

  if (childrenCount > 0 && Array.isArray(input.plannedChildrenInheritance)) {
    input.plannedChildrenInheritance.forEach((amt, idx) => {
      const planned = requireNonNegInt(amt, `plannedChildrenInheritance[${idx}]`);
      if (planned < perChildForcedShare) {
        alerts.push({
          code: 'CIVIL_CODE_1223_CHILD_FORCED_SHARE',
          severity: 'warning',
          law: '民法 §1144、§1223',
          message: `第 ${idx + 1} 位子女規劃繼承金額 NT$${planned.toLocaleString('en-US')} 低於法定特留分 NT$${perChildForcedShare.toLocaleString('en-US')}，須全體繼承人協議同意，否則可能引發特留分扣減爭議。`
        });
      }
    });
  }

  return {
    distributableEstate: estate,
    spouseStatutoryShare,
    spouseForcedShare,
    perChildStatutoryShare,
    perChildForcedShare,
    alerts
  };
}

/**
 * Compute single-year Taiwan Gift Tax (贈與稅) with exact integer TWD arithmetic.
 * Supports ROC 114/115 (244萬) & ROC 116+ (273萬), marriage gift exclusion (§20 I(7)),
 * spouse exclusion (§20 I(6)), agricultural/public facility land exclusions,
 * and Enforcement Rule §19 donee self-funded LVIT/deed-tax deduction.
 *
 * @param {{
 *   taxYear?: number|string,
 *   grossGift: number,
 *   isSpouseGift?: boolean,
 *   isMarriageGift?: boolean,
 *   agriLandValue?: number,
 *   publicFacilityLandValue?: number,
 *   doneePaidTransferTaxes?: number,
 *   doneePaidOwnFundsVerified?: boolean,
 *   priorTaxableGiftsSameYear?: number,
 *   priorGiftTaxPaidSameYear?: number
 * }} input
 */
export function calculateGiftTax(input) {
  const { adYear, effectiveRuleYear, rules } = resolveTaxYear(input.taxYear ?? 2027);
  const grossGift = requireNonNegInt(input.grossGift ?? 0, 'grossGift');
  const agriLandValue = requireNonNegInt(input.agriLandValue ?? 0, 'agriLandValue');
  const publicFacilityLandValue = requireNonNegInt(input.publicFacilityLandValue ?? 0, 'publicFacilityLandValue');
  const doneePaidTransferTaxes = requireNonNegInt(input.doneePaidTransferTaxes ?? 0, 'doneePaidTransferTaxes');
  const doneePaidOwnFundsVerified = input.doneePaidOwnFundsVerified !== false;
  const priorTaxableGiftsSameYear = requireNonNegInt(input.priorTaxableGiftsSameYear ?? 0, 'priorTaxableGiftsSameYear');
  const priorGiftTaxPaidSameYear = requireNonNegInt(input.priorGiftTaxPaidSameYear ?? 0, 'priorGiftTaxPaidSameYear');

  const warnings = [];
  const citations = [
    `遺產及贈與稅法 §19、§22（${effectiveRuleYear} / 民國 ${rules.rocYear} 年免稅額 NT$${rules.giftExemption.toLocaleString('en-US')}）`
  ];

  if (input.isSpouseGift) {
    citations.push('遺產及贈與稅法 §20 I(6)（配偶相互贈與不計入贈與總額）');
    warnings.push({
      code: 'SPOUSE_GIFT_LOOKBACK_REMINDER',
      severity: 'info',
      law: '遺產及贈與稅法 §15、115/9/11 修正 §17-1',
      message: '配偶相互贈與免課贈與稅；惟若贈與人於 2 年內身故，該筆財產仍併入遺產總額課稅，且依 115/9/11 修法 §17-1 不得充當給付配偶剩餘財產差額之財產。'
    });
    return {
      adYear,
      rocYear: rules.rocYear,
      grossGift,
      exclusionsTotal: grossGift,
      deductibleTransferTaxes: 0,
      giftExemption: rules.giftExemption,
      taxableGiftNet: 0,
      giftTaxPayable: 0,
      marginalRatePct: 0,
      warnings,
      citations
    };
  }

  let exclusionsTotal = 0;
  if (input.isMarriageGift) {
    const marriageExcl = Math.min(grossGift, rules.marriageGiftExclusion);
    exclusionsTotal += marriageExcl;
    citations.push('遺產及贈與稅法 §20 I(7)（子女婚嫁贈與父母各不計入 100 萬元，須於結婚登記前後 6 個月內）');
  }
  if (agriLandValue > 0) {
    exclusionsTotal += agriLandValue;
    citations.push('遺產及贈與稅法 §20 I(5)（作農業使用之農業用地贈與民法 §1138 所定繼承人免課贈與稅）');
    warnings.push({
      code: 'AGRI_LAND_5Y_LOCK',
      severity: 'warning',
      law: '遺產及贈與稅法 §20 I(5)',
      message: '農業用地農用免贈與稅須受國稅局列管 5 年；5 年內未繼續作農業使用或移轉他人將追繳贈與稅。'
    });
  }
  if (publicFacilityLandValue > 0) {
    exclusionsTotal += publicFacilityLandValue;
    citations.push('都市計畫法 §50-1（公共設施保留地贈與配偶或直系血親免徵贈與稅）');
  }

  let deductibleTransferTaxes = 0;
  if (doneePaidTransferTaxes > 0) {
    if (doneePaidOwnFundsVerified) {
      deductibleTransferTaxes = doneePaidTransferTaxes;
      citations.push('遺產及贈與稅法施行細則 §19（受贈人以自有資金繳納之土增稅與契稅得自贈與總額扣除）');
    } else {
      warnings.push({
        code: 'ENFORCEMENT_RULE_19_UNVERIFIED_FUNDS',
        severity: 'red',
        law: '遺產及贈與稅法施行細則 §19',
        message: '受贈人負擔之土地增值稅與契稅若未能提出「受贈人自有資金出資」金流證明（例如由父母代繳），國稅局將剔除扣除，不得自贈與總額減除。'
      });
    }
  }

  const adjustedGross = Math.max(0, grossGift - exclusionsTotal) + priorTaxableGiftsSameYear;
  const taxableGiftNet = Math.max(0, adjustedGross - deductibleTransferTaxes - rules.giftExemption);
  const prog = computeProgressiveTax(taxableGiftNet, rules.giftBrackets);
  const giftTaxPayable = Math.max(0, prog.tax - priorGiftTaxPaidSameYear);

  return {
    adYear,
    rocYear: rules.rocYear,
    grossGift,
    exclusionsTotal,
    deductibleTransferTaxes,
    giftExemption: rules.giftExemption,
    taxableGiftNet,
    giftTaxPayable,
    marginalRatePct: prog.marginalRatePct,
    warnings,
    citations
  };
}

/**
 * Compute single-period Taiwan Estate Tax (遺產稅) with full ROC 115/116 rules,
 * 115/9/11 Amendment (§6 deemed estate taxpayer split, §17-1 2-year spouse gift
 * inclusion + anti-abuse fulfillment cap), §11 II prior gift tax credit cap,
 * agricultural & public facility land exclusions, unlisted stock boundary warning,
 * and Civil Code §1223 forced heirship check.
 */
export function calculateEstateTax(input) {
  const { adYear, effectiveRuleYear, rules } = resolveTaxYear(input.taxYear ?? 2027);

  const actualCashAndLiquid = requireNonNegInt(input.actualCashAndLiquid ?? 0, 'actualCashAndLiquid');
  const actualRealEstateTaxValue = requireNonNegInt(input.actualRealEstateTaxValue ?? 0, 'actualRealEstateTaxValue');
  const actualOtherAssets = requireNonNegInt(input.actualOtherAssets ?? 0, 'actualOtherAssets');
  const unlistedStockValue = requireNonNegInt(input.unlistedStockValue ?? 0, 'unlistedStockValue');
  const agriLandValue = requireNonNegInt(input.agriLandValue ?? 0, 'agriLandValue');
  const publicFacilityLandValue = requireNonNegInt(input.publicFacilityLandValue ?? 0, 'publicFacilityLandValue');
  const taxableInsuranceEstate = requireNonNegInt(input.taxableInsuranceEstate ?? 0, 'taxableInsuranceEstate');
  const debtsAndUnpaidTaxes = requireNonNegInt(input.debtsAndUnpaidTaxes ?? 0, 'debtsAndUnpaidTaxes');

  // Donor already paid gift tax in prior lifetime gifts -> reduces remaining cash if explicitly passed
  const donorGiftTaxAlreadyPaid = requireNonNegInt(input.donorGiftTaxAlreadyPaid ?? 0, 'donorGiftTaxAlreadyPaid');
  const effectiveCashAndLiquid = Math.max(0, actualCashAndLiquid - donorGiftTaxAlreadyPaid);

  // §15 2-year lookback deemed estate gifts
  const lookbackGiftsToSpouse = requireNonNegInt(input.lookbackGiftsToSpouse ?? 0, 'lookbackGiftsToSpouse');
  const lookbackGiftsToOtherHeirs = requireNonNegInt(input.lookbackGiftsToOtherHeirs ?? 0, 'lookbackGiftsToOtherHeirs');
  const lookbackGiftTaxPaid = requireNonNegInt(input.lookbackGiftTaxPaid ?? 0, 'lookbackGiftTaxPaid');
  const lookbackLvitPaid = requireNonNegInt(input.lookbackLvitPaid ?? 0, 'lookbackLvitPaid');
  const lookbackCreditInterest = requireNonNegInt(input.lookbackCreditInterest ?? 0, 'lookbackCreditInterest');

  // Heir structure
  const hasSpouse = Boolean(input.hasSpouse);
  const spouseRenounced = Boolean(input.spouseRenounced);
  const adultChildrenCount = requireNonNegInt(input.adultChildrenCount ?? 0, 'adultChildrenCount');
  const minorChildrenAges = Array.isArray(input.minorChildrenAges) ? input.minorChildrenAges : [];
  const parentsCount = requireNonNegInt(input.parentsCount ?? 0, 'parentsCount');
  const severeDisabilityHeirCount = requireNonNegInt(input.severeDisabilityHeirCount ?? 0, 'severeDisabilityHeirCount');
  const dependentSiblingsOrGrandparentsCount = requireNonNegInt(
    input.dependentSiblingsOrGrandparentsCount ?? 0,
    'dependentSiblingsOrGrandparentsCount'
  );
  const dutyDeath = Boolean(input.dutyDeath);

  // Civil Code §1030-1 / Estate Tax §17-1 spousal marital property claim
  const exerciseSpousalClaim = Boolean(input.exerciseSpousalClaim) && hasSpouse;
  const spousalClaimRatioPct = input.spousalClaimRatioPct !== undefined
    ? requireNonNegInt(input.spousalClaimRatioPct, 'spousalClaimRatioPct')
    : 100;
  const decedentPreMarriageOrInheritedAssets = requireNonNegInt(
    input.decedentPreMarriageOrInheritedAssets ?? 0,
    'decedentPreMarriageOrInheritedAssets'
  );
  const spouseMaritalNetAssets = requireNonNegInt(input.spouseMaritalNetAssets ?? 0, 'spouseMaritalNetAssets');
  const fulfillSpousalClaimWithRealEstate = Boolean(input.fulfillSpousalClaimWithRealEstate);

  const warnings = [];
  const citations = [
    `遺產及贈與稅法 §13、§17、§18（${effectiveRuleYear} / 民國 ${rules.rocYear} 年免稅額 NT$${(dutyDeath ? rules.estateExemptionDutyDeath : rules.estateExemption).toLocaleString('en-US')}）`
  ];

  // Actual estate present at death (excluding public facility land §50-1 which is exempt from gross)
  const actualTaxableEstatePresent =
    effectiveCashAndLiquid +
    actualRealEstateTaxValue +
    actualOtherAssets +
    unlistedStockValue +
    agriLandValue +
    taxableInsuranceEstate;

  const deemedEstateTotal = lookbackGiftsToSpouse + lookbackGiftsToOtherHeirs;
  const grossEstateTotal = actualTaxableEstatePresent + deemedEstateTotal;

  if (unlistedStockValue > 0) {
    warnings.push({
      code: 'UNLISTED_STOCK_BOUNDARY',
      severity: 'warning',
      law: '遺產及贈與稅法施行細則 §29',
      message: '未上市櫃公司股票須依繼承日公司資產淨值重估（含公司不動產公告現值與帳面差額、轉投資重估），本引擎採用您填入之會計師預估淨值，正式申報前請務必由執業會計師核定。'
    });
  }

  if (publicFacilityLandValue > 0) {
    citations.push('都市計畫法 §50-1（公共設施保留地因繼承移轉免徵遺產稅）');
  }

  if (agriLandValue > 0) {
    citations.push('遺產及贈與稅法 §17 I(6)（作農業使用之農業用地全額扣除，列管 5 年）');
    warnings.push({
      code: 'AGRI_LAND_5Y_LOCK',
      severity: 'warning',
      law: '遺產及贈與稅法 §17 I(6)',
      message: `農業用地扣除 NT$${agriLandValue.toLocaleString('en-US')} 須由繼承人繼續作農業使用並受國稅局列管 5 年，期間內變更非農用將追繳遺產稅。`
    });
  }

  if (hasSpouse && spouseRenounced) {
    warnings.push({
      code: 'SPOUSE_RENUNCIATION_DEDUCTION_LOSS',
      severity: 'red',
      law: '遺產及贈與稅法 §17 I(1)、(4)',
      message: '配偶辦理「拋棄繼承」將直接喪失 NT$5,530,000 配偶扣除額（及配偶身障扣除額）；若僅欲調整遺產分配比例，實務多改採全體繼承人「遺產分割協議書」而非拋棄繼承。'
    });
  }

  // Compute §1030-1 / §17-1 Spousal Claim (incorporating 115/9/11 amendment!)
  let statutorySpousalClaimMax = 0;
  let requestedSpousalClaim = 0;
  let realizedSpousalClaimDeduction = 0;
  let actualDistributableNetEstate = Math.max(0, actualTaxableEstatePresent - debtsAndUnpaidTaxes);

  if (exerciseSpousalClaim) {
    citations.push('民法 §1030-1、115/9/11 修正遺產及贈與稅法 §17-1（配偶剩餘財產差額分配請求權）');
    // Under 115/9/11 amendment §17-1:
    // 2-year lookback gifts to spouse ARE deemed part of decedent's existing marital property for calculation,
    // and NOT double-counted into surviving spouse's marital property.
    const decedentMaritalBase = Math.max(
      0,
      actualTaxableEstatePresent + lookbackGiftsToSpouse - decedentPreMarriageOrInheritedAssets - debtsAndUnpaidTaxes
    );
    if (decedentMaritalBase > spouseMaritalNetAssets) {
      statutorySpousalClaimMax = divFloor(decedentMaritalBase - spouseMaritalNetAssets, 2);
    }
    const clampedPct = Math.min(100, spousalClaimRatioPct);
    requestedSpousalClaim = percentOf(statutorySpousalClaimMax, clampedPct);

    // 115/9/11 Amendment §17-1 ANTI-ABUSE CLAUSE:
    // 2-year lookback gifts to spouse CANNOT be used to fulfill the 1-year payment obligation!
    // Fulfillment must come strictly from remaining ACTUAL estate present at death.
    if (requestedSpousalClaim > actualDistributableNetEstate) {
      realizedSpousalClaimDeduction = actualDistributableNetEstate;
      warnings.push({
        code: 'AMENDMENT_115_17_1_FULFILLMENT_SHORTFALL',
        severity: 'red',
        law: '115/9/11 修正遺產及贈與稅法 §17-1',
        message: `觸發 115/9/11 修法防弊條款：死亡前 2 年贈與配偶財產（NT$${lookbackGiftsToSpouse.toLocaleString('en-US')}）雖可計入請求權計算基礎（理論請求額 NT$${requestedSpousalClaim.toLocaleString('en-US')}），但「不得充當」給付配偶之財產。扣除債務後之其餘現存遺產僅 NT$${actualDistributableNetEstate.toLocaleString('en-US')}，超過部分無法於 1 年內實際給付，實際可實現扣除額上限為 NT$${realizedSpousalClaimDeduction.toLocaleString('en-US')}。`
      });
    } else {
      realizedSpousalClaimDeduction = requestedSpousalClaim;
    }

    if (realizedSpousalClaimDeduction > 0) {
      warnings.push({
        code: 'CLAIM_1Y_FULFILLMENT_DEADLINE',
        severity: 'info',
        law: '遺產及贈與稅法 §17-1 II',
        message: `配偶剩餘財產差額分配請求權扣除額 NT$${realizedSpousalClaimDeduction.toLocaleString('en-US')}，須於國稅局核發繳清或免稅證明書之日起 1 年內實際給付完畢，逾期未給付將遭追繳遺產稅。`
      });
      if (fulfillSpousalClaimWithRealEstate) {
        warnings.push({
          code: 'CLAIM_REAL_ESTATE_LVIT_CARRYOVER',
          severity: 'warning',
          law: '土地稅法 §28-2',
          message: '以不動產抵付配偶剩餘財產差額分配請求權，雖得申請暫不課徵土地增值稅，但前次移轉現值將「遞延追溯原取得日」（不同於繼承之重設為繼承時公告現值），建議優先以現金或金融資產給付。'
        });
      }
    }
  }

  // Deductions
  const exemption = dutyDeath ? rules.estateExemptionDutyDeath : rules.estateExemption;
  const spouseDeduction = hasSpouse && !spouseRenounced ? rules.deductions.spouse : 0;

  let linealDescendantDeduction = adultChildrenCount * rules.deductions.linealDescendant;
  for (const age of minorChildrenAges) {
    const a = requireNonNegInt(age, 'minorChildAge');
    const yearsToAdult = a < TAX_RULES.adultAge ? TAX_RULES.adultAge - a : 0;
    linealDescendantDeduction += (1 + yearsToAdult) * rules.deductions.linealDescendant;
  }

  const parentDeduction = parentsCount * rules.deductions.parent;
  const severeDisabilityDeduction = severeDisabilityHeirCount * rules.deductions.severeDisability;
  const dependentDeduction = dependentSiblingsOrGrandparentsCount * rules.deductions.dependentSiblingOrGrandparent;
  const funeralDeduction = rules.deductions.funeral;

  const statutoryDeductionsTotal =
    spouseDeduction +
    linealDescendantDeduction +
    parentDeduction +
    severeDisabilityDeduction +
    dependentDeduction +
    funeralDeduction +
    agriLandValue +
    debtsAndUnpaidTaxes +
    realizedSpousalClaimDeduction;

  const taxableEstateNet = Math.max(0, grossEstateTotal - exemption - statutoryDeductionsTotal);
  const prog = computeProgressiveTax(taxableEstateNet, rules.estateBrackets);
  const grossEstateTaxBeforeCredit = prog.tax;

  // §11 II Credit for gift tax & LVIT already paid on 2-year lookback gifts
  // Capped at the incremental estate tax caused by adding deemedEstateTotal!
  let lookbackTaxCreditApplied = 0;
  if (deemedEstateTotal > 0 && (lookbackGiftTaxPaid + lookbackLvitPaid + lookbackCreditInterest) > 0) {
    const netWithoutDeemed = Math.max(0, actualTaxableEstatePresent - exemption - statutoryDeductionsTotal);
    const taxWithoutDeemed = computeProgressiveTax(netWithoutDeemed, rules.estateBrackets).tax;
    const incrementalTax = Math.max(0, grossEstateTaxBeforeCredit - taxWithoutDeemed);
    const rawCredit = lookbackGiftTaxPaid + lookbackLvitPaid + lookbackCreditInterest;
    lookbackTaxCreditApplied = Math.min(rawCredit, incrementalTax);
    citations.push('遺產及贈與稅法 §11 II（死亡前 2 年贈與已納贈與稅及土增稅加計利息扣抵，以不超過因加計該財產所增加之遺產稅額為限）');
  }

  const totalEstateTaxPayable = Math.max(0, grossEstateTaxBeforeCredit - lookbackTaxCreditApplied);

  // 115/9/11 Amendment §6: proportional taxpayer split between actual estate heirs and 2-year lookback donees
  let estateHeirsTaxShare = totalEstateTaxPayable;
  let spouseDoneeTaxShare = 0;
  let otherDoneesTaxShare = 0;

  if (deemedEstateTotal > 0 && grossEstateTotal > 0) {
    const rawSpouseTaxShare = Math.min(
      grossEstateTaxBeforeCredit,
      mulDivRound(grossEstateTaxBeforeCredit, lookbackGiftsToSpouse, grossEstateTotal)
    );
    const rawOtherDoneesTaxShare = Math.min(
      grossEstateTaxBeforeCredit - rawSpouseTaxShare,
      mulDivRound(grossEstateTaxBeforeCredit, lookbackGiftsToOtherHeirs, grossEstateTotal)
    );
    const rawEstateHeirsTaxShare = grossEstateTaxBeforeCredit - rawSpouseTaxShare - rawOtherDoneesTaxShare;
    const requestedSpouseCredit = input.lookbackCreditForSpouse === undefined
      ? (lookbackGiftsToOtherHeirs === 0 && lookbackGiftsToSpouse > 0 ? lookbackTaxCreditApplied : 0)
      : requireNonNegInt(input.lookbackCreditForSpouse, 'lookbackCreditForSpouse');
    const creditForSpouse = Math.min(lookbackTaxCreditApplied, requestedSpouseCredit);
    const creditForOther = lookbackTaxCreditApplied - creditForSpouse;
    const usedBySpouse = Math.min(rawSpouseTaxShare, creditForSpouse);
    const usedByOther = Math.min(rawOtherDoneesTaxShare, creditForOther);
    let surplusCredit = lookbackTaxCreditApplied - usedBySpouse - usedByOther;

    spouseDoneeTaxShare = rawSpouseTaxShare - usedBySpouse;
    otherDoneesTaxShare = rawOtherDoneesTaxShare - usedByOther;
    const surplusUsedByHeirs = Math.min(rawEstateHeirsTaxShare, surplusCredit);
    estateHeirsTaxShare = rawEstateHeirsTaxShare - surplusUsedByHeirs;
    surplusCredit -= surplusUsedByHeirs;
    const surplusUsedBySpouse = Math.min(spouseDoneeTaxShare, surplusCredit);
    spouseDoneeTaxShare -= surplusUsedBySpouse;
    surplusCredit -= surplusUsedBySpouse;
    otherDoneesTaxShare -= Math.min(otherDoneesTaxShare, surplusCredit);
    warnings.push({
      code: 'LOOKBACK_CREDIT_ALLOCATION_REVIEW',
      severity: 'info',
      law: '115/9/11 修正遺產及贈與稅法 §6 III、§11 II',
      message: '實際各納稅義務人開單稅額與已納稅額扣抵歸屬，仍以國稅局依 115/9/11 修正遺產及贈與稅法 §6 III、§11 II 及子法核定為準。'
    });
  }

  // Forced heirship check on remaining distributable actual estate after spousal claim
  const remainingEstateForInheritance = Math.max(0, actualDistributableNetEstate - realizedSpousalClaimDeduction);
  const forcedHeirship = evaluateForcedHeirship({
    distributableEstate: remainingEstateForInheritance,
    hasSpouse,
    spouseRenounced,
    childrenCount: adultChildrenCount + minorChildrenAges.length,
    parentsCount,
    plannedSpouseInheritance: input.plannedSpouseInheritance,
    plannedChildrenInheritance: input.plannedChildrenInheritance
  });
  for (const a of forcedHeirship.alerts) {
    warnings.push(a);
  }

  // Tax liquidity check (115/9/11 §30 / §41 friendly payment options)
  const cashTaxShortfall = Math.max(0, totalEstateTaxPayable - effectiveCashAndLiquid);
  if (cashTaxShortfall > 0) {
    citations.push('115/9/11 修正遺產及贈與稅法 §30、§41（取消分期 30 萬門檻、繼承人多數決動用遺產存款、應稅不動產設抵押權核發移轉證明）');
    warnings.push({
      code: 'TAX_LIQUIDITY_SHORTFALL',
      severity: 'warning',
      law: '115/9/11 修正遺產及贈與稅法 §30、§41',
      message: `現金／流動資產不足以直接完稅（稅源缺口 NT$${cashTaxShortfall.toLocaleString('en-US')}）。依 115/9/11 修法，可採無門檻分期繳納、繼承人多數決動用存款或以應稅不動產設定抵押權換取移轉證明，或評估合規壽險稅源預留。`
    });
  }

  return {
    adYear,
    rocYear: rules.rocYear,
    effectiveCashAndLiquid,
    actualTaxableEstatePresent,
    deemedEstateTotal,
    grossEstateTotal,
    exemption,
    deductions: {
      spouse: spouseDeduction,
      linealDescendant: linealDescendantDeduction,
      parent: parentDeduction,
      severeDisability: severeDisabilityDeduction,
      dependent: dependentDeduction,
      funeral: funeralDeduction,
      agriLand: agriLandValue,
      debts: debtsAndUnpaidTaxes,
      spousalClaim: realizedSpousalClaimDeduction,
      total: statutoryDeductionsTotal
    },
    spousalClaimDetail: {
      statutoryMax: statutorySpousalClaimMax,
      requested: requestedSpousalClaim,
      realized: realizedSpousalClaimDeduction,
      cappedByAntiAbuse: requestedSpousalClaim > realizedSpousalClaimDeduction
    },
    taxableEstateNet,
    marginalRatePct: prog.marginalRatePct,
    grossEstateTaxBeforeCredit,
    lookbackTaxCreditApplied,
    totalEstateTaxPayable,
    taxpayerSplit: {
      estateHeirsTaxShare,
      spouseDoneeTaxShare,
      otherDoneesTaxShare
    },
    cashTaxShortfall,
    forcedHeirship,
    warnings,
    citations
  };
}
