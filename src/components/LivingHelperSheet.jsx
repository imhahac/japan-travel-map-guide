import React, { useEffect, useRef } from 'react';
import { X, Luggage, Landmark, Hospital, ShieldAlert, Calculator, Languages, ExternalLink, ReceiptText, PhoneCall, CarFront, HardDriveDownload, Scale } from 'lucide-react';
import { useModalFocusTrap } from '../utils/focusTrap.js';

function buildNearbyGmapsSearchUrl(anchor, keyword) {
  if (anchor && typeof anchor.lat === 'number' && typeof anchor.lng === 'number') {
    const q = anchor.nameJa || anchor.name || '';
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${q} ${keyword}`.trim())}&center=${anchor.lat},${anchor.lng}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(keyword)}`;
}

export default function LivingHelperSheet({
  isOpen,
  anchor = null,
  savedHotel = null,
  onClose,
  onOpenCurrencyModal,
  onOpenReceiptModal,
  onOpenPhrasebook,
  onOpenHotelTaxiCard,
  onOpenOfflinePacks,
  onOpenLegalInfo
}) {
  const cardRef = useRef(null);
  useModalFocusTrap(isOpen, cardRef);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const anchorLabel = anchor?.name || '目前所在位置';
  const externalActions = [
    {
      id: 'locker',
      icon: Luggage,
      title: '投幣寄物櫃 (Coin Locker)',
      desc: '找最近可放行李箱的寄物櫃',
      href: buildNearbyGmapsSearchUrl(anchor, 'コインロッカー')
    },
    {
      id: 'atm',
      icon: Landmark,
      title: '7-11 / 郵局 ATM 提款',
      desc: '支援台灣金融卡海外提領日圓',
      href: buildNearbyGmapsSearchUrl(anchor, 'セブン銀行 ATM 郵便局')
    },
    {
      id: 'hospital',
      icon: Hospital,
      title: '夜間急診／處方藥局',
      desc: '突發不適、領藥或購買常備藥',
      href: buildNearbyGmapsSearchUrl(anchor, '救急病院 調剤薬局')
    },
    {
      id: 'police',
      icon: ShieldAlert,
      title: '交番／警察局（失物協尋）',
      desc: '護照或隨身物品遺失時報案',
      href: buildNearbyGmapsSearchUrl(anchor, '交番 警察署')
    }
  ];

  return (
    <div className="modal-backdrop living-helper-backdrop" role="dialog" aria-modal="true" aria-label="在地生活圈小幫手" onClick={onClose}>
      <div ref={cardRef} className="living-helper-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="living-helper-header">
          <div>
            <h3>🧰 在地生活圈小幫手</h3>
            <p>依「<strong>{anchorLabel}</strong>」快速尋找周邊急需設施</p>
          </div>
          <button type="button" className="inspector-close-btn" onClick={onClose} aria-label="關閉生活圈小幫手">
            <X size={16} />
          </button>
        </div>

        <div className="living-helper-grid">
          {externalActions.map((act) => {
            const Icon = act.icon;
            return (
              <a
                key={act.id}
                href={act.href}
                target="_blank"
                rel="noopener noreferrer"
                className="living-helper-tile"
              >
                <div className="tile-icon-wrap">
                  <Icon size={18} />
                </div>
                <div className="tile-text">
                  <div className="tile-title">
                    <span>{act.title}</span>
                    <ExternalLink size={12} />
                  </div>
                  <div className="tile-desc">{act.desc}</div>
                </div>
              </a>
            );
          })}
        </div>

        <div className="living-helper-internal-row">
          <button
            type="button"
            className="living-helper-action-btn"
            onClick={() => {
              onClose?.();
              onOpenCurrencyModal?.();
            }}
          >
            <Calculator size={15} />
            <span>免稅 ¥5,000 湊單試算</span>
          </button>
          <button
            type="button"
            className="living-helper-action-btn"
            onClick={() => {
              onClose?.();
              onOpenPhrasebook?.();
            }}
          >
            <Languages size={15} />
            <span>日語指差溝通卡</span>
          </button>
          {onOpenReceiptModal && (
            <button
              type="button"
              className="living-helper-action-btn"
              onClick={() => {
                onClose?.();
                onOpenReceiptModal();
              }}
            >
              <ReceiptText size={15} />
              <span>退稅收據紀錄本</span>
            </button>
          )}
          {savedHotel && onOpenHotelTaxiCard && (
            <button
              type="button"
              className="living-helper-action-btn"
              onClick={() => {
                onClose?.();
                onOpenHotelTaxiCard(savedHotel);
              }}
            >
              <CarFront size={15} />
              <span>一鍵回飯店計程車卡</span>
            </button>
          )}
          {onOpenOfflinePacks && (
            <button
              type="button"
              className="living-helper-action-btn"
              onClick={() => {
                onClose?.();
                onOpenOfflinePacks();
              }}
            >
              <HardDriveDownload size={15} />
              <span>離線資料包管理</span>
            </button>
          )}
          {onOpenLegalInfo && (
            <button
              type="button"
              className="living-helper-action-btn"
              onClick={() => {
                onClose?.();
                onOpenLegalInfo();
              }}
            >
              <Scale size={15} />
              <span>授權與隱私聲明</span>
            </button>
          )}
        </div>

        <div className="living-helper-emergency" role="region" aria-label="日本離線緊急求助電話">
          <div className="living-helper-emergency-title">
            <PhoneCall size={13} />
            <span>離線緊急求助電話（免網路可直撥）</span>
          </div>
          <div className="living-helper-emergency-grid">
            <a href="tel:110" className="emergency-tel-chip">
              <strong>110</strong>
              <span>警察／遺失報案</span>
            </a>
            <a href="tel:119" className="emergency-tel-chip">
              <strong>119</strong>
              <span>救護車／火警</span>
            </a>
            <a href="tel:05038162787" className="emergency-tel-chip">
              <strong>050-3816-2787</strong>
              <span>JNTO 24H 觀光熱線</span>
            </a>
            <a href="tel:08010097180" className="emergency-tel-chip">
              <strong>080-1009-7180</strong>
              <span>駐日代表處急難</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
