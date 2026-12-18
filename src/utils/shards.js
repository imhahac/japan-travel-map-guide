/**
 * 日本 8 大分片常數與地理邊界對照表（供資料生成與前端按需載入共用）
 * 將原本 5.5MB 的關東再細分為「東京都 (tokyo)」與「關東其他 (kanto_other)」
 */

export const SHARD_DEFINITIONS = [
  {
    id: 'tokyo',
    label: '東京都',
    region: '關東',
    prefectures: ['東京都'],
    bounds: { south: 35.45, north: 35.95, west: 138.9, east: 140.0 }
  },
  {
    id: 'kanto_other',
    label: '關東（東京以外）',
    region: '關東',
    prefectures: ['神奈川縣', '埼玉縣', '千葉縣', '茨城縣', '栃木縣', '群馬縣'],
    bounds: { south: 34.85, north: 37.2, west: 138.35, east: 140.95 }
  },
  {
    id: 'hokkaido',
    label: '北海道',
    region: '北海道',
    prefectures: ['北海道'],
    bounds: { south: 41.2, north: 45.6, west: 139.3, east: 145.9 }
  },
  {
    id: 'tohoku',
    label: '東北',
    region: '東北',
    prefectures: ['青森縣', '岩手縣', '宮城縣', '秋田縣', '山形縣', '福島縣'],
    bounds: { south: 36.75, north: 41.6, west: 139.1, east: 142.2 }
  },
  {
    id: 'chubu',
    label: '東海・甲信越・北陸',
    region: '東海・甲信越・北陸',
    prefectures: ['愛知縣', '靜岡縣', '岐阜縣', '三重縣', '山梨縣', '長野縣', '新潟縣', '富山縣', '石川縣', '福井縣'],
    // 細分主體與靜岡東岸/伊豆南延子框，避開東京都心重疊（省下東京首屏 15.5MB 併載）又不漏熱海/伊東
    bounds: { south: 33.7, north: 38.6, west: 135.4, east: 139.0 },
    boundsBoxes: [
      { south: 33.7, north: 38.6, west: 135.4, east: 139.0 },
      { south: 34.55, north: 35.25, west: 138.9, east: 139.18 }
    ]
  },
  {
    id: 'kinki',
    label: '近畿',
    region: '近畿',
    prefectures: ['大阪府', '京都府', '兵庫縣', '奈良縣', '滋賀縣', '和歌山縣'],
    bounds: { south: 33.4, north: 35.85, west: 134.2, east: 136.6 }
  },
  {
    id: 'chugoku_shikoku',
    label: '中國・四國',
    region: '中國・四國',
    prefectures: ['鳥取縣', '島根縣', '岡山縣', '廣島縣', '山口縣', '德島縣', '香川縣', '愛媛縣', '高知縣'],
    bounds: { south: 32.65, north: 36.4, west: 130.7, east: 134.9 }
  },
  {
    id: 'kyushu_okinawa',
    label: '九州・沖繩',
    region: '九州・沖繩',
    prefectures: ['福岡縣', '佐賀縣', '長崎縣', '熊本縣', '大分縣', '宮崎縣', '鹿兒島縣', '沖繩縣'],
    bounds: { south: 24.0, north: 34.8, west: 122.8, east: 132.2 }
  }
];

export const ALL_SHARD_IDS = SHARD_DEFINITIONS.map((s) => s.id);

const PREF_TO_SHARD = {};
const REGION_TO_SHARDS = {};

for (const shard of SHARD_DEFINITIONS) {
  for (const pref of shard.prefectures) {
    PREF_TO_SHARD[pref] = shard.id;
  }
  if (!REGION_TO_SHARDS[shard.region]) {
    REGION_TO_SHARDS[shard.region] = [];
  }
  REGION_TO_SHARDS[shard.region].push(shard.id);
}

export function getShardIdForSpot(spot) {
  if (!spot) return 'tokyo';
  if (spot.prefecture && PREF_TO_SHARD[spot.prefecture]) {
    return PREF_TO_SHARD[spot.prefecture];
  }
  if (spot.region && REGION_TO_SHARDS[spot.region]) {
    return REGION_TO_SHARDS[spot.region][0];
  }
  return 'tokyo';
}

export function getShardLabel(shardId) {
  const found = SHARD_DEFINITIONS.find((s) => s.id === shardId);
  return found ? found.label : shardId;
}

export function getShardsForFilter({ region = '全部地區', prefecture = '全部都道府縣' } = {}) {
  if (prefecture && prefecture !== '全部都道府縣' && PREF_TO_SHARD[prefecture]) {
    return [PREF_TO_SHARD[prefecture]];
  }
  if (region && region !== '全部地區' && REGION_TO_SHARDS[region]) {
    return [...REGION_TO_SHARDS[region]];
  }
  return [];
}

export function getShardsForViewport(viewport) {
  if (!viewport) return ['tokyo'];
  const { north, south, east, west } = viewport;
  const matched = [];
  for (const shard of SHARD_DEFINITIONS) {
    const boxes = shard.boundsBoxes || [shard.bounds];
    const hit = boxes.some((b) => {
      const latOverlap = !(north < b.south || south > b.north);
      const lngOverlap = !(east < b.west || west > b.east);
      return latOverlap && lngOverlap;
    });
    if (hit) {
      matched.push(shard.id);
    }
  }
  return matched.length > 0 ? matched : ['tokyo'];
}
