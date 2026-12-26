import { useState, useMemo, useCallback, useEffect } from 'react';
import { isBrandMatch } from '../constants/taxonomy.js';
import { buildMultiStopWalkingRouteUrl } from '../utils/navigation.js';
import { matchesSpotQuery, normalizePrefecture, normalizeRegion } from '../utils/search.js';
import { calculateDistance } from '../utils/geo.js';
import { spotMatchesFeatures, evaluateJapanOpenStatus } from '../utils/features.js';
import { spotMatchesContextScene } from '../utils/contextModes.js';

/**
 * 集中管理全站篩選條件、快捷重設與探索模式判定（不直接依賴分片陣列，消除循環相依）
 */
export function useMapFilters({
  externalPin,
  externalPins,
  sharedPreview,
  selectedSpot,
  isNearbyMode,
  mapViewport,
  onClearExternal
}) {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedSubcategory, setSelectedSubcategory] = useState('all');
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [selectedCuisine, setSelectedCuisine] = useState('all');
  const [selectedRegion, setSelectedRegion] = useState('全部地區');
  const [selectedPrefecture, setSelectedPrefecture] = useState('全部都道府縣');
  const [walkFilter, setWalkFilter] = useState('all');
  const [selectedFeatures, setSelectedFeatures] = useState([]);
  const [contextScene, setContextScene] = useState('all');
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [includeUnknownHours, setIncludeUnknownHours] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStation, setSelectedStation] = useState(null);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [isRouteMode, setIsRouteMode] = useState(false);
  const [selectedRouteDay, setSelectedRouteDay] = useState('all');
  const [routeTravelMode, setRouteTravelMode] = useState('auto');
  const [sortMode, setSortMode] = useState('auto');
  const [hasUserInteracted, setHasUserInteracted] = useState(false);
  const [syncWithMapBounds, setSyncWithMapBounds] = useState(true);

  const activeFilterCount = useMemo(() => {
    let c = 0;
    if (selectedCategory !== 'all') c++;
    if (selectedSubcategory !== 'all') c++;
    if (selectedBrand !== 'all') c++;
    if (selectedCuisine !== 'all') c++;
    if (selectedRegion !== '全部地區') c++;
    if (selectedPrefecture !== '全部都道府縣') c++;
    if (walkFilter !== 'all') c++;
    if (selectedFeatures.length > 0) c += selectedFeatures.length;
    if (contextScene !== 'all') c++;
    if (openNowOnly) c++;
    if (searchQuery.trim()) c++;
    if (selectedStation) c++;
    if (externalPin || externalPins.length > 0) c++;
    if (showFavoritesOnly) c++;
    if (sharedPreview) c++;
    return c;
  }, [
    selectedCategory,
    selectedSubcategory,
    selectedBrand,
    selectedCuisine,
    selectedRegion,
    selectedPrefecture,
    walkFilter,
    selectedFeatures,
    contextScene,
    openNowOnly,
    searchQuery,
    selectedStation,
    externalPin,
    externalPins.length,
    showFavoritesOnly,
    sharedPreview
  ]);

  const viewportScopePart = syncWithMapBounds
    ? `|${Math.round((mapViewport?.center?.lat || 0) * 100)}|${Math.round((mapViewport?.center?.lng || 0) * 100)}`
    : '';
  const filterScopeKey = `${selectedCategory}|${selectedSubcategory}|${selectedBrand}|${selectedCuisine}|${selectedRegion}|${selectedPrefecture}|${walkFilter}|${selectedFeatures.join(',')}|${contextScene}|${openNowOnly}|${includeUnknownHours}|${searchQuery}|${showFavoritesOnly}|${selectedStation?.name || ''}|${externalPin?.id || ''}${viewportScopePart}`;
  const [limitState, setLimitState] = useState({ key: filterScopeKey, limit: 100 });
  const visibleLimit = limitState.key === filterScopeKey ? limitState.limit : 100;

  const hasActiveFilter = activeFilterCount > 0 || isNearbyMode || Boolean(selectedSpot);
  const isExploreMode = !hasActiveFilter && !hasUserInteracted;

  const hasNonCategoryFilter =
    selectedRegion !== '全部地區' ||
    selectedPrefecture !== '全部都道府縣' ||
    walkFilter !== 'all' ||
    contextScene !== 'all' ||
    openNowOnly ||
    Boolean(searchQuery.trim()) ||
    Boolean(selectedStation) ||
    isNearbyMode;

  const hasNonSearchFilter =
    selectedCategory !== 'all' ||
    selectedSubcategory !== 'all' ||
    selectedBrand !== 'all' ||
    selectedCuisine !== 'all' ||
    selectedRegion !== '全部地區' ||
    selectedPrefecture !== '全部都道府縣' ||
    walkFilter !== 'all' ||
    selectedFeatures.length > 0 ||
    contextScene !== 'all' ||
    openNowOnly ||
    showFavoritesOnly ||
    isNearbyMode;

  /** 清除條件性篩選（搜尋直達、外部地點定位、全站重設共用同一源頭避免遺漏） */
  const clearConditionFilters = useCallback(() => {
    setSelectedCategory('all');
    setSelectedSubcategory('all');
    setSelectedBrand('all');
    setSelectedCuisine('all');
    setSelectedRegion('全部地區');
    setSelectedPrefecture('全部都道府縣');
    setWalkFilter('all');
    setSelectedFeatures([]);
    setContextScene('all');
    setOpenNowOnly(false);
    setIncludeUnknownHours(false);
  }, []);

  const resetAllFilters = useCallback(() => {
    clearConditionFilters();
    setSearchQuery('');
    setShowFavoritesOnly(false);
    setIsRouteMode(false);
    setSelectedRouteDay('all');
    setRouteTravelMode('auto');
    setSelectedStation(null);
    onClearExternal?.();
    setLimitState({ key: filterScopeKey, limit: 100 });
    setHasUserInteracted(false);
  }, [clearConditionFilters, filterScopeKey, onClearExternal]);

  return {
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
    showFavoritesOnly, setShowFavoritesOnly,
    isRouteMode, setIsRouteMode,
    selectedRouteDay, setSelectedRouteDay,
    routeTravelMode, setRouteTravelMode,
    sortMode, setSortMode,
    hasUserInteracted, setHasUserInteracted,
    syncWithMapBounds, setSyncWithMapBounds,
    visibleLimit, setLimitState,
    filterScopeKey,
    activeFilterCount,
    hasActiveFilter,
    isExploreMode,
    hasNonCategoryFilter,
    hasNonSearchFilter,
    clearConditionFilters,
    resetAllFilters
  };
}

/**
 * 依篩選條件、GPS 距離與地圖視野計算真實過濾及排序結果
 */
function readOpenNowClock() {
  return new Date();
}

export function useFilteredSpots({
  combinedSpots,
  filters,
  externalPin,
  externalPins,
  sharedPreview,
  sharedSpotSet,
  activeGroup,
  activeGroupSpotSet,
  isNearbyMode,
  userLocation,
  nearbyRadius,
  mapViewport
}) {
  const {
    selectedCategory,
    selectedSubcategory,
    selectedBrand,
    selectedCuisine,
    selectedRegion,
    selectedPrefecture,
    walkFilter,
    selectedFeatures,
    contextScene,
    openNowOnly,
    includeUnknownHours,
    searchQuery,
    selectedStation,
    showFavoritesOnly,
    isRouteMode,
    selectedRouteDay,
    routeTravelMode,
    sortMode,
    syncWithMapBounds,
    visibleLimit,
    hasNonSearchFilter
  } = filters;

  const routeOrderIndexMap = useMemo(() => {
    const map = new Map();
    (activeGroup?.spotIds || []).forEach((id, idx) => map.set(id, idx));
    return map;
  }, [activeGroup]);

  const isExternalPinsOnlyMode =
    externalPins.length > 0 &&
    !externalPin &&
    !searchQuery.trim() &&
    !hasNonSearchFilter &&
    !selectedStation &&
    !sharedPreview;

  const isExternalPinRadiusMode =
    Boolean(externalPin) &&
    !selectedStation &&
    !isNearbyMode &&
    !showFavoritesOnly &&
    !sharedPreview &&
    selectedRegion === '全部地區' &&
    selectedPrefecture === '全部都道府縣' &&
    !searchQuery.trim();

  const [openNowTick, setOpenNowTick] = useState(0);

  useEffect(() => {
    if (!openNowOnly || typeof window === 'undefined') return undefined;
    const timer = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        setOpenNowTick((t) => t + 1);
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [openNowOnly]);

  const { filteredSpots, unknownHoursExcludedCount } = useMemo(() => {
    if (isExternalPinsOnlyMode) return { filteredSpots: [], unknownHoursExcludedCount: 0 };
    let excludedUnknown = 0;
    const filterNow = openNowOnly ? (void openNowTick, readOpenNowClock()) : null;
    const baseFiltered = combinedSpots
      .map((spot) => {
        let dist = Infinity;
        let distUser = Infinity;
        let distExternal = Infinity;
        if (selectedStation && spot.lat && spot.lng) {
          dist = calculateDistance(selectedStation.lat, selectedStation.lng, spot.lat, spot.lng);
        }
        if (isNearbyMode && userLocation && spot.lat && spot.lng) {
          distUser = calculateDistance(userLocation.lat, userLocation.lng, spot.lat, spot.lng);
        }
        if (isExternalPinRadiusMode && externalPin && spot.lat && spot.lng) {
          distExternal = calculateDistance(externalPin.lat, externalPin.lng, spot.lat, spot.lng);
        }
        return { ...spot, currentDistance: dist, distanceToUser: distUser, distanceToExternal: distExternal };
      })
      .filter((spot) => {
        if (spot.status === 'closed') return false;
        if (sharedSpotSet && !sharedSpotSet.has(spot.id)) return false;
        if (showFavoritesOnly && !activeGroupSpotSet.has(spot.id)) return false;
        if (searchQuery.trim() && !matchesSpotQuery(spot, searchQuery)) return false;
        if (selectedCategory !== 'all' && spot.category !== selectedCategory) return false;
        if (selectedSubcategory !== 'all' && spot.subcategory !== selectedSubcategory) return false;
        if (selectedBrand !== 'all' && !isBrandMatch(spot.brand, selectedBrand)) return false;
        if (selectedCuisine !== 'all' && spot.cuisine !== selectedCuisine) return false;
        if (selectedRegion !== '全部地區' && normalizeRegion(spot.region, spot.prefecture) !== selectedRegion) return false;
        if (selectedPrefecture !== '全部都道府縣' && normalizePrefecture(spot.prefecture, spot.address, spot.name) !== selectedPrefecture) return false;
        if (walkFilter !== 'all') {
          const maxWalk = parseInt(walkFilter, 10);
          if (typeof spot.walkMinutes !== 'number' || !Number.isFinite(spot.walkMinutes) || spot.walkMinutes > maxWalk) {
            return false;
          }
        }
        if (selectedFeatures.length > 0 && !spotMatchesFeatures(spot, selectedFeatures)) return false;
        if (contextScene !== 'all' && !spotMatchesContextScene(spot, contextScene)) return false;
        if (isNearbyMode && userLocation && spot.distanceToUser > nearbyRadius) return false;
        if (isExternalPinRadiusMode && spot.distanceToExternal > 1000) return false;
        if (openNowOnly) {
          const jstStatus = evaluateJapanOpenStatus(spot.openingHours, filterNow).status;
          if (jstStatus === 'unknown') {
            excludedUnknown++;
            if (!includeUnknownHours) return false;
          } else if (jstStatus !== 'open' && jstStatus !== 'open_24h' && jstStatus !== 'closing_soon') {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        if (isRouteMode && showFavoritesOnly) {
          return (routeOrderIndexMap.get(a.id) ?? 9999) - (routeOrderIndexMap.get(b.id) ?? 9999);
        }
        if (isNearbyMode && userLocation) return a.distanceToUser - b.distanceToUser;
        if (isExternalPinRadiusMode) return a.distanceToExternal - b.distanceToExternal;
        if (selectedStation) return a.currentDistance - b.currentDistance;
        return (a.walkMinutes ?? Infinity) - (b.walkMinutes ?? Infinity);
      });
    return { filteredSpots: baseFiltered, unknownHoursExcludedCount: excludedUnknown };
  }, [
    isExternalPinsOnlyMode,
    isExternalPinRadiusMode,
    externalPin,
    combinedSpots,
    sharedSpotSet,
    showFavoritesOnly,
    isRouteMode,
    routeOrderIndexMap,
    activeGroupSpotSet,
    searchQuery,
    selectedCategory,
    selectedSubcategory,
    selectedBrand,
    selectedCuisine,
    selectedRegion,
    selectedPrefecture,
    walkFilter,
    selectedFeatures,
    contextScene,
    openNowOnly,
    openNowTick,
    includeUnknownHours,
    isNearbyMode,
    userLocation,
    nearbyRadius,
    selectedStation
  ]);

  const effectiveSortMode =
    sortMode === 'auto' ? (selectedStation ? 'station' : 'center') : sortMode;

  const inBoundsSpots = useMemo(() => {
    const skipViewportFilter = !syncWithMapBounds || !mapViewport || isNearbyMode || sharedPreview || (isRouteMode && showFavoritesOnly);
    const baseList = skipViewportFilter
      ? filteredSpots
      : filteredSpots.filter((spot) => {
          if (!spot.lat || !spot.lng) return false;
          const { north, south, east, west } = mapViewport;
          if (spot.lat < south || spot.lat > north) return false;
          return west <= east ? spot.lng >= west && spot.lng <= east : spot.lng >= west || spot.lng <= east;
        });

    if (isNearbyMode || sharedPreview || (isRouteMode && showFavoritesOnly)) {
      return baseList;
    }

    return baseList
      .map((spot) => {
        let distCenter = Infinity;
        if (mapViewport?.center && spot.lat && spot.lng) {
          distCenter = calculateDistance(mapViewport.center.lat, mapViewport.center.lng, spot.lat, spot.lng);
        }
        return { ...spot, distanceToCenter: distCenter };
      })
      .sort((a, b) => {
        if (isExternalPinRadiusMode) return a.distanceToExternal - b.distanceToExternal;
        if (selectedStation && effectiveSortMode === 'station') return a.currentDistance - b.currentDistance;
        if (effectiveSortMode === 'center' && mapViewport?.center && a.distanceToCenter !== b.distanceToCenter) {
          return a.distanceToCenter - b.distanceToCenter;
        }
        return (a.walkMinutes ?? 99) - (b.walkMinutes ?? 99);
      });
  }, [filteredSpots, syncWithMapBounds, mapViewport, isNearbyMode, sharedPreview, isRouteMode, showFavoritesOnly, isExternalPinRadiusMode, selectedStation, effectiveSortMode]);

  const activeRouteSpots = useMemo(() => {
    if (!isRouteMode || !showFavoritesOnly || sharedPreview) return [];
    if (selectedRouteDay === 'all' || selectedRouteDay === undefined || selectedRouteDay === null) {
      return filteredSpots;
    }
    const sched = activeGroup?.schedule || {};
    return filteredSpots.filter((s) => {
      const dayVal = sched[s.id]?.day || null;
      if (selectedRouteDay === 'unscheduled') return !dayVal;
      return dayVal === Number(selectedRouteDay);
    });
  }, [isRouteMode, showFavoritesOnly, sharedPreview, filteredSpots, selectedRouteDay, activeGroup]);

  const effectiveRouteTravelMode = useMemo(() => {
    if (routeTravelMode === 'walking' || routeTravelMode === 'transit') return routeTravelMode;
    if (activeRouteSpots.length < 2) return 'walking';
    let maxLegMeters = 0;
    for (let i = 1; i < activeRouteSpots.length; i++) {
      const a = activeRouteSpots[i - 1];
      const b = activeRouteSpots[i];
      if (a?.lat && a?.lng && b?.lat && b?.lng) {
        maxLegMeters = Math.max(maxLegMeters, calculateDistance(a.lat, a.lng, b.lat, b.lng));
      }
    }
    return maxLegMeters >= 1200 ? 'transit' : 'walking';
  }, [routeTravelMode, activeRouteSpots]);

  const multiStopRouteData = useMemo(
    () => (activeRouteSpots.length >= 2 ? buildMultiStopWalkingRouteUrl(activeRouteSpots, effectiveRouteTravelMode) : null),
    [activeRouteSpots, effectiveRouteTravelMode]
  );

  const visibleSpots = useMemo(() => {
    if (isRouteMode && showFavoritesOnly) return activeRouteSpots;
    return inBoundsSpots.slice(0, visibleLimit);
  }, [inBoundsSpots, visibleLimit, isRouteMode, showFavoritesOnly, activeRouteSpots]);

  return {
    filteredSpots,
    unknownHoursExcludedCount,
    inBoundsSpots,
    activeRouteSpots,
    multiStopRouteData,
    visibleSpots
  };
}
