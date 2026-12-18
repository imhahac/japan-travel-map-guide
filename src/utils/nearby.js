/**
 * Phase 2: 旅途現場「我附近有什麼」GPS 工具與三段式底部抽屜狀態機
 */

export const MOBILE_BREAKPOINT_PX = 860;

export function isMobileViewport() {
  return typeof window !== 'undefined' && window.innerWidth <= MOBILE_BREAKPOINT_PX;
}

export const NEARBY_RADIUS_OPTIONS = [
  { meters: 500, label: '500m (約6分)' },
  { meters: 1000, label: '1km (約12分)' },
  { meters: 2500, label: '2.5km' }
];

export const GPS_ACCURACY_WARNING_THRESHOLD = 300; // meters

export function isLowAccuracy(accuracy) {
  return typeof accuracy === 'number' && !Number.isNaN(accuracy) && accuracy > GPS_ACCURACY_WARNING_THRESHOLD;
}

export function formatDistanceWalk(meters) {
  if (typeof meters !== 'number' || !Number.isFinite(meters) || meters < 0) return '';
  const walkMin = Math.max(1, Math.round(meters / 80)); // 80m/min walking speed
  if (meters < 1000) {
    return `${Math.round(meters)}m · 步行約 ${walkMin} 分`;
  }
  return `${(meters / 1000).toFixed(1)}km · 約 ${walkMin} 分`;
}

export function getGeolocationErrorMessage(err) {
  if (!err) return '無法取得您的目前位置';
  if (err.code === 1) {
    return '定位權限被拒絕：請至瀏覽器或手機系統設定開啟位置存取權限後再試';
  }
  if (err.code === 2) {
    return '目前無法偵測 GPS 訊號（地下街或室內可能訊號較弱）';
  }
  if (err.code === 3) {
    return '定位逾時，請移動至訊號較佳處重試';
  }
  return `無法取得位置：${err.message || '請檢查定位設定'}`;
}

/**
 * 三段式底部抽屜狀態轉換：'peek' (收合) <-> 'half' (半開) <-> 'full' (全開)
 * deltaY < 0 表示向上滑動展開；deltaY > 0 表示向下滑動收合
 */
export function resolveDrawerSnap(currentSnap, deltaY, threshold = 32) {
  const order = ['peek', 'half', 'full'];
  const idx = Math.max(0, order.indexOf(currentSnap));

  if (deltaY < -threshold) {
    // 向上滑動大幅超過 140px 直接全開，否則展開一階
    if (deltaY < -140) return 'full';
    return order[Math.min(order.length - 1, idx + 1)];
  }
  if (deltaY > threshold) {
    // 向下滑動大幅超過 140px 直接收合，否則收合一階
    if (deltaY > 140) return 'peek';
    return order[Math.max(0, idx - 1)];
  }
  return currentSnap;
}

export function cycleDrawerSnapOnTap(currentSnap) {
  if (currentSnap === 'peek') return 'half';
  if (currentSnap === 'half') return 'full';
  return 'peek';
}

export function getViewportForPoint(lat, lng, radiusMeters = 2500) {
  const latDelta = radiusMeters / 111000;
  const lngDelta = radiusMeters / (111000 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  return {
    north: lat + latDelta,
    south: lat - latDelta,
    east: lng + lngDelta,
    west: lng - lngDelta,
    center: { lat, lng }
  };
}
