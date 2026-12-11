# 升級紀錄（Changelog）

本文件記錄「日本在地導覽地圖」之版本演進。目前仍處於 **0.x 持續開發迭代階段**（尚未釋出正式 1.0）。

---

## [v0.4.1] - 2026-12-10 ~ 2026-12-11

### 🍜 全國爬蟲擴充與門市資料校準（總計 18,321 筆）
- **新增 5 支官方品牌爬蟲與子分類**：
  - 新增 **丸亀製麺**（909 間）、**はなまるうどん**（427 間），並於 `taxonomy.js` / `datagenerate.js` 建立 `烏龍麵` 子分類。
  - 新增 **天丼てんや**（163 筆啟用門市 / 166 筆種子），建立 `天丼・炸物` 子分類並透過座標回退補齊 `prefecture`。
  - 新增 **なか卯**（445 間，歸入 `牛丼`）與 **藍瓶咖啡 Blue Bottle**（26 間，歸入 `咖啡`），同步更新 `mapGeoJson.js` 專屬圖釘色碼。
  - 5 個新品牌已透過 `sync_to_sheet.js` 寫入 Google Sheet「美食餐廳」分頁（1,973 筆全數成功），並補入 `--target=dining` 同步群組。
- **既有爬蟲與資料品質修復**：
  - 修復 **DAISO**、**松屋**（1,176 間）與多支全國爬蟲（藏壽司、3COINS、しゃぶ葉、Shake Shack、六厘舎/舎鈴、Bic Camera）之座標、分頁截斷或索引解析問題；全站啟用門市擴充至 **18,321 筆**，測試擴充至 **28 個測試檔共 184 項測試**全數通過。

### 🚀 重大引擎升級（MapLibre GL + OpenFreeMap 向量地圖）
- **GitHub Pages + Cloudflare Pages 雙軌部署架構**：
  - `deploy.yml` 新增平行 `deploy-cloudflare` job，單次建置 `./dist` 後透過 `cloudflare/wrangler-action@v4` 同步發布至 Cloudflare Pages（`japan-travel-map-guide`）；`ci_test.yml` 針對同儲存庫 PR 啟用自動 Preview 預覽網址。
  - 新增 `public/_headers`，針對 `/`、`/index.html`、`/version.json`、`/sw.js`、`/assets/*` 與 `/data/*` 設定最佳化快取與安全標頭。
- **全面汰換 Leaflet 1.9，升級為 MapLibre GL JS 5 + OpenFreeMap 免費向量地圖**：
  - **預設底圖**：OpenFreeMap **Liberty**（現代色彩、無級縮放銳利字體與高縮放 **3D 建築立體化**）。
  - **多圖資無縫切換**：保留 **OpenFreeMap Bright（清爽圖）**、**日本官方國土地理院（詳細鐵道與出口）**、**國土地理院 衛星航拍實景（`seamlessphoto`）** 與 **Carto Dark Matter `@2x` 暗夜模式**，切換風格時透過 `style.load` 自動重建並回填所有圖層資料。
  - **60fps WebGL GPU Supercluster 聚合**：全站 14,461 處地標直接由 GPU 渲染聚合圓點、懸停高亮光環與品牌色票，徹底消除大量 DOM 節點卡頓；並透過 `spotsByIdRef` Map 確保 GeoJSON 序列化不遺失 `tags` 陣列等原始資料。
  - **2D / 3D 視角切換與指北針歸零**：地圖右側控制列新增 **`3D / 2D`** 傾角切換鈕（`pitch: 48°`）與指北針歸零鈕；桌機右鍵點擊加入 `< 5px` 位移守門，避免右鍵拖曳旋轉地圖後誤彈手動插針視窗。
  - **地理公尺圓形與 WebGL 降級保護**：新增 `src/utils/mapGeoJson.js`（`createGeoJsonCircle` 依緯度 `cos(lat)` 精準繪製 500m / 1km / 2.5km 步行圈、`spotsToGeoJson`、`buildRasterStyle`）；無 WebGL 環境下安全降級顯示提示不白畫面。
- **Vite 8 獨立分包調整**：移除 `leaflet` 與 `leaflet.markercluster` 相依，改為獨立 `vendor-maplibre` chunk；`public/sw.js` 同步升級快取版本至 `0.4.1`。

### 🔒 資安強化、邏輯修復與行動端 UX 優化
- **外部搜尋圖釘與清單連動修正（`App.jsx`、`MapSearchBar.jsx`、`EmptyStateRescue.jsx`）**：於地圖同時標出外部地點（如 `MOS`）時自動隱藏無關全站商店並同步於左側欄列出外部地點；點選單一外部地點僅顯示 **1km 生活圈** 內之收錄地標。
- **全端資安防護升級**：
  - `gas/Code.gs` 改為 `WEBHOOK_SECRET` Fail-Closed 強制驗證、`doGet(getQueue)` 加入密鑰檢查、`ALLOWED_SHEETS` 分頁白名單、`LockService` 並發寫入鎖定與前導空白公式注入防禦。
  - 移除 `scripts/sync_to_sheet.js` 硬編碼正式 GAS URL，並於全部同步腳本與 GitHub Actions 工作流統一傳遞 `WEBHOOK_SECRET`。
  - `scripts/crawl_url.js` 補齊 DNS 解析私網 IP 與手動跳轉（`redirect: 'manual'`）SSRF 雙重驗證，且爬取失敗項目保留 `PENDING` 不誤標 `DONE`。
  - `src/utils/collections.js` 加入 `deflate-raw` 128 KB 解壓上限（防 Decompression Bomb）、修正達 20 組上限時匯入分享清單覆寫第 20 組與 JSON 合併提早中斷問題；`src/utils/urlState.js` 補齊 `sub`/`brand`/`pref` 白名單驗證。
- **前端穩定性、MapLibre 互動與手機端 UX 升級**：
  - 修復 `useShardData.js` 取消載入後狀態脫節、重複觸發 `#share=`、「我附近」誤抓全國 8 分片，以及 `externalSearch.js` 並發穿透節流與暫時性錯誤快取問題。
  - 移除 `InteractiveMap.jsx` 外部圖釘重複 Popup 並排除圖釘/Popup 內長按誤觸手動插針；`public/sw.js` 離線 `/data/*.json` 未命中改回傳合法 `503` JSON。
  - 消除手機版迷你預覽卡與浮動切換鈕重疊、修正手機版 `SpotCard` 路線模式按鈕裁切與縮圖徽章重疊、`SpotInspector` 按鈕網格換行、飯店比較表首欄 `sticky` 凍結、導入 `100dvh` + `safe-area-inset-bottom` 與 `icon-192.png`/`icon-512.png` PWA 圖示。
- **管線與 CI/CD 強化**：
  - `datagenerate.js`、`crawl_url.js`、`crawl_toyoko.js` 失敗時嚴格回傳非零 Exit Code，且移除 `crawl_toyoko.js` 阻塞式 `execSync('curl')` 與無效座標退回東京預設值。
  - `deploy.yml` 部署前加入 `oxlint` 與 `npm test` 關卡；`deploy_worker.yml` 升級為官方 `cloudflare/wrangler-action@v4`（Node 24）；`vite.config.js` 啟用 `isolate: true`，27 個測試檔案共 179 項測試全數通過。

---

## [v0.4.0] - 2026-12-10

### ✨ 新增功能（Features）
- **飯店「500m 生活圈」PK 比較模式（`hotelCompare.js`、`HotelCompareModal.jsx`）**：
  - 支援在飯店卡片與詳情看板一鍵加入比較（最多 3 間），自動載入所有候選飯店 500m 涵蓋之相鄰分片（含跨縣市邊界），即時對比最近車站步行時間與 500m 內樞紐車站、美食、購物藥妝、超商數及旅途設施標籤，並以獎盃標記各列勝出者。
- **地圖「右鍵／長按／按鈕」三棲手動插針建立私房點（`ManualPinModal.jsx`）**：
  - 桌機支援右鍵（`contextmenu`）、手機觸控支援 600ms 長按（移動 `> 10px` 自動取消防誤觸），並於地圖控制列提供 `📍 插針` 模式鈕。
  - 強制日本國土座標驗證、支援填寫名稱、Tabelog / IG 參考網址（自動清洗追蹤參數）與個人備註，直接寫入指定分組並可透過 `#share=` 分享。
- **口袋名單「當日行程動線模式」（`Route Mode`）**：
  - 口袋名單分組橫幅新增 `🧭 路線模式` 開關；開啟後保留使用者 `spotIds` 順序（支援 `↑`/`↓` 調整順序）、地圖繪製編號圓點與紫色虛線動線、卡片顯示相鄰兩站預估距離與步行時間，並提供一鍵 **Google Maps 多站點步行路線**（自動清理 `|` 字元並保護 10 站上限）。

### ⚡ 效能優化與架構模組化（Performance & Refactor）
- **前端 Hooks 與 CSS 模組化瘦身**：
  - `src/App.jsx` 抽離 `src/hooks/useShardData.js`、`src/hooks/useCollectionsState.js` 與 `src/hooks/useNearbyGps.js`，主檔降至千行以內。
  - 拆分巨型 `src/index.css` 為 `src/styles/tokens.css`、`layout.css`、`components.css`、`features.css`。
- **程式碼品質清零**：徹底清除 `src/` 目錄全數 Oxlint 警告（36 檔 **0 errors、0 warnings**，相容 React 19 Compiler）。
- **8 分片 JSON 安全減重**：`scripts/datagenerate.js` 省略分片中空字串、空陣列與重複 `nameJa` 冗餘欄位，降低行動端下載與解析記憶體峰值。
- **PWA 快取版本升級**：`public/sw.js` 升級至 `japan-map-shell-0.4.0` / `japan-map-data-0.4.0`。

---

## [v0.3.2] - 2026-12-07

### ⚡ 效能優化與架構模組化（Performance & Refactor）
- **`search_lite.json` v2 字串字典壓縮（向下相容 v1）**：將 14,461 筆搜尋索引中的 5 項重複字串欄位（品牌、大類、都道府縣、車站、分片）抽為整數字典索引，大幅縮減下載體積；`src/utils/dataLoader.js` 新增 `hydrateSearchLiteData` 同時相容 v1 舊陣列與 v2 字典格式，確保 Service Worker 過渡期零崩潰。
- **Vite 8 Rolldown 拆包 ＋ `CollectionsModal` 懶載入**：透過 `build.rolldownOptions.output.codeSplitting` 拆出 `vendor-react`、`vendor-leaflet`、`vendor-icons` 獨立快取分包，並以 `React.lazy` 按需載入 `CollectionsModal` 與 `qrcode`，徹底消除 Vite `> 500 kB` 建置警告。
- **大檔案模組化拆分**：
  - 自 `src/App.jsx` 抽出 `SpotInspector.jsx`、`EmptyStateRescue.jsx`、`ActiveFiltersStrip.jsx`。
  - 自 `src/components/InteractiveMap.jsx` 抽出 `src/utils/mapMarkers.js`（集中管理圖磚、自訂 SVG 圖釘與 XSS-Safe Popup），地圖主檔由 1,033 行瘦身至 ~510 行。
  - 新增獨立樣式檔 `src/styles/features.css` 集中管理新功能樣式。

### ✨ 新增功能（Features）
- **外部查點「一鍵在地圖同時標出全部結果」**：搜尋未收錄連鎖店（如 `天丼てんや`）找到 2 處以上分店時，可一鍵在地圖繪製編號紫色圖釘（`1, 2, 3...`）並自動縮放視野比較位置；點擊任一圖釘聚焦並繪製單一 500m / 1km 光圈（避免多光圈重疊）。
- **URL 篩選狀態安全雙向同步（`src/utils/urlState.js`）**：支援透過 `?station=新宿站&cat=飯店&brand=東橫INN` 等網址分享篩選視角（嚴格白名單驗證、採用 `history.replaceState` 不污染上一頁，且 `#share=` 旅伴分享連結一律優先）。
- **全螢幕「計程車／問路用」大字體日文地址卡（`TaxiAddressModal.jsx`）**：於詳情看板點擊 **「🚕 計程車卡」**，強制以高對比純白底＋純黑超大字體呈現日文店名、郵遞區號、完整地址、最近車站與日文禮貌用語，100% 離線可用。
- **手機版「發現新版」浮動更新橫幅**：補齊手機 PWA 使用者在 `Navbar` 下方偵測到新部署版本時的一鍵清快取更新入口。

### 🐛 維護與相容更新（Maintenance）
- **修復 Vite 8 Rolldown 拆包後白畫面（`ReferenceError: L is not defined`）**：新增 `src/utils/leafletGlobal.js` 於 `leaflet.markercluster` 載入前強制將 `L` 掛載至 `window.L` / `globalThis.L`，並以生產環境 `dist/` bundle 執行 jsdom 冒煙測試確認零錯誤完整渲染。
- `workers/apa-crawler/wrangler.toml` 停用每日自動 Cron 排程（改為 `crons = []`），避免浪費 Cloudflare Worker 資源，改為需要時手動透過 `POST /crawl/apa`（Bearer Token）觸發。
- `public/sw.js` 快取版本升級至 `japan-map-shell-0.3.2` / `japan-map-data-0.3.2`，首頁導覽列與 `dist/version.json` 同步更新為 `v0.3.2`。

---

## [v0.3.1] - 2026-12-07

### ✨ 新增功能（Features）
- **Tabelog 繁中版合規深連結整合（方案 A，零爬蟲）**：
  - 於 `src/utils/navigation.js` 新增 `buildTabelogSpotSearchUrl`、`buildTabelogStationSearchUrl`、`toJapaneseAreaName` 與 `isTabelogUrl`（嚴格比對 `tabelog.com` 主網域／子網域）。
  - 美食餐廳詳情看板、外部查點／自訂私房點與地圖 Popup 新增 **「🍽️ Tabelog 查評分」** 按鈕，自動以日文店名（剔除括號雜訊）＋日文車站／都道府縣組裝繁中版搜尋網址（`https://tabelog.com/tw/rstLst/?sw=...&sa=...`）。
  - 車站／國際機場生活圈聚焦橫幅新增 **「🍽️ Tabelog 看此區高分美食」** 快捷連結（`SrtT=rt` 依評分排序；機場自動採日文機場名不誤加「駅」字尾）。
- **自訂私房點支援任意安全 HTTPS 參考網址（方案 B）**：
  - 已儲存之自訂私房點支援貼上 Tabelog / IG / 官網等任意安全 `http(s)://` 連結；若為 `tabelog.com` 自動辨識顯示專屬 **`🍽️ Tabelog`** 徽章與直達按鈕。
  - 新增 `cleanReferenceUrl` 自動剝除 `utm_*`、`fbclid`、`igshid` 等追蹤參數並阻擋含 `user:pass@` 釣魚連結與 `javascript:` XSS。
  - `#share=` 壓縮分享連結向下相容擴充第 6 欄 `referenceUrl`（無連結時維持 5 元組不膨脹），JSON 備份同步保留。
- **靜態部署即時版本檢測與一鍵更新（`version.json`）**：
  - `vite.config.js` 建置期注入 Git Build Hash 與台北建置時間並產出不快取之 `dist/version.json`（`public/sw.js` 明確排除快取）。
  - 導覽列新增即時版本狀態膠囊（`✓ 已是最新靜態版本`／`⬆️ 發現新版，點此更新`）與手動刷新按鈕 `↻`，偵測到新版時可一鍵清除舊版 Service Worker 快取並重載。

### 🐛 錯誤修復（Fixes）
- **未收錄關鍵字 0 命中自動線上查點**：修復點擊「最近搜尋」或直接按 Enter 進入左側欄 0 結果畫面時未自動觸發線上查點的問題，並在 `MapSearchBar` 加入中文／日文輸入法（IME `isComposing`）選字按 Enter 防誤觸。
- **PWA 快取版本升級**：`public/sw.js` 升級至 `japan-map-shell-0.3.1` / `japan-map-data-0.3.1`。

---

## [v0.3.0] - 2026-12-06

### ✨ 新增功能（Features）
- **未收錄地點即時線上查點（`src/utils/externalSearch.js`）**：
  - 搜尋收錄清單外的任意日本景點、獨立小店或地址時，於搜尋下拉選單提供明確的 **「🌐 線上搜尋日本真實地點」** 觸發按鈕（亦支援 0 命中時按 Enter 觸發），並附上 **「🗺️ 直接用 Google Maps 搜尋」** 零成本保底外連。
  - 採用 **OSM Photon**（`photon.komoot.io`，日本邊界盒限定 + 視野優先）與 **日本國土地理院 GSI** 雙源並查（經實測 Nominatim 會對 GitHub Pages 來源回傳 HTTP 403，故改採具 `ACAO: *` 的 Photon + GSI）。
  - 內建**台灣旅人常用景點繁中 → 日文轉換字典**（如 `晴空塔` → `東京スカイツリー`、`美麗海水族館` → `沖縄美ら海水族館`、`藍瓶咖啡` → `Blue Bottle Coffee` 等）、50 公尺座標去重、1.2 秒節流、6 秒逾時保護、日本國土座標過濾與 GSI 嚴格字詞相關性驗證（避免「東」字誤配北海道札幌東區）。
- **紫色臨時大頭針與周邊 500m / 1km 生活圈探索**：
  - 選取外部查詢地點後，於地圖繪製專屬紫色焦點大頭針與 500m / 1km 步行光圈，並自動按需載入對應區域分片，立即探索該私房點周邊已收錄之飯店、美食、藥妝與超商。
  - 與車站聚焦、「我附近」GPS 模式維持單一焦點互斥，避免多個光圈重疊。
- **可儲存、可分享之「自訂私房點」（Collections v3 相容升級）**：
  - 於外部地點詳情面板一鍵點擊 **「⭐ 存成私房點」**，即可將座標與地址持久化至 `LocalStorage`（`collectionsState.customSpots`），並以專屬紫色星標顯示於地圖與口袋名單，支援填寫個人備註與 JSON 備份匯出/匯入。
  - 內建自動垃圾回收（GC）：當自訂點從所有分組移除或分組被刪除時，自動清理未引用資料不佔用空間。
  - 升級 `#share=` 壓縮分享格式（向下相容 v2），支援一併攜帶最多 20 個自訂私房點（壓縮座標至小數點後 5 位並嚴格驗證日本邊界盒與字串長度），旅伴開啟連結即可預覽並一鍵匯入。

### 🐛 錯誤修復（Fixes）
- **修復選定車站後滑動地圖鄰近區域商店消失問題**：移除 `selectedStation` 模式下的 2.5km 硬性隱藏門檻，且選定車站時不再鎖死 `selectedRegion` / `selectedPrefecture`，避免從上野滑往日本橋或跨縣市拖曳地圖時東橫 INN 等門市整片消失。
- **PWA 快取版本升級**：`public/sw.js` 同步升級至 `japan-map-shell-0.3.0` / `japan-map-data-0.3.0`，首頁導覽列版本徽章更新為 `v0.3.0`。

---

## [v0.2.0] - 2026-12-06

### ✨ 新增功能（Features）
- **地圖懸浮統一搜尋列（`MapSearchBar`）**：
  - 一次搜尋 **7 大國際機場**、**364 座樞紐車站**、**品牌/分類**、**47 都道府縣**與 **14,462 處地標門市**。
  - 內建繁中 / 日文漢字模糊標準化（如 `淺草` ↔ `浅草`、`澀谷` ↔ `渋谷`、`站` ↔ `駅`）、多關鍵字查詢、`/` 或 `Ctrl/Cmd + K` 快捷聚焦、最近搜尋紀錄與熱門建議。
  - 地圖上方快速分類晶片支援「再按一次取消即清空地圖」直覺操作。
- **8 大區域按需分片載入 + `search_lite.json` + PWA 離線化（Phase 1）**：
  - 首屏僅載入 **66 KB `meta_index.json`**，移除原 18.16 MB 巨型 `spots` JS chunk，主 JS Bundle 降至 ~578 KB（gzip ~176 KB）。
  - 8 個地理分片（`tokyo`、`kanto_other`、`hokkaido`、`tohoku`、`chubu`、`kinki`、`chugoku_shikoku`、`kyushu_okinawa`）依視野、篩選條件或跨區搜尋自動按需載入。
  - 新增 `public/manifest.webmanifest` 與 `public/sw.js`（全相對路徑 `./` 相容 GitHub Pages 子路徑；僅快取同源 App Shell 與分片 JSON，絕不快取第三方無 CORS 圖磚以防配額膨脹）。
- **旅途現場實戰 UX（Phase 2）**：
  - **「我附近」一鍵 GPS 模式**：自動載入所在分片、繪製 500m / 1km / 2.5km 步行光圈、依真實距離排序並支援室內低精度誤差（> 300m）警示與權限引導。
  - **Google Maps 風格手機三段式底部抽屜**：收合（`peek` 68px）/ 半開（`half` 46vh）/ 全開（`full` 86vh），拖曳手勢限定於把手區不干擾內層清單捲動。
  - **桌機卡片 ↔ 地圖標記雙向高亮連動**：相容 `MarkerCluster`，可安全高亮獨立標記或聚合圓點。
- **分組口袋名單與同行分享系統（Phase 3）**：
  - 純前端零帳號 `LocalStorage` 多分組管理（自動遷移舊版 `japan_guide_favorites_v1`）、支援每間地標填寫個人短備註（≤ 80 字）。
  - 支援原生 `CompressionStream('deflate-raw')` 壓縮 `#share=...` 分享網址（自動附帶跨分片代碼）、真實可掃描 QR Code（> 900 字元自動切換提示）與 JSON 備份匯出/匯入合併。
- **情報深度與內容擴充（Phase 4）**：
  - 新增**脈絡化旅途標籤快篩**（飯店：免費早餐/大浴場/附停車場；購物藥妝：免稅/24H/附停車場；美食與超商：24H 已標記）。
  - 新增 **日本 7 大國際機場樞紐**（NRT / HND / KIX / CTS / OKA / FUK / NGO）與進市區鐵道接駁資訊。
  - 新增實測官方爬蟲與 GSI 驗證種子：**どうとんぼり神座（128 間）**、**敘敘苑（69 間，新增日式燒肉子類）**、**AFURI（16 間）**，全站地標達 **14,462 處**。
- **首頁版本號顯示**：於導覽列標題旁注入建置期 `v0.2.0` 徽章（懸停顯示建置時間），方便靜態部署後即時確認線上版本。

### 🔒 資安強化（Security）
- 移除 `workers/apa-crawler/src/index.js` 與 `wrangler.toml` 中寫死的正式 `GAS_WEBHOOK_URL`，並於 Worker `/crawl/apa` 端點強制要求 `POST` + `Authorization: Bearer <CRAWLER_API_TOKEN>`。
- `gas/Code.gs` 新增 `WEBHOOK_SECRET` 選用密鑰驗證、Google Sheets 公式注入過濾（`= + - @`）與批次寫回。
- `scripts/crawl_url.js` 移除 `execSync` / `curl`，改用原生 `fetch()` 與 SSRF 私有 IP 阻擋；`.github/workflows/crawl_url.yml` 移除 `eval`。
- `InteractiveMap.jsx` 所有 Leaflet Popup 全面加入 `escapeHtml()` 與 `sanitizeHttpUrl()`，徹底修補 Stored XSS。

### 🐛 錯誤修復與資料清理（Fixes）
- 修復每週 `crawl_toyoko.yml` 覆寫整份 `spots.json` 導致其他 14,000+ 筆資料遺失之問題。
- 修復 `region` / `prefecture` 格式不一致（如 `kyushu` vs `九州・沖繩`、`沖縄県` vs `沖繩縣`）導致沖繩那霸東橫 INN 與全國數千間門市遭漏篩的問題，並將 26 筆殘留「其他」區域門市歸戶清零。
- 修復 `datagenerate.js` 啟用 Google Sheet 時靜默清空本地種子之問題（改為 ID Upsert 合併），並剔除 15 筆誤抓之海外中國薩莉亞門市。
- 修復切換大分類時殘留前一個分類之標籤篩選條件導致結果為空的邏輯異常。
- 地圖 Popup 改用 `cluster.addLayers` 批次渲染、Lazy Popup 延遲建構與統一 `buildWalkingNavUrl` 智慧步行導航。
- 清理未使用之舊版範本檔案（`src/App.css`、`src/components/SyncModal.jsx`、`src/assets/*`），並修正 `index.html` viewport 無障礙縮放限制。

---

## [v0.1.0] - 2026-10-06

- 建立日本在地導覽地圖基礎架構（React 19 + Vite + Leaflet + MarkerCluster）。
- 導入三層分類體系（飯店旅館、購物藥妝、在地美食、便利商店）與 364 座實體車站生活圈索引。
- 整合全國連鎖品牌種子資料（東橫 INN、APA、唐吉訶德、松本清、3C 家電、UNIQLO、無印良品、3COINS、LOFT、DAISO、拉麵/牛丼/壽司/定食/鍋物/超商）。
- 建立 GitHub Actions 自動化 CI 測試與 GitHub Pages 靜態部署流程。
