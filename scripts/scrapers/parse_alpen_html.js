/**
 * =========================================================================
 * Alpen Group (アルペン / スポーツデポ / ゴルフ5 / Alpen TOKYO) 離線 HTML 解析器
 * =========================================================================
 * 讀取使用者本機儲存之 `店舗一覧.html`（無任何反爬繞過），
 * 解析全數 457 處門市官方店名、營業時間、電話、地址與 Google Maps 經緯度，
 * 搭配車站主檔比對與 Schema 驗證後輸出至 `src/data/alpen_seed.json`。
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import * as cheerio from 'cheerio';
import { formatSpotRecord } from './crawler_utils.js';
import { validateSpot, validateSpotsBatch, JAPAN_BOUNDS } from '../core/validator.js';
import { deduplicateSpots } from '../core/dedupe.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const DEFAULT_HTML_PATH = path.join(PROJECT_ROOT, '店舗一覧.html');
const STATIONS_PATH = path.join(PROJECT_ROOT, 'src/data/stations.json');
const OUTPUT_PATH = path.join(PROJECT_ROOT, 'src/data/alpen_seed.json');

export function parseAlpenFromHtml(htmlText, stationsList = [], { verbose = true } = {}) {
  const $ = cheerio.load(htmlText);
  const rawSpots = [];

  $('.p-shop-item').each((idx, el) => {
    const name = $(el).find('.realShopName').text().replace(/\s+/g, ' ').trim();
    const hours = $(el)
      .find('.p-shop-item__openinghours')
      .text()
      .replace(/^営業時間\s*[:：]?\s*/, '')
      .replace(/~/g, '～')
      .replace(/\s+/g, ' ')
      .trim();
    const phone = $(el)
      .find('.p-shop-item__phonenumber')
      .text()
      .replace(/^電話番号\s*[:：]?\s*/, '')
      .replace(/\s+/g, ' ')
      .trim();
    const addr = $(el).find('.p-shop-item__addr').text().replace(/\s+/g, ' ').trim();
    const detailUrl = $(el).find('a.p-shop-item__button--detail').attr('href') || '';
    const mapUrl = $(el).find('a.p-shop-item__button--map').attr('href') || '';
    const rsidMatch = detailUrl.match(/rsid=(\d+)/i);
    const coordMatch = mapUrl.match(/q=@?([0-9.-]+),([0-9.-]+)/);

    if (!name || !addr || !coordMatch) return;
    const lat = parseFloat(coordMatch[1]);
    const lng = parseFloat(coordMatch[2]);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < JAPAN_BOUNDS.minLat ||
      lat > JAPAN_BOUNDS.maxLat ||
      lng < JAPAN_BOUNDS.minLng ||
      lng > JAPAN_BOUNDS.maxLng
    ) {
      return;
    }

    const rsid = rsidMatch ? rsidMatch[1] : `idx-${idx + 1}`;
    const hasTaxFreeBadge = $(el).find('ul.p-shop-detail-tax-free').length > 0;
    const isFlagship = /Alpen\s*(TOKYO|NAGOYA|FUKUOKA)|フラッグシップ/i.test(name);
    const tags = ['鞋履・運動', '運動用品', 'Alpen Group'];
    if (hasTaxFreeBadge) tags.unshift('免稅');
    if (isFlagship) tags.push('旗艦總店');

    const spot = formatSpotRecord(
      {
        id: `shopping-alpen-${rsid}`,
        name,
        nameJa: name,
        category: '購物藥妝',
        subcategory: '鞋履・運動',
        brand: 'Alpen',
        address: addr,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        phone,
        openingHours: hours,
        officialUrl: detailUrl || 'https://store.alpen-group.jp/Form/RealShop/ShopList.aspx',
        tags,
        notes: 'Alpen 運動用品集團門市（含 Sports DEPO、Alpen Outdoors、GOLF5、Alpen TOKYO）：新制退稅手續費約 2.0%，可併用 10% 免稅 + 5% OFF 遊客優惠券。'
      },
      stationsList
    );

    if (spot) rawSpots.push(spot);
  });

  const batchValidation = validateSpotsBatch(rawSpots);
  const validOnly = rawSpots.filter((s) => validateSpot(s).isValid);
  const { uniqueSpots, duplicateCount } = deduplicateSpots(validOnly, { proximityThresholdMeters: 0 });

  if (verbose) {
    console.log(
      `✅ Alpen Group 解析完成：原始 ${rawSpots.length} 筆 | Schema 通過 ${batchValidation.validCount} 筆 | 去重後 ${uniqueSpots.length} 筆 (重複 ${duplicateCount})`
    );
  }
  return uniqueSpots;
}

export function buildAlpenSeed({
  htmlPath = DEFAULT_HTML_PATH,
  outputPath = OUTPUT_PATH,
  verbose = true
} = {}) {
  if (!fs.existsSync(htmlPath)) {
    throw new Error(`找不到本機 HTML 檔案：${htmlPath}`);
  }
  const html = fs.readFileSync(htmlPath, 'utf8');
  const stationsList = fs.existsSync(STATIONS_PATH)
    ? JSON.parse(fs.readFileSync(STATIONS_PATH, 'utf8'))
    : [];

  const uniqueSpots = parseAlpenFromHtml(html, stationsList, { verbose });
  fs.writeFileSync(outputPath, JSON.stringify(uniqueSpots, null, 2), 'utf8');
  if (verbose) console.log(`💾 已寫入種子檔案: ${outputPath}`);
  return uniqueSpots;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  buildAlpenSeed({ verbose: true });
}
