/**
 * 前端安全跳脫與 URL 協議過濾工具，防禦 Leaflet Popup / innerHTML XSS 攻擊
 */

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;'
};

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/[&<>"'`]/g, (ch) => HTML_ESCAPE_MAP[ch] || ch);
}

/**
 * 僅允許安全的 http:// 或 https:// 網址，阻擋 javascript: / data: 與含帳密憑證之釣魚連結
 */
export function sanitizeHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && !parsed.username && !parsed.password) {
      return parsed.href;
    }
  } catch {
    return '';
  }
  return '';
}

/**
 * 過濾並正規化 tel: 撥號連結，僅允許數字、+ 與 -，避免非電話字元注入 href
 */
export function sanitizeTelHref(rawPhone) {
  if (!rawPhone || typeof rawPhone !== 'string') return '';
  const normalized = rawPhone
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[^0-9+-]/g, '');
  const digits = normalized.replace(/[^0-9]/g, '');
  if (digits.length < 6 || digits.length > 20) return '';
  return `tel:${normalized}`;
}

const TRACKING_QUERY_PARAMS = [
  'fbclid',
  'igshid',
  'gclid',
  'yclid',
  'mc_cid',
  'mc_eid'
];

/**
 * 清洗使用者附掛之參考網址（移除常見社群／廣告追蹤參數並限制長度，避免撐爆分享連結）
 */
export function cleanReferenceUrl(rawUrl, maxLen = 300) {
  const safe = sanitizeHttpUrl(rawUrl);
  if (!safe) return '';
  try {
    const parsed = new URL(safe);
    for (const key of [...parsed.searchParams.keys()]) {
      const lower = key.toLowerCase();
      if (lower.startsWith('utm_') || TRACKING_QUERY_PARAMS.includes(lower)) {
        parsed.searchParams.delete(key);
      }
    }
    const cleaned = parsed.href;
    return cleaned.length <= maxLen ? cleaned : '';
  } catch {
    return '';
  }
}
