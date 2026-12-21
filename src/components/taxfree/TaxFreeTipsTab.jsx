import React from 'react';
import { ExternalLink, ShieldAlert, AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  TAX_FREE_PLATFORMS,
  TAX_FREE_TIPS_SECTIONS
} from '../../constants/taxFreeGuide.js';
import { sanitizeHttpUrl } from '../../utils/sanitize.js';

export default function TaxFreeTipsTab() {
  const majorPlatforms = Object.values(TAX_FREE_PLATFORMS).filter((p) => p.tier === 'major');
  const minorPlatforms = Object.values(TAX_FREE_PLATFORMS).filter((p) => p.tier === 'minor');

  return (
    <div className="taxfree-tab-panel">
      {/* 1. 新制 3 步驟流程 */}
      <section className="taxfree-section">
        <h4 className="taxfree-section-title">2026/11 新制退稅 3 步驟（出境確認才退錢）</h4>
        <div className="taxfree-steps-grid">
          {TAX_FREE_TIPS_SECTIONS.steps.map((s) => (
            <div key={s.step} className="taxfree-step-card">
              <span className="taxfree-step-num">STEP {s.step}</span>
              <strong>{s.title}</strong>
              <p>{s.detail}</p>
            </div>
          ))}
        </div>
        <div className="taxfree-rule-callout" style={{ marginTop: '0.65rem' }}>
          <CheckCircle2 size={15} className="taxfree-callout-icon" />
          <div>
            <strong>消耗品・託運液體・¥50 萬限額實戰：</strong>
            2026/11 起改為「出境確認後退款」，原則取消一般品／消耗品封袋區分與 ¥50 萬日圓上限；但<strong>超過 100ml 液體／化妝品仍須於報到前裝入託運行李</strong>（先保留單據與護照備海關端末機抽驗），且務必保留各店掃碼退稅收據直到實際入帳。
          </div>
        </div>
      </section>

      {/* 2. 四大主力系統行前註冊 vs 領現規範 */}
      <section className="taxfree-section">
        <h4 className="taxfree-section-title">四大退稅公司與註冊／領現規則對照</h4>
        <div className="taxfree-platform-list">
          {majorPlatforms.map((plat) => {
            const safeUrl = sanitizeHttpUrl(plat.officialUrl);
            const isMandatory = plat.preRegisterRule === 'mandatory_both';
            const noCash = !plat.supportsAirportCash;
            return (
              <div key={plat.id} className={`taxfree-platform-card ${isMandatory ? 'is-mandatory' : ''}`}>
                <div className="taxfree-platform-head">
                  <div>
                    <strong>{plat.name}</strong>
                    <span className="taxfree-deadline-pill">{plat.deadlineLabel}</span>
                  </div>
                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="taxfree-ext-link"
                    >
                      <span>官方網站</span>
                      <ExternalLink size={12} />
                    </a>
                  )}
                </div>

                <div className="taxfree-platform-badges">
                  <span className={`taxfree-reg-badge ${isMandatory ? 'warn' : 'ok'}`}>
                    {isMandatory ? <ShieldAlert size={12} /> : <CheckCircle2 size={12} />}
                    {plat.preRegisterLabel}
                  </span>
                  {noCash && (
                    <span className="taxfree-reg-badge cash-off">
                      <AlertTriangle size={12} />
                      無機場領現金選項
                    </span>
                  )}
                </div>

                <p className="taxfree-platform-notes">{plat.notes}</p>
                <div className="taxfree-platform-sub">
                  <span>💵 {plat.airportCashFeeNote}</span>
                  {plat.visaExtraFeeNote && <span> · 💳 {plat.visaExtraFeeNote}</span>}
                </div>
              </div>
            );
          })}
        </div>

        <div className="taxfree-minor-strip">
          <strong>其他合作系統（共收錄 9 家）</strong>：
          {minorPlatforms.map((m) => m.name).join(' · ')}（依門市收據掃描條碼與指定入帳管道辦理）。
        </div>
      </section>

      {/* 3. 五大實戰避坑 Tips */}
      <section className="taxfree-section">
        <h4 className="taxfree-section-title">實戰五大避坑攻略（少被抽手續費＋防漏單）</h4>
        <div className="taxfree-pitfall-list">
          {TAX_FREE_TIPS_SECTIONS.pitfalls.map((pit) => (
            <div key={pit.title} className="taxfree-pitfall-item">
              <strong>⚠️ {pit.title}</strong>
              <p>{pit.detail}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
