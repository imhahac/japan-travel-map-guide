import { describe, it, expect, vi } from 'vitest';
import {
  isValidJapanCoord,
  searchSpotsCore,
  getSpotDetailCore,
  searchStationsCore,
  listAirportsCore,
  scoreLivingCircleCore,
  findDetourSupplyCore,
  checkTaxFreeRulesCore,
  planDayHealthCheckCore
} from '../../src/utils/core/travelApiCore.js';
import worker from '../../workers/travel-api/src/index.js';

const MOCK_STATIONS = [
  { name: '新宿站', nameJa: '新宿駅', prefecture: '東京都', region: '關東', line: 'JR山手線', lat: 35.6896, lng: 139.7006, count: 120 },
  { name: '東京站', nameJa: '東京駅', prefecture: '東京都', region: '關東', line: 'JR山手線', lat: 35.6812, lng: 139.7671, count: 150 }
];

const MOCK_AIRPORTS = [
  {
    code: 'NRT',
    name: '成田國際機場',
    nameJa: '成田国際空港',
    prefecture: '千葉縣',
    region: '關東',
    lat: 35.7647,
    lng: 140.3864,
    hasRail: true,
    isFeatured: true,
    twDepartures: ['TPE', 'KHH'],
    cityHubStations: ['東京站', '上野站', '新宿站'],
    recommendedStations: ['上野站'],
    transitSummary: 'Skyliner 36分'
  }
];

const MOCK_SPOTS = [
  {
    id: 'hotel-shinjuku-1',
    name: '東橫INN 新宿歌舞伎町',
    nameJa: '東横INN新宿歌舞伎町',
    category: '飯店',
    brand: '東橫 INN',
    prefecture: '東京都',
    nearestStation: '新宿站',
    walkMinutes: 5,
    lat: 35.694,
    lng: 139.704,
    address: '東京都新宿区歌舞伎町2-20-15',
    openingHours: '24小時'
  },
  {
    id: 'cvs-711-1',
    name: '7-Eleven 新宿東口',
    category: '便利商店',
    brand: '7-Eleven',
    prefecture: '東京都',
    nearestStation: '新宿站',
    walkMinutes: 2,
    lat: 35.6915,
    lng: 139.702,
    address: '東京都新宿区新宿3',
    openingHours: '24小時'
  },
  {
    id: 'ramen-1',
    name: '新宿拉麵名店',
    category: 'Tabelog名店',
    cuisine: '拉麵',
    prefecture: '東京都',
    nearestStation: '新宿站',
    walkMinutes: 4,
    lat: 35.6908,
    lng: 139.7015,
    address: '東京都新宿区西新宿1',
    openingHours: '11:00〜翌02:00'
  },
  {
    id: 'drug-1',
    name: '松本清 新宿東口店',
    category: '購物藥妝',
    brand: '松本清',
    subcategory: '藥妝店',
    prefecture: '東京都',
    nearestStation: '新宿站',
    walkMinutes: 2,
    lat: 35.6922,
    lng: 139.7028,
    address: '東京都新宿区新宿3-22-6',
    openingHours: '10:00〜22:30'
  }
];

describe('travelApiCore pure engine', () => {
  it('validates strict Japan coordinates', () => {
    expect(isValidJapanCoord(35.6896, 139.7006)).toBe(true);
    expect(isValidJapanCoord(25.033, 121.565)).toBe(false);
    expect(isValidJapanCoord(NaN, 139.7)).toBe(false);
  });

  it('searches spots with structured & natural-language queries', () => {
    const res = searchSpotsCore(MOCK_SPOTS, { q: '新宿 拉麵' }, { stations: MOCK_STATIONS, nowDate: new Date('2026-12-26T14:00:00Z') });
    expect(res.total).toBe(1);
    expect(res.results[0].id).toBe('ramen-1');
    expect(res.results[0].googleNavUrl).toContain('google.com/maps');
  });

  it('returns enriched spot detail including tax-free info', () => {
    const detail = getSpotDetailCore(MOCK_SPOTS[3]);
    expect(detail.id).toBe('drug-1');
    expect(detail.streetViewUrl).toContain('map_action=pano');
    expect(detail.taxFree).not.toBeNull();
  });

  it('searches stations and filters airports', () => {
    expect(searchStationsCore(MOCK_STATIONS, { q: '新宿' }).total).toBe(1);
    expect(listAirportsCore(MOCK_AIRPORTS, { tw: 'KHH', hasRail: true }).total).toBe(1);
    expect(listAirportsCore(MOCK_AIRPORTS, { tw: 'RMQ' }).total).toBe(0);
  });

  it('scores living circle and finds detour supply', () => {
    const score = scoreLivingCircleCore({ lat: 35.691, lng: 139.702 }, MOCK_SPOTS, MOCK_STATIONS, MOCK_AIRPORTS, { radiusMeters: 800 });
    expect(score.totalScore).toBeGreaterThan(0);
    expect(score.dimensions).toHaveLength(7);

    const detours = findDetourSupplyCore(
      { lat: 35.6896, lng: 139.7006 },
      { lat: 35.694, lng: 139.704 },
      MOCK_SPOTS,
      250
    );
    expect(detours.items.length).toBeGreaterThan(0);
  });

  it('checks 2026/11 tax-free rules and itinerary health', () => {
    const all = checkTaxFreeRulesCore('');
    expect(all.zeroFeeBrands.length).toBeGreaterThan(5);
    const hit = checkTaxFreeRulesCore('唐吉訶德');
    expect(hit.matched).toBe(true);
    expect(hit.rule.zeroFeeEligible).toBe(true);
    expect(hit.rule.name).toBeTruthy();

    const uniqlo = checkTaxFreeRulesCore('UNIQLO');
    expect(uniqlo.matched).toBe(true);
    expect(uniqlo.rule.zeroFeeEligible).toBe(false);
    expect(uniqlo.rule.feeValue).toBe(1);

    const health = planDayHealthCheckCore(MOCK_SPOTS.slice(0, 3), { tripStartDate: '2026-12-26' });
    expect(health.totalDistanceMeters).toBeGreaterThan(0);
    expect(health.walkMinutesEstimate).toBeGreaterThan(0);
    expect(health.hasTripStartDate).toBe(true);
  });
});

describe('Cloudflare Worker REST API & MCP Streamable HTTP', () => {
  function createMockFetch() {
    const meta = {
      generatedAt: '2026-12-26T00:00:00Z',
      totalSpots: MOCK_SPOTS.length,
      categoryCounts: { '飯店': 1, '便利商店': 1, 'Tabelog名店': 1, '購物藥妝': 1 },
      prefectureCategoryCounts: { '東京都': { '飯店': 1 } },
      stations: MOCK_STATIONS
    };
    const manifest = {
      v: 1,
      totalCells: 1,
      maxCellKB: 1.2,
      cells: [{ k: 'c_test', f: 'c_test.json', n: MOCK_SPOTS.length, b: [35.68, 139.69, 35.71, 139.72], p: ['東京都'] }]
    };
    return vi.fn(async (url) => {
      const u = String(url);
      if (u.endsWith('/version.json')) return new Response(JSON.stringify({ buildHash: 'test123' }), { status: 200 });
      if (u.endsWith('/data/meta_index.json')) return new Response(JSON.stringify(meta), { status: 200 });
      if (u.endsWith('/data/airports.json')) return new Response(JSON.stringify(MOCK_AIRPORTS), { status: 200 });
      if (u.endsWith('/data/api_grid/manifest.json')) return new Response(JSON.stringify(manifest), { status: 200 });
      if (u.endsWith('/data/api_grid/c_test.json')) return new Response(JSON.stringify(MOCK_SPOTS), { status: 200 });
      return new Response('Not Found', { status: 404 });
    });
  }

  it('handles CORS preflight including MCP headers', async () => {
    const res = await worker.fetch(new Request('https://api.example.com/mcp', { method: 'OPTIONS' }), {});
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('Mcp-Session-Id');
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('MCP-Protocol-Version');
  });

  it('serves /openapi.json, /api/v1/health, /api/v1/taxfree/check, /api/v1/airports', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = createMockFetch();
    try {
      const env = { DATA_BASE_URL: 'https://pages.example.com' };
      const oa = await worker.fetch(new Request('https://api.example.com/openapi.json'), env);
      expect(oa.status).toBe(200);
      expect(oa.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(oa.headers.get('Cache-Control')).toContain('public');
      expect((await oa.json()).openapi).toBe('3.1.0');

      const health = await worker.fetch(new Request('https://api.example.com/api/v1/health'), env);
      expect((await health.json()).ok).toBe(true);

      const tf = await worker.fetch(new Request('https://api.example.com/api/v1/taxfree/check?brand=UNIQLO'), env);
      const tfJson = await tf.json();
      expect(tfJson.rule.zeroFeeEligible).toBe(false);
      expect(tfJson.rule.feeValue).toBe(1);
      expect(tfJson.rule.name).toBe('UNIQLO / GU');

      const ap = await worker.fetch(new Request('https://api.example.com/api/v1/airports?tw=TPE'), env);
      expect((await ap.json()).total).toBe(1);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('enforces optional Bearer API_ACCESS_TOKEN (missing, wrong-len, same-len, valid)', async () => {
    const env = { API_ACCESS_TOKEN: 'secret-token' };
    const rMissing = await worker.fetch(new Request('https://api.example.com/api/v1/taxfree/check'), env);
    expect(rMissing.status).toBe(401);
    const rShort = await worker.fetch(new Request('https://api.example.com/api/v1/taxfree/check', { headers: { Authorization: 'Bearer x' } }), env);
    expect(rShort.status).toBe(401);
    const rWrong = await worker.fetch(new Request('https://api.example.com/api/v1/taxfree/check', { headers: { Authorization: 'Bearer secret-tokex' } }), env);
    expect(rWrong.status).toBe(401);
    const rValid = await worker.fetch(new Request('https://api.example.com/api/v1/taxfree/check', { headers: { Authorization: 'Bearer secret-token' } }), env);
    expect(rValid.status).toBe(200);
  });

  it('rejects out-of-Japan coords on /api/v1/living-circle/score', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = createMockFetch();
    try {
      const res = await worker.fetch(
        new Request('https://api.example.com/api/v1/living-circle/score?lat=25.03&lng=121.56'),
        { DATA_BASE_URL: 'https://pages.example.com' }
      );
      expect(res.status).toBe(400);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('handles MCP initialize, notifications/initialized, tools/list, resources/list, tools/call', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = createMockFetch();
    const env = { DATA_BASE_URL: 'https://pages.example.com' };
    const postMcp = (body) => worker.fetch(new Request('https://api.example.com/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }), env);
    try {
      const initRes = await postMcp({ jsonrpc: '2.0', id: 1, method: 'initialize' });
      expect((await initRes.json()).result.protocolVersion).toBe('2025-03-26');

      const notifRes = await postMcp({ jsonrpc: '2.0', method: 'notifications/initialized' });
      expect(notifRes.status).toBe(202);

      const toolsRes = await postMcp({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
      expect((await toolsRes.json()).result.tools).toHaveLength(10);

      const rscRes = await postMcp({ jsonrpc: '2.0', id: 3, method: 'resources/list' });
      expect((await rscRes.json()).result.resources).toHaveLength(3);

      const rscRead = await postMcp({ jsonrpc: '2.0', id: 31, method: 'resources/read', params: { uri: 'japan-map://taxfree/guide' } });
      expect(rscRead.status).toBe(200);
      expect((await rscRead.json()).result.contents[0].uri).toBe('japan-map://taxfree/guide');

      const rscUnknown = await postMcp({ jsonrpc: '2.0', id: 32, method: 'resources/read', params: { uri: 'japan-map://missing' } });
      expect(rscUnknown.status).toBe(404);
      expect((await rscUnknown.json()).error.code).toBe(-32002);

      const pqRes = await postMcp({ jsonrpc: '2.0', id: 33, method: 'tools/call', params: { name: 'parse_query', arguments: { q: '新宿 拉麵' } } });
      expect(JSON.parse((await pqRes.json()).result.content[0].text).isSmart).toBe(true);

      const stRes = await postMcp({ jsonrpc: '2.0', id: 34, method: 'tools/call', params: { name: 'search_stations', arguments: { q: '新宿' } } });
      expect(JSON.parse((await stRes.json()).result.content[0].text).total).toBe(1);

      const callRes = await postMcp({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'check_taxfree_rules', arguments: { brand: 'MUJI' } } });
      const callJson = await callRes.json();
      const parsedPayload = JSON.parse(callJson.result.content[0].text);
      expect(parsedPayload.matched).toBe(true);

      // Tool execution errors must return MCP isError: true rather than HTTP 500
      const errRes = await postMcp({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'score_living_circle', arguments: { lat: 25.03, lng: 121.56 } } });
      expect(errRes.status).toBe(200);
      const errJson = await errRes.json();
      expect(errJson.result.isError).toBe(true);

      // Oversized UTF-8 CJK body (< 32K chars, > 32KB bytes) must return 413
      const bigCjk = JSON.stringify({ jsonrpc: '2.0', id: 6, method: 'initialize', pad: 'あ'.repeat(12000) });
      expect(bigCjk.length).toBeLessThan(32768);
      const res413 = await worker.fetch(new Request('https://api.example.com/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: bigCjk
      }), env);
      expect(res413.status).toBe(413);

      // Malformed URL encoding in spot ID must return 400 (not 500 URIError)
      const res400 = await worker.fetch(new Request('https://api.example.com/api/v1/spots/%E0%A4%A'), env);
      expect(res400.status).toBe(400);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
