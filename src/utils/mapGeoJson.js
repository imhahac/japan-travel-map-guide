/**
 * v0.4.1 MapLibre GL + OpenFreeMap 向量地圖資料轉換與地理圓工具
 * - 100% 免費、免 API Key、無浮水印
 * - 統一嚴格使用 MapLibre 標準 [lng, lat] 座標順序
 */

import { BRANDS_REGISTRY } from '../constants/taxonomy.js';

const BRAND_PIN_COLOR_MAP = BRANDS_REGISTRY.reduce((acc, b) => {
  if (b?.id && b?.color) acc[b.id] = b.color;
  return acc;
}, {});

const TABELOG_PIN_COLORS = {
  'Award 金賞': '#d97706',
  'Award 銀賞': '#475569',
  'Award 銅賞': '#92400e',
  百名店: '#b45309'
};

export function buildRasterStyle(tiles, attribution, maxZoom = 18) {
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      'raster-base': {
        type: 'raster',
        tiles: Array.isArray(tiles) ? tiles : [tiles],
        tileSize: 256,
        maxzoom: maxZoom,
        attribution
      }
    },
    layers: [
      {
        id: 'raster-base-layer',
        type: 'raster',
        source: 'raster-base',
        minzoom: 0,
        maxzoom: 22
      }
    ]
  };
}

export const MAPLIBRE_STYLE_PROVIDERS = {
  ofm_liberty: {
    id: 'ofm_liberty',
    name: '✨ OpenFreeMap Liberty (3D 向量圖)',
    style: 'https://tiles.openfreemap.org/styles/liberty',
    isVector: true
  },
  ofm_bright: {
    id: 'ofm_bright',
    name: '🗺️ OpenFreeMap Bright (清爽向量圖)',
    style: 'https://tiles.openfreemap.org/styles/bright',
    isVector: true
  },
  gsi_pale: {
    id: 'gsi_pale',
    name: '🗾 日本官方地理院 (詳細鐵道與出口)',
    style: buildRasterStyle(
      'https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png',
      '&copy; <a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank">國土地理院</a>',
      18
    ),
    isVector: false
  },
  gsi_photo: {
    id: 'gsi_photo',
    name: '🛰️ 國土地理院 衛星航拍實景',
    style: buildRasterStyle(
      'https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg',
      '&copy; <a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank">國土地理院</a>',
      18
    ),
    isVector: false
  },
  dark: {
    id: 'dark',
    name: '🌙 暗夜黑金模式 (OpenFreeMap Dark)',
    style: 'https://tiles.openfreemap.org/styles/dark',
    isVector: true
  }
};

export function getSpotPinColor(spot) {
  if (!spot) return '#00489d';
  if (spot.isCustom || spot.category === '自訂私房點') return '#7c3aed';
  const b = spot.brand;
  if (b === 'APA飯店') return '#d97706';
  if (b === 'Super Hotel') return '#65a30d';
  if (b === 'Dormy Inn') return '#0d9488';
  if (b === '御宿野乃') return '#9f1239';
  if (b === '唐吉訶德') return '#ca8a04';
  if (b === '松本清') return '#2563eb';
  if (b === '吉野家' || b === '舎鈴') return '#ea580c';
  if (b === '松屋' || b === 'FamilyMart') return '#0284c7';
  if (b === 'すき家' || b === 'しゃぶ葉') return '#dc2626';
  if (b === '一蘭拉麵' || b === '一風堂' || b === '神座拉麵') return '#b91c1c';
  if (b === 'AFURI') return '#ca8a04';
  if (b === '敘敘苑') return '#991b1b';
  if (b === '六厘舎') return '#881337';
  if (b === '客美多咖啡') return '#78350f';
  if (b === '7-Eleven') return '#16a34a';
  if (b === 'Lawson') return '#2563eb';
  if (b === 'UNIQLO') return '#e60012';
  if (b === '無印良品') return '#7f0019';
  if (b === '3COINS') return '#0d9488';
  if (b === 'LOFT') return '#eab308';
  if (b === 'DAISO') return '#ec4899';
  if (b === '藍瓶咖啡') return '#0284c7';
  if (b === '天丼てんや') return '#d97706';
  if (b === 'なか卯') return '#dc2626';
  if (b === 'はなまるうどん') return '#f97316';
  if (b === '丸亀製麺') return '#b45309';
  if (b === '米其林三星') return '#b45309';
  if (b === '米其林二星') return '#991b1b';
  if (b === '米其林一星') return '#dc2626';
  if (b === '必比登推介') return '#be123c';
  if (b === '米其林入選') return '#7c2d12';
  if (TABELOG_PIN_COLORS[b]) return TABELOG_PIN_COLORS[b];
  if (BRAND_PIN_COLOR_MAP[b]) return BRAND_PIN_COLOR_MAP[b];
  if (spot.category === 'Tabelog名店') return '#b45309';
  if (spot.category === '米其林餐廳') return '#991b1b';
  if (spot.category === '美食餐廳') return '#ea580c';
  if (spot.category === '便利商店') return '#16a34a';
  if (spot.category === '購物藥妝') return '#9333ea';
  return '#00489d';
}

export function spotsToGeoJson(spots = []) {
  const features = [];
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    if (!s || typeof s.lat !== 'number' || typeof s.lng !== 'number') continue;
    features.push({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [s.lng, s.lat]
      },
      properties: {
        id: s.id,
        name: s.name || '',
        pinColor: getSpotPinColor(s)
      }
    });
  }
  return {
    type: 'FeatureCollection',
    features
  };
}

/**
 * 產製真實地理公尺半徑之 Polygon GeoJSON（修正高緯度 cos(lat) 經度收縮）
 */
export function createGeoJsonCircle(lng, lat, radiusMeters, steps = 64) {
  const earthRadius = 6378137;
  const latRad = (lat * Math.PI) / 180;
  const coords = [];

  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * 2 * Math.PI;
    const dx = radiusMeters * Math.cos(angle);
    const dy = radiusMeters * Math.sin(angle);
    const dLat = (dy / earthRadius) * (180 / Math.PI);
    const dLng = (dx / (earthRadius * Math.cos(latRad))) * (180 / Math.PI);
    coords.push([lng + dLng, lat + dLat]);
  }

  return {
    type: 'Feature',
    geometry: {
      type: 'Polygon',
      coordinates: [coords]
    },
    properties: {
      radiusMeters
    }
  };
}

/**
 * 輕量化離線日本列島輪廓 GeoJSON（約 2KB），供完全無網路／飛航模式時免連線渲染向量底圖輪廓
 */
export const JAPAN_OFFLINE_OUTLINE_GEOJSON = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { island: 'hokkaido' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[140.1, 41.4], [141.3, 41.8], [142.8, 42.1], [145.6, 43.3], [145.3, 44.3], [143.9, 44.2], [141.9, 45.5], [141.4, 44.0], [140.4, 43.2], [139.8, 42.2], [140.1, 41.4]]]
      }
    },
    {
      type: 'Feature',
      properties: { island: 'honshu' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[130.9, 34.0], [131.8, 34.9], [133.2, 35.5], [135.4, 35.6], [136.6, 36.8], [137.4, 37.5], [138.9, 37.9], [139.9, 39.8], [140.5, 41.2], [141.5, 41.3], [142.0, 39.6], [141.0, 38.1], [140.8, 36.4], [140.9, 35.7], [139.8, 35.1], [139.1, 35.1], [137.7, 34.6], [136.9, 34.4], [135.8, 33.5], [135.1, 34.3], [134.1, 34.7], [132.2, 34.1], [130.9, 34.0]]]
      }
    },
    {
      type: 'Feature',
      properties: { island: 'shikoku' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[132.2, 33.4], [133.0, 34.1], [134.1, 34.4], [134.8, 33.8], [134.2, 33.2], [133.0, 32.7], [132.2, 33.4]]]
      }
    },
    {
      type: 'Feature',
      properties: { island: 'kyushu' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[130.0, 33.4], [131.0, 33.9], [131.8, 33.2], [131.6, 31.8], [130.7, 31.0], [130.1, 31.6], [129.6, 32.8], [130.0, 33.4]]]
      }
    },
    {
      type: 'Feature',
      properties: { island: 'okinawa' },
      geometry: {
        type: 'Polygon',
        coordinates: [[[127.6, 26.1], [127.9, 26.2], [128.3, 26.8], [127.9, 26.7], [127.6, 26.1]]]
      }
    }
  ]
};

export const JAPAN_OFFLINE_STATIONS_GEOJSON = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { name: '東京站', kind: 'hub' }, geometry: { type: 'Point', coordinates: [139.7671, 35.6812] } },
    { type: 'Feature', properties: { name: '新宿站', kind: 'hub' }, geometry: { type: 'Point', coordinates: [139.7003, 35.6896] } },
    { type: 'Feature', properties: { name: '渋谷站', kind: 'hub' }, geometry: { type: 'Point', coordinates: [139.7016, 35.6580] } },
    { type: 'Feature', properties: { name: '上野站', kind: 'hub' }, geometry: { type: 'Point', coordinates: [139.7774, 35.7141] } },
    { type: 'Feature', properties: { name: '横浜站', kind: 'hub' }, geometry: { type: 'Point', coordinates: [139.6223, 35.4658] } },
    { type: 'Feature', properties: { name: '札幌站', kind: 'hub' }, geometry: { type: 'Point', coordinates: [141.3508, 43.0687] } },
    { type: 'Feature', properties: { name: '仙台站', kind: 'hub' }, geometry: { type: 'Point', coordinates: [140.8824, 38.2601] } },
    { type: 'Feature', properties: { name: '名古屋站', kind: 'hub' }, geometry: { type: 'Point', coordinates: [136.8815, 35.1709] } },
    { type: 'Feature', properties: { name: '京都站', kind: 'hub' }, geometry: { type: 'Point', coordinates: [135.7588, 34.9858] } },
    { type: 'Feature', properties: { name: '大阪/梅田', kind: 'hub' }, geometry: { type: 'Point', coordinates: [135.4959, 34.7025] } },
    { type: 'Feature', properties: { name: '難波站', kind: 'hub' }, geometry: { type: 'Point', coordinates: [135.5019, 34.6645] } },
    { type: 'Feature', properties: { name: '広島站', kind: 'hub' }, geometry: { type: 'Point', coordinates: [132.4754, 34.3977] } },
    { type: 'Feature', properties: { name: '博多站', kind: 'hub' }, geometry: { type: 'Point', coordinates: [130.4207, 33.5897] } },
    { type: 'Feature', properties: { name: '縣廳前/那霸', kind: 'hub' }, geometry: { type: 'Point', coordinates: [127.6793, 26.2143] } },
    { type: 'Feature', properties: { name: 'NRT 成田機場', kind: 'airport' }, geometry: { type: 'Point', coordinates: [140.3929, 35.7720] } },
    { type: 'Feature', properties: { name: 'HND 羽田機場', kind: 'airport' }, geometry: { type: 'Point', coordinates: [139.7798, 35.5494] } },
    { type: 'Feature', properties: { name: 'KIX 關西機場', kind: 'airport' }, geometry: { type: 'Point', coordinates: [135.2442, 34.4347] } },
    { type: 'Feature', properties: { name: 'CTS 新千歲機場', kind: 'airport' }, geometry: { type: 'Point', coordinates: [141.6923, 42.7752] } },
    { type: 'Feature', properties: { name: 'OKA 那霸機場', kind: 'airport' }, geometry: { type: 'Point', coordinates: [127.6464, 26.2064] } },
    { type: 'Feature', properties: { name: 'FUK 福岡機場', kind: 'airport' }, geometry: { type: 'Point', coordinates: [130.4510, 33.5859] } },
    { type: 'Feature', properties: { name: 'NGO 中部國際機場', kind: 'airport' }, geometry: { type: 'Point', coordinates: [136.8054, 34.8584] } }
  ]
};

export function buildOfflineFallbackStyle(isDark = false) {
  return {
    version: 8,
    sources: {
      'jp-offline-land': {
        type: 'geojson',
        data: JAPAN_OFFLINE_OUTLINE_GEOJSON
      },
      'jp-offline-stations': {
        type: 'geojson',
        data: JAPAN_OFFLINE_STATIONS_GEOJSON
      }
    },
    layers: [
      {
        id: 'offline-ocean-bg',
        type: 'background',
        paint: {
          'background-color': isDark ? '#0f172a' : '#dbeafe'
        }
      },
      {
        id: 'offline-japan-land',
        type: 'fill',
        source: 'jp-offline-land',
        paint: {
          'fill-color': isDark ? '#1e293b' : '#f8fafc',
          'fill-outline-color': isDark ? '#475569' : '#94a3b8'
        }
      },
      {
        id: 'offline-stations-circle',
        type: 'circle',
        source: 'jp-offline-stations',
        paint: {
          'circle-radius': ['case', ['==', ['get', 'kind'], 'airport'], 5.5, 4.2],
          'circle-color': ['case', ['==', ['get', 'kind'], 'airport'], '#f59e0b', '#2563eb'],
          'circle-stroke-width': 1.5,
          'circle-stroke-color': isDark ? '#0f172a' : '#ffffff'
        }
      }
    ]
  };
}
