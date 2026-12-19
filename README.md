# 傳稅策 HeirRoute (`heirroute`)

> **純本機、零上傳、全整數新台幣元運算的台灣遺產稅／贈與稅／房地合一稅 2.0／保單實質課稅確定性法規引擎與 CLI（MIT 開源核心）**

> **免架設現成 Hosted API 與 Remote MCP 服務**：不想在本機安裝 Node.js，或想直接讓 AI 助手（Claude Desktop／Cursor／OpenBot）呼叫台灣 114／115／116 年遺產稅與贈與稅確定性試算？請直接使用已部署上線的統一服務入口：**[OpenBot Tools Pro Portal — HeirRoute 傳稅策](https://openbot-pro-portal.stst55.workers.dev/?service=heirroute)**（免費即時領取 Sandbox Key，30 次／小時，免信用卡）。

[![License: MIT](https://img.shields.io/badge/License-MIT-0f766e.svg)](#授權與免責聲明)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A520.0.0-1e3a8a.svg)](#30-秒快速開始quickstart)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-16a34a.svg)](#核心特色)
[![Taiwan Tax Rules](https://img.shields.io/badge/Taiwan_Tax-115%2F116%E5%B9%B4%E9%9B%99%E5%88%B6-b45309.svg)](#支援法規與函令矩陣)

---

## 為什麼需要 HeirRoute？

坊間多數免費遺產稅計算機僅提供「單期靜態算稅」，無法回應資產超過免稅門檻的台灣家庭、財稅工程師與法規研究者最常踩雷的跨稅目邊界問題：

- **116 年（2027）新制切換**：財政部已於民國 115 年 12 月 1 日公告，116 年起遺產稅免稅額由 1,333 萬調升至 **1,492 萬元**、贈與稅免稅額由 244 萬調升至 **273 萬元**。
- **115/9/11 總統公布《遺產及贈與稅法》修法（落實 113 年憲判字第 11 號）**：死亡前 2 年贈與併入遺產（§15）後，改由各受贈人依 §6 按比例獨立納稅；§17-1 雖將 2 年內贈與配偶財產計入配偶剩餘財產差額分配請求權基礎，卻明定**「不得充當給付財產」**防弊條款。
- **104 年前老房生前贈與的連環稅負地雷**：把 104/12/31 前取得之房產直接生前贈與子女，不僅不可適用土地增值稅 §34 自用住宅 10%（須課 20%–40% 一般稅率，且須按 §32 主計總處稅務專用 CPI 調整前次現值），更會將未來出售從舊制洗入房地合一稅 2.0（須精算財政部台財稅字第 `11004529190` 號令之土增稅／契稅減除與施行細則 §19 自有資金舉證）。

**HeirRoute 開源核心**將上述中華民國最新稅法與財政部關鍵解釋令封裝為公開可審計程式庫與命令列工具（CLI）。

---

## 核心特色

- **零外部執行期依賴（`0` dependencies）**：僅需 Node.js ≥ 20，複製即跑，無需安裝任何第三方套件。
- **全 `BigInt` 整數新台幣元運算**：所有稅率、土地增值稅 CPI 千分比調整、累進差額皆採整數分子／分母運算，並以自動化靜態檢查確認核心財務計算 0 浮點字面值。
- **115／116 年雙制＋115/9/11 修法即時對照**：依案件發生年度自動切換 115 年（1,333 萬／244 萬）與 116 年新制（1,492 萬／273 萬），並納入 §6 受贈人比例分拆與 §17-1 防弊上限。
- **跨稅目聯動與 57 組法定黃金情境**：串聯遺產稅、贈與稅、土地增值稅（§32/§33/§34）、契稅、房地合一稅 2.0／舊制（台財稅字第 `11004529190`/`10904601200`/`11004575360` 號令）、保單 AMT 3,740 萬與民法 §1223 特留分警示。

---

## 核心架構與計算流程

```mermaid
flowchart LR
    A["輸入 JSON 資產與親屬參數<br/>(純本機讀取，零網路傳輸)"] --> B["年份與 CPI 規則解析<br/>(114/115/116 雙制 + 主計總處稅務 CPI)"]
    B --> C["遺產稅／贈與稅核心<br/>(115/9/11 §6 分拆 & §17-1 防弊上限)"]
    B --> D["不動產移轉與售房核心<br/>(土增 §32/§33 + 契稅 6% + 房地合一 2.0/舊制)"]
    B --> E["人壽保險合規核心<br/>(AMT 3,740萬/750萬 + 實質課稅八大態樣)"]
    C --> F["民法 §1144/§1223 特留分警示<br/>& 稅源流動性檢核"]
    D --> F
    E --> F
    F --> G["確定性新台幣整數元輸出<br/>(CLI 報表 / JSON / ESM 函式庫)"]
```

---

## 30 秒快速開始（Quickstart）

無需安裝任何第三方套件（`0` runtime dependencies），僅需 Node.js ≥ 20：

```bash
git clone https://github.com/twtschi/heirroute.git
cd heirroute

# 1. 跑完 57 組法定黃金情境與完整自動化測試（目前共 66 項測試，含零浮點檢查與 CLI 端對端測試）
npm test

# 2. 查詢民國 116 年（2027）最新公告遺贈稅標準
node bin/heirroute.mjs rules --year 2027

# 3. 試算 116 年 6,500 萬遺產稅（含配偶 §1030-1 請求權與民法 §1223 特留分警示）
node bin/heirroute.mjs estate --input examples/wang-estate-2027.json

# 4. 試算 104 前北市老房生前贈與＋3 年後出售生命週期稅負（含 CPI 127.2% 與 11004529190 號令）
node bin/heirroute.mjs property --input examples/wang-gift-property.json

# 5. 檢核保單 AMT 3,740 萬與國稅局實質課稅八大態樣
node bin/heirroute.mjs insurance --input examples/insurance-audit.json
```

### 真實終端執行輸出範例

```text
$ node bin/heirroute.mjs property --input examples/wang-gift-property.json
=== 不動產單路徑移轉＋未來出售稅負試算（模式：gift）===
房地課稅現值合計  : NT$20,000,000
土地增值稅        : NT$2,856,000（調整後前次現值 NT$6,360,000，CPI 127.2%）
契稅 (6%)         : NT$120,000
贈與稅            : NT$1,429,400
未來出售稅負      : NT$6,378,400（稅制：house_land_tax_2，稅率 35%，11004529190 扣抵 NT$2,976,000）
不動產生命週期總稅: NT$10,783,800

[合規與查稅紅燈警示]
  🔴 RED [PRE2016_WASHED_INTO_HLT2] (所得稅法 §4-4、§14-4): 高危警示：104/12/31 前取得之舊制房產若於 105 年後改採生前贈與，取得日重置且洗入房地合一稅 2.0 新制（以偏低公告現值為成本、持有期歸零），將造成高額售房稅負。
```

```text
$ node bin/heirroute.mjs estate --input examples/wang-estate-2027.json
=== 台灣遺產稅確定性試算（西元 2027 / 民國 116 年）===
現存應稅遺產      : NT$65,000,000
死亡前 2 年擬制遺產: NT$0
遺產總額          : NT$65,000,000
免稅額            : NT$14,920,000
各項扣除額合計    : NT$34,530,000（含配偶請求權 NT$26,500,000）
課稅遺產淨額      : NT$15,550,000（邊際稅率 10%）
§11 II 扣抵稅額   : NT$0
應納遺產稅總額    : NT$1,555,000

[合規與查稅紅燈警示]
  ℹ️ INFO [CLAIM_1Y_FULFILLMENT_DEADLINE] (遺產及贈與稅法 §17-1 II): 配偶剩餘財產差額分配請求權扣除額 NT$26,500,000，須於國稅局核發繳清或免稅證明書之日起 1 年內實際給付完畢，逾期未給付將遭追繳遺產稅。
  🟡 WARN [CIVIL_CODE_1223_SPOUSE_FORCED_SHARE] (民法 §1144、§1223): 規劃配偶繼承其餘遺產 NT$0 低於配偶特留分 NT$6,416,666；此安排須全體繼承人合意簽署「遺產分割協議書」始能成立，切勿誤用「拋棄繼承」（否則立刻喪失 NT$5,530,000 配偶扣除額），若未合意將面臨特留分扣減訴訟。
```

---

## 程式庫 API 用法（ESM / TypeScript 型別內建）

```js
import {
  calculateEstateTax,
  calculateGiftTax,
  calculatePropertyTransfer,
  evaluateInsurancePolicies
} from './packages/core/src/index.mjs';

const prop = calculatePropertyTransfer({
  taxYear: 2027,
  transferMode: 'gift',
  currentLandAssessedValue: 18_000_000,
  buildingAssessedValue: 2_000_000,
  priorLandTransferValue: 5_000_000,
  acquiredDateOrYear: '2009-06',
  originalAcquiredBefore2016: true,
  originalHoldingYears: 17,
  heirHoldingYearsBeforeSale: 3,
  futureSalePrice: 42_000_000,
  resaleCpiPerMille: 1025,
  doneePaysTransferTaxes: true,
  doneePaidOwnFundsVerified: true
});

console.log(prop.propertyLifecycleTaxes); // 10783800 (exact integer TWD)
```

---

## 支援法規與函令矩陣

| 稅目／模組 | 支援年度與關鍵法定參數 | 納入之關鍵法條與財政部解釋令 |
|---|---|---|
| **遺產稅** | 114／115 年免稅額 1,333 萬；**116 年（2027）1,492 萬**（因公殉職 2,984 萬）；三級距 5,621 萬／11,242 萬（10%/15%/20%）；未成年子女依民法 §12 以 **18 歲**計 | 遺贈稅法 §6、§11 II、§13、§15、§17、§17-1、§18、§30、§41；**115/9/11 修法**（擬制遺產納稅人分拆、2 年內贈與配偶財產不得充當 §17-1 給付財產防弊條款）；都市計畫法 §50-1 公設地；農地農用 5 年列管 |
| **贈與稅** | 114／115 年免稅額 244 萬；**116 年（2027）273 萬**；婚嫁父母各不計入 100 萬；三級距 2,811 萬／5,621 萬（10%/15%/20%） | 遺贈稅法 §5(6) 二親等買賣、§19、§20 I(5)(6)(7)、§22；遺贈稅法施行細則 §19（受贈人自有資金繳納土增／契稅舉證） |
| **土地增值稅與契稅** | 一般用地 20%/30%/40%；§33 逾 20/30/40 年**僅就超過 20% 部分**減徵（28/36、27/34、26/32）；§34 自住 10% 嚴禁套用於贈與；契稅 6%（繼承免徵） | 土地稅法 §28、§28-2（配偶不課徵原地價遞延）、§32（主計總處稅務專用整數千分比 CPI）、§33、§34；契稅條例 §3 |
| **房地合一稅 2.0 與舊制** | 104/12/31 前取得經繼承維持舊制；2.0 四級距 45%/35%/20%/15%；自住 6 年 400 萬免稅＋10%；移轉費 3% 上限 30 萬 | 所得稅法 §4-4、§4-5、§14-4、§14-5；**台財稅字第 11004529190 號令**（受贈時土增／契稅減除）；**台財稅字第 10904601200 號令**（繼承房貸額外負擔）；**台財稅字第 11004575360 號令**（非自願出售 20%） |
| **人壽保險與民法邊界** | 114–116 年 AMT 死亡給付免計入 **3,740 萬**、基本所得免稅額 **750 萬**、稅率 20%（台財稅字第 11504672310 號） | 遺贈稅法 §16(9)、保險法 §112、所得基本稅額條例 §12/§13、國稅局實質課稅八大態樣檢核、民法 §1144 應繼分與 §1223 特留分警示 |

---

## 與現有免費遺產稅試算工具的誠實對照

| 能力項目 | 財政部稅務入口網／電子申報 | 一般地政士／律師免費網頁試算機 | HeirRoute 開源核心（CLI／程式庫） |
|---|:---:|:---:|:---:|
| 116 年（2027）1,492 萬／273 萬新制雙軌切換 | ✓ | —（多數僅單年度） | ✓ |
| 115/9/11 修法 §6 分拆與 §17-1 防弊上限檢核 | — | — | ✓ |
| 土地增值稅 §32 整數 CPI 與 §33 逾 20% 減徵 | — | — | ✓ |
| 房地合一 2.0 與 11004529190 號令跨稅目聯動 | — | — | ✓ |
| 保單 AMT 3,740 萬與實質課稅八大態樣檢核 | — | — | ✓ |
| 民法 §1223 特留分 vs 協議分割／拋棄繼承警示 | — | — | ✓ |
| 純本機零上傳、整數元零浮點、57 組開源黃金情境／66 項測試 | — | — | ✓ |
| 正式報稅申報檔案產出與連線下載金融遺產 | ✓ | — | —（請使用財政部官方系統） |

---

## 適用邊界與不涵蓋項目

- **未上市櫃公司股票估價**：依《遺產及贈與稅法施行細則》§29 須重編公司資產淨值（含公司不動產重估與轉投資權益法），屬執業會計師簽證工作；本引擎僅提供「填入會計師預估淨值」之欄位並觸發邊界警示。
- **跨境／海外資產雙重課稅與信託契約條款**：各國租稅協定與家族信託契約須個案法律審查，不在本核心自動估算範圍。
- **正式申報作業**：發生繼承或贈與事實後之正式法定申報，請使用財政部電子申報繳稅系統或委由執業會計師／地政士辦理。

---

## 常見問題（FAQ）

### 1. 為什麼引擎全程採用 `BigInt` 整數新台幣元，而不是一般浮點數（`float`）？
JavaScript 的 IEEE-754 浮點數在處理千萬至上億元乘以 127.2% CPI 或 15%/35% 稅率時容易出現 `0.999999999` 類型的尾數漂移。HeirRoute 將所有金額、稅率百分比與主計總處稅務專用 CPI 均表示為整數分子／分母，透過 `BigInt` 執行四捨五入（`mulDivRound`），並於 `test/core.test.mjs` 內建靜態檢查確保核心財務計算檔案 **0 浮點字面值**，讓每筆稅額與財政部標準逐元一致。

### 2. 115 年（2026）與 116 年（2027）新舊制免稅額是如何切換的？
依《遺產及贈與稅法》規定，遺產稅以「被繼承人死亡日」為準、贈與稅以「贈與行為發生日」為準。只要在輸入 JSON 或 CLI 參數傳入 `taxYear`（接受西元年 `2026`/`2027`、民國年 `115`/`116` 或 ISO 日期如 `"2027-02-01"`），`resolveTaxYear()` 即會自動套用 115 年（1,333 萬／244 萬）或財政部 115/12/1 公告之 116 年新制（1,492 萬／273 萬）；各項扣除額與三級累進級距則同步對齊最新公告。

### 3. 為什麼不內建「未上市櫃公司股票」的資產淨值法自動估值？
依《遺產及贈與稅法施行細則》§29，未上市櫃股票須依繼承／贈與日公司資產負債表逐項重估（含公司名下不動產公告現值與帳面差額、轉投資權益法重算等），屬執業會計師簽證工作，無法由單純公式安全代算。因此引擎採取「由使用者填入會計師或公司提供之預估淨值（`unlistedStockValue`）＋強制觸發 `UNLISTED_STOCK_BOUNDARY` 邊界警示」的 Fail-Safe 設計，避免誤導估價。

### 4. 要怎麼親自對照財政部函令驗算這 57 組黃金情境？
所有測試案例均公開在 `test/golden-fixtures.json`（共 57 組法定情境），執行 `npm test` 即可跑完 66 項自動化測試，包含法條邊界與 CLI 端對端檢查；也可用 `node bin/heirroute.mjs` 搭配 `examples/` 內的 JSON 檔案手動複算。

### 5. 本開源引擎能取代財政部報稅軟體或會計師／地政士嗎？
**不能。** 本專案僅供確定性法規試算、公式審計與專業諮詢前的資料準備，無法產生法定電子申報檔，亦不構成法律意見或稅務簽證。正式發生繼承或贈與申報時，請使用財政部電子申報繳稅系統，並於任何資產移轉前委由執業會計師、律師或地政士複核個案事實。

---

## 授權與免責聲明

- 本儲存庫採 **MIT License** 開源（詳見 [LICENSE](./LICENSE)）。
- **重要法務免責聲明**：本專案所有計算結果、法條引用與風險警示均為確定性數學模擬與專業諮詢前資料準備參考，**不構成執業會計師簽證、律師法律意見、地政士代辦建議或任何保險／投資商品招攬**。任何不動產移轉、贈與、保單配置或遺產分割協議執行前，請務必攜帶最新土地建物謄本與財產歸戶清單，由合格執業會計師、律師或地政士複核確認。

---

## 現成託管服務（Hosted REST API 與 Remote MCP）

HeirRoute 完整法規引擎採 MIT 開源，重視個資隱私者可零上傳於本機執行完整 CLI（含不動產房地合一稅 2.0、保單 AMT 與特留分）。若你需要免環境架設、直接以 HTTPS REST API 或 Remote MCP（JSON-RPC 2.0）串接 114／115／116 年台灣遺產稅與贈與稅整數元試算，可立即使用已部署的統一閘道服務（僅於記憶體無狀態運算，不儲存您的試算金額）：

- **已部署服務入口與免費 Sandbox Key**：[https://openbot-pro-portal.stst55.workers.dev/?service=heirroute](https://openbot-pro-portal.stst55.workers.dev/?service=heirroute)
- **Hosted REST API**：`POST https://openbot-pro-portal.stst55.workers.dev/api/heirroute/v1/calculate-tax`
- **Remote MCP（Streamable HTTP JSON-RPC 2.0）**：`https://openbot-pro-portal.stst55.workers.dev/mcp/heirroute`（工具：`calculate_tw_estate_gift_tax`）

### REST API 快速呼叫範例

```bash
curl -X POST "https://openbot-pro-portal.stst55.workers.dev/api/heirroute/v1/calculate-tax" \
  -H "Authorization: Bearer sk_test_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{"mode":"estate","year":2027,"grossEstateTwd":85000000,"hasSpouse":true,"adultChildrenCount":2,"includeFuneral":true}'
```

### Remote MCP 客戶端設定（`mcpServers`）

```json
{
  "mcpServers": {
    "heirroute": {
      "url": "https://openbot-pro-portal.stst55.workers.dev/mcp/heirroute",
      "headers": {
        "Authorization": "Bearer sk_test_YOUR_KEY"
      }
    }
  }
}
```

### 本機自架 vs 現成託管服務對照

| 能力項目 | 本機自架 CLI（MIT／GitHub） | 現成 Hosted API 與 Remote MCP 入口 |
| :--- | :---: | :---: |
| 完整跨稅目（房地合一 2.0／保單實質課稅／特留分／100% 離線） | ✓ | — |
| 免安裝即時 HTTPS REST API（114／115／116 年遺產稅與贈與稅） | — | ✓ |
| 開箱即用 Remote MCP Server（供 Claude／Cursor／OpenBot 呼叫） | — | ✓ |
| 統一 API Key 與配額管理（免費沙盒 30 次／小時） | — | ✓ |
