import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';
import { computeNetTaxRefund, matchTaxFreeBrandRule, TAX_FREE_BRAND_RULES } from '../../src/constants/taxFreeGuide.js';
import { checkScheduleConflict, addManualPinToGroup, exportCollectionsJson } from '../../src/utils/collectionsStorage.js';
import { matchesSpotQuery, normalizePrefecture } from '../../src/utils/search.js';
import { evaluateJapanOpenStatus, extractSpotFeatures } from '../../src/utils/features.js';
import { spotMatchesContextScene } from '../../src/utils/contextModes.js';
import { buildSpotPopupHtml } from '../../src/utils/mapMarkers.js';
import { JAPAN_OFFLINE_STATIONS_GEOJSON, getSpotPinColor } from '../../src/utils/mapGeoJson.js';
import { normalizeStationName, PRECISE_STATION_COORDS } from '../../scripts/core/station_anchors.js';
import { mergeToyokoExistingFields } from '../../scripts/crawl_toyoko.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');

describe('Multi-Perspective Audit v3.1 Regression Suite', () => {
  it('H1: USD 退稅換算不得被 clamp 到 0.01（0.0062 應得約 $62 而非 $100）', () => {
    const res = computeNetTaxRefund({
      taxIncludedJpy: 10000,
      taxRate: 10,
      feeType: 'percent',
      feeValue: 0,
      payoutMethod: 'card_jcb_mc',
      fxRate: 0.0062,
      cardFeePct: 0
    });
    expect(res.convertedGrossPaid).toBeCloseTo(62, 0);
    expect(res.convertedGrossPaid).toBeLessThan(70);
  });

  it('M2: taxFreeGuide inMapBrandId 精確對齊 taxonomy，Kojima 優先於 Bic Camera', () => {
    const sofmap = TAX_FREE_BRAND_RULES.find((r) => r.id === 'sofmap');
    const yodobashi = TAX_FREE_BRAND_RULES.find((r) => r.id === 'yodobashi');
    expect(sofmap.inMapBrandId).toBe('Sofmap (ソフマップ)');
    expect(yodobashi.inMapBrandId).toBe('友都八喜 (Yodobashi)');
    expect(matchTaxFreeBrandRule({ category: '購物藥妝', brand: 'Kojima Bic Camera 門市' })?.id).toBe('kojima');
  });

  it('M1: shinsaibashi / marugame 羅馬拼音命中與大阪府正規化無重複', () => {
    expect(matchesSpotQuery({ name: '心齋橋筋店', brand: '藥妝' }, 'shinsaibashi')).toBe(true);
    expect(matchesSpotQuery({ name: '丸亀製麺 新宿', brand: '丸亀製麺' }, 'marugame')).toBe(true);
    expect(normalizePrefecture('大阪府大阪市', '大阪府大阪市')).toBe('大阪府');
  });

  it('M3 & Phase 3: 祝日排除（祝除く）、括號註解公休與新設施快篩', () => {
    // 2026-11-03 為日本文化の日 (祝日) Tuesday 12:00 JST = 03:00 UTC
    const res = evaluateJapanOpenStatus('平日（祝除く） 10:00-20:00', new Date('2026-11-03T03:00:00Z'));
    expect(res.status).not.toBe('open');
    const feats = extractSpotFeatures({
      category: '飯店',
      tags: ['三溫暖', '夜鳴きそば免費拉麵', 'Welcome Bar', '榻榻米'],
      notes: '無停車場'
    }, { forceRecompute: true });
    expect(feats).toContain('sauna');
    expect(feats).toContain('late_night_ramen');
    expect(feats).toContain('welcome_bar');
    expect(feats).toContain('tatami');
    expect(feats).not.toContain('parking');
    expect(extractSpotFeatures({ category: '便利商店', tags: ['Seven Bank ATM'] }, { forceRecompute: true })).toContain('atm');
  });

  it('M4: contextModes 應支援日文波浪號 〜 (U+301C)', () => {
    expect(spotMatchesContextScene({ category: '美食餐廳', openingHours: '11:00〜23:30' }, 'late_night')).toBe(true);
  });

  it('H8 & M5: addManualPinToGroup 錯誤回傳一致性與 checkScheduleConflict 不略過 L.O.', () => {
    const dummy = { groups: [{ id: 'g1', name: 'G', spotIds: [], notes: {}, schedule: {} }], activeGroupId: 'g1', customSpots: {} };
    const errRes = addManualPinToGroup(dummy, 'g1', { lat: 0, lng: 0, name: 'bad' });
    expect(errRes).toEqual({ state: dummy, spot: null });
    const conflict = checkScheduleConflict({ openingHours: '11:00-15:00 (L.O. 14:30)' }, { day: 1, slot: 'dinner' });
    expect(conflict).toBeTruthy();
    const exported = JSON.parse(exportCollectionsJson(dummy, { taxReceipts: [{ id: 'r1' }] }));
    expect(exported.taxReceipts).toEqual([{ id: 'r1' }]);
  });

  it('Phase 2: Tabelog 彈窗不再顯示飯店藍/官方預約，且離線地圖含 FUK 與 NGO', () => {
    const html = buildSpotPopupHtml({
      category: 'Tabelog名店',
      brand: 'Award 金賞',
      name: 'テスト',
      bookingUrl: 'https://tabelog.com/tokyo/A1301/123/',
      walkMinutes: 4
    });
    expect(html).not.toContain('官方預約');
    expect(html).toContain('Tabelog');
    expect(getSpotPinColor({ category: 'Tabelog名店', brand: 'Award 金賞' })).not.toBe('#00489d');
    const names = JAPAN_OFFLINE_STATIONS_GEOJSON.features.map((f) => f.properties.name);
    expect(names.some((n) => n.includes('FUK'))).toBe(true);
    expect(names.some((n) => n.includes('NGO'))).toBe(true);
  });

  it('Phase 1 資料驗證: station_anchors、APA 10 館偏移修正、函館大國、東橫日文地址與車站 nameJa', () => {
    expect(normalizeStationName('Ebisu站')).toBe('惠比壽站');
    expect(PRECISE_STATION_COORDS['天王寺站']).toBeTruthy();
    expect(PRECISE_STATION_COORDS['惠比壽站']).toBeTruthy();

    const spots = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/spots.json'), 'utf8'));
    const byId = new Map(spots.map((s) => [s.id, s]));

    // 京都 3 間 APA 位於京都 (lat ~34.98, lng ~135.75)
    for (const id of ['apa-no117', 'apa-no136', 'apa-no133']) {
      const s = byId.get(id);
      expect(s.lat).toBeGreaterThan(34.95);
      expect(s.lat).toBeLessThan(35.02);
      expect(s.lng).toBeGreaterThan(135.72);
      expect(s.lng).toBeLessThan(135.79);
    }
    // 室蘭 APA 在北海道、青森駅東 APA 在青森
    expect(byId.get('apa-no341').prefecture).toBe('北海道');
    expect(byId.get('apa-no341').lat).toBeGreaterThan(42);
    expect(byId.get('apa-no216').prefecture).toBe('青森縣');
    expect(byId.get('apa-no216').lat).toBeGreaterThan(40);
    // 函館大國 3 間為北海道
    for (const id of ['shopping-daikoku-654', 'shopping-daikoku-677', 'shopping-daikoku-712']) {
      expect(byId.get(id).prefecture).toBe('北海道');
    }
    // 重複門市已移除
    expect(byId.has('donki-99999150')).toBe(false);
    expect(byId.has('dining-matsuya-0000010186')).toBe(false);
    // 東橫 INN 347 間全具日文地址
    const toyoko = spots.filter((s) => s.brand === '東橫INN');
    expect(toyoko.length).toBeGreaterThanOrEqual(340);
    expect(toyoko.every((s) => /[\u3040-\u30ff\u4e00-\u9faf]/.test(s.address))).toBe(true);
    // 車站清單含 nameJa 與天王寺站
    const stations = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/stations.json'), 'utf8'));
    expect(stations.every((st) => typeof st.nameJa === 'string' && st.nameJa.length > 0)).toBe(true);
    expect(stations.some((st) => st.name === '天王寺站')).toBe(true);
    expect(stations.some((st) => st.name === '惠比壽站')).toBe(true);
  });

  it('crawl_toyoko mergeToyokoExistingFields 保留既有日文地址、nameJa 與車站名避免被英文 API 覆寫', () => {
    const existing = {
      id: 'toyoko-00059',
      address: '〒060-0003 北海道札幌市中央区北3条西1-1-16',
      nameJa: '東横INN札幌駅南口',
      nearestStation: '札幌站',
      openingHours: '15:00-10:00',
      googlePlaceId: 'ChIJ_TEST'
    };
    const incoming = {
      id: 'toyoko-00059',
      address: '〒060-0003 Sapporo city 1-1-16 Kita 3-jo, Nishi, Chuou-ku',
      nameJa: 'Toyoko Inn Hokkaido Sapporo-eki Minami-guchi',
      nearestStation: 'Sapporo站',
      openingHours: '',
      googlePlaceId: ''
    };
    const merged = mergeToyokoExistingFields(incoming, existing);
    expect(merged.address).toBe(existing.address);
    expect(merged.nameJa).toBe(existing.nameJa);
    expect(merged.nearestStation).toBe(existing.nearestStation);
    expect(merged.openingHours).toBe(existing.openingHours);
    expect(merged.googlePlaceId).toBe(existing.googlePlaceId);
    // 若 incoming 本身已有日文，允許正常更新
    const jaIncoming = { ...incoming, address: '〒060-0003 北海道札幌市中央区北3条西1-1-99' };
    expect(mergeToyokoExistingFields(jaIncoming, existing).address).toBe(jaIncoming.address);
  });
});
