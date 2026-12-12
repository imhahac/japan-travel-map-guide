/**
 * v0.4.1 MapLibre GL + OpenFreeMap 向量地圖資料轉換與地理圓工具
 * - 100% 免費、免 API Key、無浮水印
 * - 統一嚴格使用 MapLibre 標準 [lng, lat] 座標順序
 */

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
    name: '🌙 暗夜黑金模式 (Carto Dark)',
    style: buildRasterStyle(
      [
        'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
        'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
        'https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png'
      ],
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions" target="_blank">CARTO</a>',
      20
    ),
    isVector: false
  }
};

export function getSpotPinColor(spot) {
  if (!spot) return '#00489d';
  if (spot.isCustom || spot.category === '自訂私房點') return '#7c3aed';
  const b = spot.brand;
  if (b === 'APA飯店') return '#d97706';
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
