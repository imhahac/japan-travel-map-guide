# 系統架構與演算法規格手冊 (Architecture & Algorithm Specification)

> **版本**：`v0.4.1+`（20,297 筆驗證地標、332 座權威物理車站、6 大領域＋27 類料理類型、8 分片＋`search_lite.json` v2 壓縮、MapLibre GL 60fps 3D 向量地圖 + 按需免費 Google Embed 實景視窗）  
> **更新日期**：2026-12-15  
> **維護人員**：`imhahac`

---

## 一、系統整體架構圖

本專案採分層解耦架構：`scripts/datagenerate.js` 彙整所有離線種子與 Google Sheets 雲端覆寫資料，同時產出供回歸測試驗證的 `src/data/spots.json` 與供前端極速按需載入的 `public/data/` 靜態資產（`meta_index.json`、`search_lite.json` v2 與 8 區分片）。

```mermaid
graph TD
    subgraph DataSources["資料來源層 Data Sources"]
        A1["Google Sheets 試算表 (ID Upsert 合併)"]
        A2["30+ 官方品牌爬蟲 + 米其林指南 + Tabelog Award/百名店"]
        A3["GAS Maps / Google Geocoding + GSI 日本國土地理院精準定位"]
    end

    subgraph CoreProcessing["核心標準化與品質檢驗 scripts/core & datagenerate.js"]
        B1["search.js: 47 都道府縣 / 7 大區標準化 + 座標歸戶"]
        B2["geo.js / station_anchors.js: 1.25x 街廓係數 & 332 物理車站配對"]
        B3["validator.js: 日本邊界盒 + 海外過濾 + 門牌郵遞區號精準度守門"]
        B4["taxonomy.js: 6 大類 + 品牌辭典 + 27 類統一料理類型正規化"]
    end

    subgraph ShardedStaticData["靜態分片輸出 public/data"]
        C1["meta_index.json (~66.5 KB): 分類 / 品牌 / 料理類型跨分片統計 + 332 車站"]
        C2["search_lite.json (~2.0 MB): v2 字典壓縮 12 欄跨分片極速搜尋索引"]
        C3["shards/*.json (8 分片): tokyo / kanto_other / hokkaido / tohoku / chubu / kinki / chugoku_shikoku / kyushu_okinawa"]
    end

    subgraph PresentationLayer["前端展現層 React 19 + MapLibre GL 5 + PWA"]
        D0["Service Worker (public/sw.js): App Shell 快取與離線 JSON 503 安全降級"]
        D1["useShardData.js + dataLoader.js: 視野 / 選區 / GPS 半徑分片按需載入"]
        D2["MapSearchBar.jsx + externalSearch.js: 機場/車站/品牌/料理/地標統一搜尋 + Photon/GSI 線上查點"]
        D3["InteractiveMap.jsx + mapGeoJson.js: WebGL Supercluster + 3D 建築 + 步行光圈 + 路線折線"]
        D4["useCollectionsState.js + collections.js: 多分組 + 已去過 + 順路最佳化 + KML/CSV + #share QR"]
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

## 二、核心地理演算法與資料品質守門

### 1. Haversine 球面距離與 1.25x 日本街廓繞行模型 (`scripts/core/geo.js`)
- 以地球平均半徑 $R = 6,371,000$ 公尺計算兩點經緯度球面直線距離 $d$。
- 依日本國土交通省都市計畫標準與日本不動產公正競爭規約（步行時速 80 公尺／分鐘）：
  $$\text{實際步行距離} = d \times 1.25$$
  $$\text{步行分鐘數} = \left\lceil \frac{\text{實際步行距離}}{80} \right\rceil$$

### 2. 車站權威主檔與生活圈歸戶 (`scripts/core/station_anchors.js`)
- 全站收錄 **332 座權威物理車站**（拒絕動態平均漂移）。
- 門市若位於既有站點 600m 內優先綁定；跨站取 2,500m 內物理最近車站；超過 2,500m 的郊區景點歸類為 `周邊生活圈`。
- 前端點擊車站後繪製 `300m`（出站即達）、`500m`（核心生活圈）與 `1,000m`（延伸商圈）三環地理圓。

### 3. Tabelog & 高精度座標防偏移防護 (`scripts/scrapers/crawl_tabelog.js`)
- 因 `tabelog.com` 單店頁回傳 `403 Forbidden`，爬蟲解析 `award.tabelog.com` 全量清單並以 `tabelogId` 合併 Award 與百名店（`proximityThresholdMeters: 0` 確保同棟商辦大樓內多家百名店不被距離誤刪；部分模式執行時透過 `mergeSeedSpotsPreservingAward` 保留既有 Award 等級）。
- 透過 `GOOGLE_MAPS_API_KEY` 或 GAS `action: 'geocode'` 取得座標與地址後，強制經過三重驗證：
  1. 日本國土邊界盒檢驗（`24°~46°N, 122°~154°E`）；
  2. `isPrefectureConsistent()` 防止同名分店跨縣市誤定位；
  3. `isPreciseJapaneseAddress()` 強制必須含郵遞區號（`\d{3}-\d{4}`）與丁目／番地／門牌特徵，拒絕「`日本、愛知県`」「`東京都 東京23区`」等粗略行政區回退座標。
- 內建 `isQuotaErrorMessage` / `OVER_QUERY_LIMIT` 偵測（觸及 GAS 單日限額時立即中斷且不污染失敗快取）與每 25 筆 Checkpoint 存檔。

---

## 三、三層分類架構與「料理類型」升級 (`src/constants/taxonomy.js`)

```mermaid
flowchart LR
    T1["Tier 1 六大領域"] --> T2["Tier 2 子分類 / 榮譽等級"] --> T3["Tier 3 動態晶片列"]
    T1 --> C1["飯店旅館 (634) / 購物藥妝 (6,804) / 在地美食 (10,844) / 便利商店 (23)"] --> B1["連鎖品牌晶片"]
    T1 --> C2["米其林餐廳 (1,068) / Tabelog 名店 (919)"] --> B2["27 類統一繁中料理類型 (🍽️ 類型)"]
```

- **為什麼區分兩種 Tier 3 模式 (`usesCuisineTier3`)**：
  - 一般連鎖品牌以「品牌」作為第 3 層；但米其林餐廳與 Tabelog 名店的第 2 層本身已是榮譽等級（金/銀/銅賞、百名店、三星～必比登），若第 3 層再顯示品牌只會重複出現單一無效按鈕。
  - 升級後，`米其林餐廳` 與 `Tabelog名店` 第 3 層動態切換為 **`🍽️ 類型`**，依 `meta_index.json` 的 `cuisineCountsByScope[`${category}::${subcategory}`]` 只顯示目前榮譽等級下實際有店家的料理類型（0 筆隱藏、數量降冪排序）。
- **27 類統一繁中料理類型 (`CUISINE_TYPES`)**：自動合併 Tabelog 日文、百名店官方大類與米其林繁中/日文標籤（例如 `日本菜`/`京都料理`/`關東煮` → `日本料理`、`フレンチ`/`フランス料理` → `法式料理`、`ピッツァ`/`比薩`/`イタリアン` → `義式料理`、`焼鳥`/`串炸` → `燒鳥・串燒`、獨立拆分 `壽喜燒・涮涮鍋`、`鰻魚`、`咖哩`、`漢堡`、`炸豬排`、`和菓子・甘味`、`甜點`、`烘焙麵包`、`咖啡・喫茶`、`冰淇淋`、`西班牙料理`、`亞洲料理` 等）。

---

## 四、靜態分片與前端效能規範

1. **`search_lite.json` v2 12 欄字典壓縮 (`scripts/datagenerate.js` & `src/utils/dataLoader.js`)**：
   - 字典表 `d` 包含 `b`（品牌）、`c`（大類）、`p`（都道府縣）、`st`（車站）、`sh`（分片）與 `cu`（料理類型）。
   - 每筆紀錄壓縮為 12 元素陣列 `[id, name, nameJa, bIdx, cIdx, pIdx, stIdx, walkMinutes, lat, lng, shIdx, cuIdx]`，使 **20,297 筆全域搜尋索引維持 ~2,085.6 KB（~105 bytes/spot）**。
2. **MapLibre GL WebGL 渲染與 PWA 快取隔離**：
   - 使用 `maplibre-gl` GPU Supercluster 渲染兩萬筆以上圖釘，`public/sw.js` 嚴格僅快取同源靜態資源與分片 JSON（依建置 Hash 自動換版，`version.json` 永遠直連網路不快取），不快取無 CORS 的第三方底圖圖磚。
3. **手機端互動體驗與口岸匯出**：
   - 三段式抽屜（`peek / half / full`）於窄螢幕選取品牌／車站／料理類型後自動收合至 `half` 立即透視地圖；清單提供 `↑ 頂部` 懸浮鈕與 `Esc` 快捷關閉。
   - KML 匯出強制經 `escapeHtml` 跳脫 XML 特殊字元；CSV 匯出附加 UTF-8 BOM 並執行 `neutralizeCsvCell()` 過濾空白與控制字元後中和 `= + - @` 公式注入。

---

## 五、全端資安防護重點

- **Google Sheets / GAS**：強制 `WEBHOOK_SECRET` Fail-Closed 驗證、`ALLOWED_SHEETS` 分頁白名單、`LockService` 並發寫入鎖、以及試算表儲存格公式注入中和。
- **URL 路由安全 (`src/utils/urlState.js`)**：`?cat`、`?sub`、`?brand`、`?cuisine`、`?region`、`?pref`、`?walk` 皆採辭典白名單過濾；`?spot=` 限制嚴格字元格式 `/^[a-z0-9_-]{2,80}$/i`。
- **SSRF 與 Decompression Bomb 防禦**：`scripts/crawl_url.js` 驗證 DNS 私有 IP 並停用自動重導向；`src/utils/collections.js` 限制 `#share=` `deflate-raw` 解壓縮最大 128 KB，自訂私房點參考網址剝除追蹤參數並阻擋危險 Protocol。
