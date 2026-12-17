import React, { useEffect, useRef, useState } from 'react';
import { X, Calculator, Plus, Trash2, CheckCircle2, Info } from 'lucide-react';
import { useModalFocusTrap } from '../utils/focusTrap.js';

const FX_STORAGE_KEY = 'japan_guide_jpy_fx_rate_v1';
const BASKET_STORAGE_KEY = 'japan_guide_taxfree_basket_v1';

function loadInitialRate() {
  try {
    const saved = Number(localStorage.getItem(FX_STORAGE_KEY));
    if (Number.isFinite(saved) && saved > 0 && saved < 5) return String(saved);
  } catch {
    // Ignore storage errors
  }
  return '0.215';
}

function loadInitialBasket() {
  try {
    const raw = localStorage.getItem(BASKET_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x) => x && typeof x.jpy === 'number' && x.jpy > 0).slice(0, 30);
  } catch {
    return [];
  }
}

/**
 * 100% 離線日幣匯率與 ¥5,000 免稅門檻累計試算器
 */
export default function CurrencyTaxModal({ isOpen, spotName = '', onClose }) {
  const cardRef = useRef(null);
  const [jpyInput, setJpyInput] = useState('5500');
  const [fxRateInput, setFxRateInput] = useState(loadInitialRate);
  const [currencyLabel, setCurrencyLabel] = useState('TWD');
  const [taxRate, setTaxRate] = useState(10); // 10% general or 8% food/drinks
  const [priceIncludesTax, setPriceIncludesTax] = useState(true);
  const [cardFeePct, setCardFeePct] = useState(1.5);
  const [itemLabel, setItemLabel] = useState('');
  const [basket, setBasket] = useState(loadInitialBasket);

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

  useEffect(() => {
    try {
      const rate = Number(fxRateInput);
      if (Number.isFinite(rate) && rate > 0 && rate < 5) {
        localStorage.setItem(FX_STORAGE_KEY, String(rate));
      }
    } catch {
      // ignore
    }
  }, [fxRateInput]);

  useEffect(() => {
    try {
      localStorage.setItem(BASKET_STORAGE_KEY, JSON.stringify(basket));
    } catch {
      // ignore
    }
  }, [basket]);

  if (!isOpen) return null;

  const amount = Math.min(100_000_000, Math.max(0, Number(jpyInput) || 0));
  const rate = Math.min(10, Math.max(0.01, Number(fxRateInput) || 0.215));
  const multiplier = 1 + taxRate / 100;

  const taxExcludedJpy = priceIncludesTax ? Math.round(amount / multiplier) : Math.round(amount);
  const taxIncludedJpy = priceIncludesTax ? Math.round(amount) : Math.round(amount * multiplier);
  const taxRefundSavedJpy = Math.max(0, taxIncludedJpy - taxExcludedJpy);

  const basketExcludedSum = basket.reduce((acc, item) => acc + item.taxExcludedJpy, 0);
  const effectiveExcludedTotal = basket.length > 0 ? basketExcludedSum : taxExcludedJpy;
  const remainingForTaxFree = Math.max(0, 5000 - effectiveExcludedTotal);
  const progressPct = Math.min(100, Math.round((effectiveExcludedTotal / 5000) * 100));

  const feeFactor = 1 + Math.max(0, Number(cardFeePct) || 0) / 100;
  const convertedTaxed = Math.round(taxIncludedJpy * rate * feeFactor);
  const convertedTaxFree = Math.round(taxExcludedJpy * rate * feeFactor);

  const handleAddToBasket = () => {
    if (taxExcludedJpy <= 0) return;
    setBasket((prev) => [
      ...prev.slice(0, 29),
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: itemLabel.trim() || spotName || `商品 #${prev.length + 1}`,
        jpy: taxIncludedJpy,
        taxExcludedJpy,
        taxRate
      }
    ]);
    setItemLabel('');
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="日幣匯率與免稅 ¥5,000 試算器"
      onClick={onClose}
    >
      <div ref={cardRef} className="currency-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="collections-modal-header">
          <div className="collections-modal-title-wrap">
            <Calculator size={18} color="var(--primary-text)" />
            <div>
              <h3>免稅門檻與日幣試算器（離線可用）</h3>
              <p>{spotName ? `正在逛「${spotName}」・快速確認退稅與刷卡折合` : '支援未稅／含稅換算、10%／8% 稅率與 ¥5,000 湊單統計'}</p>
            </div>
          </div>
          <button type="button" className="inspector-close-btn" onClick={onClose} aria-label="關閉試算器">
            <X size={18} />
          </button>
        </div>

        <div className="currency-modal-body">
          <div className="currency-grid-2">
            <label className="currency-field">
              <span>商品標價（¥ 日圓）</span>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                step="100"
                value={jpyInput}
                onChange={(e) => setJpyInput(e.target.value)}
              />
            </label>
            <label className="currency-field">
              <span>參考匯率（1 JPY → {currencyLabel}）</span>
              <div className="currency-rate-wrap">
                <input
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  max="5"
                  step="0.001"
                  value={fxRateInput}
                  onChange={(e) => setFxRateInput(e.target.value)}
                />
                <select
                  aria-label="選擇目標幣別"
                  value={currencyLabel}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCurrencyLabel(next);
                    if (next === 'HKD') setFxRateInput('0.052');
                    else if (next === 'TWD') setFxRateInput('0.215');
                  }}
                >
                  <option value="TWD">TWD 台幣</option>
                  <option value="HKD">HKD 港幣</option>
                </select>
              </div>
            </label>
          </div>

          <div className="currency-toggles-row">
            <div className="currency-pill-group" role="group" aria-label="日本消費稅率">
              <button
                type="button"
                className={`nearby-radius-pill ${taxRate === 10 ? 'active' : ''}`}
                onClick={() => setTaxRate(10)}
              >
                一般藥妝家電 10%
              </button>
              <button
                type="button"
                className={`nearby-radius-pill ${taxRate === 8 ? 'active' : ''}`}
                onClick={() => setTaxRate(8)}
              >
                外帶食品飲料 8%
              </button>
            </div>
            <div className="currency-pill-group" role="group" aria-label="標價含稅模式">
              <button
                type="button"
                className={`nearby-radius-pill ${priceIncludesTax ? 'active' : ''}`}
                onClick={() => setPriceIncludesTax(true)}
              >
                標價已含稅 (税込)
              </button>
              <button
                type="button"
                className={`nearby-radius-pill ${!priceIncludesTax ? 'active' : ''}`}
                onClick={() => setPriceIncludesTax(false)}
              >
                標價未含稅 (税抜)
              </button>
            </div>
          </div>

          <div className="currency-result-cards">
            <div className="currency-result-box">
              <small>含稅應付金額</small>
              <strong>¥{taxIncludedJpy.toLocaleString()}</strong>
              <span>約 {currencyLabel} ${convertedTaxed.toLocaleString()}</span>
            </div>
            <div className="currency-result-box highlight">
              <small>免稅金額（現省 ¥{taxRefundSavedJpy.toLocaleString()}）</small>
              <strong>¥{taxExcludedJpy.toLocaleString()}</strong>
              <span>約 {currencyLabel} ${convertedTaxFree.toLocaleString()}</span>
            </div>
          </div>

          <div className="currency-fee-row">
            <span>海外刷卡手續費設定：</span>
            {[0, 1.5, 2.2].map((pct) => (
              <button
                key={pct}
                type="button"
                className={`walk-pill-btn ${cardFeePct === pct ? 'active' : ''}`}
                onClick={() => setCardFeePct(pct)}
              >
                {pct === 0 ? '免手續費' : `+${pct}%`}
              </button>
            ))}
          </div>

          <div className="taxfree-progress-card">
            <div className="taxfree-progress-header">
              <span>
                {remainingForTaxFree === 0 ? (
                  <strong className="taxfree-ok"><CheckCircle2 size={14} /> 已達 ¥5,000（未稅）免稅門檻！</strong>
                ) : (
                  <span>距 ¥5,000 免稅門檻還差 <strong>¥{remainingForTaxFree.toLocaleString()}</strong>（未稅）</span>
                )}
              </span>
              <span>{progressPct}%</span>
            </div>
            <div className="taxfree-progress-bar">
              <div className="taxfree-progress-fill" style={{ width: `${progressPct}%` }} />
            </div>

            <div className="taxfree-basket-add">
              <input
                type="text"
                placeholder="品名（選填，如：合利他命、抹茶）"
                value={itemLabel}
                onChange={(e) => setItemLabel(e.target.value)}
              />
              <button type="button" className="btn-action btn-secondary" onClick={handleAddToBasket}>
                <Plus size={13} />
                <span>加入湊單計算</span>
              </button>
            </div>

            {basket.length > 0 && (
              <div className="taxfree-basket-list">
                <div className="taxfree-basket-head">
                  <span>已累計 {basket.length} 件（未稅合計 ¥{basketExcludedSum.toLocaleString()}）</span>
                  <button type="button" className="reset-inline-btn" onClick={() => setBasket([])}>清空</button>
                </div>
                {basket.map((item) => (
                  <div key={item.id} className="taxfree-basket-row">
                    <span>{item.label} ({item.taxRate}%)</span>
                    <div className="taxfree-basket-row-right">
                      <span>未稅 ¥{item.taxExcludedJpy.toLocaleString()}</span>
                      <button
                        type="button"
                        aria-label={`移除 ${item.label}`}
                        onClick={() => setBasket((prev) => prev.filter((x) => x.id !== item.id))}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="taxfree-tips-note">
            <Info size={14} />
            <span>須出示本人<strong>實體護照正本</strong>（不收影本／照片）；含稅達 ¥5,500（10%）或 ¥5,400（8%）即符合同店當日免稅門檻，消耗品退稅密封袋離境前不可拆封。</span>
          </div>
        </div>
      </div>
    </div>
  );
}
