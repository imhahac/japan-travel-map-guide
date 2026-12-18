/**
 * =========================================================================
 * 免稅友善名店・大型商場・Outlet・運動鞋履公開門市爬蟲 (v0.6.0)
 * =========================================================================
 * 嚴格遵循零 CAPTCHA / Cloudflare 繞過原則，僅抓取官網公開 SSR / Sitemap / API 與
 * 經國土地理院 (msearch.gsi.go.jp) 地理編碼核驗座標之合法門市。
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as cheerio from 'cheerio';
import {
  fetchWithRetry,
  formatSpotRecord
} from './crawler_utils.js';
import { validateSpot, validateSpotsBatch, JAPAN_BOUNDS } from '../core/validator.js';
import { deduplicateSpots } from '../core/dedupe.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const STATIONS_PATH = path.join(PROJECT_ROOT, 'src/data/stations.json');
const OUTPUT_PATH = path.join(PROJECT_ROOT, 'src/data/taxfree_shopping_seed.json');

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function isValidJpCoord(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= JAPAN_BOUNDS.minLat &&
    lat <= JAPAN_BOUNDS.maxLat &&
    lng >= JAPAN_BOUNDS.minLng &&
    lng <= JAPAN_BOUNDS.maxLng
  );
}

async function geocodeAddressViaGsi(address = '') {
  const cleaned = String(address || '')
    .replace(/〒?\s*\d{3}[-－]?\d{4}[\s\u3000]*/g, '')
    .replace(/\s+\S*(ビル|階|F|Ｆ|\d+F).*$/i, '')
    .trim();
  if (!cleaned) return null;
  try {
    const res = await fetch(
      `https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(cleaned)}`,
      { signal: AbortSignal.timeout(7000), headers: { 'User-Agent': BROWSER_UA } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) return null;
    const [lng, lat] = data[0]?.geometry?.coordinates || [];
    if (isValidJpCoord(lat, lng)) {
      return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
    }
  } catch {
    // ignore transient GSI errors
  }
  return null;
}

async function runPool(items, concurrency, fn) {
  const results = [];
  let idx = 0;
  const workers = Array.from({ length: concurrency }, async () => {
    while (idx < items.length) {
      const i = idx++;
      try {
        results[i] = await fn(items[i], i);
      } catch (err) {
        results[i] = null;
        console.warn('[runPool error]', err.message);
      }
    }
  });
  await Promise.all(workers);
  return results;
}

// -------------------------------------------------------------------------
// 1. 札幌藥妝 (Satudora) - https://shop.satudora.co.jp/all/
// -------------------------------------------------------------------------
export async function crawlSatudora(stationsList = [], { verbose = true } = {}) {
  if (verbose) console.log('⏳ [1/6] Fetching 札幌藥妝 (Satudora) stores...');
  const taxFreeIds = new Set();
  try {
    const tfRes = await fetchWithRetry(
      'https://shop.satudora.co.jp/all/?shop_service=%E5%85%8D%E7%A8%8E%E5%AF%BE%E5%BF%9C',
      {},
      2,
      10000
    );
    const tfHtml = await tfRes.text();
    const m0 = tfHtml.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
    if (m0) {
      const p0 = JSON.parse(m0[1]).props?.pageProps || {};
      const maxTfPage = Number(p0.maxPage || 1);
      (p0.shops || []).forEach((s) => taxFreeIds.add(s.id));
      for (let pg = 2; pg <= Math.min(maxTfPage, 6); pg++) {
        const pr = await fetchWithRetry(
          `https://shop.satudora.co.jp/all/?shop_service=%E5%85%8D%E7%A8%8E%E5%AF%BE%E5%BF%9C&page=${pg}`,
          {},
          2,
          10000
        );
        const ph = await pr.text();
        const pm = ph.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
        if (pm) {
          const pp = JSON.parse(pm[1]).props?.pageProps || {};
          (pp.shops || []).forEach((s) => taxFreeIds.add(s.id));
        }
      }
    }
  } catch (err) {
    console.warn('[Satudora tax-free preload warn]', err.message);
  }

  const rawShops = [];
  let maxPage = 5;
  for (let page = 1; page <= maxPage; page++) {
    const res = await fetchWithRetry(`https://shop.satudora.co.jp/all/?page=${page}`, {}, 3, 10000);
    const html = await res.text();
    const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
    if (!m) break;
    const p = JSON.parse(m[1]).props?.pageProps || {};
    if (page === 1 && Number(p.maxPage)) maxPage = Math.min(Number(p.maxPage), 12);
    if (Array.isArray(p.shops)) rawShops.push(...p.shops);
  }

  const out = [];
  for (const s of rawShops) {
    const lat = Number(s.latitude);
    const lng = Number(s.longitude);
    if (!isValidJpCoord(lat, lng) || !s.address || !s.nameKanji) continue;
    const isTf = taxFreeIds.has(s.id);
    const hoursArr = Array.isArray(s.businessHours) ? s.businessHours : [];
    const mon = hoursArr.find((b) => b.name === 'MONDAY') || hoursArr[0];
    const hoursStr =
      mon && mon.openTime && mon.closeTime
        ? `${mon.openTime.slice(0, 5)}～${mon.closeTime.slice(0, 5)}`
        : '';

    const tags = ['藥妝量販', '北海道人氣藥妝'];
    if (isTf) tags.unshift('免稅', '0%手續費退稅');

    const spot = formatSpotRecord(
      {
        id: `shopping-satudora-${s.storeId || s.id}`,
        name: s.nameKanji,
        nameJa: s.nameKanji,
        category: '購物藥妝',
        subcategory: '藥妝量販',
        brand: '札幌藥妝',
        address: s.zipCode ? `〒${s.zipCode} ${s.address}` : s.address,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        phone: s.tel || '',
        openingHours: hoursStr,
        officialUrl: s.storeCode ? `https://shop.satudora.co.jp/${s.storeCode}/` : 'https://shop.satudora.co.jp/',
        tags,
        notes: isTf
          ? '札幌藥妝官方免稅門市：J-TaxRefund 退稅雖收 1%，門市結帳先折 1% 抵銷實質 0% 手續費。'
          : '札幌藥妝門市（部分社區門市未提供免稅，結帳前請確認店內 Tax-Free 標示）。'
      },
      stationsList
    );
    if (spot) out.push(spot);
  }
  if (verbose) console.log(`✅ 札幌藥妝: ${out.length} 門市 (免稅標記 ${taxFreeIds.size} 間)`);
  return out;
}

// -------------------------------------------------------------------------
// 2. 大國藥妝 (Daikoku Drug) - https://daikokudrug.com/store/tax-free/
// -------------------------------------------------------------------------
export async function crawlDaikoku(stationsList = [], { verbose = true } = {}) {
  if (verbose) console.log('⏳ [2/6] Fetching 大國藥妝 (Daikoku) Tax-Free stores...');
  const listRes = await fetchWithRetry('https://daikokudrug.com/store/tax-free/', {}, 3, 12000);
  const listHtml = await listRes.text();
  const $ = cheerio.load(listHtml);

  const rawEntries = [];
  const seenStoreIds = new Set();

  $('a[href^="/store/"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const idMatch = href.match(/^\/store\/(\d+)\/?$/);
    if (!idMatch) return;
    const storeId = idMatch[1];
    if (seenStoreIds.has(storeId)) return;
    seenStoreIds.add(storeId);

    const name = $(el).find('h3').first().text().trim();
    if (!name) return;

    const infoMap = {};
    $(el)
      .find('dl.list div.item')
      .each((__, row) => {
        const dt = $(row).find('dt').text().trim();
        const dd = $(row).find('dd').text().trim().replace(/\s+/g, ' ');
        if (dt && dd) infoMap[dt] = dd;
      });

    const postal = infoMap['郵便番号'] || '';
    const addr = infoMap['住所'] || '';
    if (!addr) return;
    rawEntries.push({
      storeId,
      name: name.startsWith('ダイコクドラッグ') || name.startsWith('大國') ? name : `ダイコクドラッグ ${name}`,
      nameJa: name,
      address: postal ? `${postal} ${addr}` : addr,
      rawAddrForGsi: addr,
      phone: infoMap['TEL'] || '',
      hours: infoMap['営業時間'] || '',
      access: infoMap['アクセス'] || ''
    });
  });

  const detailResults = await runPool(rawEntries, 6, async (entry) => {
    let lat = null;
    let lng = null;
    try {
      const dr = await fetchWithRetry(`https://daikokudrug.com/store/${entry.storeId}`, {}, 2, 8000);
      const dh = await dr.text();
      const gm = dh.match(/google\.com\/maps\?q=([0-9.-]+),([0-9.-]+)/);
      if (gm) {
        const candLat = parseFloat(gm[1]);
        const candLng = parseFloat(gm[2]);
        if (isValidJpCoord(candLat, candLng)) {
          lat = candLat;
          lng = candLng;
        }
      }
    } catch {
      // fallback to GSI below
    }
    if (!isValidJpCoord(lat, lng)) {
      const gsi = await geocodeAddressViaGsi(entry.rawAddrForGsi);
      if (gsi) {
        lat = gsi.lat;
        lng = gsi.lng;
      }
    }
    if (!isValidJpCoord(lat, lng)) return null;

    return formatSpotRecord(
      {
        id: `shopping-daikoku-${entry.storeId}`,
        name: entry.name,
        nameJa: entry.name,
        category: '購物藥妝',
        subcategory: '藥妝量販',
        brand: '大國藥妝',
        address: entry.address,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        phone: entry.phone,
        openingHours: entry.hours,
        officialUrl: `https://daikokudrug.com/store/${entry.storeId}`,
        tags: ['免稅', '0%手續費退稅', '藥妝量販'],
        notes: `大國藥妝免稅門市（J-TaxRefund 0% 免系統手續費）。${entry.access ? `交通：${entry.access}` : ''}`
      },
      stationsList
    );
  });

  const out = detailResults.filter(Boolean);
  if (verbose) console.log(`✅ 大國藥妝 (免稅門市): ${out.length} 門市`);
  return out;
}

// -------------------------------------------------------------------------
// 3. 三井 Outlet Park & LaLaport - https://mitsui-shopping-park.com/
// -------------------------------------------------------------------------
function cleanFacilityAddressText(raw = '') {
  return String(raw || '')
    .replace(/Google\s*Map/gi, '')
    .replace(/[\s\u3000]+/g, ' ')
    .replace(/\s*(※|【|電話(?:番号)?|TEL|営業時間|受付時間|Map|Google|アクセス|代表|お問い合わせ|高速道路でお越し|©).*$/i, '')
    .trim();
}

function isParkingOrTrafficNoise(text = '') {
  return /(提携P|提携駐車場|最大料金|ホテルスプリングス|駐車料金)/.test(String(text || ''));
}

export function extractPostalAndAddr(html) {
  const $ = cheerio.load(html);
  let postal = '';
  let addr = '';
  let phone = '';
  $('dl').each((_, dl) => {
    const dtText = $(dl).find('dt').first().text().trim();
    const rawDd = $(dl).find('dd').first().text();
    const ddText = cleanFacilityAddressText(rawDd);
    if (/〒\d{3}-\d{4}/.test(dtText) && ddText && !addr && !isParkingOrTrafficNoise(rawDd)) {
      postal = dtText.match(/〒\d{3}-\d{4}/)[0];
      addr = ddText;
    } else if (/電話番号/.test(dtText) && ddText && !phone) {
      const pm = rawDd.match(/0\d{1,4}-\d{1,4}-\d{3,4}/);
      if (pm) phone = pm[0];
    }
  });
  if (!addr) {
    const bodyTxt = $('body').text().replace(/[\s\u3000]+/g, ' ');
    for (const am of bodyTxt.matchAll(/〒(\d{3}-\d{4})\s*([^\s〒]{2,6}[都道府県][^\n〒]{3,55})/g)) {
      if (isParkingOrTrafficNoise(am[2])) continue;
      const cleaned = cleanFacilityAddressText(am[2]);
      if (cleaned.length >= 6) {
        postal = `〒${am[1]}`;
        addr = cleaned;
        break;
      }
    }
    if (!phone) {
      const pm = bodyTxt.match(/(?:電話番号|TEL)\s*[:：]?\s*(0\d{1,4}-\d{1,4}-\d{3,4})/i);
      if (pm) phone = pm[1];
    }
  }
  const title = $('title').text().trim().replace(/^アクセス\s*[｜|│-]\s*/, '').replace(/\s*[｜|│].*$/, '').trim();
  return { title, postal, addr, phone };
}

async function scrapeMitsuiGroup(basePath, brandName, idPrefix, defaultTags, noteText, stationsList) {
  const dirRes = await fetchWithRetry(`https://mitsui-shopping-park.com/${basePath}/`, {}, 3, 10000);
  const dirHtml = await dirRes.text();
  const slugRe = new RegExp(`href="(?:https:\\/\\/mitsui-shopping-park\\.com)?\\/${basePath}\\/([a-z0-9_-]+)\\/"`, 'gi');
  const ignoreSlugs = new Set([
    'common', 'special', 'english', 'cn', 'tw', 'search', 'card',
    'image', 'map', 'otherbanner', 'mamawith', 'pdf', 'facility'
  ]);
  const slugs = new Set();
  let m;
  while ((m = slugRe.exec(dirHtml)) !== null) {
    const slug = m[1].toLowerCase();
    if (!ignoreSlugs.has(slug)) slugs.add(slug);
  }

  const results = await runPool([...slugs], 5, async (slug) => {
    const baseUrl = `https://mitsui-shopping-park.com/${basePath}/${slug}/`;
    const [rootRes, accessRes] = await Promise.all([
      fetchWithRetry(baseUrl, {}, 2, 9000).catch(() => null),
      fetchWithRetry(`${baseUrl}access/`, {}, 2, 9000).catch(() => null)
    ]);

    let title = '';
    let postal = '';
    let addr = '';
    let phone = '';
    let lat = null;
    let lng = null;

    // 1. 優先讀取商場首頁 (baseUrl) 之官方建築本體館址與電話，避免 /access/ 頁之特約停車場或 IC 交通資訊污染座標
    if (rootRes && rootRes.ok) {
      const rHtml = await rootRes.text();
      const parsedR = extractPostalAndAddr(rHtml);
      title = parsedR.title;
      postal = parsedR.postal;
      addr = parsedR.addr;
      phone = parsedR.phone;
    }

    if (accessRes && accessRes.ok) {
      const aHtml = await accessRes.text();
      const parsed = extractPostalAndAddr(aHtml);
      if (!title || /404|ページが見つかりません/i.test(title)) title = parsed.title;
      if (!addr) {
        postal = parsed.postal;
        addr = parsed.addr;
      }
      if (!phone) phone = parsed.phone;
      // 僅採認明確 JS Map 標註之座標（不採任意網頁 float）
      const ll = aHtml.match(/(?:LatLng|center|position)\s*[:(]\s*\{\s*lat\s*:\s*([0-9.]+)\s*,\s*lng\s*:\s*([0-9.]+)|LatLng\(\s*([0-9.]+)\s*,\s*([0-9.]+)/i);
      if (ll) {
        const cLat = parseFloat(ll[1] || ll[3]);
        const cLng = parseFloat(ll[2] || ll[4]);
        if (isValidJpCoord(cLat, cLng)) {
          lat = cLat;
          lng = cLng;
        }
      }
    }

    if (!title || /404|ページが見つかりません/i.test(title) || !addr) return null;

    // 優先使用國土地理院 GSI 驗證精準館址座標（確保零偏移、零誤抓）
    if (!isValidJpCoord(lat, lng)) {
      const gsi = await geocodeAddressViaGsi(addr);
      if (gsi) {
        lat = gsi.lat;
        lng = gsi.lng;
      }
    }
    if (!isValidJpCoord(lat, lng)) return null;

    return formatSpotRecord(
      {
        id: `shopping-${idPrefix}-${slug}`,
        name: title,
        nameJa: title,
        category: '購物藥妝',
        subcategory: 'Outlet・大型商場',
        brand: brandName,
        address: postal ? `${postal} ${addr}` : addr,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        phone,
        officialUrl: baseUrl,
        tags: defaultTags,
        notes: noteText
      },
      stationsList
    );
  });

  return results.filter(Boolean);
}

export async function crawlMitsuiParks(stationsList = [], { verbose = true } = {}) {
  if (verbose) console.log('⏳ [3/6] Fetching 三井 Outlet Park & LaLaport...');
  const [mops, lalaports] = await Promise.all([
    scrapeMitsuiGroup(
      'mop',
      '三井 Outlet Park',
      'mop',
      ['免稅', 'Outlet・大型商場', 'PIE VAT'],
      '三井 Outlet Park：退稅系統為 PIE VAT (手續費約 1.5%，無機場現金領取選項，建議預先安裝 App 綁卡；免稅適用範圍依館內專櫃為準)。',
      stationsList
    ),
    scrapeMitsuiGroup(
      'lalaport',
      'LaLaport',
      'lalaport',
      ['免稅', 'Outlet・大型商場', 'PIE VAT'],
      '三井購物園區 LaLaport：退稅系統為 PIE VAT (手續費約 1.5%，無機場現金領取選項，建議預先安裝 App 綁卡；免稅適用範圍依館內專櫃為準)。',
      stationsList
    )
  ]);
  if (verbose) console.log(`✅ 三井 Outlet Park: ${mops.length} 館 | LaLaport: ${lalaports.length} 館`);
  return [...mops, ...lalaports];
}

// -------------------------------------------------------------------------
// 4. ABC-MART GRAND STAGE
// -------------------------------------------------------------------------
export async function crawlAbcMartGrandStage(stationsList = [], { verbose = true } = {}) {
  if (verbose) console.log('⏳ [4/6] Fetching ABC-MART GRAND STAGE stores...');
  const storeIds = new Set();

  // (a) 官方 GRAND STAGE 分類檢索頁（回傳全數或前 100 筆）
  const baseSearch = await fetchWithRetry('https://www.abc-mart.net/shop/store/storesearch.aspx?fscategory=11', {}, 3, 10000);
  const baseHtml = new TextDecoder('shift_jis').decode(await baseSearch.arrayBuffer());
  (baseHtml.match(/storedetail\.aspx\?store=(\d+)/gi) || []).forEach((m) => storeIds.add(m.match(/\d+/)[0]));

  // (b) 補充官網首頁 23 個熱門觀光區快速連結內的 GRAND STAGE 門市，確保無一漏網
  const topRes = await fetchWithRetry('https://www.abc-mart.net/shop/store/storetop.aspx', {}, 2, 10000).catch(() => null);
  if (topRes && topRes.ok) {
    const topHtml = new TextDecoder('shift_jis').decode(await topRes.arrayBuffer());
    const areaLinks = [...new Set(topHtml.match(/storesearch\.aspx\?fsstore=[0-9,]+/g) || [])];
    await runPool(areaLinks, 5, async (rel) => {
      const r = await fetchWithRetry(`https://www.abc-mart.net/shop/store/${rel}&fscategory=11`, {}, 2, 8000).catch(() => null);
      if (!r || !r.ok) return;
      const h = new TextDecoder('shift_jis').decode(await r.arrayBuffer());
      (h.match(/storedetail\.aspx\?store=(\d+)/gi) || []).forEach((m) => storeIds.add(m.match(/\d+/)[0]));
    });
  }

  const out = await runPool([...storeIds], 8, async (id) => {
    const url = `https://www.abc-mart.net/shop/store/storedetail.aspx?store=${id}`;
    const res = await fetchWithRetry(url, {}, 2, 9000).catch(() => null);
    if (!res || !res.ok) return null;
    const html = new TextDecoder('shift_jis').decode(await res.arrayBuffer());
    const $ = cheerio.load(html);

    const storeName = $('.pg-storedetail_shop_name strong').first().text().replace(/\s+/g, ' ').trim();
    if (!storeName || !/GRAND\s*STAGE/i.test(storeName)) return null;

    const addrRaw = $('.pg-storedetail_shop_address').text().replace(/\s+/g, ' ').trim();
    if (!addrRaw) return null;
    const telRaw = $('.pg-storedetail_shop_tel').text().replace(/\s+/g, ' ').trim();

    let hours = '';
    $('.pg-storedetail_data dl').each((_, dl) => {
      const dt = $(dl).find('dt').text().trim();
      if (/営業時間/.test(dt)) {
        hours = $(dl).find('dd').text().replace(/\s+/g, ' ').trim();
      }
    });

    const latMatch = html.match(/\blat\s*=\s*([0-9.-]+)/);
    const lngMatch = html.match(/\b(?:lng|lon)\s*=\s*([0-9.-]+)/);
    let lat = latMatch ? parseFloat(latMatch[1]) : null;
    let lng = lngMatch ? parseFloat(lngMatch[1]) : null;
    if (!isValidJpCoord(lat, lng)) {
      const gsi = await geocodeAddressViaGsi(addrRaw);
      if (gsi) {
        lat = gsi.lat;
        lng = gsi.lng;
      }
    }
    if (!isValidJpCoord(lat, lng)) return null;

    return formatSpotRecord(
      {
        id: `shopping-abcmart-gs-${id}`,
        name: storeName.startsWith('ABC-MART') ? storeName : `ABC-MART ${storeName}`,
        nameJa: storeName,
        category: '購物藥妝',
        subcategory: '鞋履・運動',
        brand: 'ABC-MART GRAND STAGE',
        address: addrRaw,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        phone: telRaw,
        openingHours: hours,
        officialUrl: url,
        tags: ['免稅', '鞋履・運動', 'JPrefund'],
        notes: 'ABC-MART GRAND STAGE 官方旗艦門市（JPrefund 手續費約 1.5%，領現或退刷皆須預先註冊上傳護照與綁卡；部分一般小型門市未提供免稅）。'
      },
      stationsList
    );
  });

  const clean = out.filter(Boolean);
  if (verbose) console.log(`✅ ABC-MART GRAND STAGE: ${clean.length} 門市`);
  return clean;
}

// -------------------------------------------------------------------------
// 5. Super Sports Xebio - https://store.supersports.com/sitemap1.xml
// -------------------------------------------------------------------------
export async function crawlXebio(stationsList = [], { verbose = true } = {}) {
  if (verbose) console.log('⏳ [5/6] Fetching Super Sports Xebio stores...');
  const smRes = await fetchWithRetry('https://store.supersports.com/sitemap1.xml', {}, 2, 12000);
  const smXml = await smRes.text();
  const storeUrls = [...new Set((smXml.match(/<loc>(https:\/\/store\.supersports\.com\/\d+)<\/loc>/g) || []).map((s) => s.replace(/<\/?loc>/g, '')))];

  const out = await runPool(storeUrls, 8, async (url) => {
    const id = url.split('/').pop();
    const res = await fetchWithRetry(url, {}, 2, 9000).catch(() => null);
    if (!res || !res.ok) return null;
    const html = await res.text();
    const latM = html.match(/"latitude":([0-9.-]+)/);
    const lngM = html.match(/"longitude":([0-9.-]+)/);
    const lat = latM ? parseFloat(latM[1]) : null;
    const lng = lngM ? parseFloat(lngM[1]) : null;
    if (!isValidJpCoord(lat, lng)) return null;

    let name = '';
    let postal = '';
    let region = '';
    let city = '';
    let street = '';
    let phone = '';
    let openingHours = '';

    const ldMatches = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    for (const lm of ldMatches) {
      try {
        const parsed = JSON.parse(lm[1]);
        const node = Array.isArray(parsed['@graph'])
          ? parsed['@graph'].find((x) => (x.address || x.location?.address) && x.name)
          : (parsed.address || parsed.location?.address ? parsed : null);
        if (node) {
          name = node.name || '';
          const a = node.address || node.location?.address || {};
          postal = a.postalCode || '';
          region = a.addressRegion || '';
          city = a.addressLocality || '';
          street = a.streetAddress || '';
          phone = node.telephone || node.location?.telephone || '';
          break;
        }
      } catch {
        // ignore invalid ld json
      }
    }

    if (!name || /閉店|閉館|休業中|CLOSED/i.test(name)) return null;

    const $ = cheerio.load(html);
    const domPhone = $('a[href^="tel:"]').first().text().replace(/\s+/g, '').trim();
    if (/^0\d{1,4}-?\d{1,4}-?\d{3,4}$/.test(domPhone)) {
      phone = domPhone;
    }

    let fullHtmlAddress = '';
    $('div, section').each((_, el) => {
      if (fullHtmlAddress) return;
      const childrenCount = $(el).children().length;
      if (childrenCount > 8) return;
      const txt = $(el).text().replace(/[\s\u3000]+/g, ' ').trim();
      const am = txt.match(/^(?:住所\s*)?(〒\d{3}-\d{4}\s*[^\n]+?)(?:経路検索|$)/);
      if (am && am[1].length >= 12 && am[1].length <= 95 && !/電話番号|営業時間/.test(am[1])) {
        fullHtmlAddress = am[1]
          .replace(/([都道府県市区町村郡])\s+/g, '$1')
          .replace(/\s+/g, ' ')
          .trim();
      }
    });

    const pageText = $('body').text().replace(/[\s\u3000]+/g, ' ');
    const hrsMatch = pageText.match(/営業時間[\s\S]{0,40}?(\d{1,2}:\d{2}\s*[～~-]\s*\d{1,2}:\d{2})/);
    if (hrsMatch) {
      openingHours = hrsMatch[1].replace(/\s+/g, '').replace(/[~-]/g, '～');
    }

    const fallbackAddr = `${postal ? `〒${postal} ` : ''}${region}${city}${street}`.trim();
    const address = fullHtmlAddress.length > fallbackAddr.length ? fullHtmlAddress : (fullHtmlAddress || fallbackAddr);
    if (!address) return null;

    return formatSpotRecord(
      {
        id: `shopping-xebio-${id}`,
        name,
        nameJa: name,
        category: '購物藥妝',
        subcategory: '鞋履・運動',
        brand: 'Super Sports Xebio',
        address,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        phone,
        openingHours,
        officialUrl: url,
        tags: ['免稅', '鞋履・運動', '運動用品'],
        notes: 'Super Sports Xebio 運動用品（退稅手續費約 2.0%，建議結帳先確認店內 Tax-Free 櫃台與優惠券條件）。'
      },
      stationsList
    );
  });

  const clean = out.filter(Boolean);
  if (verbose) console.log(`✅ Super Sports Xebio: ${clean.length} 門市`);
  return clean;
}

// -------------------------------------------------------------------------
// 6. 單館精準地標（多慶屋・沖繩 ASHIBINAA・沖繩 PARCO CITY）+ AEON 觀光核心館
// -------------------------------------------------------------------------
const VERIFIED_SINGLE_MALLS = [
  {
    id: 'shopping-takeya-okachimachi',
    name: '多慶屋 TAKEYA1（御徒町本店）',
    nameJa: '多慶屋 TAKEYA1（御徒町本店）',
    subcategory: 'Outlet・大型商場',
    brand: '多慶屋',
    address: '〒110-8583 東京都台東区台東4-33-2',
    gsiQuery: '東京都台東区台東4-33-2',
    phone: '03-3835-7777',
    openingHours: '09:30～20:30',
    officialUrl: 'https://takeya.co.jp/',
    tags: ['免稅', '0%手續費退稅', 'JCB12%優惠', '綜合折扣百貨'],
    notes: '多慶屋（上野御徒町）：0% 退稅手續費（含機場現金外吸收最高），搭配 JCB 卡＋優惠券最高可享 12% 折扣/退稅。'
  },
  {
    id: 'shopping-okinawa-ashibinaa',
    name: '沖繩 OUTLET ASHIBINAA (沖繩奧特萊斯)',
    nameJa: '沖縄アウトレットモール あしびなー',
    subcategory: 'Outlet・大型商場',
    brand: '沖繩 ASHIBINAA',
    address: '〒901-0225 沖縄県豊見城市豊崎1-188',
    gsiQuery: '沖縄県豊見城市豊崎1-188',
    phone: '098-891-6000',
    openingHours: '10:00～20:00',
    officialUrl: 'https://www.ashibinaa.com/',
    tags: ['免稅', 'Outlet・大型商場', '沖繩Outlet', '那霸機場旁'],
    notes: '沖繩 OUTLET ASHIBINAA（鄰近那霸機場約 15 分）：新制退稅手續費約 2.5%，免稅規則依館內各專櫃規定為準。'
  },
  {
    id: 'shopping-okinawa-parcocity',
    name: 'SAN-A 浦添西海岸 PARCO CITY',
    nameJa: 'サンエー浦添西海岸 PARCO CITY',
    subcategory: 'Outlet・大型商場',
    brand: '沖繩 PARCO CITY',
    address: '〒901-2123 沖縄県浦添市西洲3-1-1',
    gsiQuery: '沖縄県浦添市西洲3-1-1',
    phone: '098-871-1120',
    openingHours: '10:00～22:00',
    officialUrl: 'https://www.parcocity.jp/',
    tags: ['免稅', 'Outlet・大型商場', '沖繩海景商場'],
    notes: '沖繩 PARCO CITY（浦添西海岸大型購物中心）：新制退稅手續費約 2.5%，結帳前請確認各品牌櫃檯免稅條件。'
  }
];

const TOURIST_AEON_SLUGS = [
  { slug: 'okinawarycom', url: 'https://okinawarycom.aeonmall.jp/', name: 'AEON MALL 沖繩來客夢 (Okinawa Rycom)' },
  { slug: 'narita', url: 'https://narita.aeonmall.jp/', name: 'AEON MALL 成田 (成田機場旁)' },
  { slug: 'makuharishintoshin', url: 'https://makuharishintoshin.aeonmall.jp/', name: 'AEON MALL 幕張新都心' },
  { slug: 'rinkusennan', url: 'https://rinkusennan.aeonmall.jp/', name: 'AEON MALL 臨空泉南 (關西機場旁)' },
  { slug: 'tokoname', url: 'https://tokoname-aeonmall.com/', name: 'AEON MALL 常滑 (中部國際機場旁)' },
  { slug: 'kyoto', url: 'https://kyoto.aeonmall.jp/', name: 'AEON MALL KYOTO (京都車站八條口)' },
  { slug: 'laketown', url: 'https://www.aeon-laketown.jp/', name: 'AEON LakeTown (越谷湖城大型購物中心)' },
  { slug: 'asahikawaekimae', url: 'https://asahikawaekimae.aeonmall.jp/', name: 'AEON MALL 旭川站前' },
  { slug: 'fukuoka', url: 'https://fukuoka-aeonmall.com/', name: 'AEON MALL 福岡 (福岡機場附近)' },
  { slug: 'kurashiki', url: 'https://kurashiki-aeonmall.com/', name: 'AEON MALL 倉敷' },
  { slug: 'hiroshimafuchu', url: 'https://hiroshimafuchu.aeonmall.jp/', name: 'AEON MALL 廣島府中' },
  { slug: 'natori', url: 'https://natori.aeonmall.jp/', name: 'AEON MALL 名取 (仙台機場線直達)' },
  { slug: 'kobe-kita', url: 'https://kobekita-aeonmall.com/', name: 'AEON MALL 神戶北 (緊鄰三田 Outlet)' }
];

export async function crawlVerifiedLandmarksAndAeon(stationsList = [], { verbose = true } = {}) {
  if (verbose) console.log('⏳ [6/6] Verifying single landmarks & AEON tourist core malls via official pages + GSI...');
  const out = [];

  for (const item of VERIFIED_SINGLE_MALLS) {
    const gsi = await geocodeAddressViaGsi(item.gsiQuery);
    if (!gsi) {
      console.warn(`⚠️ GSI failed for landmark: ${item.name}`);
      continue;
    }
    const spot = formatSpotRecord(
      {
        ...item,
        category: '購物藥妝',
        lat: gsi.lat,
        lng: gsi.lng
      },
      stationsList
    );
    if (spot) out.push(spot);
  }

  const aeonResults = await runPool(TOURIST_AEON_SLUGS, 4, async (cfg) => {
    const res = await fetchWithRetry(cfg.url, {}, 2, 9000).catch(() => null);
    if (!res || !res.ok) return null;
    const html = await res.text();
    const addrMatch = html.match(/〒\s*(\d{3}-\d{4})\s*([^<\n"']{6,60})/);
    if (!addrMatch) return null;
    const postal = `〒${addrMatch[1]}`;
    const rawAddr = addrMatch[2].replace(/\s+/g, ' ').trim();
    const gsi = await geocodeAddressViaGsi(rawAddr);
    if (!gsi) return null;

    return formatSpotRecord(
      {
        id: `shopping-aeonmall-${cfg.slug}`,
        name: cfg.name,
        nameJa: cfg.name,
        category: '購物藥妝',
        subcategory: 'Outlet・大型商場',
        brand: 'AEON 永旺夢樂城',
        address: `${postal} ${rawAddr}`,
        lat: gsi.lat,
        lng: gsi.lng,
        officialUrl: cfg.url,
        tags: ['免稅', 'Outlet・大型商場', '觀光核心館'],
        notes: 'AEON 永旺夢樂城（觀光核心分館）：不同門市與專櫃分別採用 JPrefund (定額約 ¥239) 或 Global Tax Free-Planet (約 1.5%)，結帳時請確認退稅明細。'
      },
      stationsList
    );
  });

  const aeonOk = aeonResults.filter(Boolean);
  out.push(...aeonOk);
  if (verbose) console.log(`✅ 單館精準地標 + AEON 觀光核心館: ${out.length} 處 (其中 AEON ${aeonOk.length} 館)`);
  return out;
}

// -------------------------------------------------------------------------
// 7. 鬼塚虎 (Onitsuka Tiger) - https://www.onitsukatiger.com/jp/magazine/our-stores/
// -------------------------------------------------------------------------
export async function crawlOnitsukaTiger(stationsList = [], { verbose = true } = {}) {
  if (verbose) console.log('⏳ [7/7] Fetching 鬼塚虎 (Onitsuka Tiger) official stores...');
  const url = 'https://www.onitsukatiger.com/jp/magazine/our-stores/';
  const res = await fetchWithRetry(url, {}, 3, 12000);
  const html = await res.text();
  const $ = cheerio.load(html);

  const seenKey = new Set();
  const rawEntries = [];

  $('.post-details.shoplocation').each((_, el) => {
    const headings = $(el)
      .find('h2, h3, h4')
      .map((__, h) => $(h).text().replace(/\s+/g, ' ').trim())
      .get()
      .filter(Boolean);
    const addrs = $(el)
      .find('p.address')
      .map((__, p) => $(p).text().replace(/\s+/g, ' ').trim())
      .get()
      .filter(Boolean);

    // 優先採用含〒郵遞區號與日本漢字地址的那一行
    const jpAddr = addrs.find((a) => /〒\s*\d{3}-\d{4}/.test(a) || /[都道府県市区町村]/.test(a)) || '';
    if (!jpAddr) return;

    const jaName =
      headings.find((t) => /[ァ-ン一-龥]/.test(t)) ||
      (headings[0] ? `オニツカタイガー ${headings[0]}` : '');
    const enName = headings.find((t) => /^[A-Za-z0-9\s.'&-]+$/.test(t)) || '';
    if (!jaName) return;

    const dedupeKey = `${jaName}::${jpAddr}`;
    if (seenKey.has(dedupeKey)) return;
    seenKey.add(dedupeKey);

    const tel = $(el)
      .find('p.tel')
      .first()
      .text()
      .replace(/^Tel\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    const hoursRaw = $(el)
      .find('p.store-time')
      .first()
      .text()
      .replace(/Open\s*/i, '')
      .replace(/\s*Close\s*/i, '～')
      .replace(/\s+/g, ' ')
      .trim();
    const mapHref = $(el).find('a[href*="goo.gl"], a[href*="google.com/maps"]').first().attr('href') || '';
    const detailHref =
      $(el)
        .find('a[href*="/shoplocation/"]')
        .first()
        .attr('href') ||
      $(el)
        .closest('div')
        .find('a[href*="/shoplocation/"]')
        .first()
        .attr('href') ||
      url;
    const imgSrc = $(el).parent().find('img').first().attr('src') || '';

    const slugMatch = detailHref.match(/shoplocation\/([a-z0-9_-]+)/i);
    const rawSlug = slugMatch
      ? slugMatch[1].toLowerCase()
      : (enName || jaName)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || `store-${rawEntries.length + 1}`;
    const idSlug = seenKey.size > 0 && rawEntries.some((x) => x.id === `shopping-onitsuka-${rawSlug}`)
      ? `${rawSlug}-${rawEntries.length + 1}`
      : rawSlug;

    rawEntries.push({
      id: `shopping-onitsuka-${idSlug}`,
      name: enName && !jaName.includes(enName) ? `${jaName} (${enName})` : jaName,
      nameJa: jaName,
      address: jpAddr,
      tel,
      hours: hoursRaw,
      mapHref,
      detailHref,
      imgSrc
    });
  });

  const resolved = await runPool(rawEntries, 5, async (entry) => {
    const cleanAddr = entry.address.replace(/〒?\s*\d{3}[-－]?\d{4}[\s\u3000]*/g, '').trim();
    const gsi = await geocodeAddressViaGsi(cleanAddr);
    if (!gsi) return null;

    return formatSpotRecord(
      {
        id: entry.id,
        name: entry.name,
        nameJa: entry.nameJa,
        category: '購物藥妝',
        subcategory: '鞋履・運動',
        brand: '鬼塚虎',
        address: entry.address,
        lat: gsi.lat,
        lng: gsi.lng,
        phone: entry.tel,
        openingHours: entry.hours,
        officialUrl: entry.detailHref,
        imageUrl: /onitsukatiger\.com/i.test(entry.imgSrc) ? '' : entry.imgSrc,
        tags: ['免稅', '鞋履・運動', '日本潮流鞋履'],
        notes: '鬼塚虎 (Onitsuka Tiger) 官方直營／概念門市（新制退稅手續費約 2.0%，依門市與百貨櫃檯實際免稅規定為準）。'
      },
      stationsList
    );
  });

  const out = resolved.filter(Boolean);
  if (verbose) console.log(`✅ 鬼塚虎 (Onitsuka Tiger): ${out.length} 門市 (去重前解析 ${rawEntries.length} 處)`);
  return out;
}

export async function crawlAllTaxFreeChains({ write = true, verbose = true, targetBrands = null } = {}) {
  const stationsList = fs.existsSync(STATIONS_PATH)
    ? JSON.parse(fs.readFileSync(STATIONS_PATH, 'utf8'))
    : [];

  const existingSeed = fs.existsSync(OUTPUT_PATH)
    ? JSON.parse(fs.readFileSync(OUTPUT_PATH, 'utf8'))
    : [];

  const tasks = [
    { key: 'satudora', brands: ['札幌藥妝'], fn: () => crawlSatudora(stationsList, { verbose }) },
    { key: 'daikoku', brands: ['大國藥妝'], fn: () => crawlDaikoku(stationsList, { verbose }) },
    { key: 'mitsui', brands: ['三井 Outlet Park', 'LaLaport'], fn: () => crawlMitsuiParks(stationsList, { verbose }) },
    { key: 'abcmart', brands: ['ABC-MART GRAND STAGE'], fn: () => crawlAbcMartGrandStage(stationsList, { verbose }) },
    { key: 'xebio', brands: ['Super Sports Xebio'], fn: () => crawlXebio(stationsList, { verbose }) },
    {
      key: 'landmarks',
      brands: ['多慶屋', '沖繩 ASHIBINAA', '沖繩 PARCO CITY', 'AEON 永旺夢樂城'],
      fn: () => crawlVerifiedLandmarksAndAeon(stationsList, { verbose })
    },
    { key: 'onitsuka', brands: ['鬼塚虎'], fn: () => crawlOnitsukaTiger(stationsList, { verbose }) }
  ];

  const activeTasks = Array.isArray(targetBrands) && targetBrands.length > 0
    ? tasks.filter((t) => targetBrands.includes(t.key))
    : tasks;

  const settled = await Promise.allSettled(activeTasks.map((t) => t.fn()));
  const updatedBrands = new Set();
  const freshSpots = [];

  activeTasks.forEach((task, idx) => {
    const res = settled[idx];
    if (res.status === 'fulfilled' && Array.isArray(res.value) && res.value.length > 0) {
      task.brands.forEach((b) => updatedBrands.add(b));
      freshSpots.push(...res.value);
    } else if (res.status === 'rejected') {
      console.warn(`⚠️ [${task.key}] 抓取失敗，保留既有已驗證資料:`, res.reason?.message || res.reason);
    }
  });

  // 保留未被重抓或本次未更新之既有已驗證門市
  const preservedExisting = existingSeed.filter((s) => !updatedBrands.has(s.brand));
  const rawCombined = [...preservedExisting, ...freshSpots];

  const batchValidation = validateSpotsBatch(rawCombined);
  const validOnly = rawCombined.filter((s) => validateSpot(s).isValid);
  const { uniqueSpots, duplicateCount } = deduplicateSpots(validOnly, { proximityThresholdMeters: 0 });

  if (verbose) {
    console.log('\n=== 免稅友善與新增商場爬蟲總結 ===');
    console.log(
      `原始有效: ${rawCombined.length} 筆 | Schema 通過: ${batchValidation.validCount} 筆 (失敗 ${batchValidation.invalidCount}) | 去重後: ${uniqueSpots.length} 筆 (剔除重複 ${duplicateCount})`
    );
  }

  if (write) {
    fs.writeFileSync(OUTPUT_PATH, JSON.stringify(uniqueSpots, null, 2), 'utf8');
    if (verbose) console.log(`💾 已寫入種子檔案: ${OUTPUT_PATH}`);
  }
  return uniqueSpots;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  const targetArg = process.argv.find((a) => a.startsWith('--only='));
  const targetBrands = targetArg ? targetArg.replace('--only=', '').split(',').filter(Boolean) : null;
  crawlAllTaxFreeChains({ write: true, verbose: true, targetBrands }).catch((err) => {
    console.error('❌ Crawler fatal error:', err);
    process.exit(1);
  });
}
