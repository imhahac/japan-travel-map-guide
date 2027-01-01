# Google Maps 雙無上限免費整合與安全隔離設定指南 ($0 Embed + Place ID)

> **適用版本**：`v0.5.0`（2027-01-01 最新修訂，已納入嚴格 CSP `frame-src` 白名單、全站 **`31,601` 筆**規模、Policy A+ 零第三方圖片熱連結、Tabelog `4,482` 筆、Google Maps URL 網域白名單匯入驗證、`pathToFileURL` CLI 守護與嚴禁 `!2d!3d` 座標直用之防錯規範）
>
> **核心原則**：前端底圖永久維持 **`MapLibre GL 6 + OpenFreeMap 3D + 日本國土地理院 (GSI)`**；透過 Google Maps Platform 中兩項 **No-Cost / Unlimited（$0 無次數上限）** 服務補強站內 360° 街景預覽與精準商家卡：
> 1. **`Maps Embed API`**：無限免費嵌入 `360° 街頭實景 (streetview)` 與 `官方商家卡 (place)`。
> 2. **`Places API (New) Text Search (IDs Only)`**：嚴格限定 `X-Goog-FieldMask: places.id`，無限免費批次取得並依 ToS §3.2.3 永久合法儲存 `googlePlaceId`。

---

## 一、安全雙金鑰隔離設定（強烈建議分離兩把 Key）

在 Google Cloud Console 建立兩個獨立 API Key，避免前端公開 Key 遭濫用來呼叫後端計費 API：

| 金鑰名稱 | 應用程式限制 | API 限制（嚴格白名單） | 設定位置 |
| :--- | :--- | :--- | :--- |
| **`JAPAN_MAP_FRONTEND_EMBED`** | **HTTP Referrers (Web sites)**：<br>• `https://japan-travel-map-guide.pages.dev/*`<br>• `https://imhahac.github.io/japan-travel-map-guide/*`<br>• `http://localhost:*/*`（開發用） | **僅勾選 `Maps Embed API`** | GitHub Repo **Variables** (`VITE_GOOGLE_MAPS_EMBED_KEY`) 或本機 `.env` |
| **`JAPAN_MAP_BACKEND_PLACES_ID`** | 無（或僅限本機 / CI IP） | **僅勾選 `Places API (New)`** | 本機 `.env` / GitHub **Secrets** (`GOOGLE_PLACES_ID_API_KEY`，**絕不寫入前端打包**) |

> 💡 **無金鑰自動降級與 Strict CSP 相容性**：
> - 若暫時尚未設定 `VITE_GOOGLE_MAPS_EMBED_KEY`，前端 [`SpotEmbedModal.jsx`](file:///workspaces/japan-travel-map-guide/src/components/SpotEmbedModal.jsx) 會自動優雅降級為免金鑰直接開啟 Google 360° 街景外部連結。
> - [`public/_headers`](file:///workspaces/japan-travel-map-guide/public/_headers) 之 Content Security Policy 已於 `frame-src` 明確放行 `https://www.google.com https://maps.google.com`，確保雙軌部署後街景 iframe 正常嵌入而不被 CSP 阻擋。

---

## 二、背景批次綁定 `googlePlaceId`

### 1. 標準無上限免費模式（`IDs Only`，$0）
嚴格只索取 `places.id` 並鎖定 `±150m` 矩形框 (`locationRestriction.rectangle`) 防止商場鄰店誤配：
```bash
GOOGLE_PLACES_ID_API_KEY="AIza..." node scripts/enrich_google_place_ids.js --categories=Tabelog名店,米其林餐廳,飯店 --limit=2000
```

### 2. 高價值獨立名店雙驗模式（`--verify-pro`，嚴控 5,000/月免費額度內）
針對 `Tabelog名店` (`4,482`) 與 `米其林餐廳` (`1,068`) 共約 `5,550` 間高單價餐廳，可使用 `--verify-pro` 加驗回傳 `displayName`（僅比對相似度後立即丟棄名稱、遵守 ToS 只儲存 `placeId`，建議分批執行並嚴控 5,000/月免費額度）：
```bash
GOOGLE_PLACES_ID_API_KEY="AIza..." node scripts/enrich_google_place_ids.js --verify-pro --categories=Tabelog名店,米其林餐廳 --limit=2500
```

### 3. 寫入前後端同步更新
```bash
npm run build
GAS_WEBHOOK_URL="..." WEBHOOK_SECRET="..." node scripts/sync_to_sheet.js --target=tabelog
```

---

## 三、Google Cloud 成本防護建議

1. 前往 **Google Cloud Console → Billing → Budgets & alerts**，設定 **$1** 每月預算警示通知。
2. 若僅啟用 `Maps Embed API` 與只使用預設 `--categories`（不開超出 5,000/月之 Pro），實際帳單金額均為 **$0.00**。
