/**
 * 外部地點快速匯入工具（CSV / JSON / Google Maps URL）
 * 所有匯入欄位皆經過輸入大小/筆數上限、網域白名單、座標邊界驗證與 URL 安全過濾。
 */

import { sanitizeHttpUrl } from './sanitize.js';

const JP_BOUNDS = { minLat: 24, maxLat: 46, minLng: 122, maxLng: 146.5 };
const MAX_IMPORT_BYTES = 200_000;
const MAX_IMPORT_ITEMS = 500;

export function isValidJpLatLng(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= JP_BOUNDS.minLat &&
    lat <= JP_BOUNDS.maxLat &&
    lng >= JP_BOUNDS.minLng &&
    lng <= JP_BOUNDS.maxLng
  );
}

function isAllowedGoogleMapsHost(hostname = '') {
  const h = String(hostname || '').toLowerCase();
  return (
    h === 'maps.app.goo.gl' ||
    h === 'goo.gl' ||
    /(?:^|\.)google\.(?:com|co\.jp|com\.tw|com\.hk)$/.test(h)
  );
}

function makeImportedSpot({ name, lat, lng, address = '', note = '', url = '', precision = 'estimated' }, idx = 0) {
  const cleanName = String(name || '').trim().slice(0, 120);
  const safeUrl = sanitizeHttpUrl(url);
  if (!cleanName || !isValidJpLatLng(lat, lng)) return null;
  const roundedLat = Number(lat.toFixed(6));
  const roundedLng = Number(lng.toFixed(6));
  const rand = Math.random().toString(36).slice(2, 7);
  return {
    id: `custom-import-${Date.now().toString(36)}-${idx}-${rand}`,
    name: cleanName,
    nameJa: cleanName,
    category: '美食餐廳',
    brand: '自訂匯入',
    address: String(address || '').trim().slice(0, 200),
    notes: String(note || '').trim().slice(0, 300),
    lat: roundedLat,
    lng: roundedLng,
    coordinates: `${roundedLat}, ${roundedLng}`,
    coordSource: 'user_import',
    coordPrecision: precision,
    referenceUrl: safeUrl,
    bookingUrl: safeUrl,
    googleMapUrl: safeUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${cleanName} ${address || `${roundedLat},${roundedLng}`}`.trim())}`,
    isCustom: true,
    tags: ['外部匯入']
  };
}

/**
 * 解析 Google Maps 連結中的座標（支援 !3dlat!4dlng、@lat,lng、?q=lat,lng）
 * 僅允許 Google Maps 官方網域並檢驗日本國土範圍；回傳 precision ('building' | 'estimated')。
 */
export function parseGoogleMapsUrl(rawUrl = '') {
  const text = String(rawUrl || '').trim();
  if (!/^https?:\/\//i.test(text)) return null;
  try {
    const parsed = new URL(text);
    if (!isAllowedGoogleMapsHost(parsed.hostname)) return null;
  } catch {
    return null;
  }

  const pinMatch = text.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (pinMatch) {
    const lat = parseFloat(pinMatch[1]);
    const lng = parseFloat(pinMatch[2]);
    return isValidJpLatLng(lat, lng) ? { lat, lng, precision: 'building' } : null;
  }
  const atMatch = text.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    const lat = parseFloat(atMatch[1]);
    const lng = parseFloat(atMatch[2]);
    return isValidJpLatLng(lat, lng) ? { lat, lng, precision: 'estimated' } : null;
  }
  const qMatch = text.match(/[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?)(?:,|%2C)(-?\d+(?:\.\d+)?)/i);
  if (qMatch) {
    const lat = parseFloat(qMatch[1]);
    const lng = parseFloat(qMatch[2]);
    return isValidJpLatLng(lat, lng) ? { lat, lng, precision: 'estimated' } : null;
  }
  return null;
}

function splitCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

/**
 * 統一解析文字匯入內容（支援 JSON 陣列、CSV、或每行「名稱, Google Maps 網址」）
 * @returns {{ spots: Array<object>, skipped: number }}
 */
export function parseExternalSpotsText(rawText = '') {
  const text = String(rawText || '').trim();
  if (!text) return { spots: [], skipped: 0 };
  if (text.length > MAX_IMPORT_BYTES) {
    return { spots: [], skipped: 0, error: `輸入內容超過 ${Math.round(MAX_IMPORT_BYTES / 1000)} KB 上限` };
  }

  const spots = [];
  let skipped = 0;

  // 1. JSON array format
  if (text.startsWith('[')) {
    try {
      const arr = JSON.parse(text);
      if (Array.isArray(arr)) {
        arr.slice(0, MAX_IMPORT_ITEMS).forEach((item, idx) => {
          if (!item || typeof item !== 'object' || Array.isArray(item)) {
            skipped++;
            return;
          }
          const s = makeImportedSpot({
            name: item.name || item.title || '',
            lat: Number(item.lat ?? item.latitude),
            lng: Number(item.lng ?? item.lon ?? item.longitude),
            address: item.address || '',
            note: item.note || item.notes || '',
            url: item.url || item.googleMapUrl || item.referenceUrl || '',
            precision: 'estimated'
          }, idx);
          if (s) spots.push(s);
          else skipped++;
        });
        return { spots, skipped };
      }
    } catch {
      // fall through to CSV/line parser
    }
  }

  // 2. CSV or "Name, https://www.google.com/maps/..."
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, MAX_IMPORT_ITEMS + 1);
  let headerCols = null;

  lines.forEach((line, idx) => {
    if (spots.length >= MAX_IMPORT_ITEMS) { skipped++; return; }
    const cols = splitCsvLine(line);
    if (idx === 0 && cols.some((c) => /^(name|名稱|店名|title)$/i.test(c))) {
      headerCols = cols.map((c) => c.toLowerCase());
      return;
    }

    if (headerCols) {
      const get = (aliases) => {
        const colIdx = headerCols.findIndex((h) => aliases.includes(h));
        return colIdx >= 0 ? cols[colIdx] || '' : '';
      };
      const name = get(['name', 'title', '名稱', '店名']);
      let lat = parseFloat(get(['lat', 'latitude', '緯度']));
      let lng = parseFloat(get(['lng', 'lon', 'longitude', '經度']));
      let precision = 'estimated';
      const url = get(['url', 'link', '網址', 'googlemapurl']);
      if ((!Number.isFinite(lat) || !Number.isFinite(lng)) && url) {
        const parsed = parseGoogleMapsUrl(url);
        if (parsed) { lat = parsed.lat; lng = parsed.lng; precision = parsed.precision; }
      }
      const s = makeImportedSpot({
        name,
        lat,
        lng,
        address: get(['address', '地址']),
        note: get(['note', 'notes', '備註']),
        url,
        precision
      }, idx);
      if (s) spots.push(s);
      else skipped++;
      return;
    }

    // No header: handle "name, https://www.google.com/maps/@lat,lng,17z[, note]"
    const urlLineMatch = line.match(/^("(?:""|[^"])*"|[^,]+),\s*(https?:\/\/[^\s,]+(?:,\s*-?\d+(?:\.\d+)?[^\s,]*){0,2})(?:,\s*(.*))?$/i);
    if (urlLineMatch) {
      const namePart = urlLineMatch[1].replace(/^"|"$/g, '').replace(/""/g, '"').trim();
      const rawUrlPart = urlLineMatch[2].trim();
      const notePart = (urlLineMatch[3] || '').trim();
      const parsed = parseGoogleMapsUrl(rawUrlPart);
      const s = parsed
        ? makeImportedSpot({ name: namePart, lat: parsed.lat, lng: parsed.lng, url: rawUrlPart, note: notePart, precision: parsed.precision }, idx)
        : null;
      if (s) spots.push(s);
      else skipped++;
    } else if (cols.length >= 3) {
      const s = makeImportedSpot({
        name: cols[0],
        lat: parseFloat(cols[1]),
        lng: parseFloat(cols[2]),
        address: cols[3] || '',
        note: cols[4] || '',
        precision: 'estimated'
      }, idx);
      if (s) spots.push(s);
      else skipped++;
    } else {
      skipped++;
    }
  });

  return { spots, skipped };
}
