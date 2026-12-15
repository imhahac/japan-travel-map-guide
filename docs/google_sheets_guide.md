# Google 試算表對齊與 GAS Webhook 設定手冊 (Google Sheets Integration Guide)

> **適用版本**：`v0.5.0`（對應全站 20,297 筆驗證資料與 20 欄標準結構）
>
> **目標**：完整說明 Google Sheets 與 `gas/Code.gs` 的雙向橋接設計，包含 **7 大標準分頁結構**、**20 欄標準欄位定義（含 `OpeningHours` 與 `GooglePlaceId`）**、**Fail-Closed 密鑰防護**、**LockService 並發鎖定**、**二維矩陣原子批次寫入**、**個人筆記永久保護**，以及供 Tabelog 名店使用的 **`action: 'geocode'` 代理端點**。

---

## 目錄
1. [Google 試算表結構與 7 大分頁設置](#一google-試算表結構與-7-大分頁設置)
2. [標準欄位標頭定義 (20 項標準欄位)](#二標準欄位標頭定義-20-項標準欄位)
3. [Google Apps Script 部署步驟與指令碼屬性](#三google-apps-script-部署步驟與指令碼屬性)
4. [核心防禦機制與 GAS Geocoding 代理](#四核心防禦機制與-gas-geocoding-代理)
5. [資料同步執行方式 (Sync CLI)](#五資料同步執行方式-sync-cli)
6. [最新實測 Google 試算表驗證統計](#六最新實測-google-試算表驗證統計)
7. [常見問題排解 (FAQ)](#七常見問題排解-faq)

---

## 一、Google 試算表結構與 7 大分頁設置

試算表內的合法受控分頁定義於 [`gas/Code.gs`](file:///workspaces/japan-travel-map-guide/gas/Code.gs#L18) 的 `ALLOWED_SHEETS` 白名單中，未列於白名單的工作表名稱一律拒絕寫入：

1. **`美食餐廳`**：全國連鎖與在地名店（すき家、松屋、薩莉亞、客美多、丸亀製麺、はなまるうどん、なか卯、壽司郎、藏壽司、はま寿司、しゃぶ葉、大戶屋、やよい軒、天丼てんや、一蘭、一風堂、どうとんぼり神座、敘敘苑、AFURI、六厘舎、舎鈴、Wendy's、ねぎし、藍瓶咖啡、Shake Shack）。
2. **`購物藥妝`**：全國生活與採買門市（大創百貨 DAISO 3,661 間、UNIQLO 788 間、無印良品 MUJI 767 間、3COINS 394 間、LOFT 193 間、唐吉訶德、松本清、Bic Camera、友都八喜等）。
3. **`米其林餐廳`**：日本米其林指南（三星、二星、一星、必比登推介、米其林入選，合計 1,068 間）。
4. **`Tabelog名店`**：The Tabelog Award 2026 金/銀/銅賞與食べログ百名店精準門牌門市（目前已完成首批 919 間並持續分批擴充）。
5. **`飯店`**：連鎖商務飯店（東橫 INN 347 間、APA 飯店 287 間，加上既有歷史擴充列共 681 列）。
6. **`便利商店`**：500m 車站生活圈站前精選門市（7-Eleven、FamilyMart、Lawson，共 23 間）。
7. **`待爬清單`**：供貼入自訂日本官網門市網址的佇列分頁（僅接受 `http://` / `https://` 公開網址）。

> 💡 **自動建頁與表頭升級防呆**：若試算表尚未建立其中任一白名單分頁，首次寫入時 `gas/Code.gs` 會自動新增該分頁並建立粗體 20 欄標準標頭列；若為舊版 18 欄工作表，下次同步寫入時亦會自動補齊第 1 列至 20 欄標頭。

---

## 二、標準欄位標頭定義 (20 項標準欄位)

```text
ID | Category | Brand | Name | NameJa | Region | Prefecture | NearestStation | StationAccess | WalkMinutes | Address | Coordinates | Phone | BookingUrl | GoogleMapUrl | ImageUrl | Tags | Notes | OpeningHours | GooglePlaceId
```

| 序號 | 欄位名稱 | 型別 | 說明 |
| :---: | :--- | :--- | :--- |
| 1 | `ID` | 字串 | 全域唯一識別碼（例：`tabelog-13243463`、`dining-sukiya-...`） |
| 2 | `Category` | 字串 | `美食餐廳` / `購物藥妝` / `米其林餐廳` / `Tabelog名店` / `飯店` / `便利商店` |
| 3 | `Brand` | 字串 | 品牌或榮譽等級名稱（如 `丸亀製麺`、`Award 金賞`、`米其林一星`） |
| 4 | `Name` | 字串 | 顯示名稱（含中/英輔助名稱） |
| 5 | `NameJa` | 字串 | 日文官方店名 |
| 6 | `Region` | 字串 | 日本地理分區（關東、近畿、中部、北海道、東北、中國、四國、九州、沖繩） |
| 7 | `Prefecture` | 字串 | 標準化都道府縣（例如 `東京都`、`大阪府`、`京都府`） |
| 8 | `NearestStation` | 字串 | 依 `station_master.json` 計算之最近樞紐車站（超過 2.5km 為 `周邊生活圈`） |
| 9 | `StationAccess` | 字串 | 步行交通指引文字（例：`鄰近 日本橋站 步行約 3 分鐘`） |
| 10 | `WalkMinutes` | 整數 | 採 `1.25x` 街廓係數 ÷ `80m/min` 計算之實際步行分鐘數 |
| 11 | `Address` | 字串 | 日文實體完整地址（Tabelog 名店強制含郵遞區號與門牌） |
| 12 | `Coordinates` | 字串 | `lat, lng` 經緯度（強制通過日本邊界盒驗證） |
| 13 | `Phone` | 字串 | 門市電話（整合官方來源與 OSM Overpass 補遺；未提供則留空） |
| 14 | `BookingUrl` | 字串 | 官方門市頁面 / Tabelog 原店頁面 / 米其林頁 |
| 15 | `GoogleMapUrl` | 字串 | Google Maps 店名＋地址精準實體連結 |
| 16 | `ImageUrl` | 字串 | 門市代表圖 URL |
| 17 | `Tags` | 字串 | 逗號分隔標籤（同時供系統自動推算 `cuisine` 料理類型） |
| 18 | `Notes` | 字串 | **備註（同步更新時若試算表已有自訂筆記，GAS 永久保留不覆寫）** |
| 19 | `OpeningHours` | 字串 | 門市營業時間摘要（如 `10:30～22:00`、`24小時營業`；僅收錄真實來源） |
| 20 | `GooglePlaceId` | 字串 | Google Places ID（依 Google ToS §3.2.3 永久合法儲存，供站內商家卡嵌入用） |

---

## 三、Google Apps Script 部署步驟與指令碼屬性

1. 開啟試算表 $\rightarrow$ 上方選單 **擴充功能 → Apps Script**。
2. 將專案 [`gas/Code.gs`](file:///workspaces/japan-travel-map-guide/gas/Code.gs) 全部內容覆蓋貼上並儲存。
3. **極為關鍵：設定 `WEBHOOK_SECRET`**
   - 前往 Apps Script 左側 **專案設定（齒輪圖示）→ 指令碼屬性 (Script Properties)**。
   - 新增屬性 `WEBHOOK_SECRET`，設定高強度共用密鑰（Fail-Closed 驗證：未設定或密鑰不符時，`doPost` 與 `doGet(getQueue)` 一律拒絕請求）。
4. 點選右上角 **部署 → 新部署 → 網頁應用程式 (Web app)**：
   - **執行身分**：`我 (Me)`
   - **誰可以存取**：`任何人 (Anyone)`
5. 複製產出的 `/exec` Web App 網址設定為 `GAS_WEBHOOK_URL`。

---

## 四、核心防禦機制與 GAS Geocoding 代理

1. **公式注入防禦 (`sanitizeCellValue`)**：自動偵測並以單引號 `'` 中和含前導空白或控制字元的 `=`, `+`, `-`, `@` 開頭儲存格內容。
2. **並發鎖定與原子批次寫入 (`LockService` + `setValues`)**：透過 `LockService.getScriptLock().waitLock(30000)` 防止多工覆寫，並先於記憶體完成整批二維矩陣比對後一次性 `setValues` 寫回，避免單筆 `appendRow` 逾時。
3. **個人筆記保護**：更新既有 `ID` 列時，若來源 `notes` 為空且試算表原有筆記，強制保留既有筆記內容。
4. **GAS `action: 'geocode'` 地理編碼代理 (`Maps.newGeocoder()`)**：
   - `doPost` 在驗證 `WEBHOOK_SECRET` 後支援 `{ action: 'geocode', query }`，呼叫 `Maps.newGeocoder().setRegion('jp').setLanguage('ja').geocode(query)`，不佔用試算表寫入鎖。
   - 供 `scripts/scrapers/crawl_tabelog.js` 免額外付費 API Key 分批取得日本門市精準門牌與座標（每日配額於 PST 午夜／台灣時間 16:00 重置）。

---

## 五、資料同步執行方式 (Sync CLI)

[`scripts/sync_to_sheet.js`](file:///workspaces/japan-travel-map-guide/scripts/sync_to_sheet.js) 支援自動退避重試（3 次，含 `LockService` 等待延遲）與 75 秒單批請求逾時保護：

```bash
# 全量同步所有分類（飯店、購物藥妝、美食餐廳、米其林餐廳、Tabelog名店、便利商店）
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=all --batch-size=150

# 單獨同步特定分頁或品牌
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=tabelog
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=michelin --batch-size=150
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=shopping --batch-size=150
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=dining --batch-size=150
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=afuri
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=jojoen
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=kamukura
```

---

## 六、最新實測 Google 試算表驗證統計

透過 GAS Web App 即時健檢查詢（`curl -sL "<GAS_WEBHOOK_URL>"`）實測回傳之各工作表資料列數：

```json
{
  "success": true,
  "message": "Japan Travel Map Guide Webhook is ready!",
  "sheetSummary": {
    "飯店": 681,
    "Tabelog名店": 919,
    "米其林餐廳": 1068,
    "便利商店": 23,
    "美食餐廳": 10956,
    "購物藥妝": 8101,
    "temp": 102
  }
}
```

- **`Tabelog名店`**：清空後重新同步，**919 / 919 筆**精準門牌資料 100% 寫入吻合。
- **`米其林餐廳`**：**1,068 / 1,068 筆** 100% 寫入吻合。
- **`美食餐廳`**：包含補齊之 AFURI (16)、敘敘苑 (69)、神座 (128) 及全部 13 支餐廳種子全數寫入成功（含歷史列共 10,956 列）。
- **`購物藥妝`**：包含全量 DAISO (3,661) 等 6 大購物種子全數寫入成功（含歷史列共 8,101 列）。
- **`飯店` & `便利商店`**：東橫 INN + APA (634 筆，含歷史列共 681 列) 與站前三大超商 (23 筆) 均已完成同步。

---

## 七、常見問題排解 (FAQ)

### Q1：修改 `gas/Code.gs` 後沒有生效？
- Google Apps Script Web App 會綁定部署版本，儲存後必須進入 **部署 → 管理部署 → 編輯 → 版本選擇「新版本 (New version)」→ 部署** 才會生效。

### Q2：同步多筆資料偶發「鎖定逾時」？
- 若前後批次交錯觸發 `LockService`，請升級使用最新版 `scripts/sync_to_sheet.js`（已內建 75 秒單批逾時與失敗自動 2~6 秒退避重試），或將 `--batch-size` 設為 `120`～`150`。
