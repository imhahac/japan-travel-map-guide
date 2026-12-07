/**
 * 地圖圖磚設定、自訂 SVG 圖釘與 XSS-Safe Popup 產生器
 * 從 InteractiveMap.jsx 抽離，降低主地圖元件複雜度並便於維護
 */

import L from './leafletGlobal.js';
import { escapeHtml, sanitizeHttpUrl } from './sanitize.js';
import { buildWalkingNavUrl, buildTabelogSpotSearchUrl, isTabelogUrl } from './navigation.js';

// 100% Free, NO API Key Required, Zero Watermark Tile Providers
export const TILE_PROVIDERS = {
  gsi_pale: {
    id: 'gsi_pale',
    name: '🗾 日本官方地理院 (詳細鐵道與出口)',
    url: 'https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png',
    subdomains: 'a',
    maxZoom: 18,
    attribution: '&copy; <a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank">國土地理院</a>'
  },
  esri: {
    id: 'esri',
    name: '🗺️ Esri 全球高解析街道圖',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.esri.com" target="_blank">Esri</a>, HERE, USGS'
  },
  hot: {
    id: 'hot',
    name: '🌸 OpenStreetMap 法國人文圖',
    url: 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
    subdomains: 'abc',
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>'
  },
  dark: {
    id: 'dark',
    name: '🌙 暗夜黑金模式',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 16,
    attribution: '&copy; <a href="https://www.esri.com" target="_blank">Esri</a>'
  }
};

export function createCustomPin(spot) {
  let bgColor = '#00489d'; // Blue for Toyoko Inn
  let iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9"/></svg>`;

  if (spot.isCustom || spot.category === '自訂私房點') {
    bgColor = '#7c3aed';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
  } else if (spot.brand === 'APA飯店') {
    bgColor = '#d97706';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M9 9h1M9 13h1M9 17h1M14 9h1M14 13h1M14 17h1"/></svg>`;
  } else if (spot.brand === '唐吉訶德') {
    bgColor = '#ca8a04';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>`;
  } else if (spot.brand === '松本清') {
    bgColor = '#2563eb';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>`;
  } else if (spot.brand === '吉野家') {
    bgColor = '#ea580c';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 2v20M21 15a3 3 0 0 1-3 3M18 10a3 3 0 0 0-3-3M2 2v20M5 2v20M2 15a3 3 0 0 0 3 3M5 10a3 3 0 0 1-3-3"/></svg>`;
  } else if (spot.brand === '松屋') {
    bgColor = '#0284c7';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a8 8 0 0 0-8 8v12h16V10a8 8 0 0 0-8-8z"/><path d="M6 14h12"/></svg>`;
  } else if (spot.brand === 'すき家') {
    bgColor = '#dc2626';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 2v20M21 15a3 3 0 0 1-3 3M18 10a3 3 0 0 0-3-3M2 2v20M5 2v20M2 15a3 3 0 0 0 3 3M5 10a3 3 0 0 1-3-3"/></svg>`;
  } else if (spot.brand === '一蘭拉麵' || spot.brand === '一風堂' || spot.brand === '神座拉麵') {
    bgColor = '#b91c1c';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 12s1.5 2 4 2 4-2 4-2"/></svg>`;
  } else if (spot.brand === 'AFURI') {
    bgColor = '#ca8a04';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 12s1.5 2 4 2 4-2 4-2"/></svg>`;
  } else if (spot.brand === '敘敘苑') {
    bgColor = '#991b1b';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 2v20M21 15a3 3 0 0 1-3 3M18 10a3 3 0 0 0-3-3M2 2v20M5 2v20M2 15a3 3 0 0 0 3 3M5 10a3 3 0 0 1-3-3"/></svg>`;
  } else if (spot.brand === '六厘舎') {
    bgColor = '#881337';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 12s1.5 2 4 2 4-2 4-2"/></svg>`;
  } else if (spot.brand === '舎鈴') {
    bgColor = '#ea580c';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 12s1.5 2 4 2 4-2 4-2"/></svg>`;
  } else if (spot.brand === 'しゃぶ葉') {
    bgColor = '#dc2626';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11h16a1 1 0 0 1 1 1 7 7 0 0 1-7 7H10a7 7 0 0 1-7-7 1 1 0 0 1 1-1Z"/><path d="M9 4v3M15 4v3M12 2v5"/><line x1="2" y1="11" x2="22" y2="11"/></svg>`;
  } else if (spot.brand === '客美多咖啡') {
    bgColor = '#78350f';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><line x1="6" y1="2" x2="6" y2="4"/><line x1="10" y1="2" x2="10" y2="4"/><line x1="14" y1="2" x2="14" y2="4"/></svg>`;
  } else if (spot.brand === '7-Eleven') {
    bgColor = '#16a34a';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`;
  } else if (spot.brand === 'FamilyMart') {
    bgColor = '#0284c7';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>`;
  } else if (spot.brand === 'Lawson') {
    bgColor = '#2563eb';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>`;
  } else if (spot.brand === 'UNIQLO') {
    bgColor = '#e60012';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/></svg>`;
  } else if (spot.brand === '無印良品') {
    bgColor = '#7f0019';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`;
  } else if (spot.brand === '3COINS') {
    bgColor = '#0d9488';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="m7 6 5 5"/></svg>`;
  } else if (spot.brand === 'LOFT') {
    bgColor = '#eab308';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#1c1917" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 8v8h6"/></svg>`;
  } else if (spot.brand === 'DAISO') {
    bgColor = '#ec4899';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
  } else if (spot.category === '美食餐廳') {
    bgColor = '#ea580c';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 2v20M21 15a3 3 0 0 1-3 3M18 10a3 3 0 0 0-3-3M2 2v20M5 2v20M2 15a3 3 0 0 0 3 3M5 10a3 3 0 0 1-3-3"/></svg>`;
  } else if (spot.category === '便利商店') {
    bgColor = '#16a34a';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`;
  } else if (spot.category === '購物藥妝') {
    bgColor = '#9333ea';
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>`;
  }

  const html = `
    <div style="
      background-color: ${bgColor};
      width: 32px;
      height: 32px;
      border-radius: 50% 50% 50% 0;
      transform: rotate(-45deg);
      border: 2px solid #ffffff;
      box-shadow: 0 4px 12px rgba(0,0,0,0.35);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    ">
      <div style="transform: rotate(45deg); display: flex; align-items: center; justify-content: center;">
        ${iconSvg}
      </div>
    </div>
  `;

  return L.divIcon({
    className: 'custom-leaflet-pin',
    html,
    iconSize: [32, 32],
    iconAnchor: [16, 38],
    popupAnchor: [0, -38]
  });
}

export function createStationPin() {
  const html = `
    <div style="
      background: #f59e0b;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      border: 3px solid #ffffff;
      box-shadow: 0 0 0 5px rgba(245, 158, 11, 0.4), 0 6px 16px rgba(0,0,0,0.35);
      display: flex;
      align-items: center;
      justify-content: center;
    ">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <rect x="4" y="3" width="16" height="16" rx="2"/>
        <path d="M4 11h16M12 3v8M8 19l-2 3M16 19l2 3M8 15h.01M16 15h.01"/>
      </svg>
    </div>
  `;

  return L.divIcon({
    className: 'station-leaflet-pin',
    html,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
    popupAnchor: [0, -20]
  });
}

/**
 * 外部查點紫色圖釘（支援單點地球圖示或群組檢視編號 1, 2, 3...）
 */
export function createExternalPin(badgeNumber = null, isFocused = true) {
  const size = isFocused ? 40 : 34;
  const ring = isFocused ? '0 0 0 5px rgba(124, 58, 237, 0.35), 0 6px 16px rgba(0,0,0,0.35)' : '0 4px 12px rgba(124, 58, 237, 0.45)';
  const inner = badgeNumber !== null
    ? `<span style="color:#ffffff;font-weight:800;font-size:${isFocused ? 15 : 13}px;line-height:1;">${Number(badgeNumber)}</span>`
    : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="10"/>
        <line x1="2" y1="12" x2="22" y2="12"/>
        <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
      </svg>`;

  const html = `
    <div style="
      background: ${isFocused ? '#7c3aed' : '#8b5cf6'};
      width: ${size}px;
      height: ${size}px;
      border-radius: 50%;
      border: 3px solid #ffffff;
      box-shadow: ${ring};
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    ">
      ${inner}
    </div>
  `;

  return L.divIcon({
    className: 'external-leaflet-pin',
    html,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2]
  });
}

export function buildSpotPopupHtml(spot, activeStation) {
  const navUrl = escapeHtml(buildWalkingNavUrl(spot, activeStation));
  const safeImageUrl = sanitizeHttpUrl(spot.imageUrl);
  const safeBookingUrl = sanitizeHttpUrl(spot.bookingUrl);
  const safeRefUrl = sanitizeHttpUrl(spot.referenceUrl);
  const showTabelogBtn = !safeRefUrl && (spot.category === '美食餐廳' || spot.isCustom);
  const tabelogUrl = showTabelogBtn ? escapeHtml(buildTabelogSpotSearchUrl(spot)) : '';

  let brandColor = '#00489d';
  let brandBg = '#e0e7ff';
  let brandTextColor = '#1e40af';
  let actionLabel = '🏨 官方預約';

  if (spot.isCustom || spot.category === '自訂私房點') {
    brandColor = '#7c3aed';
    brandBg = '#ede9fe';
    brandTextColor = '#6d28d9';
    actionLabel = '🗺️ 查看詳情';
  } else if (spot.brand === 'APA飯店') {
    brandColor = '#d97706';
    brandBg = '#fef3c7';
    brandTextColor = '#92400e';
    actionLabel = '🏨 官方預約';
  } else if (spot.brand === '唐吉訶德') {
    brandColor = '#ca8a04';
    brandBg = '#fef9c3';
    brandTextColor = '#854d0e';
    actionLabel = '🛍️ 門市資訊';
  } else if (spot.brand === '松本清') {
    brandColor = '#2563eb';
    brandBg = '#eff6ff';
    brandTextColor = '#1d4ed8';
    actionLabel = '💊 官方門市';
  } else if (spot.brand === '吉野家') {
    brandColor = '#ea580c';
    brandBg = '#ffedd5';
    brandTextColor = '#9a3412';
    actionLabel = '🍜 官方菜單';
  } else if (spot.brand === '松屋') {
    brandColor = '#0284c7';
    brandBg = '#e0f2fe';
    brandTextColor = '#0369a1';
    actionLabel = '🍚 官方菜單';
  } else if (spot.brand === 'すき家') {
    brandColor = '#dc2626';
    brandBg = '#fee2e2';
    brandTextColor = '#991b1b';
    actionLabel = '🍲 官方菜單';
  } else if (spot.brand === '一蘭拉麵') {
    brandColor = '#16a34a';
    brandBg = '#dcfce7';
    brandTextColor = '#166534';
    actionLabel = '🍜 官方菜單';
  } else if (spot.brand === '客美多咖啡') {
    brandColor = '#78350f';
    brandBg = '#fef3c7';
    brandTextColor = '#78350f';
    actionLabel = '☕ 官方朝食資訊';
  } else if (spot.brand === '7-Eleven') {
    brandColor = '#16a34a';
    brandBg = '#dcfce7';
    brandTextColor = '#15803d';
    actionLabel = '🏪 官方門市';
  } else if (spot.brand === 'FamilyMart') {
    brandColor = '#0284c7';
    brandBg = '#e0f2fe';
    brandTextColor = '#0369a1';
    actionLabel = '🏪 官方門市';
  } else if (spot.brand === 'Lawson') {
    brandColor = '#2563eb';
    brandBg = '#eff6ff';
    brandTextColor = '#1d4ed8';
    actionLabel = '🏪 官方門市';
  } else if (spot.category === '購物藥妝') {
    brandColor = '#9333ea';
    brandBg = '#f3e8ff';
    brandTextColor = '#7e22ce';
    actionLabel = '🛍️ 查看詳情';
  } else if (spot.category === '美食餐廳') {
    brandColor = '#ea580c';
    brandBg = '#ffedd5';
    brandTextColor = '#c2410c';
    actionLabel = '🍜 查看菜單';
  } else if (spot.category === '便利商店') {
    brandColor = '#16a34a';
    brandBg = '#dcfce7';
    brandTextColor = '#15803d';
    actionLabel = '🏪 門市資訊';
  }

  const tagsList = spot.tags
    ? (Array.isArray(spot.tags) ? spot.tags : spot.tags.split(/[,，]/)).slice(0, 3)
    : [];

  return `
    <div style="font-family: inherit; width: 250px; padding: 4px;">
      ${safeImageUrl ? `
        <img src="${escapeHtml(safeImageUrl)}" style="width: 100%; height: 120px; object-fit: cover; border-radius: 8px; margin-bottom: 8px;" onerror="this.style.display='none'" />
      ` : ''}
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;">
        <span style="background: ${brandBg}; color: ${brandTextColor}; font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 4px; letter-spacing: 0.5px;">
          ${escapeHtml(spot.brand || spot.category)}
        </span>
        ${spot.walkMinutes ? `
          <span style="font-size: 10px; color: #10b981; font-weight: 700;">
            步行 ${Number(spot.walkMinutes)} 分
          </span>
        ` : ''}
      </div>
      <div style="font-size: 15px; font-weight: 800; color: #0f172a; margin: 2px 0 6px 0; line-height: 1.3;">
        ${escapeHtml(spot.name)}
      </div>
      <div style="font-size: 12px; color: ${brandColor}; font-weight: 600; margin-bottom: 4px; display: flex; align-items: center; gap: 4px;">
        <span>🚉</span>
        <span>${escapeHtml(spot.stationAccess || spot.nearestStation)}</span>
      </div>
      <div style="font-size: 11px; color: #64748b; margin-bottom: 8px;">
        📍 ${escapeHtml(spot.address || spot.prefecture)}
      </div>
      ${tagsList.length > 0 ? `
        <div style="display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 10px;">
          ${tagsList.map((t) => `<span style="font-size: 9.5px; background: #f1f5f9; color: #475569; padding: 1px 5px; border-radius: 3px;">${escapeHtml(t.trim())}</span>`).join('')}
        </div>
      ` : ''}
      <div style="display: flex; gap: 6px; flex-wrap: wrap;">
        <a href="${navUrl}" target="_blank" rel="noopener noreferrer" style="flex: 1; text-align: center; background: #f1f5f9; color: #0f172a; font-size: 11px; font-weight: 700; padding: 7px 4px; border-radius: 6px; text-decoration: none; border: 1px solid #cbd5e1;">
          🚶 步行導航
        </a>
        ${safeRefUrl ? `
          <a href="${escapeHtml(safeRefUrl)}" target="_blank" rel="noopener noreferrer" style="flex: 1; text-align: center; background: ${isTabelogUrl(safeRefUrl) ? '#d97706' : '#7c3aed'}; color: #ffffff; font-size: 11px; font-weight: 700; padding: 7px 4px; border-radius: 6px; text-decoration: none; box-shadow: 0 2px 6px rgba(0,0,0,0.15);">
            ${isTabelogUrl(safeRefUrl) ? '🍽️ 開啟 Tabelog' : '🔗 參考連結'}
          </a>
        ` : showTabelogBtn ? `
          <a href="${tabelogUrl}" target="_blank" rel="noopener noreferrer" style="flex: 1; text-align: center; background: #d97706; color: #ffffff; font-size: 11px; font-weight: 700; padding: 7px 4px; border-radius: 6px; text-decoration: none; box-shadow: 0 2px 6px rgba(0,0,0,0.15);">
            🍽️ Tabelog
          </a>
        ` : ''}
        ${safeBookingUrl ? `
          <a href="${escapeHtml(safeBookingUrl)}" target="_blank" rel="noopener noreferrer" style="flex: 1; text-align: center; background: ${brandColor}; color: #ffffff; font-size: 11px; font-weight: 700; padding: 7px 4px; border-radius: 6px; text-decoration: none; box-shadow: 0 2px 6px rgba(0,0,0,0.15);">
            ${actionLabel}
          </a>
        ` : ''}
      </div>
    </div>
  `;
}
