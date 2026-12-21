import { useState, useCallback, useRef } from 'react';
import { searchExternalJapanPlaces } from '../utils/externalSearch.js';
import { matchesSpotQuery } from '../utils/search.js';
import { getShardIdForSpot } from '../utils/shards.js';

/**
 * 集中管理全站關鍵字搜尋、線上外部日本地點探索（紫色圖釘）與競爭條件防護序號
 */
export function useExternalSpotSearch({
  spotsRef,
  mapViewportRef,
  mapControlsRef,
  filtersRef,
  setIsNearbyMode,
  setSelectedSpot,
  setHoveredSpotId,
  ensureSearchLiteLoadedRef,
  ensureShardsLoadedRef,
  showToast
}) {
  const [externalPin, setExternalPin] = useState(null);
  const [externalPins, setExternalPins] = useState([]);
  const [sidebarExternalResults, setSidebarExternalResults] = useState([]);
  const [isSidebarSearchingExternal, setIsSidebarSearchingExternal] = useState(false);
  const [sidebarExternalError, setSidebarExternalError] = useState('');
  const searchRequestIdRef = useRef(0);

  const clearExternalOverlays = useCallback(() => {
    setExternalPin(null);
    setExternalPins([]);
    setSidebarExternalResults([]);
    setSidebarExternalError('');
    setSelectedSpot(null);
    setHoveredSpotId(null);
  }, [setSelectedSpot, setHoveredSpotId]);

  const handleSelectExternalSpot = useCallback(async (place) => {
    if (!place || typeof place.lat !== 'number' || typeof place.lng !== 'number') return;
    const f = filtersRef.current;
    f?.setSelectedStation(null);
    setIsNearbyMode(false);
    f?.setShowFavoritesOnly(false);
    f?.setIsRouteMode(false);
    f?.setSearchQuery('');
    setSidebarExternalResults([]);
    setSidebarExternalError('');
    f?.clearConditionFilters();
    setExternalPin(place);
    setSelectedSpot({ ...place });
    f?.setHasUserInteracted(true);
    mapControlsRef.current?.flyTo?.(place.lat, place.lng, 15);
    await ensureShardsLoadedRef.current?.([place.shard || getShardIdForSpot(place)]);
    showToast(`已定位「${place.name}」，可探索周邊 500m / 1km 收錄地標`);
  }, [filtersRef, setIsNearbyMode, setSelectedSpot, mapControlsRef, ensureShardsLoadedRef, showToast]);

  const handleShowAllExternalSpots = useCallback(async (places, queryText = '') => {
    if (!Array.isArray(places) || places.length === 0) return;
    const trimmed = typeof queryText === 'string' ? queryText.trim() : '';
    const f = filtersRef.current;
    f?.setSelectedStation(null);
    setIsNearbyMode(false);
    f?.setShowFavoritesOnly(false);
    f?.setIsRouteMode(false);
    f?.clearConditionFilters();
    if (trimmed) f?.setSearchQuery(trimmed);
    setExternalPin(null);
    setExternalPins(places);
    setSelectedSpot(null);
    f?.setHasUserInteracted(true);
    mapControlsRef.current?.fitSpotsBounds?.(places);
    await ensureShardsLoadedRef.current?.([...new Set(places.map((p) => p.shard || getShardIdForSpot(p)))]);
    showToast(`已在地圖同時標出 ${places.length} 處地點，點擊任一紫色圖釘查看詳情`);
  }, [filtersRef, setIsNearbyMode, setSelectedSpot, mapControlsRef, ensureShardsLoadedRef, showToast]);

  const handleSubmitKeywordSearch = useCallback(async (q) => {
    const reqId = ++searchRequestIdRef.current;
    const trimmed = (q || '').trim();
    const f = filtersRef.current;
    f?.setSearchQuery(trimmed);
    setSidebarExternalResults([]);
    setSidebarExternalError('');
    if (!trimmed) return;
    setIsNearbyMode(false);
    f?.setShowFavoritesOnly(false);
    f?.setIsRouteMode(false);
    f?.setSelectedStation(null);
    f?.setHasUserInteracted(true);

    const lite = await ensureSearchLiteLoadedRef.current?.();
    if (reqId !== searchRequestIdRef.current) return;
    const searchPool = lite && lite.length > 0 ? lite : (spotsRef.current || []);
    const liteMatches = searchPool.filter((s) => matchesSpotQuery(s, trimmed));

    if (liteMatches.length > 0) {
      const merged = await ensureShardsLoadedRef.current?.([...new Set(liteMatches.map((s) => s.shard || getShardIdForSpot(s)))]) || [];
      if (reqId !== searchRequestIdRef.current) return;
      const fullMatches = merged.filter((s) => matchesSpotQuery(s, trimmed));
      mapControlsRef.current?.fitSpotsBounds?.(fullMatches.length > 0 ? fullMatches : liteMatches);
      showToast(`找到 ${liteMatches.length.toLocaleString()} 處與「${trimmed}」相符的地標`);
    } else {
      setIsSidebarSearchingExternal(true);
      try {
        const res = await searchExternalJapanPlaces(trimmed, { center: mapViewportRef.current?.center || null });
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
  }, [spotsRef, mapViewportRef, mapControlsRef, filtersRef, setIsNearbyMode, ensureSearchLiteLoadedRef, ensureShardsLoadedRef, showToast]);

  return {
    externalPin,
    setExternalPin,
    externalPins,
    setExternalPins,
    sidebarExternalResults,
    setSidebarExternalResults,
    isSidebarSearchingExternal,
    sidebarExternalError,
    setSidebarExternalError,
    searchRequestIdRef,
    clearExternalOverlays,
    handleSelectExternalSpot,
    handleShowAllExternalSpots,
    handleSubmitKeywordSearch
  };
}
