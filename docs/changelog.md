# 升級紀錄（Changelog）

本文件記錄「日本在地生活圈與全國門市導覽地圖」之版本演進（目前為 `0.5.0` 持續開發完善階段）。

---

## [v0.5.0] - 2027-01-01（最新：技術債全面清零＋`AGENTS.md` 第 27 條鐵律＋全工作流 SHA 鎖定＋分散式限流＋爬蟲結構化強化）

### Governance & CI/CD Supply-Chain Security
- **[AGENTS.md](file:///workspaces/japan-travel-map-guide/AGENTS.md)**：新增 **鐵律 #27**（發現任何問題、錯誤或技術債一律當下徹底處理，絕不推拖「留到下次」）。
- **全 10 份 GitHub Actions 工作流（`.github/workflows/*.yml`）**：所有第三方 Action 標籤全面鎖定至經 GitHub API 驗證之不可變 Commit SHA；補齊 `crawl_queue.yml`、`crawl_url.yml`、`deploy_travel_api.yml`、`deploy_worker.yml` 最小權限 `permissions: contents: read`；全面移除 `|| vars.GAS_WEBHOOK_URL` 備援；`deploy.yml` 與 `ci_test.yml` 改用 `run:` + `env:` 呼叫 `wrangler pages deploy`（修復 `wrangler-action` 不展開 `$DEPLOY_BRANCH` 導致部署至 `deploy-branch` 別名而非 `main` 正式站之問題）；`crawl_tabelog.yml` 驗證升級為 `audit_coords.js --strict && npm test`。
- **[workers/travel-api/wrangler.toml](file:///workspaces/japan-travel-map-guide/workers/travel-api/wrangler.toml)**：啟用 Cloudflare `[[ratelimits]]` 分散式限流綁定（`API_RATE_LIMITER`，`namespace_id = "1001"`，每 60 秒 60 次）。

### Scrapers & Code Debt Cleanup
- **CLI 進入點全面標準化（47 支腳本）**：統一使用 `process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href`，並補齊原本無守護的 6 支腳本（`crawl_url.js`、`datagenerate.js`、`sync_station_coords.js`、`expand_stations_heartrails.js`、`crawl_phase4_dining.js`、`geocode_donki_full.js`）。
- **[scripts/scrapers/crawl_loft.js](file:///workspaces/japan-travel-map-guide/scripts/scrapers/crawl_loft.js)**：改採 `<dl><dt>/<dd>` 配對解析 `住所` / `営業時間` / `電話番号`，支援 Unicode 破折號並移除 `Math.random()` 假 ID 退路。
- **[scripts/crawl_toyoko.js](file:///workspaces/japan-travel-map-guide/scripts/crawl_toyoko.js) / [scripts/crawl_apa.js](file:///workspaces/japan-travel-map-guide/scripts/crawl_apa.js)**：移除硬編碼 OGP 圖片退路與未使用變數，並補齊 `validateSpotsBatch` 匯入與 `--sync` 前驗證阻斷。
- **[scripts/scrapers/crawl_dormyinn.js](file:///workspaces/japan-travel-map-guide/scripts/scrapers/crawl_dormyinn.js) / [scripts/scrapers/crawl_matsufuji.js](file:///workspaces/japan-travel-map-guide/scripts/scrapers/crawl_matsufuji.js)**：移除冗餘 `coordBuckets` 分桶迴圈、死碼 `geocodeAddressGSI`、未使用 `offsetAdjusted`、過時 `+0.0024` 註解與 `Math.random()` 假 ID。
- **Unicode 破折號電話正則補齊**：升級 `crawl_superhotel.js`、`crawl_url.js`、`crawl_bic_camera.js`、`crawl_taxfree_chains.js`、`crawl_phase4_dining.js` 支援全形／Unicode 減號（`[-－−‐ー–—]`）。

## [v0.5.0] - 2027-01-01（3 角度深度審查全面修復 — 資安／深色模式無障礙／離線包／地理編碼／CI 防漏報）

### Security & CI/CD
- **[sync_to_sheet.yml](file:///workspaces/japan-travel-map-guide/.github/workflows/sync_to_sheet.yml)**：移除可覆蓋 `GAS_WEBHOOK_URL` 造成 `WEBHOOK_SECRET` 外洩的 `inputs.gas_webhook_url` 輸入、加上 `permissions: contents: read`、嚴格白名單驗證 `https://script.google.com/macros/s/*` 並於同步前執行 `audit_coords.js --strict`。
- **[audit_coords.yml](file:///workspaces/japan-travel-map-guide/.github/workflows/audit_coords.yml)**：改以 `env:` 傳遞 `SAMPLE` 防 shell 注入，並加上 `set -euo pipefail` 修復 `| tee` 吞掉失敗退出碼導致警報 Issue 永不觸發的 Bug。
- **[ci_test.yml](file:///workspaces/japan-travel-map-guide/.github/workflows/ci_test.yml) / [deploy.yml](file:///workspaces/japan-travel-map-guide/.github/workflows/deploy.yml)**：新增 `permissions: contents: read`、`env:` 傳遞 PR 分支名、並於部署前接入 `audit_coords.js --strict`。
- **[gas/Code.gs](file:///workspaces/japan-travel-map-guide/gas/Code.gs)**：加固 `addQueue` SSRF 過濾（阻擋 `user:pass@`、尾點、`*.localhost`、CGNAT `100.64/10`、長度 > 2048）與 `markQueueDone` 空表防護；**[workers/apa-crawler/src/index.js](file:///workspaces/japan-travel-map-guide/workers/apa-crawler/src/index.js)** 移除殘留 Unsplash 並補齊 GSI 驗證。
- **API / MCP 防護**：[travelApiCore.js](file:///workspaces/japan-travel-map-guide/src/utils/core/travelApiCore.js) 對 `bookingUrl` 套用 `sanitizeHttpUrl`；[workers/travel-api/src/index.js](file:///workspaces/japan-travel-map-guide/workers/travel-api/src/index.js) 與 [mcp_server.js](file:///workspaces/japan-travel-map-guide/scripts/mcp_server.js) 防護 `arguments: null` 與非字串 `rpc.method`。

### Fixed (Frontend, Dark Mode, Offline Packs & Importer)
- **深色模式隱形文字修復**：[LegalInfoModal.jsx](file:///workspaces/japan-travel-map-guide/src/components/LegalInfoModal.jsx) 與 [OfflinePackModal.jsx](file:///workspaces/japan-travel-map-guide/src/components/OfflinePackModal.jsx) 改用真實 CSS tokens（`--bg-card` / `--text-main` / `--text-muted` / `--bg-soft` / `--border`），補齊 **≥44×44px** 觸控目標與 WCAG AA 對比度、修正 `try/catch` 錯誤提示；[SidebarBanners.jsx](file:///workspaces/japan-travel-map-guide/src/components/SidebarBanners.jsx) 與 [SpotInspector.jsx](file:///workspaces/japan-travel-map-guide/src/components/SpotInspector.jsx) 徽章改為 CSS 變數亮暗雙主題。
- **離線資料包與 Service Worker 修復**：[offlinePacks.js](file:///workspaces/japan-travel-map-guide/src/utils/offlinePacks.js) 修正不存在的 `kyushu.json` / `okinawa.json` → `kyushu_okinawa.json` 並補上 `kanto_other.json`，新增 JSON `Content-Type` 防污染與失敗回滾；[public/sw.js](file:///workspaces/japan-travel-map-guide/public/sw.js) 將 `japan-map-offline-packs-v1` 加入 `VALID_CACHES` 防止部署時清空離線包。
- **[App.jsx](file:///workspaces/japan-travel-map-guide/src/App.jsx)**：修復 `onRemoveCompareHotel` 在 `setState` updater 內呼叫另一個 `setState`（鐵律 #18），並將 `isOfflinePackModalOpen` / `isLegalInfoModalOpen` 納入全域 `Escape` 防護。
- **[externalImport.js](file:///workspaces/japan-travel-map-guide/src/utils/externalImport.js) / [CollectionsModal.jsx](file:///workspaces/japan-travel-map-guide/src/components/CollectionsModal.jsx) / [useCollectionsState.js](file:///workspaces/japan-travel-map-guide/src/hooks/useCollectionsState.js)**：限制 200KB / 500 筆與 Google Maps 網域白名單、防護 `null` JSON 元素與隨機 ID 衝突、保留 `referenceUrl` 與筆記、`handleImportJson` 回傳 `{ ok }` 防止失敗顯示假成功、修正重新命名 `Escape` 關閉整個視窗。
- **[spotInsights.js](file:///workspaces/japan-travel-map-guide/src/utils/spotInsights.js)**：對齊 `features.js` 30 分鐘打烊門檻、支援平日/假日分段與 `翌` 跨夜時間、補齊 `extractDiningNuanceTags` 否定詞防護（`予約不要`、`お通しなし`、`分煙` 等），且排除 `isCustom` 地點誤標建物級徽章。

### Fixed (Geocoder, Validator, Scrapers & Seeds)
- **[geocoder.js](file:///workspaces/japan-travel-map-guide/scripts/core/geocoder.js)**：修復 `extractPrefAndMuni` 無法解析內含 `都/府/道/県` 市名（影響 **1,161 筆**如 `京都市`、`宇都宮市`、`府中市`、`甲府市`）與雙市名（**113 筆**如 `四日市市`、`野々市市`）；保留片假名長音 `ー`；修復 `西入る` 多餘 `る`；補強 `classifyGsiPrecision`、`isGarbageAddress` 與 `geocodeOsmPhoton` 名稱比對。
- **[validator.js](file:///workspaces/japan-travel-map-guide/scripts/core/validator.js)**：修復 `kanjiNumToAscii` 十位數錯誤（`二十`→`20`、`三十`→`30`）與繁簡混合重複都道府縣正則；清除種子資料中 **6 筆**真實重複字首（`沖繩縣沖縄県` ×5、`福岡県県` ×1）。
- **[sync_to_sheet.js](file:///workspaces/japan-travel-map-guide/scripts/sync_to_sheet.js) / [crawler_utils.js](file:///workspaces/japan-travel-map-guide/scripts/scrapers/crawler_utils.js) / 爬蟲群**：同步時清除 `imageUrl`/`images` 並執行 `validateSpotsBatch` 過濾、轉傳 `coordSource`/`coordPrecision`、修復 `crawl_ichiran.js` `(0,0)` 防護、`crawl_url.js` `schemaData.image` 陣列檢查、移除 `crawler_utils.js`/`crawl_ippudo.js`/`crawl_donki.js` 殘留 Unsplash、補齊 `crawl_dormyinn.js` Unicode 破折號電話正則。

## [v0.5.0] - 2027-01-01（Policy A+ 零第三方圖片熱連結＋再修 43 筆零星 `<=4` 位小數偏移＋擴充 Google Sheet 同步目標）

### Compliance & Data Accuracy
- **Policy A+ 圖片合規（零第三方 CDN 熱連結）**：[scripts/datagenerate.js](file:///workspaces/japan-travel-map-guide/scripts/datagenerate.js) 移除全部 `5,285` 筆未授權第三方 CDN 圖片熱連結（`award-cdn.tabelog.com`、`toyoko-inn.imagewave.pictures`、`prod-pics.guide.michelin.com`、`www.superhotel.co.jp`、`dormy-hotels.com`、`imagedelivery.net`），全站改採精緻品牌色向量卡片呈現（保留 `bookingUrl` 直達官網）；[scripts/audit_coords.js](file:///workspaces/japan-travel-map-guide/scripts/audit_coords.js) 硬閘門升級為 `hotlinkCount === 0`。
- **複核修復剩餘 62 筆 `<=4` 位小數門市（降至 `19` 筆）**：透過 GSI 逐筆重驗證，修復 `43` 筆 `>15m` 偏差（含 `くら寿司 西陣店` **1,312m**、`友都八喜 京都` **203m**、`DAISO 深谷原郷` **226m**、`ひたちなか` **224m**、`草津` **217m**、`ねぎし ヤエチカ` **144m**、以及濱松 2024 行政區更名 `中区 → 中央区` 修復 Bic Camera / 松本清）；保留關西機場 T1 出境區實測座標與 JR 京都站西口 Bic Camera 實體座標。
- **Google Sheet 同步工作流擴充**：[.github/workflows/sync_to_sheet.yml](file:///workspaces/japan-travel-map-guide/.github/workflows/sync_to_sheet.yml) 新增 `loft`、`matsufuji`、`jojoen`、`bluebottle` 獨立同步選項，並修正 [scripts/sync_to_sheet.js](file:///workspaces/japan-travel-map-guide/scripts/sync_to_sheet.js) 品牌門市數標籤。

## [v0.5.0] - 2027-01-01（全專案座標偏移根治＋26 條防錯鐵律 `AGENTS.md`＋商業級品質閘門＋P0/P1 商用功能）

### Fixed & Data Integrity
- **統一地理編碼核心 [scripts/core/geocoder.js](file:///workspaces/japan-travel-map-guide/scripts/core/geocoder.js)**：建立唯一座標解析入口，剝離 `日本、` 字首（消滅 GSI 誤中 `長野県麻績村日` 179–702 km）、雙重驗證都道府縣與行政區、自動剝離京都 `通り上る/下る` 街名描述、拒絕 `city`/`pref` 質心退回、全面停用 Google Maps iframe `!2d!3d` 直用與 `+0.0024` 魔術常數。
- **全面修復 6 大偏移族群**：
  - **`Dormy Inn + 御宿野乃`（95 / 105 間修正）**：根治 `!2d` 系統性西偏 150–243m（含 `長野` 誤中北郷 8.5 km 與 `小松` OSM 精準節點）。
  - **`LOFT`（20 筆髒地址重抓＋大偏移修正）**：重抓官方 `<dl><dt>住所</dt>` 並以 GSI 重定位，修正 `有明ロフト`（**8,549m**）、`おのだサンパーク`（**13,725m**）、`徳島`（**5,728m**）、`川崎`（**5,015m**）、`福井`（**3,634m**）、`松本`（**2,789m**）、`宇都宮 FKD` 與 `小豆沢`。
  - **`六厘舎 / 舎鈴`（27+ 間修正）**：`羽田空港店`（241m）、`上野店`（235m）、`ソラマチ店`（313m）、`ゲートシティ大崎`（383m）、`KITTE大阪`（387m）；`東京ラーメンストリート店` 保留東京車站一番街八重洲側實測入口座標（`35.680594, 139.768080`）。
  - **京都中京區質心堆疊（5 間解除）**：`Super Hotel 京都四条河原町`、`くら寿司` ×2、`藍瓶咖啡`（補齊完整地址與清除 HTML）、`鬼塚虎 京都` 全數還原為真實町名番地座標。
  - **HTML / 粗精度 / 重複清理**：清除 `敘敘苑` 28 筆 `<br>`；重定位 `shopping_seed.json`（181 筆）、`bic_camera_seed.json`（39 筆＋刪 3 筆機場重複）、`convenience_seed.json`（20 筆＋刪 14 筆重複，`5,087 → 5,073`），總計 **`31,601`** 筆地標。
  - **車站主檔淨化**：以 HeartRails Express / OSM 補齊 `茅崎站`、`熊本櫻町巴士總站`、`對馬比田站`、`對馬嚴原站`、`沖繩石垣站`，**`seed_hotel` 假車站退回數降為 `0`**。
- **爬蟲防呆升級**：移除 `crawl_donki.js`、`crawl_all_apa.js`、`crawl_ippudo.js`、`crawl_ichiran.js`、`toyoko.js`、`crawl_kura.js` 靜默退回東京站／新宿／縣廳邏輯。

### Added (Commercial Readiness & P0+P1 Features)
- **防錯規範與授權**：新增根目錄 [AGENTS.md](file:///workspaces/japan-travel-map-guide/AGENTS.md)（26 條真實歷史防錯鐵律）與 [LICENSE](file:///workspaces/japan-travel-map-guide/LICENSE)（MIT＋第三方資料歸屬）。
- **Policy A 圖片合規與座標溯源**：`datagenerate.js` 全面移除 `26,118` 筆 `images.unsplash.com` 通用假圖，並為全體地標標註 `coordSource` / `coordPrecision` / `coordVerifiedAt`。
- **永久 CI 品質閘門與週檢**：升級 [scripts/core/validator.js](file:///workspaces/japan-travel-map-guide/scripts/core/validator.js)（跨品牌質心堆疊、HTML 外洩、髒地址偵測）、新增 [scripts/audit_coords.js](file:///workspaces/japan-travel-map-guide/scripts/audit_coords.js) 接進 `ci_test.yml`，並新增每週自動巡檢 [audit_coords.yml](file:///workspaces/japan-travel-map-guide/.github/workflows/audit_coords.yml)（離線全項 `0` 錯誤；live GSI 抽樣 `33` 筆 `>150m` 偏移 = **`0.0%`**）。
- **P0 + P1 新功能**：
  - [SpotInspector.jsx](file:///workspaces/japan-travel-map-guide/src/components/SpotInspector.jsx) 整合 **座標信心度徽章**、**即將打烊警示（≤45 分）**、**台日雙語餐飲規則標籤**，回報 Issue 自動帶入座標來源與精度。
  - [OfflinePackModal.jsx](file:///workspaces/japan-travel-map-guide/src/components/OfflinePackModal.jsx)（Cache Storage 分區離線包下載／更新／清除）、[LegalInfoModal.jsx](file:///workspaces/japan-travel-map-guide/src/components/LegalInfoModal.jsx)（隱私權／授權歸屬／免責聲明／透明度揭露）接入生活圈小幫手。
  - [CollectionsModal.jsx](file:///workspaces/japan-travel-map-guide/src/components/CollectionsModal.jsx) 新增 **Google Maps 連結／CSV／JSON 批次匯入**。
  - [SidebarBanners.jsx](file:///workspaces/japan-travel-map-guide/src/components/SidebarBanners.jsx) 新增 **特快列車與周遊券徽章**（N'EX / Skyliner / Haruka / Rapi:t / 富士回遊等）。

## [v0.5.0] - 2027-01-01（修復 Shake Shack 渋谷偏移 308m／六本木館別誤植＋補齊 3 座東京核心車站至 998 站）

### Fixed & Data Accuracy
- **[scripts/scrapers/crawl_shakeshack.js](file:///workspaces/japan-travel-map-guide/scripts/scrapers/crawl_shakeshack.js)**：改為**一律抓取官網詳細頁＋日本國土地理院 GSI 座標優先**（備援 `SHAKE_SHACK_FALLBACK_COORDS` 僅作離線降級且已全面對齊 GSI）；新增 `cleanShakeShackAddress()`（清除設施／交通說明雜訊並保留館名）、`cleanShakeShackHours()`（移除年末年始公告且保留活動時段不為空字串），修正電話正則支援 Unicode 破折號（補齊 `tokyo-int`、`hakata`），並以 `pathToFileURL` 保護 CLI 進入點。
- **全面修正 `dining_seed.json`（及 `shakeshack_seed.json`）內 20 間 Shake Shack**：
  - **`Shake Shack 渋谷`**：修正硬編碼偏移 **`308m`**（`35.661667, 139.701389` → GSI `35.661480, 139.697983`，補齊電話與營業時間）。
  - **`Shake Shack 六本木`**：修正錯誤館別（原 `ヒルサイド 1F` → 官網 `ノースタワー1F`，`35.662037, 139.730408`）；**`ミナモア広島`** 修正為 `ミナモア 東2F`。
  - 同步校正 `東京ドーム`（`237m`）、`みなとみらい`（`177m`）、`外苑いちょう並木`（`89m`）、`西新宿`（`77m`）、`大丸心斎橋`（`66m`）。
- **[scripts/core/station_anchors.js](file:///workspaces/japan-travel-map-guide/scripts/core/station_anchors.js)**：依 HeartRails Express API 補齊 **`外苑前站`**、**`青山一丁目站`**、**`二子玉川站`**（`station_master.json` `998 → 1,001` 座、活躍車站 `995 → 998` 座、`meta_index.json` `176.0 KB`）；`外苑いちょう並木` 正確配對 `外苑前站 (6m)`、`二子玉川` 配對 `二子玉川站 (6m)`、`大丸心斎橋` 配對 `心齋橋站 (4m)`。
- **測試**：於 [tests/unit/dining_scraper.test.js](file:///workspaces/japan-travel-map-guide/tests/unit/dining_scraper.test.js) 新增 `cleanShakeShackAddress` / `cleanShakeShackHours` 單元測試（`oxlint 0/0`、Vitest 相關 6 套件 `41/41 passed`）。

## [v0.5.0] - 2026-12-30（修復手機版「查看列表 (N)」點開未顯示店家與地圖空圖釘問題）

### Fixed
- **修復「視野內 106 處地標／查看列表 (106)」與地圖空圖釘／空白探索頁不同步**：
  - 根因：先前在 GPS `我附近` 關閉（`onExitNearby`）或清除篩選晶片時，已載入之 `tokyo` 分片仍留在記憶體使 `inBoundsSpots.length > 0`（顯示 `查看列表 (106)` 與 `視野內 106 處地標`），但 `isExploreMode` 被重設為 `true`，導致 `<InteractiveMap />` 收到 `[]`（無任何圖釘）且點開列表顯示 `WelcomeExplorer` 而非店家清單。
  - **[src/App.jsx](file:///workspaces/japan-travel-map-guide/src/App.jsx)**：`onExitNearby`／取消分類晶片／清除搜尋／取消收藏在區域已有載入門市時保留圖釘與列表；集中 `handleSetMobileDrawerSnapWithList` 確保只要視野內有門市，點開列表／上滑抽屜／切回探索分頁皆直接顯示 `<ResultsSidebar />` 真實店家；統一 `InteractiveMap` 與抽屜計數來源；冷啟動未載入分片時抽屜標題改顯示 `🧭 探索分類與熱門車站`。
  - **[src/components/MobileOverlayControls.jsx](file:///workspaces/japan-travel-map-guide/src/components/MobileOverlayControls.jsx)**：冷啟動無門市時浮動按鈕誠實顯示 `探索分類`（不再出現誤導性 `查看列表 (0)`）；GPS 已定位（`hasUserLocation`）時常駐顯示單手生活圈快捷列（超商／藥妝／吃飯／回飯店）。
  - **[src/components/ResultsSidebar.jsx](file:///workspaces/japan-travel-map-guide/src/components/ResultsSidebar.jsx)**：清除情境／營業中晶片時若區域已有門市不再踢回探索首頁。
  - **[src/components/WelcomeExplorer.jsx](file:///workspaces/japan-travel-map-guide/src/components/WelcomeExplorer.jsx)**：更新預設統計回退數值為 `31,615` / `995`。
  - **[e2e/mobile.spec.js](file:///workspaces/japan-travel-map-guide/e2e/mobile.spec.js)**：新增 `M3` 手機真機回歸測試（冷啟動 `探索分類` → 馬喰町 GPS 載入 → 退出 `我附近` → 驗證生活圈快捷列與 `查看列表 (N)` 必顯示真實卡片）。

## [v0.5.0] - 2026-12-29（全國便利商店補齊收官！175/176 網格・5,087 筆・500m 覆蓋率 86.3%・31,615 地標）

### Completed Data Expansion
- **OSM Overpass 最終批（第七批，`22/23` 成功）**：`cvs_osm_cache.json` 推進至 **`175 / 176` 網格（99.4%）**，全日本本島／北海道／沖繩鐵路與機場網格 **100% 掃描完畢**（僅餘離島 `對馬嚴原站` 飯店回退點 `97:369` 逾時）；**新增 `+4` 筆**（`FamilyMart 1,501 → 1,503`、`Lawson 1,136 → 1,138`、`convenience_seed.json 2,645 → 2,649`）。
- **全程補齊總結（初始 `3,517` → 收官 `5,087`，淨增 `+1,570` 間）**：
  - `7-Eleven`：`1,582 →` **`2,446`**（`+864`）｜`FamilyMart`：`1,130 →` **`1,503`**（`+373`）｜`Lawson`：`805 →` **`1,138`**（`+333`），涵蓋 **47/47 都道府縣**。
  - **500m 車站超商覆蓋率**：`43.3% (428/988) →` **`86.3% (859/995)`**（`800m: 87.2%`、`1km: 87.7%`）；飯店 `500m`: `72.3% →` **`79.2% (729/921)`**（`800m: 84.6%`）。
  - **49 座台灣直飛樞紐**：`0 超商` `5 →` **`0`（100% 覆蓋）**；缺 FM/LW 由 `34 →` **`8`**（雙缺 `32 →` **`2`**：`小松`、`高松`，OSM 節點皆已掃畢無標註）。
  - 產出：`0` schema 警告、`oxlint 0/0`（216 檔）、`meta_index.json` **`175.5 KB`**、`search_lite.json` **`3791.5 KB`**（`122.8 B/spot < 130 B/spot`）、`api_grid` **`789` 格（最大 `379.7 KB`）**。

## [v0.5.0] - 2026-12-29（便利商店 OSM 續補第六批 +13 間・5,083 筆・153/176 網格・995 車站・31,611 地標）

### Added & Data Expansion
- **OSM Overpass 第六批（`--limit-cells=23`，`22/23` 成功、`1` 逾時略過）**：`cvs_osm_cache.json` 推進至 **`153 / 176` 網格（86.9%）**，僅剩 **`23`** 個單站網格（最後一批即可達 100%）；**新增 `+13` 筆**（`FamilyMart 1,496 → 1,501`、`Lawson 1,128 → 1,136`、`convenience_seed.json 2,632 → 2,645`）。
- **覆蓋率與體積驗證**：
  - 全站 **`便利商店` `5,070 → 5,083`**（`7-Eleven: 2,446` / `FamilyMart: 1,501` / `Lawson: 1,136`）、**全站總計 `31,598 → 31,611` 筆**、**活躍權威車站 `993 → 995` 座**（`station_master.json` `998` 座）。
  - **500m 車站超商覆蓋率**：`86.2% →` **`86.3% (859/995)`**（`800m: 87.2%`、`1km: 87.7%`；單品牌 500m：`7-11 79.1%` / `FM 47.5%` / `LW 45.4%`）；飯店 `500m`: **`79.2% (729/921)`**（`800m: 84.6%`）；49/49 直飛樞紐 100% 有超商（`小松` 網格已查完，雙缺 FM+LW 為 OSM `node` 無標註）。
  - 產出：`0` schema 警告、`oxlint 0/0`（216 檔）、`meta_index.json` **`175.5 KB`**、`search_lite.json` **`3791.0 KB`**（`122.8 B/spot < 130 B/spot`）、`api_grid` **`789` 格（最大 `379.7 KB`）**。

## [v0.5.0] - 2026-12-28（便利商店 OSM 續補第五批 +19 間・5,070 筆・131/176 網格・31,598 地標）

### Added & Data Expansion
- **OSM Overpass 第五批（`--limit-cells=22`，`22/22` 成功、`0` 失敗）**：`cvs_osm_cache.json` 推進至 **`131 / 176` 網格（74.4%）**，僅剩 `45` 個低密度單站網格；**新增 `+19` 筆**（`FamilyMart 1,487 → 1,496`、`Lawson 1,118 → 1,128`、`convenience_seed.json 2,613 → 2,632`）。
- **覆蓋率與體積驗證**：
  - 全站 **`便利商店` `5,051 → 5,070`**（`7-Eleven: 2,446` / `FamilyMart: 1,496` / `Lawson: 1,128`）、**全站總計 `31,579 → 31,598` 筆**、`993` 座活躍車站。
  - **500m 車站超商覆蓋率**：`86.1% →` **`86.2% (856/993)`**（`800m: 87.1%`、`1km: 87.6%`；單品牌 500m：`7-11 79.3%` / `FM 47.2%` / `LW 45.0%`）；飯店 `500m`: **`79.2% (729/921)`**（`800m: 84.6%`）；49/49 直飛樞紐 100% 有超商（雙缺 FM+LW 維持 `小松`、`高松` 2 站）。
  - 產出：`0` schema 警告、`oxlint 0/0`（216 檔）、`meta_index.json` **`175.2 KB`**、`search_lite.json` **`3789.4 KB`**（`122.8 B/spot < 130 B/spot`）、`api_grid` **`788` 格（最大 `379.7 KB`）**。

## [v0.5.0] - 2026-12-27（便利商店 OSM 續補第四批 +44 間・5,051 筆・500m 覆蓋率 86.1%・31,579 地標）

### Added & Data Expansion
- **OSM Overpass 第四批（`--limit-cells=22`，`21/22` 成功、`1` 逾時略過）**：`cvs_osm_cache.json` 推進至 **`109 / 176` 網格（61.9%）**，剩餘 `67` 格待續傳；**新增 `+44` 筆**（`FamilyMart 1,464 → 1,487`、`Lawson 1,097 → 1,118`、`convenience_seed.json 2,569 → 2,613`）。
- **覆蓋率與體積驗證**：
  - 全站 **`便利商店` `5,007 → 5,051`**（`7-Eleven: 2,446` / `FamilyMart: 1,487` / `Lawson: 1,118`）、**全站總計 `31,535 → 31,579` 筆**、`993` 座活躍車站。
  - **台灣直飛樞紐站（`cityHubStations` `49` 站）**：`0 超商` 維持 `0`（`49/49 = 100%`）；**`青森`、`別府` 升級三品牌齊全**，缺 FM 或 Lawson 降至 **`8`** 站，雙缺僅餘 `小松`、`高松` 2 站。
  - **500m 車站超商覆蓋率**：`85.6% →` **`86.1% (855/993)`**（`800m: 87.1%`、`1km: 87.6%`；單品牌 500m：`7-11 79.3%` / `FM 46.7%` / `LW 44.4%`）；飯店 `500m`: **`79.0% (728/921)`**（`800m: 84.6%`）。
  - 產出：`0` schema 警告、`oxlint 0/0`（216 檔）、`meta_index.json` **`175.2 KB`**、`search_lite.json` **`3787.0 KB`**（`122.8 B/spot < 130 B/spot`）、`api_grid` **`788` 格（最大 `379.7 KB`）**。

## [v0.5.0] - 2026-12-27（修復 `crawl_toyoko.js` 英文地址覆寫並還原 Google Sheet 347 筆日文地址）

### Fixed
- **修復週日排程 `crawl_toyoko.yml`（Run `#52079262621`）失敗根因**：`toyoko-inn.com` `/china/hotel_list/` 與 `public.hotels.byId` 皆回傳英文／羅馬拼音地址與店名，導致 `crawl_toyoko.js` 覆寫既有 `347/347` 筆日文地址並在 `npm test` 前就推送英文資料至 Google Sheet「飯店」分頁。
- **`scripts/crawl_toyoko.js`**：新增並匯出 `mergeToyokoExistingFields()`，優先保留既有 `toyoko_seed.json` 的日文 `address`、`nameJa`、`nearestStation` 以及 `openingHours`／`googlePlaceId`；內建推送改為明確 `--sync` 旗標才執行，並以 `pathToFileURL` 保護 CLI 進入點。
- **`.github/workflows/crawl_toyoko.yml`**：順序改為 `crawl` → `generate` → `npm test`（通過才執行）→ `node scripts/sync_to_sheet.js --target=toyoko` → `commit & push`，杜絕未通過回歸測試即寫入雲端試算表；並新增單元測試覆蓋 `tests/unit/audit_v3_regressions.test.js`。

## [v0.5.0] - 2026-12-27（便利商店突破 5,007 筆・49/49 直飛樞紐 100% 有超商・500m 覆蓋率 85.6%・31,535 地標）

### Added & Data Milestone
- **OSM Overpass 第三批（`--limit-cells=20`，`20/20` 成功、`0` 失敗）**：`cvs_osm_cache.json` 推進至 **`88 / 176` 網格（50.0%）**，剩餘 `88` 格待續傳；**新增 `+58` 筆**（`FamilyMart 1,428 → 1,464`、`Lawson 1,075 → 1,097`、`convenience_seed.json 2,511 → 2,569`）。
- **里程碑**：
  - 全站 **`便利商店` `4,949 → 5,007`**（`7-Eleven: 2,446` / `FamilyMart: 1,464` / `Lawson: 1,097`）、**全站總計 `31,477 → 31,535` 筆**、`993` 座活躍車站。
  - **台灣直飛樞紐站（`cityHubStations` `49` 站）**：**`0 超商` 歸零（`49/49 = 100%` 皆有 500m 內超商）**！`新青森`、`盛岡`、`德島`、`大分` 全數補成三品牌齊全，`旭川` 補齊 Lawson 3 間；缺 FM 或 Lawson 降至 **`10`** 站（雙缺僅餘 `青森`、`小松`、`高松`、`別府` 4 站）。
  - **500m 車站超商覆蓋率**：`85.2% →` **`85.6% (850/993)`**（`800m: 86.8%`、`1km: 87.3%`；單品牌 500m：`7-11 79.3%` / `FM 45.2%` / `LW 43.2%`）；飯店 `500m`: **`78.8% (726/921)`**（`800m: 84.4%`）。
  - 產出：`0` schema 警告、`oxlint 0/0`（216 檔）、`meta_index.json` **`175.2 KB`**、`search_lite.json` **`3781.3 KB`**（`122.8 B/spot < 130 B/spot`）、`api_grid` **`788` 格（最大 `379.7 KB`）**。

## [v0.5.0] - 2026-12-27（便利商店 OSM 續補第二批 +98 間・4,949 筆・500m 覆蓋率達 85.2%・31,477 地標）

### Added & Hardened
- **`crawl_cvs_osm.js` 熔斷續傳**：新增連續失敗 4 格自動停機保護並調整間隔至 `3,000ms`；本批成功推進 **`44 → 68 / 176` 網格**（`+24` 格，剩餘 `108` 格待續傳），**新增 `+98` 筆**（`FamilyMart 1,368 → 1,428`、`Lawson 1,037 → 1,075`、`convenience_seed.json 2,413 → 2,511`）。
- **覆蓋率與體積驗證**：
  - 全站 **`便利商店` `4,851 → 4,949`**（`7-Eleven: 2,446`、`FamilyMart: 1,428`、`Lawson: 1,075`）、**全站總計 `31,379 → 31,477` 筆**、`993` 座活躍車站。
  - **500m 車站超商覆蓋率**：`84.1% →` **`85.2% (846/993)`**（`800m: 86.4%`、`1km: 86.9%`；單品牌 500m：`7-11 79.3%` / `FM 42.8%` / `LW 41.2%`）；飯店 `500m`: **`78.7% (725/921)`**（`800m: 84.3%`）。
  - **台灣直飛樞紐站（`cityHubStations` `49` 站）**：缺 FM 或 Lawson 由 `20 →` **`14`** 站（雙缺由 `15 →` **`9`** 站；**秋田、郡山、水戶、靜岡、金澤、宮崎**全數升級三品牌齊全，0 超商僅餘 `新青森站`）。
  - 產出：`0` schema 警告、`oxlint 0/0`（216 檔）、`meta_index.json` **`175.2 KB`**、`search_lite.json` **`3773.9 KB`**（`122.8 B/spot < 130 B/spot`）、`api_grid` **`788` 格（最大 `379.7 KB`）**；同步更新 `sync_to_sheet.js` 內 `7eleven_seed.json` 標籤（`2,438門市`）並將以 `sync_to_sheet.yml` 同步「便利商店」分頁。

## [v0.5.0] - 2026-12-26（便利商店車站生活圈補齊 +1,334 間・500m 覆蓋率 43.3% → 84.1%・31,379 地標）

### Added & Data Expansion
- **7-Eleven 官方門市 API（`scripts/scrapers/crawl_7eleven.js`）**：新增 `--missing-only`、`--radius=`、`--max-per-station=`、`formatStationsList` 與獨立 `airportRadiusMeters` 參數並修正 CLI entry check；保留既有 `1,574` 筆後增量掃描缺漏 `696/998` 座車站（500m 取最近 3 間）與 `28/33` 座直飛機場（1.5km），**新增 `+864` 筆**（總數 `1,574 → 2,438`，覆蓋全日本 47 都道府縣，`岐阜` `0 → 9`、`和歌山` `0 → 6`、`沖繩` `0 → 23`；單品牌 500m 車站覆蓋率 `30.6% → 79.3%`）。
- **FamilyMart & Lawson OSM Overpass（`scripts/scrapers/crawl_cvs_osm.js`）**：接續快取推進至 **`44 / 176` 網格**（`+15` 網格落盤，剩餘 `132` 格因 Overpass 限流留待續傳），並回放既有快取與修正 `bookingUrl` 非 `http(s)` 格式（2 筆）及 `北海道北海道` 重複字首（1 筆），將請求間隔由 `900ms` 調升至 `2,500ms`、每 `2` 格自動存檔；`convenience_seed.json` **`1,943 → 2,413`（`+470`：FamilyMart `1,130 → 1,368`、Lawson `805 → 1,037`）**。
- **覆蓋率與分片驗證**：
  - 全站 **`便利商店` `3,517 → 4,851`（`+1,334`）**、**全站總計 `30,045 → 31,379` 筆驗證地標**、**權威活躍車站 `988 → 993` 座**（`station_master.json` `998` 座）、`岐阜縣` **`1 → 17`** 間。
  - **500m 車站超商覆蓋率**：`43.3% (428/988)` → **`84.1% (835/993)`**（`800m: 85.4%`、`1km: 86.0%`）；飯店 `500m`: `72.3%` → **`78.4%`（`800m: 83.9%`）**。
  - **台灣直飛樞紐站（`cityHubStations` `49` 站）**：0 超商站點 **`5 → 1`**（`別府`、`小松`、`道後温泉`、`高岡` 已補齊，僅餘 `新青森站`）；缺 FamilyMart 或 Lawson 由 `34 → 20` 站（雙缺 `32 → 15` 站）。
  - 產出驗證：`0` schema 警告、`oxlint 0/0`（216 檔）、`meta_index.json` **`175.2 KB`**、`search_lite.json` **`3761.0 KB`**（`122.7 B/spot < 130 B/spot`）、`api_grid` **`787` 格（最大 `379.7 KB`）**。

## [v0.5.0] - 2026-12-26（Cloud Crawl `crawl_tabelog.yml` +7 筆・全數同步 Google Sheet 4,482/4,482・30,045 地標）

### ☁️ 安全雲端補抓工作流與 Google Sheet 全量對齊（Run `#51960407417`，`e700044`）
- 新增 `.github/workflows/crawl_tabelog.yml`，直接透過 GitHub Secrets（`GAS_WEBHOOK_URL` + `WEBHOOK_SECRET`）零密鑰外洩執行 `crawl_tabelog.js`、重產分片、`oxlint` + 核心測試驗證並回寫 Google Sheet。
- 本批呼叫 10 次即觸及該 Google 帳號單日配額上限（安全停機，不寫入失敗快取）：**新增 `+7` 筆精準 Tabelog 名店**、攔截 `1` 筆行政區不符；`Tabelog名店` `4,475` → **`4,482`**（百名店 **`3,904`**）、`tabelog_pending.json` `2,783` → **`2,776`**（未查 `2,571` 筆）、全站 **`30,045`** 筆地標。
- Google Sheet「Tabelog名店」全量同步：**`4,482 / 4,482` 筆成功寫入**（涵蓋先前 `+31` OSM+GSI 命中與本批 `+7`）。

## [v0.5.0] - 2026-12-26（OSM+GSI 免配額補齊 Tabelog +31 筆・修正模糊比對 Bug・30,038 地標）

### 🏆 Tabelog 免配額補抓與 `matchRecordInOsmIndex` 嚴格化
- **根治模糊比對誤配 Bug (`scripts/scrapers/crawl_tabelog.js`)**：發現原先複用 `isStoreNameCompatible` 進行全縣市 OSM Overpass 比對會產生大量 substring / bigram 誤配（如 `NK => anko`、`リストランテ ペガソ => リストランテ`、`カレー屋バンバン => カレー屋 Ghar`），已改寫為 `normalizeStrictOsmName` **完全相等且長度 ≥ 3**，並補上 `tests/unit/audit_v4_regressions.test.js` 回歸守門。
- **逐筆人工複核後淨增 `+31` 筆零成本精準名店**（另剔除 `1` 筆同都不同區同名撞店 `tabelog-13016811` 紀文寿司 淺草 vs 青梅市）：
  - `Tabelog名店`：`4,444` → **`4,475`**（Award 金 `38` / 銀 `116` / 銅 `424` / 百名店 **`3,897`**），`tabelog_pending.json` `2,814` → **`2,783`**（尚餘 `2,575` 筆未查待 `GAS_WEBHOOK_URL` + `WEBHOOK_SECRET` 接續）。
  - 全站達 **`30,038`** 筆地標、`api_grid` 自動四分熱區為 **`785` 格（最大 `376.6 KB`）**、`search_lite.json` `3560.8 KB`；`src/data/tabelog_osm_index.json` 已納入 `.gitignore`。

### 🎨 退稅試算器排版急修 (`TaxRefundCalcTab.jsx`、`modals_tools.css`、`commercial_polish.css`)
- **根治按鈕垂直拉成 200px 長條 Bug**：原先 `.currency-pill-group` 在直向 `flex-direction: column` 容器（`.taxfree-tab-panel`／`.currency-field`）內套用 `flex: 1 1 200px`，導致「快速金額預設鍵」與「離境領款方式」按鈕高度被撐至 `200px`；已將 `flex: 1 1 200px` 限縮至橫向 `.currency-toggles-row > .currency-pill-group`，並將「快速金額」與「TWD → JPY 反向換算」整合為緊湊單列 `.fx-quick-tools-bar`。
- 於 [e2e/app.spec.js](file:///workspaces/japan-travel-map-guide/e2e/app.spec.js) 加入按鈕高度 `< 56px` 幾何斷言防回歸。

## [v0.5.0] - 2026-12-26（商業級三角度審查 Plan v4 落地・30,007 地標・988 車站・33 直飛機場・API/MCP 10 工具）

### 🏆 商業級全面審查與升級（Plan v4，`fce3871`＋`30647d7`）
- **Phase 0（P0 止血與資安）**：
  - 統一 `tokens.css` `--z-*` 單一階梯（`tabbar 1040` / `tray 1050` / `modal 2500` / `toast 2600`），根治手機 Modal z-index 倒置並加上 iOS 表單 `font-size: 16px` 防自動縮放；`.map-toast` 透過 `createPortal` 移至 `document.body`。
  - `workers/travel-api/src/index.js` 補齊長度常數時間 Bearer Token 比對、串流 UTF-8 `32KB` Body 上限、安全與快取標頭（`nosniff`、`Referrer-Policy: no-referrer`、`Cache-Control`）、修正 `ensureFreshCache` 失敗風暴與 500 洩漏上游網址；`gas/Code.gs` 強化 SSRF denylist（含 `::ffff:`／ULA／十進位 IP）與批次 `markQueueDone`。
  - `crawler_utils.js` 修復 `null <= 3` 郊區誤標；`crawl_tabelog.js` 修復 `東京都` 誤配 `京都府`、覆寫門檻改 `85%`、原子寫檔；`datagenerate.js` 補齊 `api_grid` 缺漏之 `status`／`statusNote`／`features`／`region`／`googlePlaceId` 並清空舊 `shards/`。
- **Phase 1（邏輯 Bug 修復與 QA / CI 閘門）**：
  - 修復 `features.js` 週五→週六跨夜營業與前導括號解析、`itineraryHealth.js` `dateInfo` 與 `'night'` 深夜時段衝突、`useUrlShareSync.js` 非車站不阻塞與 `isMountedRef` `?spot=` deep-link 競態、`useMapFilters.js` 60s JST 時鐘更新、`achievementCard.js` `metaIndex.categoryCounts` 全國分母、`collectionsExport.js` `neutralizeCsvCell` 與 `Number.isFinite`、`useNearbyGps.js`、`useCollectionsState.js`、`PhrasebookModal.jsx`、`MapSearchBar.jsx`、`CurrencyTaxModal.jsx`、`useShardData.js`、`useTaxReceipts.js`、`TaxReceiptModal.jsx`（含清空確認）、`externalSearch.js`、`DetourSupplyCard.jsx`、`focusTrap.js`、`InteractiveMap.jsx` 離線復原。
  - `workers/apa-crawler/src/index.js` 新增 `offset` 分頁與 `truncated`／`remainingCount`；4 條爬蟲/同步工作流補 `concurrency`＋`timeout-minutes`；`deploy_travel_api.yml` 補 CI 測試閘門與部署後 `/api/v1/health` 冒煙檢查。
  - 新增 `tests/unit/data_parity.test.js`、`tests/unit/mcp_server_stdio.test.js`、`tests/unit/audit_v4_regressions.test.js`、`e2e/fixtures.js`（`console.error` / `pageerror` 斷言）與 `320px / 375px / 768px` 無溢位 E2E。
- **Phase 2（商業級 UI/UX、WCAG AA、安心層與繁中 OG 卡）**：
  - 以 Google Fonts `Noto Sans TC`＋向量 SVG 圖示重繪繁體中文 `public/og-cover.png`（`1200×630`），零缺字與 tofu 方塊；`index.html`、`manifest.webmanifest`、`robots.txt`、`sitemap.xml` 對齊 Cloudflare Pages Canonical。
  - `LivingHelperSheet.jsx` 新增離線緊急直撥（`110`／`119`／JNTO `050-3816-2787`／駐日代表處 `080-1009-7180`）與「一鍵回飯店計程車卡」；`SpotInspector.jsx` 新增預填 GitHub Issue「回報錯誤」按鈕、單行徽章截斷與優惠券直達連結。
  - 補齊 Skip Link、`combobox`/`listbox` ARIA、7 顆篩選移除鈕 `aria-label`、移除巢狀 `role="button"`、修正 14 處 WCAG AA 對比與 `≥44px` 觸控高度；`TaxRefundCalcTab.jsx` 新增 `¥1k–¥30k` 快速預設鍵與反向 `TWD → JPY` 換算。
- **Phase 3（差異化功能與技術債）**：
  - 新增 [itineraryShareCard.js](file:///workspaces/japan-travel-map-guide/src/utils/itineraryShareCard.js)（`900×1200` 每日行程視覺分享 PNG 卡含 `#share=` QR）；`CollectionsModal.jsx` 內建「出發前機場／退稅 Checklist」。
  - 清除 `scripts/` 既有全部 `oxlint` warnings、歸檔 7 支舊腳本至 `scripts/_archive/` 並更新 `.oxlintrc.json`；全倉 `oxlint` **`0 errors / 0 warnings`**（`216` 檔）、Vitest **`53/53`（`329 passed | 9 skipped`）**、Playwright E2E **`11/11 passed`**。

## [v0.5.0] - 2026-12-23 ~ 2026-12-25（API/MCP 平台・手機改版 v2・33 直飛機場・7 維生活圈雷達・Tabelog 4,444 筆）
- **開放 REST API 與 MCP Server（`958a45a`、`68780f5`、`fce3871`）**：建立共用純核心 `src/utils/core/travelApiCore.js`、`mcpSchema.js` 與 `sceneMatchers.js`，部署 Cloudflare Worker（`https://japan-travel-map-api.imhahac.workers.dev`）與本機 `scripts/mcp_server.js`，支援 **10 個 MCP Tools＋3 個 Resources**；新增 `782` 格 `api_grid` 迷你分片（清除 `750+498+504` 個雲端衝突檔並更新 `.gitignore`）。
- **手機單手體驗大改版 v2（`958a45a`、`2ba6e5a`、`8ab24ad`）**：新增 5 格底部 Tab Bar、`MobileFilterSheet` Portal 抽屜、MapLibre 緊湊 `ⓘ` 收合保護、`MapSearchBar` 彈性右側按鈕排版與 `.mobile-inline-fav-btn::after` 誤觸修復；新增 `commercial_polish.css` 與 `WelcomeExplorer` Hero 統計列。
- **在地生活圈工具升級（`fe6eba3`）**：新增 7 維生活圈便利度雷達 (`LivingCircleRadar`)、回飯店順路補給 (`DetourSupplyCard`)、智慧行程健檢 (`ItineraryHealthBar`)、語音搜尋 (`VoiceSearchButton`)、JST 智慧顧問列 (`JstAdvisorBar`) 與 `LivingHelperSheet`。
- **資料擴編與即時匯率（`f49e220`、`68780f5`）**：
  - 台灣直飛日本機場擴增至 **`33` 座**、HeartRails 補齊權威車站至 **`988` 座**。
  - 三大超商（7-Eleven `1,582`、FamilyMart `1,130`、Lawson `805`）合計 **`3,517` 間**；Tabelog 名店累積至 **`4,444` 筆**（`tabelog_pending.json` 尚餘 `2,814` 筆）；全站總計 **`30,007` 處驗證地標**。
  - `TaxRefundCalcTab` 串接免費即時匯率 API（`exchangeRateApi.js`）並顯示匯率來源與基準時間；`public/_headers` 調整 `microphone=(self)` 支援語音搜尋。

---

## [v0.5.0] - 2026-12-22 ~ 2026-12-23（歷史里程碑：26,173 筆地標・Tabelog 2,530 筆・富士急行線 3 站・深度 Code Review）

### 🚉 富士山・河口湖樞紐車站補齊 (`scripts/core/station_anchors.js`)
- 新增經 HeartRails Express API 驗證之 **`下吉田站`、`富士山站`、`河口湖站`**（富士急行線）與 **`富士宮站`**（JR身延線），全站權威物理車站為 **`341` 座**（`seed_hotel fallback: 5`）。
- 富士河口湖・富士吉田 **`24` 處**地標中 `20` 處即時綁定真實步行時間（例：`DAISO 富士山駅ビル店` / `無印良品 キュースタ富士吉田` 1 分、`Super Hotel 富士河口湖天然溫泉` 15 分、`東橫INN 富士河口湖大橋` 18 分、`はま寿司 富士吉田店` 下吉田站 23 分）。

### 🏆 Tabelog 百名店擴編至 2,530 筆（**`0` 筆 `駅` 結尾地址**）
- 剔除舊有 `149` 筆 `駅` 結尾車站中心點資料並強化 `isPreciseJapaneseAddress()` 防回歸，再以新版 GAS 代理完成兩批精準定位（單日消耗 `500 + 382 = 882` 次）：
  - **第一批（拉麵 6 區）**：`1,720` → `2,204`（淨增 `+484`，`百名店・拉麵` 達 **`756` 筆**）
  - **第二批（鰻魚・壽喜燒/涮涮鍋・冰淇淋・喫茶店）**：`2,204` → **`2,530`**（淨增 `+326`，攔截 `42` 筆跨縣誤配；鰻魚 `83`、壽喜燒・涮涮鍋 `79`、冰淇淋 `85`、咖啡・喫茶 `94`）
- 全數 **`2,530 / 2,530` 筆**成功同步至 Google Sheet `Tabelog名店` 分頁（含修復大阪 `都島南通` / 埼玉 `川越市南通町` 誤殺規則）。
- `tabelog_pending.json` 尚餘 **`4,728` 筆**待配額補齊。

### 🛡️ 深度 Code Review、資料清洗與技術債清償
- **資料清洗**：清除 `19` 間中國薩莉亞誤植門市、清理 `52` 筆 `ねぎし` 廣告與電話異常、修復 `45` 筆 `Super Hotel` 簡體／機翻錯字、清除 `32` 個截斷／重複假站名、清除 `333` 筆 `taxfree_shopping_seed.json` 假 `walkMinutes: 15`、救回東京 `tabelog-13218085`（錦福 香港美食）與修正 `tabelog-7000924`（鮨 いとう → 大阪府）。
- **前端／CSS P0 & P1 修復**：修復退稅收據 CSV 匯出欄位錯誤、打通 JSON 備份匯出／匯入保留 `taxReceipts`、修復 `spotMatchesContextScene` 字串 `tags` 崩潰、修復地圖 Popup `walkMinutes: null` 顯示 `步行 0 分`、`.map-stage` 隔離 stacking context、`/` 快捷鍵避開退稅/日語卡彈窗、`hotelCompare.js` 不再給無車站飯店白送 6 分。
- **爬蟲與管線重構**：`crawl_sukiya.js` / `crawl_hama.js` 改為 Cheerio 逐 `<li>` 解析；`crawl_tabelog.js` 嚴格要求 `ZERO_RESULTS` 才標 `not_found`；`crawl_daiso.js`、`crawl_taxfree_chains.js`、`crawl_ichiran.js`、`crawl_ippudo.js`、`crawl_toyoko.js`、`crawl_url.js`、`useShardData.js` 全面補齊逾時／錯誤處理；新增 `tests/unit/deep_audit_regressions.test.js`（全站 Vitest **`43 / 43` 全過 / `273 passed | 9 skipped`**、`oxlint` **`0 warnings / 0 errors`**）。

---

## [v0.5.0] - 2026-12-21（Tabelog 百名店大擴編・車站塌縮修復・v3 全面體檢）

### 🏆 Tabelog 百名店擴編與座標精準守門（`919` → `1,808` → 清理後 `1,797` 種子 / `1,796` 上架）
- **補抓烘焙麵包與東京熱門百名店**：
  - 透過新版 GAS Geocoding 代理完成 `bread_tokyo`/`bread_east`/`bread_west`（`百名店・烘焙麵包` 上架 **275 筆**，含 **東京都 95 筆**）與 `sweets_tokyo`、`wagashi_tokyo`、`curry_tokyo`、`yakiniku_tokyo`、`chinese_tokyo`、`tonkatsu`、`hamburger` 等批次定位（消耗單日配額約 `968 / ~1,000` 次）。
  - 全站達 **25,442 筆**、`354` 座權威物理車站（全數含官方日文 `nameJa`）、`meta_index.json` `80.4 KB`、`search_lite.json` `3026.4 KB`。
  - `tabelog_pending.json` 尚餘 **5,461 筆**（`5,378` 筆尚未查詢、`83` 筆已失敗快取；其中 `ramen_tokyo` 尚缺 74 筆未查，待 PST 午夜 / 台灣時間 16:00 配額重置後分批補齊）。
- **根治 Geocoder 車站中心點塌縮 Bug (`scripts/scrapers/crawl_tabelog.js`)**：
  - 由 `coordinate_integrity.test.js` 攔截兩組車站中心點疊加異常（`二重橋前駅` 6 間、`乃木坂駅` 5 間，共 11 筆）。
  - 查詢前移除 `areaText` 內的 `\S+駅`，並新增規則拒絕回傳地址以 `駅` 結尾之結果（歸為 `imprecise_address`）；將 11 筆異常移回 `tabelog_pending.json` 並清除對應快取。
- **品質與測試現況**：
  - `npm run build` 通過、`oxlint`（74 檔）**0 警告 0 錯誤**、Vitest 達 **42 份測試檔 / 266 項通過**（9 項 live-scraper 預設略過）。
  - Playwright E2E **10/10** 於本輪 Tabelog 資料擴編前之 `24,565` 筆版本驗證通過（本次僅變更爬蟲與種子資料，未異動前端 UI）。

### 🛡️ v3 多視角全面體檢與資料根治（Phase 0 ～ Phase 3）
- **飯店地址與座標精準校正**：東橫 INN **347 / 347** 館補齊官方日文 `nameJa` 與 `〒` 地址；APA 飯店修正 **10 館**錯縣／偏移座標；`taxfree_chains` 修正函館 3 間大國藥妝（`青森縣` → `北海道`）。
- **新版 GAS Webhook 安全加固實測 7/7 通過**：驗證未授權 `doGet` 不外洩 `sheetSummary`、禁用 GET `getQueue`、錯誤密鑰攔截、禁用白名單外分類、SSRF 本機網址阻擋、單批超過 500 列拒絕。

---

## [v0.5.0] - 2026-12-21（日本 5 大連鎖飯店版圖完成・Super Hotel / Dormy Inn / 御宿野乃）

### 🏨 全國連鎖商務與溫泉飯店擴編（+287 間真實驗證館別，飯店總數達 921 間）
- **新增 Super Hotel（超級酒店 / スーパーホテル）官方爬蟲 (`scripts/scrapers/crawl_superhotel.js` → `superhotel_seed.json`, 182 間)**：
  - 解析官方資料庫 `hotel_js.php` 與單館 JSON-LD `@type: "Hotel"`，自動過濾越南／緬甸海外館與已標記閉館門市（如 `omiya` 大宮西口閉館）。
  - 根治官網 JSON-LD 經緯度寫反（`lat > 100 && lng <= 50`）問題，並以國土地理院 GSI API 交叉驗證校正 10 館座標、補齊無連字號電話與 Check-in/out 時段；全館主動帶入 `免費早餐` 與 `大浴場／天然溫泉／Welcome Bar` 特徵標籤 (`TRAVEL_FEATURES.free_breakfast`)。
- **新增 Dormy Inn（多米飯店）& 御宿 野乃（Onyado Nono）官方爬蟲 (`scripts/scrapers/crawl_dormyinn.js` → `dormyinn_seed.json`, 105 間)**：
  - 依用戶規劃將共立飯店集團拆分為 **`Dormy Inn`（90 間）** 與獨立第 5 品牌 **`御宿野乃`（`御宿 野乃`, 15 間）**；排除首爾海外分館（`gangnam`、`insadong`）與閉館館別，設定 `proximityThresholdMeters: 0` 保留札幌本館／ANNEX 等雙棟鄰近門市，並針對超過 500m 之預設 Embed 座標以 GSI 校正 5 館（含長崎新地／PREMIUM 長崎駅前）。
  - 統一清洗 `〒` 後方都道府縣空白與御殿場 `TEL/FAX` 行內雜訊，補齊天然溫泉／大浴場／三溫暖／夜鳴きそば免費拉麵標籤 (`TRAVEL_FEATURES.public_bath`)。
- **Code Review 深度加固與 Bug 根治**：
  - 移除 `crawl_superhotel.js` 之 `vm.runInNewContext`，改採純靜態平衡大括號 JSON 解析避免遠端腳本執行風險；清除 24 間 Super Hotel 簡體中文／重複品牌名並格式化長濱館電話 (`0749-62-9000`)。
  - 修復 `evaluateJapanOpenStatus` (`src/utils/features.js`) 將飯店 `Check-in 15:00 / Check-out 11:00` 誤判為非營業時段 (JST) 並被「現在營業中」篩選誤殺之 Bug。
  - 升級 `crawl_dormyinn.js` 解析官方高畫質 CDN 實拍圖（排除 YouTube／募集橫幅／`580_330` 宣傳圖），實拍覆蓋率由 12 間提升至 **87 / 105**；以 GSI 拆開博多雙館重複中點座標、移除標題 `- 最低価格保証` 並保留預約中心電話備註。
  - `Super Hotel` 品牌圖釘色由 `#ca8a04`（與唐吉訶德撞色）改為 `#65a30d`，卡片顯示 `御宿 野乃` 友善標籤，並清除 `crawl_taxfree_chains.js` 未使用的 `BROWSER_UA` 變數。
- **管線、篩選與共用爬蟲模組重構**：
  - 於 `crawler_utils.js` 抽取並共用 `isValidJpCoord`、`geocodeAddressViaGsi`、`runPool`（與 `crawl_taxfree_chains.js` 共用零重複）；於 `taxonomy.js`、`search.js`（新增 `superhotel`/`dormy`/`dormyinn`/`nono`/`onyado`/`lavista` 別名）、`mapGeoJson.js`、`mapMarkers.js` 與 `SpotCard.jsx` 註冊 3 個獨立品牌色與卡片漸層；`datagenerate.js` 整合後全站達 **24,567 筆**（`search_lite.json` `2938.1 KB`）。
  - 新增 `tests/unit/hotel_chains_v070.test.js`（6 項），全站 Vitest 達 **41 份測試檔 / 258 項通過**（9 項需 `RUN_LIVE_SCRAPERS=1` 預設略過），Playwright 桌面＋手機 E2E **9/9 全過**，`oxlint` **0 警告 0 錯誤**，並已完成 Google Sheet「飯店」分頁 182＋105 筆批次寫入。

---

## [v0.5.0] - 2026-12-18（2026/11 退稅攻略升級・安全加固・全量資料核驗）

### 🧾 2026/11 日本新制退稅系統升級與購物通路擴編
- **獨立「退稅收據紀錄本」工具視窗 (`TaxReceiptModal.jsx`、`taxReceiptsStorage.js`、`useTaxReceipts.js`)**：
  - 於導覽列配置獨立按鈕（與「退稅／試算」並列且 390px 手機無水平溢位），離線保存每筆掃碼退稅單據、預估實拿日圓與雙狀態核對（「待過海關核驗 / 退稅已入帳」），並依未結案系統商自動跳出 **JPrefund 強制預先註冊綁卡** 與 **PIE VAT 無機場現金領取**提醒。
- **結帳櫃檯優先試算介面與同店當日籃隔離 (`TaxRefundCalcTab.jsx`、`CurrencyTaxModal.jsx`)**：
  - 調整行動裝置首屏排序（金額輸入、匯率、10%/8% 稅率與預估淨退稅置頂）並新增「+ 存入退稅收據本」鈕；湊單籃升級為 `${selectedRuleId}::${todayJst}` 跨店跨日嚴格隔離（含舊版 `v1` 購物籃平滑遷移）；新增 **Premium Outlets（御殿場・臨空・佐野）** 費率與官方折扣券規則 (`taxFreeGuide.js`)。
- **新增 1,139 筆免稅友善通路、大型商場 Outlet 與運動用品門市 (`taxfree_shopping_seed.json` 708 ＋ `alpen_seed.json` 431)**：
  - 新增 `crawl_taxfree_chains.js` 涵蓋 **札幌藥妝 (194)、大國藥妝 (130)、三井 Outlet Park (14)、LaLaport (20)、ABC-MART GRAND STAGE (116)、Super Sports Xebio (175)、鬼塚虎 (44)、AEON 永旺夢樂城觀光館 (12)、多慶屋 (1)、沖繩 ASHIBINAA (1)、沖繩 PARCO CITY (1)**，以及 **Alpen 運動用品集團 (431)**，購物藥妝升級至 7 大子分類並將全站擴增至 **24,280 筆**、**349 座權威車站**。

### 📍 爬蟲精準定位根因修復與 100% GSI 交叉驗證
- **三井 Outlet / LaLaport 特約停車場偏移根治 (`crawl_taxfree_chains.js`)**：
  - 修正原先先解析 `/access/` 導致「三井アウトレットパーク 幕張」誤抓對街特約停車場 P2 ホテルスプリングス幕張（`ひび野1-9`）而飄移 200+ 公尺的 Bug；改為優先解析官網首頁 `/` 本體館址並濾除 `提携P`/`最大料金`/`高速道路でお越し` 噪音，修正為正確館址 **`〒261-0021 千葉県千葉市美浜区ひび野2-6-1` (`35.647713, 140.041901`)**，並清除門真館交通文字雜訊。
- **Super Sports Xebio 全量洗淨與補齊**：
  - 排除官網 4 間已標記 `[閉店]`/`【閉店】` 歇業門市，改解析 DOM 完整 `住所` 區塊補齊 JSON-LD 遺漏之政令市「区／町」（如長崎市`川口町`、大阪市`北区`），並補抓 175 筆電話與 174 筆營業時間；全數 1,139 筆新抓取門市經國土地理院 GSI API 100% 反查通過零偏移錯誤，鬼塚虎 44 店全面替換為穩定 Unsplash 圖源。
- **車站錨點、分片邊界與搜尋對齊**：
  - 新增臨空城、中部國際機場、日暮里、御殿場、輕井澤等 19 座車站至 `station_anchors.js`，修正 `shards.js` 中部分片邊界避免誤包入東京市區，`search.js` 優先採用真實都道府縣與座標推論（修復東京誤判京都等問題），`search_lite.json` v2 擴充至 15 欄並以短行政區字典 `cw` 控制體積於 `2898.4 KB`。

### 🧭 旅途情境、PWA 離線與安全防護強化
- **旅途現場體驗 (`SidebarBanners.jsx`、`SpotInspector.jsx`、`EmptyStateRescue.jsx`、`mapGeoJson.js`)**：
  - 機場生活圈新增「直達市區車站」一鍵跳轉鈕與「找附近寄物櫃 (Coin Locker)」捷徑；`Outlet・大型商場` 空結果支援一鍵放寬步行／視野限制。
  - `SpotInspector` 可直接指派 `Day 1～10` 與時段（含營業時間衝突檢驗），24H 藥妝／唐吉訶德加註藥師與人工退稅櫃檯夜間提前結束提醒；收藏路線排序預設以分組內已收藏「飯店」為起點；`buildOfflineFallbackStyle` 新增主要車站／機場圓點向量圖層。
- **CSP、GAS Webhook 與 Worker 加固**：
  - `vite.config.js` `closeBundle()` 自動將編譯後 `assets/*.{js,mjs,css}` 寫入 `dist/sw.js` `PRECACHE_ASSET_URLS` 實現實測離線重載存活；`public/_headers` 新增嚴格 `Content-Security-Policy`（`script-src 'self'`）並消除 `mapMarkers.js` 行內 `onerror`。
  - `gas/Code.gs` 停用 GET `getQueue` 與未驗證 `sheetSummary` 暴露、升級為常數時間 `constantTimeEqual` 比對並消毒 `http(s)://` URL 欄位；`workers/apa-crawler/src/index.js` 加入 `maxGeocodeRequests` 子請求配額保護與繁中縣市正規化。
- **模組拆分與雙端測試升級**：
  - 拆分 `modals_tools.css` → `taxfree_center.css`＋`tax_receipt_modal.css`、`MapSearchBar.jsx` → `MapSearchResultsSection.jsx`、統一 `MOBILE_BREAKPOINT_PX = 860` (`nearby.js`)；Vitest 達 **40 份測試檔 / 251 項通過**，`Oxlint` **0 警告 0 錯誤**，Playwright 升級為 **`desktop-chromium` (8) + `mobile-chromium` (`hasTouch: true`, 1) 共 9 項 E2E 全過**。

---

## [v0.5.0] - 2026-12-15（初代架構升級里程碑）

### 🛡️ 系統穩定性與手機端關鍵修復
- **MapLibre GL 3D 向量地圖防崩潰強化 (`src/components/InteractiveMap.jsx`)**：
  - 新增 `webglcontextlost` / `webglcontextrestored` 事件監聽與一鍵「重新恢復地圖」覆蓋層；遠端底圖樣式請求失敗時單次容錯切換日本國土地理院 `gsi_pale` 與向量輪廓備援；加入 90ms `ResizeObserver`。
- **手機端三段式抽屜與觸控版面修正**：
  - 改為捲動 `cardListRef.current` 並於外層容器套用 `overflow: clip` 消除點卡拉動整頁錯位；手機抽屜採 `86dvh`、窄螢幕進階篩選預設收合。

### ✨ 核心功能升級
- **三態保守型日本時間 (JST) 即時營業狀態與過濾 (`src/utils/features.js`)**：支援 24H、平日／週末／祝日、午休 `L.O.` 與 `🟢 現在營業中 (JST)` 一鍵篩選。
- **旅途情境一鍵快篩 (`src/utils/contextModes.js`)**：`🌙 深夜急救`、`☔ 雨天地下直結`、`✈️ 機場快線樞紐`。
- **英文／羅馬拼音跨實體模糊搜尋 (`src/utils/search.js`)**、**飯店「黃金三角 4 維度」PK 比較**、**100% 離線日語指差溝通大字卡** 與 **純向量 900×520 PNG 成就圖卡匯出**。

---

## [v0.4.2] - 2026-12-12 ~ 2026-12-14
- **Tabelog 名店整合與百名店定向爬蟲**：抓取 Award 2026 與百名店 72 分類並以雙重門牌守門精準上架 919 間；升級「`Tabelog名店`」與「`米其林餐廳`」第 3 層為 **27 類統一繁中料理類型 (`CUISINE_TYPES`)**。
- **米其林指南日本餐廳整合 (1,068 間)**、單店 `?spot=` 深層分享、GPS 附近半徑、「✓ 已去過」打卡標記、順路最佳化與 KML/CSV 匯出。

## [v0.4.1] - 2026-12-10 ~ 2026-12-11
- 擴充丸亀製麺、はなまるうどん、なか卯、天丼てんや、藍瓶咖啡與 DAISO 3,661 店；全面汰換 Leaflet 升級 MapLibre GL + OpenFreeMap 60fps 3D 地圖；建立 GitHub Pages ＋ Cloudflare Pages 雙軌部署。

## [v0.4.0] - 2026-12-10
- 新增飯店 500m 生活圈 PK 比較、地圖三棲手動插針與口袋名單路線模式。

## [v0.3.2] - 2026-12-07
- 導入 `search_lite.json` v2 字典壓縮、Vite 8 Rolldown 分包、全螢幕計程車卡與 URL 篩選同步。
