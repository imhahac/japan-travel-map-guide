# 升級紀錄（Changelog）

本文件記錄「日本在地導覽地圖」之版本演進。目前仍處於 **0.x 持續開發迭代階段**（尚未釋出正式 1.0）。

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
