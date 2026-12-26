import React from 'react';
import { Plus, Trash2, CheckCircle2, Info, AlertTriangle, ReceiptText, RefreshCw, ExternalLink } from 'lucide-react';
import {
  TAX_FREE_PLATFORMS,
  TAX_FREE_BRAND_RULES,
  CUSTOM_TAX_FREE_RULE,
  computeNetTaxRefund
} from '../../constants/taxFreeGuide.js';
import { sanitizeHttpUrl } from '../../utils/sanitize.js';

const RULE_GROUPS = [
  {
    label: '💎 0% 免系統手續費名店',
    filter: (r) => r.zeroFeeEligible
  },
  {
    label: '🏬 Outlet・商場・鞋履運動（1.5%～2.5% / 定額）',
    filter: (r) => !r.zeroFeeEligible && (r.categoryType === 'outlet_mall' || r.categoryType === 'sports_shoes')
  },
  {
    label: '✨ 低手續費（0.33%～1.3%）',
    filter: (r) => !r.zeroFeeEligible && r.feeType === 'percent' && r.feeValue < 1.5 && r.categoryType !== 'outlet_mall' && r.categoryType !== 'sports_shoes'
  },
  {
    label: '⚠️ 百貨・高費率・定額制',
    filter: (r) => !r.zeroFeeEligible && ((r.feeType === 'percent' && r.feeValue >= 1.5) || r.feeType === 'fixed_jpy') && r.categoryType !== 'outlet_mall' && r.categoryType !== 'sports_shoes'
  }
];

export default function TaxRefundCalcTab({
  spotName = '',
  todayJst = '',
  receiptsCount = 0,
  selectedRuleId,
  onSelectRuleId,
  customFeePct,
  onChangeCustomFeePct,
  payoutMethod,
  onChangePayoutMethod,
  jpyInput,
  onChangeJpyInput,
  fxRateInput,
  onChangeFxRateInput,
  currencyLabel,
  onChangeCurrencyLabel,
  fxMeta = null,
  onRefreshLiveFx = null,
  taxRate,
  onChangeTaxRate,
  priceIncludesTax,
  onChangePriceIncludesTax,
  cardFeePct,
  onChangeCardFeePct,
  itemLabel,
  onChangeItemLabel,
  basket,
  onAddToBasket,
  onRemoveBasketItem,
  onClearBasket,
  onSaveReceipt,
  onOpenReceiptModal
}) {
  const matchedRule = TAX_FREE_BRAND_RULES.find((r) => r.id === selectedRuleId) || CUSTOM_TAX_FREE_RULE;
  const activeFeeType = matchedRule.id === 'custom' ? 'percent' : matchedRule.feeType;
  const activeFeeValue =
    matchedRule.id === 'custom'
      ? Math.max(0, Math.min(15, Number(customFeePct) || 0))
      : matchedRule.feeValue;
  const activePlatform = TAX_FREE_PLATFORMS[matchedRule.platformId] || TAX_FREE_PLATFORMS.j_taxrefund;

  const amount = Math.min(100_000_000, Math.max(0, Number(jpyInput) || 0));
  const multiplier = 1 + taxRate / 100;
  const singleExcludedJpy = priceIncludesTax ? Math.round(amount / multiplier) : Math.round(amount);
  const singleIncludedJpy = priceIncludesTax ? Math.round(amount) : Math.round(amount * multiplier);

  const basketIncludedSum = basket.reduce((acc, item) => acc + item.jpy, 0);
  const basketExcludedSum = basket.reduce((acc, item) => acc + item.taxExcludedJpy, 0);

  const singleResult = computeNetTaxRefund({
    taxIncludedJpy: singleIncludedJpy,
    taxExcludedJpy: singleExcludedJpy,
    taxRate,
    feeType: activeFeeType,
    feeValue: activeFeeValue,
    payoutMethod,
    visaAbsorbed: Boolean(matchedRule.visaAbsorbed),
    platformId: matchedRule.platformId,
    fxRate: Number(fxRateInput) || 0.205,
    cardFeePct
  });

  // 購物籃累積若存在，進度條與新制實拿金額同時反映「籃內累積（混合 8%/10% 逐筆加總）」或單筆輸入
  const effectiveResult =
    basket.length > 0
      ? computeNetTaxRefund({
          basketItems: basket,
          feeType: activeFeeType,
          feeValue: activeFeeValue,
          payoutMethod,
          visaAbsorbed: Boolean(matchedRule.visaAbsorbed),
          platformId: matchedRule.platformId,
          fxRate: Number(fxRateInput) || 0.205,
          cardFeePct
        })
      : singleResult;

  const progressPct = Math.min(100, Math.round((effectiveResult.effectiveExcluded / 5000) * 100));

  return (
    <div className="taxfree-tab-panel">
      {/* 結帳櫃檯優先區：金額・稅率・淨退稅結果（390px 手機首屏即見） */}
      <div className="currency-grid-2">
        <label className="currency-field">
          <span>日圓金額 (JPY)</span>
          <input
            type="number"
            min="0"
            step="100"
            value={jpyInput}
            onChange={(e) => onChangeJpyInput(e.target.value)}
            placeholder="5500"
          />
        </label>

        <label className="currency-field">
          <span>參考匯率 (1 JPY 換)</span>
          <div className="currency-rate-wrap">
            <input
              type="number"
              min="0.0001"
              max="5"
              step="0.0001"
              value={fxRateInput}
              onChange={(e) => onChangeFxRateInput(e.target.value)}
            />
            <select
              value={currencyLabel}
              onChange={(e) => onChangeCurrencyLabel(e.target.value)}
              aria-label="選擇換算幣別"
            >
              <option value="TWD">TWD</option>
              <option value="HKD">HKD</option>
              <option value="USD">USD</option>
            </select>
          </div>
        </label>
      </div>

      {fxMeta && (() => {
        const safeSourceUrl = sanitizeHttpUrl(fxMeta.sourceUrl);
        const statusText =
          fxMeta.status === 'manual'
            ? '✏️ 手動自訂匯率'
            : fxMeta.status === 'live'
              ? '🌐 即時匯率'
              : fxMeta.status === 'cached' || fxMeta.status === 'stale_cache'
                ? '💾 快取匯率'
                : '📦 離線預設';
        return (
          <div className="fx-source-bar">
            <div className="fx-source-info">
              <span className={`fx-source-pill status-${fxMeta.status}`}>{statusText}</span>
              <span className="fx-source-text">
                來源：
                {safeSourceUrl ? (
                  <a href={safeSourceUrl} target="_blank" rel="noopener noreferrer">
                    <span>{fxMeta.sourceLabel}</span>
                    <ExternalLink size={10} />
                  </a>
                ) : (
                  <span>{fxMeta.sourceLabel}</span>
                )}
                {fxMeta.updatedAtLabel ? `（基準 ${fxMeta.updatedAtLabel}）` : ''}
              </span>
            </div>
            {onRefreshLiveFx && (
              <button
                type="button"
                className="fx-refresh-btn"
                onClick={onRefreshLiveFx}
                disabled={Boolean(fxMeta.isLoading)}
                title="向免費即時匯率 API 重新抓取最新牌價"
              >
                <RefreshCw size={11} className={fxMeta.isLoading ? 'spinning' : ''} />
                <span>{fxMeta.isLoading ? '更新中' : '更新匯率'}</span>
              </button>
            )}
          </div>
        );
      })()}

      <div className="fx-quick-tools-bar">
        <div className="fx-preset-row" role="group" aria-label="快速金額預設">
          <span className="fx-preset-label">快速金額</span>
          {[1000, 3000, 5500, 10000, 30000].map((preset) => (
            <button
              key={preset}
              type="button"
              className={`chip-mini-btn fx-preset-chip ${Number(jpyInput) === preset ? 'active' : ''}`}
              onClick={() => onChangeJpyInput(String(preset))}
            >
              ¥{preset >= 10000 ? `${preset / 10000}萬` : preset.toLocaleString()}
            </button>
          ))}
        </div>

        <label className="fx-inverse-inline">
          <span className="fx-inverse-label">{currencyLabel} → JPY</span>
          <input
            type="number"
            min="0"
            step="100"
            placeholder={`反向輸入 ${currencyLabel}`}
            aria-label={`由 ${currencyLabel} 反向換算為日圓`}
            title="依參考中價反向換算，實際入帳以發卡行／退稅平台為準"
            onChange={(e) => {
              const localVal = Number(e.target.value);
              const rate = Number(fxRateInput);
              if (Number.isFinite(localVal) && localVal > 0 && Number.isFinite(rate) && rate > 0) {
                onChangeJpyInput(String(Math.round(localVal / rate)));
              }
            }}
          />
        </label>
      </div>

      <div className="currency-toggles-row">
        <div className="currency-pill-group">
          <button
            type="button"
            className={`btn-action ${taxRate === 10 ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => onChangeTaxRate(10)}
          >
            一般物品 10%
          </button>
          <button
            type="button"
            className={`btn-action ${taxRate === 8 ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => onChangeTaxRate(8)}
          >
            食品藥品 8%
          </button>
        </div>

        <div className="currency-pill-group">
          <button
            type="button"
            className={`btn-action ${priceIncludesTax ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => onChangePriceIncludesTax(true)}
          >
            含稅標價
          </button>
          <button
            type="button"
            className={`btn-action ${!priceIncludesTax ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => onChangePriceIncludesTax(false)}
          >
            未稅標價
          </button>
        </div>
      </div>

      {/* 新制：先刷含稅 vs 預估離境實拿淨退稅 */}
      <div className="currency-result-cards">
        <div className="currency-result-box">
          <small>{basket.length > 0 ? '購物籃含稅先刷總額' : '門市先刷含稅金額'}</small>
          <strong>¥{effectiveResult.effectiveIncluded.toLocaleString()}</strong>
          <span>
            約 {currencyLabel} {effectiveResult.convertedGrossPaid.toLocaleString()}（含海外刷卡費）
          </span>
        </div>

        <div className="currency-result-box highlight">
          <small>
            預估淨退稅實拿
            {effectiveResult.isTaxFreeEligible && (
              <em className="taxfree-save-pill">實省 {effectiveResult.effectiveSaveRatePct}%</em>
            )}
          </small>
          <strong>¥{effectiveResult.estimatedNetRefundJpy.toLocaleString()}</strong>
          <span>
            {effectiveResult.isTaxFreeEligible
              ? `約退回 ${currencyLabel} ${effectiveResult.convertedNetRefund.toLocaleString()}（淨支出 ${currencyLabel} ${effectiveResult.convertedFinalCost.toLocaleString()}）`
              : `未稅 ¥${effectiveResult.effectiveExcluded.toLocaleString()}，尚未達 ¥5,000 門檻`}
          </span>
        </div>
      </div>

      {(onSaveReceipt || onOpenReceiptModal) && (
        <div className="taxfree-save-receipt-bar">
          {onSaveReceipt && (
            <button
              type="button"
              className="btn-action btn-primary"
              disabled={effectiveResult.effectiveIncluded <= 0}
              onClick={() => onSaveReceipt(effectiveResult)}
            >
              <ReceiptText size={14} />
              <span>存入退稅收據本（{matchedRule.name}）</span>
            </button>
          )}
          {onOpenReceiptModal && (
            <button
              type="button"
              className="btn-action btn-secondary"
              onClick={onOpenReceiptModal}
            >
              <span>檢視收據本{receiptsCount > 0 ? ` (${receiptsCount})` : ''}</span>
            </button>
          )}
        </div>
      )}

      {/* 商家手續費規則選單 */}
      <div className="currency-field">
        <span>套用商家退稅手續費規格（{activePlatform.name}）</span>
        <select
          value={matchedRule.id}
          onChange={(e) => onSelectRuleId(e.target.value)}
          aria-label="選擇商家退稅手續費規格"
        >
          {RULE_GROUPS.map((grp) => {
            const opts = TAX_FREE_BRAND_RULES.filter(grp.filter);
            if (opts.length === 0) return null;
            return (
              <optgroup key={grp.label} label={grp.label}>
                {opts.map((rule) => {
                  const feeTxt =
                    rule.feeType === 'fixed_jpy'
                      ? `定額 ¥${rule.feeValue}`
                      : `${rule.feeValue}%`;
                  return (
                    <option key={rule.id} value={rule.id}>
                      {rule.name}（{feeTxt}）
                    </option>
                  );
                })}
              </optgroup>
            );
          })}
          <option value="custom">⚙️ 手動自訂退稅系統手續費 (%)</option>
        </select>
      </div>

      {matchedRule.id === 'custom' && (
        <div className="currency-field">
          <span>自訂系統手續費百分比 (%)</span>
          <input
            type="number"
            min="0"
            max="15"
            step="0.1"
            value={customFeePct}
            onChange={(e) => onChangeCustomFeePct(e.target.value)}
          />
        </div>
      )}

      {/* 領款方式選擇 + 防呆提示 */}
      <div className="currency-field">
        <span>選擇離境領款方式（實拿金額影響）</span>
        <div className="currency-pill-group">
          <button
            type="button"
            className={`btn-action ${payoutMethod === 'card_jcb_mc' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => onChangePayoutMethod('card_jcb_mc')}
          >
            💳 JCB / Master (最推)
          </button>
          <button
            type="button"
            className={`btn-action ${payoutMethod === 'card_visa' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => onChangePayoutMethod('card_visa')}
          >
            💳 VISA 卡
          </button>
          <button
            type="button"
            className={`btn-action ${payoutMethod === 'airport_cash' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => onChangePayoutMethod('airport_cash')}
          >
            💴 機場現金 (~1%+)
          </button>
        </div>
      </div>

      {matchedRule.feeNote && (
        <div className={`taxfree-rule-callout ${matchedRule.zeroFeeEligible ? 'is-zero' : ''}`}>
          <Info size={14} className="taxfree-callout-icon" />
          <div>
            <strong>{matchedRule.name}</strong>：{matchedRule.feeNote}
            {matchedRule.altPlatformNote && (
              <div className="taxfree-alt-note">※ {matchedRule.altPlatformNote}</div>
            )}
          </div>
        </div>
      )}

      {activePlatform.id === 'jprefund' && (
        <div className="taxfree-warn-banner">
          <AlertTriangle size={14} />
          <span>
            此商家採 <strong>JPrefund (Smart Detax)</strong>：無論退刷或機場領現，出發／結帳前皆強制註冊並上傳護照綁定信用卡。
          </span>
        </div>
      )}

      {payoutMethod === 'airport_cash' && !effectiveResult.supportsAirportCash && (
        <div className="taxfree-warn-banner">
          <AlertTriangle size={14} />
          <span>此門市採 <strong>{activePlatform.name}</strong>，不提供機場現金櫃檯領取，請綁定信用卡或行動支付收款。</span>
        </div>
      )}

      {payoutMethod === 'card_visa' && effectiveResult.visaPenaltyJpy > 0 && (
        <div className="taxfree-warn-banner">
          <AlertTriangle size={14} />
          <span>J-TaxRefund 退至 VISA 卡會額外扣約 <strong>USD 0.7（約 ¥105）</strong>；建議結帳照刷高回饋卡，退稅改綁 JCB / Master。</span>
        </div>
      )}

      {/* 手續費逐項拆解與刷卡費 */}
      <div className="currency-fee-row">
        <span>
          海外刷卡手續費：
          {[0, 1.5, 2.0].map((fee) => (
            <button
              key={fee}
              type="button"
              className={`chip-mini-btn ${cardFeePct === fee ? 'active' : ''}`}
              onClick={() => onChangeCardFeePct(fee)}
            >
              {fee}%
            </button>
          ))}
        </span>
        {effectiveResult.isTaxFreeEligible && (
          <span className="taxfree-breakdown-line">
            稅金 ¥{effectiveResult.grossTaxJpy.toLocaleString()} − 平台費 ¥{effectiveResult.platformFeeJpy.toLocaleString()}
            {effectiveResult.airportCashFeeJpy > 0 ? ` − 現金領取估 ¥${effectiveResult.airportCashFeeJpy.toLocaleString()}` : ''}
            {effectiveResult.visaPenaltyJpy > 0 ? ` − VISA 費約 ¥${effectiveResult.visaPenaltyJpy}` : ''}
          </span>
        )}
      </div>

      {/* ¥5,000 同店當日湊單進度條與混合稅率購物籃 */}
      <div className="taxfree-progress-card">
        <div className="taxfree-progress-header">
          <strong>
            同店當日門檻進度 ({matchedRule.brandMatch || matchedRule.name} · {todayJst || '當日'})
          </strong>
          {effectiveResult.remainingForTaxFree === 0 ? (
            <span className="taxfree-ok">
              <CheckCircle2 size={14} /> 已達 ¥5,000（未稅）免稅門檻
            </span>
          ) : (
            <span>還差 ¥{effectiveResult.remainingForTaxFree.toLocaleString()}（未稅）</span>
          )}
        </div>
        <div className="taxfree-progress-bar">
          <div className="taxfree-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>

        <div className="taxfree-basket-add">
          <input
            type="text"
            value={itemLabel}
            maxLength={32}
            onChange={(e) => onChangeItemLabel(e.target.value)}
            placeholder={spotName ? `備註品項（如：${spotName.slice(0, 10)}藥妝）` : '品項備註（選填）'}
          />
          <button
            type="button"
            className="btn-action btn-secondary"
            disabled={singleExcludedJpy <= 0}
            onClick={() => onAddToBasket(singleIncludedJpy, singleExcludedJpy)}
          >
            <Plus size={14} />
            <span>加入湊單計算</span>
          </button>
        </div>

        {basket.length > 0 && (
          <div className="taxfree-basket-list">
            <div className="taxfree-basket-head">
              <span>
                已累計 {basket.length} 件（含稅 ¥{basketIncludedSum.toLocaleString()} / 未稅 ¥{basketExcludedSum.toLocaleString()}）
              </span>
              <button type="button" className="banner-reset-btn" onClick={onClearBasket}>
                清空清單
              </button>
            </div>
            {basket.map((item) => (
              <div key={item.id} className="taxfree-basket-row">
                <span>
                  {item.label}（{item.taxRate}%）
                </span>
                <span className="taxfree-basket-row-right">
                  未稅 ¥{item.taxExcludedJpy.toLocaleString()}
                  <button
                    type="button"
                    onClick={() => onRemoveBasketItem(item.id)}
                    aria-label={`移除 ${item.label}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
