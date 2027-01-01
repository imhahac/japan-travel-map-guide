# 系統架構與演算法規格手冊 (Architecture & Algorithm Specification)

> **版本**：`v0.5.0`（`31,601` 筆驗證地標、`998` 座權威物理車站、`seed_hotel` 假車站數 `0`、`33` 座台灣直飛機場、6 大領域＋購物 7 子類＋飯店 5 品牌＋27 類料理類型、8 大區分片＋`789` 格 `api_grid`＋`search_lite.json` v2 字典壓縮、統一 `geocoder.js`＋`audit_coords.js` CI 硬閘門、Policy A+ 全面移除未授權第三方 CDN 圖片熱連結、P0/P1 離線資料包管理與外部匯入＋授權隱私聲明）  
> **更新日期**：2026-12-26（Commit `30647d7`）  
> **維護人員**：`imhahac`

---

## 一、系統整體架構圖

本專案採分層解耦架構：`scripts/datagenerate.js` 彙整離線種子（含全量日本連鎖與免稅通路）與選填 Google Sheets 雲端覆寫資料，產出供測試回歸驗證的 `src/data/spots.json` 與供前端極速按需載入的 `public/data/` 靜態分片；建置後透過 `vite.config.js` 的 `closeBundle()` 自動將產出資產路徑注入 `dist/sw.js` 提供 100% 離線可用性。

```mermaid
graph TD
    subgraph DataSources["資料來源層 Data Sources"]
        A1["Google Sheets 試算表 (20 欄 ID Upsert 合併)"]
        A2["35+ 官方品牌爬蟲 + 免稅/Outlet/運動通路 + 米其林 + Tabelog Award/百名店"]
        A3["GAS Maps / Places IDs-Only + GSI 日本國土地理院精準定位"]
    end

    subgraph CoreProcessing["核心標準化與品質檢驗 scripts/core & datagenerate.js"]
        B1["search.js: 47 都道府縣 / 座標反推校正 + 羅馬拼音別名檢索"]
        B2["geo.js / station_anchors.js: 1.25x 街廓係數 & 998 物理車站配對"]
        B3["validator.js: 日本邊界盒 + 海外過濾 + 門牌地址噪音與郵遞區號守門"]
        B4["taxonomy.js: 6 大類 + 購物 7 子類優先權 + 27 類料理類型"]
    end

    subgraph ShardedStaticData["靜態分片輸出 public/data"]
        C1["meta_index.json (176.0 KB): 分類 / 子類 / 品牌 / 料理跨分片統計 + 998 車站"]
        C2["search_lite.json (3799.6 KB): v2 15 欄字典壓縮 + 短區字首 cw 跨分片搜尋索引"]
        C3["shards/*.json (8 分片): tokyo(6,249) / kanto_other(6,558) / hokkaido(1,291) / tohoku(1,491) / chubu(5,154) / kinki(6,053) / chugoku_shikoku(2,116) / kyushu_okinawa(2,703)"]
        C4["api_grid/*.json (789 格, max 379.7 KB): 供 Worker API/MCP 區域按需讀取"]
    end

    subgraph PresentationLayer["前端展現層 React 19 + MapLibre GL 6 + Strict CSP"]
        D0["Service Worker (public/sw.js): Vite 自動注入 Precache 資產與離線降級"]
        D1["useShardData / useMapFilters / useUrlShareSync / useTaxReceipts"]
        D2["ResultsSidebar / SidebarBanners / MapSearchBar + MapSearchResultsSection"]
        D3["InteractiveMap + useMapOverlays + MapFloatingControls (含離線車站圓點圖層)"]
        D4["AppModals: TaxReceiptModal / CurrencyTaxModal / Collections / HotelCompare / Phrasebook / Embed / Taxi"]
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

## 二、前端模組與樣式分層結構

```text
src/
├── App.jsx                         # 頂層狀態組裝與雙欄舞台編排
├── hooks/
│   ├── useMapFilters.js            # 全站篩選狀態、60s JST 營業時鐘、scope-key 分頁重設、useFilteredSpots
│   ├── useFilterStatistics.js      # 跨分類/子類/品牌/料理即時動態統計
│   ├── useUrlShareSync.js          # #share= 解碼載入與 ?cat=&sub=&scene=&open=&spot= 雙向同步（isMountedRef 防競態）
│   ├── useShardData.js             # 8 區分片與 search_lite.json 按需載入（排除 custom-* 避免全抓）
│   ├── useExternalSpotSearch.js    # 未收錄外部地點搜尋狀態與請求序號防競態
│   ├── useCollectionsState.js      # 多分組口袋名單、Day/時段排程、已去過打卡持久化 (Ref 同步)
│   ├── useTaxReceipts.js           # 2026/11 退稅收據紀錄本持久化狀態與儲存空間錯誤回饋
│   ├── useNearbyGps.js             # GPS 定位權限與 mountedRef/requestSeqRef 防遲到覆蓋
│   └── useMapOverlays.js           # MapLibre 資料源、圓圈半徑、路線與 Popup 圖片容錯同步
├── utils/
│   ├── core/
│   │   ├── travelApiCore.js        # 跨環境純核心（前端 / Cloudflare Worker / Node stdio MCP 共用）
│   │   ├── mcpSchema.js            # 10 大 MCP Tools 與 3 個 Resources 單一事實來源
│   │   └── sceneMatchers.js        # 共用深夜／雨天室內場景判定規則
│   ├── livingCircleScore.js        # 7 維生活圈便利度雷達評分（重用 core/ 判定）
│   ├── detourSupply.js             # 回飯店沿途 <= 250m 順路補給走廊演算法
│   ├── itineraryHealth.js          # 智慧行程健檢（公休／祝日／早上與深夜時段衝突）
│   ├── itineraryShareCard.js       # 900x1200 每日行程視覺分享 PNG 卡（含 #share= QR）
│   ├── exchangeRateApi.js          # 免費即時匯率 API 串接與快取（含來源標示）
│   └── ...                         # collections* / features / mapGeoJson / mapLayers / mapMarkers 等
├── components/
│   ├── MapSearchBar.jsx            # 懸浮搜尋列（combobox/listbox ARIA）、語音搜尋與 `/` 快捷鍵
│   ├── MapSearchResultsSection.jsx # 下拉多實體建議渲染（33 機場 / 998 車站 / 品牌 / 縣市 / 地標）
│   ├── LivingHelperSheet.jsx       # 在地生活圈小幫手（寄物櫃/ATM/急診/交番＋離線 110/119/JNTO/駐日代表處）
│   ├── CurrencyTaxModal.jsx        # 2026/11 新制退稅攻略中心（快速金額預設、反向換算、0%名店與優惠券）
│   ├── TaxReceiptModal.jsx         # 獨立「退稅收據紀錄本」工具視窗（JPrefund 警示、CSV 匯出、清空確認）
│   ├── ResultsSidebar.jsx          # 結果側欄（情境條、分類/地區過濾、詳情看板、卡片捲動區）
│   ├── SidebarBanners.jsx          # 分享預覽、口袋分組（飯店起點順路排）、機場直達跳轉、Coin Locker
│   ├── MobileOverlayControls.jsx   # 手機 peek 預覽卡與 4 顆單手快捷動作列（超商/藥妝/吃飯/回飯店）
│   ├── AppModals.jsx               # 飯店 PK 比較托盤（與比較視窗互斥）與 7 個 Modal 統一按需掛載
│   ├── InteractiveMap.jsx          # MapLibre 實例、WebGL 回復、ResizeObserver、ⓘ 收合保護與離線備援
│   └── ...                         # Navbar / WelcomeExplorer / SpotCard / SpotInspector / PhrasebookModal 等
└── styles/                         # 15 支樣式檔，依 Cascading 順序於 src/main.jsx 匯入
    ├── tokens.css                  # 設計 Token（亮暗色 WCAG AA 高對比與 --z-* 單一階梯）
    ├── layout.css                  # app-container / main-content / 版本資訊氣泡與暗黑地圖屬性條
    ├── components.css              # 側欄工具列、詳情檢視器、SpotCard 與桌面控制列
    ├── inspector.css               # 詳情資訊排版與內嵌 Day N / 時段排程編輯條
    ├── mobile_drawer.css           # 手機抽屜基礎、精簡橫向卡片、行動端 inline badge 與窄螢幕覆寫
    ├── mobile_v2.css               # 手機 App 級 5 格底欄、Portal 篩選抽屜、iOS 16px 與 z-index token
    ├── map_search.css              # 懸浮搜尋列、多實體下拉選單與右鍵／語音控制彈性排版
    ├── collections.css             # 分組列與 Collections/QR 管理視窗
    ├── features_explore.css        # 探索首頁、版本膠囊、計程車卡、飯店 PK 與手動插針樣式
    ├── features_ux.css             # 路線排程、暗黑 Popup、料理標籤、360° Embed、情境列與指差卡
    ├── living_circle.css           # 7 維生活圈雷達、順路補給卡、行程健檢與生活圈小幫手樣式
    ├── modals_tools.css            # 共用對話框、日語指差卡與飯店 PK 比較樣式
    ├── taxfree_center.css          # 2026/11 新制退稅中心三分頁、系統警示條與詳情退稅卡
    ├── tax_receipt_modal.css       # 獨立退稅收據紀錄本統計卡與核對清單樣式
    └── commercial_polish.css       # 商用視覺精修、Skip Link、緊急電話、出發檢核表與 320px/平板斷點
```

---

## 三、核心地理、分類與退稅演算法

### 1. Haversine 球面距離與 1.25x 日本街廓繞行模型 (`scripts/core/geo.js`)
- 以地球平均半徑 $R = 6,371,000$ 公尺計算球面距離 $d$。
- 依日本國土交通省都市計畫標準與日本不動產公正競爭規約（步行時速 80 公尺／分鐘）：
  $$\text{實際步行距離} = d \times 1.25, \qquad \text{步行分鐘數} = \left\lceil \frac{\text{實際步行距離}}{80} \right\rceil$$

### 2. 車站權威主檔與生活圈歸戶 (`scripts/core/station_anchors.js`)
- 全站收錄 **998 座權威物理車站**（`station_master.json` 含 `1,001` 座，整合 HeartRails Express API 補齊缺口縣市與台灣直飛機場周邊樞紐）。
- `datagenerate.js` 依 600m 內優先綁定、2,500m 內取最近車站、超過 2,500m 統一覆寫舊字串為 `周邊生活圈` 並保證鄰近車站文字與物理距離一致；`crawler_utils.js` 亦修復 `walkMinutes: null` 不再誤標 `車站步行3分內`。

### 3. 三層分類與商場館內品牌優先權 (`src/constants/taxonomy.js`)
```mermaid
flowchart LR
    T1["Tier 1 六大領域"] --> T2["Tier 2 子分類 / 榮譽等級"] --> T3["Tier 3 動態晶片列"]
    T1 --> C1["飯店旅館 5品牌 (921) / 購物藥妝 7子類 (7,942) / 在地美食 (12,115) / 便利商店 (5,073)"] --> B1["連鎖品牌晶片 + 摺疊展開"]
    T1 --> C2["米其林餐廳 (1,068) / Tabelog 名店 (4,482)"] --> B2["27 類統一繁中料理類型 (🍽️ 類型)"]
```
- **購物藥妝 7 子分類與商場優先序**：於 `determineSubcategory` 嚴格規定館內品牌（如 `UNIQLO ららぽーとTOKYO-BAY店` → `流行服飾`、`DAISO イオンモール幕張新都心店` → `平價百貨`）優先歸屬自身業態，僅商場／Outlet 本體或無專營品牌歸類才判定為 `Outlet・大型商場`，確保跨門市不誤標。

### 4. 三態日本時間 (JST) 營業狀態與深夜校正 (`src/utils/features.js`、`src/utils/contextModes.js`)
- **`evaluateJapanOpenStatus(openingHours, nowDate)`**：支援 `Asia/Tokyo` 國定假日（祝日）、日文星期範圍與午休時段 `L.O.` 警示。
- **`spotMatchesContextScene(spot, sceneId)`**：`late_night` 修正為若地標已具備明確營業時間且於 22:59 前打烊（例：`07:00～21:00`），即使屬於牛丼或超商品牌亦不納入深夜急救；僅無明確營業時間之已知宵夜連鎖與 24H 店列入。

### 5. 2026/11 事後退稅淨額計算與同店當日籃 (`src/constants/taxFreeGuide.js`)
- `computeNetTaxRefund` 以未稅總額檢核同日同店 `>= ¥5,000` 免稅門檻，依 `feeType`（`percent` 比例制 vs `fixed_jpy` AEON 定額 ¥239）扣除平台費、`J-TaxRefund` 非唐吉訶德門市 VISA 另扣約 `USD 0.7 ≈ ¥105`，以及不支援機場現金之 `PIE VAT` 防呆；試算購物籃以 `${ruleId}::${YYYY-MM-DD(JST)}` 為鍵隔離保存。

---

## 四、全端資安防護與靜態分片規範

- **`search_lite.json` v2 15 欄字典壓縮**：新增第 `12..14` 欄（`sb` 子分類、`cw` 短區市町村字典索引、`rg` 地理分區），`31,601` 筆總索引體積為 `3799.6 KB`（`meta_index.json` `176.1 KB`，`api_grid` `789` 格最大 `376.6 KB`）。
- **嚴格 Content Security Policy (`public/_headers`)**：限制 `script-src 'self'`、`object-src 'none'`、`worker-src 'self' blob:`、`microphone=(self)`，並全面移除 Popup `<img>` 之行內 `onerror`；Cloudflare Pages 為 Canonical 主站，Worker API 補齊 `X-Content-Type-Options: nosniff`、`Referrer-Policy: no-referrer`、串流 UTF-8 `32KB` 上限與長度常數時間 Bearer Token 比對。
- **WebGL 與離線矢量車站圖層**：`webglcontextlost` 恢復機制（保留 `offline_geojson` fallback）＋國土地理院 `gsi_pale` 備援＋無網路時啟用 `buildOfflineFallbackStyle`（含日本列島多邊形與 `offline-stations-circle` 主要車站／機場圓點，零外部字體依賴）。
- **GAS Webhook 與 Worker 強化 (`gas/Code.gs`、`workers/apa-crawler/src/index.js`)**：常數時間密鑰比較、強化 SSRF denylist（含十進位／十六進位／八進位 IPv4、`::ffff:`、ULA/link-local IPv6、`localhost.`、`metadata.google.internal`）、plain-object JSON 驗證、批次 `markQueueDone`、停用 GET `getQueue`、`upsert` URL 強制 `http(s)://` 檢查；APA Worker 支援 `offset` 分頁與 `truncated`/`remainingCount`。
