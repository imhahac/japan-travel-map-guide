/**
 * 台灣直飛日本航點城市缺口一鍵健檢工具
 * 用法：npm run audit:direct-flights
 */
import fs from 'fs';
import path from 'path';
import { normalizePrefecture } from '../src/utils/search.js';
import { calculateDistance } from '../src/utils/geo.js';

const airports = JSON.parse(fs.readFileSync(path.resolve('src/data/airports.json'), 'utf8'));
const spots = JSON.parse(fs.readFileSync(path.resolve('src/data/spots.json'), 'utf8'));
const stations = JSON.parse(fs.readFileSync(path.resolve('src/data/station_master.json'), 'utf8'));
const pending = fs.existsSync(path.resolve('src/data/tabelog_pending.json'))
  ? JSON.parse(fs.readFileSync(path.resolve('src/data/tabelog_pending.json'), 'utf8'))
  : [];
const cache = fs.existsSync(path.resolve('src/data/tabelog_geocode_cache.json'))
  ? JSON.parse(fs.readFileSync(path.resolve('src/data/tabelog_geocode_cache.json'), 'utf8'))
  : {};

const statsByPref = {};
for (const s of spots) {
  const p = s.prefecture || '未知';
  if (!statsByPref[p]) {
    statsByPref[p] = { total: 0, linked: 0, hotel: 0, food: 0, tabelog: 0, shop: 0, cvs: 0 };
  }
  const st = statsByPref[p];
  st.total++;
  if (s.nearestStation && s.nearestStation !== '周邊生活圈') st.linked++;
  if (s.category === '飯店') st.hotel++;
  else if (s.category === '美食餐廳') st.food++;
  else if (s.category === 'Tabelog名店') st.tabelog++;
  else if (s.category === '購物藥妝') st.shop++;
  else if (s.category === '便利商店') st.cvs++;
}

const stCountByPref = {};
for (const st of stations) {
  stCountByPref[st.prefecture] = (stCountByPref[st.prefecture] || 0) + 1;
}

const untriedByPref = {};
for (const r of pending) {
  if (cache[r.tabelogId]?.failed) continue;
  const p = normalizePrefecture(String(r.prefecture || '').trim());
  untriedByPref[p] = (untriedByPref[p] || 0) + 1;
}

const prefAirportCounts = {};
for (const ap of airports) {
  prefAirportCounts[ap.prefecture] = (prefAirportCounts[ap.prefecture] || 0) + 1;
}

console.log('=== 台灣直飛日本航點缺口健檢報告 ===');
console.log(`航點總數: ${airports.length} | 總地標: ${spots.length} | 物理車站: ${stations.length}\n`);
console.log('IATA | 都道府縣 | 台灣出發 | 接駁 | 車站 | 綁定% | 飯店 | 美食 | Tabelog | 待查TBL | 超商 | 備註');
console.log('-'.repeat(108));

const priorityZeroPrefs = new Set();
for (const ap of airports) {
  const p = ap.prefecture;
  const d = statsByPref[p] || { total: 0, linked: 0, hotel: 0, food: 0, tabelog: 0, shop: 0, cvs: 0 };
  const pct = d.total > 0 ? Math.round((d.linked / d.total) * 100) : 0;
  const mode = ap.hasRail ? '電車' : (ap.cityHubStations?.length ? '巴士' : '離島');
  const untried = untriedByPref[p] || 0;
  if (d.tabelog === 0 && untried > 0) priorityZeroPrefs.add(p);
  let note = '';
  if ((prefAirportCounts[p] || 0) > 1 && ap.isFeatured === false) {
    const nearbyCount = spots.filter(
      (s) => typeof s.lat === 'number' && typeof s.lng === 'number' && calculateDistance(ap.lat, ap.lng, s.lat, s.lng) <= 30000
    ).length;
    note = `全縣統計；30km內 ${nearbyCount} 處`;
  }
  console.log(
    `${ap.code.padEnd(4)} | ${p.padEnd(5)} | ${(ap.twDepartures || []).join('/').padEnd(11)} | ${mode} | ${String(stCountByPref[p] || 0).padStart(4)} | ${String(pct).padStart(4)}% | ${String(d.hotel).padStart(4)} | ${String(d.food).padStart(4)} | ${String(d.tabelog).padStart(7)} | ${String(untried).padStart(7)} | ${String(d.cvs).padStart(4)}${note ? ` | ${note}` : ''}`
  );
}

if (priorityZeroPrefs.size > 0) {
  const prefsArg = Array.from(priorityZeroPrefs).join(',');
  console.log('\n建議下一步 Tabelog 補抓指令（優先補齊 Tabelog = 0 之直飛縣市）：');
  console.log(`node scripts/scrapers/crawl_tabelog.js --from-pending --prefectures=${prefsArg} --geocode-limit=500`);
}
