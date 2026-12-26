import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  ReceiptText,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Trash2,
  ExternalLink,
  Calculator,
  PlaneTakeoff,
  Download
} from 'lucide-react';
import { useModalFocusTrap } from '../utils/focusTrap.js';
import { TAX_FREE_PLATFORMS } from '../constants/taxFreeGuide.js';
import { getTodayJstDateKey, summarizeTaxReceipts } from '../utils/taxReceiptsStorage.js';
import { DEFAULT_OFFLINE_FX_RATES, loadCachedFxRates } from '../utils/exchangeRateApi.js';
import { neutralizeCsvCell } from '../utils/collectionsExport.js';
import { sanitizeHttpUrl } from '../utils/sanitize.js';

const FILTER_OPTIONS = [
  { id: 'all', label: '全部單據' },
  { id: 'pending_customs', label: '待海關核驗' },
  { id: 'pending_refund', label: '待入帳' },
  { id: 'done', label: '已結案' }
];

const PAYOUT_LABELS = {
  card_jcb_mc: '💳 JCB / Master 退刷',
  card_visa: '💳 VISA 退刷',
  airport_cash: '💴 機場領現金'
};

/**
 * 2026/11 新制「離境退稅收據紀錄本」獨立工具視窗
 * 協助旅人集中管理多筆掃碼退稅單據、JPrefund 必註冊提醒、海關電子核驗與離境後入帳核對
 */
export default function TaxReceiptModal({
  isOpen,
  receipts = [],
  fxRate = null,
  onAddReceipt,
  onToggleReceiptFlag,
  onRemoveReceipt,
  onClearReceipts,
  onOpenCalc,
  onClose
}) {
  const cardRef = useRef(null);
  const [filterMode, setFilterMode] = useState('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [formStoreName, setFormStoreName] = useState('');
  const [formPlatformId, setFormPlatformId] = useState('j_taxrefund');
  const [formDate, setFormDate] = useState(() => getTodayJstDateKey());
  const [formIncludedJpy, setFormIncludedJpy] = useState('11000');
  const [formEstRefundJpy, setFormEstRefundJpy] = useState('1000');
  const [formPayout, setFormPayout] = useState('card_jcb_mc');
  const [formNote, setFormNote] = useState('');

  useModalFocusTrap(isOpen, cardRef);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const summary = useMemo(() => summarizeTaxReceipts(receipts), [receipts]);

  const filteredReceipts = useMemo(() => {
    return receipts.filter((r) => {
      if (filterMode === 'pending_customs') return !r.customsChecked;
      if (filterMode === 'pending_refund') return !r.refundReceived;
      if (filterMode === 'done') return r.customsChecked && r.refundReceived;
      return true;
    });
  }, [receipts, filterMode]);

  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const manualFxRate = useMemo(() => {
    if (fxRate) return Number(fxRate);
    try {
      const saved = Number(localStorage.getItem('japan_guide_jpy_fx_rate_v1'));
      if (Number.isFinite(saved) && saved > 0 && saved < 10) return saved;
    } catch {
      // ignore storage errors
    }
    const cachedTwd = loadCachedFxRates()?.rates?.TWD;
    return cachedTwd || DEFAULT_OFFLINE_FX_RATES.TWD;
  }, [fxRate]);

  if (!isOpen) return null;

  const safeFx = Number.isFinite(Number(manualFxRate)) && Number(manualFxRate) > 0 ? Number(manualFxRate) : DEFAULT_OFFLINE_FX_RATES.TWD;

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const included = Math.max(0, Math.round(Number(formIncludedJpy) || 0));
    if (included <= 0) return;
    const refund = Math.min(included, Math.max(0, Math.round(Number(formEstRefundJpy) || 0)));
    const plat = TAX_FREE_PLATFORMS[formPlatformId] || TAX_FREE_PLATFORMS.j_taxrefund;
    onAddReceipt?.({
      storeName: formStoreName.trim() || '日本免稅購物',
      brandId: 'manual',
      brandName: formStoreName.trim() || '手動紀錄門市',
      platformId: plat.id,
      platformName: plat.name,
      date: formDate || getTodayJstDateKey(),
      taxIncludedJpy: included,
      taxExcludedJpy: Math.round(included / 1.1),
      estimatedNetRefundJpy: refund,
      payoutMethod: formPayout,
      note: formNote.trim()
    });
    setFormStoreName('');
    setFormNote('');
    setShowAddForm(false);
  };

  const jprefundUrl = sanitizeHttpUrl(TAX_FREE_PLATFORMS.jprefund.officialUrl);

  return (
    <div
      className="phrasebook-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tax-receipt-wallet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="currency-modal-card currency-modal-wide tax-receipt-modal-card" ref={cardRef}>
        <div className="phrasebook-header">
          <div className="phrasebook-title-wrap">
            <ReceiptText size={18} color="var(--primary-text)" />
            <div>
              <h3 id="tax-receipt-wallet-title">2026/11 退稅收據紀錄本</h3>
              <p>離線追蹤每筆退稅單據、預註冊狀態、機場海關掃碼與入帳核對</p>
            </div>
          </div>
          <button
            type="button"
            className="inspector-close-btn"
            onClick={onClose}
            aria-label="關閉收據紀錄本"
          >
            <X size={16} />
          </button>
        </div>

        <div className="currency-modal-body">
          {/* 總覽統計面板 */}
          <div className="tax-receipt-summary-grid">
            <div className="tax-receipt-stat-card">
              <small>已登錄單據</small>
              <strong>{summary.count} 筆</strong>
              <span>含稅累計 ¥{summary.totalIncludedJpy.toLocaleString()}</span>
            </div>
            <div className="tax-receipt-stat-card highlight">
              <small>預估實拿淨退稅</small>
              <strong>¥{summary.totalEstimatedRefundJpy.toLocaleString()}</strong>
              <span>約 NT$ {Math.round(summary.totalEstimatedRefundJpy * safeFx).toLocaleString()}</span>
            </div>
            <div className="tax-receipt-stat-card">
              <small>待海關核驗 / 待入帳</small>
              <strong>
                {summary.pendingCustomsCount} / {summary.pendingRefundCount}
              </strong>
              <span>已入帳 ¥{summary.receivedRefundJpy.toLocaleString()}</span>
            </div>
          </div>

          {/* 系統強制預註冊與無現金警告條 */}
          {summary.jprefundPendingCount > 0 && (
            <div className="taxfree-warn-banner">
              <AlertTriangle size={15} />
              <div>
                <strong>偵測到 {summary.jprefundPendingCount} 筆 JPrefund (Smart Detax) 未入帳單據：</strong>
                <span>無論機場領現或退信用卡，都強制事先開通帳號、上傳護照並綁定收款卡！</span>
                {jprefundUrl && (
                  <>
                    {' '}
                    <a href={jprefundUrl} target="_blank" rel="noopener noreferrer" className="tax-receipt-inline-link">
                      前往 JPrefund 官網 <ExternalLink size={11} />
                    </a>
                  </>
                )}
              </div>
            </div>
          )}

          {summary.pieVatCount > 0 && (
            <div className="taxfree-rule-callout">
              <PlaneTakeoff size={15} className="taxfree-callout-icon" />
              <div>
                <strong>PIE VAT 提醒：</strong>清單內有 {summary.pieVatCount} 筆三井 Outlet / LaLaport 等 PIE VAT 單據，
                不提供機場現金領取，離境海關核驗後將退刷至 App 綁定支付工具。
              </div>
            </div>
          )}

          {/* 工具列：篩選、手動補記與前往試算器 */}
          <div className="tax-receipt-toolbar">
            <div className="taxfree-dir-pills">
              {FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`chip-mini-btn ${filterMode === opt.id ? 'active' : ''}`}
                  onClick={() => setFilterMode(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="tax-receipt-toolbar-actions">
              {receipts.length > 0 && (
                <button
                  type="button"
                  className="btn-action btn-secondary tax-receipt-mini-btn"
                  onClick={() => {
                    const header = ['日期(JST)', '店名', '退稅平台', '含稅JPY', '預估淨退稅JPY', '領取方式', '海關核驗', '已入帳'];
                    const lines = [header.map(neutralizeCsvCell).join(',')];
                    for (const r of receipts) {
                      lines.push([
                        r.date || '',
                        r.storeName || '',
                        TAX_FREE_PLATFORMS[r.platformId]?.name || r.platformId || '',
                        r.taxIncludedJpy ?? 0,
                        r.estimatedNetRefundJpy ?? 0,
                        PAYOUT_LABELS[r.payoutMethod] || r.payoutMethod || '',
                        r.customsChecked ? '是' : '否',
                        r.refundReceived ? '是' : '否'
                      ].map(neutralizeCsvCell).join(','));
                    }
                    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `japan-taxfree-receipts-${getTodayJstDateKey()}.csv`;
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}
                  title="匯出退稅收據 CSV 備份檔"
                >
                  <Download size={13} />
                  <span>匯出 CSV</span>
                </button>
              )}
              {onOpenCalc && (
                <button
                  type="button"
                  className="btn-action btn-secondary tax-receipt-mini-btn"
                  onClick={() => {
                    onClose?.();
                    onOpenCalc();
                  }}
                >
                  <Calculator size={13} />
                  <span>試算後存入</span>
                </button>
              )}
              <button
                type="button"
                className="btn-action btn-primary tax-receipt-mini-btn"
                onClick={() => setShowAddForm((prev) => !prev)}
              >
                <Plus size={13} />
                <span>{showAddForm ? '收起表單' : '新增收據'}</span>
              </button>
            </div>
          </div>

          {showAddForm && (
            <form className="tax-receipt-add-form" onSubmit={handleManualSubmit}>
              <div className="currency-grid-2">
                <label className="currency-field">
                  <span>門市 / 店家名稱</span>
                  <input
                    type="text"
                    value={formStoreName}
                    onChange={(e) => setFormStoreName(e.target.value)}
                    placeholder="如：唐吉訶德 新宿東口店"
                    maxLength={60}
                    required
                  />
                </label>
                <label className="currency-field">
                  <span>退稅平台系統</span>
                  <select
                    value={formPlatformId}
                    onChange={(e) => setFormPlatformId(e.target.value)}
                  >
                    {Object.values(TAX_FREE_PLATFORMS).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="currency-grid-2">
                <label className="currency-field">
                  <span>刷卡含稅總額 (JPY)</span>
                  <input
                    type="number"
                    min="1"
                    value={formIncludedJpy}
                    onChange={(e) => setFormIncludedJpy(e.target.value)}
                    required
                  />
                </label>
                <label className="currency-field">
                  <span>預估淨退稅金額 (JPY)</span>
                  <input
                    type="number"
                    min="0"
                    value={formEstRefundJpy}
                    onChange={(e) => setFormEstRefundJpy(e.target.value)}
                  />
                </label>
              </div>
              <div className="currency-grid-2">
                <label className="currency-field">
                  <span>消費日期</span>
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                  />
                </label>
                <label className="currency-field">
                  <span>領款方式</span>
                  <select value={formPayout} onChange={(e) => setFormPayout(e.target.value)}>
                    <option value="card_jcb_mc">💳 JCB / Master 退刷</option>
                    <option value="card_visa">💳 VISA 退刷</option>
                    <option value="airport_cash">💴 機場現金領取</option>
                  </select>
                </label>
              </div>
              <div className="tax-receipt-form-footer">
                <input
                  type="text"
                  value={formNote}
                  onChange={(e) => setFormNote(e.target.value)}
                  placeholder="備註單號、品項或已掃碼紀錄（選填）"
                  maxLength={100}
                />
                <button type="submit" className="btn-action btn-primary">
                  儲存紀錄
                </button>
              </div>
            </form>
          )}

          {/* 收據清單 */}
          {filteredReceipts.length === 0 ? (
            <div className="tax-receipt-empty">
              <ReceiptText size={28} />
              <strong>
                {receipts.length === 0
                  ? '尚未存入任何 2026/11 新制退稅收據'
                  : '此篩選條件下無收據紀錄'}
              </strong>
              <p>
                結帳當下可點開「退稅／試算」算出實拿金額後一鍵存入收據本，或點擊右上角「新增收據」手動補登，離境過海關與對帳零漏單！
              </p>
            </div>
          ) : (
            <div className="tax-receipt-list">
              {filteredReceipts.map((item) => {
                const isDone = item.customsChecked && item.refundReceived;
                const isJprefund = item.platformId === 'jprefund';
                return (
                  <div key={item.id} className={`tax-receipt-row ${isDone ? 'is-done' : ''}`}>
                    <div className="tax-receipt-row-main">
                      <div className="tax-receipt-row-head">
                        <strong>{item.storeName}</strong>
                        <span className="taxfree-plat-pill">{item.platformName}</span>
                        {isJprefund && !item.refundReceived && (
                          <span className="taxfree-reg-badge warn">需預先註冊綁卡</span>
                        )}
                      </div>
                      <div className="tax-receipt-row-meta">
                        <span>📅 {item.date}</span>
                        <span>💳 刷含稅 ¥{item.taxIncludedJpy.toLocaleString()}</span>
                        <strong className="tax-receipt-refund-amt">
                          實拿估 ¥{item.estimatedNetRefundJpy.toLocaleString()}
                        </strong>
                        <span>{PAYOUT_LABELS[item.payoutMethod] || item.payoutMethod}</span>
                      </div>
                      {item.note && <div className="tax-receipt-row-note">📝 {item.note}</div>}
                    </div>

                    <div className="tax-receipt-row-checks">
                      <button
                        type="button"
                        className={`tax-receipt-check-btn ${item.customsChecked ? 'checked' : ''}`}
                        onClick={() => onToggleReceiptFlag?.(item.id, 'customsChecked')}
                        aria-pressed={item.customsChecked}
                      >
                        <CheckCircle2 size={13} />
                        <span>{item.customsChecked ? '海關已核驗' : '待過海關'}</span>
                      </button>
                      <button
                        type="button"
                        className={`tax-receipt-check-btn ${item.refundReceived ? 'checked' : ''}`}
                        onClick={() => onToggleReceiptFlag?.(item.id, 'refundReceived')}
                        aria-pressed={item.refundReceived}
                      >
                        <CheckCircle2 size={13} />
                        <span>{item.refundReceived ? '退稅已入帳' : '待入帳'}</span>
                      </button>
                      <button
                        type="button"
                        className="tax-receipt-del-btn"
                        onClick={() => onRemoveReceipt?.(item.id)}
                        aria-label={`刪除 ${item.storeName} 收據`}
                        title="刪除此筆紀錄"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {receipts.length > 0 && (
            <div className="tax-receipt-clear-wrap">
              {confirmClearAll ? (
                <div style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>確定清空 {receipts.length} 筆？</span>
                  <button
                    type="button"
                    className="banner-reset-btn"
                    onClick={() => {
                      setConfirmClearAll(false);
                      onClearReceipts?.();
                    }}
                  >
                    確認清空
                  </button>
                  <button type="button" className="chip-mini-btn" onClick={() => setConfirmClearAll(false)}>
                    取消
                  </button>
                </div>
              ) : (
                <button type="button" className="banner-reset-btn" onClick={() => setConfirmClearAll(true)}>
                  清空全部收據紀錄
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
