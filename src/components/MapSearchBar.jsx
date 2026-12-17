import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Search,
  X,
  Train,
  MapPin,
  Tag,
  Compass,
  Clock,
  Sparkles,
  BedDouble,
  Utensils,
  Award,
  Trophy,
  ShoppingBag,
  Store,
  Heart,
  CornerDownLeft,
  Locate,
  Plane,
  Globe,
  Loader2,
  ExternalLink
} from 'lucide-react';
import { searchMapEntities } from '../utils/search.js';
import { searchExternalJapanPlaces } from '../utils/externalSearch.js';

const RECENT_STORAGE_KEY = 'japan_guide_recent_searches_v1';

const POPULAR_SUGGESTIONS = [
  { label: '新宿站', type: 'keyword' },
  { label: '一蘭拉麵', type: 'keyword' },
  { label: '東橫INN', type: 'keyword' },
  { label: '唐吉訶德', type: 'keyword' },
  { label: '京都站', type: 'keyword' },
  { label: '淺草', type: 'keyword' },
  { label: 'UNIQLO', type: 'keyword' },
  { label: '博多站', type: 'keyword' }
];

const QUICK_MAP_CHIPS = [
  { id: '飯店', label: '飯店旅館', icon: BedDouble, color: '#00489d' },
  { id: '美食餐廳', label: '在地美食', icon: Utensils, color: '#ea580c' },
  { id: '米其林餐廳', label: '米其林餐廳', icon: Award, color: '#991b1b' },
  { id: 'Tabelog名店', label: 'Tabelog 名店', icon: Trophy, color: '#b45309' },
  { id: '購物藥妝', label: '購物藥妝', icon: ShoppingBag, color: '#ca8a04' },
  { id: '便利商店', label: '便利商店', icon: Store, color: '#16a34a' }
];

function loadRecentSearches() {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === 'object' && typeof item.label === 'string' && item.label.trim().length > 0)
      .slice(0, 6);
  } catch {
    return [];
  }
}

function saveRecentSearch(entry) {
  try {
    const current = loadRecentSearches();
    const filtered = current.filter(
      (item) => !(item.type === entry.type && item.label === entry.label)
    );
    const updated = [entry, ...filtered].slice(0, 6);
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
}

export default function MapSearchBar({
  stations = [],
  airports = [],
  spots = [],
  searchIndexSpots = null,
  mapViewport = null,
  activeSearchQuery = '',
  selectedCategory = 'all',
  showFavoritesOnly = false,
  favoritesCount = 0,
  isNearbyMode = false,
  isLocatingNearby = false,
  onSearchFocus,
  onToggleNearby,
  onSelectStation,
  onSelectAirport,
  onSelectSpot,
  onSelectExternalSpot,
  onShowAllExternalSpots,
  onSelectBrandOrCategory,
  onSelectPrefecture,
  onSubmitKeyword,
  onClearSearch,
  onQuickCategoryToggle,
  onToggleFavoritesOnly
}) {
  const [inputValue, setInputValue] = useState(activeSearchQuery || '');
  const [debouncedQuery, setDebouncedQuery] = useState(activeSearchQuery || '');
  const [prevActiveQuery, setPrevActiveQuery] = useState(activeSearchQuery || '');
  const [isOpen, setIsOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const [recentSearches, setRecentSearches] = useState(loadRecentSearches);
  const [externalResults, setExternalResults] = useState([]);
  const [isSearchingExternal, setIsSearchingExternal] = useState(false);
  const [externalError, setExternalError] = useState('');
  const [hasSearchedExternal, setHasSearchedExternal] = useState(false);

  const wrapperRef = useRef(null);
  const inputRef = useRef(null);
  const externalSearchSeqRef = useRef(0);

  // Sync external activeSearchQuery changes without useEffect setState
  const nextActiveQuery = activeSearchQuery || '';
  if (nextActiveQuery !== prevActiveQuery) {
    setPrevActiveQuery(nextActiveQuery);
    setInputValue(nextActiveQuery);
    setDebouncedQuery(nextActiveQuery);
  }

  // Debounce typing for smooth performance across 14,000+ spots
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(inputValue);
    }, 100);
    return () => clearTimeout(timer);
  }, [inputValue]);

  // Global keyboard shortcut: "/" or Cmd/Ctrl + K focuses map search
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      const isEditing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;
      const hasOpenModal = Boolean(
        document.querySelector('.collections-modal-backdrop, .taxi-modal-backdrop, .embed-modal-backdrop, .modal-backdrop')
      );

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
      } else if (e.key === '/' && !isEditing && !hasOpenModal) {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
      }
    };
    document.addEventListener('keydown', handleGlobalKeyDown);
    return () => document.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  // Close dropdown on outside pointerdown (supports touch + mouse)
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleClickOutside);
    return () => document.removeEventListener('pointerdown', handleClickOutside);
  }, []);

  const searchableSpots = searchIndexSpots && searchIndexSpots.length > 0 ? searchIndexSpots : spots;

  const searchResults = useMemo(() => {
    return searchMapEntities(debouncedQuery, {
      stations,
      airports,
      spots: searchableSpots,
      mapViewport,
      limits: { airports: 3, stations: 4, brands: 3, prefectures: 3, spots: 6 }
    });
  }, [debouncedQuery, stations, airports, searchableSpots, mapViewport]);

  // Flatten selectable items for keyboard navigation
  const flatItems = useMemo(() => {
    if (!debouncedQuery.trim()) return [];
    const items = [];
    (searchResults.airports || []).forEach((ap) => items.push({ kind: 'airport', data: ap }));
    searchResults.stations.forEach((st) => items.push({ kind: 'station', data: st }));
    searchResults.brands.forEach((b) => items.push({ kind: 'brand', data: b }));
    searchResults.prefectures.forEach((p) => items.push({ kind: 'prefecture', data: p }));
    searchResults.spots.forEach((s) => items.push({ kind: 'spot', data: s }));
    if (searchResults.totalSpotMatches > 0) {
      items.push({ kind: 'keyword', data: { query: debouncedQuery.trim(), count: searchResults.totalSpotMatches } });
    }
    return items;
  }, [debouncedQuery, searchResults]);

  const recordRecent = (entry) => {
    setRecentSearches(saveRecentSearch(entry));
  };

  const handleTriggerExternalSearch = async () => {
    const q = (debouncedQuery || inputValue || '').trim();
    if (!q) return;
    const seq = ++externalSearchSeqRef.current;
    setIsSearchingExternal(true);
    setExternalError('');
    setHasSearchedExternal(true);
    try {
      const res = await searchExternalJapanPlaces(q, {
        center: mapViewport?.center || null
      });
      if (seq !== externalSearchSeqRef.current) return;
      setExternalResults(res.results || []);
      if (res.error && (!res.results || res.results.length === 0)) {
        setExternalError(res.error);
      }
    } catch {
      if (seq !== externalSearchSeqRef.current) return;
      setExternalResults([]);
      setExternalError('線上搜尋服務暫時無法連線，請改用 Google Maps 搜尋');
    } finally {
      if (seq === externalSearchSeqRef.current) {
        setIsSearchingExternal(false);
      }
    }
  };

  const handleChooseExternalPlace = (place) => {
    setIsOpen(false);
    setHighlightIdx(-1);
    setInputValue(place.name);
    recordRecent({ type: 'external', label: place.name, sub: place.prefecture || '外部地點' });
    onSelectExternalSpot?.(place);
  };

  const handleChooseItem = (item) => {
    setIsOpen(false);
    setHighlightIdx(-1);

    if (item.kind === 'airport') {
      const ap = item.data;
      setInputValue(`${ap.name} (${ap.code})`);
      recordRecent({ type: 'airport', label: ap.name, sub: ap.code });
      (onSelectAirport || onSelectStation)?.(ap);
    } else if (item.kind === 'station') {
      const st = item.data;
      setInputValue(st.name);
      recordRecent({ type: 'station', label: st.name, sub: st.prefecture });
      onSelectStation?.(st);
    } else if (item.kind === 'brand') {
      const b = item.data;
      setInputValue(b.label);
      recordRecent({ type: 'brand', label: b.label, sub: b.category });
      onSelectBrandOrCategory?.(b);
    } else if (item.kind === 'prefecture') {
      const p = item.data;
      setInputValue(p.name);
      recordRecent({ type: 'prefecture', label: p.name, sub: p.region });
      onSelectPrefecture?.(p.name, p.region);
    } else if (item.kind === 'spot') {
      const s = item.data;
      setInputValue(s.name);
      recordRecent({ type: 'spot', label: s.name, sub: s.brand || s.prefecture, spotId: s.id });
      onSelectSpot?.(s);
    } else if (item.kind === 'keyword') {
      const q = item.data.query;
      setInputValue(q);
      recordRecent({ type: 'keyword', label: q, sub: `${item.data.count} 處結果` });
      onSubmitKeyword?.(q);
    }
  };

  const handleRecentClick = (entry) => {
    if (entry.type === 'station') {
      const st = stations.find((s) => s.name === entry.label);
      if (st) {
        handleChooseItem({ kind: 'station', data: st });
        return;
      }
    }
    if (entry.type === 'spot' && entry.spotId) {
      const sp = spots.find((s) => s.id === entry.spotId);
      if (sp) {
        handleChooseItem({ kind: 'spot', data: sp });
        return;
      }
    }
    setInputValue(entry.label);
    setDebouncedQuery(entry.label);
    setIsOpen(false);
    onSubmitKeyword?.(entry.label);
  };

  const handlePopularClick = (label) => {
    const exactStation = stations.find((s) => s.name === label);
    if (exactStation) {
      handleChooseItem({ kind: 'station', data: exactStation });
      return;
    }
    setInputValue(label);
    setDebouncedQuery(label);
    setIsOpen(true);
    inputRef.current?.focus();
  };

  const handleClear = () => {
    setInputValue('');
    setDebouncedQuery('');
    setHighlightIdx(-1);
    onClearSearch?.();
    inputRef.current?.focus();
  };

  const handleKeyDown = (e) => {
    // 避免中文／日文輸入法（IME）選字按 Enter 時提早觸發搜尋
    if (e.nativeEvent?.isComposing || e.keyCode === 229) {
      return;
    }

    if (e.key === 'Escape') {
      setIsOpen(false);
      inputRef.current?.blur();
      return;
    }

    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setIsOpen(true);
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (flatItems.length > 0) {
        setHighlightIdx((prev) => (prev + 1) % flatItems.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (flatItems.length > 0) {
        setHighlightIdx((prev) => (prev - 1 + flatItems.length) % flatItems.length);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightIdx >= 0 && highlightIdx < flatItems.length) {
        handleChooseItem(flatItems[highlightIdx]);
      } else if (inputValue.trim()) {
        if (flatItems.length === 0 && onSelectExternalSpot) {
          setIsOpen(true);
          handleTriggerExternalSearch();
          return;
        }
        const trimmed = inputValue.trim();
        setIsOpen(false);
        recordRecent({ type: 'keyword', label: trimmed, sub: '關鍵字搜尋' });
        onSubmitKeyword?.(trimmed);
      }
    }
  };

  const clearRecentSearches = (e) => {
    e.stopPropagation();
    try {
      localStorage.removeItem(RECENT_STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
    setRecentSearches([]);
  };

  const hasQuery = debouncedQuery.trim().length > 0;
  const trimmedQuery = debouncedQuery.trim();
  const googleMapsFallbackUrl = trimmedQuery
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${trimmedQuery} 日本`)}`
    : '#';
  const hasAnyResult =
    (searchResults.airports && searchResults.airports.length > 0) ||
    searchResults.stations.length > 0 ||
    searchResults.brands.length > 0 ||
    searchResults.prefectures.length > 0 ||
    searchResults.spots.length > 0;

  const renderExternalSearchBlock = (isEmptyLocal) => {
    if (!onSelectExternalSpot || !trimmedQuery) return null;
    return (
      <div className="map-search-external-block">
        {externalResults.length > 0 && (
          <div className="map-search-section">
            <div className="map-search-section-header">
              <span className="section-title">
                <Globe size={12} />
                線上地圖地點（未收錄）
              </span>
              <span className="section-count">共 {externalResults.length} 處</span>
            </div>
            {externalResults.length >= 2 && onShowAllExternalSpots && (
              <div style={{ padding: '0.25rem 0.65rem 0.35rem' }}>
                <button
                  type="button"
                  className="map-search-external-btn"
                  onClick={() => {
                    setIsOpen(false);
                    setHighlightIdx(-1);
                    onShowAllExternalSpots(externalResults, trimmedQuery);
                  }}
                >
                  <MapPin size={13} />
                  <span>在地圖上同時標出這 {externalResults.length} 處</span>
                </button>
              </div>
            )}
            {externalResults.map((place) => (
              <button
                key={place.id}
                type="button"
                className="map-search-item"
                onClick={() => handleChooseExternalPlace(place)}
              >
                <div className="map-search-item-left">
                  <span className="item-icon-badge external">
                    <Globe size={13} />
                  </span>
                  <div className="item-text-col">
                    <span className="item-primary-text">{place.name}</span>
                    <span className="item-secondary-text">
                      {place.address || place.prefecture || '日本地點'}
                    </span>
                  </div>
                </div>
                <span className="external-place-badge">外部地點</span>
              </button>
            ))}
          </div>
        )}

        <div className="map-search-external-actions">
          {!hasSearchedExternal || externalResults.length === 0 ? (
            <button
              type="button"
              className="map-search-external-btn"
              onClick={handleTriggerExternalSearch}
              disabled={isSearchingExternal}
            >
              {isSearchingExternal ? (
                <>
                  <Loader2 size={14} className="spin-icon" />
                  <span>正在線上搜尋日本地圖「{trimmedQuery}」…</span>
                </>
              ) : (
                <>
                  <Globe size={14} />
                  <span>
                    {isEmptyLocal
                      ? `線上搜尋日本真實地點「${trimmedQuery}」`
                      : `找不到想去的店？線上搜尋「${trimmedQuery}」`}
                  </span>
                </>
              )}
            </button>
          ) : null}

          {hasSearchedExternal && !isSearchingExternal && externalResults.length === 0 && (
            <div className="map-search-external-feedback">
              {externalError ||
                '線上地圖查無相符日本地點，建議改用日文或英文店名，或直接用 Google Maps 搜尋。'}
            </div>
          )}

          <div className="map-search-external-footer">
            <span className="external-tip-text">💡 輸入日文或英文店名命中率更高</span>
            <a
              href={googleMapsFallbackUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="map-search-gmaps-link"
              onClick={(e) => e.stopPropagation()}
            >
              <span>直接用 Google Maps 搜尋</span>
              <ExternalLink size={11} />
            </a>
          </div>
        </div>
      </div>
    );
  };

  let runningIndex = 0;

  return (
    <div className="map-search-overlay" ref={wrapperRef}>
      {/* Floating Search Bar */}
      <div className={`map-search-box ${isOpen ? 'focused' : ''}`}>
        <Search size={17} className="map-search-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          className="map-search-input"
          placeholder="搜尋地圖：車站、店名、品牌、地區（如 新宿 一蘭、淺草、東橫INN）"
          aria-label="搜尋地圖地標、車站、品牌或地區"
          value={inputValue}
          onChange={(e) => {
            setInputValue(e.target.value);
            setExternalResults([]);
            setExternalError('');
            setHasSearchedExternal(false);
            setIsSearchingExternal(false);
            setIsOpen(true);
            setHighlightIdx(-1);
          }}
          onFocus={() => {
            setIsOpen(true);
            onSearchFocus?.();
          }}
          onKeyDown={handleKeyDown}
        />

        {inputValue ? (
          <button
            type="button"
            className="map-search-clear-btn"
            onClick={handleClear}
            title="清除搜尋"
            aria-label="清除搜尋"
          >
            <X size={15} />
          </button>
        ) : (
          <kbd className="map-search-shortcut desktop-only" title="按 / 快速搜尋">
            /
          </kbd>
        )}
      </div>

      {/* Quick Category Pills floating on Map */}
      {!isOpen && (
        <div className="map-quick-chips-row" role="toolbar" aria-label="地圖快速分類篩選">
          {onToggleNearby && (
            <button
              type="button"
              className={`map-quick-chip nearby-chip ${isNearbyMode ? 'active' : ''} ${isLocatingNearby ? 'locating' : ''}`}
              disabled={isLocatingNearby}
              aria-pressed={isNearbyMode}
              onClick={() => onToggleNearby()}
              title={isNearbyMode ? '關閉「我附近」定位模式' : '一鍵定位查看我周遭 500m/1km 地標'}
            >
              <Locate size={13} style={{ color: isNearbyMode ? '#ffffff' : '#2563eb' }} />
              <span>{isLocatingNearby ? '定位中…' : '我附近'}</span>
            </button>
          )}
          {QUICK_MAP_CHIPS.map((chip) => {
            const Icon = chip.icon;
            const isActive = selectedCategory === chip.id && !showFavoritesOnly;
            return (
              <button
                key={chip.id}
                type="button"
                className={`map-quick-chip ${isActive ? 'active' : ''}`}
                onClick={() => onQuickCategoryToggle?.(chip.id)}
              >
                <Icon size={13} style={{ color: isActive ? '#ffffff' : chip.color }} />
                <span>{chip.label}</span>
              </button>
            );
          })}
          {favoritesCount > 0 && (
            <button
              type="button"
              className={`map-quick-chip fav-chip ${showFavoritesOnly ? 'active' : ''}`}
              onClick={() => onToggleFavoritesOnly?.()}
            >
              <Heart size={13} fill={showFavoritesOnly ? '#ffffff' : '#e11d48'} color={showFavoritesOnly ? '#ffffff' : '#e11d48'} />
              <span>已收藏 ({favoritesCount})</span>
            </button>
          )}
        </div>
      )}

      {/* Rich Multi-Entity Autocomplete Dropdown */}
      {isOpen && (
        <div className="map-search-dropdown" role="listbox">
          {!hasQuery ? (
            <div className="map-search-empty-panel">
              {recentSearches.length > 0 && (
                <div className="map-search-section">
                  <div className="map-search-section-header">
                    <span className="section-title">
                      <Clock size={12} />
                      最近搜尋
                    </span>
                    <button
                      type="button"
                      className="clear-recent-btn"
                      onClick={clearRecentSearches}
                    >
                      清除
                    </button>
                  </div>
                  <div className="map-search-recent-list">
                    {recentSearches.map((entry, i) => (
                      <button
                        key={`${entry.type}-${entry.label}-${i}`}
                        type="button"
                        className="map-search-item"
                        onClick={() => handleRecentClick(entry)}
                      >
                        <div className="map-search-item-left">
                          <Clock size={14} className="item-muted-icon" />
                          <span className="item-primary-text">{entry.label}</span>
                        </div>
                        {entry.sub && <span className="item-meta-pill">{entry.sub}</span>}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="map-search-section">
                <div className="map-search-section-header">
                  <span className="section-title">
                    <Sparkles size={12} />
                    熱門搜尋建議
                  </span>
                </div>
                <div className="popular-tags-wrap">
                  {POPULAR_SUGGESTIONS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      className="popular-tag-chip"
                      onClick={() => handlePopularClick(item.label)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : !hasAnyResult ? (
            <div className="map-search-results-scroll">
              <div className="map-search-no-result">
                <div className="no-result-title">收錄清單中找不到「{trimmedQuery}」</div>
                <div className="no-result-hint">
                  可點擊下方即時查詢日本真實座標並探索周邊飯店／美食，或改搜車站名（新宿、京都）與品牌
                </div>
              </div>
              {renderExternalSearchBlock(true)}
            </div>
          ) : (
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
                            style={{ backgroundColor: `${b.color || '#00489d'}18`, color: b.color || '#00489d' }}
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
                              {s.walkMinutes ? ` (步行${s.walkMinutes}分)` : ''}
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
          )}
        </div>
      )}
    </div>
  );
}
