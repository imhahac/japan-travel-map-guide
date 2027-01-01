import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Navbar from './components/Navbar';
import StationSearchBar from './components/StationSearchBar';
import MapSearchBar from './components/MapSearchBar';
import InteractiveMap from './components/InteractiveMap';
import WelcomeExplorer from './components/WelcomeExplorer';
import ResultsSidebar from './components/ResultsSidebar';
import MobileOverlayControls from './components/MobileOverlayControls';
import MobileBottomTabBar from './components/MobileBottomTabBar';
import AppModals from './components/AppModals';
import LivingHelperSheet from './components/LivingHelperSheet';
import LegalInfoModal from './components/LegalInfoModal.jsx';
import OfflinePackModal from './components/OfflinePackModal.jsx';

import { ChevronLeft, ChevronRight, ChevronUp, ChevronDown } from 'lucide-react';
import { PREFECTURE_CENTERS, REGION_CENTERS } from './utils/search.js';
import AIRPORTS_DATA from './data/airports.json';
import { getShardIdForSpot, getShardsForViewport } from './utils/shards.js';
import { calculateDistance } from './utils/geo.js';
import { resolveDrawerSnap, cycleDrawerSnapOnTap, getViewportForPoint, isMobileViewport } from './utils/nearby.js';
import { MAX_COMPARE_HOTELS } from './utils/hotelCompare.js';
import { useTaxReceipts } from './hooks/useTaxReceipts.js';
import { useShardData } from './hooks/useShardData.js';
import { useCollectionsState } from './hooks/useCollectionsState.js';
import { useNearbyGps } from './hooks/useNearbyGps.js';
import { useMapFilters, useFilteredSpots } from './hooks/useMapFilters.js';
import { useUrlShareSync } from './hooks/useUrlShareSync.js';
import { useFilterStatistics } from './hooks/useFilterStatistics.js';
import { useExternalSpotSearch } from './hooks/useExternalSpotSearch.js';

export default function App() {
  const [selectedSpot, setSelectedSpot] = useState(null);
  const [taxiCardSpot, setTaxiCardSpot] = useState(null);
  const [embedPreview, setEmbedPreview] = useState(null);
  const [phrasebookModal, setPhrasebookModal] = useState(null);
  const [currencyModal, setCurrencyModal] = useState(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [livingHelperAnchor, setLivingHelperAnchor] = useState(null);
  const [isOfflinePackModalOpen, setIsOfflinePackModalOpen] = useState(false);
  const [isLegalInfoModalOpen, setIsLegalInfoModalOpen] = useState(false);
  const {
    taxReceipts,
    handleSaveTaxReceipt,
    handleToggleTaxReceiptFlag,
    handleRemoveTaxReceipt,
    handleClearTaxReceipts,
    handleMergeTaxReceipts
  } = useTaxReceipts();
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
    isMobileViewport() ? 'peek' : 'full'
  );
  const isMobileDrawerPeek = mobileDrawerSnap === 'peek';
  const [isDesktopSidebarCollapsed, setIsDesktopSidebarCollapsed] = useState(false);
  const [isFiltersExpanded, setIsFiltersExpanded] = useState(() => !isMobileViewport());
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [mapViewport, setMapViewport] = useState(null);
  const [toastMessage, setToastMessage] = useState('');
  const [copiedAddress, setCopiedAddress] = useState(false);

  const cardListRef = useRef(null);
  const mapControlsRef = useRef(null);
  const toastTimerRef = useRef(null);
  const copyTimerRef = useRef(null);
  const touchStartYRef = useRef(null);
  const favRequestIdRef = useRef(0);
  const ensureShardsLoadedRef = useRef(null);
  const ensureSearchLiteLoadedRef = useRef(null);
  const spotsRef = useRef([]);
  const mapViewportRef = useRef(null);
  const filtersRef = useRef(null);
  const setIsNearbyModeRef = useRef(null);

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
    handleSetTripStartDate,
    handleAddManualPin
  } = useCollectionsState(showToast, handleMergeTaxReceipts);

  const {
    externalPin,
    setExternalPin,
    externalPins,
    setExternalPins,
    sidebarExternalResults,
    setSidebarExternalResults,
    isSidebarSearchingExternal,
    sidebarExternalError,
    setSidebarExternalError,
    clearExternalOverlays,
    handleSelectExternalSpot,
    handleShowAllExternalSpots,
    handleSubmitKeywordSearch
  } = useExternalSpotSearch({
    spotsRef,
    mapViewportRef,
    mapControlsRef,
    filtersRef,
    setIsNearbyMode: (v) => setIsNearbyModeRef.current?.(v),
    setSelectedSpot,
    setHoveredSpotId,
    ensureSearchLiteLoadedRef,
    ensureShardsLoadedRef,
    showToast
  });

  const handleToggleFavorite = useCallback((spot) => {
    rawToggleFavorite(spot);
    if (spot?.isExternal && !activeGroupSpotSet.has(spot.id)) {
      // Saving an external search pin converts it into a persistent custom pin; clear transient purple overlay
      setExternalPin((prev) => (prev?.id === spot.id ? null : prev));
    }
  }, [rawToggleFavorite, activeGroupSpotSet, setExternalPin]);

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
      if (isMobileViewport()) {
        setMobileDrawerSnap('half');
      }
    },
    onExitNearby: () => {
      const f = filtersRef.current;
      if (f && f.activeFilterCount === 0) {
        setSelectedSpot(null);
        // 若目前地圖區域已載入門市，保留圖釘與列表讓旅人繼續自由瀏覽視野內店家
        if (spotsRef.current.length === 0) {
          f.setHasUserInteracted(false);
        }
      }
    }
  });

  useEffect(() => {
    setIsNearbyModeRef.current = setIsNearbyMode;
  }, [setIsNearbyMode]);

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
      setWalkFilter,
      setContextScene,
      setOpenNowOnly,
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
    selectedSubcategory,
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

  const activeSelectedSpot = useMemo(() => {
    if (!selectedSpot) return null;
    return (
      collectionsState.customSpots?.[selectedSpot.id] ||
      sharedPreview?.customSpots?.[selectedSpot.id] ||
      selectedSpot
    );
  }, [selectedSpot, collectionsState.customSpots, sharedPreview]);

  useEffect(() => {
    ensureShardsLoadedRef.current = ensureShardsLoaded;
    ensureSearchLiteLoadedRef.current = ensureSearchLiteLoaded;
    spotsRef.current = spots;
    mapViewportRef.current = mapViewport;
  }, [ensureShardsLoaded, ensureSearchLiteLoaded, spots, mapViewport]);

  useEffect(() => {
    if (!isNearbyMode || !userLocation) return;
    const needed = getShardsForViewport(getViewportForPoint(userLocation.lat, userLocation.lng, nearbyRadius));
    ensureShardsLoaded(needed);
  }, [isNearbyMode, userLocation, nearbyRadius, ensureShardsLoaded]);

  // 跨縣市邊界預載 1.2km 分片，避免生活圈雷達評分與回飯店順路補給漏計鄰近門市
  useEffect(() => {
    const anchor = activeSelectedSpot || selectedStation;
    if (!anchor || typeof anchor.lat !== 'number' || typeof anchor.lng !== 'number') return;
    const needed = getShardsForViewport(getViewportForPoint(anchor.lat, anchor.lng, 1200));
    ensureShardsLoaded(needed);
  }, [activeSelectedSpot, selectedStation, ensureShardsLoaded]);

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
      if (taxiCardSpot || embedPreview || manualPinCoords || phrasebookModal || currencyModal || isReceiptModalOpen || isCollectionsModalOpen || isCompareModalOpen || livingHelperAnchor || isOfflinePackModalOpen || isLegalInfoModalOpen) return;
      if (selectedSpot) {
        if (selectedSpot.isExternal) setExternalPin(null);
        setSelectedSpot(null);
      } else if (externalPin) {
        setExternalPin(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedSpot, externalPin, setExternalPin, taxiCardSpot, embedPreview, manualPinCoords, phrasebookModal, currencyModal, isReceiptModalOpen, isCollectionsModalOpen, isCompareModalOpen, livingHelperAnchor, isOfflinePackModalOpen, isLegalInfoModalOpen]);

  const prevCollapsedRef = useRef(isDesktopSidebarCollapsed);
  useEffect(() => {
    if (prevCollapsedRef.current !== isDesktopSidebarCollapsed) {
      prevCollapsedRef.current = isDesktopSidebarCollapsed;
      mapControlsRef.current?.invalidateSize?.();
    }
  }, [isDesktopSidebarCollapsed]);

  const handleCopyAddress = useCallback((address) => {
    if (!address) return;
    if (!navigator.clipboard?.writeText) {
      showToast('此瀏覽器環境不支援自動複製，請手動選取地址');
      return;
    }
    navigator.clipboard.writeText(address).then(() => {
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
        : (spot.referenceUrl || spot.bookingUrl || '');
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

  const {
    totalSpotsCount,
    categoryCounts,
    subcategoryCounts,
    brandCounts,
    cuisineCounts
  } = useFilterStatistics({
    metaIndex,
    spots,
    selectedCategory,
    selectedSubcategory
  });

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

  const savedHotels = useMemo(() => {
    const map = new Map(combinedSpots.map((s) => [s.id, s]));
    const ids = new Set([
      ...(activeGroup?.spotIds || []),
      ...Object.keys(collectionsState.customSpots || {})
    ]);
    const list = [];
    for (const id of ids) {
      const sp = map.get(id);
      if (sp && sp.category === '飯店' && typeof sp.lat === 'number' && typeof sp.lng === 'number') {
        list.push(sp);
      }
    }
    return list;
  }, [combinedSpots, activeGroup, collectionsState.customSpots]);

  const handleApplySmartQuery = useCallback((parsed) => {
    if (!parsed) return;
    setShowFavoritesOnly(false);
    setIsRouteMode(false);
    setExternalPin(null);
    setExternalPins([]);
    setSelectedSubcategory('all');
    setSelectedBrand(parsed.brand || 'all');
    setSelectedCuisine(parsed.cuisine || 'all');
    setSelectedCategory(parsed.category || 'all');
    setSelectedFeatures(Array.isArray(parsed.features) ? parsed.features : []);
    setWalkFilter(parsed.walkMaxMinutes ? String(parsed.walkMaxMinutes) : 'all');
    setContextScene(parsed.contextScene || 'all');
    setOpenNowOnly(Boolean(parsed.openNow));
    setSearchQuery(parsed.remainingQuery || '');
    if (parsed.station) {
      setSelectedRegion('全部地區');
      setSelectedPrefecture('全部都道府縣');
      setSelectedStation(parsed.station);
      if (typeof parsed.station.lat === 'number' && typeof parsed.station.lng === 'number') {
        mapControlsRef.current?.flyTo?.(parsed.station.lat, parsed.station.lng, 14);
      }
    } else if (parsed.prefecture) {
      setSelectedStation(null);
      setSelectedRegion(parsed.region || '全部地區');
      setSelectedPrefecture(parsed.prefecture);
      const center = PREFECTURE_CENTERS[parsed.prefecture];
      if (center) mapControlsRef.current?.flyTo?.(center[0], center[1], center[2]);
    }
    setHasUserInteracted(true);
    showToast(`已套用智慧條件：${parsed.chips.map((c) => c.label).join(' · ')}`);
  }, [
    setShowFavoritesOnly, setIsRouteMode, setExternalPin, setExternalPins,
    setSelectedSubcategory, setSelectedBrand, setSelectedCuisine, setSelectedCategory,
    setSelectedFeatures, setWalkFilter, setContextScene, setOpenNowOnly, setSearchQuery,
    setSelectedRegion, setSelectedPrefecture, setSelectedStation, setHasUserInteracted, showToast
  ]);

  const handleApplyJstPreset = useCallback((preset) => {
    if (!preset) return;
    setShowFavoritesOnly(false);
    setIsRouteMode(false);
    setSelectedSubcategory('all');
    setSelectedBrand(preset.brand || 'all');
    setSelectedCuisine('all');
    setSelectedCategory(preset.category || 'all');
    setSelectedFeatures(Array.isArray(preset.features) ? preset.features : []);
    setContextScene(preset.contextScene || 'all');
    setOpenNowOnly(Boolean(preset.openNowOnly));
    setHasUserInteracted(true);
    if (isMobileViewport()) setMobileDrawerSnap('half');
    showToast(`已套用「${preset.label}」`);
  }, [
    setShowFavoritesOnly, setIsRouteMode, setSelectedSubcategory, setSelectedBrand,
    setSelectedCuisine, setSelectedCategory, setSelectedFeatures, setContextScene,
    setOpenNowOnly, setHasUserInteracted, showToast
  ]);

  const handleMobileQuickAction = useCallback((action) => {
    if (action === 'cvs') {
      setSelectedCategory('便利商店');
      setSelectedSubcategory('all');
      setSelectedBrand('all');
      setSelectedFeatures([]);
      setHasUserInteracted(true);
      setMobileDrawerSnap('half');
    } else if (action === 'drugstore') {
      setSelectedCategory('購物藥妝');
      setSelectedSubcategory('all');
      setSelectedBrand('all');
      setSelectedFeatures(['tax_free']);
      setHasUserInteracted(true);
      setMobileDrawerSnap('half');
    } else if (action === 'dining') {
      setSelectedCategory('美食餐廳');
      setSelectedSubcategory('all');
      setSelectedBrand('all');
      setOpenNowOnly(true);
      setHasUserInteracted(true);
      setMobileDrawerSnap('half');
    } else if (action === 'detour') {
      if (savedHotels.length > 0) {
        setSelectedSpot(savedHotels[0]);
        setHasUserInteracted(true);
        setMobileDrawerSnap('half');
      } else {
        setSelectedCategory('飯店');
        setHasUserInteracted(true);
        setMobileDrawerSnap('half');
        showToast('請先收藏一間住宿飯店即可啟用順路補給');
      }
    }
  }, [
    savedHotels, setSelectedCategory, setSelectedSubcategory, setSelectedBrand,
    setSelectedFeatures, setOpenNowOnly, setHasUserInteracted, showToast
  ]);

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
    if (compareHotels.some((h) => h.id === hotel.id)) {
      setCompareHotels((prev) => prev.filter((h) => h.id !== hotel.id));
      return;
    }
    if (compareHotels.length >= MAX_COMPARE_HOTELS) {
      showToast(`最多可同時比較 ${MAX_COMPARE_HOTELS} 間飯店，請先移出其中一間`);
      return;
    }
    showToast(`已加入 PK 比較 (${compareHotels.length + 1}/${MAX_COMPARE_HOTELS})：${hotel.name}`);
    setCompareHotels((prev) => (prev.some((h) => h.id === hotel.id) || prev.length >= MAX_COMPARE_HOTELS ? prev : [...prev, hotel]));
  }, [compareHotels, showToast]);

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
    if (lat < 24 || lat > 46 || lng < 122 || lng > 146.5) {
      showToast('僅支援於日本國土範圍內建立私房點');
      return;
    }
    setManualPinCoords({ lat, lng });
  }, [showToast]);

  const selectScrollTimerRef = useRef(null);
  useEffect(() => () => {
    if (selectScrollTimerRef.current) clearTimeout(selectScrollTimerRef.current);
  }, []);

  const handleSelectSpot = useCallback((spot) => {
    setSelectedSpot(spot);
    if (!spot) return;
    setHasUserInteracted(true);
    if (!isMobileViewport()) {
      setMobileDrawerSnap('full');
    }
    if (selectScrollTimerRef.current) clearTimeout(selectScrollTimerRef.current);
    selectScrollTimerRef.current = setTimeout(() => {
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
  }, [ensureShardsLoaded, clearConditionFilters, setShowFavoritesOnly, setIsRouteMode, setSearchQuery, setSelectedStation, setHasUserInteracted, setExternalPin, setExternalPins, setSidebarExternalResults, setSidebarExternalError]);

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
  }, [setSearchQuery, setShowFavoritesOnly, setIsRouteMode, setSelectedRegion, setSelectedPrefecture, setSelectedStation, setHasUserInteracted, setExternalPin, setExternalPins]);

  const handleSelectStationByName = useCallback((stationName) => {
    if (!stationName) return false;
    const st = stations.find((s) => s.name === stationName || s.nameJa === stationName);
    if (!st) return false;
    handleSelectStation(st);
    if (st.lat && st.lng) {
      mapControlsRef.current?.flyTo?.(st.lat, st.lng, 14);
    }
    return true;
  }, [stations, handleSelectStation]);

  const handleSelectPrefectureAndFly = useCallback((pref, reg, options = {}) => {
    setShowFavoritesOnly(false);
    setIsRouteMode(false);
    setSelectedStation(null);
    setSelectedPrefecture(pref);
    if (reg) setSelectedRegion(reg);
    if (pref !== '全部都道府縣') {
      setHasUserInteracted(true);
      if (!options?.skipFly) {
        const center = PREFECTURE_CENTERS[pref];
        if (center) mapControlsRef.current?.flyTo?.(center[0], center[1], center[2]);
      }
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

  const handleQuickCategoryToggle = useCallback((catId) => {
    const isDeselecting = selectedCategory === catId && !showFavoritesOnly;
    if (isDeselecting) {
      setSelectedCategory('all');
      setSelectedSubcategory('all');
      setSelectedBrand('all');
      setSelectedCuisine('all');
      setSelectedFeatures([]);
      setSelectedSpot(null);
      if (!hasNonCategoryFilter && spotsRef.current.length === 0) setHasUserInteracted(false);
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
    if (isMobileViewport()) {
      setMobileDrawerSnap((prev) => (prev === 'peek' ? 'half' : prev));
    }
  }, [selectedCategory, showFavoritesOnly, hasNonCategoryFilter, setSelectedCategory, setSelectedSubcategory, setSelectedBrand, setSelectedCuisine, setSelectedFeatures, setHasUserInteracted, setShowFavoritesOnly, setIsRouteMode]);

  const handleToggleFavoritesOnly = useCallback(async () => {
    const reqId = ++favRequestIdRef.current;
    const next = !showFavoritesOnly;
    setShowFavoritesOnly(next);
    if (next) {
      setSharedPreview(null);
      setHasUserInteracted(true);
      setSyncWithMapBounds(false);
      if (isMobileViewport()) {
        setMobileDrawerSnap((prev) => (prev === 'peek' ? 'half' : prev));
      }
      const idsToLoad = activeGroup?.spotIds || [];
      if (idsToLoad.length === 0) {
        showToast(`「${activeGroup?.name || '我的收藏'}」尚無地標，點擊卡片上的愛心即可加入`);
        return;
      }
      const shards = await resolveShardsForSpotIds(idsToLoad);
      if (reqId !== favRequestIdRef.current) return;
      const merged = await ensureShardsLoaded(shards);
      if (reqId !== favRequestIdRef.current) return;
      const savedCustomList = Object.values(collectionsState.customSpots || {});
      const favSpots = [
        ...merged.filter((s) => activeGroupSpotSet.has(s.id)),
        ...savedCustomList.filter((s) => activeGroupSpotSet.has(s.id))
      ];
      if (favSpots.length > 0) mapControlsRef.current?.fitSpotsBounds?.(favSpots);
    } else {
      setIsRouteMode(false);
      if (!hasNonSearchFilter && !searchQuery.trim() && !selectedStation && spotsRef.current.length === 0) {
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
    const reqId = ++favRequestIdRef.current;
    setCollectionsState((prev) => ({ ...prev, activeGroupId: g.id }));
    setShowFavoritesOnly(true);
    setHasUserInteracted(true);
    if (isMobileViewport()) {
      setMobileDrawerSnap((prev) => (prev === 'peek' ? 'half' : prev));
    }
    if (g.spotIds.length < 2) setIsRouteMode(false);
    if (g.spotIds.length > 0) {
      const shards = await resolveShardsForSpotIds(g.spotIds);
      if (reqId !== favRequestIdRef.current) return;
      const merged = await ensureShardsLoaded(shards);
      if (reqId !== favRequestIdRef.current) return;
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

  const handleSetMobileDrawerSnapWithList = useCallback((nextOrUpdater) => {
    const next = typeof nextOrUpdater === 'function' ? nextOrUpdater(mobileDrawerSnap) : nextOrUpdater;
    // 只要視野內已有載入門市，點開列表或上滑抽屜一律直接顯示店家清單（絕不出現空白探索頁）
    if (next !== 'peek' && isExploreMode && inBoundsSpots.length > 0) {
      setHasUserInteracted(true);
    }
    setMobileDrawerSnap(next);
  }, [mobileDrawerSnap, isExploreMode, inBoundsSpots.length, setHasUserInteracted]);

  const handleDrawerTouchStart = (e) => {
  touchStartYRef.current = e.touches?.[0]?.clientY ?? null;
};

const handleDrawerTouchEnd = (e) => {
  if (touchStartYRef.current === null) return;
  const endY = e.changedTouches?.[0]?.clientY ?? touchStartYRef.current;
  const deltaY = endY - touchStartYRef.current;
  touchStartYRef.current = null;
  handleSetMobileDrawerSnapWithList((prev) => resolveDrawerSnap(prev, deltaY));
};

return (
  <div className="app-container">
    <a href="#sidebar-main-region" className="skip-link">跳至地標清單與搜尋</a>
    <Navbar
      totalSpots={totalSpotsCount}
      isLoadingData={isLoadingData}
      theme={theme}
      onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
      favoritesCount={totalFavoritesCount}
      showFavoritesOnly={showFavoritesOnly}
      onToggleFavoritesOnly={handleToggleFavoritesOnly}
      onOpenPhrasebook={() => setPhrasebookModal({ spot: activeSelectedSpot || null })}
      onOpenCurrencyModal={() =>
        setCurrencyModal({
          spotName: activeSelectedSpot?.name || '',
          spotBrand: activeSelectedSpot?.brand || '',
          initialTab: 'calc'
        })
      }
      onOpenReceiptModal={() => setIsReceiptModalOpen(true)}
      receiptsCount={taxReceipts.length}
    />

    <div className="main-content">
      <aside
        id="sidebar-main-region"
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
          onClick={() => handleSetMobileDrawerSnapWithList((prev) => cycleDrawerSnapOnTap(prev))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleSetMobileDrawerSnapWithList((prev) => cycleDrawerSnapOnTap(prev));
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
              ) : isExploreMode && inBoundsSpots.length === 0 ? (
                <>🧭 探索分類與熱門車站</>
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
              <div className="explore-search-header mobile-only">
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
                generatedAt={metaIndex?.generatedAt || ''}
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
                onApplyJstPreset={handleApplyJstPreset}
              />
            </div>
          ) : (
            <ResultsSidebar
              metaIndex={metaIndex}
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
              stations={stations}
              savedHotels={savedHotels}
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
              onSetTripStartDate={handleSetTripStartDate}
              onOpenLivingHelper={(anchor) => setLivingHelperAnchor(anchor || selectedStation || activeSelectedSpot || userLocation || { name: '目前地圖區域' })}
              onApplyJstPreset={handleApplyJstPreset}
              onCloseSharedPreview={() => handleCloseSharedPreview(() => setHasUserInteracted(false))}
              onImportSharedPreview={() => handleImportSharedPreview(() => setShowFavoritesOnly(true))}
              onOpenCollectionsModal={() => setIsCollectionsModalOpen(true)}
              onSelectStationByName={handleSelectStationByName}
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
              onOpenCurrencyModal={(sp, tab = 'calc') =>
                setCurrencyModal({
                  spotName: sp?.name || '',
                  spotBrand: sp?.brand || '',
                  initialTab: tab
                })
              }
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
            onApplySmartQuery={handleApplySmartQuery}
            onClearSearch={() => {
              setSearchQuery('');
              setSelectedStation(null);
              setExternalPin(null);
              setExternalPins([]);
              if (!hasNonSearchFilter && spotsRef.current.length === 0) {
                setSelectedSpot(null);
                setHasUserInteracted(false);
              }
            }}
            onQuickCategoryToggle={handleQuickCategoryToggle}
            onToggleFavoritesOnly={handleToggleFavoritesOnly}
          />

          <InteractiveMap
            spots={isExploreMode && inBoundsSpots.length === 0 ? [] : filteredSpots}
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
            onSelectAirport={handleSelectStation}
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

          {(toastMessage || loadingShardText) &&
            (typeof document !== 'undefined'
              ? createPortal(
                  <div className="map-toast" role="status" aria-live="polite">
                    {loadingShardText || toastMessage}
                  </div>,
                  document.body
                )
              : (
                  <div className="map-toast" role="status" aria-live="polite">
                    {loadingShardText || toastMessage}
                  </div>
                ))}

          <MobileOverlayControls
            selectedSpot={activeSelectedSpot}
            selectedStation={selectedStation}
            isNearbyMode={isNearbyMode}
            hasUserLocation={Boolean(userLocation)}
            isExploreMode={isExploreMode}
            mobileDrawerSnap={mobileDrawerSnap}
            isMobileDrawerPeek={isMobileDrawerPeek}
            inBoundsCount={inBoundsSpots.length}
            onSetDrawerSnap={handleSetMobileDrawerSnapWithList}
            onMobileQuickAction={handleMobileQuickAction}
            onOpenLivingHelper={() => setLivingHelperAnchor(selectedStation || userLocation || { name: '目前地圖區域' })}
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
        onRemoveCompareHotel={(id) => {
          const next = compareHotels.filter((h) => h.id !== id);
          setCompareHotels(next);
          if (next.length < 2) setIsCompareModalOpen(false);
        }}
        isCompareModalOpen={isCompareModalOpen}
        onCloseCompareModal={() => setIsCompareModalOpen(false)}
        combinedSpots={combinedSpots}
        categoryCounts={categoryCounts}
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
        onSelectTaxFreeBrandOnMap={(brandId) => {
          if (!brandId) return;
          setShowFavoritesOnly(false);
          setIsRouteMode(false);
          setIsNearbyMode(false);
          setSelectedStation(null);
          setSelectedRegion('全部地區');
          setSelectedPrefecture('全部都道府縣');
          setSearchQuery('');
          setExternalPin(null);
          setExternalPins([]);
          setSelectedCategory('購物藥妝');
          setSelectedSubcategory('all');
          setSelectedCuisine('all');
          setSelectedFeatures([]);
          setSelectedBrand(brandId);
          setHasUserInteracted(true);
          setIsDesktopSidebarCollapsed(false);
          setMobileDrawerSnap('half');
          setCurrencyModal(null);
          showToast(`已切換至「${brandId}」門市篩選`);
        }}
        onCloseCurrencyModal={() => setCurrencyModal(null)}
        isReceiptModalOpen={isReceiptModalOpen}
        receipts={taxReceipts}
        onSaveReceipt={handleSaveTaxReceipt}
        onToggleReceiptFlag={handleToggleTaxReceiptFlag}
        onRemoveReceipt={handleRemoveTaxReceipt}
        onClearReceipts={handleClearTaxReceipts}
        onOpenReceiptModal={() => setIsReceiptModalOpen(true)}
        onCloseReceiptModal={() => setIsReceiptModalOpen(false)}
        onOpenCurrencyFromReceipt={() =>
          setCurrencyModal({
            spotName: activeSelectedSpot?.name || '',
            spotBrand: activeSelectedSpot?.brand || '',
            initialTab: 'calc'
          })
        }
        showToast={showToast}
      />

      <LivingHelperSheet
        isOpen={Boolean(livingHelperAnchor)}
        anchor={livingHelperAnchor}
        savedHotel={savedHotels[0] || null}
        onClose={() => setLivingHelperAnchor(null)}
        onOpenCurrencyModal={() =>
          setCurrencyModal({
            spotName: activeSelectedSpot?.name || '',
            spotBrand: activeSelectedSpot?.brand || '',
            initialTab: 'calc'
          })
        }
        onOpenReceiptModal={() => setIsReceiptModalOpen(true)}
        onOpenPhrasebook={() => setPhrasebookModal({ spot: activeSelectedSpot || null })}
        onOpenHotelTaxiCard={(h) => setTaxiCardSpot(h)}
        onOpenOfflinePacks={() => setIsOfflinePackModalOpen(true)}
        onOpenLegalInfo={() => setIsLegalInfoModalOpen(true)}
      />

      <OfflinePackModal
        isOpen={isOfflinePackModalOpen}
        onClose={() => setIsOfflinePackModalOpen(false)}
        onNotify={showToast}
      />

      <LegalInfoModal
        isOpen={isLegalInfoModalOpen}
        onClose={() => setIsLegalInfoModalOpen(false)}
      />

      <MobileBottomTabBar
        activeTab={showFavoritesOnly ? 'favorites' : 'explore'}
        favoritesCount={totalFavoritesCount}
        receiptsCount={taxReceipts.length}
        onSelectExplore={() => {
          setShowFavoritesOnly(false);
          setIsRouteMode(false);
          setSelectedSpot(null);
          setExternalPin(null);
          if (isExploreMode && inBoundsSpots.length > 0) {
            setHasUserInteracted(true);
          }
          setMobileDrawerSnap((prev) => (prev === 'full' ? 'half' : prev));
        }}
        onSelectFavorites={handleToggleFavoritesOnly}
        onOpenCurrency={() =>
          setCurrencyModal({
            spotName: activeSelectedSpot?.name || '',
            spotBrand: activeSelectedSpot?.brand || '',
            initialTab: 'calc'
          })
        }
        onOpenPhrasebook={() => setPhrasebookModal({ spot: activeSelectedSpot || null })}
        onOpenHelper={() => setLivingHelperAnchor(selectedStation || activeSelectedSpot || userLocation || { name: '目前地圖區域' })}
      />
    </div>
    );
}
