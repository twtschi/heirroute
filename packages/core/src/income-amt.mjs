import {
  divFloor,
  formatTwd,
  mulDivRound,
  percentOf,
  requireNonNegInt
} from './math.mjs';
import { computeProgressiveTax } from './estate-gift.mjs';
import { resolveTaxYear, TAX_RULES } from './rules.mjs';

/**
 * Compute exact integer 2nd-generation NHI supplementary premium (2.11%) across N dividend payouts.
 * Single payout < NT$20,000 is exempt; >= NT$20,000 is taxed at 2.11% capped at NT$10,000,000 per payout.
 *
 * @param {number} totalDividend
 * @param {number} payoutCount
 * @param {{ ratePerTenThousand: number, singlePayoutThreshold: number, singlePayoutCap: number }} nhiRules
 */
function calculateDividendNhi2(totalDividend, payoutCount, nhiRules) {
  if (totalDividend <= 0) {
    return { nhiPayable: 0, taxablePayoutCount: 0, avgSinglePayout: 0 };
  }
  const count = Math.max(1, requireNonNegInt(payoutCount, 'dividendPayoutCount'));
  const baseSingle = divFloor(totalDividend, count);
  const remainder = totalDividend - baseSingle * count;

  let nhiPayable = 0;
  let taxablePayoutCount = 0;
  for (let i = 0; i < count; i += 1) {
    const single = i < remainder ? baseSingle + 1 : baseSingle;
    if (single >= nhiRules.singlePayoutThreshold) {
      taxablePayoutCount += 1;
      const capped = Math.min(single, nhiRules.singlePayoutCap);
      nhiPayable += mulDivRound(capped, nhiRules.ratePerTenThousand, 10000);
    }
  }
  return {
    nhiPayable,
    taxablePayoutCount,
    avgSinglePayout: baseSingle
  };
}

/**
 * Evaluate Merged (8.5% credit, cap 80k) vs Separate (28% + AMT inclusion) income & AMT tax
 * for a given household dividend amount. Pure integer TWD math.
 */
function evaluateHouseholdIncomeAndAmt({
  regularTaxableNetIncome,
  domesticDividend,
  overseasIncome,
  excessInsuranceDeathBenefit,
  otherBasicIncome,
  rules
}) {
  const incRules = rules.incomeTax;
  const divRules = incRules.dividend;
  const amtRules = rules.amt;

  const overseasAmtIncluded =
    overseasIncome >= amtRules.overseasInclusionThreshold ? overseasIncome : 0;

  // Option A: Merged dividend taxation (合併計稅 + 8.5% 可抵減稅額，每戶上限 8 萬元)
  const mergedTaxableNetIncome = regularTaxableNetIncome + domesticDividend;
  const mergedProg = computeProgressiveTax(mergedTaxableNetIncome, incRules.brackets);
  const mergedDividendCredit = Math.min(
    divRules.creditCap,
    mulDivRound(domesticDividend, divRules.creditRatePerMille, 1000)
  );
  const mergedRegularTaxNet = mergedProg.tax - mergedDividendCredit;
  const mergedBasicIncome =
    mergedTaxableNetIncome + overseasAmtIncluded + excessInsuranceDeathBenefit + otherBasicIncome;
  const mergedTaxableBasic = Math.max(0, mergedBasicIncome - amtRules.basicIncomeExemption);
  const mergedBasicTax = percentOf(mergedTaxableBasic, amtRules.ratePct);
  const mergedAdditionalAmt = Math.max(0, mergedBasicTax - Math.max(0, mergedRegularTaxNet));
  const mergedTotalTax = mergedRegularTaxNet + mergedAdditionalAmt;

  // Option B: Separate 28% dividend taxation (28% 分開計稅，該股利依法全額計入基本所得額)
  const sepBaseProg = computeProgressiveTax(regularTaxableNetIncome, incRules.brackets);
  const sepDividendTax = percentOf(domesticDividend, divRules.separateRatePct);
  const sepRegularTaxNet = sepBaseProg.tax + sepDividendTax;
  const sepBasicIncome =
    regularTaxableNetIncome +
    domesticDividend +
    overseasAmtIncluded +
    excessInsuranceDeathBenefit +
    otherBasicIncome;
  const sepTaxableBasic = Math.max(0, sepBasicIncome - amtRules.basicIncomeExemption);
  const sepBasicTax = percentOf(sepTaxableBasic, amtRules.ratePct);
  const sepAdditionalAmt = Math.max(0, sepBasicTax - Math.max(0, sepRegularTaxNet));
  const sepTotalTax = sepRegularTaxNet + sepAdditionalAmt;

  const optimalMode = mergedTotalTax <= sepTotalTax ? 'merged' : 'separate_28';
  const optimalOption =
    optimalMode === 'merged'
      ? {
          mode: 'merged',
          regularTaxNet: mergedRegularTaxNet,
          basicIncome: mergedBasicIncome,
          basicTax: mergedBasicTax,
          additionalAmt: mergedAdditionalAmt,
          totalTax: mergedTotalTax
        }
      : {
          mode: 'separate_28',
          regularTaxNet: sepRegularTaxNet,
          basicIncome: sepBasicIncome,
          basicTax: sepBasicTax,
          additionalAmt: sepAdditionalAmt,
          totalTax: sepTotalTax
        };

  return {
    overseasAmtIncluded,
    mergedOption: {
      taxableNetIncome: mergedTaxableNetIncome,
      marginalRatePct: mergedProg.marginalRatePct,
      grossProgressiveTax: mergedProg.tax,
      dividendCredit85: mergedDividendCredit,
      regularTaxNet: mergedRegularTaxNet,
      basicIncome: mergedBasicIncome,
      taxableBasicIncome: mergedTaxableBasic,
      basicTax: mergedBasicTax,
      additionalAmt: mergedAdditionalAmt,
      totalTax: mergedTotalTax
    },
    separateOption: {
      baseTaxableNetIncome: regularTaxableNetIncome,
      baseMarginalRatePct: sepBaseProg.marginalRatePct,
      baseProgressiveTax: sepBaseProg.tax,
      separateDividendTax28: sepDividendTax,
      regularTaxNet: sepRegularTaxNet,
      basicIncome: sepBasicIncome,
      taxableBasicIncome: sepTaxableBasic,
      basicTax: sepBasicTax,
      additionalAmt: sepAdditionalAmt,
      totalTax: sepTotalTax
    },
    optimalMode,
    optimalOption,
    dividendModeSaving: Math.abs(mergedTotalTax - sepTotalTax)
  };
}

/**
 * Evaluate US Situs Estate Tax risk for non-US residents (NRA: US$60,000 exemption / $13,000 unified credit).
 * Pure integer USD/TWD math using statutory IRC §2101 / §2001(c) brackets.
 */
function evaluateUsSitusRisk(usSitusAssetsTwd, usdTwdRate) {
  const usRules = TAX_RULES.usSitusNraEstate;
  const rate = Math.max(1, requireNonNegInt(usdTwdRate ?? usRules.defaultUsdTwdRate, 'usdTwdRate'));
  const exemptionTwdRef = usRules.exemptionUsd * rate;

  if (usSitusAssetsTwd <= 0) {
    return {
      usSitusAssetsTwd: 0,
      usdTwdRate: rate,
      usSitusAssetsUsdApprox: 0,
      exemptionUsd: usRules.exemptionUsd,
      exemptionTwdRef,
      excessTwd: 0,
      estimatedUsEstateTaxUsd: 0,
      estimatedUsEstateTaxTwd: 0,
      marginalUsRatePct: 0,
      atRisk: false
    };
  }

  const assetsUsd = divFloor(usSitusAssetsTwd, rate);
  const excessTwd = Math.max(0, usSitusAssetsTwd - exemptionTwdRef);
  if (assetsUsd <= usRules.exemptionUsd) {
    return {
      usSitusAssetsTwd,
      usdTwdRate: rate,
      usSitusAssetsUsdApprox: assetsUsd,
      exemptionUsd: usRules.exemptionUsd,
      exemptionTwdRef,
      excessTwd: 0,
      estimatedUsEstateTaxUsd: 0,
      estimatedUsEstateTaxTwd: 0,
      marginalUsRatePct: 0,
      atRisk: false
    };
  }

  const prog = computeProgressiveTax(assetsUsd, usRules.bracketsUsd);
  const netTaxUsd = Math.max(0, prog.tax - usRules.unifiedCreditUsd);
  return {
    usSitusAssetsTwd,
    usdTwdRate: rate,
    usSitusAssetsUsdApprox: assetsUsd,
    exemptionUsd: usRules.exemptionUsd,
    exemptionTwdRef,
    excessTwd,
    estimatedUsEstateTaxUsd: netTaxUsd,
    estimatedUsEstateTaxTwd: netTaxUsd * rate,
    marginalUsRatePct: prog.marginalRatePct,
    atRisk: netTaxUsd > 0
  };
}

/**
 * Evaluate Taiwan domestic dividend taxation (merged 8.5% vs separate 28%),
 * 2nd-generation NHI supplementary premium (2.11%), overseas income & unified AMT (1M / 7.5M / 20%),
 * cross-generational high-dividend stock gifting tax arbitrage, and US Situs estate tax exposure.
 */
export function evaluateIncomeDividendAndOverseasTax(input = {}) {
  const { adYear, rules } = resolveTaxYear(input.taxYear ?? 2027);
  const regularTaxableNetIncome = requireNonNegInt(
    input.regularTaxableNetIncome ?? 0,
    'regularTaxableNetIncome'
  );
  const domesticDividend = requireNonNegInt(input.domesticDividend ?? 0, 'domesticDividend');
  const dividendPayoutCount = Math.max(
    1,
    requireNonNegInt(input.dividendPayoutCount ?? 4, 'dividendPayoutCount')
  );
  const overseasIncome = requireNonNegInt(input.overseasIncome ?? 0, 'overseasIncome');
  const excessInsuranceDeathBenefit = requireNonNegInt(
    input.excessInsuranceDeathBenefit ?? 0,
    'excessInsuranceDeathBenefit'
  );
  const otherBasicIncome = requireNonNegInt(input.otherBasicIncome ?? 0, 'otherBasicIncome');
  const taiwanDividendStockValue = requireNonNegInt(
    input.taiwanDividendStockValue ?? 0,
    'taiwanDividendStockValue'
  );
  const dividendYieldPerMille = Math.max(
    1,
    requireNonNegInt(input.dividendYieldPerMille ?? 50, 'dividendYieldPerMille')
  );
  const adultChildrenCount = requireNonNegInt(input.adultChildrenCount ?? 0, 'adultChildrenCount');
  const childMarginalRatePct = requireNonNegInt(
    input.childMarginalRatePct ?? 5,
    'childMarginalRatePct'
  );
  const planningYears = Math.max(1, requireNonNegInt(input.planningYears ?? 8, 'planningYears'));
  const usSitusAssetsTwd = requireNonNegInt(input.usSitusAssetsTwd ?? 0, 'usSitusAssetsTwd');
  const usdTwdRate = Math.max(
    1,
    requireNonNegInt(input.usdTwdRate ?? TAX_RULES.usSitusNraEstate.defaultUsdTwdRate, 'usdTwdRate')
  );

  // 1. Current household dividend choice + unified AMT
  const currentTax = evaluateHouseholdIncomeAndAmt({
    regularTaxableNetIncome,
    domesticDividend,
    overseasIncome,
    excessInsuranceDeathBenefit,
    otherBasicIncome,
    rules
  });

  // 2. 2nd-generation NHI supplementary premium on domestic dividends
  const nhiRules = rules.incomeTax.nhi2;
  const nhiSummary = calculateDividendNhi2(domesticDividend, dividendPayoutCount, nhiRules);
  const minPayoutsToAvoidNhi =
    domesticDividend > 0 ? divFloor(domesticDividend, nhiRules.singlePayoutThreshold - 1) + 1 : 0;

  // 3. Overseas income AMT staging (keep annual realized overseas income < NT$1,000,000 or within AMT headroom)
  const stagedOverseasEval = evaluateHouseholdIncomeAndAmt({
    regularTaxableNetIncome,
    domesticDividend,
    overseasIncome: 0,
    excessInsuranceDeathBenefit,
    otherBasicIncome,
    rules
  });
  const annualOverseasAmtSaving = Math.max(
    0,
    currentTax.optimalOption.additionalAmt - stagedOverseasEval.optimalOption.additionalAmt
  );
  const nonOverseasBasicIncome =
    currentTax.optimalOption.basicIncome - currentTax.overseasAmtIncluded;
  const amtHeadroomBeforeOverseas = Math.max(
    0,
    rules.amt.basicIncomeExemption - nonOverseasBasicIncome
  );

  // 4. Cross-generational high-dividend stock gifting arbitrage (within annual statutory gift exemption)
  const effectiveStockValue =
    taiwanDividendStockValue > 0
      ? taiwanDividendStockValue
      : domesticDividend > 0
        ? mulDivRound(domesticDividend, 1000, dividendYieldPerMille)
        : 0;
  const effectiveYieldPerMille =
    effectiveStockValue > 0 && domesticDividend > 0
      ? Math.max(1, mulDivRound(domesticDividend, 1000, effectiveStockValue))
      : dividendYieldPerMille;

  const yearlyArbitrage = [];
  let cumulativeStockGifted = 0;
  let cumulativeTaxSaving = 0;
  let cumulativeDividendCompoundedOut = 0;

  if (domesticDividend > 0 && adultChildrenCount > 0 && effectiveStockValue > 0) {
    for (let i = 0; i < planningYears; i += 1) {
      const year = adYear + i;
      const { rules: yrRules } = resolveTaxYear(year);
      const giftThisYear = Math.min(
        yrRules.giftExemption,
        Math.max(0, effectiveStockValue - cumulativeStockGifted)
      );
      cumulativeStockGifted += giftThisYear;

      const shiftedDividend =
        cumulativeStockGifted >= effectiveStockValue
          ? domesticDividend
          : Math.min(
              domesticDividend,
              mulDivRound(cumulativeStockGifted, effectiveYieldPerMille, 1000)
            );
      const remainingParentDividend = Math.max(0, domesticDividend - shiftedDividend);

      // Exact parent tax + NHI after shifting dividend to adult children
      const parentAfter = evaluateHouseholdIncomeAndAmt({
        regularTaxableNetIncome,
        domesticDividend: remainingParentDividend,
        overseasIncome,
        excessInsuranceDeathBenefit,
        otherBasicIncome,
        rules: yrRules
      });
      const parentNhiAfter = calculateDividendNhi2(
        remainingParentDividend,
        dividendPayoutCount,
        yrRules.incomeTax.nhi2
      );
      const parentBeforeYr = evaluateHouseholdIncomeAndAmt({
        regularTaxableNetIncome,
        domesticDividend,
        overseasIncome,
        excessInsuranceDeathBenefit,
        otherBasicIncome,
        rules: yrRules
      });
      const parentNhiBeforeYr = calculateDividendNhi2(
        domesticDividend,
        dividendPayoutCount,
        yrRules.incomeTax.nhi2
      );

      const parentTaxSaved =
        parentBeforeYr.optimalOption.totalTax -
        parentAfter.optimalOption.totalTax +
        (parentNhiBeforeYr.nhiPayable - parentNhiAfter.nhiPayable);

      // Children's incremental income tax + NHI (each adult child files independently & gets 8.5% cap 80k)
      const baseChildDiv = divFloor(shiftedDividend, adultChildrenCount);
      const remChildDiv = shiftedDividend - baseChildDiv * adultChildrenCount;
      let childrenNetTax = 0;
      for (let c = 0; c < adultChildrenCount; c += 1) {
        const cDiv = c < remChildDiv ? baseChildDiv + 1 : baseChildDiv;
        const cGrossTax = percentOf(cDiv, childMarginalRatePct);
        const cCredit85 = Math.min(
          yrRules.incomeTax.dividend.creditCap,
          mulDivRound(cDiv, yrRules.incomeTax.dividend.creditRatePerMille, 1000)
        );
        const cNhi = calculateDividendNhi2(cDiv, dividendPayoutCount, yrRules.incomeTax.nhi2).nhiPayable;
        childrenNetTax += cGrossTax - cCredit85 + cNhi;
      }

      const netSavingThisYear = Math.max(0, parentTaxSaved - childrenNetTax);
      cumulativeTaxSaving += netSavingThisYear;
      cumulativeDividendCompoundedOut += shiftedDividend;

      yearlyArbitrage.push({
        year,
        rocYear: year - 1911,
        stockGiftThisYear: giftThisYear,
        cumulativeStockGifted,
        shiftedDividend,
        parentTaxSaved,
        childrenNetTax,
        netTaxSaving: netSavingThisYear
      });
    }
  }

  const steadyStateAnnualDividendSaving =
    yearlyArbitrage.length > 0 ? yearlyArbitrage[yearlyArbitrage.length - 1].netTaxSaving : 0;

  // 5. US Situs Estate Tax exposure audit
  const usSitusAudit = evaluateUsSitusRisk(usSitusAssetsTwd, usdTwdRate);

  // 6. Warnings & actionable flags
  const warnings = [];
  if (currentTax.optimalMode === 'separate_28' && domesticDividend > 0) {
    warnings.push({
      code: 'DIVIDEND_SEPARATE_28_AMT_INCLUSION',
      severity: 'info',
      law: '所得稅法 §15、所得基本稅額條例 §12 I',
      message: `本戶股利採 28% 分開計稅較合併計稅省下 ${formatTwd(currentTax.dividendModeSaving)}／年；請留意該筆分開計稅股利 ${formatTwd(domesticDividend)} 依法須全額計入基本所得額，與海外所得及保單給付共用 750 萬免稅額。`
    });
  }
  if (nhiSummary.nhiPayable > 0) {
    warnings.push({
      code: 'NHI2_DIVIDEND_PREMIUM_TRIGGERED',
      severity: 'warning',
      law: '全民健康保險法 §31（單筆達 2 萬元扣 2.11%）',
      message: `全年台股股利預估被扣二代健保補充保費 ${formatTwd(nhiSummary.nhiPayable)}（共 ${nhiSummary.taxablePayoutCount} 筆達 2 萬門檻）；若改採季配／分散標的或分年贈股給成年子女，使單筆配息壓低於 NT$20,000，即可合法省下補充保費。`
    });
  }
  if (overseasIncome >= rules.amt.overseasInclusionThreshold) {
    const severity = currentTax.optimalOption.additionalAmt > 0 ? 'red' : 'warning';
    warnings.push({
      code: 'OVERSEAS_INCOME_AMT_THRESHOLD_HIT',
      severity,
      law: '所得基本稅額條例 §12 I(1)、§13',
      message:
        currentTax.optimalOption.additionalAmt > 0
          ? `全戶海外所得 ${formatTwd(overseasIncome)} 已達 100 萬門檻且全額計入基本所得額，本年度須補繳最低稅負（AMT）${formatTwd(currentTax.optimalOption.additionalAmt)}！若透過年底分年實現獲利／損益互抵將單年海外所得壓低於 100 萬，可立即省下 ${formatTwd(annualOverseasAmtSaving)}／年，並務必保存海外券商買進成本對帳單（免被按成交價 20% 核定）。`
          : `全戶海外所得 ${formatTwd(overseasIncome)} 已達 100 萬申報計入門檻（目前尚未超過 750 萬免稅額或一般所得稅額，AMT 補稅為 NT$0），但仍須依法填報個人基本所得額申報表並保留買賣成本憑證。`
    });
  }
  if (usSitusAudit.atRisk) {
    warnings.push({
      code: 'US_SITUS_ESTATE_TAX_RISK',
      severity: 'red',
      law: '美國內地稅法 IRC §2101 / §2102（非美籍 NRA 免稅額僅 US$60,000）',
      message: `直接持有美國註冊股票／美股 ETF 市值 ${formatTwd(usSitusAssetsTwd)}（約 US$${usSitusAudit.usSitusAssetsUsdApprox.toLocaleString('en-US')}，參考匯率 ${usdTwdRate}），超過非美籍 US$60,000（約 ${formatTwd(usSitusAudit.exemptionTwdRef)}）免稅門檻，身故恐面臨預估 ${formatTwd(usSitusAudit.estimatedUsEstateTaxTwd)}（最高邊際 ${usSitusAudit.marginalUsRatePct}%）美國遺產稅與帳戶凍結！建議分年轉倉為愛爾蘭註冊 UCITS 累積型 ETF（如 VWRA／CSPX）或台灣註冊 ETF（同時降股息預扣稅 30%→15% 且不主動產生年度海外配息）。`
    });
  }

  const citations = [
    `所得稅法 §15（${adYear}／民國 ${rules.rocYear} 年股利合併計稅 8.5% 抵減上限 NT$80,000 vs 28% 分開計稅）`,
    `所得基本稅額條例 §12、§13（全戶海外所得 ≥ NT$1,000,000 全額計入、28% 分開計稅股利計入、免稅額 NT$7,500,000、稅率 20%）`,
    '全民健康保險法 §31（股利單筆給付達 NT$20,000 扣繳 2.11% 補充保費，單筆上限 1,000 萬元）',
    '美國內地稅法 IRC §2101 / §2102（非美籍人士直接持有美國境內資產免稅額僅 US$60,000，超額課徵 26%–40% 美國遺產稅）'
  ];

  return {
    adYear,
    rocYear: rules.rocYear,
    inputs: {
      regularTaxableNetIncome,
      domesticDividend,
      dividendPayoutCount,
      overseasIncome,
      excessInsuranceDeathBenefit,
      otherBasicIncome,
      taiwanDividendStockValue: effectiveStockValue,
      dividendYieldPerMille: effectiveYieldPerMille,
      adultChildrenCount,
      childMarginalRatePct,
      planningYears,
      usSitusAssetsTwd,
      usdTwdRate
    },
    mergedOption: currentTax.mergedOption,
    separateOption: currentTax.separateOption,
    optimalDividendMode: currentTax.optimalMode,
    optimalIncomeAndAmtTax: currentTax.optimalOption.totalTax,
    optimalAdditionalAmt: currentTax.optimalOption.additionalAmt,
    optimalBasicIncome: currentTax.optimalOption.basicIncome,
    dividendModeSaving: currentTax.dividendModeSaving,
    nhiSummary: {
      ...nhiSummary,
      singlePayoutThreshold: nhiRules.singlePayoutThreshold,
      minPayoutsToAvoidNhi
    },
    overseasSummary: {
      overseasIncome,
      inclusionThreshold: rules.amt.overseasInclusionThreshold,
      includedInAmt: currentTax.overseasAmtIncluded,
      amtExemption: rules.amt.basicIncomeExemption,
      amtHeadroomBeforeOverseas,
      annualOverseasAmtSaving
    },
    crossGenDividendArbitrage: {
      effectiveStockValue,
      effectiveYieldPerMille,
      adultChildrenCount,
      childMarginalRatePct,
      planningYears,
      totalStockGifted: cumulativeStockGifted,
      steadyStateAnnualTaxSaving: steadyStateAnnualDividendSaving,
      cumulativePlanningTaxSaving: cumulativeTaxSaving,
      cumulativeDividendCompoundedOut,
      yearlySchedule: yearlyArbitrage
    },
    usSitusAudit,
    totalAnnualPotentialSaving:
      currentTax.dividendModeSaving +
      annualOverseasAmtSaving +
      steadyStateAnnualDividendSaving,
    totalPlanningPeriodIncomeAndAmtSaving:
      cumulativeTaxSaving + annualOverseasAmtSaving * planningYears,
    warnings,
    citations
  };
}
