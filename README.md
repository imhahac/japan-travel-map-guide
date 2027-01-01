# 🗾 日本在地生活圈與全國門市導覽地圖 (Japan Travel Map Guide)

> **版本：`v0.5.0`**（2027-01-01 最新更新：**低優先度技術債全面清零 & `AGENTS.md` 第 27 條鐵律**（全 10 份 GitHub Actions 鎖定不可變 Commit SHA 與最小權限、`workers/travel-api` 啟用 Cloudflare `[[ratelimits]]` 分散式限流綁定、47 支爬蟲／腳本全面統一 `pathToFileURL` CLI 守護、Unicode 破折號電話正則補齊、`crawl_loft.js` `<dl><dt>/<dd>` 結構化解析、`crawl_toyoko.js` / `crawl_apa.js` 同步前驗證守門、`crawl_dormyinn.js` / `crawl_matsufuji.js` 死碼清理）、全站 **`31,601`** 筆地標 / **`998`** 座權威車站）
>
> **專為赴日自由行旅人打造的「車站生活圈 × 美食評選 × 2026/11 新制退稅實戰 PWA 導覽地圖」**。搭載 **MapLibre GL 6 + OpenFreeMap 60fps 3D 向量地圖引擎**（含 WebGL context lost 恢復、離線列島＋車站輪廓向量備援、Strict CSP 無行內腳本）、8 大區按需分片＋`search_lite.json` v2 字典壓縮極速載入、**2026/11 日本事後退稅攻略中心與獨立「退稅收據紀錄本」**、**即時免費匯率 API（含來源標示）**、**英文／羅馬拼音模糊搜尋**、**三態日本時間 (JST) 即時營業狀態**、**「深夜／雨天／機場快線」一鍵情境快篩**、**100% 離線日語指差溝通卡（含發音）**、**飯店 7 維生活圈雷達與 PK 比較**、**多日行程 Day 1～14 排程與每日行程分享 PNG 卡**，以及 **Cloudflare Worker REST API + MCP 10 大工具**。
>
> **完整收錄全日本 31,601 處通過日本國土範圍與門牌驗證的真實地標、998 座權威物理車站與 33 座台灣直飛日本機場**。

![Version](https://img.shields.io/badge/Version-v0.5.0-00489d?style=flat-square)
![Frontend](https://img.shields.io/badge/Frontend-Vite%208%20%2B%20React%2019%20%2B%20PWA-blue?style=flat-square)
![Map Engine](https://img.shields.io/badge/Map-MapLibre%20GL%206%20%2B%20OpenFreeMap%203D-green?style=flat-square)
![Database](https://img.shields.io/badge/Database-8%20Shards%20%2B%20789%20API%20Grid-amber?style=flat-square)
![Data Volume](https://img.shields.io/badge/Verified%20Spots-31%2C601-orange?style=flat-square)
![Hubs](https://img.shields.io/badge/Hubs-998%20Stations%20%2B%2033%20Airports-red?style=flat-square)
![Vitest](https://img.shields.io/badge/Vitest-55%20Files%20%2F%20347%20Passed-brightgreen?style=flat-square)
![Playwright](https://img.shields.io/badge/Playwright%20E2E-12%2F12%20Desktop%20%26%20Mobile-brightgreen?style=flat-square)
![Lint](https://img.shields.io/badge/Oxlint-0%20Errors%20%2F%200%20Warnings-brightgreen?style=flat-square)

---

## 📚 專案技術與維運文檔

- 📝 **[版本升級紀錄 (docs/changelog.md)](docs/changelog.md)**：完整版本演進（v0.1.0 → `v0.5.0` 最新：全專案座標偏移根治、商業級品質閘門、`AGENTS.md` **27 條鐵律**、全工作流 SHA 鎖定與分散式限流、P0+P1 離線資料包／外部匯入／法律聲明／座標信心徽章、**998 座權威車站**、**31,601 筆**地標）。
- 🏛️ **[系統架構與演算法規格手冊 (docs/architecture.md)](docs/architecture.md)**：模組化 React Hooks/元件/15 支 CSS 分層、共用純核心 `src/utils/core/`、`api_grid` 789 格、7 維生活圈雷達與 CSP/Offline Fallback 設計。
- 🔌 **[REST API 與 MCP 串接指南 (docs/api_and_mcp_guide.md)](docs/api_and_mcp_guide.md)**：Cloudflare Worker 免費唯讀 REST API、Streamable HTTP `/mcp` 與本機 `stdio` MCP Server（10 工具＋3 Resources）。
- 📖 **[部署與維運手冊 (docs/deployment.md)](docs/deployment.md)**：Cloudflare Pages 主站＋GitHub Pages 備援雙軌部署、8 條 GitHub Actions 工作流、Node 24 CI/CD 與 Playwright 11/11 E2E。
- 📊 **[Google 試算表對齊與 GAS Webhook 手冊 (docs/google_sheets_guide.md)](docs/google_sheets_guide.md)**：`gas/Code.gs` 20 欄批次原子寫入、SSRF 加固、常數時間密鑰比對與最新同步實測統計。
- 📍 **[Google Maps 雙無上限免費整合指南 (docs/google_maps_embed_guide.md)](docs/google_maps_embed_guide.md)**：雙金鑰安全隔離設定、`Places API (New) IDs Only` 永久綁定 `googlePlaceId` 與 `Maps Embed API` 360° 街景預覽。

---

## 📊 全國已收錄地標與分類統計（實測數據）

全站總計 **31,601 筆** 通過 Schema、日本國土邊界盒（`24°~46°N, 122°~154°E`）與 47 都道府縣標準化驗證的實體門市與餐廳（**0 筆 HTML 外洩、0 筆髒地址、0 筆跨品牌質心堆疊、0 筆假車站錨點、0 筆 Unsplash 通用假圖**）：

| Tier 1 大類 | 收錄筆數 | 主要內容與來源 |
| :--- | :---: | :--- |
| **飯店旅館 (`飯店`)** | **921 間** | **5 大日本連鎖品牌**：東橫 INN (347，含官方日文 `nameJa` 與 `〒` 完整地址)、APA 飯店 (287，已校正 10 館偏移／錯縣座標)、Super Hotel 超級酒店 (182，已全數正名繁中)、Dormy Inn 多米飯店 (90)、御宿 野乃 Onyado Nono (15) |
| **在地美食 (`美食餐廳`)** | **12,115 間** | 吉野家 (1,285 官方門市)、すき家、松屋、薩莉亞、客美多咖啡、丸亀製麺 (912)、なか卯 (445)、はなまるうどん (427)、しゃぶ葉 (342)、壽司郎、藏壽司、はま寿司、大戶屋、やよい軒、天丼てんや (147)、神座拉麵 (128)、六厘舎/舎鈴 (84)、Wendy's (77)、敘敘苑 (68)、ねぎし (52)、藍瓶咖啡 (26)、Shake Shack (20)、AFURI (16) 等 |
| **米其林餐廳 (`米其林餐廳`)** | **1,068 間** | 日本米其林指南官方三星 / 二星 / 一星 / 必比登推介 / 米其林入選（含 27 類料理類型與 `¥` 價位） |
| **Tabelog 名店 (`Tabelog名店`)** | **4,482 間** | The Tabelog Award 2026（金 38 / 銀 116 / 銅 424）與 食べログ百名店（3,904 筆精準門牌） |
| **購物藥妝 (`購物藥妝`)** | **7,942 間** | **7 大子分類**：平價百貨 (DAISO 3,661)、生活雜貨 (無印良品 767 / 3COINS 394 / LOFT 193)、藥妝量販 (1,200，含大國 130 / 札幌 194 / 松本清 / 唐吉訶德)、流行服飾 (UNIQLO 788)、**鞋履・運動 (766，含 Alpen 集團 431 / Xebio 175 / ABC-MART GRAND STAGE 116 / 鬼塚虎 44)**、3C家電 (124，含 Bic Camera / 友都八喜)、**Outlet・大型商場 (49，含 三井 Outlet Park 14 / LaLaport 20 / AEON 12 / 多慶屋 / ASHIBINAA / PARCO CITY)** |
| **便利商店 (`便利商店`)** | **5,073 間** | 7-Eleven (2,440)、FamilyMart (1,499)、Lawson (1,134) 全日本車站與生活圈門市（已清除 14 筆與 OSM/官方重疊之早期手工重複資料） |
| **全站總計** | **31,601 筆** | **6 大領域、998 座權威物理車站（`seed_hotel` 退回數 = 0）、33 座台灣直飛機場、8 區按需分片、789 格 `api_grid`** |

---

## 🌟 核心功能與最新體驗亮點

1. **🧾 2026/11 日本新制退稅攻略中心 × 獨立「退稅收據紀錄本」**
   - **結帳優先介面 (`CurrencyTaxModal.jsx` / `TaxRefundCalcTab.jsx`)**：手機首屏優先輸入日圓金額、匯率與 `10%/8%` 含／未稅切換，即時試算「門市先刷含稅 vs 離境實拿淨退稅（扣除平台手續費、VISA USD 0.7 或機場現金領取費用）」，湊單籃依**同店當日 (`ruleId::todayJst`)** 嚴格隔離並附 JPrefund / PIE VAT 防呆警告。
   - **獨立收據紀錄本 (`TaxReceiptModal.jsx`)**：導覽列獨立按鈕一鍵開啟，支援從試算器轉存或手動補記，離線追蹤每張單據之「待過海關核驗 / 已入帳」，並主動提醒 JPrefund 強制預註冊綁卡規範。
   - **0% 免退稅手續費篩選 & 35+ 商家規則表**：支援一鍵篩選 `💎 0%免手續費退稅` 門市（唐吉訶德、Bic Camera、大國、札幌藥妝免稅店、多慶屋等）與 Premium Outlets（御殿場／臨空／佐野）優惠資訊。
2. **🕒 即時日本時間 (JST) 營業判讀 × 情境與機場直達跳轉**
   - 三態保守判讀已知門市是否營業中（支援 `🟢 現在營業中 (JST)`、JST 祝日與 L.O.）；`late_night` 自動過濾早關門連鎖店，24H 藥妝加註「藥師駐店／人工退稅櫃檯可能於 21:00～22:00 結束」深夜提醒。
   - 選擇國際機場（`NRT`/`HND`/`KIX`/`CTS`/`OKA`/`FUK`/`NGO`）後顯示「直達市區車站生活圈」一鍵跳轉鈕與「找附近寄物櫃 (Coin Locker)」捷徑；`Outlet・大型商場` 篩選結果為零時提供一鍵放寬步行／視野救援鈕。
3. **🏨 飯店「黃金三角 4 維度」評分 & PK 比較**
   - 結合 500m 車站／餐飲／超商密度、500m 深夜宵夜、1km 米其林與 Tabelog 名店數、800m 連鎖購物品牌覆蓋與機場快線直達評級，即時計算 0～100 分綜合評分。
4. **🗣️ 100% 離線日語指差溝通大字卡 & 多日排程順路最佳化**
   - 頂部導覽列與詳情卡片一鍵開啟日語溝通卡（附羅馬拼音與全螢幕高對比黑底大字）；詳情面板支援直接指定 `Day 1～10` 與時段（含營業時間衝突檢測），路線順路最佳化預設以分組內已收藏之「飯店」作為出發錨點。
5. **🔒 企業級 PWA 離線快取、Strict CSP 與雙端 E2E**
   - `vite.config.js` 建置自動注入實測資源路徑至 `dist/sw.js` 實現真離線重整存活；內建離線向量地圖自動附帶日本主要車站／機場圓點圖層；`public/_headers` 啟用 `script-src 'self'` 嚴格 CSP 且無任何行內事件處理。

---

## 🚀 快速開始（本地開發與驗證）

```bash
# 1. 安裝相依套件（需 Node.js >= 20）
npm install

# 2. 啟動本地開發伺服器 (http://localhost:5173/)
npm run dev

# 3. 靜態檢查、全部測試與生產建置
npx oxlint src/ workers/ gas/ scripts/ tests/ e2e/ # 0 errors, 0 warnings
npm test              # Vitest 53 份測試檔 / 330 項測試通過 (9 live-scraper 預設略過)
npm run build         # 執行 datagenerate.js 重產 8 分片 + 789 格 api_grid 並打包 dist/
npm run test:e2e:fresh # 清空 dist/ 重建後執行 Playwright 桌面 + 手機真實觸控 11/11 E2E
```

---

## 🤖 全國爬蟲與 Google Sheet 同步管線

```bash
# 執行 2026/11 免稅名店 / Outlet / 運動品牌公開門市爬蟲 (含三井 / LaLaport / Xebio / ABC-MART / 大國 / 札幌 / 鬼塚虎 / AEON)
node scripts/scrapers/crawl_taxfree_chains.js

# 執行 Super Hotel 與 Dormy Inn / 御宿野乃 連鎖飯店官方爬蟲
npm run crawl:superhotel
npm run crawl:dormyinn

# 執行全國連鎖品牌爬蟲與重新產生全站資料
npm run crawl:nationwide
npm run crawl:michelin
npm run generate

# 執行 Tabelog Award 2026 + 百名店定向爬蟲
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." \
  node scripts/scrapers/crawl_tabelog.js --preset=selected --geocode-limit=300

# 同步更新至 Google Sheets 對應分頁
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." \
  node scripts/sync_to_sheet.js --target=superhotel
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." \
  node scripts/sync_to_sheet.js --target=dormyinn
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." \
  node scripts/sync_to_sheet.js --target=taxfree_chains
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." \
  node scripts/sync_to_sheet.js --target=alpen
```

> 詳細的架構設計、雙軌自動化部署、Google Apps Script Webhook 與 Google Maps 免費嵌入指南請參閱 `docs/` 目錄內各份中文手冊。
