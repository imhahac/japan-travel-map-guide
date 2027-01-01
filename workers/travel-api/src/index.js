/**
 * Japan Travel Map Guide — Cloudflare Worker REST API + MCP Streamable HTTP Server
 * - 零月費架構：透過 Isolate 記憶體 Map + fetch({ cf: { cacheTtl: 3600 } }) 讀取 Pages 同源迷你分片 (api_grid)
 * - 100% 唯讀，支援 IP 限流（優先使用 [[ratelimits]] binding，輔以單節點記憶體防護）
 * - 與本機 scripts/mcp_server.js 共用完全相同之 src/utils/core/travelApiCore.js 純邏輯
 */

import {
  isValidJapanCoord,
  searchSpotsCore,
  getSpotDetailCore,
  searchStationsCore,
  listAirportsCore,
  scoreLivingCircleCore,
  findDetourSupplyCore,
  checkTaxFreeRulesCore,
  parseQueryCore,
  planDayHealthCheckCore
} from '../../../src/utils/core/travelApiCore.js';

import {
  MCP_TOOLS_DEFS,
  MCP_RESOURCES_DEFS,
  MAX_ITINERARY_CHECK_SPOTS
} from '../../../src/utils/core/mcpSchema.js';

export { MCP_TOOLS_DEFS, MCP_RESOURCES_DEFS };

const ISOLATE_CACHE = new Map();
const MAX_CACHE_ENTRIES = 80;
const IP_BUCKETS = new Map();
const MAX_IP_BUCKETS = 5000;
const MAX_REQUEST_BODY_BYTES = 32 * 1024;
const VERSION_CHECK_INTERVAL_MS = 5 * 60 * 1000;
let lastBuildHash = '';
let lastVersionCheckMs = 0;

function timingSafeEqualStr(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  const maxLen = Math.max(sa.length, sb.length);
  let diff = sa.length ^ sb.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (sa.charCodeAt(i) || 0) ^ (sb.charCodeAt(i) || 0);
  }
  return diff === 0;
}

async function readJsonBodyBounded(request, maxBytes = MAX_REQUEST_BODY_BYTES) {
  const contentLen = Number(request.headers.get('Content-Length') || 0);
  if (Number.isFinite(contentLen) && contentLen > maxBytes) {
    return { ok: false, tooLarge: true, data: null };
  }
  if (!request.body) {
    return { ok: true, tooLarge: false, data: {} };
  }
  const reader = request.body.getReader();
  const chunks = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false, tooLarge: true, data: null };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, tooLarge: false, data: null };
  }
  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  const text = new TextDecoder().decode(merged);
  try {
    return { ok: true, tooLarge: false, data: text ? JSON.parse(text) : {} };
  } catch {
    return { ok: false, tooLarge: false, data: null };
  }
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Accept, Mcp-Session-Id, MCP-Protocol-Version',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id, X-Data-Version',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer'
};

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Data-Version': lastBuildHash || 'unknown',
      ...CORS_HEADERS,
      ...extraHeaders
    }
  });
}

async function fetchJsonCached(url, ttlSeconds = 3600) {
  const now = Date.now();
  const cached = ISOLATE_CACHE.get(url);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }
  const res = await fetch(url, {
    cf: { cacheTtl: ttlSeconds, cacheEverything: true },
    headers: { Accept: 'application/json' }
  });
  if (!res.ok) {
    throw new Error(`Upstream HTTP ${res.status} for ${url}`);
  }
  const data = await res.json();
  if (ISOLATE_CACHE.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ISOLATE_CACHE.keys().next().value;
    if (oldestKey !== undefined) ISOLATE_CACHE.delete(oldestKey);
  }
  ISOLATE_CACHE.set(url, { data, expiresAt: now + ttlSeconds * 1000 });
  return data;
}

async function ensureFreshCache(env) {
  const baseUrl = (env.DATA_BASE_URL || 'https://japan-travel-map-guide.pages.dev').replace(/\/$/, '');
  const now = Date.now();
  if (now - lastVersionCheckMs < VERSION_CHECK_INTERVAL_MS) return;
  lastVersionCheckMs = now;
  try {
    const res = await fetch(`${baseUrl}/version.json`, { cf: { cacheTtl: 300 } });
    if (res.ok) {
      const v = await res.json();
      if (v?.buildHash && v.buildHash !== lastBuildHash) {
        lastBuildHash = v.buildHash;
        ISOLATE_CACHE.clear();
      }
    }
  } catch {
    // keep existing cache if version endpoint transiently unavailable
  }
}

async function loadGridCellsForQuery(env, { lat, lng, radiusM = 2000, prefecture = '', maxCells = 8 }) {
  const baseUrl = (env.DATA_BASE_URL || 'https://japan-travel-map-guide.pages.dev').replace(/\/$/, '');
  const manifest = await fetchJsonCached(`${baseUrl}/data/api_grid/manifest.json`, 3600);
  const cells = manifest?.cells || [];

  let matched = [];
  if (isValidJapanCoord(lat, lng)) {
    const latDelta = Math.max(0.02, radiusM / 111000);
    const lngDelta = Math.max(0.02, radiusM / (111000 * Math.cos((lat * Math.PI) / 180)));
    const qMinLat = lat - latDelta;
    const qMaxLat = lat + latDelta;
    const qMinLng = lng - lngDelta;
    const qMaxLng = lng + lngDelta;
    matched = cells
      .filter((c) => !(c.b[2] < qMinLat || c.b[0] > qMaxLat || c.b[3] < qMinLng || c.b[1] > qMaxLng))
      .sort((a, b) => {
        const aLat = (a.b[0] + a.b[2]) / 2;
        const aLng = (a.b[1] + a.b[3]) / 2;
        const bLat = (b.b[0] + b.b[2]) / 2;
        const bLng = (b.b[1] + b.b[3]) / 2;
        return ((aLat - lat) ** 2 + (aLng - lng) ** 2) - ((bLat - lat) ** 2 + (bLng - lng) ** 2);
      });
  } else if (prefecture) {
    matched = cells.filter((c) => Array.isArray(c.p) && c.p.includes(prefecture));
  } else {
    // 預設取地標最密集之核心網格（避免超過 10ms CPU 上限）
    matched = [...cells].sort((a, b) => (b.n || 0) - (a.n || 0));
  }

  const chosen = matched.slice(0, maxCells);
  const lists = await Promise.all(
    chosen.map((c) => fetchJsonCached(`${baseUrl}/data/api_grid/${c.f}`, 3600).catch(() => []))
  );
  return lists.flat();
}

async function checkRateLimit(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (env.API_RATE_LIMITER && typeof env.API_RATE_LIMITER.limit === 'function') {
    const { success } = await env.API_RATE_LIMITER.limit({ key: ip });
    return success;
  }
  const now = Date.now();
  const windowMs = 60000;
  let bucket = IP_BUCKETS.get(ip);
  if (!bucket || now - bucket.start > windowMs) {
    bucket = { start: now, count: 0 };
    if (IP_BUCKETS.size >= MAX_IP_BUCKETS) {
      // 先清除已過期視窗，再以 FIFO 淘汰最舊紀錄（避免一次清空讓攻擊者重置額度）
      for (const [k, v] of IP_BUCKETS.entries()) {
        if (now - v.start > windowMs) IP_BUCKETS.delete(k);
        if (IP_BUCKETS.size < MAX_IP_BUCKETS) break;
      }
      if (IP_BUCKETS.size >= MAX_IP_BUCKETS) {
        const oldestKey = IP_BUCKETS.keys().next().value;
        if (oldestKey !== undefined) IP_BUCKETS.delete(oldestKey);
      }
    }
    IP_BUCKETS.set(ip, bucket);
  }
  bucket.count += 1;
  return bucket.count <= 60;
}

function buildOpenApiSpec(origin) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Japan Travel Map Guide API',
      version: '1.0.0',
      description: '台灣旅客專用日本在地生活圈查詢 API（支援自然語言拆解、JST 即時營業狀態、7維生活圈雷達、順路補給與 2026/11 退稅規則）。'
    },
    servers: [{ url: origin }],
    paths: {
      '/api/v1/health': { get: { summary: '服務與資料版本健康檢查' } },
      '/api/v1/spots/search': { get: { summary: '多條件與自然語言地標搜尋' } },
      '/api/v1/spots/{id}': { get: { summary: '單一地標完整詳情' } },
      '/api/v1/stations/search': { get: { summary: '搜尋日本實體車站' } },
      '/api/v1/airports': { get: { summary: '台灣直飛日本 33 座機場與接駁資訊' } },
      '/api/v1/living-circle/score': { get: { summary: '7 維度生活圈便利度雷達評分' } },
      '/api/v1/living-circle/detour': { get: { summary: '回飯店順路補給（繞路 <= 250m）' } },
      '/api/v1/taxfree/check': { get: { summary: '2026/11 新制退稅手續費查詢' } },
      '/api/v1/query/parse': { post: { summary: '自然語言旅遊意圖解析' } },
      '/mcp': { post: { summary: 'MCP Streamable HTTP JSON-RPC 2.0 端點' } }
    }
  };
}

async function executeMcpTool(name, rawArgs = {}, ctx) {
  const args = rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs) ? rawArgs : {};
  const { meta, airports, loadSpots } = ctx;
  const stations = meta.stations || [];

  switch (name) {
    case 'search_japan_spots': {
      const parsed = args.q ? parseQueryCore(args.q, stations) : null;
      const lat = Number(args.lat);
      const lng = Number(args.lng);
      const st = parsed?.station;
      const spots = await loadSpots({
        lat: isValidJapanCoord(lat, lng) ? lat : st?.lat,
        lng: isValidJapanCoord(lat, lng) ? lng : st?.lng,
        radiusM: Number(args.radius_m) || 2500,
        prefecture: args.prefecture || parsed?.prefecture || ''
      });
      return searchSpotsCore(spots, { ...args, limit: Math.min(20, Number(args.limit) || 15) }, { stations });
    }
    case 'search_nearby_spots': {
      const lat = Number(args.lat);
      const lng = Number(args.lng);
      if (!isValidJapanCoord(lat, lng)) throw new Error('Invalid Japan coordinates');
      const radiusM = Math.min(5000, Math.max(50, Number(args.radius_m) || 500));
      const spots = await loadSpots({ lat, lng, radiusM });
      return searchSpotsCore(spots, { lat, lng, radius_m: radiusM, category: args.category, open_now: args.open_now, limit: Math.min(20, Number(args.limit) || 15) }, { stations });
    }
    case 'get_spot_detail': {
      const lat = Number(args.lat);
      const lng = Number(args.lng);
      const spots = await loadSpots({ lat: isValidJapanCoord(lat, lng) ? lat : null, lng: isValidJapanCoord(lat, lng) ? lng : null, radiusM: 2000 });
      const found = spots.find((s) => s.id === args.id);
      if (!found) return { found: false, id: args.id };
      return { found: true, spot: getSpotDetailCore(found) };
    }
    case 'score_living_circle': {
      const lat = Number(args.lat);
      const lng = Number(args.lng);
      if (!isValidJapanCoord(lat, lng)) throw new Error('Invalid Japan coordinates');
      const spots = await loadSpots({ lat, lng, radiusM: 1200 });
      return scoreLivingCircleCore({ lat, lng }, spots, stations, airports, { radiusMeters: Number(args.radius_m) || 800 });
    }
    case 'find_detour_supply': {
      const origin = { lat: Number(args.origin_lat), lng: Number(args.origin_lng) };
      const dest = { lat: Number(args.dest_lat), lng: Number(args.dest_lng) };
      if (!isValidJapanCoord(origin.lat, origin.lng) || !isValidJapanCoord(dest.lat, dest.lng)) {
        throw new Error('Invalid Japan coordinates');
      }
      const midLat = (origin.lat + dest.lat) / 2;
      const midLng = (origin.lng + dest.lng) / 2;
      const spots = await loadSpots({ lat: midLat, lng: midLng, radiusM: 3000 });
      return findDetourSupplyCore(origin, dest, spots, Number(args.max_detour_m) || 250);
    }
    case 'list_direct_flight_airports':
      return listAirportsCore(airports, { tw: args.tw || '', hasRail: typeof args.has_rail === 'boolean' ? args.has_rail : null, prefCategoryCounts: meta.prefectureCategoryCounts || {} });
    case 'check_taxfree_rules':
      return checkTaxFreeRulesCore(args.brand || '');
    case 'plan_day_health_check':
      return planDayHealthCheckCore(
        Array.isArray(args.spots) ? args.spots.slice(0, MAX_ITINERARY_CHECK_SPOTS) : [],
        { tripStartDate: args.tripStartDate || '' }
      );
    case 'parse_query':
      return parseQueryCore(args.q || '', stations);
    case 'search_stations':
      return searchStationsCore(stations, {
        q: args.q || '',
        prefecture: args.prefecture || '',
        limit: args.limit || 20
      });
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

export default {
  async fetch(request, env = {}) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (env.API_ACCESS_TOKEN) {
      const auth = request.headers.get('Authorization') || '';
      if (!timingSafeEqualStr(auth, `Bearer ${env.API_ACCESS_TOKEN}`)) {
        return jsonResponse({ error: 'Unauthorized' }, 401);
      }
    }

    const allowed = await checkRateLimit(request, env);
    if (!allowed) {
      return jsonResponse({ error: 'Rate limit exceeded (60 requests/min)' }, 429);
    }

    const url = new URL(request.url);
    const pathname = url.pathname;
    const baseUrl = (env.DATA_BASE_URL || 'https://japan-travel-map-guide.pages.dev').replace(/\/$/, '');
    const cacheTtl = Math.max(60, Number(env.CACHE_TTL_SECONDS) || 3600);

    try {
      await ensureFreshCache(env);

      if (pathname === '/openapi.json') {
        return jsonResponse(buildOpenApiSpec(url.origin), 200, { 'Cache-Control': 'public, max-age=300, s-maxage=3600' });
      }

      if (pathname === '/api/v1/health') {
        const meta = await fetchJsonCached(`${baseUrl}/data/meta_index.json`, cacheTtl);
        return jsonResponse({
          ok: true,
          version: lastBuildHash || meta.generatedAt,
          totalSpots: meta.totalSpots,
          stationCount: meta.stations?.length || 0,
          categoryCounts: meta.categoryCounts
        });
      }

      if (pathname === '/api/v1/taxfree/check') {
        const brand = url.searchParams.get('brand') || url.searchParams.get('q') || '';
        return jsonResponse(checkTaxFreeRulesCore(brand), 200, { 'Cache-Control': 'public, max-age=300, s-maxage=3600' });
      }

      if (pathname === '/api/v1/query/parse' && request.method === 'POST') {
        const parsedBody = await readJsonBodyBounded(request);
        if (parsedBody.tooLarge) return jsonResponse({ error: 'Payload too large (max 32KB)' }, 413);
        if (!parsedBody.ok) return jsonResponse({ error: 'Invalid JSON body' }, 400);
        const meta = await fetchJsonCached(`${baseUrl}/data/meta_index.json`, cacheTtl);
        return jsonResponse(parseQueryCore(parsedBody.data?.q || '', meta.stations || []));
      }

      if (pathname === '/api/v1/stations/search') {
        const meta = await fetchJsonCached(`${baseUrl}/data/meta_index.json`, cacheTtl);
        return jsonResponse(searchStationsCore(meta.stations || [], {
          q: url.searchParams.get('q') || '',
          prefecture: url.searchParams.get('prefecture') || '',
          limit: url.searchParams.get('limit') || 20
        }));
      }

      if (pathname === '/api/v1/airports') {
        const meta = await fetchJsonCached(`${baseUrl}/data/meta_index.json`, cacheTtl);
        const airports = await fetchJsonCached(env.AIRPORTS_URL || `${baseUrl}/data/airports.json`, cacheTtl).catch(() => []);
        const hrParam = url.searchParams.get('has_rail');
        const hasRail = hrParam === 'true' ? true : hrParam === 'false' ? false : null;
        return jsonResponse(
          listAirportsCore(airports, { tw: url.searchParams.get('tw') || '', hasRail, prefCategoryCounts: meta.prefectureCategoryCounts || {} }),
          200,
          { 'Cache-Control': 'public, max-age=300, s-maxage=3600' }
        );
      }

      if (pathname === '/api/v1/spots/search') {
        const meta = await fetchJsonCached(`${baseUrl}/data/meta_index.json`, cacheTtl);
        const params = Object.fromEntries(url.searchParams.entries());
        const parsed = params.q ? parseQueryCore(params.q, meta.stations || []) : null;
        const lat = Number(params.lat);
        const lng = Number(params.lng);
        const spots = await loadGridCellsForQuery(env, {
          lat: isValidJapanCoord(lat, lng) ? lat : parsed?.station?.lat,
          lng: isValidJapanCoord(lat, lng) ? lng : parsed?.station?.lng,
          radiusM: Number(params.radius_m) || 2500,
          prefecture: params.prefecture || parsed?.prefecture || ''
        });
        return jsonResponse(searchSpotsCore(spots, params, { stations: meta.stations || [] }));
      }

      if (pathname.startsWith('/api/v1/spots/')) {
        let spotId;
        try {
          spotId = decodeURIComponent(pathname.slice('/api/v1/spots/'.length));
        } catch {
          return jsonResponse({ error: 'Malformed spot ID encoding' }, 400);
        }
        const lat = Number(url.searchParams.get('lat'));
        const lng = Number(url.searchParams.get('lng'));
        const spots = await loadGridCellsForQuery(env, { lat, lng, radiusM: 2500 });
        const found = spots.find((s) => s.id === spotId);
        if (!found) {
          return jsonResponse({
            error: 'Spot not found in requested grid',
            hint: 'Provide lat & lng query parameters or query /api/v1/spots/search'
          }, 404);
        }
        return jsonResponse(getSpotDetailCore(found));
      }

      if (pathname === '/api/v1/living-circle/score') {
        const lat = Number(url.searchParams.get('lat'));
        const lng = Number(url.searchParams.get('lng'));
        if (!isValidJapanCoord(lat, lng)) return jsonResponse({ error: 'Invalid lat/lng inside Japan' }, 400);
        const meta = await fetchJsonCached(`${baseUrl}/data/meta_index.json`, cacheTtl);
        const airports = await fetchJsonCached(env.AIRPORTS_URL || `${baseUrl}/data/airports.json`, cacheTtl).catch(() => []);
        const spots = await loadGridCellsForQuery(env, { lat, lng, radiusM: 1200 });
        return jsonResponse(scoreLivingCircleCore({ lat, lng }, spots, meta.stations || [], airports, { radiusMeters: Number(url.searchParams.get('radius_m')) || 800 }));
      }

      if (pathname === '/api/v1/living-circle/detour') {
        const origin = { lat: Number(url.searchParams.get('origin_lat')), lng: Number(url.searchParams.get('origin_lng')) };
        const dest = { lat: Number(url.searchParams.get('dest_lat')), lng: Number(url.searchParams.get('dest_lng')) };
        if (!isValidJapanCoord(origin.lat, origin.lng) || !isValidJapanCoord(dest.lat, dest.lng)) {
          return jsonResponse({ error: 'Invalid origin/dest coordinates inside Japan' }, 400);
        }
        const spots = await loadGridCellsForQuery(env, { lat: (origin.lat + dest.lat) / 2, lng: (origin.lng + dest.lng) / 2, radiusM: 3000 });
        return jsonResponse(findDetourSupplyCore(origin, dest, spots, url.searchParams.get('max_detour_m') || 250));
      }

      // Streamable HTTP MCP JSON-RPC 2.0 endpoint
      if (pathname === '/mcp' && request.method === 'POST') {
        const parsedRpc = await readJsonBodyBounded(request);
        if (parsedRpc.tooLarge) {
          return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Payload too large (max 32KB)' } }, 413);
        }
        const rpc = parsedRpc.ok ? parsedRpc.data : null;
        if (!rpc || rpc.jsonrpc !== '2.0') {
          return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid JSON-RPC request' } }, 400);
        }
        const id = rpc.id ?? null;

        const rpcMethod = typeof rpc.method === 'string' ? rpc.method : '';
        if (!rpcMethod) {
          return jsonResponse({ jsonrpc: '2.0', id, error: { code: -32600, message: 'Invalid JSON-RPC method' } }, 400);
        }
        if (rpcMethod === 'notifications/initialized' || rpcMethod.startsWith('notifications/')) {
          return new Response(null, { status: 202, headers: CORS_HEADERS });
        }

        if (rpc.method === 'initialize') {
          return jsonResponse({
            jsonrpc: '2.0',
            id,
            result: {
              protocolVersion: '2025-03-26',
              capabilities: { tools: {}, resources: {} },
              serverInfo: { name: 'japan-travel-map-guide', version: '1.0.0' }
            }
          });
        }
        if (rpc.method === 'tools/list') {
          return jsonResponse({ jsonrpc: '2.0', id, result: { tools: MCP_TOOLS_DEFS } });
        }
        if (rpc.method === 'resources/list') {
          return jsonResponse({
            jsonrpc: '2.0',
            id,
            result: { resources: MCP_RESOURCES_DEFS }
          });
        }
        if (rpc.method === 'resources/read') {
          const uri = rpc.params?.uri || '';
          const meta = await fetchJsonCached(`${baseUrl}/data/meta_index.json`, cacheTtl);
          if (uri === 'japan-map://meta/summary') {
            return jsonResponse({ jsonrpc: '2.0', id, result: { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify({ totalSpots: meta.totalSpots, categoryCounts: meta.categoryCounts, stationCount: meta.stations?.length || 0 }) }] } });
          }
          if (uri === 'japan-map://airports/tw-direct') {
            const airports = await fetchJsonCached(env.AIRPORTS_URL || `${baseUrl}/data/airports.json`, cacheTtl).catch(() => []);
            return jsonResponse({ jsonrpc: '2.0', id, result: { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(airports) }] } });
          }
          if (uri === 'japan-map://taxfree/guide') {
            return jsonResponse({ jsonrpc: '2.0', id, result: { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(checkTaxFreeRulesCore('')) }] } });
          }
          return jsonResponse({ jsonrpc: '2.0', id, error: { code: -32002, message: `Unknown resource: ${uri}` } }, 404);
        }
        if (rpc.method === 'tools/call') {
          const meta = await fetchJsonCached(`${baseUrl}/data/meta_index.json`, cacheTtl);
          const airports = await fetchJsonCached(env.AIRPORTS_URL || `${baseUrl}/data/airports.json`, cacheTtl).catch(() => []);
          try {
            const data = await executeMcpTool(rpc.params?.name, rpc.params?.arguments || {}, {
              meta,
              airports,
              loadSpots: (opts) => loadGridCellsForQuery(env, opts)
            });
            return jsonResponse({
              jsonrpc: '2.0',
              id,
              result: { content: [{ type: 'text', text: JSON.stringify(data) }] }
            });
          } catch (toolErr) {
            return jsonResponse({
              jsonrpc: '2.0',
              id,
              result: { isError: true, content: [{ type: 'text', text: toolErr?.message || 'Tool execution failed' }] }
            });
          }
        }
        return jsonResponse({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${rpc.method}` } }, 404);
      }

      return jsonResponse({ error: 'Not Found', docs: '/openapi.json', mcp: '/mcp' }, 404);
    } catch (err) {
      console.error('[travel-api]', err?.message || err);
      return jsonResponse({ error: 'Internal Server Error' }, 500);
    }
  }
};
