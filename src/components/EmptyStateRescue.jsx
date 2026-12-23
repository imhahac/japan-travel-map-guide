import React from 'react';
import { SlidersHorizontal, RefreshCw, Globe, MapPin } from 'lucide-react';

export default function EmptyStateRescue({
  showFavoritesOnly,
  filteredSpotsCount,
  syncWithMapBounds,
  searchQuery,
  walkFilter,
  selectedPrefecture,
  selectedBrand,
  selectedCuisine = 'all',
  selectedSubcategory,
  selectedCategory,
  selectedStation,
  contextScene = 'all',
  openNowOnly = false,
  smartRelaxHints = null,
  isSidebarSearchingExternal,
  sidebarExternalResults = [],
  sidebarExternalError = '',
  onFitFilteredBounds,
  onDisableBoundsSync,
  onSelectExternalSpot,
  onShowAllExternalSpots,
  onRetryExternalSearch,
  onClearSearchQuery,
  onResetWalkFilter,
  onResetPrefecture,
  onResetBrand,
  onResetCuisine,
  onClearStation,
  onResetContextScene,
  onResetOpenNow,
  onRelaxOutletFilters,
  onResetAllFilters
}) {
  const trimmedQuery = (searchQuery || '').trim();

  return (
    <div className="no-spots-empty-state">
      <div className="empty-state-icon">
        <SlidersHorizontal size={22} />
      </div>
      <h4 className="empty-state-title">
        {showFavoritesOnly
          ? '目前還沒有收藏任何地標'
          : filteredSpotsCount > 0 && syncWithMapBounds
            ? '當前地圖視野內暫無符合店家'
            : '未找到符合條件的地標'}
      </h4>
      <p className="empty-state-desc">
        {showFavoritesOnly ? (
          <>點擊任一店家卡片右上角的愛心，即可將飯店或美食加入口袋名單。</>
        ) : filteredSpotsCount > 0 && syncWithMapBounds ? (
          <>
            目前檢視的地圖範圍內沒有符合條件的店家（在其他區域共有 <strong>{filteredSpotsCount}</strong> 間），建議縮放地圖或直接檢視全區：
          </>
        ) : (
          <>當前條件收斂過細，建議點擊下方快速建議放寬條件：</>
        )}
      </p>

      <div className="rescue-suggestions-list">
        {/* Online External Place Search Fallback when local results = 0 */}
        {trimmedQuery && filteredSpotsCount === 0 && (
          <div className="sidebar-external-panel">
            <div className="sidebar-external-header">
              <Globe size={14} />
              <span>
                {isSidebarSearchingExternal
                  ? `正在線上搜尋日本地圖「${trimmedQuery}」…`
                  : sidebarExternalResults.length > 0
                    ? `線上地圖找到 ${sidebarExternalResults.length} 處「${trimmedQuery}」（點擊定位）`
                    : `收錄清單無「${trimmedQuery}」，可試線上查詢`}
              </span>
            </div>

            {sidebarExternalResults.length >= 2 && onShowAllExternalSpots && (
              <button
                type="button"
                className="map-search-external-btn"
                onClick={() => onShowAllExternalSpots(sidebarExternalResults, searchQuery)}
              >
                <MapPin size={14} />
                <span>在地圖上同時標出這 {sidebarExternalResults.length} 處</span>
              </button>
            )}

            {sidebarExternalResults.length > 0 && (
              <div className="sidebar-external-list">
                {sidebarExternalResults.map((place, idx) => (
                  <button
                    key={place.id}
                    type="button"
                    className="sidebar-external-item"
                    onClick={() => onSelectExternalSpot?.(place)}
                  >
                    <div className="sidebar-external-item-title">
                      {sidebarExternalResults.length >= 2 ? `${idx + 1}. ` : ''}
                      {place.name}
                    </div>
                    <div className="sidebar-external-item-addr">
                      {place.address || place.prefecture || '日本地點'}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {!isSidebarSearchingExternal && sidebarExternalResults.length === 0 && (
              <>
                {sidebarExternalError && (
                  <div className="map-search-external-feedback">{sidebarExternalError}</div>
                )}
                <button
                  type="button"
                  className="map-search-external-btn"
                  onClick={() => onRetryExternalSearch?.(trimmedQuery)}
                >
                  <Globe size={14} />
                  <span>重新線上搜尋「{trimmedQuery}」</span>
                </button>
              </>
            )}

            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${trimmedQuery} 日本`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rescue-suggestion-btn"
              style={{ textDecoration: 'none', justifyContent: 'center' }}
            >
              <span>🗺️ 直接用 Google Maps 搜尋「{trimmedQuery}」</span>
            </a>
          </div>
        )}

        {selectedSubcategory === 'Outlet・大型商場' &&
          (walkFilter !== 'all' || syncWithMapBounds || selectedStation) &&
          onRelaxOutletFilters && (
            <button
              type="button"
              onClick={onRelaxOutletFilters}
              className="rescue-suggestion-btn"
            >
              <span>🏬 Outlet 多位於郊區：一鍵放寬步行限制＋顯示全日本 Outlet 門市</span>
            </button>
          )}
        {filteredSpotsCount > 0 && syncWithMapBounds && (
          <>
            <button
              type="button"
              onClick={onFitFilteredBounds}
              className="rescue-suggestion-btn"
            >
              <span>🎯 自動移動地圖至符合結果區域</span>
            </button>
            <button
              type="button"
              onClick={onDisableBoundsSync}
              className="rescue-suggestion-btn"
            >
              <span>🌐 檢視全部 {filteredSpotsCount} 間店家清單（關閉視野同步）</span>
            </button>
          </>
        )}
        {trimmedQuery && (
          <button
            type="button"
            onClick={onClearSearchQuery}
            className="rescue-suggestion-btn"
          >
            <span>🔤 清除關鍵字「{trimmedQuery}」</span>
          </button>
        )}
        {walkFilter !== 'all' && (
          <button
            type="button"
            onClick={onResetWalkFilter}
            className="rescue-suggestion-btn"
          >
            <span>⚡ 放寬步行時間限制（不限距離{smartRelaxHints?.walkCount > 0 ? ` · 約 ${smartRelaxHints.walkCount} 處` : ''}）</span>
          </button>
        )}
        {selectedPrefecture !== '全部都道府縣' && (
          <button
            type="button"
            onClick={onResetPrefecture}
            className="rescue-suggestion-btn"
          >
            <span>🗾 展開至全日本 47 都道府縣門市</span>
          </button>
        )}
        {selectedBrand !== 'all' && (
          <button
            type="button"
            onClick={onResetBrand}
            className="rescue-suggestion-btn"
          >
            <span>🏷️ 查看 {selectedSubcategory !== 'all' ? selectedSubcategory : selectedCategory} 的所有品牌</span>
          </button>
        )}
        {selectedCuisine !== 'all' && (
          <button
            type="button"
            onClick={onResetCuisine}
            className="rescue-suggestion-btn"
          >
            <span>🍽️ 查看 {selectedSubcategory !== 'all' ? selectedSubcategory : selectedCategory} 的所有料理類型</span>
          </button>
        )}
        {selectedStation && (
          <button
            type="button"
            onClick={onClearStation}
            className="rescue-suggestion-btn"
          >
            <span>🚉 解除 {selectedStation.name} 聚焦範圍</span>
          </button>
        )}
        {contextScene !== 'all' && onResetContextScene && (
          <button
            type="button"
            onClick={onResetContextScene}
            className="rescue-suggestion-btn"
          >
            <span>✨ 關閉情境快篩模式</span>
          </button>
        )}
        {openNowOnly && onResetOpenNow && (
          <button
            type="button"
            onClick={onResetOpenNow}
            className="rescue-suggestion-btn"
          >
            <span>🕒 顯示含非當前時段／未附時間之門市{smartRelaxHints?.openNowCount > 0 ? `（約 ${smartRelaxHints.openNowCount} 處）` : ''}</span>
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={onResetAllFilters}
        className="btn-action btn-primary empty-reset-btn"
      >
        <RefreshCw size={14} />
        <span>重設所有篩選條件</span>
      </button>
    </div>
  );
}
