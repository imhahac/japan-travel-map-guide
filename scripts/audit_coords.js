/**
 * =========================================================================
 * 座標與商業資料品質稽核閘門 (Coordinate & Commercial Quality Audit Gate)
 * =========================================================================
 * 用法：
 *   node scripts/audit_coords.js --strict            # 離線 CI 硬閘門（阻斷錯誤）
 *   node scripts/audit_coords.js --sample=120        # 抽樣 live GSI 精度巡檢
 *   node scripts/audit_coords.js --sample=120 --max-drift-rate=0.15
 */

import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { calculateDistance } from './core/geo.js';
import { detectCrossBrandCentroidStacks, getQualityWarnings, validateSpotsBatch } from './core/validator.js';
import { geocodeGsiStrict } from './core/geocoder.js';

const args = process.argv.slice(2);
const strict = args.includes('--strict');
const sampleArg = args.find((a) => a.startsWith('--sample='));
const sampleSize = sampleArg ? Math.max(0, parseInt(sampleArg.split('=')[1], 10) || 0) : 0;
const driftRateArg = args.find((a) => a.startsWith('--max-drift-rate='));
const parsedDriftRate = driftRateArg ? parseFloat(driftRateArg.split('=')[1]) : NaN;
const maxDriftRate = Number.isFinite(parsedDriftRate) && parsedDriftRate >= 0 ? parsedDriftRate : 0.15;

export function runOfflineAudit(spots, stations = []) {
  const schema = validateSpotsBatch(spots);
  const crossStacks = detectCrossBrandCentroidStacks(spots, 4);

  const htmlLeaks = [];
  const garbageAddrs = [];
  const ultraLowPrec = [];
  const hotlinkCount = spots.filter((s) => {
    const urls = [s.imageUrl, ...(Array.isArray(s.images) ? s.images : [])].filter(Boolean);
    return urls.some((u) => /^(?:https?:)?\/\//i.test(String(u).trim()));
  }).length;

  for (const s of spots) {
    const warns = getQualityWarnings(s);
    for (const w of warns) {
      if (w.includes('HTML')) htmlLeaks.push({ id: s.id, msg: w });
      else if (w.includes('髒字串')) garbageAddrs.push({ id: s.id, msg: w });
      else if (w.includes('精度過低')) ultraLowPrec.push({ id: s.id, msg: w });
    }
  }

  const fakeStationCount = stations.filter((s) => String(s.source || '').startsWith('seed_hotel_')).length;

  // Deterministic summary of coord precision coverage
  const coarse4Count = spots.filter((s) => {
    const ld = (String(s.lat).split('.')[1] || '').length;
    const gd = (String(s.lng).split('.')[1] || '').length;
    return ld <= 4 && gd <= 4;
  }).length;

  return {
    totalSpots: spots.length,
    totalStations: stations.length,
    schemaInvalid: schema.invalidCount,
    schemaSample: schema.invalidItems.slice(0, 5),
    crossStacks,
    htmlLeaks,
    garbageAddrs,
    ultraLowPrec,
    coarse4Count,
    hotlinkCount,
    fakeStationCount
  };
}

async function runLiveSampleAudit(spots, n) {
  const candidates = spots.filter(
    (s) => s.address && /[\u3040-\u30ff\u4e00-\u9faf]/.test(s.address) && /[0-9０-９]/.test(s.address)
  );
  // Stratified deterministic stride sample across brands/categories
  const step = Math.max(1, Math.floor(candidates.length / Math.max(1, n)));
  const picks = [];
  for (let i = 0; i < candidates.length && picks.length < n; i += step) {
    picks.push(candidates[i]);
  }

  let checked = 0;
  const drifted = [];
  for (const s of picks) {
    const gsi = await geocodeGsiStrict(s.address, { minPrecision: 'building', timeoutMs: 7000 });
    if (!gsi) continue;
    checked++;
    const dist = calculateDistance(s.lat, s.lng, gsi.lat, gsi.lng);
    if (dist > 150) {
      drifted.push({ id: s.id, brand: s.brand, name: s.name, dist, gsiTitle: gsi.matchedTitle, lat: s.lat, lng: s.lng, gsiLat: gsi.lat, gsiLng: gsi.lng });
    }
    await new Promise((r) => setTimeout(r, 80));
  }
  drifted.sort((a, b) => b.dist - a.dist);
  return { requested: picks.length, checked, drifted, driftRate: checked > 0 ? drifted.length / checked : 0 };
}

async function main() {
  const spotsPath = path.resolve('src/data/spots.json');
  const masterPath = path.resolve('src/data/station_master.json');
  const spots = JSON.parse(fs.readFileSync(spotsPath, 'utf8'));
  const stations = fs.existsSync(masterPath) ? Object.values(JSON.parse(fs.readFileSync(masterPath, 'utf8'))) : [];

  const report = runOfflineAudit(spots, stations);
  console.log('=== Coordinate & Commercial Quality Audit ===');
  console.log(`Total spots: ${report.totalSpots} | stations: ${report.totalStations}`);
  console.log(`Schema invalid: ${report.schemaInvalid}`);
  console.log(`Cross-brand centroid stacks (>=4 spots, >=3 distinct addr): ${report.crossStacks.length}`);
  if (report.crossStacks.length > 0) console.log('  Sample:', report.crossStacks.slice(0, 5));
  console.log(`HTML leaks: ${report.htmlLeaks.length}`);
  if (report.htmlLeaks.length > 0) console.log('  Sample:', report.htmlLeaks.slice(0, 5));
  console.log(`Garbage non-address strings: ${report.garbageAddrs.length}`);
  if (report.garbageAddrs.length > 0) console.log('  Sample:', report.garbageAddrs.slice(0, 5));
  console.log(`Ultra-low precision (<=3 dec): ${report.ultraLowPrec.length}`);
  console.log(`Coarse precision (<=4 dec, advisory): ${report.coarse4Count}`);
  console.log(`3rd-party hotlinked image URLs (Policy A+): ${report.hotlinkCount}`);
  console.log(`seed_hotel_* fallback stations: ${report.fakeStationCount}`);

  let failed = false;
  if (strict) {
    if (report.schemaInvalid > 0) { console.error('❌ FAIL: schemaInvalid > 0'); failed = true; }
    if (report.htmlLeaks.length > 0) { console.error('❌ FAIL: htmlLeaks > 0'); failed = true; }
    if (report.garbageAddrs.length > 0) { console.error('❌ FAIL: garbageAddrs > 0'); failed = true; }
    if (report.ultraLowPrec.length > 0) { console.error('❌ FAIL: ultraLowPrec > 0'); failed = true; }
    if (report.crossStacks.length > 0) { console.error('❌ FAIL: cross-brand centroid stacks > 0'); failed = true; }
    if (report.hotlinkCount > 0) { console.error('❌ FAIL: Policy A+ violation (3rd-party hotlinked images present)'); failed = true; }
    if (report.fakeStationCount > 0) { console.error('❌ FAIL: seed_hotel_* fake station anchors > 0'); failed = true; }
  }

  if (sampleSize > 0) {
    console.log(`\nRunning live GSI building-level sample audit (n=${sampleSize})...`);
    const live = await runLiveSampleAudit(spots, sampleSize);
    console.log(`Live checked: ${live.checked}/${live.requested} | drifted >150m: ${live.drifted.length} (${(live.driftRate * 100).toFixed(1)}%)`);
    for (const d of live.drifted.slice(0, 15)) {
      console.log(`  [${d.dist}m] ${d.id} (${d.brand}) ${d.name} -> ${d.gsiTitle}`);
    }
    if (strict && live.checked > 0 && live.driftRate > maxDriftRate) {
      console.error(`❌ FAIL: live drift rate ${(live.driftRate * 100).toFixed(1)}% > max ${(maxDriftRate * 100).toFixed(1)}%`);
      failed = true;
    }
  }

  if (failed) process.exit(1);
  console.log('\n✅ Audit PASSED.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
