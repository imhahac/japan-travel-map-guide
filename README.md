# 🗾 日本在地生活圈與全國門市導覽地圖 (Japan Travel Map Guide)

> **版本：`v0.4.1+`**（持續功能迭代中，目前處於 0.x 開發階段）
>
> **專為赴日自由行旅人打造的高精度「車站生活圈 + 美食評選 + 旅途實戰 PWA 導覽地圖」**。搭載 **MapLibre GL + OpenFreeMap 60fps 3D 向量地圖引擎**、8 大區按需分片＋`search_lite.json` v2 字典壓縮極速載入、全站統一搜尋、未收錄日本地點即時線上查詢（OSM Photon / GSI）與自訂私房點、**飯店 500m 生活圈 PK 比較**、**口袋名單「🧭 路線模式 + 🪄 順路最佳化」**、**「✅ 已去過」打卡標記**、**KML（Google My Maps）／CSV（Excel / Notion）安全匯出**、**`?spot=` 單店／`?cuisine=` 料理類型深度分享連結**、全螢幕計程車日文地址卡與雙軌靜態部署（GitHub Pages + Cloudflare Pages）。
>
> **完整收錄全日本 20,297 處通過日本國土範圍與門牌驗證的真實地標、332 座權威物理車站與 7 大國際機場**（其中 7,610 筆已含結構化營業時間、11,180 筆已含電話）。

![Version](https://img.shields.io/badge/Version-v0.4.1%2B-00489d?style=flat-square)
![Frontend](https://img.shields.io/badge/Frontend-Vite%208%20%2B%20React%2019%20%2B%20PWA-blue?style=flat-square)
![Map Engine](https://img.shields.io/badge/Map-MapLibre%20GL%20%2B%20OpenFreeMap%203D-green?style=flat-square)
![Database](https://img.shields.io/badge/Database-8%20Shards%20JSON%20%2B%20Google%20Sheets-amber?style=flat-square)
![Data Volume](https://img.shields.io/badge/Verified%20Spots-20%2C297-orange?style=flat-square)
![Hubs](https://img.shields.io/badge/Hubs-332%20Stations%20%2B%207%20Airports-red?style=flat-square)
![Tests](https://img.shields.io/badge/Tests-34%20Files%20%2F%20220%20Passed-brightgreen?style=flat-square)

---

## 📚 專案技術與維運文檔

- 📝 **[版本升級紀錄 (docs/changelog.md)](docs/changelog.md)**：完整版本演進（v0.1.0 → 最新 UX/UI、米其林餐廳、Tabelog 名店、料理類型與實景體驗升級）。
- 🏛️ **[系統架構與演算法規格手冊 (docs/architecture.md)](docs/architecture.md)**：8 分片按需載入與 `search_lite.json` v2、27 類統一料理類型正規化、1.25x 街廓步行模型、WebGL Supercluster 與資安防護規格。
- 📖 **[部署與維運手冊 (docs/deployment.md)](docs/deployment.md)**：GitHub Pages ＋ Cloudflare Pages 雙軌部署、Node 24 GitHub Actions、Secrets 設定與爬蟲執行維運。
- 📊 **[Google 試算表對齊與 GAS Webhook 手冊 (docs/google_sheets_guide.md)](docs/google_sheets_guide.md)**：`gas/Code.gs` 20 欄批次原子寫入、`action: 'geocode'` 地理編碼代理、`WEBHOOK_SECRET` Fail-Closed 驗證與 7 大分頁實測驗證統計。
- 📍 **[Google Maps 雙無上限免費整合指南 (docs/google_maps_embed_guide.md)](docs/google_maps_embed_guide.md)**：雙金鑰安全隔離設定、`Places API (New) IDs Only` 永久綁定 `googlePlaceId` 與 `Maps Embed API` 360° 街景預覽。

---

## 📊 全國已收錄地標與分類統計（最新實測數據）

全站總計 **20,297 筆** 通過 Schema、日本國土邊界盒（`24°~46°N, 122°~154°E`）與 47 都道府縣標準化驗證的實體門市與餐廳（**0 筆海外誤植、0 筆未分類地區**）：

| Tier 1 大類 | 收錄筆數 | 主要內容與來源 |
| :--- | :---: | :--- |
| **飯店旅館 (`飯店`)** | **634 間** | 東橫 INN (347 間)、APA 飯店 (287 間) |
| **在地美食 (`美食餐廳`)** | **10,849 間** | すき家、松屋、薩莉亞、客美多咖啡、丸亀製麺 (912)、なか卯 (445)、はなまるうどん (427)、しゃぶ葉 (342)、壽司郎、藏壽司、はま寿司、大戶屋、やよい軒、天丼てんや (147)、神座拉麵 (128)、六厘舎/舎鈴 (84)、Wendy's (77)、敘敘苑 (69)、ねぎし (52)、藍瓶咖啡 (26)、Shake Shack (19)、AFURI (16) 等 *(13 份種子合併去重)* |
| **米其林餐廳 (`米其林餐廳`)** | **1,068 間** | 日本米其林指南官方三星 / 二星 / 一星 / 必比登推介 / 米其林入選（含 Tier 3 料理類型與 `¥` 價位） |
| **Tabelog 名店 (`Tabelog名店`)** | **919 間** | The Tabelog Award 2026（金/銀/銅賞）與 食べログ百名店 72 分類精準地址門市（支援分批定位擴充中） |
| **購物藥妝 (`購物藥妝`)** | **6,804 間** | 大創百貨 DAISO (3,661)、購物基礎（唐吉訶德/松本清/Bic Camera/友都八喜 1,001）、UNIQLO (788)、無印良品 MUJI (767)、3COINS (394)、LOFT (193) |
| **便利商店 (`便利商店`)** | **23 間** | 7-Eleven、FamilyMart 全家、Lawson 羅森（500m 車站生活圈站前精選） |
| **全站總計** | **20,297 筆** | **6 大領域、332 座權威物理車站、7 大國際機場、8 區按需分片** |

---

## 🌟 核心功能與 UI/UX 亮點

1. **🗂️ 智慧三層分類篩選（品牌 ＋ 料理類型雙模式）**
   - **飯店 / 購物藥妝 / 在地美食 / 便利商店**：Tier 1 大類 → Tier 2 業態子類 → Tier 3 連鎖品牌晶片。
   - **米其林餐廳 / Tabelog 名店**：Tier 1 大類 → Tier 2 榮譽等級（三星／金賞／百名店等）→ Tier 3 **動態「🍽️ 料理類型」**（對齊百名店官方大類細分 27 類，動態計算當前等級下有店家的類型，0 筆自動隱藏；手機版支援單行橫向滑動與點選自動收合抽屜）。
   - 卡片與詳情看板保留榮譽等級主徽章，並同步呈現 **`🍽️ 料理類型`** 與 **`¥`～`¥¥¥¥` 價位標籤**。
2. **🗺️ MapLibre GL 60fps 3D 向量地圖**
   - 預設 OpenFreeMap Liberty（支援 `3D / 2D` 傾角切換與指北針歸零），並可切換 Bright、日本國土地理院詳細圖、國土地理院衛星航拍、Carto Dark Matter 暗夜模式（含完整暗黑 Popup 樣式）。
   - GPU Supercluster 高效聚合兩萬筆以上地標，支援清單排序切換（`⌖ 畫面中心近` / `🚉 車站近`）、`🎯 全覽` 縮放涵蓋全部篩選結果、側欄 `↑ 頂部` 與 `Esc` 快捷關閉。
3. **🧭 旅途實戰口袋名單與多種匯出／分享**
   - 支援多分組收藏、個人短備註、`✓ 已去過` 打卡標記（輕量角標不隱藏清單）、`#share=` 壓縮網址／QR Code 旅伴分享，以及 **`?spot=<id>` 單店與 `?cuisine=` 篩選深層連結**。
   - 路線模式支援手動調序、`🪄 順路最佳化`（最近鄰步行最佳化）、Google Maps 多站點導航，並提供 **KML（匯入 Google My Maps）** 與 **CSV（UTF-8 BOM ＋公式注入中和保護）** 下載。
4. **📍 車站／GPS 附近生活圈與線上查點**
   - 搜尋 **332 座樞紐車站** 或 **7 大國際機場** 自動繪製 `300m / 500m / 1000m` 多環光圈；**「我附近」GPS 模式**自動同步載入半徑（`500m / 1km / 2.5km`）對應分片。
   - 搜尋收錄外地點支援 OSM Photon / GSI 即時線上查詢、右鍵／長按手動插針建立自訂私房點與全螢幕大字體 **🚕 計程車地址卡**。

---

## 🚀 快速開始（本地開發與驗證）

```bash
# 1. 安裝相依套件（需 Node.js >= 20）
npm install

# 2. 啟動本地開發伺服器 (http://localhost:5173/)
npm run dev

# 3. 靜態檢查、全站測試與生產建置
npm run lint    # Oxlint 靜態分析 (0 errors)
npm test        # Vitest 33 份測試檔 / 211 項測試全數通過
npm run build   # 執行 datagenerate.js 重產分片並打包 dist/
```

---

## 🤖 全國爬蟲與 Google Sheet 同步管線

```bash
# 一鍵執行全國連鎖品牌爬蟲與重新產生全站資料
npm run crawl:nationwide
npm run crawl:michelin
npm run generate

# 執行 Tabelog Award 2026 + 百名店 72 分類定向爬蟲
# --preset=selected 涵蓋 17 大類 33 個熱門百名店分頁；--groups= 可指定大類前綴
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." \
  node scripts/scrapers/crawl_tabelog.js --preset=selected --geocode-limit=300

# 僅抓取解析百名店名單與更新待定位佇列（不呼叫外部定位 API）
node scripts/scrapers/crawl_tabelog.js --preset=selected --no-geocode

# 全量同步至 Google Sheets 對應分頁（支援 afuri / jojoen / kamukura / tabelog / michelin / shopping / dining / hotel）
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." \
  node scripts/sync_to_sheet.js --target=all --batch-size=150
```

> 詳細的自動化工作流、Cloudflare Pages / Workers 部署與 Google Apps Script 設定請參閱 `docs/` 目錄內各份中文手冊。
