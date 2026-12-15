/**
 * Phase 4: 脈絡化旅途實用標籤快篩（嚴格依官方/現有資料萃取，不臆測不造假）
 */

export const TRAVEL_FEATURES = {
  free_breakfast: {
    id: 'free_breakfast',
    label: '🍳 免費早餐',
    shortLabel: '免費早餐',
    regex: /免費早餐|無料朝食|朝食無料/i
  },
  public_bath: {
    id: 'public_bath',
    label: '♨️ 大浴場',
    shortLabel: '大浴場',
    regex: /大浴場/i
  },
  tax_free: {
    id: 'tax_free',
    label: '🛂 免稅 (Tax-Free)',
    shortLabel: '免稅',
    regex: /免稅|免税|Tax[- ]?Free/i
  },
  '24h': {
    id: '24h',
    label: '🕒 24小時營業 (已標記)',
    shortLabel: '24H',
    regex: /24時間|24小時|24H/i
  },
  parking: {
    id: 'parking',
    label: '🅿️ 附停車場',
    shortLabel: '附停車場',
    regex: /停車場|駐車場/i
  },
  online_booking: {
    id: 'online_booking',
    label: '📅 可線上訂位',
    shortLabel: '可線上訂位',
    regex: /可線上訂位|オンライン予約|Online Booking/i
  }
};

export const CONTEXTUAL_FEATURES_BY_CATEGORY = {
  '飯店': ['free_breakfast', 'public_bath', 'parking'],
  '購物藥妝': ['tax_free', '24h', 'parking'],
  '美食餐廳': ['24h'],
  '米其林餐廳': ['online_booking'],
  '便利商店': ['24h']
};

export function extractSpotFeatures(spot) {
  if (!spot) return [];
  if (Array.isArray(spot.features)) return spot.features;

  const tagsStr = Array.isArray(spot.tags) ? spot.tags.join(' ') : String(spot.tags || '');
  const hoursStr = String(spot.openingHours || '');
  const text = `${spot.name || ''} ${tagsStr} ${hoursStr} ${spot.notes || ''}`;
  const found = [];

  for (const [id, def] of Object.entries(TRAVEL_FEATURES)) {
    if (def.regex.test(text)) {
      found.push(id);
    }
  }
  return found;
}

export function getContextualFeatureDefs(category) {
  const ids = CONTEXTUAL_FEATURES_BY_CATEGORY[category] || [];
  return ids.map((id) => TRAVEL_FEATURES[id]).filter(Boolean);
}

export function spotMatchesFeatures(spot, selectedFeatures = []) {
  if (!selectedFeatures || selectedFeatures.length === 0) return true;
  const spotFeats = extractSpotFeatures(spot);
  return selectedFeatures.every((f) => spotFeats.includes(f));
}
