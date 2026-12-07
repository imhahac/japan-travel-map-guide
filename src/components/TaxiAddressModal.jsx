import React, { useEffect } from 'react';
import { X, MapPin, Train } from 'lucide-react';

/**
 * v0.3.2 全螢幕「計程車／問路用」大字體日文地址卡
 * - 100% 離線可用
 * - 強制純白底＋純黑高對比粗體字（不受深色模式影響），方便日本計程車司機一眼辨識
 */
export default function TaxiAddressModal({ spot, onClose }) {
  useEffect(() => {
    if (!spot) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [spot, onClose]);

  if (!spot) return null;

  const displayNameJa = spot.nameJa || spot.name;
  const rawAddress = spot.address || spot.prefecture || '';
  const postalMatch = rawAddress.match(/(〒?\s*\d{3}[-－]\d{4})/);
  const postalCode = postalMatch ? postalMatch[1].replace(/^〒?/, '〒').trim() : '';
  const cleanAddr = postalMatch ? rawAddress.replace(postalMatch[0], '').trim() : rawAddress;

  return (
    <div
      className="taxi-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="計程車日文地址卡"
      onClick={onClose}
    >
      <div className="taxi-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="taxi-modal-top">
          <span className="taxi-polite-badge">🚕 すみません、こちらまでお願いします。</span>
          <button
            type="button"
            className="taxi-close-btn"
            onClick={onClose}
            aria-label="關閉計程車地址卡"
          >
            <X size={22} />
            <span>關閉</span>
          </button>
        </div>

        <div className="taxi-modal-body">
          <div className="taxi-spot-name-ja">{displayNameJa}</div>
          {spot.name && spot.name !== displayNameJa && (
            <div className="taxi-spot-name-zh">{spot.name}</div>
          )}

          <div className="taxi-address-box">
            {postalCode && <div className="taxi-postal-code">{postalCode}</div>}
            <div className="taxi-address-main">
              <MapPin size={22} className="taxi-address-icon" />
              <span>{cleanAddr || spot.prefecture || '（無詳細地址）'}</span>
            </div>
          </div>

          {spot.nearestStation && (
            <div className="taxi-station-row">
              <Train size={18} />
              <span>
                最寄り駅：<strong>{spot.nearestStation}</strong>
                {spot.walkMinutes ? `（徒歩約 ${spot.walkMinutes} 分）` : ''}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
