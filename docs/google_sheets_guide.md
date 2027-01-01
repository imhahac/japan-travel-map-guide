# Google 試算表對齊與 GAS Webhook 設定手冊 (Google Sheets Integration Guide)

> **適用版本**：`v0.5.0`（2027-01-01 最新修訂，對應全站 **`31,601`** 筆驗證資料與 20 欄標準結構；`sync_to_sheet.yml`、`crawl_toyoko.js` 與 `crawl_apa.js` 皆已移除非 Secret 退路／外部 URL 覆蓋輸入、強制 `audit_coords.js --strict` 與 `validateSpotsBatch` 守門並清空第三方圖片熱連結，全工作流 Action 已鎖定 Commit SHA）
>
> **目標**：完整說明 Google Sheets 與 [`gas/Code.gs`](file:///workspaces/japan-travel-map-guide/gas/Code.gs) 的雙向橋接設計，包含 **7 大標準分頁結構**、**20 欄標準欄位定義（含 `OpeningHours` 與 `GooglePlaceId`）**、**常數時間密鑰比對與 Fail-Closed 防護**、**HTTP(S) URL 消毒**、**LockService 並發鎖定**、**二維矩陣原子批次寫入**、**個人筆記永久保護**，以及供 Tabelog 名店使用的 **`action: 'geocode'` 代理端點**。

---

## 目錄
1. [Google 試算表結構與 7 大分頁設置](#一google-試算表結構與-7-大分頁設置)
2. [標準欄位標頭定義 (20 項標準欄位)](#二標準欄位標頭定義-20-項標準欄位)
3. [Google Apps Script 部署步驟與指令碼屬性](#三google-apps-script-部署步驟與指令碼屬性)
4. [核心安全防禦機制與 GAS Geocoding 代理](#四核心安全防禦機制與-gas-geocoding-代理)
5. [資料同步執行方式 (Sync CLI)](#五資料同步執行方式-sync-cli)
6. [最新實測 Google 試算表驗證統計](#六最新實測-google-試算表驗證統計)
7. [常見問題排解 (FAQ)](#七常見問題排解-faq)

---

## 一、Google 試算表結構與 7 大分頁設置

試算表內的合法受控分頁定義於 [`gas/Code.gs`](file:///workspaces/japan-travel-map-guide/gas/Code.gs#L18) 的 `ALLOWED_SHEETS` 白名單中，未列於白名單的工作表名稱一律拒絕寫入：

1. **`美食餐廳`**：全國連鎖與在地名店（吉野家 1,284、すき家、松屋、薩莉亞、客美多、丸亀製麺 912、はなまるうどん 427、なか卯 445、壽司郎、藏壽司、はま寿司、しゃぶ葉 342、大戶屋、やよい軒、天丼てんや 147、一蘭、一風堂、神座 128、六厘舎/舎鈴 84、Wendy's 77、敘敘苑 68、ねぎし 52、藍瓶咖啡 26、Shake Shack 19、AFURI 16 等）。
2. **`購物藥妝`**：全國生活、免稅通路、Outlet 與運動用品門市（大創 DAISO 3,661、UNIQLO 788、無印良品 767、3COINS 394、LOFT 193、基礎藥妝/3C 1,001，加上新免稅通路 `taxfree_shopping_seed.json` 708 與 `alpen_seed.json` 431 筆）。
3. **`米其林餐廳`**：日本米其林指南（三星、二星、一星、必比登推介、米其林入選，合計 1,068 間）。
4. **`Tabelog名店`**：The Tabelog Award 2026 金/銀/銅賞與食べログ百名店精準門牌門市（**`4,482` 筆**上架：Award 金 `38` / 銀 `116` / 銅 `424` / 百名店 **`3,904`**、`0` 筆 `駅` 結尾地址；待配額補齊 `tabelog_pending.json` **`2,776` 筆**）。
5. **`飯店`**：連鎖商務與溫泉飯店（東橫 INN 347 間、APA 飯店 287 間、Super Hotel 182 間、Dormy Inn 90 間、御宿 野乃 15 間，小計 921 間官方現役門市）。
6. **`便利商店`**：三大超商全日本門市（7-Eleven **`2,440`**、FamilyMart **`1,499`**、Lawson **`1,134`**），合計 **`5,073` 筆**（已清除 14 筆與 OSM/官方重疊之早期手工重複資料；先前已透過 Run `#52631514161` 同步 `5,087 / 5,087` 筆，下次排程同步將更新為最新去重結果）。
7. **`待爬清單`**：供貼入自訂日本官網門市網址的佇列分頁（僅接受 `http://` / `https://` 公開網址）。

> 💡 **自動建頁與表頭升級防呆**：若試算表尚未建立任一白名單分頁，首次寫入時 `gas/Code.gs` 會自動新增該分頁並建立 20 欄標準標頭列；若為舊版 18 欄工作表，下次寫入亦會自動補齊第 1 列至 20 欄標頭。

---

## 二、標準欄位標頭定義 (20 項標準欄位)

```text
ID | Category | Brand | Name | NameJa | Region | Prefecture | NearestStation | StationAccess | WalkMinutes | Address | Coordinates | Phone | BookingUrl | GoogleMapUrl | ImageUrl | Tags | Notes | OpeningHours | GooglePlaceId
```

| 序號 | 欄位名稱 | 型別 | 說明 |
| :---: | :--- | :--- | :--- |
| 1 | `ID` | 字串 | 全域唯一識別碼（例：`shopping-mop-makuhari`、`tabelog-13243463`） |
| 2 | `Category` | 字串 | `美食餐廳` / `購物藥妝` / `米其林餐廳` / `Tabelog名店` / `飯店` / `便利商店` |
| 3 | `Brand` | 字串 | 品牌或榮譽等級（如 `三井 Outlet Park`、`Super Sports Xebio`、`Alpen`、`Award 金賞`） |
| 4 | `Name` | 字串 | 顯示名稱（含中/英輔助名稱） |
| 5 | `NameJa` | 字串 | 日文官方店名 |
| 6 | `Region` | 字串 | 日本地理分區（關東、近畿、中部、北海道、東北、中國、四國、九州、沖繩） |
| 7 | `Prefecture` | 字串 | 標準化都道府縣（例如 `東京都`、`大阪府`、`千葉県`） |
| 8 | `NearestStation` | 字串 | 依 `station_master.json` (`1,001` 站，前端 `998` 站) 計算之最近車站（超過 2.5km 為 `周邊生活圈`） |
| 9 | `StationAccess` | 字串 | 步行交通指引文字（例：`鄰近 海濱幕張站 步行約 2 分鐘`） |
| 10 | `WalkMinutes` | 整數 | 採 `1.25x` 街廓係數 ÷ `80m/min` 計算之實際步行分鐘數 |
| 11 | `Address` | 字串 | 日文實體完整地址（自動過濾特約停車場與高速公路雜訊） |
| 12 | `Coordinates` | 字串 | `lat, lng` 經緯度（通過日本邊界盒與 GSI 驗證） |
| 13 | `Phone` | 字串 | 門市電話（含補齊後的 175 筆 Xebio、430 筆 Alpen 等）；未提供則留空 |
| 14 | `BookingUrl` | 字串 | 官方門市頁面 / Tabelog / 米其林頁（強制僅允許 `http(s)://`） |
| 15 | `GoogleMapUrl` | 字串 | Google Maps 店名＋地址精準實體連結（強制僅允許 `http(s)://`） |
| 16 | `ImageUrl` | 字串 | 門市代表圖 URL（強制僅允許 `http(s)://`） |
| 17 | `Tags` | 字串 | 逗號分隔標籤（支援退稅與料理類型推算） |
| 18 | `Notes` | 字串 | **備註（同步更新時若試算表已有自訂筆記，GAS 永久保留不覆寫）** |
| 19 | `OpeningHours` | 字串 | 門市營業時間摘要（含補齊後的 174 筆 Xebio、431 筆 Alpen 等） |
| 20 | `GooglePlaceId` | 字串 | Google Places ID（依 Google ToS §3.2.3 永久合法儲存） |

---

## 三、Google Apps Script 部署步驟與指令碼屬性

1. 開啟試算表 $\rightarrow$ 上方選單 **擴充功能 → Apps Script**。
2. 將專案最新版 [`gas/Code.gs`](file:///workspaces/japan-travel-map-guide/gas/Code.gs) 全部內容覆蓋貼上並儲存。
3. **確認指令碼屬性 `WEBHOOK_SECRET`**：
   - 前往 Apps Script 左側 **專案設定（齒輪圖示）→ 指令碼屬性 (Script Properties)**。
   - 設定高強度 `WEBHOOK_SECRET`（未設定或密鑰不符時 `doPost` 一律拒絕請求）。
4. 點選右上角 **部署 → 管理部署 → 編輯 → 版本選擇「新版本」→ 部署**，將產出 `/exec` 網址更新至 `GAS_WEBHOOK_URL`。

---

## 四、核心安全防禦機制與 GAS Geocoding 代理

1. **常數時間密鑰比對、SSRF 加固與 URL 去敏**：[`gas/Code.gs`](file:///workspaces/japan-travel-map-guide/gas/Code.gs) 採 `constantTimeEqual` 比對密鑰、驗證 `postData` 為 plain object、強化 SSRF denylist（阻擋十進位／十六進位／八進位 IPv4、`::ffff:`、ULA/link-local IPv6、`localhost.` 與 `metadata.google.internal`），並**停用 GET 傳遞密鑰之 `getQueue`**、預設 `doGet` 不暴露各分頁列數 (`sheetSummary`)。
2. **`http(s)://` URL 與公式注入雙重消毒**：`upsert` 寫入 `BookingUrl`/`GoogleMapUrl`/`ImageUrl` 前強制經 `sanitizeHttpCellUrl` 過濾非 `http(s)://` 協定，全欄位並經 `sanitizeCellValue` 防止 `=`, `+`, `-`, `@` 公式注入。
3. **並發鎖定、原子批次寫入與筆記保護**：`LockService` ＋二維矩陣整批 `setValues`（`markQueueDone` 亦已改為批次 `setValues`），既有列之 `Notes` / `OpeningHours` / `GooglePlaceId` 若新資料留空則保留既有試算表內容。
4. **GAS `action: 'geocode'` 代理 (`Maps.newGeocoder()`)**：支援 `POST` `{ action: 'geocode', secret, query }` 代理日本座標解析，不佔寫入鎖。

---

## 五、資料同步執行方式 (Sync CLI)

[`scripts/sync_to_sheet.js`](file:///workspaces/japan-travel-map-guide/scripts/sync_to_sheet.js) 支援自動退避重試與 75 秒單批請求逾時保護：

```bash
# 全量同步所有分類
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=all --batch-size=150

# 單獨同步特定目標（包含飯店擴編與免稅/運動/Outlet 通路）
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=superhotel
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=dormyinn
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=taxfree_chains
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=alpen
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=shopping --batch-size=150
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=tabelog
```

---

## 六、最新實測 Google 試算表驗證統計

於 `2026-12-26` 最新盤點與同步狀態：
- **`Tabelog名店`**：已透過 GitHub Actions `crawl_tabelog.yml`（Run `#51960407417`）完成全量同步：**`4,482 / 4,482` 筆成功寫入**（含先前 `+31` OSM+GSI 命中與本批 `+7` GAS 新增）；尚餘 `2,776` 筆待補（未查 `2,571` 筆）。
- **`飯店`（東橫 INN 修復）**：已修復 `crawl_toyoko.js` 保留日文地址與 `crawl_toyoko.yml`「先測後寫」順序，並已透過 `sync_to_sheet.yml`（Run `#52102303224`，`target=toyoko`）將 `347/347` 筆正確日文地址還原至「飯店」分頁。
- **`飯店`（921 間）**：Super Hotel 繁中正名版 **`182 / 182`**、東橫 INN **`347 / 347`**、APA 飯店 **`287 / 287`**、Dormy Inn **`90 / 90`**、御宿 野乃 **`15 / 15`**。
- **`美食餐廳`**：`ねぎし` 清洗版 **`52 / 52`** 筆寫入成功。
- **提醒**：請確認 GitHub Actions Secret `GAS_WEBHOOK_URL` 已更新為最新 `/exec` 網址：
  `https://script.google.com/macros/s/AKfycbyUqfGNeBKzkg8HxHKCtCYQcQhB7_z7DB4PDpvkMUNhAiC9NVAQpFmt6EcV4SK7VKKHWw/exec`

---

## 七、常見問題排解 (FAQ)

### Q1：修改 `gas/Code.gs` 後沒有生效？
- Google Apps Script Web App 會綁定部署版本，儲存後必須進入 **部署 → 管理部署 → 編輯 → 版本選擇「新版本 (New version)」→ 部署** 才會生效。

### Q2：刪除或淘汰舊門市後如何保持一致？
- 若爬蟲主動移除已 `[閉店]` 門市（例如本次移除了 4 間 Xebio `[閉店]` 列），因 Webhook 採 ID Upsert 保留機制不會自動刪列，需先在試算表依 `ID` 刪除舊列再執行 `sync_to_sheet.js`。
