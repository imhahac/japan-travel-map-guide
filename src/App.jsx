import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import Navbar from './components/Navbar';
import StationSearchBar from './components/StationSearchBar';
import MapSearchBar from './components/MapSearchBar';
import CategoryFilter from './components/CategoryFilter';
import RegionHierarchyFilter from './components/RegionHierarchyFilter';
import SpotCard from './components/SpotCard';
import InteractiveMap from './components/InteractiveMap';
import WelcomeExplorer from './components/WelcomeExplorer';
import CollectionsModal from './components/CollectionsModal';
import {
  Train,
  MapPin,
  RefreshCw,
  X,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ExternalLink,
  Navigation,
  Map as MapIcon,
  List,
  Heart,
  Copy,
  Check,
  Search,
  Locate,
  AlertTriangle,
  Share2,
  FolderHeart,
  StickyNote,
  Plane,
  Globe,
  Star,
  Utensils,
  Link2
} from 'lucide-react';
import { isBrandMatch } from './constants/taxonomy.js';
import {
  buildWalkingNavUrl,
  buildGoogleMapSearchUrl,
  buildTabelogSpotSearchUrl,
  buildTabelogStationSearchUrl,
  isTabelogUrl
} from './utils/navigation.js';
import { searchExternalJapanPlaces } from './utils/externalSearch.js';
import {
  matchesSpotQuery,
  normalizePrefecture,
  normalizeRegion,
  PREFECTURE_CENTERS,
  REGION_CENTERS
} from './utils/search.js';
import { calculateDistance } from './utils/geo.js';
import { sanitizeHttpUrl, cleanReferenceUrl } from './utils/sanitize.js';
import {
  getContextualFeatureDefs,
  spotMatchesFeatures,
  TRAVEL_FEATURES
} from './utils/features.js';
import AIRPORTS_DATA from './data/airports.json';
import {
  ALL_SHARD_IDS,
  getShardIdForSpot,
  getShardLabel,
  getShardsForFilter,
  getShardsForViewport
} from './utils/shards.js';
import {
  loadMetaIndex,
  loadSearchLite,
  loadShards,
  getLoadedShardIds
} from './utils/dataLoader.js';
import {
  NEARBY_RADIUS_OPTIONS,
  isLowAccuracy,
  getGeolocationErrorMessage,
  resolveDrawerSnap,
  cycleDrawerSnapOnTap,
  getViewportForPoint
} from './utils/nearby.js';
import {
  loadCollectionsState,
  saveCollectionsState,
  getAllSavedSpotIds,
  createGroup,
  renameGroup,
  deleteGroup,
  toggleSpotInGroup,
  setSpotNoteInGroup,
  setCustomSpotUrl,
  decodeSharedCollection,
  mergeImportedCollectionsJson,
  MAX_NOTE_LEN,
  MAX_CUSTOM_URL_LEN
} from './utils/collections.js';

export default function App() {
  const [metaIndex, setMetaIndex] = useState(null);
  const [spots, setSpots] = useState([]);
  const [stations, setStations] = useState([]);
  const [searchLiteSpots, setSearchLiteSpots] = useState(null);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [loadingShardText, setLoadingShardText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedSubcategory, setSelectedSubcategory] = useState('all');
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [selectedRegion, setSelectedRegion] = useState('全部地區');
  const [selectedPrefecture, setSelectedPrefecture] = useState('全部都道府縣');
  const [walkFilter, setWalkFilter] = useState('all');
  const [selectedFeatures, setSelectedFeatures] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStation, setSelectedStation] = useState(null);
  const [externalPin, setExternalPin] = useState(null);
  const [sidebarExternalResults, setSidebarExternalResults] = useState([]);
  const [isSidebarSearchingExternal, setIsSidebarSearchingExternal] = useState(false);
  const [sidebarExternalError, setSidebarExternalError] = useState('');
  const [selectedSpot, setSelectedSpot] = useState(null);
  const [hoveredSpotId, setHoveredSpotId] = useState(null);
  const [userLocation, setUserLocation] = useState(null);
  const [isNearbyMode, setIsNearbyMode] = useState(false);
  const [nearbyRadius, setNearbyRadius] = useState(1000);
  const [isLocatingNearby, setIsLocatingNearby] = useState(false);
  const [collectionsState, setCollectionsState] = useState(loadCollectionsState);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [isCollectionsModalOpen, setIsCollectionsModalOpen] = useState(false);
  const [sharedPreview, setSharedPreview] = useState(null);

  const [theme, setTheme] = useState(() => localStorage.getItem('japan_guide_theme') || 'light');
  const [mobileDrawerSnap, setMobileDrawerSnap] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth <= 860 ? 'peek' : 'full';
    }
    return 'full';
  });
  const isMobileDrawerPeek = mobileDrawerSnap === 'peek';
  const [isDesktopSidebarCollapsed, setIsDesktopSidebarCollapsed] = useState(false);
  const [isFiltersExpanded, setIsFiltersExpanded] = useState(true);
  const [visibleLimit, setVisibleLimit] = useState(100);
  const [hasUserInteracted, setHasUserInteracted] = useState(false);
  const [mapViewport, setMapViewport] = useState(null);
  const [syncWithMapBounds, setSyncWithMapBounds] = useState(true);
  const [toastMessage, setToastMessage] = useState('');
  const [copiedAddress, setCopiedAddress] = useState(false);
  const [customUrlDraft, setCustomUrlDraft] = useState('');
  const [customUrlError, setCustomUrlError] = useState('');

  const cardListRef = useRef(null);
  const mapControlsRef = useRef(null);
  const toastTimerRef = useRef(null);
  const touchStartYRef = useRef(null);

  const activeGroup = useMemo(
    () =>
      collectionsState.groups.find((g) => g.id === collectionsState.activeGroupId) ||
      collectionsState.groups[0],
    [collectionsState]
  );

  const favoriteSet = useMemo(() => getAllSavedSpotIds(collectionsState), [collectionsState]);
  const activeGroupSpotSet = useMemo(() => new Set(activeGroup?.spotIds || []), [activeGroup]);
  const sharedSpotSet = useMemo(
    () => (sharedPreview ? new Set(sharedPreview.spotIds) : null),
    [sharedPreview]
  );
  const totalFavoritesCount = favoriteSet.size;

  // 衍生目前選取地標（永遠優先讀取 collectionsState.customSpots 最新值，避免編輯參考網址後快照過期）
  const activeSelectedSpot = useMemo(() => {
    if (!selectedSpot) return null;
    return (
      collectionsState.customSpots?.[selectedSpot.id] ||
      sharedPreview?.customSpots?.[selectedSpot.id] ||
      selectedSpot
    );
  }, [selectedSpot, collectionsState.customSpots, sharedPreview]);

  useEffect(() => {
    setCustomUrlDraft(activeSelectedSpot?.referenceUrl || '');
    setCustomUrlError('');
  }, [activeSelectedSpot?.id, activeSelectedSpot?.referenceUrl]);

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage('');
    }, 2600);
  }, []);

  // 1. 首屏僅載入輕量 meta_index.json (~66KB)，零阻塞即時渲染
  useEffect(() => {
    let active = true;
    loadMetaIndex()
      .then((meta) => {
        if (!active) return;
        setMetaIndex(meta);
        setStations(meta.stations || []);
        setIsLoadingData(false);
      })
      .catch(() => {
        if (active) setIsLoadingData(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // 按需載入指定分片（具去重與記憶體快取）
  const ensureShardsLoaded = useCallback(async (shardIds) => {
    if (!shardIds || shardIds.length === 0) return spots;
    const loaded = new Set(getLoadedShardIds());
    const missing = [...new Set(shardIds)].filter((id) => !loaded.has(id));
    if (missing.length === 0) return spots;

    const label = missing.length === 1
      ? `正在載入 ${getShardLabel(missing[0])} 資料…`
      : `正在載入 ${missing.length} 個區域資料…`;
    setLoadingShardText(label);
    try {
      const merged = await loadShards(missing);
      setSpots(merged);
      return merged;
    } catch {
      showToast('部分區域資料載入失敗，請檢查網路連線');
      return spots;
    } finally {
      setLoadingShardText('');
    }
  }, [spots, showToast]);

  // 懶載入全站搜尋索引 search_lite.json（聚焦搜尋列或提交搜尋時觸發）
  const ensureSearchLiteLoaded = useCallback(async () => {
    if (searchLiteSpots) return searchLiteSpots;
    try {
      const lite = await loadSearchLite();
      setSearchLiteSpots(lite);
      return lite;
    } catch {
      return null;
    }
  }, [searchLiteSpots]);

  // Apply theme to document element
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('japan_guide_theme', theme);
  }, [theme]);

  // Persist collections v2
  useEffect(() => {
    saveCollectionsState(collectionsState);
  }, [collectionsState]);

  // Helper: resolve shard IDs for a list of spotIds using search_lite.json
  const resolveShardsForSpotIds = useCallback(async (spotIds) => {
    if (!spotIds || spotIds.length === 0) return [];
    const idSet = new Set(spotIds);
    const lite = await ensureSearchLiteLoaded();
    if (lite && lite.length > 0) {
      const shards = [...new Set(lite.filter((s) => idSet.has(s.id)).map((s) => s.shard).filter(Boolean))];
      if (shards.length > 0) return shards;
    }
    return ALL_SHARD_IDS;
  }, [ensureSearchLiteLoaded]);

  // Phase 3: Parse #share=... URL hash on initial load or hash change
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
  }, [ensureShardsLoaded, resolveShardsForSpotIds, showToast]);

  // Invalidate Leaflet map size when desktop sidebar collapses/expands
  useEffect(() => {
    mapControlsRef.current?.invalidateSize?.();
  }, [isDesktopSidebarCollapsed]);

  const handleToggleFavorite = useCallback((spot) => {
    if (!spot?.id || !activeGroup) return;
    const isInActive = activeGroupSpotSet.has(spot.id);
    setCollectionsState((prev) => toggleSpotInGroup(prev, activeGroup.id, spot.id, spot));
    if (isInActive) {
      showToast(`已從「${activeGroup.name}」移除「${spot.name}」`);
    } else if (spot.isExternal || spot.isCustom) {
      showToast(`已存為自訂私房點並加入「${activeGroup.name}」：${spot.name}`);
    } else {
      showToast(`已加入「${activeGroup.name}」：${spot.name}`);
    }
  }, [activeGroup, activeGroupSpotSet, showToast]);

  const handleImportSharedPreview = useCallback(() => {
    if (!sharedPreview) return;
    setCollectionsState((prev) => {
      const next = createGroup(prev, sharedPreview.name);
      const newGroup = next.groups[next.groups.length - 1];
      return {
        ...next,
        customSpots: {
          ...(next.customSpots || {}),
          ...(sharedPreview.customSpots || {})
        },
        groups: next.groups.map((g) =>
          g.id === newGroup.id
            ? { ...g, spotIds: [...sharedPreview.spotIds], notes: { ...sharedPreview.notes } }
            : g
        )
      };
    });
    setSharedPreview(null);
    setShowFavoritesOnly(true);
    if (window.location.hash.startsWith('#share=')) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
    showToast(`已匯入「${sharedPreview.name}」到我的口袋名單`);
  }, [sharedPreview, showToast]);

  const handleCloseSharedPreview = useCallback(() => {
    setSharedPreview(null);
    if (window.location.hash.startsWith('#share=')) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
    setHasUserInteracted(false);
  }, []);

  const handleImportJson = useCallback((rawText) => {
    try {
      const { state: nextState, importedGroupCount } = mergeImportedCollectionsJson(collectionsState, rawText);
      setCollectionsState(nextState);
      showToast(`成功匯入並合併 ${importedGroupCount} 個口袋名單分組`);
    } catch (err) {
      showToast(`匯入失敗：${err.message || 'JSON 格式錯誤'}`);
    }
  }, [collectionsState, showToast]);

  const handleCopyAddress = useCallback((address) => {
    if (!address) return;
    navigator.clipboard?.writeText(address).then(() => {
      setCopiedAddress(true);
      showToast('已複製地址至剪貼簿');
      setTimeout(() => setCopiedAddress(false), 1800);
    }).catch(() => {
      showToast('無法複製地址，請手動選取');
    });
  }, [showToast]);

  const totalSpotsCount = metaIndex?.totalSpots ?? spots.length;

  // Compute Category Counts (Tier 1: 優先使用 metaIndex 即時統計)
  const categoryCounts = useMemo(() => {
    if (metaIndex?.categoryCounts) return metaIndex.categoryCounts;
    const counts = { all: spots.length };
    spots.forEach((s) => {
      counts[s.category] = (counts[s.category] || 0) + 1;
    });
    return counts;
  }, [metaIndex, spots]);

  // Compute Subcategory Counts (Tier 2)
  const subcategoryCounts = useMemo(() => {
    if (metaIndex?.subcategoryCountsByCategory) {
      return metaIndex.subcategoryCountsByCategory[selectedCategory] || {};
    }
    const counts = {};
    spots.forEach((s) => {
      if (s.subcategory) {
        if (selectedCategory === 'all' || s.category === selectedCategory) {
          counts[s.subcategory] = (counts[s.subcategory] || 0) + 1;
        }
      }
    });
    return counts;
  }, [metaIndex, spots, selectedCategory]);

  // Compute Brand Counts for all brands across all categories (Tier 3)
  const brandCounts = useMemo(() => {
    if (metaIndex?.brandCountsByScope) {
      const scopeKey = `${selectedCategory}::${selectedSubcategory}`;
      return metaIndex.brandCountsByScope[scopeKey] || {};
    }
    const counts = {};
    spots.forEach((s) => {
      if (s.brand) {
        if (selectedCategory === 'all' || s.category === selectedCategory) {
          if (selectedSubcategory === 'all' || s.subcategory === selectedSubcategory) {
            counts[s.brand] = (counts[s.brand] || 0) + 1;
          }
        }
      }
    });
    return counts;
  }, [metaIndex, spots, selectedCategory, selectedSubcategory]);

  // Merge curated shard spots + user-saved custom spots + shared preview custom spots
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

  // Filter and Sort Spots
  const filteredSpots = useMemo(() => {
    return combinedSpots
      .map((spot) => {
        let dist = Infinity;
        let distUser = Infinity;
        if (selectedStation && spot.lat && spot.lng) {
          dist = calculateDistance(selectedStation.lat, selectedStation.lng, spot.lat, spot.lng);
        }
        if (isNearbyMode && userLocation && spot.lat && spot.lng) {
          distUser = calculateDistance(userLocation.lat, userLocation.lng, spot.lat, spot.lng);
        }
        return { ...spot, currentDistance: dist, distanceToUser: distUser };
      })
      .filter((spot) => {
        // Shared Preview Filter (#share=...)
        if (sharedSpotSet && !sharedSpotSet.has(spot.id)) {
          return false;
        }

        // Favorites / Active Collection Group Filter
        if (showFavoritesOnly && !activeGroupSpotSet.has(spot.id)) {
          return false;
        }

        // Keyword Search Filter
        if (searchQuery.trim() && !matchesSpotQuery(spot, searchQuery)) {
          return false;
        }

        // Category Filter (Tier 1)
        if (selectedCategory !== 'all' && spot.category !== selectedCategory) {
          return false;
        }

        // Subcategory Filter (Tier 2)
        if (selectedSubcategory !== 'all' && spot.subcategory !== selectedSubcategory) {
          return false;
        }

        // Brand Filter (Tier 3)
        if (selectedBrand !== 'all' && !isBrandMatch(spot.brand, selectedBrand)) {
          return false;
        }

        // Region Filter (標準化比對，避免 kyushu / 關西 / 中部 等異名造成漏篩)
        if (selectedRegion !== '全部地區') {
          const spotRegion = normalizeRegion(spot.region, spot.prefecture);
          if (spotRegion !== selectedRegion) return false;
        }

        // Prefecture Filter (標準化比對，避免 沖縄県 / 沖縄縣 / 福岡県 等日文漢字異名造成漏篩)
        if (selectedPrefecture !== '全部都道府縣') {
          const spotPref = normalizePrefecture(spot.prefecture, spot.address, spot.name);
          if (spotPref !== selectedPrefecture) return false;
        }

        // Walk Minutes Filter
        if (walkFilter !== 'all') {
          const maxMinutes = parseInt(walkFilter, 10);
          if (spot.walkMinutes > maxMinutes) return false;
        }

        // Phase 4: Contextual Travel Feature Tags Filter
        if (selectedFeatures.length > 0 && !spotMatchesFeatures(spot, selectedFeatures)) {
          return false;
        }

        // Nearby GPS Radius Filter
        if (isNearbyMode && userLocation && spot.distanceToUser > nearbyRadius) {
          return false;
        }

        // 注意：車站聚焦時不再硬性隱藏 > 2.5km 的地標，避免使用者拖曳地圖到鄰近區域（如從上野滑到日本橋）時標記整片消失；
        // 仍保留車站作為步行光圈、距離顯示與排序基準，由地圖視野同步自然收斂清單。

        return true;
      })
      .sort((a, b) => {
        if (isNearbyMode && userLocation) {
          return a.distanceToUser - b.distanceToUser;
        }
        if (selectedStation) {
          return a.currentDistance - b.currentDistance;
        }
        return (a.walkMinutes || 5) - (b.walkMinutes || 5);
      });
  }, [
    combinedSpots,
    sharedSpotSet,
    showFavoritesOnly,
    activeGroupSpotSet,
    searchQuery,
    selectedCategory,
    selectedSubcategory,
    selectedBrand,
    selectedRegion,
    selectedPrefecture,
    walkFilter,
    selectedFeatures,
    isNearbyMode,
    userLocation,
    nearbyRadius,
    selectedStation
  ]);

  // Filter spots within visible map viewport when syncWithMapBounds is enabled
  const inBoundsSpots = useMemo(() => {
    if (!syncWithMapBounds || !mapViewport || isNearbyMode || sharedPreview) {
      return filteredSpots;
    }

    const { north, south, east, west } = mapViewport;

    return filteredSpots
      .filter((spot) => {
        if (!spot.lat || !spot.lng) return false;
        if (spot.lat < south || spot.lat > north) return false;
        if (west <= east) {
          return spot.lng >= west && spot.lng <= east;
        } else {
          return spot.lng >= west || spot.lng <= east;
        }
      })
      .map((spot) => {
        let distCenter = Infinity;
        if (mapViewport.center && spot.lat && spot.lng) {
          distCenter = calculateDistance(mapViewport.center.lat, mapViewport.center.lng, spot.lat, spot.lng);
        }
        return { ...spot, distanceToCenter: distCenter };
      })
      .sort((a, b) => {
        if (selectedStation) {
          return a.currentDistance - b.currentDistance;
        }
        if (mapViewport.center && a.distanceToCenter !== b.distanceToCenter) {
          return a.distanceToCenter - b.distanceToCenter;
        }
        return (a.walkMinutes || 5) - (b.walkMinutes || 5);
      });
  }, [filteredSpots, syncWithMapBounds, mapViewport, isNearbyMode, sharedPreview, selectedStation]);

  // Reset visible limit back to 100 whenever filters or map viewport changes
  useEffect(() => {
    setVisibleLimit(100);
  }, [
    selectedCategory,
    selectedSubcategory,
    selectedBrand,
    selectedRegion,
    selectedPrefecture,
    walkFilter,
    selectedFeatures,
    searchQuery,
    showFavoritesOnly,
    selectedStation,
    mapViewport
  ]);

  // Handle Spot Selection
  const handleSelectSpot = useCallback((spot) => {
    setSelectedSpot(spot);
    if (!spot) return;

    setHasUserInteracted(true);
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 860;
    if (!isMobile) {
      setMobileDrawerSnap('full');
    }

    setTimeout(() => {
      if (cardListRef.current) {
        const el = document.getElementById(`spot-card-${spot.id}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }
    }, 60);
  }, []);

  // Select spot from MapSearchBar (跨分片自動按需載入後聚焦)
  const handleSearchSelectSpot = useCallback(async (spot) => {
    if (!spot) return;
    setShowFavoritesOnly(false);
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
    setHasUserInteracted(true);

    if (spot.lat && spot.lng) {
      mapControlsRef.current?.flyTo?.(spot.lat, spot.lng, 16);
    }

    const shardId = spot.shard || getShardIdForSpot(spot);
    const merged = await ensureShardsLoaded([shardId]);
    const fullSpot = merged.find((s) => s.id === spot.id) || spot;
    setSelectedSpot(fullSpot);
  }, [ensureShardsLoaded]);

  // v0.3.0: Select unlisted external Japan place from online geocoding (OSM Photon / GSI)
  const handleSelectExternalSpot = useCallback(async (place) => {
    if (!place || typeof place.lat !== 'number' || typeof place.lng !== 'number') return;
    setSelectedStation(null);
    setIsNearbyMode(false);
    setShowFavoritesOnly(false);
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
    setSelectedSpot(place);
    setHasUserInteracted(true);

    mapControlsRef.current?.flyTo?.(place.lat, place.lng, 15);
    const targetShard = place.shard || getShardIdForSpot(place);
    await ensureShardsLoaded([targetShard]);
    showToast(`已定位「${place.name}」，可探索周邊 500m / 1km 收錄地標`);
  }, [ensureShardsLoaded, showToast]);

  // Select station / airport from search or WelcomeExplorer
  // 注意：不偷偷鎖死 region / prefecture，避免使用者跨縣市拖曳地圖（如東京滑往橫濱/千葉、大阪滑往京都）時其他縣市商店全數消失
  const handleSelectStation = useCallback((st) => {
    if (!st) return;
    setSearchQuery('');
    setShowFavoritesOnly(false);
    setExternalPin(null);
    setSelectedRegion('全部地區');
    setSelectedPrefecture('全部都道府縣');
    setSelectedStation(st);
    setHasUserInteracted(true);
  }, []);

  // Select prefecture & smoothly fly map there!
  const handleSelectPrefectureAndFly = useCallback((pref, reg) => {
    setShowFavoritesOnly(false);
    setSelectedStation(null);
    setSelectedPrefecture(pref);
    if (reg) setSelectedRegion(reg);
    if (pref !== '全部都道府縣') {
      setHasUserInteracted(true);
      const center = PREFECTURE_CENTERS[pref];
      if (center) {
        mapControlsRef.current?.flyTo?.(center[0], center[1], center[2]);
      }
    }
  }, []);

  // Select region & smoothly fly map there!
  const handleSelectRegionAndFly = useCallback((reg) => {
    setSelectedRegion(reg);
    setSelectedPrefecture('全部都道府縣');
    if (reg !== '全部地區') {
      setSelectedStation(null);
      setHasUserInteracted(true);
      const center = REGION_CENTERS[reg];
      if (center) {
        mapControlsRef.current?.flyTo?.(center[0], center[1], center[2]);
      }
    }
  }, []);

  // Select brand / subcategory / category from MapSearchBar
  const handleSearchSelectBrandOrCategory = useCallback((item) => {
    setSearchQuery('');
    setShowFavoritesOnly(false);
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

  // Submit free-text keyword search on map (跨分片搜尋並自動載入命中分片；若本地 0 命中則自動線上查點)
  const handleSubmitKeywordSearch = useCallback(async (q) => {
    const trimmed = (q || '').trim();
    setSearchQuery(trimmed);
    setSidebarExternalResults([]);
    setSidebarExternalError('');
    if (!trimmed) return;
    setShowFavoritesOnly(false);
    setSelectedStation(null);
    setHasUserInteracted(true);

    const lite = await ensureSearchLiteLoaded();
    const searchPool = lite && lite.length > 0 ? lite : spots;
    const liteMatches = searchPool.filter((s) => matchesSpotQuery(s, trimmed));

    if (liteMatches.length > 0) {
      const targetShards = [...new Set(liteMatches.map((s) => s.shard || getShardIdForSpot(s)))];
      const merged = await ensureShardsLoaded(targetShards);
      const fullMatches = merged.filter((s) => matchesSpotQuery(s, trimmed));
      mapControlsRef.current?.fitSpotsBounds?.(fullMatches.length > 0 ? fullMatches : liteMatches);
      showToast(`找到 ${liteMatches.length.toLocaleString()} 處與「${trimmed}」相符的地標`);
    } else {
      // 本地收錄清單 0 命中：自動啟動 OSM Photon + GSI 線上查點
      setIsSidebarSearchingExternal(true);
      try {
        const res = await searchExternalJapanPlaces(trimmed, {
          center: mapViewport?.center || null
        });
        setSidebarExternalResults(res.results || []);
        if (res.results && res.results.length > 0) {
          showToast(`收錄清單無「${trimmed}」，已於線上地圖找到 ${res.results.length} 處日本地點`);
        } else {
          setSidebarExternalError(res.error || '');
          showToast(`找不到「${trimmed}」，可改用日文店名或 Google Maps 搜尋`);
        }
      } catch {
        setSidebarExternalError('線上搜尋服務暫時無法連線，建議改用 Google Maps 搜尋');
      } finally {
        setIsSidebarSearchingExternal(false);
      }
    }
  }, [spots, mapViewport, ensureSearchLiteLoaded, ensureShardsLoaded, showToast]);

  // Quick category chip toggle on map (再按一次取消則清空地圖，不顯示全部)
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
      if (!hasOtherFilter) {
        setHasUserInteracted(false);
      }
      return;
    }

    setShowFavoritesOnly(false);
    setSelectedCategory(catId);
    setSelectedSubcategory('all');
    setSelectedBrand('all');
    setSelectedFeatures([]);
    setHasUserInteracted(true);
  }, [
    selectedCategory,
    showFavoritesOnly,
    selectedRegion,
    selectedPrefecture,
    walkFilter,
    searchQuery,
    selectedStation,
    isNearbyMode
  ]);

  // Toggle Favorites view (跨分片自動載入目前分組地標所屬分片)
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
      if (favSpots.length > 0) {
        mapControlsRef.current?.fitSpotsBounds?.(favSpots);
      }
    } else {
      const hasOtherFilter =
        selectedCategory !== 'all' ||
        selectedSubcategory !== 'all' ||
        selectedBrand !== 'all' ||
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
    showToast,
    selectedCategory,
    selectedSubcategory,
    selectedBrand,
    selectedRegion,
    selectedPrefecture,
    walkFilter,
    selectedFeatures,
    searchQuery,
    selectedStation,
    isNearbyMode
  ]);

  // Phase 2: 「我附近有什麼」一鍵 GPS 定位模式
  const handleToggleNearby = useCallback(() => {
    if (isNearbyMode) {
      setIsNearbyMode(false);
      const hasOtherFilter =
        selectedCategory !== 'all' ||
        selectedSubcategory !== 'all' ||
        selectedBrand !== 'all' ||
        selectedRegion !== '全部地區' ||
        selectedPrefecture !== '全部都道府縣' ||
        walkFilter !== 'all' ||
        Boolean(searchQuery.trim()) ||
        Boolean(selectedStation) ||
        showFavoritesOnly;
      if (!hasOtherFilter) {
        setSelectedSpot(null);
        setHasUserInteracted(false);
      }
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('您的裝置或瀏覽器不支援 GPS 定位功能');
      return;
    }

    setIsLocatingNearby(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        setIsLocatingNearby(false);
        const { latitude, longitude, accuracy } = pos.coords;
        const loc = { lat: latitude, lng: longitude, accuracy: accuracy || 0 };
        setUserLocation(loc);
        setIsNearbyMode(true);
        setSelectedStation(null);
        setExternalPin(null);
        setShowFavoritesOnly(false);
        setSelectedRegion('全部地區');
        setSelectedPrefecture('全部都道府縣');
        setHasUserInteracted(true);

        const isMobile = typeof window !== 'undefined' && window.innerWidth <= 860;
        if (isMobile) {
          setMobileDrawerSnap('half');
        }

        mapControlsRef.current?.flyTo?.(latitude, longitude, 15);
        const nearbyShards = getShardsForViewport(getViewportForPoint(latitude, longitude, 2500));
        await ensureShardsLoaded(nearbyShards);

        if (isLowAccuracy(accuracy)) {
          showToast(`已定位，但室內誤差約 ±${Math.round(accuracy)}m，距離僅供參考`);
        } else {
          showToast('已開啟「我附近」模式，依步行距離由近到遠排序');
        }
      },
      (err) => {
        setIsLocatingNearby(false);
        showToast(getGeolocationErrorMessage(err));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  }, [
    isNearbyMode,
    selectedCategory,
    selectedSubcategory,
    selectedBrand,
    selectedRegion,
    selectedPrefecture,
    walkFilter,
    selectedFeatures,
    searchQuery,
    selectedStation,
    showFavoritesOnly,
    ensureShardsLoaded,
    showToast
  ]);

  // Active filter count for badge
  const activeFilterCount = useMemo(() => {
    let c = 0;
    if (selectedCategory !== 'all') c++;
    if (selectedSubcategory !== 'all') c++;
    if (selectedBrand !== 'all') c++;
    if (selectedRegion !== '全部地區') c++;
    if (selectedPrefecture !== '全部都道府縣') c++;
    if (walkFilter !== 'all') c++;
    if (selectedFeatures.length > 0) c += selectedFeatures.length;
    if (searchQuery.trim()) c++;
    if (selectedStation) c++;
    if (externalPin) c++;
    if (showFavoritesOnly) c++;
    if (isNearbyMode) c++;
    if (sharedPreview) c++;
    return c;
  }, [
    selectedCategory,
    selectedSubcategory,
    selectedBrand,
    selectedRegion,
    selectedPrefecture,
    walkFilter,
    selectedFeatures,
    searchQuery,
    selectedStation,
    externalPin,
    showFavoritesOnly,
    isNearbyMode,
    sharedPreview
  ]);

  const hasActiveFilter = activeFilterCount > 0 || Boolean(selectedSpot);
  const isExploreMode = !hasActiveFilter && !hasUserInteracted;

  // 2. 依目前篩選條件或地圖視野自動按需載入對應分片
  useEffect(() => {
    if (isExploreMode) return;
    let needed = [];
    if (isNearbyMode && userLocation) {
      needed = getShardsForViewport(getViewportForPoint(userLocation.lat, userLocation.lng, nearbyRadius));
    } else if (selectedPrefecture !== '全部都道府縣' || selectedRegion !== '全部地區') {
      needed = getShardsForFilter({ region: selectedRegion, prefecture: selectedPrefecture });
    } else if (syncWithMapBounds && mapViewport) {
      needed = getShardsForViewport(mapViewport);
      if (selectedStation) {
        needed = [...new Set([...needed, getShardIdForSpot(selectedStation)])];
      }
    } else if (selectedStation) {
      needed = [getShardIdForSpot(selectedStation)];
    } else if (!syncWithMapBounds && !showFavoritesOnly) {
      needed = ALL_SHARD_IDS;
    } else if (mapViewport) {
      needed = getShardsForViewport(mapViewport);
    } else {
      needed = ['tokyo'];
    }
    if (needed.length > 0) {
      ensureShardsLoaded(needed);
    }
  }, [
    isExploreMode,
    isNearbyMode,
    userLocation,
    nearbyRadius,
    selectedRegion,
    selectedPrefecture,
    selectedStation,
    syncWithMapBounds,
    showFavoritesOnly,
    mapViewport,
    ensureShardsLoaded
  ]);

  // Reset all filters
  const handleResetAllFilters = () => {
    setSelectedCategory('all');
    setSelectedSubcategory('all');
    setSelectedBrand('all');
    setSelectedRegion('全部地區');
    setSelectedPrefecture('全部都道府縣');
    setWalkFilter('all');
    setSelectedFeatures([]);
    setSearchQuery('');
    setShowFavoritesOnly(false);
    setIsNearbyMode(false);
    setSelectedStation(null);
    setExternalPin(null);
    setSidebarExternalResults([]);
    setSidebarExternalError('');
    setSelectedSpot(null);
    setHoveredSpotId(null);
    setVisibleLimit(100);
    setHasUserInteracted(false);
  };

  // Phase 2: 3-Stage Mobile Bottom Sheet touch handlers (strictly on handle bar, zero scroll conflict)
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

  // Visible spots capped at 100 per load to optimize DOM & memory resources
  const visibleSpots = useMemo(() => {
    return inBoundsSpots.slice(0, visibleLimit);
  }, [inBoundsSpots, visibleLimit]);

  return (
    <div className="app-container">
      {/* Top Navbar */}
      <Navbar
        totalSpots={totalSpotsCount}
        isLoadingData={isLoadingData}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        favoritesCount={totalFavoritesCount}
        showFavoritesOnly={showFavoritesOnly}
        onToggleFavoritesOnly={handleToggleFavoritesOnly}
      />

      {/* Main Body */}
      <div className="main-content">
        {/* Left Sidebar: Controls and Spot Cards */}
        <aside
          className={`sidebar snap-${mobileDrawerSnap} ${isMobileDrawerPeek ? 'collapsed' : ''} ${
            isDesktopSidebarCollapsed ? 'desktop-collapsed' : ''
          }`}
        >
          {/* Desktop Sidebar Collapse / Expand Edge Handle */}
          <button
            type="button"
            className="desktop-sidebar-toggle desktop-only"
            onClick={() => setIsDesktopSidebarCollapsed((prev) => !prev)}
            title={isDesktopSidebarCollapsed ? '展開側邊清單' : '收合側邊清單，放大地圖檢視'}
            aria-label={isDesktopSidebarCollapsed ? '展開側邊清單' : '收合側邊清單'}
          >
            {isDesktopSidebarCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>

          {/* Mobile Drawer Grab Handle & Status Bar (supports tap + 3-stage swipe) */}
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
                  <>❤️ 我的收藏清單 (<strong>{inBoundsSpots.length}</strong> 處)</>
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
            /* Mode 1: 探索首頁模式 */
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
                onBrowseAll={() => {
                  setHasUserInteracted(true);
                }}
              />
            </div>
          ) : (
            /* Mode 2: 結果瀏覽模式 */
            <>
              <div className="sidebar-header">
                {/* 0. Results Mode Top Bar */}
                <div className="results-top-bar">
                  <button
                    type="button"
                    onClick={handleResetAllFilters}
                    className="back-explore-btn"
                  >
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
                      {activeFilterCount > 0 && (
                        <span className="filter-count-dot">{activeFilterCount}</span>
                      )}
                    </button>
                  </div>
                </div>

                {/* Collapsible Filter Controls */}
                {isFiltersExpanded && (
                  <div className="sidebar-filters-body">
                    {/* 1. Three-tier Category, Subcategory & Brand Filter */}
                    <CategoryFilter
                      currentCategory={selectedCategory}
                      onSelectCategory={(cat) => {
                        setSelectedCategory(cat);
                        setSelectedSubcategory('all');
                        setSelectedBrand('all');
                        setSelectedFeatures([]);
                        setHasUserInteracted(true);
                      }}
                      categoryCounts={categoryCounts}
                      currentSubcategory={selectedSubcategory}
                      onSelectSubcategory={(sub) => {
                        setSelectedSubcategory(sub);
                        setSelectedBrand('all');
                        setHasUserInteracted(true);
                      }}
                      subcategoryCounts={subcategoryCounts}
                      currentBrand={selectedBrand}
                      onSelectBrand={(b) => {
                        setSelectedBrand(b);
                        setHasUserInteracted(true);
                      }}
                      brandCounts={brandCounts}
                    />

                    {/* 2. Region, Prefecture & Walk Radius Filter */}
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

                    {/* 3. Phase 4: Contextual Travel Feature Quick Filters */}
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
                                  prev.includes(feat.id)
                                    ? prev.filter((id) => id !== feat.id)
                                    : [...prev, feat.id]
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

                {/* Shared Preview Banner (#share=...) */}
                {sharedPreview && (
                  <div className="shared-preview-banner">
                    <div className="shared-preview-top">
                      <span className="shared-preview-title">
                        <Share2 size={14} />
                        <span>旅伴分享：{sharedPreview.name} ({sharedPreview.spotIds.length} 處)</span>
                      </span>
                      <button type="button" className="banner-reset-btn" onClick={handleCloseSharedPreview}>
                        結束預覽
                      </button>
                    </div>
                    <button
                      type="button"
                      className="btn-action btn-primary shared-import-btn"
                      onClick={handleImportSharedPreview}
                    >
                      <FolderHeart size={13} />
                      <span>一鍵匯入到我的口袋名單</span>
                    </button>
                  </div>
                )}

                {/* Active Collections Group Bar (when viewing Favorites) */}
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
                            if (g.spotIds.length > 0) {
                              const shards = await resolveShardsForSpotIds(g.spotIds);
                              const merged = await ensureShardsLoaded(shards);
                              const set = new Set(g.spotIds);
                              const grpSpots = merged.filter((s) => set.has(s.id));
                              if (grpSpots.length > 0) {
                                mapControlsRef.current?.fitSpotsBounds?.(grpSpots);
                              }
                            }
                          }}
                        >
                          <span>{g.name}</span>
                          <span className="pill-count">{g.spotIds.length}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Active Nearby GPS Banner */}
                {isNearbyMode && userLocation && (
                  <div className="active-nearby-banner">
                    <div className="nearby-banner-top">
                      <div className="nearby-banner-title">
                        <Locate size={14} />
                        <span>我附近模式（依真實距離排序）</span>
                      </div>
                      <button
                        type="button"
                        className="banner-reset-btn"
                        onClick={handleToggleNearby}
                      >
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

                {/* Active Station / Airport Focus Banner */}
                {selectedStation && (
                  <div className="active-station-banner" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '0.25rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0 }}>
                        {selectedStation.code ? (
                          <Plane size={15} style={{ flexShrink: 0 }} />
                        ) : (
                          <Train size={15} style={{ flexShrink: 0 }} />
                        )}
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          已聚焦 <strong>{selectedStation.name}{selectedStation.code ? ` (${selectedStation.code})` : ''}</strong> 生活圈
                        </span>
                      </div>
                      <button
                        type="button"
                        className="banner-reset-btn"
                        onClick={() => setSelectedStation(null)}
                      >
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

                {/* Active Filter Tag Strip */}
                {activeFilterCount > 0 && (
                  <div className="active-filters-strip">
                    {showFavoritesOnly && (
                      <span className="filter-pill-tag fav-tag">
                        <span>❤️ 僅看收藏</span>
                        <button type="button" onClick={handleToggleFavoritesOnly} aria-label="移除收藏篩選">
                          <X size={11} />
                        </button>
                      </span>
                    )}
                    {searchQuery.trim() && (
                      <span className="filter-pill-tag search-tag">
                        <Search size={10} />
                        <span>「{searchQuery}」</span>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            if (activeFilterCount <= 1) {
                              setSelectedSpot(null);
                              setHasUserInteracted(false);
                            }
                          }}
                          aria-label="清除關鍵字"
                        >
                          <X size={11} />
                        </button>
                      </span>
                    )}
                    {selectedCategory !== 'all' && (
                      <span className="filter-pill-tag">
                        <span>{selectedCategory}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const removingCount = 1 + (selectedSubcategory !== 'all' ? 1 : 0) + (selectedBrand !== 'all' ? 1 : 0);
                            setSelectedCategory('all');
                            setSelectedSubcategory('all');
                            setSelectedBrand('all');
                            if (activeFilterCount <= removingCount) {
                              setSelectedSpot(null);
                              setHasUserInteracted(false);
                            }
                          }}
                        >
                          <X size={11} />
                        </button>
                      </span>
                    )}
                    {selectedSubcategory !== 'all' && (
                      <span className="filter-pill-tag">
                        <span>{selectedSubcategory}</span>
                        <button type="button" onClick={() => { setSelectedSubcategory('all'); setSelectedBrand('all'); }}>
                          <X size={11} />
                        </button>
                      </span>
                    )}
                    {selectedBrand !== 'all' && (
                      <span className="filter-pill-tag brand-tag">
                        <span>{selectedBrand}</span>
                        <button type="button" onClick={() => setSelectedBrand('all')}>
                          <X size={11} />
                        </button>
                      </span>
                    )}
                    {selectedRegion !== '全部地區' && (
                      <span className="filter-pill-tag">
                        <span>{selectedRegion}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const removingCount = 1 + (selectedPrefecture !== '全部都道府縣' ? 1 : 0);
                            setSelectedRegion('全部地區');
                            setSelectedPrefecture('全部都道府縣');
                            if (activeFilterCount <= removingCount) {
                              setSelectedSpot(null);
                              setHasUserInteracted(false);
                            }
                          }}
                        >
                          <X size={11} />
                        </button>
                      </span>
                    )}
                    {selectedPrefecture !== '全部都道府縣' && (
                      <span className="filter-pill-tag">
                        <span>{selectedPrefecture}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPrefecture('全部都道府縣');
                            if (activeFilterCount <= 1) {
                              setSelectedSpot(null);
                              setHasUserInteracted(false);
                            }
                          }}
                        >
                          <X size={11} />
                        </button>
                      </span>
                    )}
                    {walkFilter !== 'all' && (
                      <span className="filter-pill-tag">
                        <span>步行 ≤{walkFilter}分</span>
                        <button
                          type="button"
                          onClick={() => {
                            setWalkFilter('all');
                            if (activeFilterCount <= 1) {
                              setSelectedSpot(null);
                              setHasUserInteracted(false);
                            }
                          }}
                        >
                          <X size={11} />
                        </button>
                      </span>
                    )}
                    {selectedFeatures.map((featId) => (
                      <span key={featId} className="filter-pill-tag">
                        <span>{TRAVEL_FEATURES[featId]?.shortLabel || featId}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFeatures((prev) => prev.filter((id) => id !== featId));
                            if (activeFilterCount <= 1) {
                              setSelectedSpot(null);
                              setHasUserInteracted(false);
                            }
                          }}
                        >
                          <X size={11} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {/* Stats & Viewport Control Bar */}
                <div className="stats-control-bar">
                  <div className="stats-summary-text">
                    {inBoundsSpots.length > visibleSpots.length ? (
                      <>顯示前 <strong>{visibleSpots.length}</strong> / <strong>{inBoundsSpots.length}</strong> 處</>
                    ) : (
                      <>共 <strong>{inBoundsSpots.length}</strong> 處地標</>
                    )}
                    <span className={`stats-mode-label ${syncWithMapBounds ? 'synced' : ''}`}>
                      {syncWithMapBounds ? '(視野內)' : '(全區)'}
                    </span>
                  </div>

                  <div className="stats-action-group">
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
                      <button
                        type="button"
                        onClick={handleResetAllFilters}
                        className="reset-inline-btn"
                      >
                        <RefreshCw size={12} />
                        <span>重設</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Selected Spot Information Inspector */}
              {activeSelectedSpot && (
                <div className="selected-spot-inspector">
                  <div className="inspector-card">
                    <div className="inspector-header">
                      <span
                        className={`inspector-badge ${
                          activeSelectedSpot.isExternal || activeSelectedSpot.isCustom ? 'external' : ''
                        }`}
                      >
                        <span>
                          {activeSelectedSpot.isCustom
                            ? '⭐ 自訂私房點'
                            : activeSelectedSpot.isExternal
                              ? '🌐 外部地點（未收錄）'
                              : '📍 地圖選取商家'}
                        </span>
                        {!activeSelectedSpot.isExternal && !activeSelectedSpot.isCustom && (
                          <>
                            <span style={{ opacity: 0.75 }}>•</span>
                            <span>{activeSelectedSpot.brand || activeSelectedSpot.category}</span>
                          </>
                        )}
                      </span>
                      <div className="inspector-header-actions">
                        <button
                          type="button"
                          className={`inspector-icon-btn ${favoriteSet.has(activeSelectedSpot.id) ? 'favorited' : ''}`}
                          onClick={() => handleToggleFavorite(activeSelectedSpot)}
                          title={favoriteSet.has(activeSelectedSpot.id) ? '取消收藏' : '加入收藏'}
                          aria-label="收藏此地標"
                        >
                          <Heart
                            size={14}
                            fill={favoriteSet.has(activeSelectedSpot.id) ? '#e11d48' : 'none'}
                            color={favoriteSet.has(activeSelectedSpot.id) ? '#e11d48' : 'currentColor'}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (activeSelectedSpot?.isExternal) setExternalPin(null);
                            setSelectedSpot(null);
                          }}
                          className="inspector-close-btn"
                          title="解除聚焦"
                        >
                          <X size={14} />
                          <span>關閉</span>
                        </button>
                      </div>
                    </div>

                    <h3 className="inspector-title">{activeSelectedSpot.name}</h3>
                    {activeSelectedSpot.nameJa && activeSelectedSpot.nameJa !== activeSelectedSpot.name && (
                      <p className="inspector-subname">{activeSelectedSpot.nameJa}</p>
                    )}

                    {/* Address with 1-click Copy */}
                    <div className="inspector-address-row">
                      <MapPin size={13} className="inspector-pin-icon" />
                      <span className="inspector-address-text">
                        {activeSelectedSpot.address || `${activeSelectedSpot.prefecture} (無詳細地址)`}
                      </span>
                      {activeSelectedSpot.address && (
                        <button
                          type="button"
                          className="inspector-copy-btn"
                          onClick={() => handleCopyAddress(activeSelectedSpot.address)}
                          title="複製地址"
                        >
                          {copiedAddress ? <Check size={12} /> : <Copy size={12} />}
                          <span>{copiedAddress ? '已複製' : '複製'}</span>
                        </button>
                      )}
                    </div>

                    {/* Nearest Station */}
                    {activeSelectedSpot.nearestStation && (
                      <div className="inspector-station-pill">
                        <Train size={13} />
                        <span>
                          鄰近 <strong>{activeSelectedSpot.nearestStation}</strong> (步行約 {activeSelectedSpot.walkMinutes || 3} 分鐘)
                        </span>
                      </div>
                    )}

                    {/* Phase 3: Personal Short Note for Saved / Shared Spot */}
                    {sharedPreview?.notes?.[activeSelectedSpot.id] ? (
                      <div className="inspector-note-readonly">
                        <StickyNote size={13} />
                        <span>旅伴備註：{sharedPreview.notes[activeSelectedSpot.id]}</span>
                      </div>
                    ) : activeGroupSpotSet.has(activeSelectedSpot.id) && activeGroup ? (
                      <div className="inspector-note-editor">
                        <StickyNote size={13} className="note-icon" />
                        <input
                          type="text"
                          placeholder={`在「${activeGroup.name}」加上備忘（如：預約 19:00）`}
                          value={activeGroup.notes?.[activeSelectedSpot.id] || ''}
                          maxLength={MAX_NOTE_LEN}
                          onChange={(e) =>
                            setCollectionsState((prev) =>
                              setSpotNoteInGroup(prev, activeGroup.id, activeSelectedSpot.id, e.target.value)
                            )
                          }
                        />
                      </div>
                    ) : null}

                    {/* v0.3.1: Reference URL Editor for Saved Custom Spot (Tabelog / IG / Website) */}
                    {activeSelectedSpot.isCustom &&
                      activeGroupSpotSet.has(activeSelectedSpot.id) &&
                      !sharedPreview && (
                        <div className="inspector-url-editor-wrap">
                          <div className="inspector-note-editor inspector-url-editor">
                            <Link2 size={13} className="note-icon" />
                            <input
                              type="url"
                              placeholder="貼上 Tabelog / IG / 官網連結（選填，https://...）"
                              value={customUrlDraft}
                              maxLength={MAX_CUSTOM_URL_LEN}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCustomUrlDraft(val);
                                setCustomUrlError('');
                                const trimmed = val.trim();
                                if (!trimmed) {
                                  setCollectionsState((prev) => setCustomSpotUrl(prev, activeSelectedSpot.id, ''));
                                  return;
                                }
                                const cleaned = cleanReferenceUrl(trimmed, MAX_CUSTOM_URL_LEN);
                                if (cleaned) {
                                  setCollectionsState((prev) => setCustomSpotUrl(prev, activeSelectedSpot.id, cleaned));
                                }
                              }}
                              onBlur={() => {
                                const trimmed = customUrlDraft.trim();
                                if (!trimmed) {
                                  setCustomUrlError('');
                                  return;
                                }
                                const cleaned = cleanReferenceUrl(trimmed, MAX_CUSTOM_URL_LEN);
                                if (cleaned) {
                                  setCustomUrlDraft(cleaned);
                                  setCollectionsState((prev) => setCustomSpotUrl(prev, activeSelectedSpot.id, cleaned));
                                  setCustomUrlError('');
                                } else {
                                  setCustomUrlError('請輸入以 https:// 開頭的完整有效網址');
                                }
                              }}
                            />
                            {isTabelogUrl(customUrlDraft) && (
                              <span className="tabelog-detected-pill">🍽️ Tabelog</span>
                            )}
                          </div>
                          {customUrlError && (
                            <div className="inspector-url-error">{customUrlError}</div>
                          )}
                        </div>
                      )}

                    {/* Action Buttons */}
                    <div className="inspector-actions">
                      {(activeSelectedSpot.isExternal || activeSelectedSpot.isCustom) && (
                        <button
                          type="button"
                          className={`btn-action ${activeGroupSpotSet.has(activeSelectedSpot.id) ? 'btn-secondary' : 'btn-custom-save'}`}
                          onClick={() => handleToggleFavorite(activeSelectedSpot)}
                        >
                          <Star
                            size={13}
                            fill={activeGroupSpotSet.has(activeSelectedSpot.id) ? '#7c3aed' : 'none'}
                          />
                          <span>
                            {activeGroupSpotSet.has(activeSelectedSpot.id) ? '已存私房點' : '存成私房點'}
                          </span>
                        </button>
                      )}
                      <a
                        href={buildWalkingNavUrl(activeSelectedSpot, selectedStation)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-action btn-primary"
                      >
                        <Navigation size={13} />
                        <span>步行導航</span>
                      </a>
                      {sanitizeHttpUrl(activeSelectedSpot.referenceUrl) ? (
                        isTabelogUrl(activeSelectedSpot.referenceUrl) ? (
                          <a
                            href={sanitizeHttpUrl(activeSelectedSpot.referenceUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-action btn-tabelog"
                          >
                            <Utensils size={13} />
                            <span>開啟 Tabelog</span>
                          </a>
                        ) : (
                          <>
                            <a
                              href={sanitizeHttpUrl(activeSelectedSpot.referenceUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-action btn-secondary"
                            >
                              <Link2 size={13} />
                              <span>參考連結</span>
                            </a>
                            <a
                              href={buildTabelogSpotSearchUrl(activeSelectedSpot)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-action btn-tabelog"
                            >
                              <Utensils size={13} />
                              <span>Tabelog</span>
                            </a>
                          </>
                        )
                      ) : activeSelectedSpot.category === '美食餐廳' ||
                        activeSelectedSpot.isExternal ||
                        activeSelectedSpot.isCustom ? (
                        <a
                          href={buildTabelogSpotSearchUrl(activeSelectedSpot)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-action btn-tabelog"
                        >
                          <Utensils size={13} />
                          <span>Tabelog 查評分</span>
                        </a>
                      ) : null}
                      {sanitizeHttpUrl(activeSelectedSpot.bookingUrl) ? (
                        <a
                          href={sanitizeHttpUrl(activeSelectedSpot.bookingUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-action btn-secondary"
                        >
                          <ExternalLink size={13} />
                          <span>前往官網</span>
                        </a>
                      ) : (
                        <a
                          href={buildGoogleMapSearchUrl(activeSelectedSpot)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-action btn-secondary"
                        >
                          <Globe size={13} />
                          <span>Google Maps</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Cards List */}
              <div className="cards-scroll-container" ref={cardListRef}>
                {inBoundsSpots.length === 0 ? (
                  <div className="no-spots-empty-state">
                    <div className="empty-state-icon">
                      <SlidersHorizontal size={22} />
                    </div>
                    <h4 className="empty-state-title">
                      {showFavoritesOnly
                        ? '目前還沒有收藏任何地標'
                        : filteredSpots.length > 0 && syncWithMapBounds
                          ? '當前地圖視野內暫無符合店家'
                          : '未找到符合條件的地標'}
                    </h4>
                    <p className="empty-state-desc">
                      {showFavoritesOnly ? (
                        <>點擊任一店家卡片右上角的愛心，即可將飯店或美食加入口袋名單。</>
                      ) : filteredSpots.length > 0 && syncWithMapBounds ? (
                        <>
                          目前檢視的地圖範圍內沒有符合條件的店家（在其他區域共有 <strong>{filteredSpots.length}</strong> 間），建議縮放地圖或直接檢視全區：
                        </>
                      ) : (
                        <>當前條件收斂過細，建議點擊下方快速建議放寬條件：</>
                      )}
                    </p>

                    <div className="rescue-suggestions-list">
                      {/* v0.3.0: Online External Place Search Fallback in Sidebar when local results = 0 */}
                      {searchQuery.trim() && filteredSpots.length === 0 && (
                        <div className="sidebar-external-panel">
                          <div className="sidebar-external-header">
                            <Globe size={14} />
                            <span>
                              {isSidebarSearchingExternal
                                ? `正在線上搜尋日本地圖「${searchQuery.trim()}」…`
                                : sidebarExternalResults.length > 0
                                  ? `線上地圖找到 ${sidebarExternalResults.length} 處「${searchQuery.trim()}」（點擊定位）`
                                  : `收錄清單無「${searchQuery.trim()}」，可試線上查詢`}
                            </span>
                          </div>

                          {sidebarExternalResults.length > 0 && (
                            <div className="sidebar-external-list">
                              {sidebarExternalResults.map((place) => (
                                <button
                                  key={place.id}
                                  type="button"
                                  className="sidebar-external-item"
                                  onClick={() => handleSelectExternalSpot(place)}
                                >
                                  <div className="sidebar-external-item-title">{place.name}</div>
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
                                onClick={() => handleSubmitKeywordSearch(searchQuery)}
                              >
                                <Globe size={14} />
                                <span>重新線上搜尋「{searchQuery.trim()}」</span>
                              </button>
                            </>
                          )}

                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${searchQuery.trim()} 日本`)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rescue-suggestion-btn"
                            style={{ textDecoration: 'none', justifyContent: 'center' }}
                          >
                            <span>🗺️ 直接用 Google Maps 搜尋「{searchQuery.trim()}」</span>
                          </a>
                        </div>
                      )}

                      {filteredSpots.length > 0 && syncWithMapBounds && (
                        <>
                          <button
                            type="button"
                            onClick={() => mapControlsRef.current?.fitSpotsBounds?.(filteredSpots)}
                            className="rescue-suggestion-btn"
                          >
                            <span>🎯 自動移動地圖至符合結果區域</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSyncWithMapBounds(false)}
                            className="rescue-suggestion-btn"
                          >
                            <span>🌐 檢視全部 {filteredSpots.length} 間店家清單（關閉視野同步）</span>
                          </button>
                        </>
                      )}
                      {searchQuery.trim() && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="rescue-suggestion-btn"
                        >
                          <span>🔤 清除關鍵字「{searchQuery}」</span>
                        </button>
                      )}
                      {walkFilter !== 'all' && (
                        <button
                          type="button"
                          onClick={() => setWalkFilter('all')}
                          className="rescue-suggestion-btn"
                        >
                          <span>⚡ 放寬步行時間限制（不限距離）</span>
                        </button>
                      )}
                      {selectedPrefecture !== '全部都道府縣' && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRegion('全部地區');
                            setSelectedPrefecture('全部都道府縣');
                          }}
                          className="rescue-suggestion-btn"
                        >
                          <span>🗾 展開至全日本 47 都道府縣門市</span>
                        </button>
                      )}
                      {selectedBrand !== 'all' && (
                        <button
                          type="button"
                          onClick={() => setSelectedBrand('all')}
                          className="rescue-suggestion-btn"
                        >
                          <span>🏷️ 查看 {selectedSubcategory !== 'all' ? selectedSubcategory : selectedCategory} 的所有品牌</span>
                        </button>
                      )}
                      {selectedStation && (
                        <button
                          type="button"
                          onClick={() => setSelectedStation(null)}
                          className="rescue-suggestion-btn"
                        >
                          <span>🚉 解除 {selectedStation.name} 聚焦範圍</span>
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handleResetAllFilters}
                      className="btn-action btn-primary empty-reset-btn"
                    >
                      <RefreshCw size={14} />
                      <span>重設所有篩選條件</span>
                    </button>
                  </div>
                ) : (
                  <>
                    {visibleSpots.map((spot) => (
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
                        />
                      </div>
                    ))}

                    {inBoundsSpots.length > visibleSpots.length && (
                      <div style={{ padding: '0.5rem 0 1.25rem 0' }}>
                        <button
                          type="button"
                          className="load-more-btn"
                          onClick={() => setVisibleLimit((prev) => Math.min(prev + 100, inBoundsSpots.length))}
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
            </>
          )}
        </aside>

        {/* Right Map View */}
        <div className="map-stage">
          {/* Unified Floating Map Search Bar + Quick Category Chips */}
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
            onToggleNearby={handleToggleNearby}
            onSelectStation={handleSelectStation}
            onSelectAirport={handleSelectStation}
            onSelectSpot={handleSearchSelectSpot}
            onSelectExternalSpot={handleSelectExternalSpot}
            onSelectBrandOrCategory={handleSearchSelectBrandOrCategory}
            onSelectPrefecture={handleSelectPrefectureAndFly}
            onSubmitKeyword={handleSubmitKeywordSearch}
            onClearSearch={() => {
              setSearchQuery('');
              setSelectedStation(null);
              setExternalPin(null);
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
            hoveredSpotId={hoveredSpotId}
            userLocation={userLocation}
            isNearbyMode={isNearbyMode}
            nearbyRadius={nearbyRadius}
            onSelectSpot={handleSelectSpot}
            onViewportChange={(vp) => setMapViewport(vp)}
            onRequestNearby={handleToggleNearby}
            syncWithMapBounds={syncWithMapBounds}
            mapControlsRef={mapControlsRef}
            theme={theme}
            onNotify={showToast}
          />

          {/* Subtle Toast Notification / Shard Loading Pill */}
          {(toastMessage || loadingShardText) && (
            <div className="map-toast" role="status" aria-live="polite">
              {loadingShardText || toastMessage}
            </div>
          )}

          {/* Mobile Spot Floating Mini Preview Card */}
          {selectedSpot && isMobileDrawerPeek && (
            <div
              className="mobile-spot-preview-card"
              onClick={() => setMobileDrawerSnap('half')}
              role="button"
              tabIndex={0}
            >
              <div className="preview-card-inner">
                <img
                  src={selectedSpot.imageUrl || 'https://www.toyoko-inn.com/images/ogp/ogp_default.png'}
                  alt={selectedSpot.name}
                  className="preview-card-thumb"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = 'https://www.toyoko-inn.com/images/ogp/ogp_default.png';
                  }}
                />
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

          {/* Mobile Floating View Switcher */}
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
        </div>
      </div>

      {/* Phase 3: Multi-Group Collections & Share Modal */}
      <CollectionsModal
        isOpen={isCollectionsModalOpen}
        onClose={() => setIsCollectionsModalOpen(false)}
        collectionsState={collectionsState}
        resolveShardsForSpotIds={resolveShardsForSpotIds}
        onSelectGroup={(groupId) => {
          setCollectionsState((prev) => ({ ...prev, activeGroupId: groupId }));
          setShowFavoritesOnly(true);
          setHasUserInteracted(true);
        }}
        onCreateGroup={(name) => {
          setCollectionsState((prev) => createGroup(prev, name));
          showToast(`已建立分組「${name}」`);
        }}
        onRenameGroup={(groupId, name) => {
          setCollectionsState((prev) => renameGroup(prev, groupId, name));
          showToast(`已重新命名為「${name}」`);
        }}
        onDeleteGroup={(groupId) => {
          setCollectionsState((prev) => deleteGroup(prev, groupId));
          showToast('已刪除該分組');
        }}
        onImportJson={handleImportJson}
        onNotify={showToast}
      />
    </div>
  );
}
