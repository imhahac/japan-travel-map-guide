import React from 'react';
import { X, Search } from 'lucide-react';
import { TRAVEL_FEATURES } from '../utils/features.js';
import { CONTEXT_SCENE_MODES } from '../utils/contextModes.js';

export default function ActiveFiltersStrip({
  activeFilterCount,
  showFavoritesOnly,
  searchQuery,
  selectedCategory,
  selectedSubcategory,
  selectedBrand,
  selectedCuisine = 'all',
  selectedRegion,
  selectedPrefecture,
  walkFilter,
  selectedFeatures = [],
  contextScene = 'all',
  openNowOnly = false,
  onToggleFavoritesOnly,
  onClearSearchQuery,
  onClearCategory,
  onClearSubcategory,
  onClearBrand,
  onClearCuisine,
  onClearRegion,
  onClearPrefecture,
  onClearWalkFilter,
  onRemoveFeature,
  onClearContextScene,
  onClearOpenNow
}) {
  if (activeFilterCount <= 0) return null;

  return (
    <div className="active-filters-strip">
      {showFavoritesOnly && (
        <span className="filter-pill-tag fav-tag">
          <span>❤️ 僅看收藏</span>
          <button type="button" onClick={onToggleFavoritesOnly} aria-label="移除收藏篩選">
            <X size={11} />
          </button>
        </span>
      )}
      {searchQuery.trim() && (
        <span className="filter-pill-tag search-tag">
          <Search size={10} />
          <span>「{searchQuery}」</span>
          <button type="button" onClick={onClearSearchQuery} aria-label="清除關鍵字">
            <X size={11} />
          </button>
        </span>
      )}
      {selectedCategory !== 'all' && (
        <span className="filter-pill-tag">
          <span>{selectedCategory}</span>
          <button type="button" onClick={onClearCategory} aria-label="移除類別篩選">
            <X size={11} />
          </button>
        </span>
      )}
      {selectedSubcategory !== 'all' && (
        <span className="filter-pill-tag">
          <span>{selectedSubcategory}</span>
          <button type="button" onClick={onClearSubcategory} aria-label="移除子分類篩選">
            <X size={11} />
          </button>
        </span>
      )}
      {selectedBrand !== 'all' && (
        <span className="filter-pill-tag brand-tag">
          <span>{selectedBrand}</span>
          <button type="button" onClick={onClearBrand} aria-label="移除品牌篩選">
            <X size={11} />
          </button>
        </span>
      )}
      {selectedCuisine !== 'all' && (
        <span className="filter-pill-tag brand-tag">
          <span>🍽️ {selectedCuisine}</span>
          <button type="button" onClick={onClearCuisine} aria-label="清除料理類型">
            <X size={11} />
          </button>
        </span>
      )}
      {selectedRegion !== '全部地區' && (
        <span className="filter-pill-tag">
          <span>{selectedRegion}</span>
          <button type="button" onClick={onClearRegion} aria-label="移除地區篩選">
            <X size={11} />
          </button>
        </span>
      )}
      {selectedPrefecture !== '全部都道府縣' && (
        <span className="filter-pill-tag">
          <span>{selectedPrefecture}</span>
          <button type="button" onClick={onClearPrefecture} aria-label="移除都道府縣篩選">
            <X size={11} />
          </button>
        </span>
      )}
      {walkFilter !== 'all' && (
        <span className="filter-pill-tag">
          <span>步行 ≤{walkFilter}分</span>
          <button type="button" onClick={onClearWalkFilter} aria-label="移除步行距離篩選">
            <X size={11} />
          </button>
        </span>
      )}
      {selectedFeatures.map((featId) => (
        <span key={featId} className="filter-pill-tag">
          <span>{TRAVEL_FEATURES[featId]?.shortLabel || featId}</span>
          <button
            type="button"
            onClick={() => onRemoveFeature?.(featId)}
            aria-label={`移除${TRAVEL_FEATURES[featId]?.shortLabel || featId}篩選`}
          >
            <X size={11} />
          </button>
        </span>
      ))}
      {contextScene !== 'all' && (
        <span className="filter-pill-tag scene-tag">
          <span>{CONTEXT_SCENE_MODES.find((m) => m.id === contextScene)?.label || contextScene}</span>
          <button type="button" onClick={onClearContextScene} aria-label="清除情境模式">
            <X size={11} />
          </button>
        </span>
      )}
      {openNowOnly && (
        <span className="filter-pill-tag open-tag">
          <span>🟢 營業中 (JST)</span>
          <button type="button" onClick={onClearOpenNow} aria-label="清除營業中篩選">
            <X size={11} />
          </button>
        </span>
      )}
    </div>
  );
}
