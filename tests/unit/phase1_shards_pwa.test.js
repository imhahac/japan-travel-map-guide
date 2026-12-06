import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  ALL_SHARD_IDS,
  getShardIdForSpot,
  getShardsForFilter,
  getShardsForViewport
} from '../../src/utils/shards.js';
import { searchMapEntities } from '../../src/utils/search.js';

describe('Phase 1 Acceptance Tests: 8-Shard Data Architecture, search_lite & PWA', () => {
  const spots = JSON.parse(fs.readFileSync(path.resolve('src/data/spots.json'), 'utf8'));
  const metaPath = path.resolve('public/data/meta_index.json');
  const searchLitePath = path.resolve('public/data/search_lite.json');

  it('1. 全部 14,250 筆地標皆已歸戶至 47 都道府縣與 7 大區域，region/prefecture === "其他" 為 0 筆', () => {
    const otherRegion = spots.filter((s) => s.region === '其他');
    const otherPref = spots.filter((s) => s.prefecture === '其他');
    expect(otherRegion.length).toBe(0);
    expect(otherPref.length).toBe(0);
  });

  it('2. 8 個區域分片加總筆數必須 100% 等於 spots.json 總筆數（零遺漏、零重複）', () => {
    let totalInShards = 0;
    const seenIds = new Set();

    for (const shardId of ALL_SHARD_IDS) {
      const shardFile = path.resolve('public/data/shards', `${shardId}.json`);
      expect(fs.existsSync(shardFile), `分片檔案 ${shardId}.json 應存在`).toBe(true);
      const list = JSON.parse(fs.readFileSync(shardFile, 'utf8'));
      expect(list.length).toBeGreaterThan(0);
      totalInShards += list.length;
      for (const s of list) {
        expect(seenIds.has(s.id), `分片內不應有重複 ID: ${s.id}`).toBe(false);
        seenIds.add(s.id);
        expect(s.shard).toBe(shardId);
      }
    }

    expect(totalInShards).toBe(spots.length);
  });

  it('3. meta_index.json 體積應小於 150 KB 且統計數據與全量資料一致', () => {
    expect(fs.existsSync(metaPath)).toBe(true);
    const sizeKB = fs.statSync(metaPath).size / 1024;
    expect(sizeKB).toBeLessThan(150);

    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    expect(meta.totalSpots).toBe(spots.length);
    expect(meta.categoryCounts.all).toBe(spots.length);
    expect(meta.stations.length).toBeGreaterThan(300);
    // 確保車站清單已精簡，不含龐大 spotIds 陣列
    expect(meta.stations[0].spotIds).toBeUndefined();
  });

  it('4. 透過 search_lite.json 跨分片搜尋「那霸 東橫INN」應精準命中並回傳 kyushu_okinawa 分片代碼', () => {
    expect(fs.existsSync(searchLitePath)).toBe(true);
    const tuples = JSON.parse(fs.readFileSync(searchLitePath, 'utf8'));
    expect(tuples.length).toBe(spots.length);

    const hydrated = tuples.map((t) => ({
      id: t[0],
      name: t[1],
      nameJa: t[2] || t[1],
      brand: t[3],
      category: t[4],
      prefecture: t[5],
      nearestStation: t[6],
      walkMinutes: t[7],
      lat: t[8],
      lng: t[9],
      shard: t[10]
    }));

    const res = searchMapEntities('那霸 東橫INN', { spots: hydrated });
    expect(res.totalSpotMatches).toBeGreaterThanOrEqual(4);
    expect(res.spots.some((s) => s.id === 'toyoko-00055' && s.shard === 'kyushu_okinawa')).toBe(true);
  });

  it('5. getShardsForViewport 與 getShardsForFilter 應精準對應東京、大阪、沖繩分片', () => {
    expect(getShardIdForSpot({ prefecture: '東京都' })).toBe('tokyo');
    expect(getShardIdForSpot({ prefecture: '神奈川縣' })).toBe('kanto_other');
    expect(getShardIdForSpot({ prefecture: '沖繩縣' })).toBe('kyushu_okinawa');

    expect(getShardsForFilter({ region: '關東', prefecture: '全部都道府縣' })).toEqual(['tokyo', 'kanto_other']);
    expect(getShardsForFilter({ region: '關東', prefecture: '東京都' })).toEqual(['tokyo']);
    expect(getShardsForFilter({ region: '九州・沖繩', prefecture: '沖繩縣' })).toEqual(['kyushu_okinawa']);

    // 沖繩那霸視野僅需載入 kyushu_okinawa
    const okinawaShards = getShardsForViewport({ north: 26.3, south: 26.1, east: 127.8, west: 127.6 });
    expect(okinawaShards).toEqual(['kyushu_okinawa']);

    // 大阪市中心視野應包含 kinki
    const osakaShards = getShardsForViewport({ north: 34.75, south: 34.62, east: 135.58, west: 135.42 });
    expect(osakaShards).toContain('kinki');
  });

  it('6. PWA manifest 與 Service Worker 應使用相對路徑 ./ 且絕不快取第三方跨域圖磚', () => {
    const manifest = JSON.parse(fs.readFileSync(path.resolve('public/manifest.webmanifest'), 'utf8'));
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    expect(manifest.display).toBe('standalone');

    const swCode = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
    expect(swCode).toContain('url.origin !== self.location.origin');
    expect(swCode).toContain('./data/meta_index.json');
  });
});
