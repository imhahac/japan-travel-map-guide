# 專案部署與維運手冊 (Deployment & Operations Manual)

> **目標**：提供最詳盡、零猜測（零通靈）的部署與維運指南。依本手冊可完成 **GitHub Pages + Cloudflare Pages 雙軌網站部署**、Node 24 GitHub Actions 工作流、Google Apps Script (GAS) 同步與全國爬蟲維運。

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

- **目前版本**：`v0.5.0`（`vite.config.js` 自 `package.json` 讀取版本號並於建置時注入版本號、Git Build Hash 與台北建置時間，產出不快取之 `dist/version.json` 與對應版號之 `public/sw.js` 快取命名空間）
- **前端核心**：React 19 + Vite 8 + MapLibre GL 6 + OpenFreeMap 3D 向量地圖 + PWA
- **運行環境**：Node.js >= 20.x（GitHub Actions 全面使用 Node 24）
- **品質檢驗**：Vitest 5（**35 份測試檔、228 項測試**）+ Testing Library + jsdom + Oxlint（`0 errors / 0 warnings`）+ 本機 Chromium Remote Debugging（桌面 1280×800／手機 390×844 WebGL 實機驗證）
- **雙軌主機代管**：
  - **GitHub Pages**（`imhahac.github.io/japan-travel-map-guide/`）
  - **Cloudflare Pages**（`japan-travel-map-guide.pages.dev`，透過 `cloudflare/wrangler-action@v4` 部署，搭配 `public/_headers` 管理快取與安全標頭）
- **資料規模**：**20,297 筆**日本全國精準地標（飯店 634、在地美食 10,849、米其林餐廳 1,068、Tabelog 名店 919、購物藥妝 6,804、便利商店 23）、**332 座**權威物理車站、**7 大國際機場**，切分為 **8 區按需分片 JSON**

---

## 二、本地開發與測試環境設置

```bash
# 1. 複製儲存庫與安裝模組
git clone https://github.com/imhahac/japan-travel-map-guide.git
cd japan-travel-map-guide
npm install

# 2. 啟動本地開發伺服器 (http://localhost:5173/)
npm run dev

# 3. 執行靜態檢查、全部測試與建置
npx oxlint src/ # Oxlint 靜態分析 (0 errors, 0 warnings)
npm test        # Vitest 35 份測試檔、228 項測試全數通過
npm run build   # 執行 scripts/datagenerate.js 重產分片並打包 dist/

# 4. 本機 Chromium Remote Debugging 實機雙端 QA（需先安裝 chromium）
chromium --headless=new --no-sandbox --disable-dev-shm-usage \
  --use-gl=angle --use-angle=swiftshader --enable-webgl \
  --remote-debugging-port=9222 --user-data-dir="$HOME/.config/google-chrome" about:blank &
npx vite preview --port 4173 --strictPort --host 127.0.0.1
```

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

即使不設定 Google Sheet 變數，`scripts/datagenerate.js` 仍會使用專案內建 **20,297 筆**離線種子庫建置。若啟用雲端連動與自動部署，請於 **Settings → Secrets and variables → Actions** 配置：

| 變數名稱 | 存放位置 | 必要性 | 說明與範例 |
| :--- | :---: | :---: | :--- |
| `CLOUDFLARE_API_TOKEN` | **Secrets** | Cloudflare 必填 | 具 `Cloudflare Pages: Edit`（含 Worker 部署）權限之 API Token |
| `CLOUDFLARE_ACCOUNT_ID` | **Secrets** | Cloudflare 必填 | Cloudflare 帳戶 ID |
| `GAS_WEBHOOK_URL` | **Secrets** | Google Sheet 必填 | 部署後的 GAS Web App `/exec` 網址 |
| `WEBHOOK_SECRET` | **Secrets** | Google Sheet 必填 | 與 GAS 指令碼屬性 `WEBHOOK_SECRET` 一致之 Fail-Closed 密鑰 |
| `CRAWLER_API_TOKEN` | **Secrets** | Worker 選填 | Cloudflare Worker `/crawl/apa` Bearer Token |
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
| `ci_test.yml` | Push / PR to `main` | Node 24 執行 `npm ci`、`npm test`（35 檔 / 228 項）、`npm run build` 與同庫 PR Cloudflare Pages Preview |
| `deploy.yml` | Push to `main` / 每日 UTC 00:00 / 手動 | 執行 `oxlint`、`npm test`、`npm run build`，並平行發布至 GitHub Pages 與 Cloudflare Pages |
| `crawl_toyoko.yml` | 排程／手動 | 執行東橫 INN 官網全量爬蟲與更新種子庫 |
| `crawl_queue.yml` | 每 6 小時／手動 | 讀取試算表「待爬清單」分頁，經 SSRF 驗證與解析後寫入正式分頁 |
| `crawl_url.yml` | 手動 / Dispatch | 解析單一指定日本官網門市 URL（含 DNS 私網 IP 防護） |
| `sync_to_sheet.yml` | 手動觸發 | 執行 `sync_to_sheet.js` 批次同步種子庫至 Google Sheets |
| `deploy_worker.yml` | 手動／Worker 異動 | 部署 `workers/apa-crawler` 至 Cloudflare Workers |

---

## 六、全國門市爬蟲與試算表同步維運指令

```bash
# 1. 全國連鎖與專賣品牌爬蟲
npm run crawl:nationwide     # 全國連鎖品牌總管線
npm run crawl:michelin       # 米其林指南日本餐廳 (1,068 間)
npm run crawl:daiso          # 大創百貨 DAISO 全日本分店 (3,661 間)
npm run crawl:marugame       # 丸亀製麺 (909 間)
npm run crawl:hanamaru       # はなまるうどん (427 間)
npm run crawl:nakau          # なか卯 (445 間)
npm run crawl:tenya          # 天丼てんや (147 間)
npm run crawl:bluebottle     # 藍瓶咖啡 Blue Bottle (26 間)

# 2. Tabelog Award 2026 + 百名店 72 分類定向定位爬蟲
# --preset=selected 鎖定 17 大類 33 個熱門百名店分頁；--groups=yakitori,yakiniku 可指定大類
# 內建失敗紀錄跳過、每 25 筆 Checkpoint 存檔與 GAS 每日配額上限自動停機保護
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." \
  node scripts/scrapers/crawl_tabelog.js --preset=selected --geocode-limit=300

# 3. 僅解析 Tabelog 清單不消耗定位配額（--retry-failed 可重試先前失敗項目）
node scripts/scrapers/crawl_tabelog.js --mode=all --no-geocode

# 4. 重建前端 spots.json、stations.json 與 8 區分片
npm run generate

# 5. Google 試算表全量或指定分類同步（內建 75s 逾時、退避重試與筆記保護）
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=all --batch-size=150
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=tabelog
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=shopping --batch-size=150
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=dining --batch-size=150
```

---

## 七、疑難排解與常見問題 (FAQ)

### Q1：GAS `action: 'geocode'` 回傳「單日叫用下列服務的次數過多」？
- **原因**：Google Apps Script 內建 `Maps.newGeocoder()` 的免費帳號每日限額（約 1,000 次/日）採**美國太平洋時間（PST 午夜 ＝ 台灣時間 16:00）**重置。
- **解法**：`crawl_tabelog.js` 已具備偵測機制，觸及限額會立即停止而不將未查詢店標記為失敗；於台灣時間 16:00 後再次執行（或改傳環境變數 `GOOGLE_MAPS_API_KEY`）即可接續補齊。

### Q2：部署後網頁空白或出現舊版快取？
- **排查**：確認 `vite.config.js` 的 `base` 維持 `'./'`（同時相容 GitHub Pages 子路徑與 Cloudflare Pages 根網域）；若舊版 PWA 尚未刷新，點擊頂部導覽列「發現新版／↻」一鍵清快取重載即可。
