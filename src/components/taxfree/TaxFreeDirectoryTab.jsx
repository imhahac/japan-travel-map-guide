import React, { useMemo, useState } from 'react';
import { Search, ExternalLink, MapPin, Calculator } from 'lucide-react';
import {
  TAX_FREE_PLATFORMS,
  TAX_FREE_BRAND_RULES
} from '../../constants/taxFreeGuide.js';
import { sanitizeHttpUrl } from '../../utils/sanitize.js';

const FILTER_MODES = [
  { id: 'all', label: '全部店家' },
  { id: 'zero', label: '💎 0%免手續費' },
  { id: 'outlet_mall', label: '🏬 Outlet・商場' },
  { id: 'sports_shoes', label: '👟 運動・鞋履' },
  { id: 'drugstore', label: '💊 藥妝' },
  { id: 'electronics', label: '🔌 3C家電' },
  { id: 'coupon', label: '🎟️ 附優惠券' }
];

function getScopeLabel(scope) {
  if (scope === 'mall_counter') return '商場專櫃／集中退稅';
  if (scope === 'selected_stores') return '部分指定分店免稅';
  return '全門市主要適用';
}

export default function TaxFreeDirectoryTab({
  onApplyRuleToCalc,
  onSelectBrandOnMap
}) {
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState('all');

  const filteredRules = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TAX_FREE_BRAND_RULES.filter((rule) => {
      if (filterMode === 'zero' && !rule.zeroFeeEligible) return false;
      if (filterMode === 'coupon' && !rule.couponSummary) return false;
      if (
        ['outlet_mall', 'sports_shoes', 'drugstore', 'electronics'].includes(filterMode) &&
        rule.categoryType !== filterMode
      ) {
        return false;
      }

      if (!q) return true;
      const platName = TAX_FREE_PLATFORMS[rule.platformId]?.name || '';
      const haystack = `${rule.name} ${rule.brandMatch} ${(rule.aliases || []).join(' ')} ${platName} ${rule.couponSummary} ${rule.feeNote}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [query, filterMode]);

  return (
    <div className="taxfree-tab-panel">
      <div className="taxfree-dir-controls">
        <div className="taxfree-dir-search">
          <Search size={14} className="taxfree-dir-search-icon" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜尋店名、手續費、三井 Outlet、ABC-MART、優惠券…"
          />
        </div>

        <div className="taxfree-dir-pills">
          {FILTER_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`chip-mini-btn ${filterMode === m.id ? 'active' : ''}`}
              onClick={() => setFilterMode(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="taxfree-dir-count">
        共顯示 <strong>{filteredRules.length}</strong> 家連鎖／商場退稅費率基準
      </div>

      <div className="taxfree-dir-list">
        {filteredRules.map((rule) => {
          const plat = TAX_FREE_PLATFORMS[rule.platformId] || TAX_FREE_PLATFORMS.j_taxrefund;
          const safeCouponUrl = sanitizeHttpUrl(rule.couponUrl);
          const feeLabel =
            rule.feeType === 'fixed_jpy'
              ? `定額 ¥${rule.feeValue}`
              : `${rule.feeValue}%`;
          const feeTone = rule.zeroFeeEligible
            ? 'tone-zero'
            : rule.feeType === 'fixed_jpy' || rule.feeValue >= 2
              ? 'tone-high'
              : 'tone-mid';

          return (
            <div key={rule.id} className="taxfree-brand-row">
              <div className="taxfree-brand-top">
                <div className="taxfree-brand-name-wrap">
                  <strong>{rule.name}</strong>
                  <span className="taxfree-scope-tag">{getScopeLabel(rule.taxFreeScope)}</span>
                </div>
                <div className="taxfree-brand-fee-wrap">
                  <span className="taxfree-plat-pill">{plat.name}</span>
                  <span className={`taxfree-fee-badge ${feeTone}`}>
                    {rule.zeroFeeEligible ? '💎 0%' : feeLabel}
                  </span>
                </div>
              </div>

              <p className="taxfree-brand-note">{rule.feeNote}</p>
              {rule.altPlatformNote && (
                <div className="taxfree-alt-note">※ {rule.altPlatformNote}</div>
              )}
              {rule.couponSummary && (
                <div className="taxfree-coupon-line">🎟️ {rule.couponSummary}</div>
              )}

              <div className="taxfree-brand-actions">
                <button
                  type="button"
                  className="btn-action btn-secondary"
                  onClick={() => onApplyRuleToCalc?.(rule.id)}
                >
                  <Calculator size={13} />
                  <span>代入費率試算</span>
                </button>

                {rule.inMapBrandId && onSelectBrandOnMap && (
                  <button
                    type="button"
                    className="btn-action btn-primary"
                    onClick={() => onSelectBrandOnMap(rule.inMapBrandId)}
                  >
                    <MapPin size={13} />
                    <span>在地圖看門市</span>
                  </button>
                )}

                {safeCouponUrl && (
                  <a
                    href={safeCouponUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-action btn-secondary"
                  >
                    <ExternalLink size={13} />
                    <span>{rule.couponSummary ? '優惠券/說明' : '官方網站'}</span>
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
