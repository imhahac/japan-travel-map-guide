import React, { useLayoutEffect, useRef, useMemo, useState } from 'react';
import { RefreshCw, SlidersHorizontal, ChevronLeft, ArrowUp, Crosshair } from 'lucide-react';
import CategoryFilter from './CategoryFilter';
import RegionHierarchyFilter from './RegionHierarchyFilter';
import SpotCard from './SpotCard';
import SpotInspector from './SpotInspector';
import EmptyStateRescue from './EmptyStateRescue';
import ActiveFiltersStrip from './ActiveFiltersStrip';
import SidebarBanners from './SidebarBanners';
import JstAdvisorBar from './JstAdvisorBar';
import MobileFilterSheet from './MobileFilterSheet';
import { normalizeRegion, normalizePrefecture } from '../utils/search.js';
import { calculateDistance } from '../utils/geo.js';
import { getContextualFeatureDefs } from '../utils/features.js';
import { CONTEXT_SCENE_MODES } from '../utils/contextModes.js';
import { formatDistanceWalk, isMobileViewport } from '../utils/nearby.js';
import { buildTransitHopUrl } from '../utils/navigation.js';
import { isSubHubAirport } from '../utils/airports.js';

export default function ResultsSidebar({
  metaIndex = null,
  filters,
  isFiltersExpanded,
  onToggleFiltersExpanded,
  categoryCounts,
  subcategoryCounts,
  brandCounts,
  cuisineCounts,
  filteredSpots,
  unknownHoursExcludedCount = 0,
  inBoundsSpots,
  visibleSpots,
  multiStopRouteData,
  combinedSpots,
  stations = [],
  savedHotels = [],
  collectionsState,
  activeGroup,
  sharedPreview,
  favoriteSet,
  visitedSet,
  activeGroupSpotSet,
  compareIdSet,
  activeSelectedSpot,
  selectedSpot,
  setSelectedSpot,
  selectedSpotNavIndex,
  copiedAddress,
  isNearbyMode,
  userLocation,
  nearbyRadius,
  onChangeNearbyRadius,
  onToggleNearby,
  externalPin,
  externalPins,
  setExternalPin,
  setExternalPins,
  isSidebarSearchingExternal,
  sidebarExternalResults,
  sidebarExternalError,
  mapControlsRef,
  cardListRef,
  showScrollTop,
  onSetShowScrollTop,
  onSelectRegionAndFly,
  onSelectPrefectureAndFly,
  onToggleFavoritesOnly,
  onSelectCollectionGroup,
  onOptimizeRoute,
  onSetTripStartDate,
  onOpenLivingHelper,
  onApplyJstPreset,
  onCloseSharedPreview,
  onImportSharedPreview,
  onOpenCollectionsModal,
  onSelectStationByName,
  onSelectSpot,
  onHoverSpot,
  onToggleFavorite,
  onBatchAddToGroup,
  onToggleVisited,
  onShareSpot,
  onCopyAddress,
  onUpdateNote,
  onUpdateCustomUrl,
  onReorderSpot,
  onUpdateSchedule,
  onToggleCompareHotel,
  onNavigateSpot,
  onSelectExternalSpot,
  onShowAllExternalSpots,
  onSubmitKeywordSearch,
  onOpenTaxiCard,
  onOpenEmbedPreview,
  onOpenPhrasebook,
  onOpenCurrencyModal,
  onFocusNearestFiltered,
  onResetAllFilters
}) {
  const {
    selectedCategory, setSelectedCategory,
    selectedSubcategory, setSelectedSubcategory,
    selectedBrand, setSelectedBrand,
    selectedCuisine, setSelectedCuisine,
    selectedRegion, setSelectedRegion,
    selectedPrefecture, setSelectedPrefecture,
    walkFilter, setWalkFilter,
    selectedFeatures, setSelectedFeatures,
    contextScene, setContextScene,
    openNowOnly, setOpenNowOnly,
    includeUnknownHours, setIncludeUnknownHours,
    searchQuery, setSearchQuery,
    selectedStation, setSelectedStation,
    showFavoritesOnly,
    isRouteMode, setIsRouteMode,
    selectedRouteDay, setSelectedRouteDay,
    routeTravelMode, setRouteTravelMode,
    sortMode, setSortMode,
    setHasUserInteracted,
    syncWithMapBounds, setSyncWithMapBounds,
    visibleLimit, setLimitState,
    filterScopeKey,
    activeFilterCount,
    hasActiveFilter
  } = filters;

  const collapseOnMobileIfNeeded = (val) => {
    if (val !== 'all' && isMobileViewport()) {
      onToggleFiltersExpanded(false);
    }
  };

  const savedScrollTopRef = useRef(0);
  const wasInspectorOpenRef = useRef(false);
  const [isMobileFilterSheetOpen, setIsMobileFilterSheetOpen] = useState(false);

  const smartRelaxHints = useMemo(() => {
    if (inBoundsSpots.length > 0 || showFavoritesOnly || !Array.isArray(combinedSpots) || combinedSpots.length === 0) {
      return null;
    }
    const baseMatch = (s) => {
      if (s.status === 'closed') return false;
      if (selectedCategory !== 'all' && s.category !== selectedCategory) return false;
      if (selectedSubcategory !== 'all' && s.subcategory !== selectedSubcategory) return false;
      if (selectedBrand !== 'all' && s.brand !== selectedBrand) return false;
      if (selectedCuisine !== 'all' && s.cuisine !== selectedCuisine) return false;
      if (selectedRegion !== '全部地區' && normalizeRegion(s.region, s.prefecture) !== selectedRegion) return false;
      if (selectedPrefecture !== '全部都道府縣' && normalizePrefecture(s.prefecture, s.address, s.name) !== selectedPrefecture) return false;
      return true;
    };
    const walkCount = walkFilter !== 'all'
      ? combinedSpots.filter((s) => baseMatch(s)).length
      : 0;
    const openNowCount = openNowOnly
      ? combinedSpots.filter((s) => baseMatch(s)).length
      : 0;
    return { walkCount, openNowCount };
  }, [
    inBoundsSpots.length, showFavoritesOnly, combinedSpots,
    selectedCategory, selectedSubcategory, selectedBrand, selectedCuisine,
    selectedRegion, selectedPrefecture, walkFilter, openNowOnly
  ]);

  useLayoutEffect(() => {
    const isInspectorOpen = Boolean(activeSelectedSpot);
    if (wasInspectorOpenRef.current && !isInspectorOpen && cardListRef.current && savedScrollTopRef.current > 0) {
      cardListRef.current.scrollTop = savedScrollTopRef.current;
    }
    wasInspectorOpenRef.current = isInspectorOpen;
  }, [activeSelectedSpot, cardListRef]);

  const handleCloseInspector = () => {
    if (activeSelectedSpot?.isExternal || selectedSpot?.isExternal || (externalPin && activeSelectedSpot?.id === externalPin.id)) {
      setExternalPin(null);
    }
    setSelectedSpot(null);
  };

  const handleSelectSpotWithScrollSave = (spotItem) => {
    if (cardListRef.current) {
      savedScrollTopRef.current = cardListRef.current.scrollTop;
    }
    onSelectSpot?.(spotItem);
  };

  if (activeSelectedSpot) {
    return (
      <div className="sidebar-inspector-subview">
        <div className="inspector-subview-bar">
          <button type="button" onClick={handleCloseInspector} className="inspector-back-list-btn">
            <ChevronLeft size={16} />
            <span>返回結果清單（{inBoundsSpots.length} 處）</span>
          </button>
          <button type="button" onClick={onResetAllFilters} className="back-explore-btn">
            <span>探索首頁</span>
          </button>
        </div>

        <div className="sidebar-inspector-scroll">
          <SpotInspector
            key={activeSelectedSpot?.id || 'none'}
            spot={activeSelectedSpot}
            allSpots={combinedSpots}
            stations={stations}
            savedHotels={savedHotels}
            selectedStation={selectedStation}
            activeGroup={activeGroup}
            sharedPreview={sharedPreview}
            isFavorited={Boolean(activeSelectedSpot && favoriteSet.has(activeSelectedSpot.id))}
            isInActiveGroup={Boolean(activeSelectedSpot && activeGroupSpotSet.has(activeSelectedSpot.id))}
            isVisited={Boolean(activeSelectedSpot && visitedSet.has(activeSelectedSpot.id))}
            copiedAddress={copiedAddress}
            onToggleFavorite={onToggleFavorite}
            onBatchAddToGroup={onBatchAddToGroup}
            onToggleVisited={onToggleVisited}
            onShareSpot={onShareSpot}
            onClose={handleCloseInspector}
            onCopyAddress={onCopyAddress}
            onUpdateNote={onUpdateNote}
            onUpdateCustomUrl={onUpdateCustomUrl}
            onUpdateSchedule={onUpdateSchedule}
            onOpenTaxiCard={onOpenTaxiCard}
            onOpenEmbedPreview={onOpenEmbedPreview}
            onOpenPhrasebook={onOpenPhrasebook}
            onOpenCurrencyModal={onOpenCurrencyModal}
            onOpenLivingHelper={onOpenLivingHelper}
            canNavigatePrev={selectedSpotNavIndex > 0}
            canNavigateNext={selectedSpotNavIndex >= 0 && selectedSpotNavIndex < inBoundsSpots.length - 1}
            onNavigateSpot={onNavigateSpot}
            isCompared={Boolean(activeSelectedSpot && compareIdSet.has(activeSelectedSpot.id))}
            onToggleCompare={onToggleCompareHotel}
            onSelectSpot={onSelectSpot}
          />
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="sidebar-header">
        <div className="mobile-compact-quick-row mobile-only" role="toolbar" aria-label="手機快捷篩選">
          <button
            type="button"
            className={`mobile-quick-chip ${openNowOnly ? 'active' : ''}`}
            onClick={() => {
              setOpenNowOnly((prev) => !prev);
              setHasUserInteracted(true);
            }}
          >
            🟢 營業中
          </button>
          <button
            type="button"
            className={`mobile-quick-chip ${activeFilterCount > 0 ? 'has-count' : ''}`}
            onClick={() => setIsMobileFilterSheetOpen(true)}
          >
            <SlidersHorizontal size={13} />
            <span>篩選{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </button>
          <button
            type="button"
            className="mobile-quick-chip"
            onClick={() => {
              const activeSort = sortMode === 'auto' ? (selectedStation ? 'station' : 'center') : sortMode;
              setSortMode(activeSort === 'center' ? 'station' : 'center');
            }}
          >
            {(sortMode === 'auto' ? (selectedStation ? 'station' : 'center') : sortMode) === 'center' ? '⌖ 畫面近' : '🚉 車站近'}
          </button>
        </div>

        <MobileFilterSheet
          isOpen={isMobileFilterSheetOpen}
          resultCount={inBoundsSpots.length}
          onClear={onResetAllFilters}
          onClose={() => setIsMobileFilterSheetOpen(false)}
        >
          {onApplyJstPreset && (
            <JstAdvisorBar
              compact
              onApplyPreset={(preset) => {
                onApplyJstPreset(preset);
                setIsMobileFilterSheetOpen(false);
              }}
            />
          )}
          <div className="context-scene-strip" role="group" aria-label="旅途情境與即時營業快篩">
            <button
              type="button"
              className={`scene-quick-chip open-now ${openNowOnly ? 'active' : ''}`}
              onClick={() => {
                setOpenNowOnly((prev) => !prev);
                setHasUserInteracted(true);
              }}
            >
              <span>🟢 現在營業中 (JST)</span>
            </button>
            {CONTEXT_SCENE_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                className={`scene-quick-chip ${contextScene === mode.id ? 'active' : ''}`}
                onClick={() => {
                  setContextScene((prev) => (prev === mode.id ? 'all' : mode.id));
                  setHasUserInteracted(true);
                }}
              >
                <span>{mode.label}</span>
              </button>
            ))}
          </div>
          <CategoryFilter
            currentCategory={selectedCategory}
            onSelectCategory={(cat) => {
              setSelectedCategory(cat);
              setSelectedSubcategory('all');
              setSelectedBrand('all');
              setSelectedCuisine('all');
              setSelectedFeatures([]);
              setHasUserInteracted(true);
            }}
            categoryCounts={categoryCounts}
            currentSubcategory={selectedSubcategory}
            onSelectSubcategory={(sub) => {
              setSelectedSubcategory(sub);
              setSelectedBrand('all');
              setSelectedCuisine('all');
              setHasUserInteracted(true);
            }}
            subcategoryCounts={subcategoryCounts}
            currentBrand={selectedBrand}
            onSelectBrand={(b) => {
              setSelectedBrand(b);
              setHasUserInteracted(true);
            }}
            brandCounts={brandCounts}
            currentCuisine={selectedCuisine}
            onSelectCuisine={(cu) => {
              setSelectedCuisine(cu);
              setHasUserInteracted(true);
            }}
            cuisineCounts={cuisineCounts}
          />
          <RegionHierarchyFilter
            selectedRegion={selectedRegion}
            selectedPrefecture={selectedPrefecture}
            walkFilter={walkFilter}
            onSelectRegion={onSelectRegionAndFly}
            onSelectPrefecture={(pref) => onSelectPrefectureAndFly(pref, selectedRegion)}
            onSelectWalkFilter={(w) => {
              setWalkFilter(w);
              if (w !== 'all') setHasUserInteracted(true);
            }}
          />
          {getContextualFeatureDefs(selectedCategory).length > 0 && (
            <div className="contextual-features-row" role="group" aria-label="旅途實用標籤快篩">
              {getContextualFeatureDefs(selectedCategory).map((feat) => (
                <button
                  key={feat.id}
                  type="button"
                  className={`feature-chip-btn ${selectedFeatures.includes(feat.id) ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedFeatures((prev) =>
                      prev.includes(feat.id) ? prev.filter((id) => id !== feat.id) : [...prev, feat.id]
                    );
                    setHasUserInteracted(true);
                  }}
                >
                  {feat.label}
                </button>
              ))}
            </div>
          )}
        </MobileFilterSheet>

        <div className="results-top-bar desktop-only">
          <button type="button" onClick={onResetAllFilters} className="back-explore-btn">
            <ChevronLeft size={16} />
            <span>探索首頁</span>
          </button>

          <div className="results-top-actions">
            <button
              type="button"
              className={`filter-collapse-btn ${isFiltersExpanded ? 'active' : ''}`}
              onClick={() => onToggleFiltersExpanded((prev) => !prev)}
              aria-pressed={isFiltersExpanded}
              title={isFiltersExpanded ? '收合篩選條件，騰出更多清單空間' : '展開篩選條件'}
            >
              <SlidersHorizontal size={13} />
              <span>{isFiltersExpanded ? '收合篩選' : '篩選條件'}</span>
              {activeFilterCount > 0 && <span className="filter-count-dot">{activeFilterCount}</span>}
            </button>
          </div>
        </div>

        {onApplyJstPreset && (
          <div className="desktop-only" style={{ marginTop: '0.35rem' }}>
            <JstAdvisorBar compact onApplyPreset={onApplyJstPreset} />
          </div>
        )}

        <div className="context-scene-strip desktop-only" role="group" aria-label="旅途情境與即時營業快篩">
          <button
            type="button"
            className={`scene-quick-chip open-now ${openNowOnly ? 'active' : ''}`}
            onClick={() => {
              setOpenNowOnly((prev) => !prev);
              setHasUserInteracted(true);
            }}
            title="依日本當地時間 (JST) 過濾已知目前營業中／24H 地標"
          >
            <span>🟢 現在營業中 (JST)</span>
          </button>
          {CONTEXT_SCENE_MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              className={`scene-quick-chip ${contextScene === mode.id ? 'active' : ''}`}
              title={mode.title}
              onClick={() => {
                setContextScene((prev) => (prev === mode.id ? 'all' : mode.id));
                setHasUserInteracted(true);
              }}
            >
              <span>{mode.label}</span>
            </button>
          ))}
        </div>

        {openNowOnly && unknownHoursExcludedCount > 0 && (
          <div className="open-unknown-hours-banner" role="status">
            <span>
              {includeUnknownHours
                ? `已保留 ${unknownHoursExcludedCount.toLocaleString()} 間未附時間之名店（含米其林／Tabelog）`
                : `已暫隱 ${unknownHoursExcludedCount.toLocaleString()} 間未附時間之名店（含米其林／Tabelog）`}
            </span>
            <button
              type="button"
              className="open-unknown-toggle-btn"
              onClick={() => setIncludeUnknownHours((prev) => !prev)}
            >
              {includeUnknownHours ? '改為嚴格過濾' : '保留未附時間名店'}
            </button>
          </div>
        )}

        {isFiltersExpanded && (
          <div className="sidebar-filters-body desktop-only">
            <CategoryFilter
              currentCategory={selectedCategory}
              onSelectCategory={(cat) => {
                setSelectedCategory(cat);
                setSelectedSubcategory('all');
                setSelectedBrand('all');
                setSelectedCuisine('all');
                setSelectedFeatures([]);
                setHasUserInteracted(true);
              }}
              categoryCounts={categoryCounts}
              currentSubcategory={selectedSubcategory}
              onSelectSubcategory={(sub) => {
                setSelectedSubcategory(sub);
                setSelectedBrand('all');
                setSelectedCuisine('all');
                setHasUserInteracted(true);
              }}
              subcategoryCounts={subcategoryCounts}
              currentBrand={selectedBrand}
              onSelectBrand={(b) => {
                setSelectedBrand(b);
                setHasUserInteracted(true);
                collapseOnMobileIfNeeded(b);
              }}
              brandCounts={brandCounts}
              currentCuisine={selectedCuisine}
              onSelectCuisine={(cu) => {
                setSelectedCuisine(cu);
                setHasUserInteracted(true);
                collapseOnMobileIfNeeded(cu);
              }}
              cuisineCounts={cuisineCounts}
            />

            <RegionHierarchyFilter
              selectedRegion={selectedRegion}
              selectedPrefecture={selectedPrefecture}
              walkFilter={walkFilter}
              onSelectRegion={onSelectRegionAndFly}
              onSelectPrefecture={(pref) => {
                onSelectPrefectureAndFly(pref, selectedRegion);
                if (pref !== '全部都道府縣') collapseOnMobileIfNeeded(pref);
              }}
              onSelectWalkFilter={(w) => {
                setWalkFilter(w);
                if (w !== 'all') {
                  setHasUserInteracted(true);
                  collapseOnMobileIfNeeded(w);
                }
              }}
            />

            {getContextualFeatureDefs(selectedCategory).length > 0 && (
              <div className="contextual-features-row" role="group" aria-label="旅途實用標籤快篩">
                {getContextualFeatureDefs(selectedCategory).map((feat) => (
                  <button
                    key={feat.id}
                    type="button"
                    className={`feature-chip-btn ${selectedFeatures.includes(feat.id) ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedFeatures((prev) =>
                        prev.includes(feat.id) ? prev.filter((id) => id !== feat.id) : [...prev, feat.id]
                      );
                      setHasUserInteracted(true);
                    }}
                  >
                    {feat.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <SidebarBanners
          metaIndex={metaIndex}
          sharedPreview={sharedPreview}
          showFavoritesOnly={showFavoritesOnly}
          collectionsState={collectionsState}
          activeGroup={activeGroup}
          isRouteMode={isRouteMode}
          onToggleRouteMode={() => setIsRouteMode((prev) => !prev)}
          selectedRouteDay={selectedRouteDay}
          onSelectRouteDay={setSelectedRouteDay}
          routeTravelMode={routeTravelMode}
          onChangeRouteTravelMode={setRouteTravelMode}
          multiStopRouteData={multiStopRouteData}
          combinedSpots={combinedSpots}
          stations={stations}
          onOptimizeRoute={onOptimizeRoute}
          onSetTripStartDate={onSetTripStartDate}
          onOpenLivingHelper={onOpenLivingHelper}
          onSelectSpot={handleSelectSpotWithScrollSave}
          onCloseSharedPreview={onCloseSharedPreview}
          onImportSharedPreview={onImportSharedPreview}
          onOpenCollectionsModal={onOpenCollectionsModal}
          onSelectCollectionGroup={onSelectCollectionGroup}
          isNearbyMode={isNearbyMode}
          userLocation={userLocation}
          nearbyRadius={nearbyRadius}
          onChangeNearbyRadius={onChangeNearbyRadius}
          onToggleNearby={onToggleNearby}
          selectedStation={selectedStation}
          onClearStation={() => setSelectedStation(null)}
          onSelectStationByName={onSelectStationByName}
          onAirportQuickAction={(action, apInfo, hasTabelog) => {
            const clearStaleFilters = () => {
              setSearchQuery('');
              setWalkFilter('all');
              setContextScene('all');
              setOpenNowOnly(false);
              setSelectedSubcategory('all');
              setSelectedBrand('all');
              setSelectedCuisine('all');
              setSelectedFeatures([]);
            };
            if (action === 'hotel' && apInfo.cityHubStations?.[0]) {
              const found = onSelectStationByName?.(apInfo.cityHubStations[0]);
              if (found === false) return;
              clearStaleFilters();
              setSelectedCategory('飯店');
            } else if (action === 'taxfree' && apInfo.prefecture) {
              const subHub = isSubHubAirport(apInfo);
              clearStaleFilters();
              setSelectedStation(null);
              onSelectPrefectureAndFly?.(apInfo.prefecture, apInfo.region, subHub ? { skipFly: true } : undefined);
              if (subHub && typeof apInfo.lat === 'number' && typeof apInfo.lng === 'number') {
                mapControlsRef.current?.flyTo?.(apInfo.lat, apInfo.lng, 11);
              }
              setSelectedCategory('購物藥妝');
              setSelectedFeatures(['zero_tax_fee']);
            } else if (action === 'dining' && apInfo.prefecture) {
              const subHub = isSubHubAirport(apInfo);
              clearStaleFilters();
              setSelectedStation(null);
              onSelectPrefectureAndFly?.(apInfo.prefecture, apInfo.region, subHub ? { skipFly: true } : undefined);
              if (subHub && typeof apInfo.lat === 'number' && typeof apInfo.lng === 'number') {
                mapControlsRef.current?.flyTo?.(apInfo.lat, apInfo.lng, 11);
              }
              setSelectedCategory(hasTabelog ? 'Tabelog名店' : '美食餐廳');
            }
            setHasUserInteracted(true);
          }}
          externalPins={externalPins}
          onClearExternalPins={() => {
            setExternalPins([]);
            setExternalPin(null);
            if (activeSelectedSpot?.isExternal) setSelectedSpot(null);
            if (filteredSpots.length === 0 && searchQuery.trim()) {
              setSearchQuery('');
              if (activeFilterCount <= 2) setHasUserInteracted(false);
            }
          }}
        />

        {!isFiltersExpanded && (
        <ActiveFiltersStrip
          activeFilterCount={activeFilterCount}
          showFavoritesOnly={showFavoritesOnly}
          searchQuery={searchQuery}
          selectedCategory={selectedCategory}
          selectedSubcategory={selectedSubcategory}
          selectedBrand={selectedBrand}
          selectedCuisine={selectedCuisine}
          selectedRegion={selectedRegion}
          selectedPrefecture={selectedPrefecture}
          walkFilter={walkFilter}
          selectedFeatures={selectedFeatures}
          contextScene={contextScene}
          openNowOnly={openNowOnly}
          onToggleFavoritesOnly={onToggleFavoritesOnly}
          onClearSearchQuery={() => {
            setSearchQuery('');
            if (activeFilterCount <= 1 && !isNearbyMode) { setSelectedSpot(null); setHasUserInteracted(false); }
          }}
          onClearCategory={() => {
            const removing = 1
              + (selectedSubcategory !== 'all' ? 1 : 0)
              + (selectedBrand !== 'all' ? 1 : 0)
              + (selectedCuisine !== 'all' ? 1 : 0)
              + (selectedFeatures?.length || 0);
            setSelectedCategory('all');
            setSelectedSubcategory('all');
            setSelectedBrand('all');
            setSelectedCuisine('all');
            setSelectedFeatures([]);
            if (activeFilterCount <= removing && !isNearbyMode) { setSelectedSpot(null); setHasUserInteracted(false); }
          }}
          onClearSubcategory={() => { setSelectedSubcategory('all'); setSelectedBrand('all'); setSelectedCuisine('all'); }}
          onClearBrand={() => setSelectedBrand('all')}
          onClearCuisine={() => setSelectedCuisine('all')}
          onClearRegion={() => {
            const removing = 1 + (selectedPrefecture !== '全部都道府縣' ? 1 : 0);
            setSelectedRegion('全部地區');
            setSelectedPrefecture('全部都道府縣');
            if (activeFilterCount <= removing) { setSelectedSpot(null); setHasUserInteracted(false); }
          }}
          onClearPrefecture={() => {
            setSelectedPrefecture('全部都道府縣');
            if (activeFilterCount <= 1) { setSelectedSpot(null); setHasUserInteracted(false); }
          }}
          onClearWalkFilter={() => {
            setWalkFilter('all');
            if (activeFilterCount <= 1) { setSelectedSpot(null); setHasUserInteracted(false); }
          }}
          onRemoveFeature={(featId) => {
            setSelectedFeatures((prev) => prev.filter((id) => id !== featId));
            if (activeFilterCount <= 1) { setSelectedSpot(null); setHasUserInteracted(false); }
          }}
          onClearContextScene={() => {
            setContextScene('all');
            if (activeFilterCount <= 1 && combinedSpots.length === 0) { setSelectedSpot(null); setHasUserInteracted(false); }
          }}
          onClearOpenNow={() => {
            setOpenNowOnly(false);
            if (activeFilterCount <= 1 && combinedSpots.length === 0) { setSelectedSpot(null); setHasUserInteracted(false); }
          }}
        />
        )}

        <div className="stats-control-bar">
          <div className="stats-summary-text">
            {externalPins.length > 0 && inBoundsSpots.length === 0 && !externalPin ? (
              <>
                共 <strong>{externalPins.length}</strong> 處外部地點
                <span className="stats-mode-label synced">(線上搜尋)</span>
              </>
            ) : (
              <>
                {inBoundsSpots.length > visibleSpots.length ? (
                  <>顯示前 <strong>{visibleSpots.length}</strong> / <strong>{inBoundsSpots.length}</strong> 處</>
                ) : (
                  <>共 <strong>{inBoundsSpots.length}</strong> 處地標</>
                )}
                <span className={`stats-mode-label ${syncWithMapBounds && !isRouteMode ? 'synced' : ''}`}>
                  {isRouteMode && showFavoritesOnly ? '(路線順序)' : syncWithMapBounds ? '(視野內)' : '(全區)'}
                </span>
              </>
            )}
          </div>

          <div className="stats-action-group">
            {!isNearbyMode && !(isRouteMode && showFavoritesOnly) && (() => {
              const activeSort = sortMode === 'auto' ? (selectedStation ? 'station' : 'center') : sortMode;
              return (
                <button
                  type="button"
                  onClick={() => setSortMode(activeSort === 'center' ? 'station' : 'center')}
                  className="sort-mode-toggle-btn"
                  title={activeSort === 'center' ? '目前依地圖中心距離排序，點擊改為依車站距離排序' : '目前依車站距離由近到遠排序，點擊改為依畫面中心排序'}
                >
                  <span>{activeSort === 'center' ? '⌖ 畫面中心近' : '🚉 車站近'}</span>
                </button>
              );
            })()}

            {filteredSpots.length > 0 && (
              <button
                type="button"
                onClick={() => mapControlsRef.current?.fitSpotsBounds?.(filteredSpots)}
                className="fit-bounds-inline-btn"
                title="縮放地圖以顯示全部篩選結果"
              >
                <Crosshair size={12} />
                <span>全覽</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSyncWithMapBounds((prev) => !prev)}
              className={`viewport-sync-toggle ${syncWithMapBounds ? 'on' : ''}`}
              title={syncWithMapBounds ? '點擊解除視野連動，檢視全部符合條件之店家' : '點擊鎖定僅顯示地圖當前視野範圍內之店家'}
            >
              <span>{syncWithMapBounds ? '📍 視野同步' : '🌐 顯示全區'}</span>
              <span className="toggle-state-pill">{syncWithMapBounds ? 'ON' : 'OFF'}</span>
            </button>

            {hasActiveFilter && (
              <button type="button" onClick={onResetAllFilters} className="reset-inline-btn">
                <RefreshCw size={12} />
                <span>重設</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div
        className="cards-scroll-container"
        ref={cardListRef}
        onScroll={(e) => onSetShowScrollTop(e.currentTarget.scrollTop > 400)}
      >
        {externalPins.length > 0 && inBoundsSpots.length === 0 && !externalPin ? (
          <div className="empty-state-external-list">
            {externalPins.map((place, idx) => (
              <button
                key={place.id}
                type="button"
                className="empty-state-external-item"
                onClick={() => onSelectExternalSpot(place)}
              >
                <div className="external-item-title">
                  <strong>#{idx + 1} {place.name}</strong>
                </div>
                <div className="external-item-addr">
                  {place.address || place.prefecture || '點擊定位並探索周邊 500m / 1km 收錄地標'}
                </div>
              </button>
            ))}
          </div>
        ) : inBoundsSpots.length === 0 ? (
          <EmptyStateRescue
            showFavoritesOnly={showFavoritesOnly}
            filteredSpotsCount={filteredSpots.length}
            syncWithMapBounds={syncWithMapBounds}
            searchQuery={searchQuery}
            walkFilter={walkFilter}
            selectedPrefecture={selectedPrefecture}
            selectedBrand={selectedBrand}
            selectedCuisine={selectedCuisine}
            selectedSubcategory={selectedSubcategory}
            selectedCategory={selectedCategory}
            selectedStation={selectedStation}
            contextScene={contextScene}
            openNowOnly={openNowOnly}
            smartRelaxHints={smartRelaxHints}
            isSidebarSearchingExternal={isSidebarSearchingExternal}
            sidebarExternalResults={sidebarExternalResults}
            sidebarExternalError={sidebarExternalError}
            onFitFilteredBounds={
              onFocusNearestFiltered || (() => mapControlsRef.current?.fitSpotsBounds?.(filteredSpots))
            }
            onDisableBoundsSync={() => setSyncWithMapBounds(false)}
            onSelectExternalSpot={onSelectExternalSpot}
            onShowAllExternalSpots={onShowAllExternalSpots}
            onRetryExternalSearch={onSubmitKeywordSearch}
            onClearSearchQuery={() => setSearchQuery('')}
            onResetWalkFilter={() => setWalkFilter('all')}
            onResetPrefecture={() => {
              setSelectedRegion('全部地區');
              setSelectedPrefecture('全部都道府縣');
            }}
            onResetBrand={() => setSelectedBrand('all')}
            onResetCuisine={() => setSelectedCuisine('all')}
            onClearStation={() => setSelectedStation(null)}
            onResetContextScene={() => setContextScene('all')}
            onResetOpenNow={() => setOpenNowOnly(false)}
            onRelaxOutletFilters={() => {
              setWalkFilter('all');
              setSyncWithMapBounds(false);
              setSelectedStation(null);
            }}
            onResetAllFilters={onResetAllFilters}
          />
        ) : (
          <>
            {visibleSpots.map((spot, idx) => {
              let legInfo = null;
              if (isRouteMode && showFavoritesOnly && idx < visibleSpots.length - 1) {
                const nextSpot = visibleSpots[idx + 1];
                if (spot.lat && spot.lng && nextSpot.lat && nextSpot.lng) {
                  const distM = calculateDistance(spot.lat, spot.lng, nextSpot.lat, nextSpot.lng);
                  const walkMins = Math.max(1, Math.ceil((distM * 1.25) / 80));
                  const isTransit = distM >= 1200;
                  legInfo = {
                    distText: formatDistanceWalk(distM).split('·')[0].trim(),
                    walkMins,
                    isTransit,
                    transitUrl: isTransit ? buildTransitHopUrl(spot, nextSpot) : ''
                  };
                }
              }
              return (
                <div key={spot.id} id={`spot-card-${spot.id}`}>
                  <SpotCard
                    spot={spot}
                    isSelected={selectedSpot?.id === spot.id}
                    selectedStation={selectedStation}
                    userLocation={userLocation}
                    isNearbyMode={isNearbyMode}
                    onSelect={handleSelectSpotWithScrollSave}
                    onHover={onHoverSpot}
                    isFavorite={favoriteSet.has(spot.id)}
                    onToggleFavorite={onToggleFavorite}
                    isVisited={visitedSet.has(spot.id)}
                    onToggleVisited={onToggleVisited}
                    onShareSpot={onShareSpot}
                    isCompared={compareIdSet.has(spot.id)}
                    onToggleCompare={onToggleCompareHotel}
                    routeIndex={isRouteMode && showFavoritesOnly ? idx : null}
                    totalRouteCount={visibleSpots.length}
                    legInfo={legInfo}
                    onMoveRoute={onReorderSpot}
                    scheduleEntry={activeGroup?.schedule?.[spot.id] || null}
                    onUpdateSchedule={onUpdateSchedule}
                  />
                </div>
              );
            })}

            {inBoundsSpots.length > visibleSpots.length && (
              <div style={{ padding: '0.5rem 0 1.25rem 0' }}>
                <button
                  type="button"
                  className="load-more-btn"
                  onClick={() =>
                    setLimitState({
                      key: filterScopeKey,
                      limit: Math.min(visibleLimit + 100, inBoundsSpots.length)
                    })
                  }
                >
                  <span>載入更多 100 筆地標</span>
                  <span className="load-more-sub">
                    已顯示 {visibleSpots.length} / 共 {inBoundsSpots.length} 處
                  </span>
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {showScrollTop && (
        <button
          type="button"
          className="sidebar-scroll-top-btn"
          onClick={() => cardListRef.current?.scrollTo?.({ top: 0, behavior: 'smooth' })}
          title="回到列表頂部"
          aria-label="回到列表頂部"
        >
          <ArrowUp size={14} />
          <span>頂部</span>
        </button>
      )}
    </>
  );
}
