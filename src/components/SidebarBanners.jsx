import React from 'react';
import {
  Share2,
  FolderHeart,
  Route,
  Wand2,
  Navigation,
  Locate,
  AlertTriangle,
  Plane,
  Train,
  Utensils,
  ExternalLink
} from 'lucide-react';
import { NEARBY_RADIUS_OPTIONS, isLowAccuracy } from '../utils/nearby.js';
import { buildTabelogStationSearchUrl } from '../utils/navigation.js';

export default function SidebarBanners({
  sharedPreview,
  showFavoritesOnly,
  collectionsState,
  activeGroup,
  isRouteMode,
  onToggleRouteMode,
  multiStopRouteData,
  combinedSpots,
  onOptimizeRoute,
  onCloseSharedPreview,
  onImportSharedPreview,
  onOpenCollectionsModal,
  onSelectCollectionGroup,
  isNearbyMode,
  userLocation,
  nearbyRadius,
  onChangeNearbyRadius,
  onToggleNearby,
  selectedStation,
  onClearStation,
  externalPins = [],
  onClearExternalPins
}) {
  return (
    <>
      {sharedPreview && (
        <div className="shared-preview-banner">
          <div className="shared-preview-top">
            <span className="shared-preview-title">
              <Share2 size={14} />
              <span>旅伴分享：{sharedPreview.name} ({sharedPreview.spotIds.length} 處)</span>
            </span>
            <button type="button" className="banner-reset-btn" onClick={onCloseSharedPreview}>
              結束預覽
            </button>
          </div>
          <button
            type="button"
            className="btn-action btn-primary shared-import-btn"
            onClick={onImportSharedPreview}
          >
            <FolderHeart size={13} />
            <span>一鍵匯入到我的口袋名單</span>
          </button>
        </div>
      )}

      {showFavoritesOnly && !sharedPreview && (
        <div className="collections-bar-banner">
          <div className="collections-bar-top">
            <span className="collections-bar-title">
              <FolderHeart size={14} />
              <span>口袋名單分組</span>
            </span>
            <button
              type="button"
              className="collections-manage-btn"
              onClick={onOpenCollectionsModal}
            >
              <Share2 size={12} />
              <span>管理 / 分享 QR</span>
            </button>
          </div>

          <div className="collections-bar-pills">
            {collectionsState.groups.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`collections-bar-pill ${g.id === activeGroup?.id ? 'active' : ''}`}
                onClick={() => onSelectCollectionGroup(g)}
              >
                <span>{g.name}</span>
                <span className="pill-count">{g.spotIds.length}</span>
              </button>
            ))}
          </div>

          {activeGroup && activeGroup.spotIds.length >= 2 && (
            <div className="collections-route-row">
              <button
                type="button"
                className={`route-mode-toggle-btn ${isRouteMode ? 'active' : ''}`}
                onClick={onToggleRouteMode}
              >
                <Route size={12} />
                <span>{isRouteMode ? '路線模式 ON' : '🧭 路線模式'}</span>
              </button>

              {isRouteMode && multiStopRouteData && (
                <>
                  <button
                    type="button"
                    className="route-optimize-btn"
                    onClick={() => {
                      const map = new Map(combinedSpots.map((s) => [s.id, s]));
                      onOptimizeRoute(map, selectedStation);
                    }}
                    title="依步行距離自動排列最順路線"
                  >
                    <Wand2 size={11} />
                    <span>順路最佳化</span>
                  </button>
                  <a
                    href={multiStopRouteData.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="route-gmaps-multi-btn"
                  >
                    <Navigation size={11} />
                    <span>Google Maps 多站點導航 ({multiStopRouteData.usedCount})</span>
                  </a>
                </>
              )}

              {isRouteMode && multiStopRouteData?.isTruncated && (
                <span className="route-truncated-note">
                  提示：Google Maps 多站點網址上限為 10 站，已帶入前 10 站
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {isNearbyMode && userLocation && (
        <div className="active-nearby-banner">
          <div className="nearby-banner-top">
            <div className="nearby-banner-title">
              <Locate size={14} />
              <span>我附近模式（依真實距離排序）</span>
            </div>
            <button type="button" className="banner-reset-btn" onClick={onToggleNearby}>
              關閉
            </button>
          </div>
          <div className="nearby-radius-pills">
            {NEARBY_RADIUS_OPTIONS.map((opt) => (
              <button
                key={opt.meters}
                type="button"
                className={`nearby-radius-pill ${nearbyRadius === opt.meters ? 'active' : ''}`}
                onClick={() => onChangeNearbyRadius(opt.meters)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {isLowAccuracy(userLocation.accuracy) && (
            <div className="nearby-accuracy-warning">
              <AlertTriangle size={12} />
              <span>室內/弱訊號定位誤差約 ±{Math.round(userLocation.accuracy)}m</span>
            </div>
          )}
        </div>
      )}

      {selectedStation && (
        <div className="active-station-banner" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '0.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0 }}>
              {selectedStation.code ? <Plane size={15} style={{ flexShrink: 0 }} /> : <Train size={15} style={{ flexShrink: 0 }} />}
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                已聚焦 <strong>{selectedStation.name}{selectedStation.code ? ` (${selectedStation.code})` : ''}</strong> 生活圈
              </span>
            </div>
            <button type="button" className="banner-reset-btn" onClick={onClearStation}>
              解除
            </button>
          </div>
          {selectedStation.transitSummary && (
            <div style={{ fontSize: '0.72rem', opacity: 0.92, lineHeight: 1.35 }}>
              🚆 進市區接駁：{selectedStation.transitSummary}
            </div>
          )}
          <div className="station-banner-footer">
            <a
              href={buildTabelogStationSearchUrl(selectedStation)}
              target="_blank"
              rel="noopener noreferrer"
              className="station-tabelog-link"
            >
              <Utensils size={12} />
              <span>Tabelog 看此區高分美食</span>
              <ExternalLink size={11} />
            </a>
          </div>
        </div>
      )}

      {externalPins.length > 0 && (
        <div className="active-external-banner">
          <span>
            🌐 已於地圖標出 <strong>{externalPins.length}</strong> 處外部地點（點擊編號圖釘查看）
          </span>
          <button type="button" className="banner-reset-btn" onClick={onClearExternalPins}>
            解除
          </button>
        </div>
      )}
    </>
  );
}
