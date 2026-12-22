import React from 'react';
import {
  Search,
  Train,
  MapPin,
  Tag,
  Compass,
  CornerDownLeft,
  Plane
} from 'lucide-react';

export default function MapSearchResultsSection({
  searchResults,
  highlightIdx,
  setHighlightIdx,
  handleChooseItem,
  debouncedQuery,
  renderExternalSearchBlock
}) {
  let runningIndex = 0;

  return (
    <div className="map-search-results-scroll">
      {/* Group 0: International Airports */}
      {searchResults.airports && searchResults.airports.length > 0 && (
        <div className="map-search-section">
          <div className="map-search-section-header">
            <span className="section-title">
              <Plane size={12} />
              國際機場樞紐
            </span>
          </div>
          {searchResults.airports.map((ap) => {
            const idx = runningIndex++;
            return (
              <button
                key={`ap-${ap.code}`}
                type="button"
                className={`map-search-item ${highlightIdx === idx ? 'highlighted' : ''}`}
                onMouseEnter={() => setHighlightIdx(idx)}
                onClick={() => handleChooseItem({ kind: 'airport', data: ap })}
              >
                <div className="map-search-item-left">
                  <span className="item-icon-badge airport">
                    <Plane size={13} />
                  </span>
                  <div className="item-text-col">
                    <span className="item-primary-text">{ap.name} ({ap.code})</span>
                    <span className="item-secondary-text">{ap.transitSummary}</span>
                  </div>
                </div>
                <span className="item-meta-pill">{ap.prefecture}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Group 1: Stations */}
      {searchResults.stations.length > 0 && (
        <div className="map-search-section">
          <div className="map-search-section-header">
            <span className="section-title">
              <Train size={12} />
              樞紐車站
            </span>
          </div>
          {searchResults.stations.map((st) => {
            const idx = runningIndex++;
            return (
              <button
                key={`st-${st.name}-${st.prefecture}`}
                type="button"
                className={`map-search-item ${highlightIdx === idx ? 'highlighted' : ''}`}
                onMouseEnter={() => setHighlightIdx(idx)}
                onClick={() => handleChooseItem({ kind: 'station', data: st })}
              >
                <div className="map-search-item-left">
                  <span className="item-icon-badge station">
                    <Train size={13} />
                  </span>
                  <div className="item-text-col">
                    <span className="item-primary-text">{st.name}</span>
                    <span className="item-secondary-text">
                      {st.prefecture}{st.line ? ` · ${st.line}` : ''}
                    </span>
                  </div>
                </div>
                <span className="item-meta-pill">{st.count || 0} 間周邊</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Group 2: Brands & Categories */}
      {searchResults.brands.length > 0 && (
        <div className="map-search-section">
          <div className="map-search-section-header">
            <span className="section-title">
              <Tag size={12} />
              品牌與分類篩選
            </span>
          </div>
          {searchResults.brands.map((b) => {
            const idx = runningIndex++;
            return (
              <button
                key={`brand-${b.type}-${b.id}`}
                type="button"
                className={`map-search-item ${highlightIdx === idx ? 'highlighted' : ''}`}
                onMouseEnter={() => setHighlightIdx(idx)}
                onClick={() => handleChooseItem({ kind: 'brand', data: b })}
              >
                <div className="map-search-item-left">
                  <span
                    className="item-icon-badge brand"
                    style={{ backgroundColor: `${b.color || '#00489d'}18` }}
                  >
                    <Tag size={13} />
                  </span>
                  <div className="item-text-col">
                    <span className="item-primary-text">{b.label}</span>
                    <span className="item-secondary-text">
                      {b.type === 'brand' ? `${b.category} › 品牌` : (b.type === 'subcategory' ? `${b.category} › 子分類` : '主題分類')}
                    </span>
                  </div>
                </div>
                <span className="item-action-hint">套用篩選</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Group 3: Prefectures */}
      {searchResults.prefectures.length > 0 && (
        <div className="map-search-section">
          <div className="map-search-section-header">
            <span className="section-title">
              <Compass size={12} />
              都道府縣
            </span>
          </div>
          {searchResults.prefectures.map((p) => {
            const idx = runningIndex++;
            return (
              <button
                key={`pref-${p.name}`}
                type="button"
                className={`map-search-item ${highlightIdx === idx ? 'highlighted' : ''}`}
                onMouseEnter={() => setHighlightIdx(idx)}
                onClick={() => handleChooseItem({ kind: 'prefecture', data: p })}
              >
                <div className="map-search-item-left">
                  <span className="item-icon-badge prefecture">
                    <Compass size={13} />
                  </span>
                  <div className="item-text-col">
                    <span className="item-primary-text">{p.name}</span>
                    <span className="item-secondary-text">{p.region}</span>
                  </div>
                </div>
                <span className="item-action-hint">前往區域</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Group 4: Spots / POIs */}
      {searchResults.spots.length > 0 && (
        <div className="map-search-section">
          <div className="map-search-section-header">
            <span className="section-title">
              <MapPin size={12} />
              地標與門市
            </span>
            <span className="section-count">共 {searchResults.totalSpotMatches.toLocaleString()} 處符合</span>
          </div>
          {searchResults.spots.map((s) => {
            const idx = runningIndex++;
            return (
              <button
                key={`spot-${s.id}`}
                type="button"
                className={`map-search-item ${highlightIdx === idx ? 'highlighted' : ''}`}
                onMouseEnter={() => setHighlightIdx(idx)}
                onClick={() => handleChooseItem({ kind: 'spot', data: s })}
              >
                <div className="map-search-item-left">
                  <span className="item-icon-badge spot">
                    <MapPin size={13} />
                  </span>
                  <div className="item-text-col">
                    <span className="item-primary-text">{s.name}</span>
                    <span className="item-secondary-text">
                      {s.brand || s.category}
                      {s.nearestStation ? ` · ${s.nearestStation}` : ''}
                      {s.nearestStation !== '周邊生活圈' && Number.isFinite(s.walkMinutes) && s.walkMinutes > 0
                        ? ` (步行${s.walkMinutes}分)`
                        : ''}
                    </span>
                  </div>
                </div>
                {s._inView ? (
                  <span className="item-inview-badge">視野內</span>
                ) : (
                  <span className="item-meta-pill">{s.prefecture}</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Bottom CTA: Search all matching spots on map */}
      {searchResults.totalSpotMatches > 0 && (() => {
        const idx = runningIndex++;
        return (
          <button
            type="button"
            className={`map-search-submit-row ${highlightIdx === idx ? 'highlighted' : ''}`}
            onMouseEnter={() => setHighlightIdx(idx)}
            onClick={() =>
              handleChooseItem({
                kind: 'keyword',
                data: { query: debouncedQuery.trim(), count: searchResults.totalSpotMatches }
              })
            }
          >
            <div className="map-search-item-left">
              <Search size={14} />
              <span>
                在地圖上顯示「<strong>{debouncedQuery.trim()}</strong>」的全部 {searchResults.totalSpotMatches.toLocaleString()} 處結果
              </span>
            </div>
            <CornerDownLeft size={13} />
          </button>
        );
      })()}

      {/* Online External Place Search Fallback */}
      {renderExternalSearchBlock(false)}
    </div>
  );
}
