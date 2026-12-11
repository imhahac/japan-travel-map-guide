# 🗾 日本在地生活圈與全國門市導覽地圖 (Japan Travel Map Guide)

> **版本：`v0.4.1`**（尚未釋出正式 1.0，持續迭代升級中）
>
> **專為赴日旅人量身打造的「車站生活圈 + 旅途實戰 PWA 導覽地圖」**。搭載 **MapLibre GL + OpenFreeMap 60fps 3D 向量地圖引擎**、8 大區按需分片＋字典壓縮極速載入、地圖懸浮全站搜尋、**飯店 500m 生活圈 PK 比較**、**口袋名單當日行程動線與多站點步行路線**、**地圖右鍵／長按手動插針**、未收錄地點即時線上查點與自訂私房點、Tabelog 繁中版合規深連結、全螢幕計程車大字體地址卡、URL 篩選狀態同步與靜態版本即時檢測。
>
> **完整收錄全日本 18,321 處真實門市與地標**、**364 座樞紐車站**與 **7 大國際機場**，全數通過日本國土邊界盒、地區/都道府縣標準化與 Schema 驗證，拒絕虛構資料！

![Version](https://img.shields.io/badge/Version-v0.4.1-00489d?style=flat-square)
![Frontend](https://img.shields.io/badge/Frontend-Vite%208%20%2B%20React%2019%20%2B%20PWA-blue?style=flat-square)
![Map Engine](https://img.shields.io/badge/Map-MapLibre%20GL%20%2B%20OpenFreeMap%203D-green?style=flat-square)
![Database](https://img.shields.io/badge/Database-8%20Shards%20JSON%20%2B%20Google%20Sheets-amber?style=flat-square)
![Data Volume](https://img.shields.io/badge/Verified%20Spots-18%2C321-orange?style=flat-square)
![Hubs](https://img.shields.io/badge/Hubs-364%20Stations%20%2B%207%20Airports-red?style=flat-square)
![CI/CD](https://img.shields.io/badge/CI%2FCD-GitHub%20Actions-purple?style=flat-square)

---

## 📚 專案技術與維運文檔

- 📝 **[版本升級紀錄 (docs/changelog.md)](docs/changelog.md)**：v0.1.0 → v0.4.1 完整功能演進、MapLibre GL 3D 向量地圖升級、飯店 PK 比較、當日行程動線與手動插針紀錄。
- 🏛️ **[系統架構與演算法規格手冊 (docs/architecture.md)](docs/architecture.md)**：8 分片按需載入與 `search_lite.json`、PWA 快取策略、三層分類、1.25x 街廓係數與安全防護規格。
- 📖 **[部署與維運手冊 (docs/deployment.md)](docs/deployment.md)**：GitHub Pages 免費部署、首頁版本號驗證、Cloudflare Worker Secrets 與 GitHub Actions 工作流。
- 📊 **[Google 試算表對齊與 GAS Webhook 手冊 (docs/google_sheets_guide.md)](docs/google_sheets_guide.md)**：Google Apps Script 部署、`WEBHOOK_SECRET` 驗證、公式注入防禦、批次寫入與筆記保護。

---

## 📊 全國已收錄門市與品牌分佈統計（v0.4.1 最新真實數據）

全站總計收錄 **18,321 筆** 通過 Schema、日本國土範圍與 47 都道府縣標準化驗證之實體門市（**0 筆海外誤植、0 筆未分類地區**）：

| 分類維度 | 主要品牌 / 門市類別 | 收錄筆數 | 官方資料來源 / 抓取方式 |
| :--- | :--- | :---: | :--- |
| **住宿飯店** | **東橫 INN** (347 間)<br>**APA 飯店** (287 間) | **634 間** | 官方預訂系統 REST API、國土地理院 GSI 座標校準 |
| **購物藥妝** | **大創百貨 DAISO** (1,823 間)<br>**UNIQLO** (788 間)<br>**無印良品 MUJI** (767 間)<br>**3COINS** (390 間)<br>**LOFT** (193 間)<br>**松本清** (116 間)<br>**Bic Camera** (45 間)<br>**唐吉訶德 / 友都八喜** 等 | **6,804 間** | 各品牌官方 Store Locator / JSON-LD / Mapion LBS API |
| **美食餐廳** | **すき家**、**松屋** (1,176 間)、**薩莉亞**、**客美多咖啡**、**丸亀製麺** (909 間)、**壽司郎**、**はま寿司**、**藏壽司**、**なか卯** (445 間)、**はなまるうどん** (427 間)、**やよい軒**、**大戶屋**、**しゃぶ葉**、**天丼てんや** (163 間)、**一蘭 / 一風堂**、**どうとんぼり神座** (128 間)、**舎鈴 / 六厘舎** (83 間)、**Wendy's** (75 間)、**敘敘苑** (68 間)、**ねぎし** (52 間)、**藍瓶咖啡** (26 間)、**Shake Shack** (19 間)、**AFURI** (16 間) | **10,860 間** | 官方門市清單 / REST API + 國土地理院 GSI 高精度地理編碼 |
| **便利商店** | **7-Eleven、FamilyMart 全家、Lawson 羅森** | **23 間** | 500m 車站生活圈站前精選種子店 |
| **全站總計** | **4 大領域、33+ 指標連鎖品牌、364 車站、7 國際機場** | **18,321 筆** | **8 區域按需分片 + 100% 通過自動化驗證** |

---

## 🌟 核心特色與體驗設計亮點

### 1. 🗂️ 嚴謹三層分類與品牌晶片系統 (Three-Tier Hierarchy)
- **第一層（核心大類）**：`全部`、`住宿飯店`、`購物藥妝`、`美食餐廳`、`便利商店`。
- **第二層（次分類與品牌晶片）**：
  - 🏨 **住宿飯店**：`商務飯店`（東橫INN、APA飯店）
  - 🛍️ **購物藥妝**：`生活雜貨`（無印良品 MUJI、LOFT、3COINS）、`流行服飾`（UNIQLO）、`平價百貨`（大創百貨 DAISO）、`藥妝量販`（唐吉訶德、松本清）、`3C家電`（Bic Camera、友都八喜）
  - 🍜 **美食餐廳**：`日式拉麵`（六厘舎、舎鈴、一蘭、一風堂、どうとんぼり神座、AFURI）、`烏龍麵`（丸亀製麺、はなまるうどん）、`天丼・炸物`（天丼てんや）、`鍋物料理`（しゃぶ葉 / 涮乃葉）、`家庭餐廳`（薩莉亞）、`漢堡輕食`（Shake Shack、Wendy's First Kitchen）、`平價牛丼`（すき家、松屋、吉野家、なか卯）、`迴轉壽司`（壽司郎、藏壽司、はま寿司）、`和風定食`（大戶屋、やよい軒、ねぎし）、`喫茶咖啡`（客美多咖啡、藍瓶咖啡 Blue Bottle）
  - 🏪 **便利商店**：`連鎖超商`（7-Eleven、全家 FamilyMart、羅森 Lawson）
- **第三層（空間生活圈）**：日本 8 大地區（關東、近畿、中部、九州等） $\rightarrow$ 47 都道府縣 $\rightarrow$ 364 座主要車站。

### 2. ⚡ 零預設渲染與左側單頁 100 筆極速效能 (Zero-Default Render)
- **拒絕無效浪費與卡頓**：進入網頁時預設不強制渲染 10,000+ 筆 DOM 節點，維持首屏極速加載與流暢體驗。
- **單頁 100 筆上限防護**：左側商家清單在使用者點選分類、搜尋車站或套用篩選後動態顯示，單次最多加載 100 筆精華卡片，兼顧瀏覽效能與記憶體負載。
- **雙向地圖連動與「選取商家資訊」看板**：
  - 點擊地圖圖釘時，左側欄頂部會立即展開高對比度**「地圖選取商家資訊」**獨立面板，呈現完整地址、電話、即時步行距離與導航按鈕，避免圖釘被彈窗遮擋或產生誤會。
  - 點擊左側卡片，地圖平滑滾動聚焦（PanTo）並展開專屬色彩標記。

### 3. 🎯 零偏移實體定位與六厘舎/舎鈴幾何校準
- **六厘舎與舎鈴坐標偏移徹底修復**：深入排查發現 Google Maps iframe 嵌入參數（`!2d` 與 `!3d`）包含側邊欄視窗偏移量，導致全數門市原始坐標系統性西偏 220 公尺。專案導入**雙軌幾何校準演算法**：六厘舎 6 大旗艦店直接套用實體改札黃金坐標（出站 1~2 分鐘），舎鈴門市全面介接**日本國土地理院 (GSI)** AddressSearch API 實施地番街廓精準校準。
- **實地經緯度校準**：針對重點飯店進行精準街廓定位（例如：修正小傳馬町 APA 飯店至大傳馬町 14 番街區，而非偏移至對街地鐵出口）。
- **1.25x 日本都市街廓係數**：依據日本國土交通省市區道路迂迴標準與不動產公正競爭規約（80m/min 步行基準），真實推算離站步行時間，不再使用虛假直線距離。

### 4. 🚉 車站 300m / 500m / 1000m 生活圈多環聚焦
- **智慧自動完成**：即時支援全日本 364 座樞紐車站名稱搜尋（如：新宿、澀谷、東京、梅田、博多、京都、札幌、登戶、海濱幕張、武藏小杉、勝鬨等）。
- **半透明多環光圈**：選定車站後自動在地圖繪製 **300m（出站即達）**、**500m（核心生活圈）** 與 **1000m（周邊延伸商圈）** 光圈，卡片清單依離站公尺數由近至遠嚴格排序。
- **真生活圈優先綁定**：生活圈演算法優先尊重 600m 範圍內之實體出站生活圈，杜絕門市被拉扯錯配至數公里外的其他車站。

### 5. ☁️ Google 試算表雙向原子同步 (GAS Webhook Pipeline)
- 透過 Google Apps Script (GAS) 部署為無伺服器 Webhook 端點，支援二維矩陣原子操作（`setValues`）。
- 每次推送 100~200 筆，全量 7,000+ 筆資料可在 1 分鐘內寫入完畢，徹底解決 Google 試算表 6 分鐘逾時限制。
- 內建**使用者個人筆記（Notes）永久保護機制**，同步更新時絕不抹除個人旅遊心得。

### 6. 🚶 智慧步行導航與店名在地地址直連引擎 (Smart Walking Navigation)
- **告別純經緯度 Dropped Pin 盲區**：過去導航若單純使用經緯度坐標（`destination=lat,lng`），Google 地圖會將其視為隨機放置的無名圖釘（Dropped Pin），行人導航路網會強行將終點吸附至最近的車行幹道，常導致自由行旅客被導引至商場封閉的後方卸貨道、停車場出口或無法通行的死胡同。
- **四級降級導航演算法 (Four-Tier Fallback)**：
  - **Tier 1 (最優)**：`日文官方店名 + 日本在地詳細地址`（直擊 Google Place Entity 官方地標卡片，精準對齊行人出入口與商場大門）。
  - **Tier 2 (次級)**：`店名 + 都道府縣 + 最鄰近車站`（地址缺失時自動補齊空間特徵）。
  - **Tier 3 (一般)**：`單純店名`。
  - **Tier 4 (兜底)**：`物理坐標浮點數`（100% 確保連結可導航且不拋出空指標）。
- **起點智慧動態判斷 (Dynamic Origin)**：
  - **在路上漫步**：若未選定特定車站，導航連結主動省略 `origin` 參數，Google Maps App 自動讀取手機當前即時 GPS 發起實時步行指引。
  - **出站步行規劃**：若左側已選定特定車站（如「新宿」），自動注入日文標準化出發點（如 `origin=新宿駅`），精確規劃出站行走動線。
- **Universal URL 與手機 App 深度喚醒**：支援 `dir_action=navigate&travelmode=walking` 標準通用協定，手機瀏覽時可秒級無縫喚醒原生 Google Maps App 進入 AR 實景或行人羅盤導航模式。

---

## 🚀 快速開始 (本地開發與測試)

### 1. 複製專案與安裝相依模組
本專案建議使用 **Node.js 20 LTS** 或更高版本：
```bash
# 複製 GitHub 儲存庫
git clone https://github.com/imhahac/japan-travel-map-guide.git
cd japan-travel-map-guide

# 安裝相依套件
npm install
```

### 2. 啟動本地開發伺服器
```bash
npm run dev
```
啟動後終端機會顯示本地預覽網址，於瀏覽器開啟 `http://localhost:5173/` 即可進行即時除錯與熱模組替換 (HMR)。

### 3. 執行全套品質測試 (Vitest)
```bash
# 執行全部單元測試與端到端篩選整合測試 (28 個測試檔案、184 項測資全部通過)
npm test
```

### 4. 打包生產環境靜態產物
```bash
npm run build
```
產物將編譯至 `dist/` 目錄，支援直接發布至任何靜態託管平台。

---

## 🤖 全國門市爬蟲與資料管線 (Scrapers CLI)

專案提供完整的官方門市爬蟲工具鏈，位於 `scripts/scrapers/`：

```bash
# 1. 一鍵執行全國品牌爬蟲總管線
npm run crawl:nationwide

# 2. 單獨執行特定品牌官方爬蟲
npm run crawl:bluebottle   # 藍瓶咖啡 Blue Bottle (26 間)
npm run crawl:tenya        # 天丼てんや (166 間)
npm run crawl:nakau        # なか卯 (445 間)
npm run crawl:hanamaru     # はなまるうどん (427 間)
npm run crawl:marugame     # 丸亀製麺 (909 間)
npm run crawl:wendys       # Wendy's First Kitchen (75 間美式漢堡/義大利麵)
npm run crawl:negishi      # ねぎし (52 間牛舌/山藥麥飯定食)
npm run crawl:uniqlo       # UNIQLO (17 間全球旗艦店與生活圈分店)
npm run crawl:muji         # 無印良品 MUJI (104 間 47 都道府縣分店)
npm run crawl:3coins       # 3COINS (15 間旗艦與站內生活日雜)
npm run crawl:loft         # LOFT (193 間日本全國文具生活雜貨)
npm run crawl:daiso        # 大創百貨 DAISO (17 間千坪旗艦店與百円百貨)
npm run crawl:syabuyo      # しゃぶ葉 (涮乃葉，337 間火鍋/壽喜燒)
npm run crawl:matsufuji    # 六厘舎 (6 間) 與 舎鈴 (77 間) 松富士拉麵沾麵
npm run crawl:saizeriya    # 薩莉亞 (1,085 間)
npm run crawl:shakeshack   # Shake Shack (19 間)
npm run crawl:sukiya      # すき家 (約 1,962 間)
npm run crawl:matsuya     # 松屋 (約 1,146 間)
npm run crawl:komeda      # 客美多咖啡 (約 1,029 間)
npm run crawl:sushiro     # 壽司郎 (約 685 間)
npm run crawl:hama        # はま寿司 (約 617 間)
npm run crawl:kura        # 藏壽司 (約 551 間)
npm run crawl:yayoiken    # やよい軒 (約 360 間)
npm run crawl:ootoya      # 大戶屋 (約 339 間)
npm run crawl:bic         # Bic Camera 大型旗艦店 (45 間)
npm run crawl:toyoko      # 東橫 INN (354 間)

# 3. 執行全域資料整合與車站索引建立
npm run generate
```

---

## 📊 Google 試算表同步管線 (Sync CLI)

專案內建強韌的 Google Sheet 同步工具 [scripts/sync_to_sheet.js](file:///workspaces/japan-travel-map-guide/scripts/sync_to_sheet.js)，需設定 `GAS_WEBHOOK_URL` 與 `WEBHOOK_SECRET` 環境變數，支援重試機制與逾時防護：

```bash
# 一鍵同步全部門市資料 (美食餐廳、購物藥妝、飯店、便利商店) 至對應分頁
npm run sync:sheet -- --target=all

# 單獨同步「美食餐廳」分頁 (8,549 筆)
npm run sync:sheet -- --target=dining --batch-size=200

# 單獨同步「購物藥妝」分頁 (970 筆)
npm run sync:sheet -- --target=shopping

# 單獨同步「飯店」分頁 (634 筆)
npm run sync:sheet -- --target=apa
npm run sync:sheet -- --target=toyoko
```

---

## 📁 專案檔案結構導覽

```text
japan-travel-map-guide/
├── .github/workflows/
│   ├── ci_test.yml                 # [CI] 每次 Push/PR 執行測試與建置檢查
│   ├── deploy.yml                  # [CD] 自動打包並部署至 GitHub Pages
│   └── crawl_queue.yml             # [Queue] 試算表待爬清單定時處理工作流
├── docs/                           # 完整繁體中文維運手冊
│   ├── architecture.md             # 系統架構與演算法規格手冊
│   ├── changelog.md                # 版本升級紀錄 (v0.1.0 ~ v0.2.0)
│   ├── deployment.md               # GitHub Pages 部署手冊
│   └── google_sheets_guide.md      # Google 試算表對齊與 GAS Webhook 手冊
├── gas/
│   └── Code.gs                     # Google Apps Script Webhook 批次寫入引擎
├── scripts/
│   ├── core/                       # 核心不可變邏輯模組
│   │   ├── geo.js                  # Haversine、1.25x 街廓係數與車站半徑計算
│   │   ├── validator.js            # 日本國土邊界盒與資料結構校驗
│   │   ├── dedupe.js               # 距離與名稱標準化去重
│   │   └── station_anchors.js      # 364 座權威實體車站坐標與生活圈錨點
│   ├── scrapers/                   # 全國 18 大指標品牌與生活通路官方爬蟲
│   │   ├── crawl_all_nationwide.js # 全國總體爬蟲管線
│   │   ├── crawl_syabuyo.js        # しゃぶ葉 (涮乃葉) 官方 GOGA API 爬蟲
│   │   ├── crawl_matsufuji.js      # 六厘舎與舎鈴 Nuxt3 Payload 爬蟲
│   │   ├── crawl_saizeriya.js      # 薩莉亞 Navitime Citrus API 爬蟲
│   │   ├── crawl_shakeshack.js     # Shake Shack 官方門市爬蟲
│   │   ├── crawl_sukiya.js         # すき家官方爬蟲 (Zensho API)
│   │   ├── crawl_matsuya.js        # 松屋官方爬蟲 (Navitime Citrus API)
│   │   ├── crawl_sushiro.js        # 壽司郎官方爬蟲 (Akindo Sushiro API)
│   │   ├── crawl_kura.js           # 藏壽司官方爬蟲 (Geo Data-store)
│   │   ├── crawl_hama.js           # はま寿司官方爬蟲 (Zensho API)
│   │   ├── crawl_yayoiken.js       # やよい軒官方爬蟲 (Mapion LBS API)
│   │   ├── crawl_ootoya.js         # 大戶屋官方爬蟲 (Canly API)
│   │   ├── crawl_komeda.js         # 客美多咖啡官方爬蟲 (REST API)
│   │   ├── crawl_bic_camera.js     # Bic Camera 旗艦店爬蟲
│   │   └── apa.js / donki.js ...   # 飯店與生活採買爬蟲
│   ├── datagenerate.js             # 靜態打包與車站 364 站生活圈索引生成器
│   └── sync_to_sheet.js            # Google 試算表批次同步 CLI
├── src/
│   ├── components/                 # React UI 元件
│   │   ├── CategoryFilter.jsx      # 三層分類標籤與品牌晶片選擇器
│   │   ├── CollectionsModal.jsx    # 口袋名單分組、路線模式與 #share 分享彈窗
│   │   ├── HotelCompareModal.jsx   # 飯店 500m 生活圈 PK 比較彈窗
│   │   ├── InteractiveMap.jsx      # MapLibre GL 3D 向量地圖、GeoJSON 聚合與多環半徑
│   │   ├── ManualPinModal.jsx      # 地圖右鍵／長按手動插針建立私房點彈窗
│   │   ├── MapSearchBar.jsx        # 地圖懸浮全站與線上即時搜尋列
│   │   ├── Navbar.jsx              # 頂部導覽列、版本檢測與外觀切換
│   │   ├── RegionHierarchyFilter.jsx # 8 大地區與 47 都道府縣切換選單
│   │   ├── SpotCard.jsx            # 商家卡片 (即時步行時間、導航、官網)
│   │   ├── SpotInspector.jsx       # 左側選取地標詳情看板
│   │   ├── StationSearchBar.jsx    # 車站智慧搜尋與生活圈聚焦自動完成
│   │   ├── TaxiAddressModal.jsx    # 全螢幕計程車／問路用大字體日文地址卡
│   │   └── WelcomeExplorer.jsx     # 探索首頁快速入口
│   ├── data/                       # 核心產物與離線種子庫
│   │   ├── spots.json              # 14,461 筆全域有效景點資料庫
│   │   ├── stations.json           # 364 座日本樞紐車站座標與生活圈索引
│   │   ├── station_master.json     # 車站權威物理母檔資料
│   │   ├── wendys_seed.json        # 75 間 Wendy's First Kitchen 官方直營門市庫
│   │   ├── negishi_seed.json       # 52 間ねぎし (Negishi 牛舌定食) 官方門市庫
│   │   ├── syabuyo_seed.json       # 337 間しゃぶ葉官方直營門市庫
│   │   ├── matsufuji_seed.json     # 83 間六厘舎與舎鈴官方門市庫
│   │   ├── saizeriya_seed.json     # 1,085 間薩莉亞日本本土官方門市庫
│   │   ├── shakeshack_seed.json    # 19 間 Shake Shack 日本官方門市庫
│   │   ├── dining_seed.json        # 8,129 筆全國美食餐廳離線種子庫
│   │   ├── shopping_seed.json      # 970 筆購物藥妝離線種子庫
│   │   ├── toyoko_seed.json        # 354 間東橫 INN 官方門市庫
│   │   ├── apa_seed.json           # 287 間 APA 飯店官方門市庫
│   │   └── convenience_seed.json   # 23 間出站 500m 站前超商精選庫
│   ├── constants/
│   │   └── taxonomy.js             # 核心三層分類與品牌辭典 (Single Source of Truth)
│   ├── utils/
│   │   └── navigation.js           # 智慧步行導航與店名在地地址四級降級引擎
│   ├── App.jsx                     # 應用程式主畫面與效能狀態管理
│   ├── index.css                   # 現代日式美學色彩系統與響應式排版
│   └── main.jsx                    # React 19 掛載入口
├── tests/                          # 測試套件 (27 個測試檔案、179 項測試全部通過)
│   ├── unit/                       # 爬蟲、導航、幾何運算、去重與資料驗證測試
│   └── integration/                # 多層篩選、定位精度與左側看板連動測試
├── index.html                      # SEO 優化入口 HTML
├── package.json
└── vite.config.js
```

---

## 👥 維護者與貢獻資訊 (Contributors)

- **專案作者 / 維護者**：`imhahac` ([GitHub Profile](https://github.com/imhahac))
- **開源授權條款**：[MIT License](LICENSE)

歡迎提交 Issue 或 Pull Request，共同完善全日本旅人生活地圖指南！
