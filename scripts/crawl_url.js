import fs from 'fs';
import path from 'path';
import dns from 'dns/promises';
import net from 'net';
import * as cheerio from 'cheerio';

const PRIVATE_HOST_REGEX = /^(localhost|localhost\.|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?|0\.0\.0\.0)/i;

function isPrivateOrReservedIp(ip) {
  const cleanIp = String(ip || '').replace(/^\[|\]$/g, '');
  const version = net.isIP(cleanIp);
  if (version === 4) {
    const parts = cleanIp.split('.').map((n) => parseInt(n, 10));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true;
    return false;
  }
  if (version === 6) {
    const lower = cleanIp.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(lower.slice(7));
    }
    if (/^(fc|fd)[0-9a-f]{2}:/i.test(lower)) return true; // ULA
    if (/^fe[89ab][0-9a-f]:/i.test(lower)) return true; // Link-local
    return false;
  }
  return false;
}

async function validateSafeHttpUrl(rawUrl, lookupFn = dns.lookup) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`無效的網址格式: ${rawUrl}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`不允許的 URL 協議: ${parsed.protocol}`);
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (PRIVATE_HOST_REGEX.test(host) || isPrivateOrReservedIp(host)) {
    throw new Error(`基於安全防護，禁止存取內部網路位址: ${parsed.hostname}`);
  }
  if (!net.isIP(host) && typeof lookupFn === 'function') {
    const records = await lookupFn(host, { all: true });
    for (const rec of records || []) {
      if (isPrivateOrReservedIp(rec.address)) {
        throw new Error(`基於安全防護，DNS 解析指向內部網路位址: ${rec.address}`);
      }
    }
  }
  return parsed.href;
}

const args = process.argv.slice(2);
let targetUrl = '';
let targetCategory = '飯店';
let customName = '';
let fromQueue = false;

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--url' && args[i + 1]) targetUrl = args[++i];
  if (args[i] === '--category' && args[i + 1]) targetCategory = args[++i];
  if (args[i] === '--name' && args[i + 1]) customName = args[++i];
  if (args[i] === '--from-queue') fromQueue = true;
}

const GAS_WEBHOOK_URL = process.env.GAS_WEBHOOK_URL;
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || '';

async function geocodeAddress(address) {
  try {
    const cleanAddr = address.replace(/^〒\d{3}-\d{4}\s*/, '').trim();
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(cleanAddr)}&countrycodes=jp&limit=1`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'JapanTravelMapGuide/1.0 (contact: info@example.com)' }
    });
    const data = await res.json();
    if (data && data.length > 0) {
      return {
        lat: parseFloat(data[0].lat),
        lng: parseFloat(data[0].lon)
      };
    }
  } catch (err) {
    console.warn('[WARN] Geocoding failed:', err.message);
  }
  return null;
}

async function fetchSafeHtml(rawUrl, options = {}) {
  const maxRedirects = 5;
  let currentUrl = await validateSafeHttpUrl(rawUrl, options.lookupFn);
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const res = await fetch(currentUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(15000)
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) throw new Error(`HTTP ${res.status} redirect missing Location`);
      const nextUrl = new URL(location, currentUrl).href;
      currentUrl = await validateSafeHttpUrl(nextUrl, options.lookupFn);
      continue;
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  }
  throw new Error('Too many redirects');
}

async function scrapeUrl(url, category = '飯店', options = {}) {
  let safeUrl;
  try {
    safeUrl = await validateSafeHttpUrl(url, options.lookupFn);
  } catch (e) {
    console.error('URL 安全驗證失敗:', e.message);
    return null;
  }

  console.log(`\n🔍 正在分析網址: ${safeUrl} (類別: ${category})`);

  let html = '';
  try {
    html = await fetchSafeHtml(safeUrl, options);
  } catch (e) {
    console.error('抓取網頁失敗:', e.message);
    return null;
  }

  const $ = cheerio.load(html);

  // 1. Check for JSON-LD structured metadata
  let schemaData = null;
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).html());
      if (parsed['@type'] || parsed['@graph']) {
        schemaData = parsed['@graph'] ? parsed['@graph'][0] : parsed;
      }
    } catch (_) {}
  });

  // 2. Extract OpenGraph & meta
  const ogTitle = $('meta[property="og:title"]').attr('content') || $('title').text() || '';
  const ogImage = $('meta[property="og:image"]').attr('content') || '';
  const ogDesc = $('meta[property="og:description"]').attr('content') || $('meta[name="description"]').attr('content') || '';

  // 3. Name
  const name = customName || schemaData?.name || ogTitle.split(/[-|_]/)[0].trim() || '未知名稱';
  
  // 4. Address & Postal Code
  let address = '';
  if (schemaData?.address) {
    if (typeof schemaData.address === 'string') {
      address = schemaData.address;
    } else {
      const a = schemaData.address;
      address = `${a.postalCode ? '〒' + a.postalCode + ' ' : ''}${a.addressRegion || ''}${a.addressLocality || ''}${a.streetAddress || ''}`;
    }
  }

  if (!address) {
    // Search text body for Japanese address patterns
    const bodyText = $('body').text();
    const addrMatch = bodyText.match(/(?:〒\d{3}-\d{4}\s*)?(?:東京都|北海道|大阪府|京都府|.{2,3}縣|.{2,3}県)[^\n\r<>"']{5,40}/);
    if (addrMatch) {
      address = addrMatch[0].trim();
    }
  }

  // 5. Phone
  let phone = schemaData?.telephone || '';
  if (!phone) {
    const phoneMatch = $('body').text().match(/0\d{1,4}-\d{1,4}-\d{3,4}/);
    if (phoneMatch) phone = phoneMatch[0];
  }

  // 6. Coordinates (Lat, Lng)
  let lat = schemaData?.geo?.latitude || null;
  let lng = schemaData?.geo?.longitude || null;

  if (!lat || !lng) {
    // Try Google Maps link in page
    const mapLink = $('a[href*="maps.google"], a[href*="goo.gl/maps"]').attr('href') || '';
    const coordMatch = mapLink.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || mapLink.match(/q=(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (coordMatch) {
      lat = parseFloat(coordMatch[1]);
      lng = parseFloat(coordMatch[2]);
    }
  }

  if ((!lat || !lng) && address) {
    console.log(`嘗試透過 OpenStreetMap 查詢地址經緯度: ${address}...`);
    const geo = await geocodeAddress(address);
    if (geo) {
      lat = geo.lat;
      lng = geo.lng;
    }
  }

  // Skip if coordinates could not be resolved
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng)) || !lat || !lng) {
    console.warn(`[WARN] 無法取得有效經緯度，略過寫入: ${safeUrl}`);
    return null;
  }

  // 7. Nearest Station and Walking Minutes
  let nearestStation = '車站附近';
  let walkMinutes = 5;
  const stationMatch = $('body').text().match(/([^\s]+?(?:站|駅))(?:\s*徒[步歩]|\s*步行)?\s*(\d+)\s*分/);
  if (stationMatch) {
    nearestStation = stationMatch[1];
    walkMinutes = parseInt(stationMatch[2], 10);
  }

  // Extract Prefecture from address
  const prefMatch = address.match(/(東京都|北海道|大阪府|京都府|.{2,3}縣|.{2,3}県)/);
  const prefecture = prefMatch ? prefMatch[1] : '東京都';

  const spot = {
    id: `custom-${Date.now()}`,
    category: category,
    brand: category === '便利商店' ? (name.match(/(7-Eleven|Lawson|FamilyMart|全家)/i)?.[0] || '便利商店') : '',
    name: name,
    nameJa: schemaData?.alternateName || name,
    region: '日本',
    prefecture: prefecture,
    nearestStation: nearestStation,
    stationAccess: `鄰近 ${nearestStation} 步行約 ${walkMinutes} 分鐘`,
    walkMinutes: walkMinutes,
    address: address || '日本在地',
    coordinates: `${lat}, ${lng}`,
    lat: Number(lat),
    lng: Number(lng),
    phone: phone,
    bookingUrl: url,
    googleMapUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
    imageUrl: schemaData?.image?.[0] || ogImage || '',
    tags: category,
    notes: ogDesc.slice(0, 100) || `透過爬蟲自動匯入 (${url})`
  };

  console.log('✅ 解析結果:', spot);

  // If GAS Webhook is available, push to Google Sheet
  if (GAS_WEBHOOK_URL) {
    try {
      console.log(`正在將資料寫入 Google Sheet [${category}] 分頁...`);
      const res = await fetch(GAS_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upsert',
          sheetName: category,
          secret: WEBHOOK_SECRET,
          rows: [spot]
        })
      });
      const json = await res.json();
      console.log('Google Sheet 寫入回應:', json);
    } catch (e) {
      console.error('寫入 Google Sheet 失敗:', e.message);
    }
  }

  // Save to local custom_spots.json
  const dataDir = path.resolve('src/data');
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  const customPath = path.join(dataDir, 'custom_spots.json');
  let customSpots = [];
  if (fs.existsSync(customPath)) {
    try { customSpots = JSON.parse(fs.readFileSync(customPath, 'utf8')); } catch (_) {}
  }
  customSpots.push(spot);
  fs.writeFileSync(customPath, JSON.stringify(customSpots, null, 2), 'utf8');
  console.log(`已同步儲存至 ${customPath}`);

  return spot;
}

async function handleQueue() {
  if (!GAS_WEBHOOK_URL) {
    console.error('執行佇列爬取需設定 GAS_WEBHOOK_URL 環境變數！');
    process.exit(1);
  }
  console.log('正在從 Google Sheet 取得待爬取清單...');
  try {
    const queueUrl = new URL(GAS_WEBHOOK_URL);
    queueUrl.searchParams.set('action', 'getQueue');
    if (WEBHOOK_SECRET) queueUrl.searchParams.set('secret', WEBHOOK_SECRET);
    const res = await fetch(queueUrl.href);
    const data = await res.json();
    const queue = data.queue || [];
    console.log(`待爬清單共 ${queue.length} 筆`);
    for (const item of queue) {
      const scraped = await scrapeUrl(item.url, item.category);
      if (!scraped) {
        console.warn(`⚠️ 爬取失敗或略過，保留 PENDING 狀態: ${item.url}`);
        continue;
      }
      // Mark as done only when scrape succeeded
      await fetch(GAS_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'markQueueDone', url: item.url, secret: WEBHOOK_SECRET })
      });
      console.log(`已標記 ${item.url} 為 DONE`);
    }
  } catch (err) {
    console.error('讀取待爬清單失敗:', err.message);
  }
}

async function main() {
  if (fromQueue) {
    await handleQueue();
  } else if (targetUrl) {
    await scrapeUrl(targetUrl, targetCategory);
  } else {
    console.log(`
使用方式：
  1. 爬取單一網址：
     node scripts/crawl_url.js --url "https://example.com/restaurant" --category "美食餐廳"
  
  2. 爬取 Google Sheet「待爬清單」工作表：
     node scripts/crawl_url.js --from-queue
`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
