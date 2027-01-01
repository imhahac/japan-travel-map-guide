/**
 * 本機 stdio MCP Server（零外部套件相依，原生 Node.js ESM JSON-RPC 2.0）
 * 透過標準輸入／輸出接受 Claude Desktop、Cursor、Antigravity 等 AI 助理查詢日本在地生活圈。
 *
 * 啟動測試：
 *   echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | node scripts/mcp_server.js
 */

import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { fileURLToPath } from 'url';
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
} from '../src/utils/core/travelApiCore.js';
import {
  MCP_TOOLS_DEFS,
  MCP_RESOURCES_DEFS,
  MAX_ITINERARY_CHECK_SPOTS
} from '../src/utils/core/mcpSchema.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const SPOTS = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'src/data/spots.json'), 'utf8'));
const STATIONS = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'src/data/station_master.json'), 'utf8'));
const AIRPORTS = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'src/data/airports.json'), 'utf8'));
const META_PATH = path.join(REPO_ROOT, 'public/data/meta_index.json');
const META = fs.existsSync(META_PATH)
  ? JSON.parse(fs.readFileSync(META_PATH, 'utf8'))
  : { totalSpots: SPOTS.length, categoryCounts: {}, prefectureCategoryCounts: {} };

const SPOTS_BY_ID = new Map(SPOTS.map((s) => [s.id, s]));

function handleToolCall(name, rawArgs = {}) {
  const args = rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs) ? rawArgs : {};
  switch (name) {
    case 'search_japan_spots':
      return searchSpotsCore(SPOTS, { ...args, limit: Math.min(20, Number(args.limit) || 15) }, { stations: STATIONS });
    case 'get_spot_detail': {
      const found = SPOTS_BY_ID.get(args.id);
      return found ? { found: true, spot: getSpotDetailCore(found) } : { found: false, id: args.id };
    }
    case 'search_nearby_spots': {
      const lat = Number(args.lat);
      const lng = Number(args.lng);
      if (!isValidJapanCoord(lat, lng)) throw new Error('Invalid Japan coordinates');
      return searchSpotsCore(SPOTS, { lat, lng, radius_m: Number(args.radius_m) || 500, category: args.category, open_now: args.open_now, limit: Math.min(20, Number(args.limit) || 15) }, { stations: STATIONS });
    }
    case 'score_living_circle': {
      const lat = Number(args.lat);
      const lng = Number(args.lng);
      if (!isValidJapanCoord(lat, lng)) throw new Error('Invalid Japan coordinates');
      return scoreLivingCircleCore({ lat, lng }, SPOTS, STATIONS, AIRPORTS, { radiusMeters: Number(args.radius_m) || 800 });
    }
    case 'find_detour_supply': {
      const originLat = Number(args.origin_lat);
      const originLng = Number(args.origin_lng);
      const destLat = Number(args.dest_lat);
      const destLng = Number(args.dest_lng);
      if (!isValidJapanCoord(originLat, originLng) || !isValidJapanCoord(destLat, destLng)) {
        throw new Error('Invalid Japan coordinates');
      }
      return findDetourSupplyCore(
        { lat: originLat, lng: originLng },
        { lat: destLat, lng: destLng },
        SPOTS,
        Number(args.max_detour_m) || 250
      );
    }
    case 'list_direct_flight_airports':
      return listAirportsCore(AIRPORTS, { tw: args.tw || '', hasRail: typeof args.has_rail === 'boolean' ? args.has_rail : null, prefCategoryCounts: META.prefectureCategoryCounts || {} });
    case 'check_taxfree_rules':
      return checkTaxFreeRulesCore(args.brand || '');
    case 'plan_day_health_check':
      return planDayHealthCheckCore(
        Array.isArray(args.spots) ? args.spots.slice(0, MAX_ITINERARY_CHECK_SPOTS) : [],
        { tripStartDate: args.tripStartDate || '' }
      );
    case 'parse_query':
      return parseQueryCore(args.q || '', STATIONS);
    case 'search_stations':
      return searchStationsCore(STATIONS, args);
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let rpc;
  try {
    rpc = JSON.parse(trimmed);
  } catch {
    process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`);
    return;
  }
  const id = rpc.id ?? null;
  if (rpc.method === 'notifications/initialized') return;

  try {
    if (rpc.method === 'initialize') {
      process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result: { protocolVersion: '2025-03-26', capabilities: { tools: {}, resources: {} }, serverInfo: { name: 'japan-travel-map-guide-local', version: '1.0.0' } } })}\n`);
    } else if (rpc.method === 'tools/list') {
      process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result: { tools: MCP_TOOLS_DEFS } })}\n`);
    } else if (rpc.method === 'resources/list') {
      process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result: { resources: MCP_RESOURCES_DEFS } })}\n`);
    } else if (rpc.method === 'resources/read') {
      const uri = rpc.params?.uri || '';
      const payload = uri === 'japan-map://meta/summary'
        ? { totalSpots: META.totalSpots, categoryCounts: META.categoryCounts, stationCount: STATIONS.length }
        : uri === 'japan-map://airports/tw-direct'
          ? AIRPORTS
          : uri === 'japan-map://taxfree/guide'
            ? checkTaxFreeRulesCore('')
            : null;
      if (!payload) {
        process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32002, message: `Unknown resource: ${uri}` } })}\n`);
      } else {
        process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result: { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(payload) }] } })}\n`);
      }
    } else if (rpc.method === 'tools/call') {
      try {
        const data = handleToolCall(rpc.params?.name, rpc.params?.arguments || {});
        process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(data) }] } })}\n`);
      } catch (toolErr) {
        process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: toolErr?.message || 'Tool execution failed' }] } })}\n`);
      }
    } else {
      process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${rpc.method}` } })}\n`);
    }
  } catch (err) {
    process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32000, message: err?.message || 'Tool execution failed' } })}\n`);
  }
});
