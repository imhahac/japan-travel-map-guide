import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import Navbar from './components/Navbar';
import StationSearchBar from './components/StationSearchBar';
import MapSearchBar from './components/MapSearchBar';
import CategoryFilter from './components/CategoryFilter';
import RegionHierarchyFilter from './components/RegionHierarchyFilter';
import SpotCard from './components/SpotCard';
import InteractiveMap from './components/InteractiveMap';
import WelcomeExplorer from './components/WelcomeExplorer';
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
  Search
} from 'lucide-react';
import { isBrandMatch } from './constants/taxonomy.js';
import { buildWalkingNavUrl } from './utils/navigation.js';
import {
  matchesSpotQuery,
  normalizePrefecture,
  normalizeRegion,
  PREFECTURE_CENTERS,
  REGION_CENTERS
} from './utils/search.js';

// Attempt to load generated spots and stations data
let initialSpots = [];
let initialStations = [];
try {
  initialSpots = (await import('./data/spots.json')).default;
} catch (_) {}
try {
  initialStations = (await import('./data/stations.json')).default;
} catch (_) {}

const FAVORITES_STORAGE_KEY = 'japan_guide_favorites_v1';

function loadFavorites() {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function calculateDistance(lat1, lng1, lat2, lng2) {
  const R = 6371e3;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lng2 - lng1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c); // Distance in meters
}

export default function App() {
  const [spots] = useState(initialSpots);
  const [stations] = useState(initialStations);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedSubcategory, setSelectedSubcategory] = useState('all');
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [selectedRegion, setSelectedRegion] = useState('全部地區');
  const [selectedPrefecture, setSelectedPrefecture] = useState('全部都道府縣');
  const [walkFilter, setWalkFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStation, setSelectedStation] = useState(null);
  const [selectedSpot, setSelectedSpot] = useState(null);
  const [favoriteIds, setFavoriteIds] = useState(loadFavorites);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);

  const [theme, setTheme] = useState(() => localStorage.getItem('japan_guide_theme') || 'light');
  const [isMobileDrawerCollapsed, setIsMobileDrawerCollapsed] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth <= 860;
    }
    return false;
  });
  const [isDesktopSidebarCollapsed, setIsDesktopSidebarCollapsed] = useState(false);
  const [isFiltersExpanded, setIsFiltersExpanded] = useState(true);
  const [visibleLimit, setVisibleLimit] = useState(100);
  const [hasUserInteracted, setHasUserInteracted] = useState(false);
  const [mapViewport, setMapViewport] = useState(null);
  const [syncWithMapBounds, setSyncWithMapBounds] = useState(true);
  const [toastMessage, setToastMessage] = useState('');
  const [copiedAddress, setCopiedAddress] = useState(false);

  const cardListRef = useRef(null);
  const mapControlsRef = useRef(null);
  const toastTimerRef = useRef(null);
  const touchStartYRef = useRef(null);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage('');
    }, 2600);
  }, []);

  // Apply theme to document element
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('japan_guide_theme', theme);
  }, [theme]);

  // Persist favorites
  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favoriteIds));
    } catch (_) {}
  }, [favoriteIds]);

  // Invalidate Leaflet map size when desktop sidebar collapses/expands
  useEffect(() => {
    mapControlsRef.current?.invalidateSize?.();
  }, [isDesktopSidebarCollapsed]);

  const handleToggleFavorite = useCallback((spot) => {
    if (!spot?.id) return;
    setFavoriteIds((prev) => {
      const exists = prev.includes(spot.id);
      if (exists) {
        showToast(`已從收藏移除「${spot.name}」`);
        return prev.filter((id) => id !== spot.id);
      } else {
        showToast(`已收藏「${spot.name}」`);
        return [spot.id, ...prev];
      }
    });
  }, [showToast]);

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

  // Compute Category Counts (Tier 1)
  const categoryCounts = useMemo(() => {
    const counts = { all: spots.length };
    spots.forEach((s) => {
      counts[s.category] = (counts[s.category] || 0) + 1;
    });
    return counts;
  }, [spots]);

  // Compute Subcategory Counts (Tier 2)
  const subcategoryCounts = useMemo(() => {
    const counts = {};
    spots.forEach((s) => {
      if (s.subcategory) {
        if (selectedCategory === 'all' || s.category === selectedCategory) {
          counts[s.subcategory] = (counts[s.subcategory] || 0) + 1;
        }
      }
    });
    return counts;
  }, [spots, selectedCategory]);

  // Compute Brand Counts for all brands across all categories (Tier 3)
  const brandCounts = useMemo(() => {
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
  }, [spots, selectedCategory, selectedSubcategory]);

  // Filter and Sort Spots
  const filteredSpots = useMemo(() => {
    return spots
      .map((spot) => {
        let dist = Infinity;
        if (selectedStation && spot.lat && spot.lng) {
          dist = calculateDistance(selectedStation.lat, selectedStation.lng, spot.lat, spot.lng);
        }
        return { ...spot, currentDistance: dist };
      })
      .filter((spot) => {
        // Favorites Filter
        if (showFavoritesOnly && !favoriteSet.has(spot.id)) {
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

        // Station Radius Filter (if a station is selected, filter within 3.5km, with distance priority)
        if (selectedStation && spot.currentDistance > 3500) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (selectedStation) {
          return a.currentDistance - b.currentDistance;
        }
        return (a.walkMinutes || 5) - (b.walkMinutes || 5);
      });
  }, [
    spots,
    showFavoritesOnly,
    favoriteSet,
    searchQuery,
    selectedCategory,
    selectedSubcategory,
    selectedBrand,
    selectedRegion,
    selectedPrefecture,
    walkFilter,
    selectedStation
  ]);

  // Filter spots within visible map viewport when syncWithMapBounds is enabled
  const inBoundsSpots = useMemo(() => {
    if (!syncWithMapBounds || !mapViewport) {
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
  }, [filteredSpots, syncWithMapBounds, mapViewport, selectedStation]);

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
      setIsMobileDrawerCollapsed(false);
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

  // Select spot from MapSearchBar (guarantees visibility on map & flies directly to it)
  const handleSearchSelectSpot = useCallback((spot) => {
    if (!spot) return;
    // Clear filters that might hide the chosen spot
    setShowFavoritesOnly(false);
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedSubcategory('all');
    setSelectedBrand('all');
    setSelectedRegion('全部地區');
    setSelectedPrefecture('全部都道府縣');
    setWalkFilter('all');
    setSelectedStation(null);
    setHasUserInteracted(true);
    setSelectedSpot(spot);

    if (spot.lat && spot.lng) {
      mapControlsRef.current?.flyTo?.(spot.lat, spot.lng, 16);
    }
  }, []);

  // Select station from search or WelcomeExplorer
  const handleSelectStation = useCallback((st) => {
    if (!st) return;
    setSearchQuery('');
    setShowFavoritesOnly(false);
    setSelectedStation(st);
    if (st.region) setSelectedRegion(st.region);
    if (st.prefecture) setSelectedPrefecture(st.prefecture);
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

  // Submit free-text keyword search on map
  const handleSubmitKeywordSearch = useCallback((q) => {
    const trimmed = (q || '').trim();
    setSearchQuery(trimmed);
    if (!trimmed) return;
    setShowFavoritesOnly(false);
    setSelectedStation(null);
    setHasUserInteracted(true);

    // Find matching spots and smoothly fit map bounds to them
    const matches = spots.filter((s) => matchesSpotQuery(s, trimmed));
    if (matches.length > 0) {
      mapControlsRef.current?.fitSpotsBounds?.(matches);
      showToast(`找到 ${matches.length.toLocaleString()} 處與「${trimmed}」相符的地標`);
    } else {
      showToast(`找不到與「${trimmed}」相符的地標`);
    }
  }, [spots, showToast]);

  // Quick category chip toggle on map (再按一次取消則清空地圖，不顯示全部)
  const handleQuickCategoryToggle = useCallback((catId) => {
    const isDeselecting = selectedCategory === catId && !showFavoritesOnly;
    if (isDeselecting) {
      setSelectedCategory('all');
      setSelectedSubcategory('all');
      setSelectedBrand('all');
      setSelectedSpot(null);
      const hasOtherFilter =
        selectedRegion !== '全部地區' ||
        selectedPrefecture !== '全部都道府縣' ||
        walkFilter !== 'all' ||
        Boolean(searchQuery.trim()) ||
        Boolean(selectedStation);
      if (!hasOtherFilter) {
        setHasUserInteracted(false);
      }
      return;
    }

    setShowFavoritesOnly(false);
    setSelectedCategory(catId);
    setSelectedSubcategory('all');
    setSelectedBrand('all');
    setHasUserInteracted(true);
  }, [
    selectedCategory,
    showFavoritesOnly,
    selectedRegion,
    selectedPrefecture,
    walkFilter,
    searchQuery,
    selectedStation
  ]);

  // Toggle Favorites view (再次點擊取消收藏篩選時，若無其他條件亦清空地圖)
  const handleToggleFavoritesOnly = useCallback(() => {
    setShowFavoritesOnly((prev) => {
      const next = !prev;
      if (next) {
        setHasUserInteracted(true);
        setSyncWithMapBounds(false);
        const favSpots = spots.filter((s) => favoriteSet.has(s.id));
        if (favSpots.length > 0) {
          mapControlsRef.current?.fitSpotsBounds?.(favSpots);
        } else {
          showToast('目前尚無收藏地標，點擊卡片上的愛心即可加入');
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
          Boolean(selectedStation);
        if (!hasOtherFilter) {
          setSelectedSpot(null);
          setHasUserInteracted(false);
        }
      }
      return next;
    });
  }, [
    spots,
    favoriteSet,
    showToast,
    selectedCategory,
    selectedSubcategory,
    selectedBrand,
    selectedRegion,
    selectedPrefecture,
    walkFilter,
    searchQuery,
    selectedStation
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
    if (searchQuery.trim()) c++;
    if (selectedStation) c++;
    if (showFavoritesOnly) c++;
    return c;
  }, [
    selectedCategory,
    selectedSubcategory,
    selectedBrand,
    selectedRegion,
    selectedPrefecture,
    walkFilter,
    searchQuery,
    selectedStation,
    showFavoritesOnly
  ]);

  const hasActiveFilter = activeFilterCount > 0 || Boolean(selectedSpot);
  const isExploreMode = !hasActiveFilter && !hasUserInteracted;

  // Reset all filters
  const handleResetAllFilters = () => {
    setSelectedCategory('all');
    setSelectedSubcategory('all');
    setSelectedBrand('all');
    setSelectedRegion('全部地區');
    setSelectedPrefecture('全部都道府縣');
    setWalkFilter('all');
    setSearchQuery('');
    setShowFavoritesOnly(false);
    setSelectedStation(null);
    setSelectedSpot(null);
    setVisibleLimit(100);
    setHasUserInteracted(false);
  };

  // Mobile drawer touch swipe handlers
  const handleDrawerTouchStart = (e) => {
    touchStartYRef.current = e.touches?.[0]?.clientY ?? null;
  };

  const handleDrawerTouchEnd = (e) => {
    if (touchStartYRef.current === null) return;
    const endY = e.changedTouches?.[0]?.clientY ?? touchStartYRef.current;
    const deltaY = endY - touchStartYRef.current;
    touchStartYRef.current = null;
    if (deltaY < -35) {
      setIsMobileDrawerCollapsed(false);
    } else if (deltaY > 35) {
      setIsMobileDrawerCollapsed(true);
    }
  };

  // Visible spots capped at 100 per load to optimize DOM & memory resources
  const visibleSpots = useMemo(() => {
    return inBoundsSpots.slice(0, visibleLimit);
  }, [inBoundsSpots, visibleLimit]);

  return (
    <div className="app-container">
      {/* Top Navbar */}
      <Navbar
        totalSpots={spots.length}
        currentCategory={selectedCategory}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        favoritesCount={favoriteIds.length}
        showFavoritesOnly={showFavoritesOnly}
        onToggleFavoritesOnly={handleToggleFavoritesOnly}
      />

      {/* Main Body */}
      <div className="main-content">
        {/* Left Sidebar: Controls and Spot Cards */}
        <aside
          className={`sidebar ${isMobileDrawerCollapsed ? 'collapsed' : ''} ${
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

          {/* Mobile Drawer Grab Handle & Status Bar (supports tap + swipe) */}
          <div
            className="mobile-drawer-header-bar"
            onClick={() => setIsMobileDrawerCollapsed((prev) => !prev)}
            onTouchStart={handleDrawerTouchStart}
            onTouchEnd={handleDrawerTouchEnd}
            role="button"
            tabIndex={0}
            aria-label={isMobileDrawerCollapsed ? '展開列表' : '收合列表'}
          >
            <div className="mobile-drawer-handle" />
            <div className="mobile-drawer-status-summary">
              <span className="drawer-status-text">
                {showFavoritesOnly ? (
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
                {isMobileDrawerCollapsed ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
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
                totalSpots={spots.length}
                stations={stations}
                categoryCounts={categoryCounts}
                onSelectCategory={(cat) => {
                  setSelectedCategory(cat);
                  setSelectedSubcategory('all');
                  setSelectedBrand('all');
                  setHasUserInteracted(true);
                }}
                onSelectStation={handleSelectStation}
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
                  </div>
                )}

                {/* Active Station Focus Banner */}
                {selectedStation && (
                  <div className="active-station-banner">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0 }}>
                      <Train size={15} style={{ flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        已聚焦 <strong>{selectedStation.name}</strong> 生活圈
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
              {selectedSpot && (
                <div className="selected-spot-inspector">
                  <div className="inspector-card">
                    <div className="inspector-header">
                      <span className="inspector-badge">
                        <span>📍 地圖選取商家</span>
                        <span style={{ opacity: 0.75 }}>•</span>
                        <span>{selectedSpot.brand || selectedSpot.category}</span>
                      </span>
                      <div className="inspector-header-actions">
                        <button
                          type="button"
                          className={`inspector-icon-btn ${favoriteSet.has(selectedSpot.id) ? 'favorited' : ''}`}
                          onClick={() => handleToggleFavorite(selectedSpot)}
                          title={favoriteSet.has(selectedSpot.id) ? '取消收藏' : '加入收藏'}
                          aria-label="收藏此地標"
                        >
                          <Heart
                            size={14}
                            fill={favoriteSet.has(selectedSpot.id) ? '#e11d48' : 'none'}
                            color={favoriteSet.has(selectedSpot.id) ? '#e11d48' : 'currentColor'}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedSpot(null)}
                          className="inspector-close-btn"
                          title="解除聚焦"
                        >
                          <X size={14} />
                          <span>關閉</span>
                        </button>
                      </div>
                    </div>

                    <h3 className="inspector-title">{selectedSpot.name}</h3>
                    {selectedSpot.nameJa && selectedSpot.nameJa !== selectedSpot.name && (
                      <p className="inspector-subname">{selectedSpot.nameJa}</p>
                    )}

                    {/* Address with 1-click Copy */}
                    <div className="inspector-address-row">
                      <MapPin size={13} className="inspector-pin-icon" />
                      <span className="inspector-address-text">
                        {selectedSpot.address || `${selectedSpot.prefecture} (無詳細地址)`}
                      </span>
                      {selectedSpot.address && (
                        <button
                          type="button"
                          className="inspector-copy-btn"
                          onClick={() => handleCopyAddress(selectedSpot.address)}
                          title="複製地址"
                        >
                          {copiedAddress ? <Check size={12} /> : <Copy size={12} />}
                          <span>{copiedAddress ? '已複製' : '複製'}</span>
                        </button>
                      )}
                    </div>

                    {/* Nearest Station */}
                    {selectedSpot.nearestStation && (
                      <div className="inspector-station-pill">
                        <Train size={13} />
                        <span>
                          鄰近 <strong>{selectedSpot.nearestStation}</strong> (步行約 {selectedSpot.walkMinutes || 3} 分鐘)
                        </span>
                      </div>
                    )}

                    {/* Action Buttons */}
                    <div className="inspector-actions">
                      <a
                        href={buildWalkingNavUrl(selectedSpot, selectedStation)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-action btn-primary"
                      >
                        <Navigation size={13} />
                        <span>步行導航</span>
                      </a>
                      {selectedSpot.bookingUrl && (
                        <a
                          href={selectedSpot.bookingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-action btn-secondary"
                        >
                          <ExternalLink size={13} />
                          <span>前往官網</span>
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
                          onSelect={handleSelectSpot}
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
            spots={spots}
            mapViewport={mapViewport}
            activeSearchQuery={searchQuery}
            selectedCategory={selectedCategory}
            showFavoritesOnly={showFavoritesOnly}
            favoritesCount={favoriteIds.length}
            onSelectStation={handleSelectStation}
            onSelectSpot={handleSearchSelectSpot}
            onSelectBrandOrCategory={handleSearchSelectBrandOrCategory}
            onSelectPrefecture={handleSelectPrefectureAndFly}
            onSubmitKeyword={handleSubmitKeywordSearch}
            onClearSearch={() => {
              setSearchQuery('');
              setSelectedStation(null);
              const hasOtherFilter =
                selectedCategory !== 'all' ||
                selectedSubcategory !== 'all' ||
                selectedBrand !== 'all' ||
                selectedRegion !== '全部地區' ||
                selectedPrefecture !== '全部都道府縣' ||
                walkFilter !== 'all' ||
                showFavoritesOnly;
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
            onSelectSpot={handleSelectSpot}
            onViewportChange={(vp) => setMapViewport(vp)}
            syncWithMapBounds={syncWithMapBounds}
            mapControlsRef={mapControlsRef}
            theme={theme}
            onNotify={showToast}
          />

          {/* Subtle Toast Notification */}
          {toastMessage && (
            <div className="map-toast" role="status" aria-live="polite">
              {toastMessage}
            </div>
          )}

          {/* Mobile Spot Floating Mini Preview Card */}
          {selectedSpot && isMobileDrawerCollapsed && (
            <div
              className="mobile-spot-preview-card"
              onClick={() => setIsMobileDrawerCollapsed(false)}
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
              onClick={() => setIsMobileDrawerCollapsed((prev) => !prev)}
              aria-label={isMobileDrawerCollapsed ? '查看列表' : '查看地圖'}
            >
              {isMobileDrawerCollapsed ? (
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
    </div>
  );
}
