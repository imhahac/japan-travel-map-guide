/**
 * =========================================================================
 * HeartRails Express 免費鐵道車站補齊腳本 ($0 免費・零配額)
 * =========================================================================
 * 針對目前 `周邊生活圈`（未綁定實體車站）最密集之聚落，查詢官方
 * HeartRails Express API (`getStations?x=lng&y=lat`)，嚴格檢查：
 *   - 距離聚落中心 <= 2.5km
 *   - 都道府縣與座標一致（排除異地同名錯配）
 *   - 不與既有 `station_coords_master.json` 0m 重複（沿用 normalizeStationName）
 *
 * 用法：
 *   node scripts/expand_stations_heartrails.js [--limit=120]
 */

import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { calculateDistance } from './core/geo.js';
import { normalizeStationName, PRECISE_STATION_COORDS } from './core/station_anchors.js';
import { normalizePrefecture, normalizeRegion } from '../src/utils/search.js';

const SPOTS_PATH = path.resolve('src/data/spots.json');
const MASTER_PATH = path.resolve('src/data/station_coords_master.json');

function toTraditionalStationName(rawName = '') {
  const stem = String(rawName || '').trim().replace(/駅$/, '');
  if (!stem) return '';
  const mapped = stem
    .replace(/ヶ/g, '谷')
    .replace(/渋/g, '澀')
    .replace(/浅/g, '淺')
    .replace(/横/g, '橫')
    .replace(/広/g, '廣')
    .replace(/浜/g, '濱')
    .replace(/桜/g, '櫻')
    .replace(/沢/g, '澤')
    .replace(/辺/g, '邊')
    .replace(/恵/g, '惠')
    .replace(/栄/g, '榮')
    .replace(/黒/g, '黑')
    .replace(/亀/g, '龜')
    .replace(/蔵/g, '藏')
    .replace(/関/g, '關')
    .replace(/豊/g, '豐')
    .replace(/稲/g, '稻')
    .replace(/塩/g, '鹽')
    .replace(/滝/g, '瀧')
    .replace(/国/g, '國')
    .replace(/鉄/g, '鐵')
    .replace(/駅/g, '')
    .replace(/竜/g, '龍')
    .replace(/斉/g, '齊')
    .replace(/斎/g, '齋')
    .replace(/島/g, '島');
  return `${mapped}站`;
}

async function queryHeartRailsNearest(lng, lat) {
  const url = `https://express.heartrails.com/api/json?method=getStations&x=${lng.toFixed(5)}&y=${lat.toFixed(5)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data?.response?.station) ? data.response.station : [];
}

async function main() {
  const args = process.argv.slice(2);
  const limitArg = args.find((a) => a.startsWith('--limit='));
  const limit = limitArg ? parseInt(limitArg.split('=')[1], 10) : 120;

  const spots = JSON.parse(fs.readFileSync(SPOTS_PATH, 'utf8'));
  const master = JSON.parse(fs.readFileSync(MASTER_PATH, 'utf8'));

  // 統計既有座標集合以防 0m 重複
  const existingCoords = [
    ...Object.values(PRECISE_STATION_COORDS),
    ...Object.values(master)
  ].filter((s) => typeof s?.lat === 'number' && typeof s?.lng === 'number');

  const isDuplicateStation = (name, lat, lng) => {
    if (PRECISE_STATION_COORDS[name] || master[name]) return true;
    return existingCoords.some(
      (s) => Math.abs(s.lat - lat) < 0.0015 && Math.abs(s.lng - lng) < 0.0018 && calculateDistance(s.lat, s.lng, lat, lng) <= 120
    );
  };

  // 將未綁定地標依 ~2km 網格分群，優先處理未綁定最密集的區域
  const buckets = new Map();
  for (const s of spots) {
    if (s.nearestStation && s.nearestStation !== '周邊生活圈') continue;
    if (typeof s.lat !== 'number' || typeof s.lng !== 'number') continue;
    const key = `${Math.round(s.lat / 0.02)}:${Math.round(s.lng / 0.025)}`;
    let b = buckets.get(key);
    if (!b) {
      b = { latSum: 0, lngSum: 0, count: 0, pref: s.prefecture };
      buckets.set(key, b);
    }
    b.latSum += s.lat;
    b.lngSum += s.lng;
    b.count += 1;
  }

  const hotClusters = Array.from(buckets.values())
    .filter((b) => b.count >= 4)
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);

  console.log(`🚉 [HeartRails] 掃描最密集未綁定聚落前 ${hotClusters.length} 個（每個 >= 4 筆未綁定門市）...`);

  let added = 0;
  let checked = 0;
  for (const cluster of hotClusters) {
    checked += 1;
    const cLat = cluster.latSum / cluster.count;
    const cLng = cluster.lngSum / cluster.count;
    try {
      const list = await queryHeartRailsNearest(cLng, cLat);
      for (const st of list.slice(0, 2)) {
        const lat = Number(st.y);
        const lng = Number(st.x);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const dist = calculateDistance(cLat, cLng, lat, lng);
        if (dist > 2500) continue;

        const stPref = normalizePrefecture(st.prefecture || '', '', '', lat, lng);
        if (cluster.pref && stPref && cluster.pref !== stPref) continue;

        const tradName = normalizeStationName(toTraditionalStationName(st.name));
        if (!tradName || isDuplicateStation(tradName, lat, lng)) continue;

        master[tradName] = {
          name: tradName,
          nameJa: `${st.name}駅`,
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          prefecture: stPref,
          region: normalizeRegion('', stPref),
          line: st.line || 'JR / 私鐵',
          source: 'heartrails_express'
        };
        existingCoords.push(master[tradName]);
        added += 1;
      }
    } catch {
      // ignore transient API timeout
    }
    if (checked % 25 === 0) {
      console.log(`  進度 ${checked}/${hotClusters.length} → 已新增 ${added} 座實體車站`);
    }
    await new Promise((r) => setTimeout(r, 120));
  }

  if (added > 0) {
    fs.writeFileSync(MASTER_PATH, JSON.stringify(master, null, 2), 'utf8');
  }
  console.log(`✅ [HeartRails] 完成！共新增 ${added} 座高密度未綁定聚落實體車站 → station_coords_master.json 總計 ${Object.keys(master).length} 座`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
