# REST API 與 MCP（Model Context Protocol）串接指南

本專案提供 **\$0 免費** 的雙模式唯讀查詢介面，共用同一套純核心引擎 [`src/utils/core/travelApiCore.js`](file:///workspaces/japan-travel-map-guide/src/utils/core/travelApiCore.js)，涵蓋最新 **`29,986`** 處日本地標、**`988`** 座實體車站與 **`33`** 座台灣直飛日本機場。

---

## 一、遠端 REST API + Streamable HTTP MCP（Cloudflare Worker）

位於 [`workers/travel-api/`](file:///workspaces/japan-travel-map-guide/workers/travel-api/)，採用 **`api_grid` 迷你分片 + Isolate 記憶體快取 + `cf.cacheTtl`**，避開 Cloudflare Worker 免費版 `10ms` CPU 上限與 `caches.default` 子網域限制。

### 部署方式
1. 設定 GitHub Secrets：`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`。
2. 透過 [`.github/workflows/deploy_travel_api.yml`](file:///workspaces/japan-travel-map-guide/.github/workflows/deploy_travel_api.yml) 自動部署（或本機執行 `cd workers/travel-api && npx wrangler deploy`）。
3. 確認健康檢查：`GET https://<worker-url>/api/v1/health`、`GET https://<worker-url>/openapi.json`。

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

### 支援的 8 個 Tools 與 3 個 Resources
- Tools：`search_japan_spots`、`get_spot_detail`、`search_nearby_spots`、`score_living_circle`、`find_detour_supply`、`list_direct_flight_airports`、`check_taxfree_rules`、`plan_day_health_check`
- Resources：`japan-map://meta/summary`、`japan-map://airports/tw-direct`、`japan-map://taxfree/guide`

### 快速自我測試
```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize"}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' \
  '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"search_japan_spots","arguments":{"q":"新宿 晚上11點 還開 拉麵","limit":3}}}' \
  | node scripts/mcp_server.js
```
