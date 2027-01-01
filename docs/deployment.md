# 專案部署與維運手冊 (Deployment & Operations Manual)

> **目標**：提供最詳盡、零猜測（零通靈）的部署與維運指南。依本手冊可完成 **GitHub Pages + Cloudflare Pages 雙軌網站部署**、Node 24 GitHub Actions 工作流、Google Apps Script (GAS) 同步、Playwright 雙端 E2E 驗證與全國爬蟲維運。  
> **更新日期**：2027-01-01

---

## 目錄
1. [系統架構與環境需求](#一系統架構與環境需求)
2. [本地開發與測試環境設置](#二本地開發與測試環境設置)
3. [GitHub Pages ＋ Cloudflare Pages 雙軌部署步驟](#三github-pages--cloudflare-pages-雙軌部署步驟)
4. [GitHub Repository Secrets & Variables 設定表](#四github-repository-secrets--variables-設定表)
5. [GitHub Actions 自動化工作流程總覽](#五github-actions-自動化工作流程總覽)
6. [全國門市爬蟲與試算表同步維運指令](#六全國門市爬蟲與試算表同步維運指令)
7. [疑難排解與常見問題 (FAQ)](#七疑難排解與常見問題-faq)

---

## 一、系統架構與環境需求

- **目前版本**：`v0.5.0`（`vite.config.js` 建置時自動注入版本號、Git Build Hash 與台北時間並產出 `dist/version.json`，且於 `closeBundle()` 自動將實測編譯出的 `./assets/*` 路徑寫入 `dist/sw.js` `PRECACHE_ASSET_URLS`）
- **前端核心**：React 19 + Vite 8 + MapLibre GL 6 + OpenFreeMap 3D 向量地圖 + PWA
- **運行環境**：Node.js >= 20.x（GitHub Actions 全面使用 Node 24）
- **品質檢驗**：Vitest 5（**55 份測試檔、`347 passed | 9 skipped`**）+ Oxlint（`0 errors / 0 warnings`，涵蓋 `src/`, `workers/`, `gas/`, `scripts/`, `tests/`, `e2e/` 共 `226` 檔，`scripts/_archive/` 排除）+ **Playwright E2E 雙專案（`desktop-chromium` + `mobile-chromium` `hasTouch: true`，共 `12 / 12 passed`，含 `320px/375px/768px` 無溢位與 `console.error` 斷言）**
- **安全標頭**：`public/_headers` 已設定 Strict `Content-Security-Policy`（`script-src 'self'`、`object-src 'none'`、`worker-src 'self' blob:`）、`Permissions-Policy: microphone=(self)` 與 `X-Frame-Options: SAMEORIGIN`；Travel API Worker 另附 `[[ratelimits]]` 分散式限流綁定（`API_RATE_LIMITER`）、`X-Content-Type-Options: nosniff`、`Referrer-Policy: no-referrer`
- **雙軌主機代管 + API Worker**：
  - **Cloudflare Pages（Canonical 主站）**：`https://japan-travel-map-guide.pages.dev`（透過 `run:` + `env:` 呼叫 `wrangler@4 pages deploy` 部署至 `main`，套用 `public/_headers`）
  - **GitHub Pages（備援站點）**：`https://imhahac.github.io/japan-travel-map-guide/`
  - **Cloudflare Worker REST API & MCP**：`https://japan-travel-map-api.imhahac.workers.dev`（`10` 個 MCP 工具）
- **安全與品質閘門**：全 **10 份工作流**全面鎖定不可變 Commit SHA 並採最小權限 `permissions: contents: read`、`sync_to_sheet.yml` 僅讀 Secret 並阻斷任意 Webhook、`deploy.yml` 以 `env:` 注入變數、`audit_coords.yml` 以 `set -euo pipefail` 確保偏移自動開 Issue 警報；部署與同步前強制通過 `oxlint`、`audit_coords.js --strict`、`npm test` 與 Playwright E2E。

---

## 二、本地開發與測試環境設置

```bash
# 1. 複製儲存庫與安裝模組
git clone https://github.com/imhahac/japan-travel-map-guide.git
cd japan-travel-map-guide
npm install

# 2. 啟動本地開發伺服器 (http://localhost:5173/)
npm run dev

# 3. 靜態檢查、單元整合測試、生產建置與 E2E 實機瀏覽器測試
npx oxlint src/ workers/ gas/ scripts/ tests/ e2e/
npm test               # Vitest 53 份測試檔 / 330 項測試通過 (9 live-scraper 預設略過)
npm run build          # 執行 scripts/datagenerate.js 重產 8 分片 + 789 格 api_grid 並打包 dist/
npm run test:e2e:fresh # 清空 dist/ 重建後執行 Playwright 桌面 + 手機真實觸控 11/11 E2E
```

*(註：Playwright 透過 `vite preview --host 127.0.0.1 --port 4173` 執行，凡修改 `src/` 或 `public/` 後務必先執行 `npm run build` 再執行 `npx playwright test`。)*

---

## 三、GitHub Pages ＋ Cloudflare Pages 雙軌部署步驟

### 1. 開啟 GitHub Pages
1. 進入 GitHub Repository $\rightarrow$ **Settings** $\rightarrow$ **Code and automation → Pages**。
2. **Source** 選擇 **`GitHub Actions`**（切勿選 Deploy from a branch）。

### 2. 設定 Cloudflare Pages
1. 在 Cloudflare Dashboard 建立 Pages 專案（名稱：`japan-travel-map-guide`），或由首次 `wrangler pages deploy ./dist` 自動佈建。
2. 取得 `CLOUDFLARE_ACCOUNT_ID` 與具備 **`Cloudflare Pages: Edit`** 權限的 `CLOUDFLARE_API_TOKEN`，填入 GitHub Secrets。
3. 推送至 `main` 後，`.github/workflows/deploy.yml` 會單次建置 `./dist` 並平行部署至 GitHub Pages 與 Cloudflare Pages；`ci_test.yml` 亦會在同儲存庫 PR 上線 **Cloudflare Pages Preview 預覽連結**。

---

## 四、GitHub Repository Secrets & Variables 設定表

即使不設定 Google Sheet 變數，`scripts/datagenerate.js` 仍會使用專案內建 **`31,601` 筆**離線種子庫建置。若啟用雲端連動與自動部署，請於 **Settings → Secrets and variables → Actions** 配置：

| 變數名稱 | 存放位置 | 必要性 | 說明與範例 |
| :--- | :---: | :---: | :--- |
| `CLOUDFLARE_API_TOKEN` | **Secrets** | Cloudflare 必填 | 具 `Cloudflare Pages: Edit`（含 Worker 部署）權限之 API Token |
| `CLOUDFLARE_ACCOUNT_ID` | **Secrets** | Cloudflare 必填 | Cloudflare 帳戶 ID |
| `GAS_WEBHOOK_URL` | **Secrets** | Google Sheet 必填 | 部署後的 GAS Web App `/exec` 網址 |
| `WEBHOOK_SECRET` | **Secrets** | Google Sheet 必填 | 與 GAS 指令碼屬性 `WEBHOOK_SECRET` 一致之 Fail-Closed 密鑰 |
| `CRAWLER_API_TOKEN` | **Secrets** | Worker 選填 | Cloudflare Worker `/crawl/apa` Bearer Token |
| `VITE_GOOGLE_MAPS_EMBED_KEY` | **Variables** | 街景嵌入選填 | 僅限 HTTP Referrer + `Maps Embed API` 之前端免費金鑰 |
| `GOOGLE_PLACES_ID_API_KEY` | **Secrets** | Place ID 補遺選填 | 僅限 `Places API (New)` 之背景無上限免費補遺金鑰 |
| `SHEET_ID` | **Variables** | 試算表合併選填 | 例如 `1MZysaPoc2JjqySXjnr9u6zfNST1hmpSuUX1a6U_kADA` |
| `GID` / `GID_HOTEL` | **Variables** | 選填 | 「飯店」分頁 `gid`（例如 `893820018`） |
| `GID_SHOPPING` | **Variables** | 選填 | 「購物藥妝」分頁 `gid`（例如 `3489711`） |
| `GID_FOOD` | **Variables** | 選填 | 「美食餐廳」分頁 `gid`（例如 `1183419011`） |
| `GID_MICHELIN` | **Variables** | 選填 | 「米其林餐廳」分頁 `gid`（例如 `1943758165`） |
| `GID_TABELOG` | **Variables** | 選填 | 「Tabelog名店」分頁 `gid` |
| `GID_CONVENIENCE` | **Variables** | 選填 | 「便利商店」分頁 `gid` |

---

## 五、GitHub Actions 自動化工作流程總覽

| 工作流檔案 | 觸發條件 | 主要工作內容 |
| :--- | :--- | :--- |
| `ci_test.yml` | Push / PR to `main` | Node 24 執行 `oxlint`、`npm run build`、`npm test`、Playwright `11/11` E2E 與同庫 PR Cloudflare Pages Preview |
| `deploy.yml` | Push to `main` / 每日 UTC 00:00 / 手動 | 執行 `oxlint`、`npm run build`、`npm test`，並平行發布至 GitHub Pages 與 Cloudflare Pages |
| `deploy_travel_api.yml` | `workers/travel-api/**` 或 `src/utils/core/**` 等傳遞依賴異動 | 執行 `oxlint`、`travel_api_mcp`/`mcp_server_stdio`/`data_parity` 測試、Wrangler 部署與 `/api/v1/health` 冒煙檢查 |
| `deploy_worker.yml` | `workers/apa-crawler/**` 異動／手動 | 部署 `workers/apa-crawler`（支援 `offset` 分頁）至 Cloudflare Workers |
| `crawl_tabelog.yml` | 手動觸發（`workflow_dispatch`，含 `concurrency` + `timeout`） | 使用 GitHub Secrets 安全執行 `crawl_tabelog.js` 補抓待補清單、驗證分片、同步 `Tabelog名店` 分頁並回推 `main` |
| `crawl_toyoko.yml` | 每週日 UTC 02:00／手動（含 `concurrency` + `timeout`） | 執行東橫 INN 爬蟲（保留日文地址）、重產資料、**通過 `npm test` 後**才同步 Google Sheet（`--target=toyoko`）並提交 |
| `crawl_queue.yml` | 每 6 小時／手動（含 `concurrency` + `timeout`） | 讀取試算表「待爬清單」分頁，經 SSRF 驗證與解析後寫入正式分頁 |
| `crawl_url.yml` | 手動 / Dispatch（含 `concurrency` + `timeout`） | 解析單一指定日本官網門市 URL（含 DNS 私網 IP 防護） |
| `sync_to_sheet.yml` | 手動觸發（含 `concurrency` + `timeout`） | 執行 `sync_to_sheet.js` 批次同步種子庫至 Google Sheets |

---

## 六、全國門市爬蟲與試算表同步維運指令

```bash
# 1. 免稅名店、Outlet 與運動鞋履爬蟲（含三井/LaLaport/Xebio/ABC-MART/大國/札幌/鬼塚虎/AEON）
node scripts/scrapers/crawl_taxfree_chains.js

# 2. 全國連鎖與專賣品牌爬蟲
npm run crawl:superhotel     # Super Hotel 超級酒店 (182 間)
npm run crawl:dormyinn       # Dormy Inn (90) + 御宿 野乃 (15)
npm run crawl:nationwide     # 全國連鎖品牌總管線
npm run crawl:michelin       # 米其林指南日本餐廳 (1,068 間)
npm run crawl:daiso          # 大創百貨 DAISO 全日本分店 (3,661 間)
npm run crawl:yoshinoya      # 吉野家官方門市 (1,284 間)
npm run crawl:7eleven        # 7-Eleven 車站生活圈 (2,438 間，支援 --missing-only --radius=500 --max-per-station=3)
npm run crawl:marugame       # 丸亀製麺 (912 間)

# 3. Tabelog Award 2026 + 百名店 72 分類定向定位爬蟲（目前 pending 尚餘 2,776 筆，支援 --prefectures= 優先補台灣直飛城市）
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." \
  node scripts/scrapers/crawl_tabelog.js --slugs=wagashi_east,wagashi_west,sweets_east,sweets_west --geocode-limit=450

# 4. 重建前端 spots.json、stations.json 與 8 區分片
npm run generate

# 5. Google 試算表全量或指定分類同步（內建 75s 逾時、退避重試與筆記保護）
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=all --batch-size=150
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=superhotel
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=dormyinn
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=taxfree_chains
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=alpen
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=tabelog
```

---

## 七、疑難排解與常見問題 (FAQ)

### Q1：GAS `action: 'geocode'` 回傳「單日叫用下列服務的次數過多」？
- **原因**：Google Apps Script 內建 `Maps.newGeocoder()` 的免費帳號每日限額（約 1,000 次/日）採**美國太平洋時間（PST 午夜 ＝ 台灣時間 16:00）**重置。
- **解法**：`crawl_tabelog.js` 會立即偵測並停機而不誤標失敗；於台灣時間 16:00 後再次執行即可接續補齊。

### Q2：部署後 PWA 舊版快取或離線重載問題？
- **排查**：`vite.config.js` 的 `closeBundle()` 會自動將每次打包出的 `./assets/*` 寫入 `dist/sw.js` `PRECACHE_ASSET_URLS` 並與 `CACHE_VERSION` 綁定；若用戶仍停留於舊版分頁，點擊頂部導覽列版本資訊／「↻」更新即可清空舊快取重載。
