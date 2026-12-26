import { useState, useEffect, useCallback, useRef } from 'react';
import { ALL_SHARD_IDS, getShardIdForSpot, getShardsForFilter, getShardsForViewport } from '../utils/shards.js';
import { loadMetaIndex, loadSearchLite, loadShards, getLoadedShardIds, getLoadedSpotsSnapshot } from '../utils/dataLoader.js';
import { getViewportForPoint } from '../utils/nearby.js';

export function useShardData({
  isExploreMode,
  isNearbyMode,
  userLocation,
  nearbyRadius,
  selectedCategory = 'all',
  selectedSubcategory = 'all',
  selectedBrand = 'all',
  selectedCuisine = 'all',
  selectedRegion,
  selectedPrefecture,
  selectedStation,
  syncWithMapBounds,
  showFavoritesOnly,
  mapViewport,
  showToast
}) {
  const [metaIndex, setMetaIndex] = useState(null);
  const [spots, setSpots] = useState([]);
  const [stations, setStations] = useState([]);
  const [searchLiteSpots, setSearchLiteSpots] = useState(null);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [loadingShardText, setLoadingShardText] = useState('');
  const searchLiteRef = useRef(null);
  const inFlightCountRef = useRef(0);
  const spotsCountRef = useRef(0);
  const bgErrorWarnedRef = useRef(false);
  useEffect(() => {
    spotsCountRef.current = spots.length;
  }, [spots.length]);

  // 1. 首屏僅載入輕量 meta_index.json (~77KB)，零阻塞即時渲染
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
        if (active) {
          setIsLoadingData(false);
          showToast?.('地標索引載入失敗，請檢查網路連線後重新整理');
        }
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  // 按需載入指定分片（具去重與記憶體快取）
  const ensureShardsLoaded = useCallback(async (shardIds) => {
    if (!shardIds || shardIds.length === 0) return getLoadedSpotsSnapshot();
    const loaded = new Set(getLoadedShardIds());
    const missing = [...new Set(shardIds)].filter((id) => !loaded.has(id));
    if (missing.length === 0) {
      const snap = getLoadedSpotsSnapshot();
      if (snap.length !== spotsCountRef.current) {
        setSpots(snap);
      }
      return snap;
    }

    inFlightCountRef.current += 1;
    setLoadingShardText(
      missing.length === 1 ? '正在載入區域資料…' : `正在載入 ${missing.length} 個區域資料…`
    );
    try {
      const merged = await loadShards(missing);
      setSpots(merged);
      return merged;
    } catch {
      showToast?.('部分區域資料載入失敗，請檢查網路連線');
      return getLoadedSpotsSnapshot();
    } finally {
      inFlightCountRef.current = Math.max(0, inFlightCountRef.current - 1);
      if (inFlightCountRef.current === 0) {
        setLoadingShardText('');
      }
    }
  }, [showToast]);

  // 懶載入全站搜尋索引 search_lite.json
  const ensureSearchLiteLoaded = useCallback(async () => {
    if (searchLiteRef.current) return searchLiteRef.current;
    try {
      const lite = await loadSearchLite();
      searchLiteRef.current = lite;
      setSearchLiteSpots(lite);
      return lite;
    } catch {
      return null;
    }
  }, []);

  // 解析一組 spotIds 各自所屬之分片
  const resolveShardsForSpotIds = useCallback(async (spotIds) => {
    if (!spotIds || spotIds.length === 0) return [];
    const builtInIds = spotIds.filter((id) => typeof id === 'string' && !id.startsWith('custom-'));
    if (builtInIds.length === 0) return [];
    const idSet = new Set(builtInIds);
    const lite = await ensureSearchLiteLoaded();
    if (lite && lite.length > 0) {
      const shards = [...new Set(lite.filter((s) => idSet.has(s.id)).map((s) => s.shard).filter(Boolean))];
      return shards;
    }
    return ALL_SHARD_IDS;
  }, [ensureSearchLiteLoaded]);

  // 2. 依目前篩選條件或地圖視野自動按需載入對應分片（使用 async IIFE 避免同步 set-state-in-effect）
  useEffect(() => {
    if (isExploreMode) return undefined;
    let needed = [];
    if (isNearbyMode) {
      if (!userLocation) return undefined;
      needed = getShardsForViewport(getViewportForPoint(userLocation.lat, userLocation.lng, nearbyRadius));
    } else if (selectedPrefecture !== '全部都道府縣' || selectedRegion !== '全部地區') {
      needed = getShardsForFilter({ region: selectedRegion, prefecture: selectedPrefecture });
    } else if (
      !selectedStation &&
      (selectedCategory === 'Tabelog名店' ||
        selectedCategory === '米其林餐廳' ||
        selectedSubcategory !== 'all' ||
        selectedBrand !== 'all' ||
        selectedCuisine !== 'all')
    ) {
      // 稀疏跨區分類／品牌／料理類型載入全部分片，避免因單一區域為 0 筆而誤判無門市
      needed = ALL_SHARD_IDS;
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

    const loaded = new Set(getLoadedShardIds());
    const missing = [...new Set(needed)].filter((id) => !loaded.has(id));
    if (missing.length === 0) {
      const snap = getLoadedSpotsSnapshot();
      if (snap.length !== spotsCountRef.current) {
        Promise.resolve().then(() => setSpots(snap));
      }
      return undefined;
    }

    let cancelled = false;
    (async () => {
      try {
        const merged = await loadShards(missing);
        if (!cancelled) {
          bgErrorWarnedRef.current = false;
          setSpots(merged);
        }
      } catch {
        if (!cancelled && !bgErrorWarnedRef.current) {
          bgErrorWarnedRef.current = true;
          showToast?.('部分區域資料載入失敗，移動地圖後將自動重試');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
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
  ]);

  return {
    metaIndex,
    spots,
    stations,
    searchLiteSpots,
    isLoadingData,
    loadingShardText,
    ensureShardsLoaded,
    ensureSearchLiteLoaded,
    resolveShardsForSpotIds
  };
}
