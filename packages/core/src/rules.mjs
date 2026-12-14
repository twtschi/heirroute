/**
 * Browser- and Node-compatible canonical Taiwan tax rules & DGBAS CPI table.
 * Unit tests verify 100% byte-level structural parity with
 * packages/core/rules/tax-rules-tw.json and packages/core/rules/cpi-tw.json.
 */

export const TAX_RULES = {
  schemaVersion: '1.0.0',
  jurisdiction: 'TW',
  currency: 'TWD',
  effectiveSources: [
    '財政部 115 年 12 月 1 日公告（116 年發生之繼承或贈與案件免稅額隨 CPI 累計上漲 11.91% 調整）',
    '總統 115 年 9 月 11 日公布《遺產及贈與稅法》部分條文修正案（落實 113 年憲判字第 11 號）',
    '財政部台財稅字第 11504672310 號公告（116 年度所得基本稅額條例金額）',
    '財政部 114/115 年度綜合所得稅免稅額、扣除額及課稅級距 CPI 調整公告（115/116 年度相同）',
    '財政部 110 年 7 月 27 日台財稅字第 11004529190 號令',
    '財政部 109 年 7 月 15 日台財稅字第 10904601200 號令',
    '財政部 110 年 6 月 11 日台財稅字第 11004575360 號令',
    '《所得稅法》第 15 條（股利 8.5% 抵減上限 8 萬／28% 分開計稅）；《所得基本稅額條例》第 12、13 條（海外所得 100 萬門檻、750 萬免稅額、20%）；《全民健康保險法》第 31 條（股利單筆 2 萬起扣 2.11%）',
    '《土地稅法》第 28、28-2、32、33、34 條；《契稅條例》第 3 條；《所得稅法》第 4-4、4-5、14-4、14-5 條；《民法》第 12、1030-1、1138、1144、1223 條'
  ],
  adultAge: 18,
  lookbackYears: 2,
  claimFulfillmentYears: 1,
  agriControlYears: 5,
  years: {
    '2025': {
      rocYear: 114,
      estateExemption: 13330000,
      estateExemptionDutyDeath: 26660000,
      giftExemption: 2440000,
      marriageGiftExclusion: 1000000,
      deductions: {
        spouse: 5530000,
        linealDescendant: 560000,
        parent: 1380000,
        severeDisability: 6930000,
        dependentSiblingOrGrandparent: 560000,
        funeral: 1380000
      },
      exclusions: {
        dailyUseGoods: 1000000,
        professionalTools: 560000
      },
      estateBrackets: [
        { upTo: 56210000, ratePct: 10, progressiveDiff: 0 },
        { upTo: 112420000, ratePct: 15, progressiveDiff: 2810500 },
        { upTo: null, ratePct: 20, progressiveDiff: 8431500 }
      ],
      giftBrackets: [
        { upTo: 28110000, ratePct: 10, progressiveDiff: 0 },
        { upTo: 56210000, ratePct: 15, progressiveDiff: 1405500 },
        { upTo: null, ratePct: 20, progressiveDiff: 4216000 }
      ],
      amt: {
        deathBenefitExclusion: 37400000,
        basicIncomeExemption: 7500000,
        overseasInclusionThreshold: 1000000,
        ratePct: 20
      },
      incomeTax: {
        personalExemption: 97000,
        standardDeductionSingle: 131000,
        standardDeductionMarried: 262000,
        salaryDeductionCap: 218000,
        brackets: [
          { upTo: 590000, ratePct: 5, progressiveDiff: 0 },
          { upTo: 1330000, ratePct: 12, progressiveDiff: 41300 },
          { upTo: 2660000, ratePct: 20, progressiveDiff: 147700 },
          { upTo: 4980000, ratePct: 30, progressiveDiff: 413700 },
          { upTo: null, ratePct: 40, progressiveDiff: 911700 }
        ],
        dividend: {
          creditRatePerMille: 85,
          creditCap: 80000,
          separateRatePct: 28
        },
        nhi2: {
          ratePerTenThousand: 211,
          singlePayoutThreshold: 20000,
          singlePayoutCap: 10000000
        }
      }
    },
    '2026': {
      rocYear: 115,
      estateExemption: 13330000,
      estateExemptionDutyDeath: 26660000,
      giftExemption: 2440000,
      marriageGiftExclusion: 1000000,
      deductions: {
        spouse: 5530000,
        linealDescendant: 560000,
        parent: 1380000,
        severeDisability: 6930000,
        dependentSiblingOrGrandparent: 560000,
        funeral: 1380000
      },
      exclusions: {
        dailyUseGoods: 1000000,
        professionalTools: 560000
      },
      estateBrackets: [
        { upTo: 56210000, ratePct: 10, progressiveDiff: 0 },
        { upTo: 112420000, ratePct: 15, progressiveDiff: 2810500 },
        { upTo: null, ratePct: 20, progressiveDiff: 8431500 }
      ],
      giftBrackets: [
        { upTo: 28110000, ratePct: 10, progressiveDiff: 0 },
        { upTo: 56210000, ratePct: 15, progressiveDiff: 1405500 },
        { upTo: null, ratePct: 20, progressiveDiff: 4216000 }
      ],
      amt: {
        deathBenefitExclusion: 37400000,
        basicIncomeExemption: 7500000,
        overseasInclusionThreshold: 1000000,
        ratePct: 20
      },
      incomeTax: {
        personalExemption: 101000,
        standardDeductionSingle: 136000,
        standardDeductionMarried: 272000,
        salaryDeductionCap: 227000,
        brackets: [
          { upTo: 610000, ratePct: 5, progressiveDiff: 0 },
          { upTo: 1380000, ratePct: 12, progressiveDiff: 42700 },
          { upTo: 2770000, ratePct: 20, progressiveDiff: 153100 },
          { upTo: 5190000, ratePct: 30, progressiveDiff: 430100 },
          { upTo: null, ratePct: 40, progressiveDiff: 949100 }
        ],
        dividend: {
          creditRatePerMille: 85,
          creditCap: 80000,
          separateRatePct: 28
        },
        nhi2: {
          ratePerTenThousand: 211,
          singlePayoutThreshold: 20000,
          singlePayoutCap: 10000000
        }
      }
    },
    '2027': {
      rocYear: 116,
      estateExemption: 14920000,
      estateExemptionDutyDeath: 29840000,
      giftExemption: 2730000,
      marriageGiftExclusion: 1000000,
      deductions: {
        spouse: 5530000,
        linealDescendant: 560000,
        parent: 1380000,
        severeDisability: 6930000,
        dependentSiblingOrGrandparent: 560000,
        funeral: 1380000
      },
      exclusions: {
        dailyUseGoods: 1000000,
        professionalTools: 560000
      },
      estateBrackets: [
        { upTo: 56210000, ratePct: 10, progressiveDiff: 0 },
        { upTo: 112420000, ratePct: 15, progressiveDiff: 2810500 },
        { upTo: null, ratePct: 20, progressiveDiff: 8431500 }
      ],
      giftBrackets: [
        { upTo: 28110000, ratePct: 10, progressiveDiff: 0 },
        { upTo: 56210000, ratePct: 15, progressiveDiff: 1405500 },
        { upTo: null, ratePct: 20, progressiveDiff: 4216000 }
      ],
      amt: {
        deathBenefitExclusion: 37400000,
        basicIncomeExemption: 7500000,
        overseasInclusionThreshold: 1000000,
        ratePct: 20
      },
      incomeTax: {
        personalExemption: 101000,
        standardDeductionSingle: 136000,
        standardDeductionMarried: 272000,
        salaryDeductionCap: 227000,
        brackets: [
          { upTo: 610000, ratePct: 5, progressiveDiff: 0 },
          { upTo: 1380000, ratePct: 12, progressiveDiff: 42700 },
          { upTo: 2770000, ratePct: 20, progressiveDiff: 153100 },
          { upTo: 5190000, ratePct: 30, progressiveDiff: 430100 },
          { upTo: null, ratePct: 40, progressiveDiff: 949100 }
        ],
        dividend: {
          creditRatePerMille: 85,
          creditCap: 80000,
          separateRatePct: 28
        },
        nhi2: {
          ratePerTenThousand: 211,
          singlePayoutThreshold: 20000,
          singlePayoutCap: 10000000
        }
      }
    }
  },
  usSitusNraEstate: {
    exemptionUsd: 60000,
    unifiedCreditUsd: 13000,
    defaultUsdTwdRate: 32,
    bracketsUsd: [
      { upTo: 10000, ratePct: 18, progressiveDiff: 0 },
      { upTo: 20000, ratePct: 20, progressiveDiff: 200 },
      { upTo: 40000, ratePct: 22, progressiveDiff: 600 },
      { upTo: 60000, ratePct: 24, progressiveDiff: 1400 },
      { upTo: 80000, ratePct: 26, progressiveDiff: 2600 },
      { upTo: 100000, ratePct: 28, progressiveDiff: 4200 },
      { upTo: 150000, ratePct: 30, progressiveDiff: 6200 },
      { upTo: 250000, ratePct: 32, progressiveDiff: 9200 },
      { upTo: 500000, ratePct: 34, progressiveDiff: 14200 },
      { upTo: 750000, ratePct: 37, progressiveDiff: 29200 },
      { upTo: 1000000, ratePct: 39, progressiveDiff: 44200 },
      { upTo: null, ratePct: 40, progressiveDiff: 54200 }
    ]
  },
  realEstate: {
    oldRegimeCutoffDate: '2015-12-31',
    deedTaxRatePct: 6,
    lvit: {
      selfUseRatePct: 10,
      generalBrackets: [
        { minYears: 0,  r1Pct: 20, r2Pct: 30, r3Pct: 40, diff2Num: 10, diff3Num: 30, den: 100 },
        { minYears: 20, r1Pct: 20, r2Pct: 28, r3Pct: 36, diff2Num: 8,  diff3Num: 24, den: 100 },
        { minYears: 30, r1Pct: 20, r2Pct: 27, r3Pct: 34, diff2Num: 7,  diff3Num: 21, den: 100 },
        { minYears: 40, r1Pct: 20, r2Pct: 26, r3Pct: 32, diff2Num: 6,  diff3Num: 18, den: 100 }
      ]
    },
    houseLandTax2: {
      selfUseExemption: 4000000,
      selfUseRatePct: 10,
      selfUseMinYears: 6,
      involuntarySaleRatePct: 20,
      defaultExpenseRatePct: 3,
      defaultExpenseCap: 300000,
      holdingRates: [
        { maxYearsInclusive: 2, ratePct: 45 },
        { maxYearsInclusive: 5, ratePct: 35 },
        { maxYearsInclusive: 10, ratePct: 20 },
        { maxYearsInclusive: null, ratePct: 15 }
      ]
    }
  },
  insuranceSubstantivePatterns: [
    { code: 'ELDERLY_INSURED', name: '高齡投保', desc: '投保時年齡偏高（實務常以 70 歲以上為重點檢視門檻）' },
    { code: 'LUMP_SUM_PREMIUM', name: '躉繳投保', desc: '一次繳清大額保費，資金移轉動機顯著' },
    { code: 'SHORT_TERM_DEATH', name: '短期投保', desc: '投保後短期內（如 3 年內）即發生身故事故' },
    { code: 'INTENSIVE_POLICIES', name: '密集投保', desc: '短期間（如 2–3 年內）密集投保多張壽險保單' },
    { code: 'ILLNESS_INSURED', name: '帶病／重病投保', desc: '明知罹患重大疾病或重病臥床仍刻意投保' },
    { code: 'HUGE_COVERAGE', name: '鉅額投保', desc: '保險金額遠超常理保障需求或占總資產極高比例' },
    { code: 'DEBT_FUNDED', name: '舉債投保', desc: '向金融機構或他人借款籌措保費' },
    { code: 'PREMIUM_GE_BENEFIT', name: '保費高於或約等於保額', desc: '所繳總保費相當或高於身故保險金，喪失風險移轉本質' }
  ]
};

export const CPI_TABLE = {
  schemaVersion: '1.0.0',
  source: '行政院主計總處「各年月為基期之消費者物價總指數－稅務專用」（以 1000 代表 100.0%，純整數分子／分母 1000 運算避免浮點誤差）',
  denominator: 1000,
  monthlyPerMilleTo2026: {
    '2009-01': 1268,
    '2009-02': 1288,
    '2009-03': 1286,
    '2009-04': 1276,
    '2009-05': 1271,
    '2009-06': 1272,
    '2009-07': 1270,
    '2009-08': 1247,
    '2009-09': 1256,
    '2009-10': 1251,
    '2009-11': 1260,
    '2009-12': 1266
  },
  annualReferencePerMilleTo2026: {
    '1990': 1730,
    '1995': 1440,
    '2000': 1350,
    '2005': 1315,
    '2008': 1255,
    '2009': 1272,
    '2010': 1254,
    '2011': 1236,
    '2012': 1213,
    '2013': 1203,
    '2014': 1189,
    '2015': 1193,
    '2016': 1176,
    '2017': 1169,
    '2018': 1154,
    '2019': 1147,
    '2020': 1150,
    '2021': 1128,
    '2022': 1096,
    '2023': 1069,
    '2024': 1046,
    '2025': 1020,
    '2026': 1000,
    '2027': 1000
  }
};

/**
 * Resolve ROC/AD tax year rules. Years >= 2027 use the latest 2027 (ROC 116) schedule.
 * Accepts AD year (2025, 2026, 2027), ROC year (114, 115, 116), or ISO date string.
 * @param {number|string} yearOrDate
 */
export function resolveTaxYear(yearOrDate = 2027) {
  let adYear;
  if (typeof yearOrDate === 'string') {
    const m = yearOrDate.trim().match(/^(\d{3,4})/);
    if (!m) {
      throw new RangeError(`Invalid year or date: ${yearOrDate}`);
    }
    const raw = parseInt(m[1], 10);
    adYear = raw < 1911 ? raw + 1911 : raw;
  } else if (typeof yearOrDate === 'number' && Number.isInteger(yearOrDate)) {
    adYear = yearOrDate < 1911 ? yearOrDate + 1911 : yearOrDate;
  } else {
    throw new TypeError(`Invalid taxYear: ${yearOrDate}`);
  }

  if (adYear < 2025) {
    throw new RangeError(`Tax year ${adYear} is earlier than supported schedule (2025/ROC 114+)`);
  }
  const key = adYear >= 2027 ? '2027' : String(adYear);
  return {
    adYear,
    effectiveRuleYear: parseInt(key, 10),
    rules: TAX_RULES.years[key]
  };
}

/**
 * Look up integer per-mille CPI factor (1000 = 100.0%).
 * @param {string|number} acquiredDateOrYear e.g. '2009-06-15', '2009-06', or 2009
 * @returns {{ perMille: number, matchedKey: string, exactMonthly: boolean }}
 */
export function lookupCpiPerMille(acquiredDateOrYear) {
  const s = String(acquiredDateOrYear).trim();
  const ymMatch = s.match(/^(\d{4})-(\d{2})/);
  if (ymMatch) {
    const ym = `${ymMatch[1]}-${ymMatch[2]}`;
    if (CPI_TABLE.monthlyPerMilleTo2026[ym] !== undefined) {
      return { perMille: CPI_TABLE.monthlyPerMilleTo2026[ym], matchedKey: ym, exactMonthly: true };
    }
  }
  const yMatch = s.match(/^(\d{4})/);
  if (yMatch) {
    const y = yMatch[1];
    if (CPI_TABLE.annualReferencePerMilleTo2026[y] !== undefined) {
      return { perMille: CPI_TABLE.annualReferencePerMilleTo2026[y], matchedKey: y, exactMonthly: false };
    }
    const yearNum = parseInt(y, 10);
    if (yearNum >= 2026) {
      return { perMille: 1000, matchedKey: y, exactMonthly: false };
    }
    const keys = Object.keys(CPI_TABLE.annualReferencePerMilleTo2026)
      .map((k) => parseInt(k, 10))
      .sort((a, b) => a - b);
    let nearest = keys[0];
    for (const k of keys) {
      if (Math.abs(k - yearNum) < Math.abs(nearest - yearNum)) {
        nearest = k;
      }
    }
    return {
      perMille: CPI_TABLE.annualReferencePerMilleTo2026[String(nearest)],
      matchedKey: `nearest:${nearest}`,
      exactMonthly: false
    };
  }
  return { perMille: 1000, matchedKey: 'default', exactMonthly: false };
}
