/**
 * 免費免金鑰、原生支援 CORS 與 TWD/HKD/USD 之即時日圓匯率取得與快取模組
 * - 主來源：ExchangeRate-API Open Access (https://open.er-api.com/v6/latest/JPY)
 *   ※ 依官方開放授權條款必須標註來源連結："Rates By Exchange Rate API" -> https://www.exchangerate-api.com
 * - 備援來源：fawazahmed0/exchange-api via jsDelivr (零速率限制開源匯率 CDN)
 */

import { sanitizeHttpUrl } from './sanitize.js';

export const FX_LIVE_CACHE_KEY = 'japan_guide_jpy_live_fx_v1';
export const FX_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 小時快取以符合主來源公平使用政策

export const DEFAULT_OFFLINE_FX_RATES = {
  TWD: 0.205,
  HKD: 0.0485,
  USD: 0.0062
};

export const FX_PROVIDER_META = {
  er_api: {
    id: 'er_api',
    label: 'Rates By Exchange Rate API',
    shortName: 'ExchangeRate-API',
    url: 'https://www.exchangerate-api.com',
    endpoint: 'https://open.er-api.com/v6/latest/JPY'
  },
  fawaz_cdn: {
    id: 'fawaz_cdn',
    label: 'fawazahmed0/exchange-api (jsDelivr)',
    shortName: 'fawazahmed0 CDN',
    url: 'https://github.com/fawazahmed0/exchange-api',
    endpoint: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/jpy.min.json'
  },
  offline_default: {
    id: 'offline_default',
    label: '離線內建基準匯率',
    shortName: '內建預設',
    url: '',
    endpoint: ''
  }
};

function isValidRate(v) {
  return typeof v === 'number' && Number.isFinite(v) && v > 0.0001 && v < 5;
}

export function formatFxRateValue(rate, currency = 'TWD') {
  const n = Number(rate);
  if (!isValidRate(n)) {
    return String(DEFAULT_OFFLINE_FX_RATES[currency] || DEFAULT_OFFLINE_FX_RATES.TWD);
  }
  return currency === 'USD' ? n.toFixed(5).replace(/0$/, '') : n.toFixed(4);
}

function formatUtcDateLabel(raw) {
  if (!raw) return '';
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return str.slice(0, 16);
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tokyo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(parsed);
  } catch {
    return parsed.toISOString().slice(0, 10);
  }
}

export function loadCachedFxRates() {
  try {
    const raw = localStorage.getItem(FX_LIVE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.rates) return null;
    const { TWD, HKD, USD } = parsed.rates;
    if (!isValidRate(TWD) || !isValidRate(HKD) || !isValidRate(USD)) return null;
    const meta = FX_PROVIDER_META[parsed.sourceId] || FX_PROVIDER_META.er_api;
    return {
      rates: { TWD, HKD, USD },
      sourceId: meta.id,
      sourceLabel: parsed.sourceLabel || meta.label,
      sourceUrl: parsed.sourceUrl || meta.url,
      updatedAtLabel: String(parsed.updatedAtLabel || ''),
      fetchedAt: Number(parsed.fetchedAt) || 0
    };
  } catch {
    return null;
  }
}

export function saveCachedFxRates(payload) {
  try {
    if (!payload?.rates) return;
    localStorage.setItem(FX_LIVE_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore quota errors
  }
}

export function isFxCacheFresh(cached, now = Date.now()) {
  if (!cached || !cached.fetchedAt) return false;
  return now - cached.fetchedAt >= 0 && now - cached.fetchedAt < FX_CACHE_TTL_MS;
}

async function fetchJsonWithTimeout(url, fetchImpl, timeoutMs = 6000) {
  let timer = null;
  try {
    let signal;
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      signal = AbortSignal.timeout(timeoutMs);
    } else if (typeof AbortController !== 'undefined') {
      const controller = new AbortController();
      timer = setTimeout(() => controller.abort(), timeoutMs);
      signal = controller.signal;
    }
    const res = await fetchImpl(url, { ...(signal ? { signal } : {}) });
    if (!res || !res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function fetchLiveJpyRates({
  fetchImpl = typeof fetch === 'function' ? fetch : null,
  force = false,
  now = Date.now()
} = {}) {
  const cached = loadCachedFxRates();
  if (!force && isFxCacheFresh(cached, now)) {
    return { ...cached, status: 'cached' };
  }

  if (fetchImpl) {
    // 1. Primary: ExchangeRate-API Open Access
    const erJson = await fetchJsonWithTimeout(FX_PROVIDER_META.er_api.endpoint, fetchImpl);
    const erRates = erJson?.rates;
    if (
      erJson?.result === 'success' &&
      isValidRate(erRates?.TWD) &&
      isValidRate(erRates?.HKD) &&
      isValidRate(erRates?.USD)
    ) {
      const payload = {
        rates: {
          TWD: erRates.TWD,
          HKD: erRates.HKD,
          USD: erRates.USD
        },
        sourceId: 'er_api',
        sourceLabel: FX_PROVIDER_META.er_api.label,
        sourceUrl: sanitizeHttpUrl(erJson.provider) || FX_PROVIDER_META.er_api.url,
        updatedAtLabel: formatUtcDateLabel(erJson.time_last_update_utc),
        fetchedAt: now
      };
      saveCachedFxRates(payload);
      return { ...payload, status: 'live' };
    }

    // 2. Fallback: fawazahmed0/exchange-api (jsDelivr)
    const fwJson = await fetchJsonWithTimeout(FX_PROVIDER_META.fawaz_cdn.endpoint, fetchImpl);
    const fwJpy = fwJson?.jpy;
    if (
      isValidRate(fwJpy?.twd) &&
      isValidRate(fwJpy?.hkd) &&
      isValidRate(fwJpy?.usd)
    ) {
      const payload = {
        rates: {
          TWD: fwJpy.twd,
          HKD: fwJpy.hkd,
          USD: fwJpy.usd
        },
        sourceId: 'fawaz_cdn',
        sourceLabel: FX_PROVIDER_META.fawaz_cdn.label,
        sourceUrl: FX_PROVIDER_META.fawaz_cdn.url,
        updatedAtLabel: formatUtcDateLabel(fwJson.date),
        fetchedAt: now
      };
      saveCachedFxRates(payload);
      return { ...payload, status: 'live' };
    }
  }

  if (cached) {
    return { ...cached, status: 'stale_cache' };
  }

  return {
    rates: { ...DEFAULT_OFFLINE_FX_RATES },
    sourceId: 'offline_default',
    sourceLabel: FX_PROVIDER_META.offline_default.label,
    sourceUrl: '',
    updatedAtLabel: '2026-12',
    fetchedAt: 0,
    status: 'offline'
  };
}
