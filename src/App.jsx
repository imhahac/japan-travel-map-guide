import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import Navbar from './components/Navbar';
import StationSearchBar from './components/StationSearchBar';
import MapSearchBar from './components/MapSearchBar';
import InteractiveMap from './components/InteractiveMap';
import WelcomeExplorer from './components/WelcomeExplorer';
import ResultsSidebar from './components/ResultsSidebar';
import MobileOverlayControls from './components/MobileOverlayControls';
import AppModals from './components/AppModals';

import { ChevronLeft, ChevronRight, ChevronUp, ChevronDown } from 'lucide-react';
import { searchExternalJapanPlaces } from './utils/externalSearch.js';
import { matchesSpotQuery, PREFECTURE_CENTERS, REGION_CENTERS } from './utils/search.js';
import AIRPORTS_DATA from './data/airports.json';
import { getShardIdForSpot, getShardsForViewport } from './utils/shards.js';
import { calculateDistance } from './utils/geo.js';
import { resolveDrawerSnap, cycleDrawerSnapOnTap, getViewportForPoint } from './utils/nearby.js';
import { MAX_COMPARE_HOTELS } from './utils/hotelCompare.js';
import { useShardData } from './hooks/useShardData.js';
import { useCollectionsState } from './hooks/useCollectionsState.js';
import { useNearbyGps } from './hooks/useNearbyGps.js';
import { useMapFilters, useFilteredSpots } from './hooks/useMapFilters.js';
import { useUrlShareSync } from './hooks/useUrlShareSync.js';

export default function App() {
  const [externalPin, setExternalPin] = useState(null);
  const [externalPins, setExternalPins] = useState([]);
  const [sidebarExternalResults, setSidebarExternalResults] = useState([]);
  const [isSidebarSearchingExternal, setIsSidebarSearchingExternal] = useState(false);
  const [sidebarExternalError, setSidebarExternalError] = useState('');
  const [selectedSpot, setSelectedSpot] = useState(null);
  const [taxiCardSpot, setTaxiCardSpot] = useState(null);
  const [embedPreview, setEmbedPreview] = useState(null);
  const [phrasebookModal, setPhrasebookModal] = useState(null);
  const [currencyModal, setCurrencyModal] = useState(null);
  const [manualPinCoords, setManualPinCoords] = useState(null);
  const [hoveredSpotId, setHoveredSpotId] = useState(null);
  const [isCollectionsModalOpen, setIsCollectionsModalOpen] = useState(false);
  const [compareHotels, setCompareHotels] = useState([]);
  const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);

  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('japan_guide_theme') || 'light';
    } catch {
      return 'light';
    }
  });
  const [mobileDrawerSnap, setMobileDrawerSnap] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth <= 860 ? 'peek' : 'full'
  );
  const isMobileDrawerPeek = mobileDrawerSnap === 'peek';
  const [isDesktopSidebarCollapsed, setIsDesktopSidebarCollapsed] = useState(false);
  const [isFiltersExpanded, setIsFiltersExpanded] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 860 : true
  );
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [mapViewport, setMapViewport] = useState(null);
  const [toastMessage, setToastMessage] = useState('');
  const [copiedAddress, setCopiedAddress] = useState(false);

  const cardListRef = useRef(null);
  const mapControlsRef = useRef(null);
  const toastTimerRef = useRef(null);
  const copyTimerRef = useRef(null);
  const touchStartYRef = useRef(null);
  const searchRequestIdRef = useRef(0);
  const ensureShardsLoadedRef = useRef(null);
  const filtersRef = useRef(null);

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(''), 2600);
  }, []);

  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  const {
    collectionsState,
    setCollectionsState,
    sharedPreview,
    setSharedPreview,
    activeGroup,
    favoriteSet,
    visitedSet,
    activeGroupSpotSet,
    sharedSpotSet,
    totalFavoritesCount,
    createGroup,
    renameGroup,
    deleteGroup,
    handleToggleFavorite: rawToggleFavorite,
    handleBatchAddToGroup,
    handleToggleVisited,
    handleOptimizeRoute,
    handleImportSharedPreview,
    handleCloseSharedPreview,
    handleImportJson,
    handleUpdateNote,
    handleUpdateCustomUrl,
    handleReorderSpot,
    handleUpdateSchedule,
    handleAddManualPin
  } = useCollectionsState(showToast);

  const handleToggleFavorite = useCallback((spot) => {
    rawToggleFavorite(spot);
    if (spot?.isExternal && !activeGroupSpotSet.has(spot.id)) {
      // Saving an external search pin converts it into a persistent custom pin; clear transient purple overlay
      setExternalPin((prev) => (prev?.id === spot.id ? null : prev));
    }
  }, [rawToggleFavorite, activeGroupSpotSet]);

  const activeSelectedSpot = useMemo(() => {
    if (!selectedSpot) return null;
    return (
      collectionsState.customSpots?.[selectedSpot.id] ||
      sharedPreview?.customSpots?.[selectedSpot.id] ||
      selectedSpot
    );
  }, [selectedSpot, collectionsState.customSpots, sharedPreview]);

  const clearExternalOverlays = useCallback(() => {
    setExternalPin(null);
    setExternalPins([]);
    setSidebarExternalResults([]);
    setSidebarExternalError('');
    setSelectedSpot(null);
    setHoveredSpotId(null);
  }, []);

  const {
    userLocation,
    isNearbyMode,
    setIsNearbyMode,
    nearbyRadius,
    setNearbyRadius,
    isLocatingNearby,
    toggleNearby
  } = useNearbyGps({
    ensureShardsLoaded: ensureShardsLoadedRef,
    mapControlsRef,
    showToast,
    onEnterNearby: () => {
      const f = filtersRef.current;
      f?.setSelectedStation(null);
      setExternalPin(null);
      setExternalPins([]);
      f?.setShowFavoritesOnly(false);
      f?.setIsRouteMode(false);
      f?.setSelectedRegion('全部地區');
      f?.setSelectedPrefecture('全部都道府縣');
      f?.setHasUserInteracted(true);
      if (typeof window !== 'undefined' && window.innerWidth <= 860) {
        setMobileDrawerSnap('half');
      }
    },
    onExitNearby: () => {
      const f = filtersRef.current;
      if (f && f.activeFilterCount === 0) {
        setSelectedSpot(null);
        f.setHasUserInteracted(false);
      }
    }
  });

  const filters = useMapFilters({
    externalPin,
    externalPins,
    sharedPreview,
    selectedSpot,
    isNearbyMode,
    mapViewport,
    onClearExternal: clearExternalOverlays
  });

  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  const {
    selectedCategory, setSelectedCategory,
    selectedSubcategory, setSelectedSubcategory,
    selectedBrand, setSelectedBrand,
    selectedCuisine, setSelectedCuisine,
    selectedRegion, setSelectedRegion,
    selectedPrefecture, setSelectedPrefecture,
    setSelectedFeatures,
    searchQuery, setSearchQuery,
    selectedStation, setSelectedStation,
    showFavoritesOnly, setShowFavoritesOnly,
    isRouteMode, setIsRouteMode,
    setHasUserInteracted,
    syncWithMapBounds, setSyncWithMapBounds,
    isExploreMode,
    hasNonCategoryFilter,
    hasNonSearchFilter,
    clearConditionFilters,
    resetAllFilters
  } = filters;

  const {
    metaIndex,
    spots,
    stations,
    searchLiteSpots,
    isLoadingData,
    loadingShardText,
    ensureShardsLoaded,
    ensureSearchLiteLoaded,
    resolveShardsForSpotIds
  } = useShardData({
    isExploreMode,
    isNearbyMode,
    userLocation,
    nearbyRadius,
    selectedCategory,
    selectedBrand,
    selectedCuisine,
    selectedRegion,
    selectedPrefecture,
    selectedStation,
    syncWithMapBounds,
    showFavoritesOnly,
    mapViewport,
    showToast
  });

  useEffect(() => {
    ensureShardsLoadedRef.current = ensureShardsLoaded;
  }, [ensureShardsLoaded]);

  useEffect(() => {
    if (!isNearbyMode || !userLocation) return;
    const needed = getShardsForViewport(getViewportForPoint(userLocation.lat, userLocation.lng, nearbyRadius));
    ensureShardsLoaded(needed);
  }, [isNearbyMode, userLocation, nearbyRadius, ensureShardsLoaded]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('japan_guide_theme', theme);
    } catch {
      // Ignore storage restrictions
    }
  }, [theme]);

  useUrlShareSync({
    stations,
    filters,
    selectedSpot,
    setSelectedSpot,
    sharedPreview,
    setSharedPreview,
    customSpots: collectionsState.customSpots,
    mapControlsRef,
    ensureShardsLoaded,
    ensureSearchLiteLoaded,
    resolveShardsForSpotIds,
    showToast
  });

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (taxiCardSpot || embedPreview || manualPinCoords || phrasebookModal || currencyModal || isCollectionsModalOpen || isCompareModalOpen) return;
      if (selectedSpot) {
        if (selectedSpot.isExternal) setExternalPin(null);
        setSelectedSpot(null);
      } else if (externalPin) {
        setExternalPin(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedSpot, externalPin, taxiCardSpot, embedPreview, manualPinCoords, phrasebookModal, currencyModal, isCollectionsModalOpen, isCompareModalOpen]);

  const prevCollapsedRef = useRef(isDesktopSidebarCollapsed);
  useEffect(() => {
    if (prevCollapsedRef.current !== isDesktopSidebarCollapsed) {
      prevCollapsedRef.current = isDesktopSidebarCollapsed;
      mapControlsRef.current?.invalidateSize?.();
    }
  }, [isDesktopSidebarCollapsed]);

  const handleCopyAddress = useCallback((address) => {
    if (!address) return;
    navigator.clipboard?.writeText(address).then(() => {
      setCopiedAddress(true);
      showToast('已複製地址至剪貼簿');
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedAddress(false), 1800);
    }).catch(() => showToast('無法複製地址，請手動選取'));
  }, [showToast]);

  const handleShareSpot = useCallback((spot) => {
    if (!spot?.id) return;
    if (!navigator.clipboard?.writeText) {
      showToast('此瀏覽器環境不支援自動複製，請手動複製網址列');
      return;
    }
    if (spot.isExternal || spot.isCustom) {
      const gmapsUrl = typeof spot.lat === 'number' && typeof spot.lng === 'number'
        ? `https://www.google.com/maps/search/?api=1&query=${spot.lat},${spot.lng}`
        : spot.officialUrl || '';
      if (!gmapsUrl) {
        showToast('自訂私房點請使用「管理 / 分享 QR」整組分享');
        return;
      }
      navigator.clipboard.writeText(gmapsUrl)
        .then(() => showToast(`已複製「${spot.name}」Google Maps 座標連結`))
        .catch(() => showToast('無法複製連結，請手動複製網址列'));
      return;
    }
    const url = `${window.location.origin}${window.location.pathname}?spot=${encodeURIComponent(spot.id)}`;
    navigator.clipboard.writeText(url)
      .then(() => showToast(`已複製「${spot.name}」直達分享連結`))
      .catch(() => showToast('無法複製連結，請手動複製網址列'));
  }, [showToast]);

  const totalSpotsCount = metaIndex?.totalSpots ?? spots.length;

  const categoryCounts = useMemo(() => {
    if (metaIndex?.categoryCounts) return metaIndex.categoryCounts;
    const counts = { all: spots.length };
    spots.forEach((s) => { counts[s.category] = (counts[s.category] || 0) + 1; });
    return counts;
  }, [metaIndex, spots]);

  const subcategoryCounts = useMemo(() => {
    if (metaIndex?.subcategoryCountsByCategory) return metaIndex.subcategoryCountsByCategory[selectedCategory] || {};
    const counts = {};
    spots.forEach((s) => {
      if (s.subcategory && (selectedCategory === 'all' || s.category === selectedCategory)) {
        counts[s.subcategory] = (counts[s.subcategory] || 0) + 1;
      }
    });
    return counts;
  }, [metaIndex, spots, selectedCategory]);

  const brandCounts = useMemo(() => {
    if (metaIndex?.brandCountsByScope) return metaIndex.brandCountsByScope[`${selectedCategory}::${selectedSubcategory}`] || {};
    const counts = {};
    spots.forEach((s) => {
      if (s.brand && (selectedCategory === 'all' || s.category === selectedCategory) && (selectedSubcategory === 'all' || s.subcategory === selectedSubcategory)) {
        counts[s.brand] = (counts[s.brand] || 0) + 1;
      }
    });
    return counts;
  }, [metaIndex, spots, selectedCategory, selectedSubcategory]);

  const cuisineCounts = useMemo(() => {
    if (metaIndex?.cuisineCountsByScope) return metaIndex.cuisineCountsByScope[`${selectedCategory}::${selectedSubcategory}`] || {};
    const counts = {};
    spots.forEach((s) => {
      if (s.cuisine && (selectedCategory === 'all' || s.category === selectedCategory) && (selectedSubcategory === 'all' || s.subcategory === selectedSubcategory)) {
        counts[s.cuisine] = (counts[s.cuisine] || 0) + 1;
      }
    });
    return counts;
  }, [metaIndex, spots, selectedCategory, selectedSubcategory]);

  const combinedSpots = useMemo(() => {
    const customList = Object.values(collectionsState.customSpots || {});
    const sharedCustomList = Object.values(sharedPreview?.customSpots || {});
    if (customList.length === 0 && sharedCustomList.length === 0) return spots;
    const byId = new Map();
    spots.forEach((s) => byId.set(s.id, s));
    customList.forEach((s) => byId.set(s.id, s));
    sharedCustomList.forEach((s) => byId.set(s.id, s));
    return Array.from(byId.values());
  }, [spots, collectionsState.customSpots, sharedPreview]);

  const {
    filteredSpots,
    unknownHoursExcludedCount,
    inBoundsSpots,
    activeRouteSpots,
    multiStopRouteData,
    visibleSpots
  } = useFilteredSpots({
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
  });

  const compareIdSet = useMemo(() => new Set(compareHotels.map((h) => h.id)), [compareHotels]);

  const handleToggleCompareHotel = useCallback((hotel) => {
    if (!hotel?.id) return;
    setCompareHotels((prev) => {
      if (prev.some((h) => h.id === hotel.id)) return prev.filter((h) => h.id !== hotel.id);
      if (prev.length >= MAX_COMPARE_HOTELS) {
        showToast(`最多可同時比較 ${MAX_COMPARE_HOTELS} 間飯店，請先移出其中一間`);
        return prev;
      }
      showToast(`已加入 PK 比較 (${prev.length + 1}/${MAX_COMPARE_HOTELS})：${hotel.name}`);
      return [...prev, hotel];
    });
  }, [showToast]);

  const handleOpenCompareModal = useCallback(async () => {
    if (compareHotels.length < 2) return;
    const neededShards = new Set();
    compareHotels.forEach((h) => {
      if (typeof h.lat === 'number' && typeof h.lng === 'number') {
        getShardsForViewport(getViewportForPoint(h.lat, h.lng, 500)).forEach((s) => neededShards.add(s));
      } else {
        neededShards.add(h.shard || getShardIdForSpot(h));
      }
    });
    await ensureShardsLoaded([...neededShards]);
    setIsCompareModalOpen(true);
  }, [compareHotels, ensureShardsLoaded]);

  const handleRequestManualPin = useCallback((coords) => {
    if (!coords) return;
    const { lat, lng } = coords;
    if (lat < 24 || lat > 46 || lng < 122 || lng > 146) {
      showToast('僅支援於日本國土範圍內建立私房點');
      return;
    }
    setManualPinCoords({ lat, lng });
  }, [showToast]);

  const handleSelectSpot = useCallback((spot) => {
    setSelectedSpot(spot);
    if (!spot) return;
    setHasUserInteracted(true);
    if (typeof window !== 'undefined' && window.innerWidth > 860) {
      setMobileDrawerSnap('full');
    }
    setTimeout(() => {
      const el = document.getElementById(`spot-card-${spot.id}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  }, [setHasUserInteracted]);

  const selectedSpotNavIndex = useMemo(() => {
    if (!activeSelectedSpot?.id) return -1;
    return inBoundsSpots.findIndex((s) => s.id === activeSelectedSpot.id);
  }, [activeSelectedSpot, inBoundsSpots]);

  const handleNavigateSpot = useCallback((delta) => {
    if (selectedSpotNavIndex < 0) return;
    const target = inBoundsSpots[selectedSpotNavIndex + delta];
    if (!target) return;
    handleSelectSpot(target);
    if (typeof target.lat === 'number' && typeof target.lng === 'number') {
      mapControlsRef.current?.flyTo?.(target.lat, target.lng, 16);
    }
  }, [selectedSpotNavIndex, inBoundsSpots, handleSelectSpot]);

  const handleSearchSelectSpot = useCallback(async (spot) => {
    if (!spot) return;
    setShowFavoritesOnly(false);
    setIsRouteMode(false);
    setSearchQuery('');
    setSidebarExternalResults([]);
    setSidebarExternalError('');
    clearConditionFilters();
    setSelectedStation(null);
    setExternalPin(null);
    setExternalPins([]);
    setHasUserInteracted(true);
    if (spot.lat && spot.lng) mapControlsRef.current?.flyTo?.(spot.lat, spot.lng, 16);
    const merged = await ensureShardsLoaded([spot.shard || getShardIdForSpot(spot)]);
    setSelectedSpot(merged.find((s) => s.id === spot.id) || spot);
  }, [ensureShardsLoaded, clearConditionFilters, setShowFavoritesOnly, setIsRouteMode, setSearchQuery, setSelectedStation, setHasUserInteracted]);

  const handleSelectExternalSpot = useCallback(async (place) => {
    if (!place || typeof place.lat !== 'number' || typeof place.lng !== 'number') return;
    setSelectedStation(null);
    setIsNearbyMode(false);
    setShowFavoritesOnly(false);
    setIsRouteMode(false);
    setSearchQuery('');
    setSidebarExternalResults([]);
    setSidebarExternalError('');
    clearConditionFilters();
    setExternalPin(place);
    setSelectedSpot({ ...place });
    setHasUserInteracted(true);
    mapControlsRef.current?.flyTo?.(place.lat, place.lng, 15);
    await ensureShardsLoaded([place.shard || getShardIdForSpot(place)]);
    showToast(`已定位「${place.name}」，可探索周邊 500m / 1km 收錄地標`);
  }, [ensureShardsLoaded, setIsNearbyMode, clearConditionFilters, showToast, setSelectedStation, setShowFavoritesOnly, setIsRouteMode, setSearchQuery, setHasUserInteracted]);

  const handleShowAllExternalSpots = useCallback(async (places, queryText = '') => {
    if (!Array.isArray(places) || places.length === 0) return;
    const trimmed = typeof queryText === 'string' ? queryText.trim() : '';
    setSelectedStation(null);
    setIsNearbyMode(false);
    setShowFavoritesOnly(false);
    setIsRouteMode(false);
    clearConditionFilters();
    if (trimmed) setSearchQuery(trimmed);
    setExternalPin(null);
    setExternalPins(places);
    setSelectedSpot(null);
    setHasUserInteracted(true);
    mapControlsRef.current?.fitSpotsBounds?.(places);
    await ensureShardsLoaded([...new Set(places.map((p) => p.shard || getShardIdForSpot(p)))]);
    showToast(`已在地圖同時標出 ${places.length} 處地點，點擊任一紫色圖釘查看詳情`);
  }, [ensureShardsLoaded, setIsNearbyMode, clearConditionFilters, showToast, setSelectedStation, setShowFavoritesOnly, setIsRouteMode, setSearchQuery, setHasUserInteracted]);

  const handleSelectStation = useCallback((st) => {
    if (!st) return;
    setSearchQuery('');
    setShowFavoritesOnly(false);
    setIsRouteMode(false);
    setExternalPin(null);
    setExternalPins([]);
    setSelectedRegion('全部地區');
    setSelectedPrefecture('全部都道府縣');
    setSelectedStation(st);
    setHasUserInteracted(true);
  }, [setSearchQuery, setShowFavoritesOnly, setIsRouteMode, setSelectedRegion, setSelectedPrefecture, setSelectedStation, setHasUserInteracted]);

  const handleSelectPrefectureAndFly = useCallback((pref, reg) => {
    setShowFavoritesOnly(false);
    setIsRouteMode(false);
    setSelectedStation(null);
    setSelectedPrefecture(pref);
    if (reg) setSelectedRegion(reg);
    if (pref !== '全部都道府縣') {
      setHasUserInteracted(true);
      const center = PREFECTURE_CENTERS[pref];
      if (center) mapControlsRef.current?.flyTo?.(center[0], center[1], center[2]);
    }
  }, [setShowFavoritesOnly, setIsRouteMode, setSelectedStation, setSelectedPrefecture, setSelectedRegion, setHasUserInteracted]);

  const handleSelectRegionAndFly = useCallback((reg) => {
    setSelectedRegion(reg);
    setSelectedPrefecture('全部都道府縣');
    if (reg !== '全部地區') {
      setSelectedStation(null);
      setHasUserInteracted(true);
      const center = REGION_CENTERS[reg];
      if (center) mapControlsRef.current?.flyTo?.(center[0], center[1], center[2]);
    }
  }, [setSelectedRegion, setSelectedPrefecture, setSelectedStation, setHasUserInteracted]);

  const handleSearchSelectBrandOrCategory = useCallback((item) => {
    setSearchQuery('');
    setShowFavoritesOnly(false);
    setIsRouteMode(false);
    setHasUserInteracted(true);
    if (item.type === 'brand') {
      setSelectedCategory(item.category || 'all');
      setSelectedSubcategory(item.subcategory || 'all');
      setSelectedBrand(item.id);
    } else if (item.type === 'subcategory') {
      setSelectedCategory(item.category || 'all');
      setSelectedSubcategory(item.id);
      setSelectedBrand('all');
    } else if (item.type === 'category') {
      setSelectedCategory(item.id);
      setSelectedSubcategory('all');
      setSelectedBrand('all');
    }
  }, [setSearchQuery, setShowFavoritesOnly, setIsRouteMode, setHasUserInteracted, setSelectedCategory, setSelectedSubcategory, setSelectedBrand]);

  const handleSubmitKeywordSearch = useCallback(async (q) => {
    const reqId = ++searchRequestIdRef.current;
    const trimmed = (q || '').trim();
    setSearchQuery(trimmed);
    setSidebarExternalResults([]);
    setSidebarExternalError('');
    if (!trimmed) return;
    setShowFavoritesOnly(false);
    setIsRouteMode(false);
    setSelectedStation(null);
    setHasUserInteracted(true);

    const lite = await ensureSearchLiteLoaded();
    if (reqId !== searchRequestIdRef.current) return;
    const searchPool = lite && lite.length > 0 ? lite : spots;
    const liteMatches = searchPool.filter((s) => matchesSpotQuery(s, trimmed));

    if (liteMatches.length > 0) {
      const merged = await ensureShardsLoaded([...new Set(liteMatches.map((s) => s.shard || getShardIdForSpot(s)))]);
      if (reqId !== searchRequestIdRef.current) return;
      const fullMatches = merged.filter((s) => matchesSpotQuery(s, trimmed));
      mapControlsRef.current?.fitSpotsBounds?.(fullMatches.length > 0 ? fullMatches : liteMatches);
      showToast(`找到 ${liteMatches.length.toLocaleString()} 處與「${trimmed}」相符的地標`);
    } else {
      setIsSidebarSearchingExternal(true);
      try {
        const res = await searchExternalJapanPlaces(trimmed, { center: mapViewport?.center || null });
        if (reqId !== searchRequestIdRef.current) return;
        setSidebarExternalResults(res.results || []);
        if (res.results?.length > 0) {
          showToast(`收錄清單無「${trimmed}」，已於線上地圖找到 ${res.results.length} 處日本地點`);
        } else {
          setSidebarExternalError(res.error || '');
          showToast(`找不到「${trimmed}」，可改用日文店名或 Google Maps 搜尋`);
        }
      } catch {
        if (reqId !== searchRequestIdRef.current) return;
        setSidebarExternalError('線上搜尋服務暫時無法連線，建議改用 Google Maps 搜尋');
      } finally {
        if (reqId === searchRequestIdRef.current) setIsSidebarSearchingExternal(false);
      }
    }
  }, [spots, mapViewport, ensureSearchLiteLoaded, ensureShardsLoaded, showToast, setSearchQuery, setShowFavoritesOnly, setIsRouteMode, setSelectedStation, setHasUserInteracted]);

  const handleQuickCategoryToggle = useCallback((catId) => {
    const isDeselecting = selectedCategory === catId && !showFavoritesOnly;
    if (isDeselecting) {
      setSelectedCategory('all');
      setSelectedSubcategory('all');
      setSelectedBrand('all');
      setSelectedCuisine('all');
      setSelectedFeatures([]);
      setSelectedSpot(null);
      if (!hasNonCategoryFilter) setHasUserInteracted(false);
      return;
    }
    setShowFavoritesOnly(false);
    setIsRouteMode(false);
    setSelectedCategory(catId);
    setSelectedSubcategory('all');
    setSelectedBrand('all');
    setSelectedCuisine('all');
    setSelectedFeatures([]);
    setHasUserInteracted(true);
    if (typeof window !== 'undefined' && window.innerWidth <= 860) {
      setMobileDrawerSnap((prev) => (prev === 'peek' ? 'half' : prev));
    }
  }, [selectedCategory, showFavoritesOnly, hasNonCategoryFilter, setSelectedCategory, setSelectedSubcategory, setSelectedBrand, setSelectedCuisine, setSelectedFeatures, setHasUserInteracted, setShowFavoritesOnly, setIsRouteMode]);

  const handleToggleFavoritesOnly = useCallback(async () => {
    const reqId = ++searchRequestIdRef.current;
    const next = !showFavoritesOnly;
    setShowFavoritesOnly(next);
    if (next) {
      setSharedPreview(null);
      setHasUserInteracted(true);
      setSyncWithMapBounds(false);
      if (typeof window !== 'undefined' && window.innerWidth <= 860) {
        setMobileDrawerSnap((prev) => (prev === 'peek' ? 'half' : prev));
      }
      const idsToLoad = activeGroup?.spotIds || [];
      if (idsToLoad.length === 0) {
        showToast(`「${activeGroup?.name || '我的收藏'}」尚無地標，點擊卡片上的愛心即可加入`);
        return;
      }
      const shards = await resolveShardsForSpotIds(idsToLoad);
      if (reqId !== searchRequestIdRef.current) return;
      const merged = await ensureShardsLoaded(shards);
      if (reqId !== searchRequestIdRef.current) return;
      const savedCustomList = Object.values(collectionsState.customSpots || {});
      const favSpots = [
        ...merged.filter((s) => activeGroupSpotSet.has(s.id)),
        ...savedCustomList.filter((s) => activeGroupSpotSet.has(s.id))
      ];
      if (favSpots.length > 0) mapControlsRef.current?.fitSpotsBounds?.(favSpots);
    } else {
      setIsRouteMode(false);
      if (!hasNonSearchFilter && !searchQuery.trim() && !selectedStation) {
        setSelectedSpot(null);
        setHasUserInteracted(false);
      }
    }
  }, [
    showFavoritesOnly, activeGroup, activeGroupSpotSet, collectionsState.customSpots,
    resolveShardsForSpotIds, ensureShardsLoaded, setSharedPreview, showToast,
    hasNonSearchFilter, searchQuery, selectedStation, setShowFavoritesOnly,
    setHasUserInteracted, setSyncWithMapBounds, setIsRouteMode
  ]);

  const handleSelectCollectionGroup = useCallback(async (g) => {
    const reqId = ++searchRequestIdRef.current;
    setCollectionsState((prev) => ({ ...prev, activeGroupId: g.id }));
    setShowFavoritesOnly(true);
    setHasUserInteracted(true);
    if (typeof window !== 'undefined' && window.innerWidth <= 860) {
      setMobileDrawerSnap((prev) => (prev === 'peek' ? 'half' : prev));
    }
    if (g.spotIds.length < 2) setIsRouteMode(false);
    if (g.spotIds.length > 0) {
      const shards = await resolveShardsForSpotIds(g.spotIds);
      if (reqId !== searchRequestIdRef.current) return;
      const merged = await ensureShardsLoaded(shards);
      if (reqId !== searchRequestIdRef.current) return;
      const idSet = new Set(g.spotIds);
      const savedCustomList = Object.values(collectionsState.customSpots || {});
      const grpSpots = [
        ...merged.filter((s) => idSet.has(s.id)),
        ...savedCustomList.filter((s) => idSet.has(s.id))
      ];
      if (grpSpots.length > 0) mapControlsRef.current?.fitSpotsBounds?.(grpSpots);
    }
  }, [collectionsState.customSpots, resolveShardsForSpotIds, ensureShardsLoaded, setCollectionsState, setShowFavoritesOnly, setHasUserInteracted, setIsRouteMode]);

  const handleResetAllFilters = useCallback(() => {
    setIsNearbyMode(false);
    resetAllFilters();
  }, [setIsNearbyMode, resetAllFilters]);

  const handleFocusNearestFiltered = useCallback(() => {
    const valid = filteredSpots.filter((s) => typeof s.lat === 'number' && typeof s.lng === 'number');
    if (valid.length === 0) return;
    if (valid.length <= 12) {
      mapControlsRef.current?.fitSpotsBounds?.(valid);
      return;
    }
    const center = mapViewport?.center || { lat: 35.6812, lng: 139.7671 };
    const nearest = [...valid]
      .sort((a, b) =>
        calculateDistance(center.lat, center.lng, a.lat, a.lng) -
        calculateDistance(center.lat, center.lng, b.lat, b.lng)
      )
      .slice(0, 12);
    mapControlsRef.current?.fitSpotsBounds?.(nearest);
  }, [filteredSpots, mapViewport]);

  const handleDrawerTouchStart = (e) => {
  touchStartYRef.current = e.touches?.[0]?.clientY ?? null;
};

const handleDrawerTouchEnd = (e) => {
  if (touchStartYRef.current === null) return;
  const endY = e.changedTouches?.[0]?.clientY ?? touchStartYRef.current;
  const deltaY = endY - touchStartYRef.current;
  touchStartYRef.current = null;
  setMobileDrawerSnap((prev) => resolveDrawerSnap(prev, deltaY));
};

return (
  <div className="app-container">
    <Navbar
      totalSpots={totalSpotsCount}
      isLoadingData={isLoadingData}
      theme={theme}
      onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
      favoritesCount={totalFavoritesCount}
      showFavoritesOnly={showFavoritesOnly}
      onToggleFavoritesOnly={handleToggleFavoritesOnly}
      onOpenPhrasebook={() => setPhrasebookModal({ spot: activeSelectedSpot || null })}
      onOpenCurrencyModal={() => setCurrencyModal({ spotName: activeSelectedSpot?.name || '' })}
    />

    <div className="main-content">
      <aside
        className={`sidebar snap-${mobileDrawerSnap} ${isMobileDrawerPeek ? 'collapsed' : ''} ${isDesktopSidebarCollapsed ? 'desktop-collapsed' : ''
          }`}
      >
        <button
          type="button"
          className="desktop-sidebar-toggle desktop-only"
          onClick={() => setIsDesktopSidebarCollapsed((prev) => !prev)}
          title={isDesktopSidebarCollapsed ? '展開側邊清單' : '收合側邊清單，放大地圖檢視'}
          aria-label={isDesktopSidebarCollapsed ? '展開側邊清單' : '收合側邊清單'}
        >
          {isDesktopSidebarCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>

        <div
          className="mobile-drawer-header-bar"
          onClick={() => setMobileDrawerSnap((prev) => cycleDrawerSnapOnTap(prev))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setMobileDrawerSnap((prev) => cycleDrawerSnapOnTap(prev));
            }
          }}
          onTouchStart={handleDrawerTouchStart}
          onTouchEnd={handleDrawerTouchEnd}
          role="button"
          tabIndex={0}
          aria-label={isMobileDrawerPeek ? '展開列表' : '切換抽屜高度'}
        >
          <div className="mobile-drawer-handle" />
          <div className="mobile-drawer-status-summary">
            <span className="drawer-status-text">
              {isNearbyMode ? (
                <>📍 我附近 {nearbyRadius >= 1000 ? `${nearbyRadius / 1000}km` : `${nearbyRadius}m`} 內 (<strong>{inBoundsSpots.length}</strong> 處)</>
              ) : showFavoritesOnly ? (
                <>❤️ {isRouteMode ? '行程動線' : '我的收藏清單'} (<strong>{inBoundsSpots.length}</strong> 處)</>
              ) : selectedStation ? (
                <>🚉 已聚焦 <strong>{selectedStation.name}</strong> 生活圈 ({inBoundsSpots.length} 間)</>
              ) : searchQuery.trim() ? (
                <>🔍 搜尋「<strong>{searchQuery}</strong>」({inBoundsSpots.length} 處)</>
              ) : syncWithMapBounds ? (
                <>📍 視野內 <strong>{inBoundsSpots.length}</strong> 處地標</>
              ) : (
                <>🗾 全國收錄 <strong>{filteredSpots.length}</strong> 處地標</>
              )}
            </span>
            <span className="drawer-status-action">
              {mobileDrawerSnap === 'full' ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
            </span>
          </div>
        </div>

          {isExploreMode ? (
            <div className="explore-mode-layout">
              <div className="explore-search-header">
                <StationSearchBar
                  stations={stations}
                  selectedStation={selectedStation}
                  onSelectStation={handleSelectStation}
                  onClearStation={() => setSelectedStation(null)}
                />
              </div>

              <WelcomeExplorer
                totalSpots={totalSpotsCount}
                stations={stations}
                airports={AIRPORTS_DATA}
                categoryCounts={categoryCounts}
                onSelectCategory={(cat) => {
                  setSelectedCategory(cat);
                  setSelectedSubcategory('all');
                  setSelectedBrand('all');
                  setSelectedFeatures([]);
                  setHasUserInteracted(true);
                }}
                onSelectStation={handleSelectStation}
                onSelectAirport={handleSelectStation}
                onSelectPrefecture={handleSelectPrefectureAndFly}
                onBrowseAll={() => setHasUserInteracted(true)}
              />
            </div>
          ) : (
            <ResultsSidebar
              filters={filters}
              isFiltersExpanded={isFiltersExpanded}
              onToggleFiltersExpanded={setIsFiltersExpanded}
              categoryCounts={categoryCounts}
              subcategoryCounts={subcategoryCounts}
              brandCounts={brandCounts}
              cuisineCounts={cuisineCounts}
              filteredSpots={filteredSpots}
              unknownHoursExcludedCount={unknownHoursExcludedCount}
              inBoundsSpots={inBoundsSpots}
              visibleSpots={visibleSpots}
              multiStopRouteData={multiStopRouteData}
              combinedSpots={combinedSpots}
              collectionsState={collectionsState}
              activeGroup={activeGroup}
              sharedPreview={sharedPreview}
              favoriteSet={favoriteSet}
              visitedSet={visitedSet}
              activeGroupSpotSet={activeGroupSpotSet}
              compareIdSet={compareIdSet}
              activeSelectedSpot={activeSelectedSpot}
              selectedSpot={selectedSpot}
              setSelectedSpot={setSelectedSpot}
              selectedSpotNavIndex={selectedSpotNavIndex}
              copiedAddress={copiedAddress}
              isNearbyMode={isNearbyMode}
              userLocation={userLocation}
              nearbyRadius={nearbyRadius}
              onChangeNearbyRadius={setNearbyRadius}
              onToggleNearby={toggleNearby}
              externalPin={externalPin}
              externalPins={externalPins}
              setExternalPin={setExternalPin}
              setExternalPins={setExternalPins}
              isSidebarSearchingExternal={isSidebarSearchingExternal}
              sidebarExternalResults={sidebarExternalResults}
              sidebarExternalError={sidebarExternalError}
              mapControlsRef={mapControlsRef}
              cardListRef={cardListRef}
              showScrollTop={showScrollTop}
              onSetShowScrollTop={setShowScrollTop}
              onSelectRegionAndFly={handleSelectRegionAndFly}
              onSelectPrefectureAndFly={handleSelectPrefectureAndFly}
              onToggleFavoritesOnly={handleToggleFavoritesOnly}
              onSelectCollectionGroup={handleSelectCollectionGroup}
              onOptimizeRoute={handleOptimizeRoute}
              onCloseSharedPreview={() => handleCloseSharedPreview(() => setHasUserInteracted(false))}
              onImportSharedPreview={() => handleImportSharedPreview(() => setShowFavoritesOnly(true))}
              onOpenCollectionsModal={() => setIsCollectionsModalOpen(true)}
              onSelectSpot={handleSelectSpot}
              onHoverSpot={setHoveredSpotId}
              onToggleFavorite={handleToggleFavorite}
              onBatchAddToGroup={handleBatchAddToGroup}
              onToggleVisited={handleToggleVisited}
              onShareSpot={handleShareSpot}
              onCopyAddress={handleCopyAddress}
              onUpdateNote={handleUpdateNote}
              onUpdateCustomUrl={handleUpdateCustomUrl}
              onReorderSpot={handleReorderSpot}
              onUpdateSchedule={handleUpdateSchedule}
              onToggleCompareHotel={handleToggleCompareHotel}
              onNavigateSpot={handleNavigateSpot}
              onSelectExternalSpot={handleSelectExternalSpot}
              onShowAllExternalSpots={handleShowAllExternalSpots}
              onSubmitKeywordSearch={handleSubmitKeywordSearch}
              onOpenTaxiCard={(sp) => setTaxiCardSpot(sp)}
              onOpenEmbedPreview={(sp, mode) => setEmbedPreview({ spot: sp, mode: mode || 'streetview' })}
              onOpenPhrasebook={(sp) => setPhrasebookModal({ spot: sp })}
              onOpenCurrencyModal={(sp) => setCurrencyModal({ spotName: sp?.name || '' })}
              onFocusNearestFiltered={handleFocusNearestFiltered}
              onResetAllFilters={handleResetAllFilters}
            />
          )}
        </aside>

        <div className="map-stage">
          <MapSearchBar
            stations={stations}
            airports={AIRPORTS_DATA}
            spots={spots}
            searchIndexSpots={searchLiteSpots}
            mapViewport={mapViewport}
            activeSearchQuery={searchQuery}
            selectedCategory={selectedCategory}
            showFavoritesOnly={showFavoritesOnly}
            favoritesCount={totalFavoritesCount}
            isNearbyMode={isNearbyMode}
            isLocatingNearby={isLocatingNearby}
            onSearchFocus={ensureSearchLiteLoaded}
            onToggleNearby={toggleNearby}
            onSelectStation={handleSelectStation}
            onSelectAirport={handleSelectStation}
            onSelectSpot={handleSearchSelectSpot}
            onSelectExternalSpot={handleSelectExternalSpot}
            onShowAllExternalSpots={handleShowAllExternalSpots}
            onSelectBrandOrCategory={handleSearchSelectBrandOrCategory}
            onSelectPrefecture={handleSelectPrefectureAndFly}
            onSubmitKeyword={handleSubmitKeywordSearch}
            onClearSearch={() => {
              setSearchQuery('');
              setSelectedStation(null);
              setExternalPin(null);
              setExternalPins([]);
              if (!hasNonSearchFilter) {
                setSelectedSpot(null);
                setHasUserInteracted(false);
              }
            }}
            onQuickCategoryToggle={handleQuickCategoryToggle}
            onToggleFavoritesOnly={handleToggleFavoritesOnly}
          />

          <InteractiveMap
            spots={isExploreMode ? [] : filteredSpots}
            selectedSpot={activeSelectedSpot}
            selectedStation={selectedStation}
            externalPin={externalPin}
            externalPins={externalPins}
            routeSpots={activeRouteSpots}
            hoveredSpotId={hoveredSpotId}
            userLocation={userLocation}
            isNearbyMode={isNearbyMode}
            nearbyRadius={nearbyRadius}
            onSelectSpot={handleSelectSpot}
            onSelectExternalPin={handleSelectExternalSpot}
            onRequestManualPin={handleRequestManualPin}
            onViewportChange={setMapViewport}
            onRequestNearby={toggleNearby}
            syncWithMapBounds={syncWithMapBounds}
            mapControlsRef={mapControlsRef}
            theme={theme}
            onNotify={showToast}
          />

          {!isExploreMode &&
            !isLoadingData &&
            syncWithMapBounds &&
            inBoundsSpots.length === 0 &&
            filteredSpots.length > 0 && (
              <div className="map-empty-rescue-banner" role="region" aria-label="視野外地標導引">
                <span className="map-empty-rescue-text">
                  📍 此視野暫無符合門市（共收錄 <strong>{filteredSpots.length}</strong> 處）
                </span>
                <div className="map-empty-rescue-actions">
                  <button
                    type="button"
                    className="map-rescue-primary-btn"
                    onClick={handleFocusNearestFiltered}
                  >
                    🎯 移至最近門市
                  </button>
                  <button
                    type="button"
                    className="map-rescue-secondary-btn"
                    onClick={() => setSyncWithMapBounds(false)}
                  >
                    🌐 顯示全區
                  </button>
                </div>
              </div>
            )}

          {(toastMessage || loadingShardText) && (
            <div className="map-toast" role="status" aria-live="polite">
              {loadingShardText || toastMessage}
            </div>
          )}

          <MobileOverlayControls
            selectedSpot={activeSelectedSpot}
            selectedStation={selectedStation}
            mobileDrawerSnap={mobileDrawerSnap}
            isMobileDrawerPeek={isMobileDrawerPeek}
            inBoundsCount={inBoundsSpots.length}
            onSetDrawerSnap={setMobileDrawerSnap}
            onClearSelectedSpot={() => {
              if (
                activeSelectedSpot?.isExternal ||
                selectedSpot?.isExternal ||
                (externalPin && activeSelectedSpot?.id === externalPin.id)
              ) {
                setExternalPin(null);
              }
              setSelectedSpot(null);
            }}
          />
          </div>
      </div>

      <AppModals
        compareHotels={compareHotels}
        onOpenCompareModal={handleOpenCompareModal}
        onClearCompareHotels={() => {
          setCompareHotels([]);
          setIsCompareModalOpen(false);
        }}
        onRemoveCompareHotel={(id) =>
          setCompareHotels((prev) => {
            const next = prev.filter((h) => h.id !== id);
            if (next.length < 2) setIsCompareModalOpen(false);
            return next;
          })
        }
        isCompareModalOpen={isCompareModalOpen}
        onCloseCompareModal={() => setIsCompareModalOpen(false)}
        combinedSpots={combinedSpots}
        stations={stations}
        onFocusHotel={handleSearchSelectSpot}
        isCollectionsModalOpen={isCollectionsModalOpen}
        onCloseCollectionsModal={() => setIsCollectionsModalOpen(false)}
        collectionsState={collectionsState}
        resolveShardsForSpotIds={resolveShardsForSpotIds}
        ensureShardsLoaded={ensureShardsLoaded}
        onSelectCollectionGroup={async (groupId) => {
          const target = collectionsState.groups.find((g) => g.id === groupId);
          if (target) {
            await handleSelectCollectionGroup(target);
          } else {
            setCollectionsState((prev) => ({ ...prev, activeGroupId: groupId }));
            setShowFavoritesOnly(true);
            setHasUserInteracted(true);
          }
        }}
        onCreateGroup={createGroup}
        onRenameGroup={renameGroup}
        onDeleteGroup={deleteGroup}
        onImportJson={handleImportJson}
        activeGroupId={activeGroup?.id}
        manualPinCoords={manualPinCoords}
        onSaveManualPin={(gId, pinInput) => {
          const created = handleAddManualPin(gId, pinInput);
          setManualPinCoords(null);
          if (created) {
            setSelectedSpot(created);
            setHasUserInteracted(true);
          }
        }}
        onCloseManualPin={() => setManualPinCoords(null)}
        taxiCardSpot={taxiCardSpot}
        onCloseTaxiCard={() => setTaxiCardSpot(null)}
        embedPreview={embedPreview}
        onCloseEmbedPreview={() => setEmbedPreview(null)}
        phrasebookModal={phrasebookModal}
        onClosePhrasebook={() => setPhrasebookModal(null)}
        currencyModal={currencyModal}
        onCloseCurrencyModal={() => setCurrencyModal(null)}
        showToast={showToast}
      />
    </div>
    );
}
