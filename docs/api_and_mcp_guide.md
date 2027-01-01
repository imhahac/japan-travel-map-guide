# REST API 與 MCP（Model Context Protocol）串接指南

本專案提供 **\$0 免費** 的雙模式唯讀查詢介面，共用同一套純核心引擎 [`src/utils/core/travelApiCore.js`](file:///workspaces/japan-travel-map-guide/src/utils/core/travelApiCore.js)（已強化 `bookingUrl` 安全過濾、`arguments: null` 防護與非字串 `rpc.method` HTTP 400 驗證），涵蓋最新 **`31,601`** 處日本地標（Policy A+ 零第三方圖片熱連結、`<=4` 位小數僅剩 `19` 筆地下街／機場特例）、**`998`** 座實體車站與 **`33`** 座台灣直飛日本機場。

---

## 一、遠端 REST API + Streamable HTTP MCP（Cloudflare Worker，已上線）

- **正式網址**：`https://japan-travel-map-api.imhahac.workers.dev`
- **健康檢查**：`GET https://japan-travel-map-api.imhahac.workers.dev/api/v1/health`
- **OpenAPI 規格**：`GET https://japan-travel-map-api.imhahac.workers.dev/openapi.json`
- **遠端 MCP 端點**：`POST https://japan-travel-map-api.imhahac.workers.dev/mcp`

位於 [`workers/travel-api/`](file:///workspaces/japan-travel-map-guide/workers/travel-api/)，採用 **`api_grid` 迷你分片（`789` 格，最大 `379.7 KB`）+ Isolate 記憶體快取 + `cf.cacheTtl`**，避開 Cloudflare Worker 免費版 `10ms` CPU 上限與 `caches.default` 子網域限制。
已內建安全與快取防護：長度常數時間 Bearer Token 比對、Cloudflare `[[ratelimits]]` 分散式限流綁定（`API_RATE_LIMITER`，每 IP 60 秒 60 次；無綁定環境自動降級為 Isolate 記憶體限流）、串流 UTF-8 **`32 KB`** Request Body 上限（超額回 `413`）、`X-Content-Type-Options: nosniff`、`Referrer-Policy: no-referrer`、唯讀 GET 端點 `Cache-Control: public, max-age=300, s-maxage=3600`、`X-Data-Version` 回應標頭與去敏 `500` 錯誤處理；`api_grid` 已同步輸出 `status`、`statusNote`、`features`、`region`、`googlePlaceId`。

### 自動部署與 CI 驗證方式
已設定 GitHub Secrets（`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`），推送至 `main` 且變更涵蓋 `workers/travel-api/**`、`src/utils/core/**`、`src/constants/taxFreeGuide.js` 或其傳遞依賴模組時，會自動執行 [`.github/workflows/deploy_travel_api.yml`](file:///workspaces/japan-travel-map-guide/.github/workflows/deploy_travel_api.yml)（依序跑 `npm ci` → `oxlint` → `travel_api_mcp` / `mcp_server_stdio` / `data_parity` Vitest → Wrangler 部署 → 部署後 `/api/v1/health` 冒煙檢查）。

### 遠端 HTTP MCP 串接範例（支援 Streamable HTTP 之客戶端）
```json
{
  "mcpServers": {
    "japan-travel-map-remote": {
      "url": "https://japan-travel-map-api.imhahac.workers.dev/mcp"
    }
  }
}
```

### REST 端點清單
- `GET /api/v1/health`
- `GET /api/v1/spots/search?q=新宿+晚上11點+還開+拉麵&limit=15`
- `GET /api/v1/spots/:id?lat=...&lng=...`
- `GET /api/v1/stations/search?q=新宿`
- `GET /api/v1/airports?tw=KHH&has_rail=true`
- `GET /api/v1/living-circle/score?lat=35.6896&lng=139.7004`
- `GET /api/v1/living-circle/detour?origin_lat=...&origin_lng=...&dest_lat=...&dest_lng=...&max_detour_m=250`
- `GET /api/v1/taxfree/check?brand=松本清`
- `POST /api/v1/query/parse`（Body: `{"q":"京都站 免稅 藥妝"}`）
- `POST /mcp`（JSON-RPC 2.0 Streamable HTTP）

---

## 二、本機 `stdio` MCP Server（免部署、立即可用）

直接執行 [`scripts/mcp_server.js`](file:///workspaces/japan-travel-map-guide/scripts/mcp_server.js)（零額外套件相依）。

### Claude Desktop / Cursor / Antigravity 設定範例

```json
{
  "mcpServers": {
    "japan-travel-map-guide": {
      "command": "node",
      "args": ["/workspaces/japan-travel-map-guide/scripts/mcp_server.js"]
    }
  }
}
```

### 支援的 10 個 Tools 與 3 個 Resources
- Tools：`search_japan_spots`、`get_spot_detail`、`search_nearby_spots`、`score_living_circle`、`find_detour_supply`、`list_direct_flight_airports`、`check_taxfree_rules`、`plan_day_health_check`、`parse_query`、`search_stations`
- Resources：`japan-map://meta/summary`、`japan-map://airports/tw-direct`、`japan-map://taxfree/guide`

### 快速自我測試
```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize"}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' \
  '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"search_japan_spots","arguments":{"q":"新宿 晚上11點 還開 拉麵","limit":3}}}' \
  | node scripts/mcp_server.js
```
