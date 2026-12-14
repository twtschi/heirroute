import {
  mulDivRound,
  percentOf,
  perMilleOf,
  requireNonNegInt
} from './math.mjs';
import { lookupCpiPerMille, TAX_RULES } from './rules.mjs';
import { calculateGiftTax } from './estate-gift.mjs';

/**
 * Compute Taiwan Land Value Increment Tax (土地增值稅) with exact integer TWD arithmetic:
 * - §28: Inheritance exempt
 * - §28-2: Spouse gift deferred (not levied at gift; carryover prior value)
 * - §32: Integer per-mille CPI adjustment of prior transfer value
 * - §33: Long-term holding reduction strictly on rate portion ABOVE 20% (20/30/40 years)
 * - §34: 10% self-use rate ONLY allowed for SALE (never for general gift!)
 *
 * @param {{
 *   transferMode: 'inheritance' | 'gift' | 'spouse_gift' | 'sale',
 *   currentLandAssessedValue: number,
 *   priorLandTransferValue: number,
 *   acquiredDateOrYear?: string|number,
 *   cpiPerMilleOverride?: number,
 *   holdingYears: number,
 *   useSelfUseRate?: boolean,
 *   improvementDeduction?: number
 * }} input
 */
export function calculateLvit(input) {
  const mode = input.transferMode;
  const currentVal = requireNonNegInt(input.currentLandAssessedValue ?? 0, 'currentLandAssessedValue');
  const priorVal = requireNonNegInt(input.priorLandTransferValue ?? 0, 'priorLandTransferValue');
  const holdingYears = requireNonNegInt(input.holdingYears ?? 0, 'holdingYears');
  const improvementDeduction = requireNonNegInt(input.improvementDeduction ?? 0, 'improvementDeduction');

  const warnings = [];
  const citations = [];

  if (mode === 'inheritance') {
    citations.push('土地稅法 §28（因繼承而移轉之土地，免徵土地增值稅，且前次移轉現值重設為繼承時公告現值）');
    return {
      lvitPayable: 0,
      adjustedPriorValue: priorVal,
      cpiPerMille: 1000,
      landGainTotal: 0,
      appliedSchedule: 'exempt_inheritance',
      warnings,
      citations
    };
  }

  if (mode === 'spouse_gift') {
    citations.push('土地稅法 §28-2（配偶相互贈與之土地，得申請不課徵土地增值稅，原地價遞延）');
    warnings.push({
      code: 'SPOUSE_LVIT_CARRYOVER',
      severity: 'info',
      law: '土地稅法 §28-2',
      message: '配偶贈與申請不課徵土增稅僅屬「遞延」，日後再移轉第三人時仍以原取得日之前次移轉現值計算漲價總數額。'
    });
    return {
      lvitPayable: 0,
      adjustedPriorValue: priorVal,
      cpiPerMille: 1000,
      landGainTotal: 0,
      appliedSchedule: 'deferred_spouse',
      warnings,
      citations
    };
  }

  let cpiPerMille = 1000;
  let cpiSource = 'override';
  if (input.cpiPerMilleOverride !== undefined && input.cpiPerMilleOverride !== null) {
    cpiPerMille = requireNonNegInt(input.cpiPerMilleOverride, 'cpiPerMilleOverride');
  } else if (input.acquiredDateOrYear !== undefined) {
    const lk = lookupCpiPerMille(input.acquiredDateOrYear);
    cpiPerMille = lk.perMille;
    cpiSource = lk.matchedKey;
  }

  const adjustedPriorValue = perMilleOf(priorVal, cpiPerMille);
  const landGainTotal = Math.max(0, currentVal - adjustedPriorValue - improvementDeduction);
  citations.push(`土地稅法 §32（前次移轉現值依主計總處稅務專用 CPI ${cpiPerMille / 10}% 調整為 NT$${adjustedPriorValue.toLocaleString('en-US')}）`);

  if (landGainTotal === 0) {
    return {
      lvitPayable: 0,
      adjustedPriorValue,
      cpiPerMille,
      cpiSource,
      landGainTotal: 0,
      appliedSchedule: 'zero_gain',
      warnings,
      citations
    };
  }

  // §34 self-use 10% rate strictly forbidden on gifts!
  if (input.useSelfUseRate && mode === 'gift') {
    warnings.push({
      code: 'LVIT_SELF_USE_FORBIDDEN_ON_GIFT',
      severity: 'red',
      law: '土地稅法 §34',
      message: '自用住宅用地 10% 優惠稅率僅限「出售（買賣）」，一般贈與移轉依法不得適用，已強制改按一般用地 20%／30%／40% 累進稅率計算。'
    });
  }

  if (input.useSelfUseRate && mode === 'sale') {
    citations.push('土地稅法 §34（自用住宅用地出售適用 10% 優惠稅率，一生一次／一生一屋）');
    return {
      lvitPayable: percentOf(landGainTotal, TAX_RULES.realEstate.lvit.selfUseRatePct),
      adjustedPriorValue,
      cpiPerMille,
      cpiSource,
      landGainTotal,
      appliedSchedule: 'self_use_10pct',
      warnings,
      citations
    };
  }

  // General 3-tier progressive LVIT with §33 reduction ONLY on rate portion > 20%
  const schedules = TAX_RULES.realEstate.lvit.generalBrackets;
  let sched = schedules[0];
  for (const s of schedules) {
    if (s.minYears === 0 || holdingYears > s.minYears) {
      sched = s;
    }
  }

  let lvitPayable = 0;
  if (landGainTotal <= adjustedPriorValue) {
    lvitPayable = percentOf(landGainTotal, sched.r1Pct);
  } else if (landGainTotal <= adjustedPriorValue * 2) {
    lvitPayable = Math.max(
      0,
      percentOf(landGainTotal, sched.r2Pct) - mulDivRound(adjustedPriorValue, sched.diff2Num, sched.den)
    );
  } else {
    lvitPayable = Math.max(
      0,
      percentOf(landGainTotal, sched.r3Pct) - mulDivRound(adjustedPriorValue, sched.diff3Num, sched.den)
    );
  }

  citations.push(
    `土地稅法 §33（一般用地累進稅率 ${sched.r1Pct}%／${sched.r2Pct}%／${sched.r3Pct}%，持有 ${holdingYears} 年僅就超過 20% 稅率部分減徵）`
  );

  return {
    lvitPayable,
    adjustedPriorValue,
    cpiPerMille,
    cpiSource,
    landGainTotal,
    appliedSchedule: `general_${sched.r1Pct}_${sched.r2Pct}_${sched.r3Pct}`,
    warnings,
    citations
  };
}

/**
 * Compute future capital gains tax upon resale (House-Land Tax 2.0 vs Pre-104 Old Regime).
 * Implements:
 * - Pre-2015-12-31 inheritance traceback to Old Regime (land gain exempt!)
 * - Ruling 11004529190 (deduct donee-paid LVIT & Deed Tax at gift time from House-Land 2.0 gain)
 * - Ruling 10904601200 (deduct inherited mortgage excess burden over assessed value)
 * - Ruling 11004575360 (involuntary sale within 5 years due to mortgage burden -> 20%)
 * - Self-use 6-year 4M exemption + 10%
 * - Unreceipted transfer expense 3% capped at 300,000
 */
export function calculateFutureResaleTax(input) {
  const transferMode = input.transferMode; // 'inheritance' | 'gift' | 'sale'
  const salePrice = requireNonNegInt(input.futureSalePrice ?? 0, 'futureSalePrice');
  const acquiredBefore2016 = Boolean(input.originalAcquiredBefore2016);
  const priorOwnerHoldingYears = requireNonNegInt(input.originalHoldingYears ?? 0, 'originalHoldingYears');
  const heirHoldingYearsBeforeSale = requireNonNegInt(input.heirHoldingYearsBeforeSale ?? 0, 'heirHoldingYearsBeforeSale');
  const assessedTotalAtTransfer = requireNonNegInt(input.assessedTotalAtTransfer ?? 0, 'assessedTotalAtTransfer');
  const actualPurchasePrice = requireNonNegInt(input.actualPurchasePrice ?? 0, 'actualPurchasePrice');
  const resaleCpiPerMille = requireNonNegInt(input.resaleCpiPerMille ?? 1000, 'resaleCpiPerMille');
  const doneePaidTransferTaxesAtGift = requireNonNegInt(input.doneePaidTransferTaxesAtGift ?? 0, 'doneePaidTransferTaxesAtGift');
  const ownPeriodLandGainDeduction = requireNonNegInt(input.ownPeriodLandGainDeduction ?? 0, 'ownPeriodLandGainDeduction');
  const inheritedMortgageBalance = requireNonNegInt(input.inheritedMortgageBalance ?? 0, 'inheritedMortgageBalance');
  const actualTransferExpense = input.actualTransferExpense !== undefined
    ? requireNonNegInt(input.actualTransferExpense, 'actualTransferExpense')
    : null;
  const selfUseQualified6Years = Boolean(input.selfUseQualified6Years);
  const involuntaryMortgageSale = Boolean(input.involuntaryMortgageSale);
  const oldRegimeEstimatedBuildingTax = requireNonNegInt(input.oldRegimeEstimatedBuildingTax ?? 0, 'oldRegimeEstimatedBuildingTax');

  const warnings = [];
  const citations = [];

  if (salePrice === 0) {
    return {
      regime: 'no_sale',
      effectiveHoldingYears: 0,
      costBasis: 0,
      deductibleTransferExpense: 0,
      ruling11004529190Deduction: 0,
      ruling10904601200ExtraBurden: 0,
      taxableGain: 0,
      appliedRatePct: 0,
      resaleTaxPayable: 0,
      warnings,
      citations
    };
  }

  // Pre-2015-12-31 property transferred via INHERITANCE stays in Old Regime!
  if (transferMode === 'inheritance' && acquiredBefore2016) {
    citations.push('所得稅法 §4-4（104/12/31 前取得之不動產經繼承移轉，取得日追溯被繼承人原取得日，未來出售仍適用舊制，土地所得免稅、僅房屋部分併綜所稅）');
    return {
      regime: 'old_regime_pre2016',
      effectiveHoldingYears: priorOwnerHoldingYears + heirHoldingYearsBeforeSale,
      costBasis: 0,
      deductibleTransferExpense: 0,
      ruling11004529190Deduction: 0,
      ruling10904601200ExtraBurden: 0,
      taxableGain: 0,
      appliedRatePct: 0,
      resaleTaxPayable: oldRegimeEstimatedBuildingTax,
      warnings,
      citations
    };
  }

  // House-Land Tax 2.0
  citations.push('所得稅法 §14-4、§14-5（房地合一稅 2.0）');

  const effectiveHoldingYears =
    transferMode === 'inheritance'
      ? priorOwnerHoldingYears + heirHoldingYearsBeforeSale
      : heirHoldingYearsBeforeSale;

  const costBasis =
    transferMode === 'sale'
      ? actualPurchasePrice
      : perMilleOf(assessedTotalAtTransfer, resaleCpiPerMille);

  // Unreceipted transfer expense: 3% capped at 300,000 (§14-4 I)
  const hlt = TAX_RULES.realEstate.houseLandTax2;
  const deductibleTransferExpense =
    actualTransferExpense !== null
      ? actualTransferExpense
      : Math.min(percentOf(salePrice, hlt.defaultExpenseRatePct), hlt.defaultExpenseCap);

  // Ruling 11004529190: donee-paid LVIT & Deed Tax at gift time deductible
  let ruling11004529190Deduction = 0;
  if (transferMode === 'gift' && doneePaidTransferTaxesAtGift > 0) {
    ruling11004529190Deduction = doneePaidTransferTaxesAtGift;
    citations.push('財政部 110/7/27 台財稅字第 11004529190 號令（受贈時由受贈人繳納之土增稅及契稅得自房地合一交易所得減除）');
  }

  // Ruling 10904601200: inherited mortgage exceeding assessed value -> extra burden
  let ruling10904601200ExtraBurden = 0;
  if (transferMode === 'inheritance' && inheritedMortgageBalance > assessedTotalAtTransfer) {
    ruling10904601200ExtraBurden = inheritedMortgageBalance - assessedTotalAtTransfer;
    citations.push('財政部 109/7/15 台財稅字第 10904601200 號令（繼承未償房貸逾繼承時房地現值部分屬額外負擔，實際償還者得自交易所得減除）');
  }

  const rawGain = Math.max(
    0,
    salePrice -
      costBasis -
      deductibleTransferExpense -
      ruling11004529190Deduction -
      ruling10904601200ExtraBurden -
      ownPeriodLandGainDeduction
  );

  let appliedRatePct = 15;
  let taxableGain = rawGain;

  if (selfUseQualified6Years && effectiveHoldingYears >= hlt.selfUseMinYears) {
    taxableGain = Math.max(0, rawGain - hlt.selfUseExemption);
    appliedRatePct = hlt.selfUseRatePct;
    citations.push('所得稅法 §4-5（自住房地連續設籍居住滿 6 年，課稅所得 400 萬元免稅、逾額 10%）');
  } else if (transferMode === 'inheritance' && involuntaryMortgageSale && effectiveHoldingYears <= 5) {
    appliedRatePct = hlt.involuntarySaleRatePct;
    citations.push('財政部 110/6/11 台財稅字第 11004575360 號令（無力償還繼承房貸非自願出售未滿 5 年適用 20%）');
  } else {
    for (const r of hlt.holdingRates) {
      if (r.maxYearsInclusive === null || effectiveHoldingYears <= r.maxYearsInclusive) {
        appliedRatePct = r.ratePct;
        break;
      }
    }
  }

  if (transferMode === 'gift' && acquiredBefore2016) {
    warnings.push({
      code: 'PRE2016_WASHED_INTO_HLT2',
      severity: 'red',
      law: '所得稅法 §4-4、§14-4',
      message: '高危警示：104/12/31 前取得之舊制房產若於 105 年後改採生前贈與，取得日重置且洗入房地合一稅 2.0 新制（以偏低公告現值為成本、持有期歸零），將造成高額售房稅負。'
    });
  }

  return {
    regime: 'house_land_tax_2',
    effectiveHoldingYears,
    costBasis,
    deductibleTransferExpense,
    ruling11004529190Deduction,
    ruling10904601200ExtraBurden,
    taxableGain,
    appliedRatePct,
    resaleTaxPayable: percentOf(taxableGain, appliedRatePct),
    warnings,
    citations
  };
}

/**
 * Evaluate a single property's complete transfer tax footprint under one transfer mode:
 * 'inheritance' | 'gift' | 'sale' (2nd-degree relative sale).
 */
export function calculatePropertyTransfer(input) {
  const mode = input.transferMode;
  const taxYear = input.taxYear ?? 2027;
  const landAssessed = requireNonNegInt(input.currentLandAssessedValue ?? 0, 'currentLandAssessedValue');
  const buildingAssessed = requireNonNegInt(input.buildingAssessedValue ?? 0, 'buildingAssessedValue');
  const assessedTotal = landAssessed + buildingAssessed;

  const lvit = calculateLvit({
    transferMode: mode,
    currentLandAssessedValue: landAssessed,
    priorLandTransferValue: input.priorLandTransferValue ?? 0,
    acquiredDateOrYear: input.acquiredDateOrYear,
    cpiPerMilleOverride: input.cpiPerMilleOverride,
    holdingYears: input.originalHoldingYears ?? 0,
    useSelfUseRate: Boolean(input.useSelfUseLvitRate),
    improvementDeduction: input.improvementDeduction ?? 0
  });

  const deedTaxPayable =
    mode === 'inheritance'
      ? 0
      : percentOf(buildingAssessed, TAX_RULES.realEstate.deedTaxRatePct);

  const warnings = [...lvit.warnings];
  const citations = [...lvit.citations];
  if (mode === 'inheritance') {
    citations.push('契稅條例 §2、§3（繼承移轉免徵契稅）');
  } else {
    citations.push('契稅條例 §3（買賣／贈與按房屋評定現值課徵 6% 契稅）');
  }

  let giftTaxPayable = 0;
  let doneePaidTransferTaxes = 0;
  let sellerIncomeTaxPayable = 0;

  if (mode === 'gift') {
    const doneePaysTaxes = input.doneePaysTransferTaxes !== false;
    const doneeOwnFundsVerified = input.doneePaidOwnFundsVerified !== false;
    doneePaidTransferTaxes = doneePaysTaxes ? lvit.lvitPayable + deedTaxPayable : 0;

    const giftRes = calculateGiftTax({
      taxYear,
      grossGift: assessedTotal,
      doneePaidTransferTaxes,
      doneePaidOwnFundsVerified: doneeOwnFundsVerified,
      priorTaxableGiftsSameYear: input.priorTaxableGiftsSameYear ?? 0,
      priorGiftTaxPaidSameYear: input.priorGiftTaxPaidSameYear ?? 0
    });
    giftTaxPayable = giftRes.giftTaxPayable;
    warnings.push(...giftRes.warnings);
    citations.push(...giftRes.citations);
  }

  if (mode === 'sale') {
    citations.push('遺產及贈與稅法 §5(6)（二親等以內親屬間買賣須提出已支付價款之確實證明，且非由出賣人貸與或提供擔保向他人借得）');
    warnings.push({
      code: 'SECOND_DEGREE_SALE_PROOF_REQUIRED',
      severity: 'warning',
      law: '遺產及贈與稅法 §5(6)',
      message: '二親等親屬間買賣原則推定為贈與，必須保留完整真實資金流證明並向國稅局申報取具「非屬贈與同意移轉證明書」。'
    });
    const salePrice = requireNonNegInt(input.salePrice ?? input.actualPurchasePrice ?? input.marketValue ?? assessedTotal, 'salePrice');
    if (Boolean(input.originalAcquiredBefore2016)) {
      sellerIncomeTaxPayable = requireNonNegInt(input.oldRegimeEstimatedBuildingTax ?? 0, 'oldRegimeEstimatedBuildingTax');
      citations.push('所得稅法 §14 I(7)（及 §4-4 排除新制；104/12/31 前取得房屋之舊制房屋財產交易所得稅，依估計值列示；需依實際房屋評定現值及申報年度稅率核實）');
    } else {
      if (input.sellerOriginalPurchasePrice === undefined || input.sellerOriginalPurchasePrice === null) {
        warnings.push({
          code: 'SELLER_PURCHASE_COST_MISSING',
          severity: 'warning',
          law: '所得稅法 §14-4 I',
          message: '未提供賣方原始購入成本，房地合一稅以 0 元成本估算，可能高估；請補登買入契約與成本憑證後重算。'
        });
      }
      const sellerResale = calculateFutureResaleTax({
        transferMode: 'sale',
        futureSalePrice: salePrice,
        originalAcquiredBefore2016: false,
        actualPurchasePrice: input.sellerOriginalPurchasePrice ?? 0,
        ownPeriodLandGainDeduction: lvit.landGainTotal,
        heirHoldingYearsBeforeSale: input.originalHoldingYears ?? 0,
        actualTransferExpense: input.sellerActualTransferExpense,
        selfUseQualified6Years: Boolean(input.sellerSelfUseQualified6Years),
        oldRegimeEstimatedBuildingTax: 0
      });
      sellerIncomeTaxPayable = sellerResale.resaleTaxPayable;
      warnings.push(...sellerResale.warnings);
      citations.push(...sellerResale.citations);
    }
  }

  const resale = calculateFutureResaleTax({
    transferMode: mode,
    futureSalePrice: input.futureSalePrice ?? 0,
    originalAcquiredBefore2016: Boolean(input.originalAcquiredBefore2016),
    originalHoldingYears: input.originalHoldingYears ?? 0,
    heirHoldingYearsBeforeSale: input.heirHoldingYearsBeforeSale ?? 0,
    assessedTotalAtTransfer: assessedTotal,
    actualPurchasePrice: input.actualPurchasePrice ?? input.marketValue ?? assessedTotal,
    resaleCpiPerMille: input.resaleCpiPerMille ?? 1000,
    doneePaidTransferTaxesAtGift: mode === 'gift' && input.doneePaysTransferTaxes !== false && input.doneePaidOwnFundsVerified !== false
      ? doneePaidTransferTaxes
      : 0,
    ownPeriodLandGainDeduction: input.ownPeriodLandGainDeduction ?? 0,
    inheritedMortgageBalance: input.inheritedMortgageBalance ?? 0,
    actualTransferExpense: input.actualTransferExpense,
    selfUseQualified6Years: Boolean(input.selfUseQualified6Years),
    involuntaryMortgageSale: Boolean(input.involuntaryMortgageSale),
    oldRegimeEstimatedBuildingTax: input.oldRegimeEstimatedBuildingTax ?? 0
  });

  warnings.push(...resale.warnings);
  citations.push(...resale.citations);

  const immediateTransferTaxes = lvit.lvitPayable + deedTaxPayable + giftTaxPayable + sellerIncomeTaxPayable;
  const propertyLifecycleTaxes = immediateTransferTaxes + resale.resaleTaxPayable;

  return {
    transferMode: mode,
    assessedTotal,
    lvit,
    deedTaxPayable,
    giftTaxPayable,
    sellerIncomeTaxPayable,
    doneePaidTransferTaxes,
    immediateTransferTaxes,
    resale,
    propertyLifecycleTaxes,
    warnings,
    citations
  };
}
