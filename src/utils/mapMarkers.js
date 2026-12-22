/**
 * 地圖 DOM 焦點圖釘與 XSS-Safe Popup 產生器（v0.4.1 MapLibre GL 相容版）
 */

import { escapeHtml, sanitizeHttpUrl } from './sanitize.js';
import { buildWalkingNavUrl, buildTabelogSpotSearchUrl, isTabelogUrl } from './navigation.js';
import { evaluateJapanOpenStatus } from './features.js';

export function createStationPinElement() {
  const el = document.createElement('div');
  el.className = 'station-map-pin';
  el.innerHTML = `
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
      cursor: pointer;
    ">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <rect x="4" y="3" width="16" height="16" rx="2"/>
        <path d="M4 11h16M12 3v8M8 19l-2 3M16 19l2 3M8 15h.01M16 15h.01"/>
      </svg>
    </div>
  `;
  return el;
}

export function createExternalPinElement(badgeNumber = null, isFocused = true) {
  const size = isFocused ? 40 : 34;
  const ring = isFocused
    ? '0 0 0 5px rgba(124, 58, 237, 0.35), 0 6px 16px rgba(0,0,0,0.35)'
    : '0 4px 12px rgba(124, 58, 237, 0.45)';
  const inner = badgeNumber !== null
    ? `<span style="color:#ffffff;font-weight:800;font-size:${isFocused ? 15 : 13}px;line-height:1;">${Number(badgeNumber)}</span>`
    : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="10"/>
        <line x1="2" y1="12" x2="22" y2="12"/>
        <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
      </svg>`;

  const el = document.createElement('div');
  el.className = 'external-map-pin';
  el.innerHTML = `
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
  return el;
}

export function createRouteWaypointElement(stepNumber) {
  const el = document.createElement('div');
  el.className = 'route-waypoint-pin';
  el.innerHTML = `<div style="background:#7c3aed;color:#ffffff;width:24px;height:24px;border-radius:50%;border:2px solid #ffffff;box-shadow:0 2px 8px rgba(124,58,237,0.45);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;cursor:pointer;">${Number(stepNumber)}</div>`;
  return el;
}

export function createUserGpsElement() {
  const el = document.createElement('div');
  el.className = 'user-gps-pin';
  el.innerHTML = `<div style="width:18px;height:18px;border-radius:50%;background:#2563eb;border:3px solid #ffffff;box-shadow:0 0 0 5px rgba(37,99,235,0.28),0 2px 8px rgba(0,0,0,0.3);"></div>`;
  return el;
}

export function attachPopupImageFallback(popup) {
  const img = popup?.getElement?.()?.querySelector('.map-spot-popup-img');
  if (!img) return;
  img.addEventListener('error', () => {
    img.style.display = 'none';
  }, { once: true });
}

export function buildSpotPopupHtml(spot) {
  const navUrl = escapeHtml(buildWalkingNavUrl(spot, null, true));
  const safeImageUrl = sanitizeHttpUrl(spot.imageUrl);
  const safeBookingUrl = sanitizeHttpUrl(spot.bookingUrl);
  const safeRefUrl = sanitizeHttpUrl(spot.referenceUrl);
  const showTabelogBtn = !safeRefUrl && (spot.category === '美食餐廳' || spot.category === '米其林餐廳' || spot.isCustom);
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
  } else if (spot.brand === 'Super Hotel') {
    brandColor = '#65a30d';
    brandBg = '#ecfccb';
    brandTextColor = '#3f6212';
    actionLabel = '🏨 官方預約';
  } else if (spot.brand === 'Dormy Inn') {
    brandColor = '#0d9488';
    brandBg = '#ccfbf1';
    brandTextColor = '#115e59';
    actionLabel = '♨️ 官方預約';
  } else if (spot.brand === '御宿野乃') {
    brandColor = '#9f1239';
    brandBg = '#ffe4e6';
    brandTextColor = '#881337';
    actionLabel = '♨️ 官方預約';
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
    brandColor = '#b91c1c';
    brandBg = '#fee2e2';
    brandTextColor = '#991b1b';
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
  } else if (spot.category === 'Tabelog名店') {
    brandColor = '#b45309';
    brandBg = '#fef3c7';
    brandTextColor = '#92400e';
    actionLabel = '🏆 查看 Tabelog';
  } else if (spot.category === '米其林餐廳') {
    brandColor = '#991b1b';
    brandBg = '#fee2e2';
    brandTextColor = '#7f1d1d';
    actionLabel = '⭐ 米其林指南';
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

  const brandLabel = spot.brand === '御宿野乃' ? '御宿 野乃' : (spot.brand || spot.category);
  const openInfo = evaluateJapanOpenStatus(spot.openingHours);
  const popupCtaText = /#(?:ca8a04|eab308|65a30d|d97706)/i.test(brandColor) ? '#0f172a' : '#ffffff';

  return `
    <div class="map-spot-popup">
      ${safeImageUrl ? `
        <img src="${escapeHtml(safeImageUrl)}" alt="${escapeHtml(spot.name || brandLabel)}" class="map-spot-popup-img" />
      ` : ''}
      <div class="map-spot-popup-meta">
        <span class="map-spot-popup-brand" style="background: ${brandBg}; color: ${brandTextColor};">
          ${escapeHtml(brandLabel)}
        </span>
        ${openInfo.label ? `
          <span class="map-spot-popup-walk" style="background: ${openInfo.status === 'closed' ? '#fee2e2' : '#dcfce7'}; color: ${openInfo.status === 'closed' ? '#991b1b' : '#166534'};">
            ${escapeHtml(openInfo.label)}
          </span>
        ` : ''}
        ${spot.nearestStation !== '周邊生活圈' && typeof spot.walkMinutes === 'number' && Number.isFinite(spot.walkMinutes) && spot.walkMinutes > 0 ? `
          <span class="map-spot-popup-walk">
            步行 ${spot.walkMinutes} 分
          </span>
        ` : ''}
      </div>
      <div class="map-spot-popup-title">
        ${escapeHtml(spot.name)}
      </div>
      ${(spot.stationAccess || spot.nearestStation) ? `
      <div class="map-spot-popup-station" style="color: var(--primary-text, ${brandColor});">
        <span>🚉</span>
        <span>${escapeHtml(spot.stationAccess || spot.nearestStation)}</span>
      </div>
      ` : ''}
      <div class="map-spot-popup-address">
        📍 ${escapeHtml(spot.address || spot.prefecture)}
      </div>
      ${tagsList.length > 0 ? `
        <div class="map-spot-popup-tags">
          ${tagsList.map((t) => `<span class="map-spot-popup-tag">${escapeHtml(t.trim())}</span>`).join('')}
        </div>
      ` : ''}
      <div class="map-spot-popup-actions">
        <a href="${navUrl}" target="_blank" rel="noopener noreferrer" class="map-spot-popup-nav-btn">
          🚶 步行導航
        </a>
        ${safeRefUrl ? `
          <a href="${escapeHtml(safeRefUrl)}" target="_blank" rel="noopener noreferrer" class="map-spot-popup-cta-btn" style="background: ${isTabelogUrl(safeRefUrl) ? '#d97706' : '#7c3aed'}; color: ${isTabelogUrl(safeRefUrl) ? '#0f172a' : '#ffffff'};">
            ${isTabelogUrl(safeRefUrl) ? '🍽️ 開啟 Tabelog' : '🔗 參考連結'}
          </a>
        ` : showTabelogBtn ? `
          <a href="${tabelogUrl}" target="_blank" rel="noopener noreferrer" class="map-spot-popup-cta-btn" style="background: #d97706; color: #0f172a;">
            🍽️ Tabelog
          </a>
        ` : ''}
        ${safeBookingUrl ? `
          <a href="${escapeHtml(safeBookingUrl)}" target="_blank" rel="noopener noreferrer" class="map-spot-popup-cta-btn" style="background: ${brandColor}; color: ${popupCtaText};">
            ${actionLabel}
          </a>
        ` : ''}
      </div>
    </div>
  `;
}
