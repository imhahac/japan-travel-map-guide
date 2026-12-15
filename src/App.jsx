import React, { useState, useMemo, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import Navbar from './components/Navbar';
import StationSearchBar from './components/StationSearchBar';
import MapSearchBar from './components/MapSearchBar';
import CategoryFilter from './components/CategoryFilter';
import RegionHierarchyFilter from './components/RegionHierarchyFilter';
import SpotCard from './components/SpotCard';
import InteractiveMap from './components/InteractiveMap';
import WelcomeExplorer from './components/WelcomeExplorer';
import SpotInspector from './components/SpotInspector';
import EmptyStateRescue from './components/EmptyStateRescue';
import ActiveFiltersStrip from './components/ActiveFiltersStrip';
import TaxiAddressModal from './components/TaxiAddressModal';
import SpotEmbedModal from './components/SpotEmbedModal';
import ManualPinModal from './components/ManualPinModal';

const CollectionsModal = lazy(() => import('./components/CollectionsModal'));
const HotelCompareModal = lazy(() => import('./components/HotelCompareModal'));

import {
  Train,
  RefreshCw,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ExternalLink,
  Navigation,
  Map as MapIcon,
  List,
  Locate,
  AlertTriangle,
  Share2,
  FolderHeart,
  Plane,
  Utensils,
  Route,
  X,
  ArrowUp,
  Crosshair,
  Wand2
} from 'lucide-react';
import { isBrandMatch } from './constants/taxonomy.js';
import {
  buildWalkingNavUrl,
  buildTabelogStationSearchUrl,
  buildMultiStopWalkingRouteUrl
} from './utils/navigation.js';
import { searchExternalJapanPlaces } from './utils/externalSearch.js';
import { parseFilterUrlParams, buildFilterUrlSearch } from './utils/urlState.js';
import {
  matchesSpotQuery,
  normalizePrefecture,
  normalizeRegion,
  PREFECTURE_CENTERS,
  REGION_CENTERS
} from './utils/search.js';
import { calculateDistance } from './utils/geo.js';
import { getContextualFeatureDefs, spotMatchesFeatures } from './utils/features.js';
import AIRPORTS_DATA from './data/airports.json';
import { getShardIdForSpot, getShardsForViewport } from './utils/shards.js';
import {
  NEARBY_RADIUS_OPTIONS,
  isLowAccuracy,
  resolveDrawerSnap,
  cycleDrawerSnapOnTap,
  getViewportForPoint,
  formatDistanceWalk
} from './utils/nearby.js';
import { decodeSharedCollection } from './utils/collections.js';
import { MAX_COMPARE_HOTELS } from './utils/hotelCompare.js';
import { useShardData } from './hooks/useShardData.js';
import { useCollectionsState } from './hooks/useCollectionsState.js';
import { useNearbyGps } from './hooks/useNearbyGps.js';

export default function App() {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedSubcategory, setSelectedSubcategory] = useState('all');
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [selectedCuisine, setSelectedCuisine] = useState('all');
  const [selectedRegion, setSelectedRegion] = useState('全部地區');
  const [selectedPrefecture, setSelectedPrefecture] = useState('全部都道府縣');
  const [walkFilter, setWalkFilter] = useState('all');
  const [selectedFeatures, setSelectedFeatures] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStation, setSelectedStation] = useState(null);
  const [externalPin, setExternalPin] = useState(null);
  const [externalPins, setExternalPins] = useState([]);
  const [sidebarExternalResults, setSidebarExternalResults] = useState([]);
  const [isSidebarSearchingExternal, setIsSidebarSearchingExternal] = useState(false);
  const [sidebarExternalError, setSidebarExternalError] = useState('');
  const [selectedSpot, setSelectedSpot] = useState(null);
  const [taxiCardSpot, setTaxiCardSpot] = useState(null);
  const [embedPreview, setEmbedPreview] = useState(null);
  const [manualPinCoords, setManualPinCoords] = useState(null);
  const [hoveredSpotId, setHoveredSpotId] = useState(null);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [isRouteMode, setIsRouteMode] = useState(false);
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
  const [mobileDrawerSnap, setMobileDrawerSnap] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth <= 860 ? 'peek' : 'full';
    }
    return 'full';
  });
  const isMobileDrawerPeek = mobileDrawerSnap === 'peek';
  const [isDesktopSidebarCollapsed, setIsDesktopSidebarCollapsed] = useState(false);
  const [isFiltersExpanded, setIsFiltersExpanded] = useState(true);
  const [sortMode, setSortMode] = useState('center');
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [gpsLocationState, setGpsLocationState] = useState(null);
  const [gpsRadiusState, setGpsRadiusState] = useState(1000);
  const [hasUserInteracted, setHasUserInteracted] = useState(false);
  const [mapViewport, setMapViewport] = useState(null);
  const [syncWithMapBounds, setSyncWithMapBounds] = useState(true);
  const [toastMessage, setToastMessage] = useState('');
  const [copiedAddress, setCopiedAddress] = useState(false);

  const cardListRef = useRef(null);
  const mapControlsRef = useRef(null);
  const toastTimerRef = useRef(null);
  const touchStartYRef = useRef(null);
  const hasAppliedUrlParamsRef = useRef(false);

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage('');
    }, 2600);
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
    handleToggleFavorite,
    handleToggleVisited,
    handleOptimizeRoute,
    handleImportSharedPreview,
    handleCloseSharedPreview,
    handleImportJson,
    handleUpdateNote,
    handleUpdateCustomUrl,
    handleReorderSpot,
    handleAddManualPin
  } = useCollectionsState(showToast);

  // Derived active selected spot (always reflects latest customSpots edits)
  const activeSelectedSpot = useMemo(() => {
    if (!selectedSpot) return null;
    return (
      collectionsState.customSpots?.[selectedSpot.id] ||
      sharedPreview?.customSpots?.[selectedSpot.id] ||
      selectedSpot
    );
  }, [selectedSpot, collectionsState.customSpots, sharedPreview]);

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
    searchQuery,
    selectedStation,
    externalPin,
    externalPins.length,
    showFavoritesOnly,
    sharedPreview
  ]);

  // Reset pagination cleanly when filter scope changes (avoids set-state-in-effect)
  const filterScopeKey = `${selectedCategory}|${selectedSubcategory}|${selectedBrand}|${selectedCuisine}|${selectedRegion}|${selectedPrefecture}|${walkFilter}|${selectedFeatures.join(',')}|${searchQuery}|${showFavoritesOnly}|${selectedStation?.name || ''}|${externalPin?.id || ''}|${Math.round((mapViewport?.center?.lat || 0) * 100)}|${Math.round((mapViewport?.center?.lng || 0) * 100)}`;
  const [limitState, setLimitState] = useState({ key: filterScopeKey, limit: 100 });
  const visibleLimit = limitState.key === filterScopeKey ? limitState.limit : 100;

  // Placeholder states needed before useShardData/useNearbyGps wiring
  const [gpsActive, setGpsActive] = useState(false);
  const hasActiveFilter = activeFilterCount > 0 || gpsActive || Boolean(selectedSpot);
  const isExploreMode = !hasActiveFilter && !hasUserInteracted;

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
    isNearbyMode: gpsActive,
    userLocation: gpsLocationState,
    nearbyRadius: gpsRadiusState,
    selectedRegion,
    selectedPrefecture,
    selectedStation,
    syncWithMapBounds,
    showFavoritesOnly,
    mapViewport,
    showToast
  });

  const {
    userLocation,
    isNearbyMode,
    setIsNearbyMode,
    nearbyRadius,
    setNearbyRadius,
    isLocatingNearby,
    toggleNearby
  } = useNearbyGps({
    ensureShardsLoaded,
    mapControlsRef,
    showToast,
    onEnterNearby: () => {
      setGpsActive(true);
      setSelectedStation(null);
      setExternalPin(null);
      setExternalPins([]);
      setShowFavoritesOnly(false);
      setIsRouteMode(false);
      setSelectedRegion('全部地區');
      setSelectedPrefecture('全部都道府縣');
      setHasUserInteracted(true);
      if (typeof window !== 'undefined' && window.innerWidth <= 860) {
        setMobileDrawerSnap('half');
      }
    },
    onExitNearby: () => {
      setGpsActive(false);
      if (activeFilterCount === 0) {
        setSelectedSpot(null);
        setHasUserInteracted(false);
      }
    }
  });

  useEffect(() => {
    setGpsLocationState(userLocation);
  }, [userLocation]);

  useEffect(() => {
    setGpsRadiusState(nearbyRadius);
  }, [nearbyRadius]);

  // Ensure nearby shards load when nearbyRadius increases
  useEffect(() => {
    if (!isNearbyMode || !userLocation) return;
    const needed = getShardsForViewport(getViewportForPoint(userLocation.lat, userLocation.lng, nearbyRadius));
    ensureShardsLoaded(needed);
  }, [isNearbyMode, userLocation, nearbyRadius, ensureShardsLoaded]);

  // Apply theme to document element
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('japan_guide_theme', theme);
    } catch {
      // Ignore storage restrictions
    }
  }, [theme]);

  // Parse #share=... URL hash
  useEffect(() => {
    const parseShareHash = async () => {
      const hash = window.location.hash || '';
      if (!hash.startsWith('#share=')) return;
      const token = hash.slice('#share='.length);
      const decoded = await decodeSharedCollection(token);
      if (!decoded) {
        showToast('分享連結格式無效或已損毀');
        return;
      }
      setSharedPreview(decoded);
      setShowFavoritesOnly(false);
      setIsRouteMode(false);
      setHasUserInteracted(true);
      setSyncWithMapBounds(false);

      const targetShards = decoded.shards.length > 0
        ? decoded.shards
        : await resolveShardsForSpotIds(decoded.spotIds);
      const merged = await ensureShardsLoaded(targetShards);
      const sharedCustomList = Object.values(decoded.customSpots || {});
      const matched = [
        ...merged.filter((s) => decoded.spotIds.includes(s.id)),
        ...sharedCustomList.filter((s) => decoded.spotIds.includes(s.id))
      ];
      if (matched.length > 0) {
        mapControlsRef.current?.fitSpotsBounds?.(matched);
      }
      showToast(`已載入旅伴分享清單「${decoded.name}」(${decoded.spotIds.length} 處)`);
    };

    parseShareHash();
    window.addEventListener('hashchange', parseShareHash);
    return () => window.removeEventListener('hashchange', parseShareHash);
  }, [ensureShardsLoaded, resolveShardsForSpotIds, showToast, setSharedPreview]);

  // Restore URL query params once stations are loaded (#share= takes precedence)
  useEffect(() => {
    if (hasAppliedUrlParamsRef.current || stations.length === 0) return;
    hasAppliedUrlParamsRef.current = true;

    const urlState = parseFilterUrlParams(window.location.search, window.location.hash);
    if (!urlState) return;

    Promise.resolve().then(() => {
      if (urlState.category) setSelectedCategory(urlState.category);
      if (urlState.subcategory) setSelectedSubcategory(urlState.subcategory);
      if (urlState.brand) setSelectedBrand(urlState.brand);
      if (urlState.cuisine) setSelectedCuisine(urlState.cuisine);
      if (urlState.region) {
        setSelectedRegion(urlState.region);
      } else if (urlState.prefecture) {
        const inferred = normalizeRegion('', urlState.prefecture);
        if (inferred && inferred !== '其他') setSelectedRegion(inferred);
      }
      if (urlState.prefecture) setSelectedPrefecture(urlState.prefecture);
      if (urlState.walkFilter) setWalkFilter(urlState.walkFilter);
      if (urlState.searchQuery) setSearchQuery(urlState.searchQuery);

      if (urlState.station) {
        const found =
          stations.find((s) => s.name === urlState.station) ||
          AIRPORTS_DATA.find((a) => a.name === urlState.station || a.code === urlState.station);
        if (found) setSelectedStation(found);
      }

      if (urlState.spotId) {
        const customMatch = collectionsState.customSpots?.[urlState.spotId];
        if (customMatch) {
          setSelectedSpot(customMatch);
          if (customMatch.lat && customMatch.lng) {
            mapControlsRef.current?.flyTo?.(customMatch.lat, customMatch.lng, 16);
          }
        } else {
          ensureSearchLiteLoaded().then(async (lite) => {
            const target = lite?.find((s) => s.id === urlState.spotId);
            if (!target) {
              showToast('找不到指定的地標，可能已下架或連結有誤');
              return;
            }
            const shardId = target.shard || getShardIdForSpot(target);
            const merged = await ensureShardsLoaded([shardId]);
            const fullSpot = merged.find((s) => s.id === urlState.spotId) || target;
            setSelectedSpot(fullSpot);
            if (fullSpot.lat && fullSpot.lng) {
              mapControlsRef.current?.flyTo?.(fullSpot.lat, fullSpot.lng, 16);
            }
          });
        }
      } else if (!urlState.station && urlState.searchQuery) {
        ensureSearchLiteLoaded().then(async (lite) => {
          if (!lite || lite.length === 0) return;
          const matches = lite.filter((s) => matchesSpotQuery(s, urlState.searchQuery));
          if (matches.length > 0) {
            const targetShards = [...new Set(matches.map((s) => s.shard || getShardIdForSpot(s)))];
            const merged = await ensureShardsLoaded(targetShards);
            const fullMatches = merged.filter((s) => matchesSpotQuery(s, urlState.searchQuery));
            mapControlsRef.current?.fitSpotsBounds?.(fullMatches.length > 0 ? fullMatches : matches);
          }
        });
      } else if (!urlState.station && urlState.prefecture && PREFECTURE_CENTERS[urlState.prefecture]) {
        const c = PREFECTURE_CENTERS[urlState.prefecture];
        mapControlsRef.current?.flyTo?.(c[0], c[1], c[2]);
      } else if (!urlState.station && urlState.region && REGION_CENTERS[urlState.region]) {
        const c = REGION_CENTERS[urlState.region];
        mapControlsRef.current?.flyTo?.(c[0], c[1], c[2]);
      }
      setHasUserInteracted(true);
    });
  }, [stations, ensureSearchLiteLoaded, ensureShardsLoaded, showToast, collectionsState.customSpots]);

  // Sync filter state back to URL query bar via replaceState
  useEffect(() => {
    if (!hasAppliedUrlParamsRef.current) return;
    if (sharedPreview || window.location.hash.startsWith('#share=')) return;

    const nextSearch = buildFilterUrlSearch({
      selectedCategory,
      selectedSubcategory,
      selectedBrand,
      selectedCuisine,
      selectedRegion,
      selectedPrefecture,
      walkFilter,
      selectedStation,
      searchQuery,
      selectedSpotId: selectedSpot && !selectedSpot.isExternal ? selectedSpot.id : ''
    });
    if (nextSearch !== window.location.search) {
      window.history.replaceState(null, '', `${window.location.pathname}${nextSearch}${window.location.hash}`);
    }
  }, [
    sharedPreview,
    selectedCategory,
    selectedSubcategory,
    selectedBrand,
    selectedCuisine,
    selectedRegion,
    selectedPrefecture,
    walkFilter,
    selectedStation,
    searchQuery,
    selectedSpot
  ]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (taxiCardSpot || embedPreview || manualPinCoords || isCollectionsModalOpen || isCompareModalOpen) return;
      if (selectedSpot) {
        if (selectedSpot.isExternal) setExternalPin(null);
        setSelectedSpot(null);
      } else if (externalPin) {
        setExternalPin(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedSpot, externalPin, taxiCardSpot, embedPreview, manualPinCoords, isCollectionsModalOpen, isCompareModalOpen]);

  useEffect(() => {
    mapControlsRef.current?.invalidateSize?.();
  }, [isDesktopSidebarCollapsed]);

  const copyTimerRef = useRef(null);
  const searchRequestIdRef = useRef(0);

  const handleCopyAddress = useCallback((address) => {
    if (!address) return;
    navigator.clipboard?.writeText(address).then(() => {
      setCopiedAddress(true);
      showToast('已複製地址至剪貼簿');
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedAddress(false), 1800);
    }).catch(() => {
      showToast('無法複製地址，請手動選取');
    });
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
      navigator.clipboard.writeText(gmapsUrl).then(() => {
        showToast(`已複製「${spot.name}」Google Maps 座標連結`);
      }).catch(() => {
        showToast('無法複製連結，請手動複製網址列');
      });
      return;
    }
    const url = `${window.location.origin}${window.location.pathname}?spot=${encodeURIComponent(spot.id)}`;
    navigator.clipboard.writeText(url).then(() => {
      showToast(`已複製「${spot.name}」直達分享連結`);
    }).catch(() => {
      showToast('無法複製連結，請手動複製網址列');
    });
  }, [showToast]);

  const totalSpotsCount = metaIndex?.totalSpots ?? spots.length;

  const categoryCounts = useMemo(() => {
    if (metaIndex?.categoryCounts) return metaIndex.categoryCounts;
    const counts = { all: spots.length };
    spots.forEach((s) => { counts[s.category] = (counts[s.category] || 0) + 1; });
    return counts;
  }, [metaIndex, spots]);

  const subcategoryCounts = useMemo(() => {
    if (metaIndex?.subcategoryCountsByCategory) {
      return metaIndex.subcategoryCountsByCategory[selectedCategory] || {};
    }
    const counts = {};
    spots.forEach((s) => {
      if (s.subcategory && (selectedCategory === 'all' || s.category === selectedCategory)) {
        counts[s.subcategory] = (counts[s.subcategory] || 0) + 1;
      }
    });
    return counts;
  }, [metaIndex, spots, selectedCategory]);

  const brandCounts = useMemo(() => {
    if (metaIndex?.brandCountsByScope) {
      return metaIndex.brandCountsByScope[`${selectedCategory}::${selectedSubcategory}`] || {};
    }
    const counts = {};
    spots.forEach((s) => {
      if (s.brand && (selectedCategory === 'all' || s.category === selectedCategory) && (selectedSubcategory === 'all' || s.subcategory === selectedSubcategory)) {
        counts[s.brand] = (counts[s.brand] || 0) + 1;
      }
    });
    return counts;
  }, [metaIndex, spots, selectedCategory, selectedSubcategory]);

  const cuisineCounts = useMemo(() => {
    if (metaIndex?.cuisineCountsByScope) {
      return metaIndex.cuisineCountsByScope[`${selectedCategory}::${selectedSubcategory}`] || {};
    }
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

  const routeOrderIndexMap = useMemo(() => {
    const map = new Map();
    (activeGroup?.spotIds || []).forEach((id, idx) => map.set(id, idx));
    return map;
  }, [activeGroup]);

  const isExternalPinsOnlyMode =
    externalPins.length > 0 &&
    !externalPin &&
    !searchQuery.trim() &&
    selectedCategory === 'all' &&
    selectedSubcategory === 'all' &&
    selectedBrand === 'all' &&
    selectedCuisine === 'all' &&
    selectedRegion === '全部地區' &&
    selectedPrefecture === '全部都道府縣' &&
    walkFilter === 'all' &&
    selectedFeatures.length === 0 &&
    !selectedStation &&
    !isNearbyMode &&
    !showFavoritesOnly &&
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

  const filteredSpots = useMemo(() => {
    if (isExternalPinsOnlyMode) return [];
    return combinedSpots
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
        if (sharedSpotSet && !sharedSpotSet.has(spot.id)) return false;
        if (showFavoritesOnly && !activeGroupSpotSet.has(spot.id)) return false;
        if (searchQuery.trim() && !matchesSpotQuery(spot, searchQuery)) return false;
        if (selectedCategory !== 'all' && spot.category !== selectedCategory) return false;
        if (selectedSubcategory !== 'all' && spot.subcategory !== selectedSubcategory) return false;
        if (selectedBrand !== 'all' && !isBrandMatch(spot.brand, selectedBrand)) return false;
        if (selectedCuisine !== 'all' && spot.cuisine !== selectedCuisine) return false;
        if (selectedRegion !== '全部地區' && normalizeRegion(spot.region, spot.prefecture) !== selectedRegion) return false;
        if (selectedPrefecture !== '全部都道府縣' && normalizePrefecture(spot.prefecture, spot.address, spot.name) !== selectedPrefecture) return false;
        if (walkFilter !== 'all' && spot.walkMinutes > parseInt(walkFilter, 10)) return false;
        if (selectedFeatures.length > 0 && !spotMatchesFeatures(spot, selectedFeatures)) return false;
        if (isNearbyMode && userLocation && spot.distanceToUser > nearbyRadius) return false;
        if (isExternalPinRadiusMode && spot.distanceToExternal > 1000) return false;
        return true;
      })
      .sort((a, b) => {
        // v0.4.0: 路線模式開啟時，嚴格保留使用者調整後的 activeGroup.spotIds 順序
        if (isRouteMode && showFavoritesOnly) {
          return (routeOrderIndexMap.get(a.id) ?? 9999) - (routeOrderIndexMap.get(b.id) ?? 9999);
        }
        if (isNearbyMode && userLocation) return a.distanceToUser - b.distanceToUser;
        if (isExternalPinRadiusMode) return a.distanceToExternal - b.distanceToExternal;
        if (selectedStation) return a.currentDistance - b.currentDistance;
        return (a.walkMinutes || 5) - (b.walkMinutes || 5);
      });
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
    isNearbyMode,
    userLocation,
    nearbyRadius,
    selectedStation
  ]);

  const inBoundsSpots = useMemo(() => {
    if (!syncWithMapBounds || !mapViewport || isNearbyMode || sharedPreview || (isRouteMode && showFavoritesOnly)) {
      return filteredSpots;
    }
    const { north, south, east, west } = mapViewport;
    return filteredSpots
      .filter((spot) => {
        if (!spot.lat || !spot.lng) return false;
        if (spot.lat < south || spot.lat > north) return false;
        return west <= east ? spot.lng >= west && spot.lng <= east : spot.lng >= west || spot.lng <= east;
      })
      .map((spot) => {
        let distCenter = Infinity;
        if (mapViewport.center && spot.lat && spot.lng) {
          distCenter = calculateDistance(mapViewport.center.lat, mapViewport.center.lng, spot.lat, spot.lng);
        }
        return { ...spot, distanceToCenter: distCenter };
      })
      .sort((a, b) => {
        if (isExternalPinRadiusMode) return a.distanceToExternal - b.distanceToExternal;
        if (selectedStation && sortMode === 'station') return a.currentDistance - b.currentDistance;
        if (sortMode === 'center' && mapViewport.center && a.distanceToCenter !== b.distanceToCenter) {
          return a.distanceToCenter - b.distanceToCenter;
        }
        return (a.walkMinutes || 5) - (b.walkMinutes || 5);
      });
  }, [filteredSpots, syncWithMapBounds, mapViewport, isNearbyMode, sharedPreview, isRouteMode, showFavoritesOnly, isExternalPinRadiusMode, selectedStation, sortMode]);

  const activeRouteSpots = useMemo(() => {
    if (!isRouteMode || !showFavoritesOnly || sharedPreview) return [];
    return filteredSpots;
  }, [isRouteMode, showFavoritesOnly, sharedPreview, filteredSpots]);

  const multiStopRouteData = useMemo(
    () => (activeRouteSpots.length >= 2 ? buildMultiStopWalkingRouteUrl(activeRouteSpots) : null),
    [activeRouteSpots]
  );

  const visibleSpots = useMemo(() => {
    if (isRouteMode && showFavoritesOnly) return inBoundsSpots;
    return inBoundsSpots.slice(0, visibleLimit);
  }, [inBoundsSpots, visibleLimit, isRouteMode, showFavoritesOnly]);

  const compareIdSet = useMemo(() => new Set(compareHotels.map((h) => h.id)), [compareHotels]);

  const handleToggleCompareHotel = useCallback((hotel) => {
    if (!hotel?.id) return;
    setCompareHotels((prev) => {
      if (prev.some((h) => h.id === hotel.id)) {
        return prev.filter((h) => h.id !== hotel.id);
      }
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
    // 針對每間候選飯店載入 500m 涵蓋的所有相鄰分片，確保跨縣市邊界統計零遺漏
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
  }, []);

  const handleSearchSelectSpot = useCallback(async (spot) => {
    if (!spot) return;
    setShowFavoritesOnly(false);
    setIsRouteMode(false);
    setSearchQuery('');
    setSidebarExternalResults([]);
    setSidebarExternalError('');
    setSelectedCategory('all');
    setSelectedSubcategory('all');
    setSelectedBrand('all');
    setSelectedRegion('全部地區');
    setSelectedPrefecture('全部都道府縣');
    setWalkFilter('all');
    setSelectedStation(null);
    setExternalPin(null);
    setExternalPins([]);
    setHasUserInteracted(true);

    if (spot.lat && spot.lng) {
      mapControlsRef.current?.flyTo?.(spot.lat, spot.lng, 16);
    }

    const shardId = spot.shard || getShardIdForSpot(spot);
    const merged = await ensureShardsLoaded([shardId]);
    setSelectedSpot(merged.find((s) => s.id === spot.id) || spot);
  }, [ensureShardsLoaded]);

  const handleSelectExternalSpot = useCallback(async (place) => {
    if (!place || typeof place.lat !== 'number' || typeof place.lng !== 'number') return;
    setSelectedStation(null);
    setIsNearbyMode(false);
    setGpsActive(false);
    setShowFavoritesOnly(false);
    setIsRouteMode(false);
    setSearchQuery('');
    setSidebarExternalResults([]);
    setSidebarExternalError('');
    setSelectedCategory('all');
    setSelectedSubcategory('all');
    setSelectedBrand('all');
    setSelectedRegion('全部地區');
    setSelectedPrefecture('全部都道府縣');
    setWalkFilter('all');
    setSelectedFeatures([]);
    setExternalPin(place);
    setSelectedSpot({ ...place });
    setHasUserInteracted(true);

    mapControlsRef.current?.flyTo?.(place.lat, place.lng, 15);
    await ensureShardsLoaded([place.shard || getShardIdForSpot(place)]);
    showToast(`已定位「${place.name}」，可探索周邊 500m / 1km 收錄地標`);
  }, [ensureShardsLoaded, setIsNearbyMode, showToast]);

  const handleShowAllExternalSpots = useCallback(async (places, queryText = '') => {
    if (!Array.isArray(places) || places.length === 0) return;
    const trimmed = typeof queryText === 'string' ? queryText.trim() : '';
    setSelectedStation(null);
    setIsNearbyMode(false);
    setGpsActive(false);
    setShowFavoritesOnly(false);
    setIsRouteMode(false);
    setSelectedCategory('all');
    setSelectedSubcategory('all');
    setSelectedBrand('all');
    setSelectedRegion('全部地區');
    setSelectedPrefecture('全部都道府縣');
    setWalkFilter('all');
    setSelectedFeatures([]);
    if (trimmed) setSearchQuery(trimmed);
    setExternalPin(null);
    setExternalPins(places);
    setSelectedSpot(null);
    setHasUserInteracted(true);

    mapControlsRef.current?.fitSpotsBounds?.(places);
    const targetShards = [...new Set(places.map((p) => p.shard || getShardIdForSpot(p)))];
    await ensureShardsLoaded(targetShards);
    showToast(`已在地圖同時標出 ${places.length} 處地點，點擊任一紫色圖釘查看詳情`);
  }, [ensureShardsLoaded, setIsNearbyMode, showToast]);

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
  }, []);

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
  }, []);

  const handleSelectRegionAndFly = useCallback((reg) => {
    setSelectedRegion(reg);
    setSelectedPrefecture('全部都道府縣');
    if (reg !== '全部地區') {
      setSelectedStation(null);
      setHasUserInteracted(true);
      const center = REGION_CENTERS[reg];
      if (center) mapControlsRef.current?.flyTo?.(center[0], center[1], center[2]);
    }
  }, []);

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
  }, []);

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
      const targetShards = [...new Set(liteMatches.map((s) => s.shard || getShardIdForSpot(s)))];
      const merged = await ensureShardsLoaded(targetShards);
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
        if (reqId === searchRequestIdRef.current) {
          setIsSidebarSearchingExternal(false);
        }
      }
    }
  }, [spots, mapViewport, ensureSearchLiteLoaded, ensureShardsLoaded, showToast]);

  const handleQuickCategoryToggle = useCallback((catId) => {
    const isDeselecting = selectedCategory === catId && !showFavoritesOnly;
    if (isDeselecting) {
      setSelectedCategory('all');
      setSelectedSubcategory('all');
      setSelectedBrand('all');
      setSelectedFeatures([]);
      setSelectedSpot(null);
      const hasOtherFilter =
        selectedRegion !== '全部地區' ||
        selectedPrefecture !== '全部都道府縣' ||
        walkFilter !== 'all' ||
        Boolean(searchQuery.trim()) ||
        Boolean(selectedStation) ||
        isNearbyMode;
      if (!hasOtherFilter) setHasUserInteracted(false);
      return;
    }
    setShowFavoritesOnly(false);
    setIsRouteMode(false);
    setSelectedCategory(catId);
    setSelectedSubcategory('all');
    setSelectedBrand('all');
    setSelectedFeatures([]);
    setHasUserInteracted(true);
  }, [selectedCategory, showFavoritesOnly, selectedRegion, selectedPrefecture, walkFilter, searchQuery, selectedStation, isNearbyMode]);

  const handleToggleFavoritesOnly = useCallback(async () => {
    const next = !showFavoritesOnly;
    setShowFavoritesOnly(next);
    if (next) {
      setSharedPreview(null);
      setHasUserInteracted(true);
      setSyncWithMapBounds(false);
      const idsToLoad = activeGroup?.spotIds || [];
      if (idsToLoad.length === 0) {
        showToast(`「${activeGroup?.name || '我的收藏'}」尚無地標，點擊卡片上的愛心即可加入`);
        return;
      }
      const targetShards = await resolveShardsForSpotIds(idsToLoad);
      const merged = await ensureShardsLoaded(targetShards);
      const savedCustomList = Object.values(collectionsState.customSpots || {});
      const favSpots = [
        ...merged.filter((s) => activeGroupSpotSet.has(s.id)),
        ...savedCustomList.filter((s) => activeGroupSpotSet.has(s.id))
      ];
      if (favSpots.length > 0) mapControlsRef.current?.fitSpotsBounds?.(favSpots);
    } else {
      setIsRouteMode(false);
      const hasOtherFilter =
        selectedCategory !== 'all' ||
        selectedSubcategory !== 'all' ||
        selectedBrand !== 'all' ||
        selectedCuisine !== 'all' ||
        selectedRegion !== '全部地區' ||
        selectedPrefecture !== '全部都道府縣' ||
        walkFilter !== 'all' ||
        Boolean(searchQuery.trim()) ||
        Boolean(selectedStation) ||
        isNearbyMode;
      if (!hasOtherFilter) {
        setSelectedSpot(null);
        setHasUserInteracted(false);
      }
    }
  }, [
    showFavoritesOnly,
    activeGroup,
    activeGroupSpotSet,
    collectionsState.customSpots,
    resolveShardsForSpotIds,
    ensureShardsLoaded,
    setSharedPreview,
    showToast,
    selectedCategory,
    selectedSubcategory,
    selectedBrand,
    selectedCuisine,
    selectedRegion,
    selectedPrefecture,
    walkFilter,
    searchQuery,
    selectedStation,
    isNearbyMode
  ]);

  const handleResetAllFilters = () => {
    setSelectedCategory('all');
    setSelectedSubcategory('all');
    setSelectedBrand('all');
    setSelectedCuisine('all');
    setSelectedRegion('全部地區');
    setSelectedPrefecture('全部都道府縣');
    setWalkFilter('all');
    setSelectedFeatures([]);
    setSearchQuery('');
    setShowFavoritesOnly(false);
    setIsRouteMode(false);
    setIsNearbyMode(false);
    setGpsActive(false);
    setSelectedStation(null);
    setExternalPin(null);
    setExternalPins([]);
    setSidebarExternalResults([]);
    setSidebarExternalError('');
    setSelectedSpot(null);
    setHoveredSpotId(null);
    setLimitState({ key: filterScopeKey, limit: 100 });
    setHasUserInteracted(false);
  };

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
      />

      <div className="main-content">
        <aside
          className={`sidebar snap-${mobileDrawerSnap} ${isMobileDrawerPeek ? 'collapsed' : ''} ${
            isDesktopSidebarCollapsed ? 'desktop-collapsed' : ''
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
            <>
              <div className="sidebar-header">
                <div className="results-top-bar">
                  <button type="button" onClick={handleResetAllFilters} className="back-explore-btn">
                    <ChevronLeft size={16} />
                    <span>探索首頁</span>
                  </button>

                  <div className="results-top-actions">
                    <button
                      type="button"
                      className={`filter-collapse-btn ${isFiltersExpanded ? 'active' : ''}`}
                      onClick={() => setIsFiltersExpanded((prev) => !prev)}
                      title={isFiltersExpanded ? '收合篩選條件，騰出更多清單空間' : '展開篩選條件'}
                    >
                      <SlidersHorizontal size={13} />
                      <span>{isFiltersExpanded ? '收合篩選' : '篩選條件'}</span>
                      {activeFilterCount > 0 && <span className="filter-count-dot">{activeFilterCount}</span>}
                    </button>
                  </div>
                </div>

                {isFiltersExpanded && (
                  <div className="sidebar-filters-body">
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
                        if (b !== 'all' && typeof window !== 'undefined' && window.innerWidth <= 860) {
                          setIsFiltersExpanded(false);
                        }
                      }}
                      brandCounts={brandCounts}
                      currentCuisine={selectedCuisine}
                      onSelectCuisine={(cu) => {
                        setSelectedCuisine(cu);
                        setHasUserInteracted(true);
                        if (cu !== 'all' && typeof window !== 'undefined' && window.innerWidth <= 860) {
                          setIsFiltersExpanded(false);
                        }
                      }}
                      cuisineCounts={cuisineCounts}
                    />

                    <RegionHierarchyFilter
                      selectedRegion={selectedRegion}
                      selectedPrefecture={selectedPrefecture}
                      walkFilter={walkFilter}
                      onSelectRegion={handleSelectRegionAndFly}
                      onSelectPrefecture={(pref) => handleSelectPrefectureAndFly(pref, selectedRegion)}
                      onSelectWalkFilter={(w) => {
                        setWalkFilter(w);
                        if (w !== 'all') setHasUserInteracted(true);
                      }}
                    />

                    {getContextualFeatureDefs(selectedCategory).length > 0 && (
                      <div className="contextual-features-row" role="group" aria-label="旅途實用標籤快篩">
                        {getContextualFeatureDefs(selectedCategory).map((feat) => {
                          const isActive = selectedFeatures.includes(feat.id);
                          return (
                            <button
                              key={feat.id}
                              type="button"
                              className={`feature-chip-btn ${isActive ? 'active' : ''}`}
                              onClick={() => {
                                setSelectedFeatures((prev) =>
                                  prev.includes(feat.id) ? prev.filter((id) => id !== feat.id) : [...prev, feat.id]
                                );
                                setHasUserInteracted(true);
                              }}
                            >
                              {feat.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {sharedPreview && (
                  <div className="shared-preview-banner">
                    <div className="shared-preview-top">
                      <span className="shared-preview-title">
                        <Share2 size={14} />
                        <span>旅伴分享：{sharedPreview.name} ({sharedPreview.spotIds.length} 處)</span>
                      </span>
                      <button
                        type="button"
                        className="banner-reset-btn"
                        onClick={() => handleCloseSharedPreview(() => setHasUserInteracted(false))}
                      >
                        結束預覽
                      </button>
                    </div>
                    <button
                      type="button"
                      className="btn-action btn-primary shared-import-btn"
                      onClick={() => handleImportSharedPreview(() => setShowFavoritesOnly(true))}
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
                        onClick={() => setIsCollectionsModalOpen(true)}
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
                          onClick={async () => {
                            setCollectionsState((prev) => ({ ...prev, activeGroupId: g.id }));
                            if (g.spotIds.length < 2) setIsRouteMode(false);
                            if (g.spotIds.length > 0) {
                              const shards = await resolveShardsForSpotIds(g.spotIds);
                              const merged = await ensureShardsLoaded(shards);
                              const set = new Set(g.spotIds);
                              const savedCustomList = Object.values(collectionsState.customSpots || {});
                              const grpSpots = [
                                ...merged.filter((s) => set.has(s.id)),
                                ...savedCustomList.filter((s) => set.has(s.id))
                              ];
                              if (grpSpots.length > 0) mapControlsRef.current?.fitSpotsBounds?.(grpSpots);
                            }
                          }}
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
                          onClick={() => setIsRouteMode((prev) => !prev)}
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
                                handleOptimizeRoute(map, selectedStation);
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
                      <button type="button" className="banner-reset-btn" onClick={toggleNearby}>
                        關閉
                      </button>
                    </div>
                    <div className="nearby-radius-pills">
                      {NEARBY_RADIUS_OPTIONS.map((opt) => (
                        <button
                          key={opt.meters}
                          type="button"
                          className={`nearby-radius-pill ${nearbyRadius === opt.meters ? 'active' : ''}`}
                          onClick={() => setNearbyRadius(opt.meters)}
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
                      <button type="button" className="banner-reset-btn" onClick={() => setSelectedStation(null)}>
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
                    <button
                      type="button"
                      className="banner-reset-btn"
                      onClick={() => {
                        setExternalPins([]);
                        setExternalPin(null);
                        if (activeSelectedSpot?.isExternal) setSelectedSpot(null);
                        if (filteredSpots.length === 0 && searchQuery.trim()) {
                          setSearchQuery('');
                          if (activeFilterCount <= 2) setHasUserInteracted(false);
                        }
                      }}
                    >
                      解除
                    </button>
                  </div>
                )}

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
                  onToggleFavoritesOnly={handleToggleFavoritesOnly}
                  onClearSearchQuery={() => {
                    setSearchQuery('');
                    if (activeFilterCount <= 1) { setSelectedSpot(null); setHasUserInteracted(false); }
                  }}
                  onClearCategory={() => {
                    const removing = 1 + (selectedSubcategory !== 'all' ? 1 : 0) + (selectedBrand !== 'all' ? 1 : 0) + (selectedCuisine !== 'all' ? 1 : 0);
                    setSelectedCategory('all');
                    setSelectedSubcategory('all');
                    setSelectedBrand('all');
                    setSelectedCuisine('all');
                    if (activeFilterCount <= removing) { setSelectedSpot(null); setHasUserInteracted(false); }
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
                />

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
                    {!isNearbyMode && !(isRouteMode && showFavoritesOnly) && (
                      <button
                        type="button"
                        onClick={() => setSortMode((prev) => (prev === 'center' ? 'station' : 'center'))}
                        className="sort-mode-toggle-btn"
                        title={sortMode === 'center' ? '目前依地圖中心距離排序，點擊改為依車站距離排序' : '目前依車站步行距離排序，點擊改為依畫面中心排序'}
                      >
                        <span>{sortMode === 'center' ? '⌖ 畫面中心近' : '🚉 車站近'}</span>
                      </button>
                    )}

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
                      <button type="button" onClick={handleResetAllFilters} className="reset-inline-btn">
                        <RefreshCw size={12} />
                        <span>重設</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <SpotInspector
                key={activeSelectedSpot?.id || 'none'}
                spot={activeSelectedSpot}
                selectedStation={selectedStation}
                activeGroup={activeGroup}
                sharedPreview={sharedPreview}
                isFavorited={Boolean(activeSelectedSpot && favoriteSet.has(activeSelectedSpot.id))}
                isInActiveGroup={Boolean(activeSelectedSpot && activeGroupSpotSet.has(activeSelectedSpot.id))}
                isVisited={Boolean(activeSelectedSpot && visitedSet.has(activeSelectedSpot.id))}
                copiedAddress={copiedAddress}
                onToggleFavorite={handleToggleFavorite}
                onToggleVisited={handleToggleVisited}
                onShareSpot={handleShareSpot}
                onClose={() => {
                  if (activeSelectedSpot?.isExternal) setExternalPin(null);
                  setSelectedSpot(null);
                }}
                onCopyAddress={handleCopyAddress}
                onUpdateNote={handleUpdateNote}
                onUpdateCustomUrl={handleUpdateCustomUrl}
                onOpenTaxiCard={(sp) => setTaxiCardSpot(sp)}
                onOpenEmbedPreview={(sp, mode) => setEmbedPreview({ spot: sp, mode: mode || 'streetview' })}
                isCompared={Boolean(activeSelectedSpot && compareIdSet.has(activeSelectedSpot.id))}
                onToggleCompare={handleToggleCompareHotel}
              />

              <div
                className="cards-scroll-container"
                ref={cardListRef}
                onScroll={(e) => {
                  const top = e.currentTarget.scrollTop;
                  setShowScrollTop(top > 400);
                }}
              >
                {externalPins.length > 0 && inBoundsSpots.length === 0 && !externalPin ? (
                  <div className="empty-state-external-list">
                    {externalPins.map((place, idx) => (
                      <button
                        key={place.id}
                        type="button"
                        className="empty-state-external-item"
                        onClick={() => handleSelectExternalSpot(place)}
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
                    isSidebarSearchingExternal={isSidebarSearchingExternal}
                    sidebarExternalResults={sidebarExternalResults}
                    sidebarExternalError={sidebarExternalError}
                    onFitFilteredBounds={() => mapControlsRef.current?.fitSpotsBounds?.(filteredSpots)}
                    onDisableBoundsSync={() => setSyncWithMapBounds(false)}
                    onSelectExternalSpot={handleSelectExternalSpot}
                    onShowAllExternalSpots={handleShowAllExternalSpots}
                    onRetryExternalSearch={handleSubmitKeywordSearch}
                    onClearSearchQuery={() => setSearchQuery('')}
                    onResetWalkFilter={() => setWalkFilter('all')}
                    onResetPrefecture={() => {
                      setSelectedRegion('全部地區');
                      setSelectedPrefecture('全部都道府縣');
                    }}
                    onResetBrand={() => setSelectedBrand('all')}
                    onResetCuisine={() => setSelectedCuisine('all')}
                    onClearStation={() => setSelectedStation(null)}
                    onResetAllFilters={handleResetAllFilters}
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
                          legInfo = { distText: formatDistanceWalk(distM).split('·')[0].trim(), walkMins };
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
                            onSelect={handleSelectSpot}
                            onHover={setHoveredSpotId}
                            isFavorite={favoriteSet.has(spot.id)}
                            onToggleFavorite={handleToggleFavorite}
                            isVisited={visitedSet.has(spot.id)}
                            onToggleVisited={handleToggleVisited}
                            onShareSpot={handleShareSpot}
                            isCompared={compareIdSet.has(spot.id)}
                            onToggleCompare={handleToggleCompareHotel}
                            routeIndex={isRouteMode && showFavoritesOnly ? idx : null}
                            totalRouteCount={visibleSpots.length}
                            legInfo={legInfo}
                            onMoveRoute={handleReorderSpot}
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
              const hasOtherFilter =
                selectedCategory !== 'all' ||
                selectedSubcategory !== 'all' ||
                selectedBrand !== 'all' ||
                selectedRegion !== '全部地區' ||
                selectedPrefecture !== '全部都道府縣' ||
                walkFilter !== 'all' ||
                showFavoritesOnly ||
                isNearbyMode;
              if (!hasOtherFilter) {
                setSelectedSpot(null);
                setHasUserInteracted(false);
              }
            }}
            onQuickCategoryToggle={handleQuickCategoryToggle}
            onToggleFavoritesOnly={handleToggleFavoritesOnly}
          />

          <InteractiveMap
            spots={isExploreMode ? [] : filteredSpots}
            selectedSpot={selectedSpot}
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
            onViewportChange={(vp) => setMapViewport(vp)}
            onRequestNearby={toggleNearby}
            syncWithMapBounds={syncWithMapBounds}
            mapControlsRef={mapControlsRef}
            theme={theme}
            onNotify={showToast}
          />

          {(toastMessage || loadingShardText) && (
            <div className="map-toast" role="status" aria-live="polite">
              {loadingShardText || toastMessage}
            </div>
          )}

          {selectedSpot && isMobileDrawerPeek && (
            <div
              className="mobile-spot-preview-card"
              onClick={() => setMobileDrawerSnap('half')}
              role="button"
              tabIndex={0}
            >
              <div className="preview-card-inner">
                {selectedSpot.imageUrl ? (
                  <img
                    src={selectedSpot.imageUrl}
                    alt={selectedSpot.name}
                    className="preview-card-thumb"
                    onError={(e) => { e.target.style.display = 'none'; }}
                  />
                ) : (
                  <div className="preview-card-thumb preview-card-thumb-fallback" aria-hidden="true">
                    {selectedSpot.category === '米其林餐廳'
                      ? '🎖️'
                      : selectedSpot.category === 'Tabelog名店'
                        ? '🏆'
                        : selectedSpot.category === '美食餐廳'
                        ? '🍜'
                        : selectedSpot.category === '購物藥妝'
                          ? '🛍️'
                          : selectedSpot.category === '便利商店'
                            ? '🏪'
                            : selectedSpot.isCustom
                              ? '⭐'
                              : '🏨'}
                  </div>
                )}
                <div className="preview-card-info">
                  <div className="preview-card-tags">
                    <span className="preview-badge-brand">{selectedSpot.brand || selectedSpot.category}</span>
                    {selectedSpot.walkMinutes && (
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
                  href={buildWalkingNavUrl(selectedSpot, selectedStation)}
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
                    setSelectedSpot(null);
                  }}
                  aria-label="關閉預覽"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
          )}

          {!(selectedSpot && isMobileDrawerPeek) && (
            <div className="mobile-floating-controls">
              <button
                type="button"
                className="mobile-view-switch-btn"
                onClick={() => setMobileDrawerSnap((prev) => (prev === 'peek' ? 'half' : 'peek'))}
                aria-label={isMobileDrawerPeek ? '查看列表' : '查看地圖'}
              >
                {isMobileDrawerPeek ? (
                  <>
                    <List size={16} />
                    <span>查看列表 ({inBoundsSpots.length})</span>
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
        </div>
      </div>

      {/* Floating Hotel 500m Compare Tray */}
      {compareHotels.length > 0 && (
        <div className="floating-compare-tray" role="region" aria-label="飯店 PK 比較托盤">
          <span className="compare-tray-text">
            ⚖️ 已選 <strong>{compareHotels.length}</strong>/{MAX_COMPARE_HOTELS} 間飯店
          </span>
          <button
            type="button"
            className="compare-tray-go"
            disabled={compareHotels.length < 2}
            onClick={handleOpenCompareModal}
          >
            {compareHotels.length < 2 ? '再選 1 間即可 PK' : '開始 PK 比較'}
          </button>
          <button
            type="button"
            className="banner-reset-btn"
            onClick={() => setCompareHotels([])}
          >
            清空
          </button>
        </div>
      )}

      {isCollectionsModalOpen && (
        <Suspense fallback={null}>
          <CollectionsModal
            isOpen={isCollectionsModalOpen}
            onClose={() => setIsCollectionsModalOpen(false)}
            collectionsState={collectionsState}
            spotsById={new Map(combinedSpots.map((s) => [s.id, s]))}
            resolveShardsForSpotIds={resolveShardsForSpotIds}
            ensureShardsLoaded={ensureShardsLoaded}
            onSelectGroup={async (groupId) => {
              setCollectionsState((prev) => ({ ...prev, activeGroupId: groupId }));
              setShowFavoritesOnly(true);
              setHasUserInteracted(true);
              const target = collectionsState.groups.find((g) => g.id === groupId);
              if (target && target.spotIds.length > 0) {
                const shards = await resolveShardsForSpotIds(target.spotIds);
                await ensureShardsLoaded(shards);
              }
            }}
            onCreateGroup={(name) => {
              createGroup(name);
              showToast(`已建立分組「${name}」`);
            }}
            onRenameGroup={(groupId, name) => {
              renameGroup(groupId, name);
              showToast(`已重新命名為「${name}」`);
            }}
            onDeleteGroup={(groupId) => {
              deleteGroup(groupId);
              showToast('已刪除該分組');
            }}
            onImportJson={handleImportJson}
            onNotify={showToast}
          />
        </Suspense>
      )}

      {isCompareModalOpen && (
        <Suspense fallback={null}>
          <HotelCompareModal
            isOpen={isCompareModalOpen}
            hotels={compareHotels}
            allSpots={combinedSpots}
            stations={stations}
            onRemoveHotel={(id) =>
              setCompareHotels((prev) => {
                const next = prev.filter((h) => h.id !== id);
                if (next.length < 2) setIsCompareModalOpen(false);
                return next;
              })
            }
            onClearAll={() => {
              setCompareHotels([]);
              setIsCompareModalOpen(false);
            }}
            onFocusHotel={handleSearchSelectSpot}
            onClose={() => setIsCompareModalOpen(false)}
          />
        </Suspense>
      )}

      {manualPinCoords && (
        <ManualPinModal
          key={`${manualPinCoords.lat},${manualPinCoords.lng}`}
          coords={manualPinCoords}
          groups={collectionsState.groups}
          activeGroupId={activeGroup?.id}
          onSave={(gId, pinInput) => {
            const created = handleAddManualPin(gId, pinInput);
            setManualPinCoords(null);
            if (created) {
              setSelectedSpot(created);
              setHasUserInteracted(true);
            }
          }}
          onClose={() => setManualPinCoords(null)}
        />
      )}

      <TaxiAddressModal spot={taxiCardSpot} onClose={() => setTaxiCardSpot(null)} />

      <SpotEmbedModal
        spot={embedPreview?.spot || null}
        initialMode={embedPreview?.mode || 'streetview'}
        onClose={() => setEmbedPreview(null)}
      />
    </div>
  );
}
