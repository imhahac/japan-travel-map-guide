import React, { useState } from 'react';
import { Navigation, X, List, Map as MapIcon } from 'lucide-react';
import { buildWalkingNavUrl } from '../utils/navigation.js';
import { sanitizeHttpUrl } from '../utils/sanitize.js';

function getPreviewFallbackEmoji(spot) {
  if (spot.category === '米其林餐廳') return '🎖️';
  if (spot.category === 'Tabelog名店') return '🏆';
  if (spot.category === '美食餐廳') return '🍜';
  if (spot.category === '購物藥妝') return '🛍️';
  if (spot.category === '便利商店') return '🏪';
  if (spot.isCustom) return '⭐';
  return '🏨';
}

export default function MobileOverlayControls({
  selectedSpot,
  selectedStation = null,
  isNearbyMode = false,
  mobileDrawerSnap,
  isMobileDrawerPeek,
  inBoundsCount,
  onSetDrawerSnap,
  onClearSelectedSpot,
  onMobileQuickAction,
  onOpenLivingHelper
}) {
  const [failedUrl, setFailedUrl] = useState('');
  const safeImageUrl = selectedSpot ? sanitizeHttpUrl(selectedSpot.imageUrl) : '';
  const showThumbImg =
    Boolean(safeImageUrl) &&
    !/images\.unsplash\.com/i.test(safeImageUrl) &&
    failedUrl !== safeImageUrl;
  const hasQuickAnchor = Boolean(selectedStation || isNearbyMode);

  return (
    <>
      {selectedSpot && isMobileDrawerPeek && (
        <div
          className="mobile-spot-preview-card"
          onClick={() => onSetDrawerSnap('half')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSetDrawerSnap('half');
            }
          }}
          role="button"
          tabIndex={0}
        >
          <div className="preview-card-inner">
            {showThumbImg ? (
              <img
                src={safeImageUrl}
                alt={selectedSpot.name}
                className="preview-card-thumb"
                onError={() => setFailedUrl(safeImageUrl)}
              />
            ) : (
              <div className="preview-card-thumb preview-card-thumb-fallback" aria-hidden="true">
                {getPreviewFallbackEmoji(selectedSpot)}
              </div>
            )}
            <div className="preview-card-info">
              <div className="preview-card-tags">
                <span className="preview-badge-brand">{selectedSpot.brand || selectedSpot.category}</span>
                {selectedSpot.nearestStation !== '周邊生活圈' && Number.isFinite(selectedSpot.walkMinutes) && selectedSpot.walkMinutes > 0 && (
                  <span className="preview-badge-walk">步行 {selectedSpot.walkMinutes} 分</span>
                )}
              </div>
              <h4 className="preview-card-title">{selectedSpot.name}</h4>
              <p className="preview-card-sub">
                {selectedSpot.nearestStation ? `最鄰近：${selectedSpot.nearestStation}` : selectedSpot.address}
              </p>
            </div>
          </div>
          <div className="preview-card-actions">
            <a
              href={buildWalkingNavUrl(selectedSpot, null, true)}
              target="_blank"
              rel="noopener noreferrer"
              className="preview-nav-btn"
              title="開啟 Google 步行導航"
              onClick={(e) => e.stopPropagation()}
            >
              <Navigation size={13} />
              <span>導航</span>
            </a>
            <button
              type="button"
              className="preview-close-btn"
              onClick={(e) => {
                e.stopPropagation();
                onClearSelectedSpot();
              }}
              aria-label="關閉預覽"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {!(selectedSpot && isMobileDrawerPeek) && (
        <div className={`mobile-floating-controls snap-${mobileDrawerSnap}`}>
          {isMobileDrawerPeek && hasQuickAnchor && onMobileQuickAction && (
            <div className="mobile-living-quick-bar" role="toolbar" aria-label="手機一鍵生活圈動作">
              <button type="button" className="mobile-quick-pill" onClick={() => onMobileQuickAction('cvs')}>🏪 超商</button>
              <button type="button" className="mobile-quick-pill" onClick={() => onMobileQuickAction('drugstore')}>💊 藥妝</button>
              <button type="button" className="mobile-quick-pill" onClick={() => onMobileQuickAction('dining')}>🍜 吃飯</button>
              <button type="button" className="mobile-quick-pill" onClick={() => onMobileQuickAction('detour')}>🏨 回飯店</button>
              <button type="button" className="mobile-quick-pill" onClick={() => onOpenLivingHelper?.()}>🧰 小幫手</button>
            </div>
          )}
          <button
            type="button"
            className="mobile-view-switch-btn"
            onClick={() => onSetDrawerSnap((prev) => (prev === 'peek' ? 'half' : 'peek'))}
            aria-label={isMobileDrawerPeek ? '查看列表' : '查看地圖'}
          >
            {isMobileDrawerPeek ? (
              <>
                <List size={16} />
                <span>查看列表 ({inBoundsCount})</span>
              </>
            ) : (
              <>
                <MapIcon size={16} />
                <span>查看地圖</span>
              </>
            )}
          </button>
        </div>
      )}
    </>
  );
}
