# 升級紀錄（Changelog）

本文件記錄「日本在地生活圈與全國門市導覽地圖」之版本演進（目前為 0.x 持續開發階段）。

---

## [v0.5.0] - 2026-12-15

### 🛡️ 系統穩定性與手機端關鍵修復
- **MapLibre GL 3D 向量地圖防崩潰強化 (`src/components/InteractiveMap.jsx`)**：
  - 新增 `webglcontextlost` / `webglcontextrestored` 事件監聽與一鍵「重新恢復地圖」覆蓋層（解決手機切換瀏覽器分頁後背景回收白畫面問題）。
  - 預設遠端底圖樣式請求逾時或失敗時，透過 `hasFallenBackStyleRef` 執行單次不可循環切換至日本國土地理院官方備援圖資（`gsi_pale`）。
  - 加入 `ResizeObserver`（90ms 防抖）自動觸發 `map.resize()`，並於樣式切換重建後回復 `hoveredSpotIdRef` 高亮圓環。
- **手機端三段式抽屜與觸控版面修正 (`src/styles/mobile_drawer.css`、`src/styles/layout.css`、`src/App.jsx`)**：
  - 根治點擊卡片時 `el.scrollIntoView()` 把外層 `.main-content` 整體向上拉動導致抽屜與導覽按鈕錯位的隱患：改為直接捲動 `cardListRef.current` 並於 `.app-container` / `.main-content` 套用 `overflow: clip`。
  - `.sidebar` 高度調整為 `86dvh`、修正 `snap-half` 捲動底部留白與 `.mobile-floating-controls` 隨抽屜狀態自動定位（`snap-full` 隱藏冗餘按鈕）；調整手機版右上地圖控制列為雙欄往下避開快速分類膠囊；窄螢幕進階篩選預設收合以保留更大結果瀏覽空間。
- **跨分類遺漏與快捷鍵衝突修補**：
  - `MapSearchBar.jsx` 補齊 `Tabelog 名店` 地圖快速膠囊；全域 `/` 搜尋快捷鍵新增阻擋 `.embed-modal-backdrop` 與 `.modal-backdrop`。
  - `hotelCompare.js` 500m 周邊餐飲統計納入 `Tabelog名店`。

### ✨ v0.5.0 UI/UX 優化與高價值新功能
- **三態保守型日本時間 (JST) 即時營業狀態與過濾 (`src/utils/features.js`)**：
  - 依 `Asia/Tokyo` 時區支援 `24H`、星期範圍、平日／週末與跨午夜時段判讀，對含 `※`、不定休、`L.O.` 等例外語句保守回傳 `unknown`；主欄支援一鍵過濾 `🟢 現在營業中 (JST)`（同步 `?open=1`）。
- **旅途情境一鍵快篩 (`src/utils/contextModes.js`)**：
  - 新增 `🌙 深夜急救`、`☔ 雨天地下直結`（嚴格地下街／車站共構且步行 ≤ 3 分）與 `✈️ 機場快線樞紐`（機場快線直達樞紐站步行 ≤ 8 分）三種情境，並整合 `?scene=` URL 狀態保存。
- **英文／羅馬拼音跨實體模糊搜尋 (`src/utils/search.js`)**：
  - 擴充 `ROMAJI_TO_JA_ALIASES` 與 `matchesTokenOrRomaji`，支援以 `shinjuku`、`ichiran`、`donki`、`toyoko`、`ramen` 等檢索車站、機場、品牌、分類與兩萬餘筆地標。
- **飯店「黃金三角 4 維度」評分與 PK 比較 (`src/utils/hotelCompare.js`、`src/components/HotelCompareModal.jsx`)**：
  - 新增 500m 深夜宵夜密度、1km 米其林/Tabelog 名店數、800m 連鎖購物品牌數與機場快線直達評級，即時計算 0～100 黃金三角綜合評分與最適合標籤。
- **100% 離線日語指差溝通大字卡 (`src/constants/phrasebook.js`、`src/components/PhrasebookModal.jsx`)**：
  - 收錄餐廳入座／點餐、購物退稅與飯店寄放／叫車實戰日語，支援依地標分類自動對應分頁及全螢幕高對比大字模式。
- **多日行程 Day 1～14 / 時段排程、衝突提醒與純向量 PNG 成就圖卡 (`src/utils/collections.js`、`src/utils/achievementCard.js`)**：
  - 路線模式支援指定每站 `Day 1～14` 與時段並隨 CSV 匯出、`checkScheduleConflict` 自動警告明確營業時間衝突；收藏管理彈窗新增五大類制霸統計與零 CORS 風險純向量 900×520 PNG 成就圖卡預覽下載。
- **詳情面板上／下筆切換 (`src/components/SpotInspector.jsx`)**：
  - 支援直接切換清單中上／下一間地標並同步移動地圖視野。

### 🧱 全端技術債清理與模組化重構
- **消除 Hooks 循環依賴與重複過濾邏輯**：
  - 將 `App.jsx`（原 2,158 行）重構精簡至 **994 行**，抽離 `useMapFilters.js`（統一 `clearConditionFilters()` 徹底修正搜尋／定位切換漏清 `cuisine` / `contextScene` / `openNowOnly` 之盲區）、`useUrlShareSync.js`、`ResultsSidebar.jsx`、`SidebarBanners.jsx`、`MobileOverlayControls.jsx` 與 `AppModals.jsx`；透過 `ensureShardsLoadedRef` 移除 `App.jsx` 內的 GPS 同步 `setState` effect。
- **地圖與樣式表領域拆解**：
  - `InteractiveMap.jsx`（原 1,001 行）拆分出 `useMapOverlays.js` 與 `MapFloatingControls.jsx`（補齊圖層選單外部點擊／Esc 關閉）。
  - 將 `components.css` 與 `features.css` 依載入順序拆分為 `components.css`、`mobile_drawer.css`、`map_search.css`、`collections.css`、`features_explore.css`、`features_ux.css`。
- **完整品質與實機驗證**：
  - `Oxlint` 達成 **0 errors、0 warnings**（50 檔案）；Vitest 擴充至 **35 份測試檔、228 項測試全數通過**；於 Debian ARM64 本機安裝 `Chromium 156` 透過 CDP 實測桌面（1280×800）與手機（390×844）WebGL 畫布與互動零錯誤通過。

---

## [v0.4.2] - 2026-12-12 ~ 2026-12-14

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
