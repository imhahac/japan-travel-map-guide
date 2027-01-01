/**
 * =========================================================================
 * Google Places API (New) 永久 place_id 批次綁定腳本 ($0 無上限防護版)
 * =========================================================================
 * 預設模式嚴格使用 `X-Goog-FieldMask: places.id` 觸發 Google 官方
 * Text Search Essentials (IDs Only) 零費用無上限層級 ($0.00 / Unlimited)，
 * 並以 ±150m 嚴格矩形框 `locationRestriction.rectangle` 防止百貨/鄰店誤配。
 *
 * 選配 `--verify-pro` 模式（每日/月硬上限 <= 4,500 次，確保落在 5,000/月 Pro 免費額度內）：
 * 供 Tabelog 名店 (919) / 米其林餐廳 (1,068) 等高價值名店加驗 `places.displayName`，
 * 驗證相符後立即丟棄名稱，僅依 Google ToS §3.2.3 永久快取 `placeId`。
 */

import fs from 'fs';
import { pathToFileURL } from 'url';
import path from 'path';
import { cleanJapaneseAddress } from '../src/utils/navigation.js';
import {
  PLACE_ID_CACHE_PATH,
  readJsonCacheSafe,
  isStoreNameCompatible
} from './core/enrichment_merger.js';

const SPOTS_PATH = path.resolve('src/data/spots.json');
const PLACES_TEXT_SEARCH_URL = 'https://places.googleapis.com/v1/places:searchText';
const MAX_PRO_MONTHLY_SAFE_LIMIT = 4500;

/**
 * 建構「無上限免費 ($0)」Text Search IDs-Only 請求物件，內建嚴格 FieldMask 護欄
 * @param {object} spot
 * @param {string} apiKey
 * @param {{ verifyPro?: boolean }} [options]
 */
export function buildPlacesSearchRequest(spot, apiKey, options = {}) {
  if (!spot || !Number.isFinite(spot.lat) || !Number.isFinite(spot.lng)) {
    throw new Error('Invalid spot coordinates for Places search');
  }
  if (!apiKey || typeof apiKey !== 'string') {
    throw new Error('Missing GOOGLE_PLACES_ID_API_KEY');
  }

  const verifyPro = Boolean(options.verifyPro);
  const fieldMask = verifyPro ? 'places.id,places.displayName' : 'places.id';

  // Fail-closed runtime billing guard: never allow Enterprise/paid details accidentally
  if (!verifyPro && fieldMask !== 'places.id') {
    throw new Error(`Billing Guard Violation: IDs-Only mode must strictly use places.id, got ${fieldMask}`);
  }
  if (verifyPro && /rating|regularOpeningHours|nationalPhoneNumber|websiteUri|photos/i.test(fieldMask)) {
    throw new Error(`Billing Guard Violation: Enterprise field detected in ${fieldMask}`);
  }

  const name = (spot.nameJa || spot.name || '').trim();
  const cleanAddr = cleanJapaneseAddress(spot.address || '', name);
  const textQuery = cleanAddr && cleanAddr.length >= 4
    ? `${name} ${cleanAddr}`
    : `${name} ${spot.prefecture || ''} 日本`.trim();

  // ±0.0008° lat (~89m) x ±0.0009° lng (~82m in central JP) => ~178m x ~164m tight box
  const latDelta = 0.0008;
  const lngDelta = 0.0009;

  return {
    url: PLACES_TEXT_SEARCH_URL,
    fieldMask,
    init: {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey.trim(),
        'X-Goog-FieldMask': fieldMask
      },
      body: JSON.stringify({
        textQuery,
        languageCode: 'ja',
        regionCode: 'JP',
        pageSize: 1,
        locationRestriction: {
          rectangle: {
            low: {
              latitude: Number((spot.lat - latDelta).toFixed(6)),
              longitude: Number((spot.lng - lngDelta).toFixed(6))
            },
            high: {
              latitude: Number((spot.lat + latDelta).toFixed(6)),
              longitude: Number((spot.lng + lngDelta).toFixed(6))
            }
          }
        }
      })
    }
  };
}

export async function runGooglePlaceIdEnrichment({
  apiKey = process.env.GOOGLE_PLACES_ID_API_KEY || '',
  categories = ['Tabelog名店', '米其林餐廳', '飯店'],
  limit = 1000,
  verifyPro = false,
  retryFailed = false,
  qps = 5,
  verbose = true
} = {}) {
  if (!apiKey) {
    throw new Error('缺少環境變數 GOOGLE_PLACES_ID_API_KEY（請使用僅限 Places API New 之後端專用金鑰）。');
  }
  if (!fs.existsSync(SPOTS_PATH)) {
    throw new Error('Missing src/data/spots.json — run npm run generate first.');
  }

  const effectiveLimit = verifyPro ? Math.min(limit, MAX_PRO_MONTHLY_SAFE_LIMIT) : limit;
  const spots = JSON.parse(fs.readFileSync(SPOTS_PATH, 'utf8'));
  const cache = readJsonCacheSafe(PLACE_ID_CACHE_PATH, {});
  const catSet = new Set(categories.filter(Boolean));

  const queue = spots.filter((s) => {
    if (catSet.size > 0 && !catSet.has(s.category)) return false;
    const prev = cache[s.id];
    if (prev && prev.placeId && !prev.failed) return false;
    if (prev && prev.failed && !retryFailed) return false;
    return Number.isFinite(s.lat) && Number.isFinite(s.lng);
  }).slice(0, effectiveLimit);

  if (verbose) {
    console.log(
      `📍 [Google Place ID Enrich] 模式: ${verifyPro ? 'Pro 雙驗 (限 <= 4,500/月免費)' : 'IDs-Only 無上限免費 ($0)'}，待配對 ${queue.length} 筆...`
    );
  }

  let matched = 0;
  let rejected = 0;
  const delayMs = Math.max(120, Math.ceil(1000 / Math.max(1, qps)));

  for (let i = 0; i < queue.length; i++) {
    const spot = queue[i];
    const req = buildPlacesSearchRequest(spot, apiKey, { verifyPro });

    let succeeded = false;
    for (let attempt = 0; attempt < 3 && !succeeded; attempt++) {
      try {
        const res = await fetch(req.url, {
          ...req.init,
          signal: AbortSignal.timeout(10000)
        });

        if (res.status === 429) {
          if (verbose) console.warn(`  ⚠️ [${spot.id}] Places API 429 速率限制，暫停 ${3 * (attempt + 1)} 秒後重試...`);
          await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
          continue;
        }

        if (res.status === 401 || res.status === 403) {
          const errText = await res.text();
          throw new Error(`AUTH_FATAL HTTP ${res.status}: ${errText.slice(0, 140)}`);
        }

        if (!res.ok) {
          const errText = await res.text();
          throw new Error(`HTTP ${res.status}: ${errText.slice(0, 120)}`);
        }

        const json = await res.json();
        const top = Array.isArray(json.places) ? json.places[0] : null;
        if (!top?.id) {
          cache[spot.id] = { failed: true, reason: 'not_found', updatedAt: new Date().toISOString() };
          rejected++;
        } else if (verifyPro) {
          const returnedName = top.displayName?.text || '';
          const nameOk =
            isStoreNameCompatible(spot.nameJa || spot.name, returnedName) ||
            isStoreNameCompatible(spot.name, returnedName);
          if (!nameOk) {
            cache[spot.id] = { failed: true, reason: 'name_mismatch', updatedAt: new Date().toISOString() };
            rejected++;
          } else {
            // ToS §3.2.3 compliance: strictly discard displayName, store ONLY placeId
            cache[spot.id] = {
              placeId: String(top.id).trim(),
              method: 'pro_verified',
              updatedAt: new Date().toISOString()
            };
            matched++;
          }
        } else {
          cache[spot.id] = {
            placeId: String(top.id).trim(),
            method: 'ids_only',
            updatedAt: new Date().toISOString()
          };
          matched++;
        }
        succeeded = true;
      } catch (err) {
        if (String(err.message).startsWith('AUTH_FATAL')) {
          fs.writeFileSync(PLACE_ID_CACHE_PATH, JSON.stringify(cache, null, 2), 'utf8');
          throw err;
        }
        if (attempt === 2 && verbose) console.warn(`  ⚠️ [${spot.id}] ${err.message}`);
        await new Promise((r) => setTimeout(r, 1000));
      }
    }

    if ((i + 1) % 25 === 0 || i === queue.length - 1) {
      fs.writeFileSync(PLACE_ID_CACHE_PATH, JSON.stringify(cache, null, 2), 'utf8');
      if (verbose) {
        console.log(`  ✓ 進度 [${i + 1}/${queue.length}] ➔ 成功綁定 ${matched}、未命中/略過 ${rejected}`);
      }
    }

    await new Promise((r) => setTimeout(r, delayMs));
  }

  return { processed: queue.length, matched, rejected, cacheTotal: Object.keys(cache).length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const limitArg = args.find((a) => a.startsWith('--limit='));
  const catsArg = args.find((a) => a.startsWith('--categories='));
  const qpsArg = args.find((a) => a.startsWith('--qps='));
  const verifyPro = args.includes('--verify-pro');
  const retryFailed = args.includes('--retry-failed');

  const parsedLimit = limitArg ? parseInt(limitArg.split('=')[1], 10) : NaN;
  const parsedQps = qpsArg ? parseInt(qpsArg.split('=')[1], 10) : NaN;
  const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 1000;
  const qps = Number.isFinite(parsedQps) && parsedQps > 0 ? parsedQps : 5;
  const categories = catsArg
    ? catsArg
        .split('=')[1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : ['Tabelog名店', '米其林餐廳', '飯店'];

  runGooglePlaceIdEnrichment({ categories, limit, verifyPro, retryFailed, qps, verbose: true }).catch((err) => {
    console.error('❌ [Google Place ID Enrich] 執行失敗:', err);
    process.exit(1);
  });
}
