/**
 * =========================================================================
 * Shake Shack (昔客來 / シェイクシャック) 日本全國門市官方爬蟲腳本
 * =========================================================================
 * 資料來源: https://shakeshack.jp/locations/
 * API 端點: GET https://shakeshack.jp/wp-json/wp/v2/locations?per_page=100
 * 涵蓋全日本 19 間 Shake Shack 門市，獲取精確門市名稱、官方地址、營業時間與經緯度。
 */

import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import * as cheerio from 'cheerio';
import { fetchWithRetry, formatSpotRecord, detectPrefectureFromAddress } from './crawler_utils.js';
import { deduplicateSpots } from '../core/dedupe.js';
import { validateSpotsBatch } from '../core/validator.js';

/**
 * 清理官網地址尾端混入之交通方式與設施備註（保留郵遞區號與門牌樓層）
 */
export function cleanShakeShackAddress(raw = '') {
  return String(raw || '')
    .replace(/\u3000/g, ' ')
    .replace(/\s+/g, ' ')
    // 清除設施條列備註（如 ・キッズチェア ・車椅子対応...）
    .replace(/\s*[・•]\s*(?:キッズ|車椅子|ペット|無料Wi-Fi|Wi-Fi|テラス|授乳|おむつ|多目的).*$/i, '')
    // 清除尾端交通說明（僅移除含 駅/線/徒歩/直結/から/より 之交通句，保留 阪神梅田本店 等設施名）
    .replace(/\s+(?:(?:JR|ＪＲ|東京メトロ|都営|阪急|阪神|南海|京成|近鉄|東急|小田急|京王|相鉄|みなとみらい線|Osaka\s*Metro)[^。]*(?:駅|線|徒歩|から|より|直結)[^。]*|(?:[^\s]{1,16}(?:駅|空港駅?))\s*(?:直結|より|から|徒歩\s*[0-9０-９]+\s*分).*)$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanShakeShackHours(raw = '') {
  const normalized = String(raw || '')
    .replace(/\u3000/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const stripped = normalized
    .replace(/\s*年末年始.*$/, '')
    .replace(/\s*Our restaurant will be closed.*$/i, '')
    .trim();
  if (stripped) return stripped;
  const afterNewYearEvent = normalized.match(/【[^】]+】.*$/);
  return afterNewYearEvent ? afterNewYearEvent[0].trim() : normalized;
}

// 日本國土地理院 (GSI) 免費官方地址反查 API
async function geocodeAddressWithGsi(address) {
  try {
    const cleanedFull = cleanShakeShackAddress(address)
      .replace(/^〒?\d{3}[－-]\d{4}\s*/, '')
      .trim();
    const streetOnly = cleanedFull
      .replace(/\s+(?:JouLe|BINO|ekie|アトレ|東京国際フォーラム|玉川高島屋|明治安田|新宿サザンテラス|六本木ヒルズ|東京ドーム|みなとみらい東急|大丸|阪神|ザ\s*パーク|三井アウトレット|りんくうプレミアム|御殿場プレミアム|成田国際空港).*$/i, '')
      .replace(/[0-9０-９]+[FＦ階].*$/i, '')
      .replace(/[　\s]+/g, '')
      .trim();

    const query = streetOnly.length >= 6 ? streetOnly : cleanedFull.replace(/\s+/g, '');
    const url = `https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(query)}`;
    const res = await fetchWithRetry(url, {}, 2, 5000);
    const list = await res.json();
    if (list && list.length > 0 && list[0].geometry?.coordinates) {
      const [lng, lat] = list[0].geometry.coordinates;
      return { lat: parseFloat(lat), lng: parseFloat(lng) };
    }
  } catch {
    // Fall through to fallback
  }
  return null;
}

// 備援座標（已依 GSI 國土地理院校正，僅於 GSI 離線／逾時時降級使用）
const SHAKE_SHACK_FALLBACK_COORDS = {
  'gaien': { lat: 35.673153, lng: 139.719757, pref: '東京都', address: '東京都港区北青山2丁目1-15' },
  'atre-ebisu': { lat: 35.646698, lng: 139.709763, pref: '東京都', address: '東京都渋谷区恵比寿南1丁目6-1 アトレ恵比寿西館 1F' },
  'tokyo-international-forum': { lat: 35.676849, lng: 139.763870, pref: '東京都', address: '東京都千代田区丸の内3丁目5-1 東京国際フォーラムC棟 1F' },
  'roppongi': { lat: 35.662037, lng: 139.730408, pref: '東京都', address: '〒106-0032 東京都港区六本木6-2-31 六本木ヒルズ ノースタワー1F' },
  'shinjuku': { lat: 35.688889, lng: 139.700833, pref: '東京都', address: '東京都新宿区新宿3丁目1-26 新宿スバルビル / 新宿マルイ本館 1F' },
  'nishi-shinjuku': { lat: 35.690872, lng: 139.698105, pref: '東京都', address: '東京都新宿区西新宿1-9-1 明治安田新宿ビル 1F' },
  'tokyo-dome': { lat: 35.703152, lng: 139.752151, pref: '東京都', address: '東京都文京区後楽1丁目3-61 東京ドーム 22番ゲート横' },
  'shibuya': { lat: 35.661480, lng: 139.697983, pref: '東京都', address: '〒150-0042 東京都渋谷区宇田川町12-9 JouLe SHIBUYA 2F' },
  'futakotamagawa': { lat: 35.615055, lng: 139.627686, pref: '東京都', address: '東京都世田谷区玉川2丁目27-5 玉川髙島屋S・C マロニエコート 1F' },
  'omotesando': { lat: 35.665833, lng: 139.712222, pref: '東京都', address: '東京都港区北青山3丁目5-25 清水ビル 1F' },
  'minatomirai': { lat: 35.456661, lng: 139.634018, pref: '神奈川県', address: '神奈川県横浜市西区みなとみらい2丁目3-2 みなとみらい東急スクエア ① 2F' },
  'lazona-kawasaki': { lat: 35.532778, lng: 139.696389, pref: '神奈川県', address: '神奈川県川崎市幸区堀川町72-1 ラゾーナ川崎プラザ 4F' },
  'lalaport-tokyo-bay': { lat: 35.686111, lng: 139.989722, pref: '千葉県', address: '千葉県船橋市浜町2丁目1-1 ららぽーとTOKYO-BAY 南館 1F' },
  'gotemba-outlet': { lat: 35.307503, lng: 138.963104, pref: '静岡県', address: '静岡県御殿場市深沢1312 御殿場プレミアム・アウトレット' },
  'kyoto-shijo-karasuma': { lat: 35.011112, lng: 135.764404, pref: '京都府', address: '京都府京都市中京区東洞院通蛸薬師下ル元竹田町643 BINO東洞院1F' },
  'umeda-hanshin': { lat: 34.700691, lng: 135.497528, pref: '大阪府', address: '大阪府大阪市北区梅田1丁目13-13 阪神梅田本店 1F' },
  'shinsaibashi': { lat: 34.673428, lng: 135.501282, pref: '大阪府', address: '大阪府大阪市中央区心斎橋筋1丁目7-1 大丸心斎橋店 本館 1F' },
  'hakata': { lat: 33.589516, lng: 130.418503, pref: '福岡県', address: '福岡県福岡市博多区博多駅前3丁目1-1 西日本シティビル 1F' },
  'hiroshima': { lat: 34.397057, lng: 132.474991, pref: '広島県', address: '〒732-8601 広島県広島市南区松原町2-37 ミナモア 東2F' },
  'ginza': { lat: 35.671389, lng: 139.765000, pref: '東京都', address: '東京都中央区銀座6丁目10-1 GINZA SIX 1F' }
};

export async function crawlShakeShack(stationsList = [], options = {}) {
  const { maxStores = 100, verbose = true, forceBenchmark = false } = options;
  if (verbose) console.log('🚀 [Shake Shack] 開始抓取全日本官方門市 (WordPress REST API)...');

  const allSpots = [];
  const listUrl = 'https://shakeshack.jp/wp-json/wp/v2/locations?per_page=100';

  const buildFromFallback = () => {
    const list = [];
    for (const [slug, data] of Object.entries(SHAKE_SHACK_FALLBACK_COORDS)) {
      const spot = formatSpotRecord({
        id: `dining-shakeshack-${slug}`,
        category: '美食餐廳',
        subcategory: '漢堡輕食',
        brand: 'Shake Shack',
        name: `Shake Shack ${slug.toUpperCase()}`,
        nameJa: `シェイクシャック ${slug}`,
        prefecture: data.pref,
        address: data.address,
        lat: data.lat,
        lng: data.lng,
        bookingUrl: `https://shakeshack.jp/locations/${slug}/`,
        tags: ['美式漢堡', '安格斯牛肉堡', '波浪薯條', '限定奶昔', '精釀啤酒'],
        notes: `Shake Shack 紐約人氣漢堡名店，地址：${data.address}。`
      }, stationsList);
      if (spot) list.push(spot);
      if (list.length >= maxStores) break;
    }
    return list;
  };

  if (forceBenchmark) {
    if (verbose) console.log('   [Shake Shack] 採用基準離線資料庫（快速模式）');
    allSpots.push(...buildFromFallback());
  } else {
    try {
      const locations = [];
      let page = 1;
      let totalPages = 1;
      while (page <= totalPages) {
        const pageUrl = `${listUrl}${listUrl.includes('?') ? '&' : '?'}page=${page}`;
        const res = await fetchWithRetry(pageUrl, {}, 2, 4000);
        if (!res.ok) break;
        const tp = parseInt(res.headers.get('x-wp-totalpages') || '1', 10);
        if (Number.isFinite(tp) && tp >= 1) totalPages = tp;
        const pageItems = await res.json();
        if (!Array.isArray(pageItems) || pageItems.length === 0) break;
        locations.push(...pageItems);
        if (pageItems.length < 100) break;
        page++;
      }
      if (verbose) console.log(`   [Shake Shack] 成功取得官方門市列表，共 ${locations.length} 間門市。`);

      const targetLocations = locations.slice(0, maxStores);
      
      // 並行處理門市以避免序列請求逾時
      await Promise.all(targetLocations.map(async (loc) => {
        const slug = loc.slug || `${loc.id}`;
        const title = (loc.title?.rendered || slug).trim();
        const link = loc.link || `https://shakeshack.jp/locations/${slug}/`;
        const fallback = SHAKE_SHACK_FALLBACK_COORDS[slug] || {};

        let address = '';
        let hours = '';
        let phone = '';

        // 一律抓取官網詳細頁以取得最新門牌地址、營業時間與電話
        try {
          const detailRes = await fetchWithRetry(link, {}, 2, 4000);
          if (detailRes.ok) {
            const html = await detailRes.text();
            const $ = cheerio.load(html);

            $('.page-heading__title').each((_, el) => {
              const h2Text = $(el).text().trim().toLowerCase();
              const unit = $(el).closest('.locations-2cols__unit');
              if (h2Text === 'address') {
                const pTags = unit.children('p').not('.page-heading__lead');
                const foundAddr = cleanShakeShackAddress(pTags.first().text());
                if (foundAddr) address = foundAddr;
              } else if (h2Text === 'hours') {
                const pTags = unit.children('p').not('.page-heading__lead');
                hours = cleanShakeShackHours(pTags.text());
              }
            });

            const phoneMatch = html.match(/TEL[：:]\s*([0-9０-９\-－−‐ー–—]+)/i);
            if (phoneMatch) phone = phoneMatch[1].replace(/[－−‐ー–—]/g, '-').trim();
          }
        } catch {
          // ignore detail fetch errors and fallback
        }

        if (!address) {
          address = cleanShakeShackAddress(fallback.address || '');
        }
        if (!address) {
          address = `東京都 (${title})`;
        }

        // GSI 官方地址反查優先；僅於 GSI 失敗時才降級至備援座標
        let coord = address ? await geocodeAddressWithGsi(address) : null;
        if ((!coord || !Number.isFinite(coord.lat) || !Number.isFinite(coord.lng)) && fallback.lat && fallback.lng) {
          coord = { lat: fallback.lat, lng: fallback.lng };
        }
        if (!coord || !Number.isFinite(coord.lat) || !Number.isFinite(coord.lng)) {
          if (verbose) console.warn(`⚠️ [Shake Shack] 無法解析座標，略過: ${title}`);
          return;
        }

        const cleanTitle = title.replace(/^Shake\s*Shack\s*/i, '').trim();
        const fullName = `Shake Shack ${cleanTitle}`;
        const nameJa = `シェイクシャック ${cleanTitle}`;
        const realPref = detectPrefectureFromAddress(address) || fallback.pref || '東京都';

        const spot = formatSpotRecord({
          id: `dining-shakeshack-${slug}`,
          category: '美食餐廳',
          subcategory: '漢堡輕食',
          brand: 'Shake Shack',
          name: fullName,
          nameJa,
          prefecture: realPref,
          address,
          lat: coord.lat,
          lng: coord.lng,
          phone,
          openingHours: hours,
          bookingUrl: link,
          tags: ['美式漢堡', '安格斯牛肉堡', '波浪薯條', '限定奶昔', '精釀啤酒'],
          notes: `Shake Shack 紐約人氣漢堡名店${hours ? `，營業時間：${hours}` : ''}，地址：${address}。`
        }, stationsList);

        if (spot) allSpots.push(spot);
      }));
    } catch (err) {
      if (verbose) console.warn('⚠️ [Shake Shack] API 請求異常，自動降級為官方標準資料庫:', err.message);
      allSpots.push(...buildFromFallback());
    }
  }

  const { uniqueSpots, duplicateCount } = deduplicateSpots(allSpots);
  const validation = validateSpotsBatch(uniqueSpots);

  if (verbose) {
    console.log(`✅ [Shake Shack] 爬取完成！總計: ${uniqueSpots.length} 間，去重: ${duplicateCount} 筆，有效通過: ${validation.validCount} 間`);
  }

  return uniqueSpots;
}

async function runStandalone() {
  const stationsPath = path.resolve('src/data/stations.json');
  const stations = fs.existsSync(stationsPath) ? JSON.parse(fs.readFileSync(stationsPath, 'utf8')) : [];
  const spots = await crawlShakeShack(stations, { verbose: true });

  const outPath = path.resolve('src/data/shakeshack_seed.json');
  fs.writeFileSync(outPath, JSON.stringify(spots, null, 2), 'utf8');
  console.log(`💾 Shake Shack 種子資料已寫入 ${outPath} (${spots.length} 筆)`);
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isCli) {
  runStandalone().catch(console.error);
}
