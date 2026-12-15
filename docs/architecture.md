# 系統架構與演算法規格手冊 (Architecture & Algorithm Specification)

> **版本**：`v0.5.0`（20,297 筆驗證地標、332 座權威物理車站、6 大領域＋27 類料理類型、8 分片＋`search_lite.json` v2 壓縮、MapLibre GL 60fps 3D 向量地圖 + 離線日語指差卡 + 黃金三角 PK）  
> **更新日期**：2026-12-15  
> **維護人員**：`imhahac`

---

## 一、系統整體架構圖

本專案採分層解耦架構：`scripts/datagenerate.js` 彙整離線種子與 Google Sheets 雲端覆寫資料，產出供測試回歸驗證的 `src/data/spots.json` 與供前端極速按需載入的 `public/data/` 靜態資產；前端於 `v0.5.0` 完成徹底模組化拆分（Hooks / UI 元件 / 領域樣式表）。

```mermaid
graph TD
    subgraph DataSources["資料來源層 Data Sources"]
        A1["Google Sheets 試算表 (20 欄 ID Upsert 合併)"]
        A2["30+ 官方品牌爬蟲 + 米其林指南 + Tabelog Award/百名店"]
        A3["GAS Maps / Google Geocoding + GSI 日本國土地理院精準定位"]
    end

    subgraph CoreProcessing["核心標準化與品質檢驗 scripts/core & datagenerate.js"]
        B1["search.js: 47 都道府縣 / 7 大區標準化 + 羅馬拼音別名檢索"]
        B2["geo.js / station_anchors.js: 1.25x 街廓係數 & 332 物理車站配對"]
        B3["validator.js: 日本邊界盒 + 海外過濾 + 門牌郵遞區號精準度守門"]
        B4["taxonomy.js: 6 大類 + 品牌辭典 + 27 類統一料理類型正規化"]
    end

    subgraph ShardedStaticData["靜態分片輸出 public/data"]
        C1["meta_index.json (~66.5 KB): 分類 / 品牌 / 料理類型跨分片統計 + 332 車站"]
        C2["search_lite.json (~2.0 MB): v2 字典壓縮 12 欄跨分片極速搜尋索引"]
        C3["shards/*.json (8 分片): tokyo / kanto_other / hokkaido / tohoku / chubu / kinki / chugoku_shikoku / kyushu_okinawa"]
    end

    subgraph PresentationLayer["前端展現層 React 19 + MapLibre GL 6 + 模組化 Hooks/UI"]
        D0["Service Worker (public/sw.js): App Shell 快取與離線 JSON 503 降級"]
        D1["useShardData.js + useMapFilters.js + useUrlShareSync.js: 狀態與分片控制"]
        D2["ResultsSidebar.jsx + SidebarBanners.jsx + MobileOverlayControls.jsx: 響應式抽屜與情境快篩"]
        D3["InteractiveMap.jsx + useMapOverlays.js + MapFloatingControls.jsx: WebGL Supercluster + WebGL 回復"]
        D4["AppModals.jsx: Collections / HotelCompare (黃金三角) / Phrasebook (指差卡) / Embed / Taxi"]
    end

    A1 --> B1
    A2 --> B1
    A3 --> B1
    B1 --> B2 --> B3 --> B4
    B4 --> C1
    B4 --> C2
    B4 --> C3
    C1 --> D0 --> D1
    C2 --> D0
    C3 --> D0
    D1 --> D2
    D1 --> D3
    D1 --> D4
```

---

## 二、前端模組分層結構 (`v0.5.0`)

```text
src/
├── App.jsx                         # 頂層狀態組裝與雙欄舞台編排 (<1,000 行)
├── hooks/
│   ├── useMapFilters.js            # 全站篩選狀態、探索模式判斷、clearConditionFilters、useFilteredSpots
│   ├── useUrlShareSync.js          # #share= 解碼載入與 ?cat=&scene=&open=&spot= 網址參數雙向同步
│   ├── useShardData.js             # 8 區分片與 search_lite.json 按需載入
│   ├── useCollectionsState.js      # 多分組口袋名單、Day/時段排程、已去過打卡持久化
│   ├── useNearbyGps.js             # GPS 定位權限與 ref 化分片補載（無循環相依）
│   └── useMapOverlays.js           # MapLibre 資料源、圓圈半徑、路線與 DOM 圖釘副作用同步
├── components/
│   ├── ResultsSidebar.jsx          # 結果側欄（頂部情境條、分類/地區過濾、詳情看板、卡片捲動區）
│   ├── SidebarBanners.jsx          # 分享預覽、口袋分組、GPS 半徑、車站與外部搜尋多點提示橫幅
│   ├── MobileOverlayControls.jsx   # 手機 peek 預覽卡與三段式抽屜浮動切換控制
│   ├── AppModals.jsx               # 飯店 PK 比較托盤與 6 個 Modal 統一掛載
│   ├── InteractiveMap.jsx          # MapLibre 實例初始化、WebGL 回復、ResizeObserver 與備援切換
│   ├── MapFloatingControls.jsx     # 右上圖層選單（含外部點擊/Esc 關閉）、3D、定位與手動插針控制
│   └── ...                         # Navbar / WelcomeExplorer / MapSearchBar / SpotCard / SpotInspector / PhrasebookModal 等
└── styles/                         # 依 Cascading 順序於 src/main.jsx 匯入
    ├── tokens.css                  # 設計 Token（亮暗色主題變數）
    ├── layout.css                  # app-container / main-content (overflow: clip 防誤捲動)
    ├── components.css              # 側欄工具列、詳情檢視器、SpotCard 與桌面控制列
    ├── mobile_drawer.css           # 手機導覽、精簡橫向卡片與窄螢幕響應式覆寫
    ├── map_search.css              # 懸浮搜尋列、多實體下拉選單與三段式底欄高度
    ├── collections.css             # 分組列與 Collections/QR 管理視窗
    ├── features_explore.css        # 探索首頁、版本膠囊、計程車卡、飯店 PK 與手動插針樣式
    └── features_ux.css             # 路線排程、暗黑 Popup、料理標籤、360° Embed、情境列與指差卡樣式
```

---

## 三、核心地理與業務演算法

### 1. Haversine 球面距離與 1.25x 日本街廓繞行模型 (`scripts/core/geo.js`)
- 以地球平均半徑 $R = 6,371,000$ 公尺計算球面距離 $d$。
- 依日本國土交通省都市計畫標準與日本不動產公正競爭規約（步行時速 80 公尺／分鐘）：
  $$\text{實際步行距離} = d \times 1.25$$
  $$\text{步行分鐘數} = \left\lceil \frac{\text{實際步行距離}}{80} \right\rceil$$

### 2. 車站權威主檔與生活圈歸戶 (`scripts/core/station_anchors.js`)
- 全站收錄 **332 座權威物理車站**（600m 內優先綁定、2,500m 內取最近車站、超過 2,500m 歸類為 `周邊生活圈`）。
- 前端點擊車站後繪製 `300m`、`500m`、`1,000m` 多環步行光圈。

### 3. 三態保守型日本時間 (JST) 營業與情境過濾 (`src/utils/features.js`、`src/utils/contextModes.js`)
- **`evaluateJapanOpenStatus(openingHours, nowDate)`**：使用 `Intl.DateTimeFormat(..., { timeZone: 'Asia/Tokyo' })` 解析當前日本星期與分鐘數，回傳 `'open_24h' | 'open' | 'closed' | 'unknown'`；遇 `※`、不定休、`L.O.` 等例外文字強制回傳 `'unknown'` 不誤判。
- **`spotMatchesContextScene(spot, sceneId)`**：
  - `late_night`：便利商店、`24H`、營業至 `23:00`～`04:00` 或已知宵夜連鎖。
  - `rainy_indoor`：以 `INDOOR_DIRECT_REGEX` 嚴格比對車站地下街／共構標籤且步行 `<= 3` 分鐘。
  - `airport_arrival`：比對 22 座機場快線直達樞紐站（`AIRPORT_EXPRESS_HUB_STATIONS`）且步行 `<= 8` 分鐘。

### 4. 飯店「黃金三角 4 維度」評分 (`src/utils/hotelCompare.js`)
- 保留原有 500m 車站／美食（含 `Tabelog名店`）／購物／超商數，並針對最多 3 間候選飯店即時計算：
  - **交通與機場直達（25 分）**：最近車站步行分鐘數 ＋ `isAirportHub`（650m 內鄰近機場快線樞紐加分）。
  - **美食與名店（25 分）**：500m 美食餐廳密度 ＋ 1km 內 `米其林餐廳`／`Tabelog名店`（`gourmetPrestigeCount`）。
  - **深夜宵夜機能（25 分）**：500m 內符合 `late_night` 店數（`lateNightCount`）＋ 超商數。
  - **採買機能覆蓋（25 分）**：500m 購物藥妝密度 ＋ 800m 不重複連鎖購物品牌數（`shoppingBrandCount`）。

### 5. 多日行程排程衝突與 Tabelog 精準防偏移 (`src/utils/collections.js`、`crawl_tabelog.js`)
- **行程排程與衝突檢驗**：每個口袋分組持久化 `schedule: { [spotId]: { day: 1..14, slot } }`，於 `checkScheduleConflict(spot, slotInfo)` 以各時段代表時刻保守比對已知營業時間區間（含 24H 與例外語句排除不誤報）。
- **Tabelog 三重防偏移守門**：強制日本邊界盒、`isPrefectureConsistent()` 與 `isPreciseJapaneseAddress()`（郵遞區號 + 丁目/番地），並於部分模式使用 `mergeSeedSpotsPreservingAward` 保留既有 Award 等級。

---

## 四、三層分類架構與「料理類型」升級 (`src/constants/taxonomy.js`)

```mermaid
flowchart LR
    T1["Tier 1 六大領域"] --> T2["Tier 2 子分類 / 榮譽等級"] --> T3["Tier 3 動態晶片列"]
    T1 --> C1["飯店旅館 (634) / 購物藥妝 (6,804) / 在地美食 (10,849) / 便利商店 (23)"] --> B1["連鎖品牌晶片"]
    T1 --> C2["米其林餐廳 (1,068) / Tabelog 名店 (919)"] --> B2["27 類統一繁中料理類型 (🍽️ 類型)"]
```

---

## 五、全端資安防護與靜態分片規範

- **`search_lite.json` v2 12 欄字典壓縮**：維持 20,297 筆全域搜尋索引 ~`2,085.6 KB`（~105 bytes/spot），支援羅馬拼音別名（`ROMAJI_TO_JA_ALIASES`）跨欄位搜尋。
- **WebGL 與行動端保護**：`webglcontextlost` 保護、`gsi_pale` 單次容錯切換、`.app-container` / `.main-content` 設為 `overflow: clip` 且列表改以容器內部 `scrollTo` 捲動。
- **純向量 PNG 匯出 (`src/utils/achievementCard.js`)**：Canvas 圖卡僅使用漸層與向量文字繪製，絕不匯入外部跨域圖片以免觸發 Tainted Canvas SecurityError。
- **Google Sheets / URL / SSRF 防禦**：`gas/Code.gs` Fail-Closed `WEBHOOK_SECRET`、工作表白名單、公式注入中和（CSV 與 Sheet）、URL 白名單（含 `?scene=` 與 `?open=1`）、`#share=` 128KB 解壓縮上限。
