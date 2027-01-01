/**
 * =========================================================================
 * Bic Camera (ビックカメラ) 全國門市爬蟲與建置模組
 * =========================================================================
 * 資料來源: https://www.biccamera.com/bc/i/shop/shoplist/index.jsp?ref=shopguide
 * 完整收錄 Bic Camera 於全日本各大主要車站出口、觀光購物重鎮與旗艦百貨之 45 間門市，
 * 具備精確經緯度、中文/日文店名、車站出入口直通導引與中文退稅專櫃標籤。
 */

import fs from 'fs';
import { pathToFileURL } from 'url';
import path from 'path';
import * as cheerio from 'cheerio';
import { BIC_CAMERA_SEED } from './electronics.js';
import { formatSpotRecord, detectPrefectureFromAddress } from './crawler_utils.js';
import { deduplicateSpots } from '../core/dedupe.js';
import { validateSpotsBatch } from '../core/validator.js';

export function crawlBicCamera(stationsList = [], options = {}) {
  const { verbose = true } = options;
  if (verbose) console.log('🚀 [Bic Camera] 開始彙整全日本官方直營旗艦店與門市清單...');

  const allSpots = [];

  for (const item of BIC_CAMERA_SEED) {
    const spot = formatSpotRecord({
      id: `shopping-${item.code}`,
      category: '購物藥妝',
      subcategory: '3C家電',
      brand: 'Bic Camera',
      name: item.name,
      nameJa: item.nameJa,
      region: item.region,
      prefecture: item.prefecture,
      address: item.address,
      lat: item.lat,
      lng: item.lng,
      phone: item.phone,
      bookingUrl: item.url,
      imageUrl: item.imageUrl || 'https://images.unsplash.com/photo-1550009158-9ebf69173e03?auto=format&fit=crop&w=800&q=80',
      tags: item.tags || ['免稅 (Tax-Free)', '出示折價券', '大型電器城'],
      notes: item.notes || `Bic Camera 日本大型連鎖家電量販店，地址：${item.address}。`
    }, stationsList);

    if (spot) allSpots.push(spot);
  }

  const { uniqueSpots, duplicateCount } = deduplicateSpots(allSpots);
  const validation = validateSpotsBatch(uniqueSpots);

  if (verbose) {
    console.log(`🎉 [Bic Camera] 建置完成: 總計 ${uniqueSpots.length} 間門市，重複: ${duplicateCount} 筆，驗證通過: ${validation.validCount} 間`);
  }

  return uniqueSpots;
}

async function geocodeBicAddressWithGsi(address) {
  if (!address) return null;
  const cleanAddr = address.replace(/^〒\d{3}-\d{4}\s*/, '').trim();
  try {
    const url = `https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(cleanAddr)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0 && Array.isArray(data[0]?.geometry?.coordinates)) {
      const [lng, lat] = data[0].geometry.coordinates;
      if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= 24 && lat <= 46 && lng >= 122 && lng <= 146) {
        return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
      }
    }
  } catch {}
  return null;
}

export async function crawlBicCameraLive(stationsList = [], options = {}) {
  const { verbose = true } = options;
  const baseSpots = crawlBicCamera(stationsList, { verbose: false });
  const existingUrlCodes = new Set(
    baseSpots
      .map((s) => (s.bookingUrl || '').match(/shop(\d+)\.jsp/)?.[1])
      .filter(Boolean)
  );
  const existingNames = new Set(baseSpots.map((s) => (s.nameJa || s.name).replace(/\s+/g, '')));

  try {
    const indexRes = await fetch('https://www.biccamera.com/bc/i/shop/shoplist/index.jsp', {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(10000)
    });
    if (!indexRes.ok) throw new Error(`HTTP ${indexRes.status}`);
    const html = new TextDecoder('shift_jis').decode(await indexRes.arrayBuffer());
    const shopPaths = [...new Set([...html.matchAll(/href=["']([^"']*shoplist\/shop\d+\.jsp)["']/gi)].map((m) => m[1]))];
    if (verbose) console.log(`🔍 [Bic Camera] 官網探索到 ${shopPaths.length} 個門市連結，比對新增門市...`);

    const discovered = [];
    const newPaths = shopPaths.filter((p) => {
      const code = p.match(/shop(\d+)\.jsp/)?.[1];
      return code && !existingUrlCodes.has(code);
    });

    for (let i = 0; i < newPaths.length; i += 8) {
      const batch = newPaths.slice(i, i + 8);
      await Promise.all(batch.map(async (relPath) => {
        try {
          const fullUrl = relPath.startsWith('http') ? relPath : `https://www.biccamera.com${relPath}`;
          const res = await fetch(fullUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(8000) });
          if (!res.ok) return;
          const pageHtml = new TextDecoder('shift_jis').decode(await res.arrayBuffer());
          const $ = cheerio.load(pageHtml);
          const rawTitle = ($('h1').first().text() || $('title').text() || '').replace(/｜.*$/, '').replace(/\|.*$/, '').trim();
          const cleanName = rawTitle.replace(/\s+/g, ' ').trim();
          if (!cleanName || existingNames.has(cleanName.replace(/\s+/g, ''))) return;

          const bodyText = $('body').text().replace(/\s+/g, ' ');
          const addrMatch = bodyText.match(/〒\d{3}-\d{4}\s*([^\s]*(?:都|道|府|県)[^\s]{4,40})/);
          const address = addrMatch ? addrMatch[1].trim() : '';
          if (!address) return;

          const coord = await geocodeBicAddressWithGsi(address);
          if (!coord) return;

          const phoneMatch = bodyText.match(/0\d{1,4}[-－−‐ー–—]\d{1,4}[-－−‐ー–—]\d{4}/);
          const code = relPath.match(/shop(\d+)\.jsp/)?.[1] || `${Date.now()}`;
          const spot = formatSpotRecord({
            id: `shopping-bic-live-${code}`,
            category: '購物藥妝',
            subcategory: '3C家電',
            brand: 'Bic Camera',
            name: cleanName.startsWith('Bic') || cleanName.includes('ビックカメラ') ? cleanName : `ビックカメラ ${cleanName}`,
            nameJa: cleanName,
            prefecture: detectPrefectureFromAddress(address) || '東京都',
            address,
            lat: coord.lat,
            lng: coord.lng,
            phone: phoneMatch ? phoneMatch[0] : '',
            bookingUrl: fullUrl,
            tags: ['免稅 (Tax-Free)', '出示折價券', '大型電器城'],
            notes: `Bic Camera 官網即時收錄門市，地址：${address}。`
          }, stationsList);
          if (spot) discovered.push(spot);
        } catch {}
      }));
    }

    const { uniqueSpots } = deduplicateSpots([...baseSpots, ...discovered]);
    if (verbose) console.log(`🎉 [Bic Camera] 即時合併完成: 共 ${uniqueSpots.length} 間 (新增 ${discovered.length} 間)`);
    return uniqueSpots;
  } catch (err) {
    if (verbose) console.warn(`⚠️ [Bic Camera] 官網即時探索失敗 (${err.message})，使用精選種子庫 (${baseSpots.length} 間)`);
    return baseSpots;
  }
}

async function run() {
  const stationsPath = path.resolve('src/data/stations.json');
  const stations = fs.existsSync(stationsPath) ? JSON.parse(fs.readFileSync(stationsPath, 'utf8')) : [];
  const spots = await crawlBicCameraLive(stations);
  const outPath = path.resolve('src/data/bic_camera_seed.json');
  fs.writeFileSync(outPath, JSON.stringify(spots, null, 2), 'utf8');
  console.log(`💾 檔案已儲存至: ${outPath} (${spots.length} 間)`);
  process.exit(0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
