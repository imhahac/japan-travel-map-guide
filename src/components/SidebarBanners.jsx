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
  ExternalLink,
  Luggage
} from 'lucide-react';
import { NEARBY_RADIUS_OPTIONS, isLowAccuracy } from '../utils/nearby.js';
import { buildTabelogStationSearchUrl } from '../utils/navigation.js';

const AIRPORT_CITY_TERMINALS = {
  NRT: ['日暮里站', '上野站', '東京站', '品川站', '新宿站'],
  HND: ['品川站', '濱松町站', '東京站', '新宿站'],
  KIX: ['難波站', '天王寺站', '京都站', '新大阪站'],
  CTS: ['札幌站'],
  OKA: ['縣廳前站', '牧志站', '旭橋站'],
  FUK: ['博多站', '天神站'],
  NGO: ['名古屋站']
};

export default function SidebarBanners({
  sharedPreview,
  showFavoritesOnly,
  collectionsState,
  activeGroup,
  isRouteMode,
  onToggleRouteMode,
  selectedRouteDay = 'all',
  onSelectRouteDay,
  routeTravelMode = 'auto',
  onChangeRouteTravelMode,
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
  onSelectStationByName,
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

              {isRouteMode && (
                <>
                  <button
                    type="button"
                    className="route-optimize-btn"
                    onClick={() => {
                      const map = new Map(combinedSpots.map((s) => [s.id, s]));
                      const hotelAnchor = (activeGroup?.spotIds || [])
                        .map((id) => map.get(id))
                        .find((s) => s && s.category === '飯店' && typeof s.lat === 'number' && typeof s.lng === 'number');
                      onOptimizeRoute(map, hotelAnchor || selectedStation, selectedRouteDay);
                    }}
                    title="依距離自動排列目前檢視天數之最順路線"
                  >
                    <Wand2 size={11} />
                    <span>{selectedRouteDay === 'all' ? '全行程順路排' : '當日順路排'}</span>
                  </button>

                  {multiStopRouteData && (
                    <a
                      href={multiStopRouteData.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="route-gmaps-multi-btn"
                    >
                      <Navigation size={11} />
                      <span>
                        Google Maps {multiStopRouteData.travelMode === 'transit' ? '電車' : '步行'}多站 ({multiStopRouteData.usedCount})
                      </span>
                    </a>
                  )}
                </>
              )}

              {isRouteMode && (() => {
                const sched = activeGroup.schedule || {};
                const daysSet = new Set();
                let hasUnscheduled = false;
                activeGroup.spotIds.forEach((id) => {
                  const d = sched[id]?.day;
                  if (d) daysSet.add(Number(d));
                  else hasUnscheduled = true;
                });
                const sortedDays = Array.from(daysSet).sort((a, b) => a - b);
                if (sortedDays.length === 0 && !onChangeRouteTravelMode) return null;
                return (
                  <div className="route-day-timeline-strip">
                    {sortedDays.length > 0 && (
                      <div className="route-day-pills" role="tablist" aria-label="分日路線檢視">
                        <button
                          type="button"
                          role="tab"
                          aria-selected={selectedRouteDay === 'all'}
                          className={`route-day-pill ${selectedRouteDay === 'all' ? 'active' : ''}`}
                          onClick={() => onSelectRouteDay?.('all')}
                        >
                          全部天數
                        </button>
                        {sortedDays.map((d) => (
                          <button
                            key={d}
                            type="button"
                            role="tab"
                            aria-selected={selectedRouteDay === d}
                            className={`route-day-pill ${selectedRouteDay === d ? 'active' : ''}`}
                            onClick={() => onSelectRouteDay?.(d)}
                          >
                            Day {d}
                          </button>
                        ))}
                        {hasUnscheduled && (
                          <button
                            type="button"
                            role="tab"
                            aria-selected={selectedRouteDay === 'unscheduled'}
                            className={`route-day-pill ${selectedRouteDay === 'unscheduled' ? 'active' : ''}`}
                            onClick={() => onSelectRouteDay?.('unscheduled')}
                          >
                            未排程
                          </button>
                        )}
                      </div>
                    )}
                    {onChangeRouteTravelMode && (
                      <div className="route-travel-mode-pills">
                        {[
                          { id: 'auto', label: '自動' },
                          { id: 'walking', label: '🚶 步行' },
                          { id: 'transit', label: '🚃 電車' }
                        ].map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            className={`route-travel-pill ${routeTravelMode === m.id ? 'active' : ''}`}
                            onClick={() => onChangeRouteTravelMode(m.id)}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {isRouteMode && multiStopRouteData?.isTruncated && (
                <span className="route-truncated-note">
                  提示：Google Maps 多站點網址上限為 10 站（建議先點選上方「Day 1..N」分日導航）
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
          {selectedStation.code && AIRPORT_CITY_TERMINALS[selectedStation.code] && onSelectStationByName && (
            <div className="airport-city-jump-row" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.3rem', marginTop: '0.15rem' }}>
              <span style={{ fontSize: '0.7rem', opacity: 0.85, fontWeight: 700 }}>直達市區：</span>
              {AIRPORT_CITY_TERMINALS[selectedStation.code].map((hubName) => (
                <button
                  key={hubName}
                  type="button"
                  className="chip-mini-btn"
                  onClick={() => onSelectStationByName(hubName)}
                >
                  {hubName}
                </button>
              ))}
            </div>
          )}
          <div className="station-banner-footer" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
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
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${selectedStation.nameJa || selectedStation.name} コインロッカー`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="station-tabelog-link"
              title="於 Google Maps 搜尋該站附近投幣式寄物櫃位置"
            >
              <Luggage size={12} />
              <span>找附近寄物櫃 (Coin Locker)</span>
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
