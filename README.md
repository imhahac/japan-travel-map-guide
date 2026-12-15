# 🗾 日本在地生活圈與全國門市導覽地圖 (Japan Travel Map Guide)

> **版本：`v0.5.0`**（穩定迭代發布）
>
> **專為赴日自由行旅人打造的「車站生活圈 × 美食評選 × 旅途實戰 PWA 導覽地圖」**。搭載 **MapLibre GL 6 + OpenFreeMap 60fps 3D 向量地圖引擎**（含 WebGL context lost 恢復、國土地理院離線備援與手機抽屜自適應）、8 大區按需分片＋`search_lite.json` v2 字典壓縮極速載入、**英文／羅馬拼音模糊搜尋**、**三態日本時間 (JST) 即時營業狀態**、**「深夜／雨天／機場快線」一鍵情境快篩**、**100% 離線日語指差溝通卡**、**飯店黃金三角 4 維度 PK 比較**、**多日行程 Day 1～14 排程與時間衝突警示**，以及 **純向量 Canvas 旅途制霸成就圖卡匯出**。
>
> **完整收錄全日本 20,297 處通過日本國土範圍與門牌驗證的真實地標、332 座權威物理車站與 7 大國際機場**（其中 7,610 筆已含結構化營業時間、11,180 筆已含電話）。

![Version](https://img.shields.io/badge/Version-v0.5.0-00489d?style=flat-square)
![Frontend](https://img.shields.io/badge/Frontend-Vite%208%20%2B%20React%2019%20%2B%20PWA-blue?style=flat-square)
![Map Engine](https://img.shields.io/badge/Map-MapLibre%20GL%206%20%2B%20OpenFreeMap%203D-green?style=flat-square)
![Database](https://img.shields.io/badge/Database-8%20Shards%20JSON%20%2B%20Google%20Sheets-amber?style=flat-square)
![Data Volume](https://img.shields.io/badge/Verified%20Spots-20%2C297-orange?style=flat-square)
![Hubs](https://img.shields.io/badge/Hubs-332%20Stations%20%2B%207%20Airports-red?style=flat-square)
![Tests](https://img.shields.io/badge/Tests-35%20Files%20%2F%20228%20Passed-brightgreen?style=flat-square)
![Lint](https://img.shields.io/badge/Oxlint-0%20Errors%20%2F%200%20Warnings-brightgreen?style=flat-square)

---

## 📚 專案技術與維運文檔

- 📝 **[版本升級紀錄 (docs/changelog.md)](docs/changelog.md)**：完整版本演進（v0.1.0 → `v0.5.0` 全新旅途情境、指差日語卡、黃金三角比較、多日排程與全前端模組化重構）。
- 🏛️ **[系統架構與演算法規格手冊 (docs/architecture.md)](docs/architecture.md)**：模組化 React Hooks/元件/CSS 架構、8 分片與 `search_lite.json` v2、27 類料理類型、1.25x 街廓步行模型與 WebGL 容錯機制。
- 📖 **[部署與維運手冊 (docs/deployment.md)](docs/deployment.md)**：GitHub Pages ＋ Cloudflare Pages 雙軌部署、Node 24 CI/CD、本機 Chromium Remote Debugging 實測指南與爬蟲維運。
- 📊 **[Google 試算表對齊與 GAS Webhook 手冊 (docs/google_sheets_guide.md)](docs/google_sheets_guide.md)**：`gas/Code.gs` 20 欄批次原子寫入、`action: 'geocode'` 代理、`WEBHOOK_SECRET` Fail-Closed 驗證與 7 大分頁實測驗證統計。
- 📍 **[Google Maps 雙無上限免費整合指南 (docs/google_maps_embed_guide.md)](docs/google_maps_embed_guide.md)**：雙金鑰安全隔離設定、`Places API (New) IDs Only` 永久綁定 `googlePlaceId` 與 `Maps Embed API` 360° 街景預覽。

---

## 📊 全國已收錄地標與分類統計（實測數據）

全站總計 **20,297 筆** 通過 Schema、日本國土邊界盒（`24°~46°N, 122°~154°E`）與 47 都道府縣標準化驗證的實體門市與餐廳（**0 筆海外誤植、0 筆未分類地區**）：

| Tier 1 大類 | 收錄筆數 | 主要內容與來源 |
| :--- | :---: | :--- |
| **飯店旅館 (`飯店`)** | **634 間** | 東橫 INN (347 間)、APA 飯店 (287 間) |
| **在地美食 (`美食餐廳`)** | **10,849 間** | すき家、松屋、薩莉亞、客美多咖啡、丸亀製麺 (912)、なか卯 (445)、はなまるうどん (427)、しゃぶ葉 (342)、壽司郎、藏壽司、はま寿司、大戶屋、やよい軒、天丼てんや (147)、神座拉麵 (128)、六厘舎/舎鈴 (84)、Wendy's (77)、敘敘苑 (69)、ねぎし (52)、藍瓶咖啡 (26)、Shake Shack (19)、AFURI (16) 等 *(13 份種子合併去重)* |
| **米其林餐廳 (`米其林餐廳`)** | **1,068 間** | 日本米其林指南官方三星 / 二星 / 一星 / 必比登推介 / 米其林入選（含 Tier 3 料理類型與 `¥` 價位） |
| **Tabelog 名店 (`Tabelog名店`)** | **919 間** | The Tabelog Award 2026（金/銀/銅賞）與 食べログ百名店 72 分類精準門牌門市（支援分批定位擴充中） |
| **購物藥妝 (`購物藥妝`)** | **6,804 間** | 大創百貨 DAISO (3,661)、購物基礎（唐吉訶德/松本清/Bic Camera/友都八喜 1,001）、UNIQLO (788)、無印良品 MUJI (767)、3COINS (394)、LOFT (193) |
| **便利商店 (`便利商店`)** | **23 間** | 7-Eleven、FamilyMart 全家、Lawson 羅森（500m 車站生活圈站前精選） |
| **全站總計** | **20,297 筆** | **6 大領域、332 座權威物理車站、7 大國際機場、8 區按需分片** |

---

## 🌟 v0.5.0 核心功能與體驗亮點

1. **🕒 即時日本時間 (JST) 營業判讀 × 情境一鍵快篩**
   - 依 `Asia/Tokyo` 時區三態保守判讀已知門市是否營業中（支援 `24H` 與跨午夜時段，複雜例外文字標記為未知以避免誤導），可一鍵篩選 **`🟢 現在營業中 (JST)`**。
   - 內建三大實戰旅途情境（同步保留至 `?scene=` URL）：**`🌙 深夜急救`**、**`☔ 雨天地下直結`**（嚴格比對車站共構／地下街且步行 ≤ 3 分）、**`✈️ 機場快線樞紐`**。
2. **🏨 飯店「黃金三角 4 維度」評分 & PK 比較**
   - 除了原有 500m 車站／餐飲／超商數，v0.5.0 納入 **500m 深夜宵夜密度**、**1km 米其林與 Tabelog 名店數**、**800m 連鎖購物品牌覆蓋** 與 **機場快線直達評級**，即時計算 0～100 分綜合評分與最適合定位標籤。
3. **🗣️ 100% 離線日語指差溝通大字卡 & 全螢幕計程車卡**
   - 頂部導覽列「日語卡」與店家詳情卡片皆可一鍵開啟（依餐廳／購物／飯店自動對應分頁），點擊任一句即進入全螢幕高對比黑底大字卡（含日文原文與羅馬拼音），無網路地下室亦可直接出示給店員看。
4. **🗓️ 多日行程 Day 1～14 排程、衝突提醒與 🏆 成就圖卡匯出**
   - 收藏路線模式可設定每站 **`Day 1～14` × 時段（上午/午餐/下午/晚餐/宵夜）**，自動檢查已知營業時間衝突並即時顯示提醒；支援匯出帶天數／時段欄位之 CSV、KML（Google My Maps）與 **純向量 900×520 PNG 旅途制霸成就圖卡**。
5. **🗺️ MapLibre GL 60fps 3D 向量地圖 ＋ 羅馬拼音智慧搜尋**
   - 支援 `shinjuku`、`ichiran`、`donki`、`ramen` 等英文與羅馬拼音搜尋；圖釘搜尋列補齊 **Tabelog 名店** 快捷膠囊、詳情卡片提供 **上一間／下一間** 快速切換，並完成 WebGL context lost 保護、國土地理院自動降級與手機三段式抽屜 `overflow: clip` 防誤捲動修正。

---

## 🚀 快速開始（本地開發與驗證）

```bash
# 1. 安裝相依套件（需 Node.js >= 20）
npm install

# 2. 啟動本地開發伺服器 (http://localhost:5173/)
npm run dev

# 3. 靜態檢查、全站測試與生產建置
npm run lint    # Oxlint 靜態分析 (0 errors, 0 warnings)
npm test        # Vitest 35 份測試檔 / 228 項測試全數通過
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
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." \
  node scripts/scrapers/crawl_tabelog.js --preset=selected --geocode-limit=300

# 僅抓取解析百名店名單與更新待定位佇列（不呼叫外部定位 API）
node scripts/scrapers/crawl_tabelog.js --preset=selected --no-geocode

# 全量同步至 Google Sheets 對應分頁
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." \
  node scripts/sync_to_sheet.js --target=all --batch-size=150
```

> 詳細的架構設計、雙軌自動化部署、Google Apps Script Webhook 與 Google Maps 免費嵌入指南請參閱 `docs/` 目錄內各份中文手冊。
