# 升級紀錄（Changelog）

本文件記錄「日本在地生活圈與全國門市導覽地圖」之版本演進（目前為 0.x 持續開發階段）。

---

## [v0.4.1+] - 2026-12-12 ~ 2026-12-15

### 🏆 Tabelog 名店整合、百名店定向爬蟲與料理類型篩選升級
- **新增「`Tabelog名店`」大類與全量／定向爬蟲（`scripts/scrapers/crawl_tabelog.js`）**：
  - 抓取 **The Tabelog Award 2026**（8 頁、733 間）與 **食べログ百名店**（72 分類、7,198 筆），以 `tabelogId` 合併去重（合計 7,258 間不重複名店；同棟大樓保留多店 `proximityThresholdMeters: 0`）。
  - 擴充 `--preset=selected`（一鍵鎖定 17 大類 33 個熱門百名店分頁）、`--groups=` 大類前綴展開與 `--slugs=` 定向抓取，支援 `mergeSeedSpotsPreservingAward`（防止部分模式覆寫既有 Award 榮譽等級）、每 25 筆 Checkpoint 存檔、失敗快取自動跳過（支援 `--retry-failed`）與 GAS `Maps.newGeocoder()` 每日配額觸頂自動偵測停機保護（`quota_exceeded`）。
  - 嚴格實作 `isPrefectureConsistent` 與 `isPreciseJapaneseAddress` 雙重定位守門（必須含日本郵遞區號與門牌／丁目／番地特徵，拒收行政區中心粗略座標），累計已精準上架 **919 間**（20 項核心欄位 100% 完整）並同步至 Google Sheet **`Tabelog名店`** 分頁；`crawler_utils.js` 補齊 `bookingUrl` 保留與車站計算。
- **「`Tabelog名店`」與「`米其林餐廳`」第 3 層升級為動態「🍽️ 料理類型」篩選**：
  - 解決選取 `Award 金/銀/銅賞` 或 `米其林星級` 後第 3 層僅出現單一重複榮譽按鈕的痛點。
  - 於 `src/constants/taxonomy.js` 建立對齊百名店官方大類的 **27 類統一繁中料理類型辭典 (`CUISINE_TYPES`)** 與 `normalizeCuisineType`，自動合併 Tabelog 日文、米其林中／日文同義詞（支援 `ピッツァ`/`比薩`、`焼鳥`/`串炸`、`現代風料理`、`京都料理`/`關東煮` 等並加入詞界防誤匹配）。
  - 同步於 `datagenerate.js` 生成 `meta_index.json` `cuisineCountsByScope`、`search_lite.json` v2 第 12 欄 `d.cu` 字典索引，以及 `App.jsx`、`CategoryFilter.jsx`、`ActiveFiltersStrip.jsx`、`EmptyStateRescue.jsx`、`urlState.js`（`?cuisine=`）、`SpotCard.jsx`（顯示 `🍽️ 料理類型` + `¥` 價位）與手機版單行橫向滑動／自動收合互動。
- **補齊 Google Sheets 全站漏列與增補同步**：
  - 修復 `scripts/sync_to_sheet.js` 原本漏列 `afuri_seed.json`（16）、`jojoen_seed.json`（69）、`kamukura_seed.json`（128），新增 `75s` 逾時與 `LockService` 退避重試，完成 **`Tabelog名店` (919)**、**`購物藥妝`（含 DAISO 3,661 門市共 6,804 筆，試算表 8,101 列）** 與 **`美食餐廳`（13 份種子共 10,861 筆，試算表 10,956 列）** 全數同步驗證。

### 🍽️ 米其林指南日本餐廳整合
- 新增 `scripts/scrapers/crawl_michelin.js` 與 `米其林餐廳` 分類（三星、二星、一星、必比登推介、米其林入選共 **1,068 間**）並寫入 Google Sheet `米其林餐廳` 分頁。

### ✨ UX / UI 深度優化（Phase A ～ C）
- **單店深度分享連結 (`?spot=<id>`)**：支援卡片與詳情看板一鍵複製直達連結（自訂／外部點自動優雅退回複製 Google Maps 座標連結並提示），開啟連結自動載入對應分片與飛往該點。
- **GPS「我附近」半徑與排序 / 全覽控制**：修正 `useShardData` GPS 位置與半徑（500m / 1km / 2.5km）即時補片同步；新增 `⌖ 畫面中心近` / `🚉 車站近` 排序切換與 `🎯 全覽`（縮放涵蓋全部篩選結果 `filteredSpots`）。
- **「✓ 已去過」打卡標記、順路最佳化與 KML / CSV 匯出**：支援輕量打卡角標（不隱藏清單）、路線模式一鍵 **`🪄 順路最佳化`**（最近鄰步行最佳化）、`CollectionsModal` 下載 KML（Google My Maps）與 CSV（UTF-8 BOM ＋公式注入中和保護 ＋ 檔名安全清理）。
- **行動端與視覺微調**：窄螢幕選取品牌／車站／料理類型自動收合篩選抽屜、側欄新增 `↑ 頂部` 按鈕、`Esc` 快捷關閉詳情面板／清除外部插針、MapLibre Popup 完整暗黑模式 CSS。

### 🧪 穩定性與品質驗證
- 修復 `crawl_syabuyo.js` 高並發請求遭 Skylark 限流問題（`batchSize: 8`、`timeout: 8000ms`、自動重試與 `forceBenchmark` 支援），消除 CI 測試波動。
- 測試總量擴充至 **33 份測試檔、211 項單元與整合測試**（全數通過），`Oxlint` 0 錯誤，全站有效精準地標達 **20,292 筆**。

---

## [v0.4.1] - 2026-12-10 ~ 2026-12-11

### 🍜 全國爬蟲擴充與雙軌部署
- 新增 **丸亀製麺** (909)、**はなまるうどん** (427)、**なか卯** (445)、**天丼てんや** (147~166)、**藍瓶咖啡 Blue Bottle** (26) 官方爬蟲並修復 **DAISO** (擴充至 3,661 間)、**松屋**、**藏壽司**、**3COINS**、**しゃぶ葉**、**Shake Shack**、**六厘舎/舎鈴**、**Bic Camera**。
- 建立 **GitHub Pages + Cloudflare Pages 雙軌部署**（`deploy.yml` 使用 `cloudflare/wrangler-action@v4` 與 Node 24、`public/_headers` 與 `ci_test.yml` PR Preview）。
- **MapLibre GL + OpenFreeMap 60fps 3D 向量地圖升級**：全面汰換 Leaflet 1.9，導入 WebGL GPU Supercluster、2D/3D 視角切換與多圖資風格切換。
- 強化 `gas/Code.gs`（Fail-Closed `WEBHOOK_SECRET`、`ALLOWED_SHEETS`、`LockService`）與 `crawl_url.js` DNS/跳轉雙重 SSRF 防護。

---

## [v0.4.0] - 2026-12-10

- 新增 **飯店 500m 生活圈 PK 比較（`HotelCompareModal.jsx`）**、**地圖右鍵／長按／按鈕三棲手動插針（`ManualPinModal.jsx`）** 與 **口袋名單路線模式（`Route Mode` ＋ Google Maps 多站點步行路線）**。
- 完成 `src/App.jsx` Hooks（`useShardData` / `useCollectionsState` / `useNearbyGps`）與 CSS 模組化拆分。

---

## [v0.3.2] - 2026-12-07

- 導入 **`search_lite.json` v2 字典壓縮**、Vite 8 Rolldown 獨立分包、`CollectionsModal` 懶載入、**全螢幕計程車日文地址卡（`TaxiAddressModal.jsx`）**、**URL 篩選狀態同步（`urlState.js`）** 與外部查點一鍵全標出功能。

---

## [v0.3.1] - 2026-12-07

- 整合 **Tabelog 繁中版合規搜尋連結**、自訂私房點安全參考網址（自動清除追蹤參數與 XSS 防禦）與 **`version.json` 靜態部署即時版本檢測**。

---

## [v0.3.0] - 2026-12-06

- 新增 **未收錄地點即時線上查點（OSM Photon + GSI）**、紫色臨時圖釘 500m / 1km 生活圈與 **Collections v3 可儲存／分享自訂私房點**。

---

## [v0.2.0] - 2026-12-06

- 導入地圖懸浮統一搜尋（`MapSearchBar`）、**8 區按需分片載入 ＋ PWA 離線化**、「我附近」GPS 模式、Google Maps 風格手機三段式抽屜、多分組收藏 `#share=` / QR Code、7 大國際機場與多項安全與座標歸戶修復。

---

## [v0.1.0] - 2026-10-06

- 建立日本在地導覽地圖基礎架構、三層分類體系、全國連鎖品牌種子資料庫、車站生活圈索引及 GitHub Actions 自動化 CI/CD 流程。
