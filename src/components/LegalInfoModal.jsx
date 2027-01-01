import React, { useEffect, useRef } from 'react';
import { X, ShieldCheck, Scale, Database, ExternalLink } from 'lucide-react';
import { useModalFocusTrap } from '../utils/focusTrap.js';

export default function LegalInfoModal({ isOpen, onClose }) {
  const cardRef = useRef(null);
  useModalFocusTrap(isOpen, cardRef);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose?.();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="使用條款、隱私權與資料來源聲明"
      onClick={onClose}
    >
      <div
        ref={cardRef}
        className="legal-info-modal"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: 'var(--bg-card)',
          color: 'var(--text-main)',
          border: '1px solid var(--border)',
          borderRadius: '18px',
          maxWidth: '580px',
          width: '92vw',
          maxHeight: '85vh',
          overflowY: 'auto',
          padding: '20px',
          boxShadow: '0 24px 64px rgba(15, 23, 42, 0.32)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', gap: '8px' }}>
          <h3 style={{ margin: 0, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-main)' }}>
            <Scale size={18} />
            <span>授權、隱私權與資料來源聲明</span>
          </h3>
          <button
            type="button"
            className="inspector-close-btn"
            onClick={onClose}
            aria-label="關閉法律聲明"
            style={{ minWidth: '44px', minHeight: '44px', justifyContent: 'center' }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.88rem', lineHeight: 1.6 }}>
          <section>
            <h4 style={{ margin: '0 0 4px', display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-main)' }}>
              <ShieldCheck size={15} />
              <span>隱私權政策（100% 本地優先）</span>
            </h4>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              本網站免註冊、不使用廣告追蹤 Cookie，也不會上傳您的「口袋名單」、「退稅收據本」或「GPS 位置」。上述資料僅儲存於您瀏覽器的本地空間（localStorage / Cache Storage），您可隨時於瀏覽器設定中清除。
            </p>
          </section>

          <section>
            <h4 style={{ margin: '0 0 4px', display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-main)' }}>
              <Database size={15} />
              <span>資料來源歸屬與授權（Third-Party Attribution）</span>
            </h4>
            <ul style={{ margin: 0, paddingLeft: '18px', color: 'var(--text-muted)' }}>
              <li>底圖與向量圖磚：OpenFreeMap / OpenMapTiles / © OpenStreetMap contributors（ODbL）</li>
              <li>地址與門牌地理編碼：日本國土地理院（GSI AddressSearch API）</li>
              <li>鐵道車站座標：HeartRails Express API / OpenStreetMap</li>
              <li>
                匯率參考：
                <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary-text)', fontWeight: 600 }}>
                  Rates By Exchange Rate API <ExternalLink size={11} style={{ verticalAlign: 'middle' }} />
                </a>
              </li>
              <li>外部導航、街景與搜尋連結依循 Google Maps Platform 使用條款</li>
              <li>程式碼授權：MIT License；各品牌名稱、商標與門市資訊權利歸屬原權利人</li>
            </ul>
          </section>

          <section>
            <h4 style={{ margin: '0 0 4px', color: 'var(--text-main)' }}>免責聲明與準確度承諾</h4>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              本網站顯示之步行分鐘數（採日本不動產標準 80m/min 乘以 1.25 街區繞道係數）、營業時間、免稅手續費比例與參考匯率僅供行前與現場決策參考，實際請以各門市公告、發卡機構與退稅平台最新規範為準。若發現位置偏移、歇業或資訊錯誤，歡迎使用詳情頁「回報錯誤」功能回報修正。
            </p>
          </section>

          <section>
            <h4 style={{ margin: '0 0 4px', color: 'var(--text-main)' }}>商業透明度揭露</h4>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              目前全站核心地圖、離線工具、REST API 與 MCP 端點皆公開免費提供；未來若接入合作優惠券或聯盟連結，將於該卡片明確標註「合作／贊助」字樣，絕不影響距離與品質排序。
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
