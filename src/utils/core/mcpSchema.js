/**
 * MCP Tools / Resources 單一事實來源（供 Cloudflare Worker /mcp 與本機 stdio scripts/mcp_server.js 共用）
 */

export const MAX_ITINERARY_CHECK_SPOTS = 50;

export const MCP_TOOLS_DEFS = [
  {
    name: 'search_japan_spots',
    description: '依自然語言或結構化條件搜尋日本飯店、美食、Tabelog名店、米其林、購物藥妝與便利商店。',
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: '關鍵字或自然語言（例：新宿 晚上11點 還開 拉麵）' },
        category: { type: 'string' },
        brand: { type: 'string' },
        cuisine: { type: 'string' },
        prefecture: { type: 'string' },
        station: { type: 'string' },
        walk_max: { type: 'number' },
        open_now: { type: 'boolean' },
        lat: { type: 'number' },
        lng: { type: 'number' },
        radius_m: { type: 'number' },
        limit: { type: 'number', default: 15 }
      }
    }
  },
  {
    name: 'get_spot_detail',
    description: '取得單一地標完整詳情（營業時間、JST 即時營業狀態、電話、退稅規則與街景/導航連結）。',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string' },
        lat: { type: 'number' },
        lng: { type: 'number' }
      }
    }
  },
  {
    name: 'search_nearby_spots',
    description: '以 GPS 座標搜尋半徑內最近的超商、藥妝、宵夜或名店。',
    inputSchema: {
      type: 'object',
      required: ['lat', 'lng'],
      properties: {
        lat: { type: 'number' },
        lng: { type: 'number' },
        radius_m: { type: 'number', default: 500 },
        category: { type: 'string' },
        open_now: { type: 'boolean' },
        limit: { type: 'number', default: 15 }
      }
    }
  },
  {
    name: 'score_living_circle',
    description: '計算座標周邊 7 維度生活圈便利度雷達評分（超商18/藥妝18/機場18/宵夜14/免稅14/雨天10/早餐8）。',
    inputSchema: {
      type: 'object',
      required: ['lat', 'lng'],
      properties: {
        lat: { type: 'number' },
        lng: { type: 'number' },
        radius_m: { type: 'number', default: 800 }
      }
    }
  },
  {
    name: 'find_detour_supply',
    description: '計算從目前位置回目標飯店沿途繞路 <= 250m 的最順路超商、藥妝與宵夜。',
    inputSchema: {
      type: 'object',
      required: ['origin_lat', 'origin_lng', 'dest_lat', 'dest_lng'],
      properties: {
        origin_lat: { type: 'number' },
        origin_lng: { type: 'number' },
        dest_lat: { type: 'number' },
        dest_lng: { type: 'number' },
        max_detour_m: { type: 'number', default: 250 }
      }
    }
  },
  {
    name: 'list_direct_flight_airports',
    description: '查詢台灣直飛日本 33 座機場航點、出發機場與進市區接駁。',
    inputSchema: {
      type: 'object',
      properties: {
        tw: { type: 'string', description: 'ALL | TPE | TSA | RMQ | KHH' },
        has_rail: { type: 'boolean' }
      }
    }
  },
  {
    name: 'check_taxfree_rules',
    description: '查詢 2026/11 日本新制退稅系統、手續費與 0% 免手續費友善品牌清單。',
    inputSchema: {
      type: 'object',
      properties: {
        brand: { type: 'string' }
      }
    }
  },
  {
    name: 'plan_day_health_check',
    description: '檢查多站點行程總移動距離、步行估算、折返省距離與選填出發日公休/祝日風險（最多 50 站）。',
    inputSchema: {
      type: 'object',
      required: ['spots'],
      properties: {
        tripStartDate: { type: 'string', description: 'YYYY-MM-DD（選填）' },
        spots: { type: 'array', maxItems: MAX_ITINERARY_CHECK_SPOTS, items: { type: 'object' } }
      }
    }
  },
  {
    name: 'parse_query',
    description: '將自然語言旅遊查詢拆解為結構化意圖（車站、縣市、分類、品牌、料理、步行分鐘、營業中與標籤）。',
    inputSchema: {
      type: 'object',
      required: ['q'],
      properties: {
        q: { type: 'string', description: '例：新宿站 步行5分 晚上還開 拉麵' }
      }
    }
  },
  {
    name: 'search_stations',
    description: '搜尋日本 988 座已驗證實體鐵道車站（支援中文／日文站名與都道府縣過濾）。',
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: '車站名稱關鍵字' },
        prefecture: { type: 'string' },
        limit: { type: 'number', default: 20 }
      }
    }
  }
];

export const MCP_RESOURCES_DEFS = [
  { uri: 'japan-map://meta/summary', name: '全站地標收錄統計', mimeType: 'application/json' },
  { uri: 'japan-map://airports/tw-direct', name: '台灣直飛日本 33 機場索引', mimeType: 'application/json' },
  { uri: 'japan-map://taxfree/guide', name: '2026/11 新制退稅指南', mimeType: 'application/json' }
];
