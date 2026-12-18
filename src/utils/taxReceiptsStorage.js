/**
 * 2026/11 日本事後退稅「離境海關核驗收據紀錄本」本機儲存工具
 * - 100% 離線儲存於 localStorage，協助追蹤各店退稅單據、JPrefund 預註冊、過海關核驗與入帳狀態
 */

export const TAX_RECEIPTS_STORAGE_KEY = 'japan_guide_taxfree_receipts_v1';
const MAX_TAX_RECEIPTS = 200;

export function getTodayJstDateKey(now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tokyo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(now);
  } catch {
    return new Date(now.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  }
}

export function normalizeTaxReceiptRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const taxIncludedJpy = Math.max(0, Math.round(Number(raw.taxIncludedJpy) || 0));
  if (taxIncludedJpy <= 0) return null;
  const taxExcludedJpy = Math.max(0, Math.round(Number(raw.taxExcludedJpy) || 0));
  const estimatedNetRefundJpy = Math.max(0, Math.round(Number(raw.estimatedNetRefundJpy) || 0));
  return {
    id: String(raw.id || `rcpt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
    storeName: String(raw.storeName || raw.brandName || '日本免稅門市').slice(0, 80),
    brandId: String(raw.brandId || 'custom').slice(0, 40),
    brandName: String(raw.brandName || raw.storeName || '自訂店家').slice(0, 60),
    platformId: String(raw.platformId || 'j_taxrefund').slice(0, 40),
    platformName: String(raw.platformName || 'J-TaxRefund').slice(0, 40),
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date || '')) ? String(raw.date) : getTodayJstDateKey(),
    taxIncludedJpy,
    taxExcludedJpy,
    estimatedNetRefundJpy,
    payoutMethod: ['card_jcb_mc', 'card_visa', 'airport_cash'].includes(raw.payoutMethod)
      ? raw.payoutMethod
      : 'card_jcb_mc',
    customsChecked: Boolean(raw.customsChecked),
    refundReceived: Boolean(raw.refundReceived),
    note: String(raw.note || '').slice(0, 120),
    createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now()
  };
}

export function loadTaxReceipts() {
  try {
    const raw = localStorage.getItem(TAX_RECEIPTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeTaxReceiptRecord).filter(Boolean).slice(0, MAX_TAX_RECEIPTS);
  } catch {
    return [];
  }
}

export function saveTaxReceipts(receipts) {
  try {
    const safeList = (Array.isArray(receipts) ? receipts : [])
      .map(normalizeTaxReceiptRecord)
      .filter(Boolean)
      .slice(0, MAX_TAX_RECEIPTS);
    localStorage.setItem(TAX_RECEIPTS_STORAGE_KEY, JSON.stringify(safeList));
  } catch {
    // ignore storage quota errors
  }
}

export function createTaxReceiptRecord(input) {
  return normalizeTaxReceiptRecord({
    ...input,
    id: `rcpt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    date: input?.date || getTodayJstDateKey(),
    customsChecked: Boolean(input?.customsChecked),
    refundReceived: Boolean(input?.refundReceived),
    createdAt: Date.now()
  });
}

export function summarizeTaxReceipts(receipts = []) {
  const list = Array.isArray(receipts) ? receipts : [];
  let totalIncludedJpy = 0;
  let totalEstimatedRefundJpy = 0;
  let receivedRefundJpy = 0;
  let pendingCustomsCount = 0;
  let pendingRefundCount = 0;
  let jprefundPendingCount = 0;
  let pieVatCount = 0;

  for (const r of list) {
    if (!r) continue;
    totalIncludedJpy += Number(r.taxIncludedJpy) || 0;
    const est = Number(r.estimatedNetRefundJpy) || 0;
    totalEstimatedRefundJpy += est;
    if (r.refundReceived) {
      receivedRefundJpy += est;
    } else {
      pendingRefundCount += 1;
    }
    if (!r.customsChecked) {
      pendingCustomsCount += 1;
    }
    if (r.platformId === 'jprefund' && !r.refundReceived) {
      jprefundPendingCount += 1;
    }
    if (r.platformId === 'pie_vat' && !r.refundReceived) {
      pieVatCount += 1;
    }
  }

  return {
    count: list.length,
    totalIncludedJpy,
    totalEstimatedRefundJpy,
    receivedRefundJpy,
    pendingCustomsCount,
    pendingRefundCount,
    jprefundPendingCount,
    pieVatCount
  };
}
