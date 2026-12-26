import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X, Calculator, BookOpen, Store, ExternalLink, ReceiptText } from 'lucide-react';
import { useModalFocusTrap } from '../utils/focusTrap.js';
import {
  TAX_FREE_SOURCE_UPDATED,
  TAX_FREE_SOURCES,
  TAX_FREE_PLATFORMS,
  TAX_FREE_BRAND_RULES,
  CUSTOM_TAX_FREE_RULE,
  matchTaxFreeBrandRule
} from '../constants/taxFreeGuide.js';
import { getTodayJstDateKey } from '../utils/taxReceiptsStorage.js';
import {
  DEFAULT_OFFLINE_FX_RATES,
  FX_PROVIDER_META,
  formatFxRateValue,
  loadCachedFxRates,
  fetchLiveJpyRates
} from '../utils/exchangeRateApi.js';
import TaxRefundCalcTab from './taxfree/TaxRefundCalcTab.jsx';
import TaxFreeTipsTab from './taxfree/TaxFreeTipsTab.jsx';
import TaxFreeDirectoryTab from './taxfree/TaxFreeDirectoryTab.jsx';

const FX_STORAGE_KEY = 'japan_guide_jpy_fx_rate_v1';
const BASKET_STORAGE_KEY = 'japan_guide_taxfree_basket_v2';

function loadInitialRate() {
  const cached = loadCachedFxRates();
  if (cached?.rates?.TWD) {
    return formatFxRateValue(cached.rates.TWD, 'TWD');
  }
  try {
    const saved = Number(localStorage.getItem(FX_STORAGE_KEY));
    if (Number.isFinite(saved) && saved > 0.0001 && saved < 5) return String(saved);
  } catch {
    // Ignore storage errors
  }
  return formatFxRateValue(DEFAULT_OFFLINE_FX_RATES.TWD, 'TWD');
}

function loadInitialBasketByScope(defaultScopeKey) {
  try {
    const rawV2 = localStorage.getItem(BASKET_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const clean = Object.create(null);
        const cutoffMs = Date.now() - 14 * 24 * 60 * 60 * 1000;
        for (const [key, list] of Object.entries(parsed)) {
          if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
          const dateMatch = key.match(/::(\d{4}-\d{2}-\d{2})$/);
          if (dateMatch && Date.parse(`${dateMatch[1]}T00:00:00Z`) < cutoffMs) continue;
          if (!Array.isArray(list)) continue;
          const valid = list.filter((x) => x && typeof x.jpy === 'number' && x.jpy > 0).slice(0, 30);
          if (valid.length > 0) clean[key] = valid;
        }
        return { ...clean };
      }
    }
    const rawLegacy = localStorage.getItem('japan_guide_taxfree_basket_v1');
    if (rawLegacy) {
      const parsed = JSON.parse(rawLegacy);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter((x) => x && typeof x.jpy === 'number' && x.jpy > 0).slice(0, 30);
        if (valid.length > 0) return { [defaultScopeKey]: valid };
      }
    }
  } catch {
    return {};
  }
  return {};
}

/**
 * 100% 離線日本 2026/11 新制退稅攻略中心・日幣淨額試算與友善免稅名店索引
 */
export default function CurrencyTaxModal({
  isOpen,
  spotName = '',
  spotBrand = '',
  initialTab = 'calc',
  receiptsCount = 0,
  onSaveReceipt,
  onOpenReceiptModal,
  onSelectBrandOnMap,
  onClose
}) {
  const cardRef = useRef(null);
  const [activeTab, setActiveTab] = useState(initialTab || 'calc');
  const [selectedRuleId, setSelectedRuleId] = useState(
    () => matchTaxFreeBrandRule(spotBrand || spotName)?.id || 'donki'
  );
  const todayJst = getTodayJstDateKey();
  const scopeKey = `${selectedRuleId}::${todayJst}`;
  const [customFeePct, setCustomFeePct] = useState('1.5');
  const [payoutMethod, setPayoutMethod] = useState('card_jcb_mc');
  const [jpyInput, setJpyInput] = useState('5500');
  const [fxRateInput, setFxRateInput] = useState(loadInitialRate);
  const [currencyLabel, setCurrencyLabel] = useState('TWD');
  const [fxMeta, setFxMeta] = useState(() => {
    const cached = loadCachedFxRates();
    return cached
      ? { ...cached, status: 'cached', isLoading: false }
      : {
          rates: { ...DEFAULT_OFFLINE_FX_RATES },
          sourceId: 'offline_default',
          sourceLabel: FX_PROVIDER_META.offline_default.label,
          sourceUrl: '',
          updatedAtLabel: '2026-12',
          status: 'offline',
          isLoading: false
        };
  });
  const isManualFxRef = useRef(false);
  const currencyLabelRef = useRef(currencyLabel);
  useEffect(() => {
    currencyLabelRef.current = currencyLabel;
  }, [currencyLabel]);
  const [taxRate, setTaxRate] = useState(10);
  const [priceIncludesTax, setPriceIncludesTax] = useState(true);
  const [cardFeePct, setCardFeePct] = useState(1.5);
  const [itemLabel, setItemLabel] = useState('');
  const [basketByScope, setBasketByScope] = useState(() => loadInitialBasketByScope(`${matchTaxFreeBrandRule(spotBrand || spotName)?.id || 'donki'}::${todayJst}`));
  const basket = basketByScope[scopeKey] || [];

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
    if (!isOpen) return undefined;
    let cancelled = false;
    fetchLiveJpyRates().then((res) => {
      if (cancelled || !res) return;
      setFxMeta({ ...res, isLoading: false });
      const activeCurr = currencyLabelRef.current;
      if (!isManualFxRef.current && res.rates?.[activeCurr]) {
        setFxRateInput(formatFxRateValue(res.rates[activeCurr], activeCurr));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const handleManualFxRateChange = useCallback((val) => {
    isManualFxRef.current = true;
    setFxRateInput(val);
    setFxMeta((prev) => ({ ...prev, status: 'manual' }));
  }, []);

  const handleChangeCurrencyWithLiveFx = useCallback((nextCurrency) => {
    setCurrencyLabel(nextCurrency);
    isManualFxRef.current = false;
    const rateVal = fxMeta.rates?.[nextCurrency] || DEFAULT_OFFLINE_FX_RATES[nextCurrency] || 0.205;
    setFxRateInput(formatFxRateValue(rateVal, nextCurrency));
  }, [fxMeta.rates]);

  const handleRefreshLiveFx = useCallback(async () => {
    isManualFxRef.current = false;
    setFxMeta((prev) => ({ ...prev, isLoading: true }));
    const res = await fetchLiveJpyRates({ force: true });
    if (!res) {
      setFxMeta((prev) => ({ ...prev, isLoading: false }));
      return;
    }
    setFxMeta({ ...res, isLoading: false });
    const latestCurrency = currencyLabelRef.current;
    if (!isManualFxRef.current && res.rates?.[latestCurrency]) {
      setFxRateInput(formatFxRateValue(res.rates[latestCurrency], latestCurrency));
    }
  }, []);

  useEffect(() => {
    try {
      const rate = Number(fxRateInput);
      if (Number.isFinite(rate) && rate > 0.0001 && rate < 5) {
        localStorage.setItem(FX_STORAGE_KEY, String(rate));
      }
    } catch {
      // ignore
    }
  }, [fxRateInput]);

  useEffect(() => {
    try {
      localStorage.setItem(BASKET_STORAGE_KEY, JSON.stringify(basketByScope));
    } catch {
      // ignore
    }
  }, [basketByScope]);

  if (!isOpen) return null;

  const handleAddToBasket = (singleIncludedJpy, singleExcludedJpy) => {
    if (singleExcludedJpy <= 0) return;
    setBasketByScope((prev) => {
      const current = prev[scopeKey] || [];
      return {
        ...prev,
        [scopeKey]: [
          ...current.slice(0, 29),
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            label: itemLabel.trim() || spotName || `商品 #${current.length + 1}`,
            jpy: singleIncludedJpy,
            taxExcludedJpy: singleExcludedJpy,
            taxRate
          }
        ]
      };
    });
    setItemLabel('');
  };

  const handleSaveReceiptFromCalc = (effectiveResult) => {
    if (!onSaveReceipt || !effectiveResult || effectiveResult.effectiveIncluded <= 0) return;
    const rule = TAX_FREE_BRAND_RULES.find((r) => r.id === selectedRuleId) || CUSTOM_TAX_FREE_RULE;
    const plat = TAX_FREE_PLATFORMS[rule.platformId] || TAX_FREE_PLATFORMS.j_taxrefund;
    onSaveReceipt({
      storeName: spotName || rule.name,
      brandId: rule.id,
      brandName: rule.name,
      platformId: plat.id,
      platformName: plat.name,
      date: todayJst,
      taxIncludedJpy: effectiveResult.effectiveIncluded,
      taxExcludedJpy: effectiveResult.effectiveExcluded,
      estimatedNetRefundJpy: effectiveResult.estimatedNetRefundJpy,
      payoutMethod,
      note:
        basket.length > 0
          ? `湊單共 ${basket.length} 項（${basket.map((i) => i.label).slice(0, 3).join('、')}）`
          : itemLabel.trim()
    });
  };

  return (
    <div
      className="phrasebook-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="currency-tax-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="currency-modal-card currency-modal-wide" ref={cardRef}>
        <div className="phrasebook-header">
          <div className="phrasebook-title-wrap">
            <Calculator size={18} color="var(--primary-text)" />
            <div>
              <h3 id="currency-tax-title">匯率與新制退稅攻略中心</h3>
              <p>
                {spotName ? `目前門市：${spotName}` : '2026/11 事後退稅淨額試算・系統規範・免手續費名店（100% 離線）'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="inspector-close-btn"
            onClick={onClose}
            aria-label="關閉視窗"
          >
            <X size={16} />
          </button>
        </div>

        {/* 手機與桌機共用：1 次直達退稅收據紀錄本 */}
        {onOpenReceiptModal && (
          <div className="taxfree-receipt-shortcut-row">
            <button
              type="button"
              className="taxfree-receipt-shortcut-btn"
              onClick={() => {
                onOpenReceiptModal();
              }}
              aria-label="開啟退稅收據紀錄本"
            >
              <ReceiptText size={15} />
              <span>退稅收據紀錄本{receiptsCount > 0 ? `（${receiptsCount} 筆）` : ''}</span>
            </button>
          </div>
        )}

        {/* 頂部 3 分頁膠囊切換列 */}
        <div className="taxfree-tabs-bar" role="tablist" aria-label="匯率與退稅攻略分頁">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'calc'}
            className={`taxfree-tab-btn ${activeTab === 'calc' ? 'active' : ''}`}
            onClick={() => setActiveTab('calc')}
          >
            <Calculator size={14} />
            <span>淨退稅試算</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'tips'}
            className={`taxfree-tab-btn ${activeTab === 'tips' ? 'active' : ''}`}
            onClick={() => setActiveTab('tips')}
          >
            <BookOpen size={14} />
            <span>系統與避坑 Tips</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'directory'}
            className={`taxfree-tab-btn ${activeTab === 'directory' ? 'active' : ''}`}
            onClick={() => setActiveTab('directory')}
          >
            <Store size={14} />
            <span>0%名店＆優惠券</span>
          </button>
        </div>

        <div className="currency-modal-body">
          {activeTab === 'calc' && (
            <TaxRefundCalcTab
              spotName={spotName}
              todayJst={todayJst}
              receiptsCount={receiptsCount}
              selectedRuleId={selectedRuleId}
              onSelectRuleId={setSelectedRuleId}
              customFeePct={customFeePct}
              onChangeCustomFeePct={setCustomFeePct}
              payoutMethod={payoutMethod}
              onChangePayoutMethod={setPayoutMethod}
              jpyInput={jpyInput}
              onChangeJpyInput={setJpyInput}
              fxRateInput={fxRateInput}
              onChangeFxRateInput={handleManualFxRateChange}
              currencyLabel={currencyLabel}
              onChangeCurrencyLabel={handleChangeCurrencyWithLiveFx}
              fxMeta={fxMeta}
              onRefreshLiveFx={handleRefreshLiveFx}
              taxRate={taxRate}
              onChangeTaxRate={setTaxRate}
              priceIncludesTax={priceIncludesTax}
              onChangePriceIncludesTax={setPriceIncludesTax}
              cardFeePct={cardFeePct}
              onChangeCardFeePct={setCardFeePct}
              itemLabel={itemLabel}
              onChangeItemLabel={setItemLabel}
              basket={basket}
              onAddToBasket={handleAddToBasket}
              onRemoveBasketItem={(id) =>
                setBasketByScope((prev) => ({
                  ...prev,
                  [scopeKey]: (prev[scopeKey] || []).filter((item) => item.id !== id)
                }))
              }
              onClearBasket={() =>
                setBasketByScope((prev) => {
                  const next = { ...prev };
                  delete next[scopeKey];
                  return next;
                })
              }
              onSaveReceipt={onSaveReceipt ? handleSaveReceiptFromCalc : null}
              onOpenReceiptModal={onOpenReceiptModal}
            />
          )}

          {activeTab === 'tips' && <TaxFreeTipsTab />}

          {activeTab === 'directory' && (
            <TaxFreeDirectoryTab
              onApplyRuleToCalc={(ruleId) => {
                setSelectedRuleId(ruleId);
                setActiveTab('calc');
              }}
              onSelectBrandOnMap={onSelectBrandOnMap}
            />
          )}

          {/* 統一來源與基準日期註腳 */}
          <div className="taxfree-sources-footer">
            <span>
              資料基準：{TAX_FREE_SOURCE_UPDATED}（實際退稅淨額與政策以現場櫃台及系統商公告為準）· 參考：
            </span>
            <div className="taxfree-source-links">
              {TAX_FREE_SOURCES.map((src) => (
                <a
                  key={src.id}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`${src.publisher}：${src.title}`}
                >
                  <span>{src.title.split('・')[0]}</span>
                  <ExternalLink size={10} />
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
