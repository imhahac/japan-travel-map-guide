import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';
import {
  parseSuperHotelScript,
  isEligibleJapanSuperHotel,
  parseSuperHotelDetailHtml
} from '../../scripts/scrapers/crawl_superhotel.js';
import {
  parseDormyListHtml,
  determineDormyBrand,
  parseDormyDetailHtml
} from '../../scripts/scrapers/crawl_dormyinn.js';
import { validateSpot } from '../../scripts/core/validator.js';
import { extractSpotFeatures, evaluateJapanOpenStatus } from '../../src/utils/features.js';
import { BRANDS_REGISTRY, determineSubcategory } from '../../src/constants/taxonomy.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');

describe('Hotel Chains Expansion (Super Hotel / Dormy Inn / 御宿野乃)', () => {
  it('1. parseSuperHotelDetailHtml 能略過 BreadcrumbList 並自動反轉寫反之 JSON-LD 經緯度', () => {
    const html = `
      <html>
        <head>
          <script type="application/ld+json">{"@type":"BreadcrumbList","itemListElement":[]}</script>
          <script type="application/ld+json">
          {
            "@type": "Hotel",
            "telephone": "03-1234-5678",
            "image": ["https://www.superhotel.co.jp/sample.jpg"],
            "address": { "postalCode": "104-0061" },
            "geo": { "latitude": "139.767125", "longitude": "35.681236" },
            "openingHoursSpecification": { "opens": "15:00", "closes": "10:00" }
          }
          </script>
        </head>
      </html>
    `;
    const parsed = parseSuperHotelDetailHtml(html);
    expect(parsed.postalCode).toBe('104-0061');
    expect(parsed.telephone).toBe('03-1234-5678');
    expect(parsed.imageUrl).toBe('https://www.superhotel.co.jp/sample.jpg');
    expect(parsed.lat).toBeCloseTo(35.681236, 5);
    expect(parsed.lng).toBeCloseTo(139.767125, 5);
    expect(parsed.openingHours).toBe('Check-in 15:00 / Check-out 10:00');
  });

  it('2. parseSuperHotelScript（純 JSON 解析無 vm）與 isEligibleJapanSuperHotel 正確過濾閉館與海外店', () => {
    const scriptText = `
      function getHotel(id) {
        let ret = {
          "asahikawa": { "is_release": true, "area_number": 1, "prefecture_number": 1, "name": { "ja": "旭川", "tw": "旭川" }, "address": { "ja": "北海道旭川市..." } },
          "omiya": { "is_release": true, "area_number": 3, "prefecture_number": 11, "name": { "ja": "さいたま・大宮駅西口（閉館）" }, "address": { "ja": "埼玉県さいたま市..." } },
          "hanoi": { "is_release": true, "area_number": 11, "prefecture_number": 48, "name": { "ja": "ハノイ" }, "address": { "ja": "Vietnam" } }
        };
        return id ? ret[id] : ret;
      }
    `;
    const parsed = parseSuperHotelScript(scriptText);
    expect(isEligibleJapanSuperHotel('asahikawa', parsed.asahikawa)).toBe(true);
    expect(isEligibleJapanSuperHotel('omiya', parsed.omiya)).toBe(false);
    expect(isEligibleJapanSuperHotel('hanoi', parsed.hanoi)).toBe(false);
  });

  it('3. Dormy Inn 清單解析與御宿野乃獨立品牌拆分正確，且排除首爾海外分館', () => {
    const listHtml = `
      <ul>
        <li><a href="/dormyinn/hotels/nono_asakusa/">天然温泉 凌雲の湯 御宿 野乃 浅草</a></li>
        <li><a href="/dormyinn/hotels/ikebukuro/">天然温泉 豊穣の湯 ドーミーイン池袋</a></li>
        <li><a href="/dormyinn/hotels/gangnam/">DORMY INN SEOUL GANGNAM</a></li>
        <li><a href="/dormyinn/hotels/test_closed/">【閉館】テスト館</a></li>
      </ul>
    `;
    const slugs = parseDormyListHtml(listHtml);
    expect(slugs).toEqual(['nono_asakusa', 'ikebukuro']);
    expect(determineDormyBrand('nono_asakusa', '御宿 野乃 浅草')).toBe('御宿野乃');
    expect(determineDormyBrand('ikebukuro', 'ドーミーイン池袋')).toBe('Dormy Inn');

    const detailHtml = `
      <html>
        <head><title>【公式】天然温泉 凌雲の湯 御宿 野乃 浅草 - 最低価格保証</title></head>
        <body>
          <p>〒111-0032 東京都台東区浅草2-7-20</p>
          <a href="tel:03-5830-0510（予約センター）">03-5830-0510</a>
          <iframe src="https://maps.google.com/maps?pb=!2d139.7945!3d35.7148"></iframe>
          <img src="https://img.dormy-hotels.com/static/dmsimg/media/cms_v2/2026/0624/8463/2000/DMI_001.JPG?w=1920&fit=inside&ext=webp&quality=50" />
          <p>天然温泉 大浴場 サウナ 夜鳴きそば</p>
        </body>
      </html>
    `;
    const detail = parseDormyDetailHtml(detailHtml, 'nono_asakusa');
    expect(detail.brand).toBe('御宿野乃');
    expect(detail.name).toBe('天然温泉 凌雲の湯 御宿 野乃 浅草');
    expect(detail.address).toBe('〒111-0032 東京都台東区浅草2-7-20');
    expect(detail.phone).toBe('03-5830-0510');
    expect(detail.phoneNote).toBe('予約センター');
    expect(detail.imageUrl).toContain('w=800');
    expect(detail.embedLat).toBeCloseTo(35.7148, 4);
    expect(detail.embedLng).toBeCloseTo(139.7945, 4);
    expect(detail.hasOnsen).toBe(true);
    expect(detail.hasPublicBath).toBe(true);
    expect(detail.hasSauna).toBe(true);
    expect(detail.hasYona).toBe(true);
  });

  it('4. superhotel_seed.json 應全數通過 Schema 驗證、無閉館或海外店且具備 free_breakfast 特徵', () => {
    const file = path.join(ROOT, 'src/data/superhotel_seed.json');
    expect(fs.existsSync(file)).toBe(true);
    const spots = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(spots.length).toBeGreaterThanOrEqual(170);

    for (const spot of spots) {
      expect(spot.brand).toBe('Super Hotel');
      expect(spot.category).toBe('飯店');
      expect(spot.subcategory).toBe('商務飯店');
      expect(validateSpot(spot).isValid).toBe(true);
      expect(spot.name).not.toMatch(/閉館|閉店|休業|hanoi|yangon|超级|饭店|函馆|金泽/i);
      const feats = extractSpotFeatures(spot, { forceRecompute: true });
      expect(feats).toContain('free_breakfast');
    }
    const nagahama = spots.find((s) => s.id === 'hotel-superhotel-nagahama');
    expect(nagahama?.phone).toBe('0749-62-9000');
  });

  it('5. dormyinn_seed.json 應正確拆分為 Dormy Inn 與 御宿野乃 雙品牌、無重複座標且多數具官方實拍圖', () => {
    const file = path.join(ROOT, 'src/data/dormyinn_seed.json');
    expect(fs.existsSync(file)).toBe(true);
    const spots = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(spots.length).toBeGreaterThanOrEqual(95);

    const dormySpots = spots.filter((s) => s.brand === 'Dormy Inn');
    const nonoSpots = spots.filter((s) => s.brand === '御宿野乃');
    expect(dormySpots.length).toBeGreaterThanOrEqual(80);
    expect(nonoSpots.length).toBeGreaterThanOrEqual(10);
    expect(dormySpots.length + nonoSpots.length).toBe(spots.length);

    const coordKeys = new Set();
    let realImgCount = 0;
    for (const spot of spots) {
      expect(spot.category).toBe('飯店');
      expect(spot.subcategory).toBe('商務飯店');
      expect(validateSpot(spot).isValid).toBe(true);
      expect(spot.id).not.toMatch(/gangnam|insadong/);
      expect(spot.name).not.toMatch(/最低価格保証|最安値/);
      const ck = `${spot.lat.toFixed(5)},${spot.lng.toFixed(5)}`;
      expect(coordKeys.has(ck)).toBe(false);
      coordKeys.add(ck);
      if (!/unsplash\.com/.test(spot.imageUrl)) realImgCount += 1;
      const feats = extractSpotFeatures(spot, { forceRecompute: true });
      expect(feats).toContain('public_bath');
    }
    expect(realImgCount / spots.length).toBeGreaterThanOrEqual(0.8);
  });

  it('6. BRANDS_REGISTRY、determineSubcategory 與 evaluateJapanOpenStatus 對飯店入住時間防誤判', () => {
    const ids = BRANDS_REGISTRY.map((b) => b.id);
    expect(ids).toContain('Super Hotel');
    expect(ids).toContain('Dormy Inn');
    expect(ids).toContain('御宿野乃');
    expect(determineSubcategory('飯店', 'Super Hotel')).toBe('商務飯店');
    expect(determineSubcategory('飯店', 'Dormy Inn')).toBe('商務飯店');
    expect(determineSubcategory('飯店', '御宿野乃')).toBe('商務飯店');
    expect(evaluateJapanOpenStatus('Check-in 15:00 / Check-out 11:00', new Date('2026-12-21T03:00:00Z')).status).toBe('unknown');
    expect(evaluateJapanOpenStatus('Check-in 15:00 / Check-out 10:00', new Date('2026-12-21T03:00:00Z')).status).toBe('unknown');
  });
});
