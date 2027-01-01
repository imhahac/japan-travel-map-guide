import { describe, it, expect } from 'vitest';
import {
  sanitizeAddressText,
  isGarbageAddress,
  buildGsiQuery,
  extractPrefAndMuni,
  matchesAdminArea,
  classifyGsiPrecision,
  isAcceptablePrecision
} from '../../scripts/core/geocoder.js';

describe('unified geocoder safeguards (AGENTS.md rules #1-#5)', () => {
  it('strips HTML tags, entities, leading 日本、 and duplicate prefectures', () => {
    expect(sanitizeAddressText('東京都墨田区押上1-1-2<br>東京スカイツリータウン')).toBe('東京都墨田区押上1-1-2 東京スカイツリータウン');
    expect(sanitizeAddressText('日本、〒104-0061 東京都中央区銀座7-8-13')).toBe('〒104-0061 東京都中央区銀座7-8-13');
    expect(sanitizeAddressText('北海道北海道札幌市中央区北1条西1丁目')).toBe('北海道札幌市中央区北1条西1丁目');
  });

  it('flags non-address garbage strings (POP-UP banners, transit info, link text)', () => {
    expect(isGarbageAddress('大河幻想ラジオドラマ「魔道祖師」POP UP STORE in ロフト')).toBe(true);
    expect(isGarbageAddress('東急田園都市線・東急大井町線「二子玉川駅」改札よりすぐ')).toBe(true);
    expect(isGarbageAddress('イトーヨーカドー四街道店の情報はこちら')).toBe(true);
    expect(isGarbageAddress('【予告】江原道 商品ご紹介イベント')).toBe(true);
    expect(isGarbageAddress('〒150-0042 東京都渋谷区宇田川町12-9 JouLe SHIBUYA 2階')).toBe(false);
  });

  it('builds clean GSI queries without 日本、 prefix or building names', () => {
    expect(buildGsiQuery('日本、大分県由布市湯布院町川上２６３３−１')).toBe('大分県由布市湯布院町川上2633-1');
    expect(buildGsiQuery('〒106-0032 東京都港区六本木6-2-31 六本木ヒルズ ノースタワー1F')).toBe('東京都港区六本木6-2-31');
    expect(buildGsiQuery('東京都 台東区上野7-1-1 アトレ上野1F')).toBe('東京都台東区上野7-1-1');
  });

  it('blocks Nagano 日 false-positive and enforces prefecture + municipality match', () => {
    expect(matchesAdminArea('日本、大分県由布市湯布院町川上２６３３−１', '長野県麻績村日')).toBe(false);
    expect(matchesAdminArea('東京都中央区銀座7-8-13', '長野県麻績村日')).toBe(false);
    expect(matchesAdminArea('東京都中央区銀座7-8-13', '東京都中央区銀座七丁目８番１３号')).toBe(true);
    expect(matchesAdminArea('北海道標津郡中標津町東18条南8丁目3番地', '北海道中標津町東十八条南八丁目')).toBe(true);
    expect(matchesAdminArea('京都府京都市下京区材木町491番地', '京都府京都市下京区材木町４９１番地')).toBe(true);
    expect(extractPrefAndMuni('東京都新宿区西新宿1-6-1')).toEqual({ pref: '東京都', muni: '新宿区' });
  });

  it('handles cities containing 都/府/道/県, double-市 names, katakana ー, and mixed duplicate prefs', () => {
    expect(extractPrefAndMuni('東京都府中市宮町1-1')).toEqual({ pref: '東京都', muni: '府中市' });
    expect(extractPrefAndMuni('京都府京都市中京区中之町538')).toEqual({ pref: '京都府', muni: '京都市中京区' });
    expect(extractPrefAndMuni('栃木県宇都宮市今泉町237')).toEqual({ pref: '栃木県', muni: '宇都宮市' });
    expect(extractPrefAndMuni('三重県四日市市安島1-3-31')).toEqual({ pref: '三重県', muni: '四日市市' });
    expect(extractPrefAndMuni('石川県野々市市御経塚2-91')).toEqual({ pref: '石川県', muni: '野々市市' });
    expect(matchesAdminArea('東京都府中市宮町1-1', '東京都八王子市旭町1-1')).toBe(false);
    expect(matchesAdminArea('京都府京都市中京区中之町538', '京都府宇治市宇治蓮華')).toBe(false);
    expect(buildGsiQuery('京都府京都市中京区河原町通三条下ル ミーナ京都')).toContain('ミーナ京都');
    expect(sanitizeAddressText('沖繩縣沖縄県那覇市久茂地２丁目２１−１４')).toBe('沖繩縣那覇市久茂地２丁目２１−１４');
    expect(sanitizeAddressText('福岡県県福岡市中央区六本松4-2-6')).toBe('福岡県福岡市中央区六本松4-2-6');
    expect(classifyGsiPrecision('京都府京都市下京区東塩小路町')).not.toBe('city');
    expect(classifyGsiPrecision('東京都千代田区丸の内一丁目9')).toBe('block');
    expect(isGarbageAddress('東京都渋谷区神南1-23-10 ※臨時休業中 キャンペーン実施中')).toBe(true);
    expect(isGarbageAddress('大阪府大阪市中央区 イベント2026年1月')).toBe(true);
  });

  it('classifies GSI match precision accurately and rejects city/pref centroids', () => {
    expect(classifyGsiPrecision('東京都新宿区西新宿一丁目６番１号')).toBe('building');
    expect(classifyGsiPrecision('東京都中央区銀座四丁目４番１号')).toBe('building');
    expect(classifyGsiPrecision('京都府京都市下京区材木町４９１番地')).toBe('block');
    expect(classifyGsiPrecision('東京都江東区有明二丁目１番')).toBe('block');
    expect(classifyGsiPrecision('東京都渋谷区宇田川町')).toBe('town');
    expect(isAcceptablePrecision('town', 'block')).toBe(false);
    expect(classifyGsiPrecision('京都府京都市中京区')).toBe('city');
    expect(classifyGsiPrecision('東京都')).toBe('pref');
    expect(isAcceptablePrecision('city', 'block')).toBe(false);
    expect(isAcceptablePrecision('town', 'block')).toBe(false);
    expect(isAcceptablePrecision('block', 'block')).toBe(true);
    expect(isAcceptablePrecision('building', 'block')).toBe(true);
  });
});
