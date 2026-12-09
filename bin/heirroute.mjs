#!/usr/bin/env node
import fs from 'node:fs';
import {
  calculateEstateTax,
  calculateGiftTax,
  calculatePropertyTransfer,
  evaluateIncomeDividendAndOverseasTax,
  evaluateInsurancePolicies,
  formatTwd,
  resolveTaxYear,
  TAX_RULES
} from '../packages/core/src/index.mjs';

function printHelp() {
  console.log(`傳稅策 HeirRoute CLI v0.1.0 — 台灣遺贈稅與房地稅確定性法規引擎（MIT 開源核心）

用法:
  heirroute rules [--year 2026|2027|115|116] [--json]
  heirroute estate --input <file.json> [--json]
  heirroute gift --input <file.json> [--json]
  heirroute property --input <file.json> [--json]
  heirroute insurance --input <file.json> [--json]
  heirroute income --input <file.json> [--json]

範例:
  heirroute rules --year 2027
  heirroute estate --input examples/wang-estate-2027.json
  heirroute property --input examples/wang-gift-property.json --json

免責聲明: 本工具僅供確定性法規試算與專業複核準備，不構成會計師、律師或地政士執業意見。`);
}

function parseArgs(argv) {
  const args = argv.slice(2);
  const cmd = args[0] || 'help';
  const flags = {};
  for (let i = 1; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--json') {
      flags.json = true;
    } else if (a === '--help' || a === '-h') {
      flags.help = true;
    } else if (a.startsWith('--') && i + 1 < args.length) {
      flags[a.slice(2)] = args[i + 1];
      i += 1;
    }
  }
  return { cmd, flags };
}

function loadInputJson(inputPath) {
  if (!inputPath) {
    console.error('錯誤：請以 --input <file.json> 指定輸入 JSON 檔案。');
    process.exit(2);
  }
  const raw = fs.readFileSync(inputPath, 'utf8');
  return JSON.parse(raw);
}

function printWarnings(warnings) {
  if (!warnings || warnings.length === 0) return;
  console.log('\n[合規與查稅紅燈警示]');
  for (const w of warnings) {
    const tag = w.severity === 'red' ? '🔴 RED' : w.severity === 'warning' ? '🟡 WARN' : 'ℹ️ INFO';
    console.log(`  ${tag} [${w.code}] (${w.law}): ${w.message}`);
  }
}

function main() {
  const { cmd, flags } = parseArgs(process.argv);
  if (flags.help || cmd === 'help' || cmd === '--help' || cmd === '-h') {
    printHelp();
    process.exit(0);
  }

  if (cmd === 'rules') {
    const res = resolveTaxYear(flags.year || 2027);
    if (flags.json) {
      console.log(JSON.stringify({ ...res, effectiveSources: TAX_RULES.effectiveSources }, null, 2));
      return;
    }
    const r = res.rules;
    console.log(`=== 台灣遺產稅／贈與稅法定標準（西元 ${res.adYear} / 民國 ${r.rocYear} 年）===`);
    console.log(`遺產稅免稅額      : ${formatTwd(r.estateExemption)}（因公殉職 ${formatTwd(r.estateExemptionDutyDeath)}）`);
    console.log(`贈與稅年度免稅額  : ${formatTwd(r.giftExemption)}（父母雙親合計 ${formatTwd(r.giftExemption * 2)}）`);
    console.log(`子女婚嫁不計入    : 父母各 ${formatTwd(r.marriageGiftExclusion)}（§20 I(7)）`);
    console.log(`配偶扣除額        : ${formatTwd(r.deductions.spouse)}`);
    console.log(`直系卑親屬扣除額  : 每人 ${formatTwd(r.deductions.linealDescendant)}（未成年按距 18 歲每年加扣）`);
    console.log(`父母／喪葬費扣除  : 父母每人 ${formatTwd(r.deductions.parent)} ／ 喪葬費定額 ${formatTwd(r.deductions.funeral)}`);
    console.log(`重度以上身障扣除  : 每人 ${formatTwd(r.deductions.severeDisability)}`);
    console.log(`遺產稅級距        : ≤5,621萬 10% ｜ 5,621萬–11,242萬 15% ｜ >11,242萬 20%`);
    console.log(`贈與稅級距        : ≤2,811萬 10% ｜ 2,811萬–5,621萬 15%  ｜ >5,621萬 20%`);
    console.log(`保險 AMT 門檻     : 死亡給付免計入 ${formatTwd(r.amt.deathBenefitExclusion)} ｜ 基本所得免稅額 ${formatTwd(r.amt.basicIncomeExemption)}（20%）`);
    return;
  }

  if (cmd === 'estate') {
    const input = loadInputJson(flags.input);
    const out = calculateEstateTax(input);
    if (flags.json) {
      console.log(JSON.stringify(out, null, 2));
      return;
    }
    console.log(`=== 台灣遺產稅確定性試算（西元 ${out.adYear} / 民國 ${out.rocYear} 年）===`);
    console.log(`現存應稅遺產      : ${formatTwd(out.actualTaxableEstatePresent)}`);
    console.log(`死亡前 2 年擬制遺產: ${formatTwd(out.deemedEstateTotal)}`);
    console.log(`遺產總額          : ${formatTwd(out.grossEstateTotal)}`);
    console.log(`免稅額            : ${formatTwd(out.exemption)}`);
    console.log(`各項扣除額合計    : ${formatTwd(out.deductions.total)}（含配偶請求權 ${formatTwd(out.deductions.spousalClaim)}）`);
    console.log(`課稅遺產淨額      : ${formatTwd(out.taxableEstateNet)}（邊際稅率 ${out.marginalRatePct}%）`);
    console.log(`§11 II 扣抵稅額   : ${formatTwd(out.lookbackTaxCreditApplied)}`);
    console.log(`應納遺產稅總額    : ${formatTwd(out.totalEstateTaxPayable)}`);
    if (out.deemedEstateTotal > 0) {
      console.log(`§6 納稅義務分拆   : 遺產繼承人 ${formatTwd(out.taxpayerSplit.estateHeirsTaxShare)} ｜ 配偶受贈人 ${formatTwd(out.taxpayerSplit.spouseDoneeTaxShare)} ｜ 其他受贈人 ${formatTwd(out.taxpayerSplit.otherDoneesTaxShare)}`);
    }
    printWarnings(out.warnings);
    return;
  }

  if (cmd === 'gift') {
    const input = loadInputJson(flags.input);
    const out = calculateGiftTax(input);
    if (flags.json) {
      console.log(JSON.stringify(out, null, 2));
      return;
    }
    console.log(`=== 台灣贈與稅確定性試算（西元 ${out.adYear} / 民國 ${out.rocYear} 年）===`);
    console.log(`贈與總額          : ${formatTwd(out.grossGift)}`);
    console.log(`不計入贈與總額    : ${formatTwd(out.exclusionsTotal)}`);
    console.log(`受贈人負擔稅費扣除: ${formatTwd(out.deductibleTransferTaxes)}`);
    console.log(`年度免稅額        : ${formatTwd(out.giftExemption)}`);
    console.log(`課稅贈與淨額      : ${formatTwd(out.taxableGiftNet)}（邊際稅率 ${out.marginalRatePct}%）`);
    console.log(`應納贈與稅額      : ${formatTwd(out.giftTaxPayable)}`);
    printWarnings(out.warnings);
    return;
  }

  if (cmd === 'property') {
    const input = loadInputJson(flags.input);
    const out = calculatePropertyTransfer(input);
    if (flags.json) {
      console.log(JSON.stringify(out, null, 2));
      return;
    }
    console.log(`=== 不動產單路徑移轉＋未來出售稅負試算（模式：${out.transferMode}）===`);
    console.log(`房地課稅現值合計  : ${formatTwd(out.assessedTotal)}`);
    console.log(`土地增值稅        : ${formatTwd(out.lvit.lvitPayable)}（調整後前次現值 ${formatTwd(out.lvit.adjustedPriorValue)}，CPI ${out.lvit.cpiPerMille / 10}%）`);
    console.log(`契稅 (6%)         : ${formatTwd(out.deedTaxPayable)}`);
    console.log(`贈與稅            : ${formatTwd(out.giftTaxPayable)}`);
    console.log(`未來出售稅負      : ${formatTwd(out.resale.resaleTaxPayable)}（稅制：${out.resale.regime}，稅率 ${out.resale.appliedRatePct}%，11004529190 扣抵 ${formatTwd(out.resale.ruling11004529190Deduction)}）`);
    console.log(`不動產生命週期總稅: ${formatTwd(out.propertyLifecycleTaxes)}`);
    printWarnings(out.warnings);
    return;
  }

  if (cmd === 'insurance') {
    const input = loadInputJson(flags.input);
    const out = evaluateInsurancePolicies(input);
    if (flags.json) {
      console.log(JSON.stringify(out, null, 2));
      return;
    }
    console.log(`=== 人壽保險 AMT 與實質課稅八大態樣檢核（西元 ${out.adYear} / 民國 ${out.rocYear} 年）===`);
    for (const p of out.policyReports) {
      const flagNames = p.triggeredFlags.map((f) => f.name).join('、') || '無觸發';
      console.log(`- ${p.name}（給付 ${formatTwd(p.payoutAmount)}）：風險=${p.substantiveRiskLevel.toUpperCase()}（${p.triggeredCount} 項：${flagNames}）`);
    }
    console.log(`合規情境 AMT 應補繳: ${formatTwd(out.amtSummary.additionalAmtPayable)}（死亡給付合計 ${formatTwd(out.amtSummary.totalDeathBenefitEligibleForAmt)}，免計入 ${formatTwd(out.amtSummary.deathBenefitExclusion)}）`);
    console.log(`高危實質課稅風險額 : ${formatTwd(out.estateInclusionRiskBySubstantiveTaxation)}`);
    return;
  }

  if (cmd === 'income') {
    const input = loadInputJson(flags.input);
    const out = evaluateIncomeDividendAndOverseasTax(input);
    if (flags.json) {
      console.log(JSON.stringify(out, null, 2));
      return;
    }
    console.log(`=== 股利、海外所得與 AMT 綜合節稅試算（西元 ${out.adYear} / 民國 ${out.rocYear} 年）===`);
    console.log(`股利最優申報方式  : ${out.optimalDividendMode === 'merged' ? '合併計稅（8.5% 抵減上限 8 萬）' : '28% 分開計稅'}（省稅 ${formatTwd(out.dividendModeSaving)}／年）`);
    console.log(`合併計稅總稅（含AMT）: ${formatTwd(out.mergedOption.totalTax)} ｜ 28% 分開計稅總稅（含AMT）: ${formatTwd(out.separateOption.totalTax)}`);
    console.log(`二代健保補充保費  : ${formatTwd(out.nhiSummary.nhiPayable)}（${out.nhiSummary.taxablePayoutCount} 筆達 2 萬門檻）`);
    console.log(`海外所得計入 AMT  : ${formatTwd(out.overseasSummary.includedInAmt)}（AMT 應補繳 ${formatTwd(out.optimalAdditionalAmt)}，分年實現可省 ${formatTwd(out.overseasSummary.annualOverseasAmtSaving)}／年）`);
    console.log(`跨代分年贈股累計省稅: ${formatTwd(out.crossGenDividendArbitrage.cumulativePlanningTaxSaving)}（${out.crossGenDividendArbitrage.planningYears} 年累計移轉股票 ${formatTwd(out.crossGenDividendArbitrage.totalStockGifted)}）`);
    if (out.usSitusAudit.atRisk) {
      console.log(`美國遺產稅曝險    : 預估 ${formatTwd(out.usSitusAudit.estimatedUsEstateTaxTwd)}（超額資產 ${formatTwd(out.usSitusAudit.excessTwd)}，最高邊際 ${out.usSitusAudit.marginalUsRatePct}%）`);
    }
    printWarnings(out.warnings);
    return;
  }

  console.error(`未知指令: ${cmd}`);
  printHelp();
  process.exit(2);
}

main();
