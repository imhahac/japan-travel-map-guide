import { useEffect, useRef, useState } from 'react';
import { parseFilterUrlParams, buildFilterUrlSearch } from '../utils/urlState.js';
import { matchesSpotQuery, normalizeRegion, PREFECTURE_CENTERS, REGION_CENTERS } from '../utils/search.js';
import { getShardIdForSpot } from '../utils/shards.js';
import { decodeSharedCollection } from '../utils/collections.js';
import AIRPORTS_DATA from '../data/airports.json';

/**
 * 同步 #share= 旅伴分享網址與 ?cat=&spot= 查詢參數之還原及寫回
 */
export function useUrlShareSync({
  stations,
  filters,
  selectedSpot,
  setSelectedSpot,
  sharedPreview,
  setSharedPreview,
  customSpots,
  mapControlsRef,
  ensureShardsLoaded,
  ensureSearchLiteLoaded,
  resolveShardsForSpotIds,
  showToast
}) {
  const hasAppliedUrlParamsRef = useRef(false);
  const hasResolvedUrlStationRef = useRef(false);
  const pendingUrlSpotIdRef = useRef('');
  const isMountedRef = useRef(true);
  const customSpotsRef = useRef(customSpots);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  useEffect(() => {
    customSpotsRef.current = customSpots;
  }, [customSpots]);
  const [urlSyncNonce, setUrlSyncNonce] = useState(0);

  const {
    selectedCategory, setSelectedCategory,
    selectedSubcategory, setSelectedSubcategory,
    selectedBrand, setSelectedBrand,
    selectedCuisine, setSelectedCuisine,
    selectedRegion, setSelectedRegion,
    selectedPrefecture, setSelectedPrefecture,
    walkFilter, setWalkFilter,
    contextScene, setContextScene,
    openNowOnly, setOpenNowOnly,
    searchQuery, setSearchQuery,
    selectedStation, setSelectedStation,
    setShowFavoritesOnly,
    setIsRouteMode,
    setHasUserInteracted,
    setSyncWithMapBounds
  } = filters;

  useEffect(() => {
    if (selectedSpot?.id && pendingUrlSpotIdRef.current && pendingUrlSpotIdRef.current !== selectedSpot.id) {
      pendingUrlSpotIdRef.current = '';
    }
  }, [selectedSpot?.id]);

  // 1. Parse #share=... URL hash
  useEffect(() => {
    let cancelled = false;
    let shareSeq = 0;
    const parseShareHash = async () => {
      const hash = window.location.hash || '';
      if (!hash.startsWith('#share=')) return;
      const mySeq = ++shareSeq;
      const decoded = await decodeSharedCollection(hash.slice('#share='.length));
      if (cancelled || mySeq !== shareSeq) return;
      if (!decoded) {
        showToast('分享連結格式無效或已損毀');
        return;
      }
      setSharedPreview(decoded);
      setShowFavoritesOnly(false);
      setIsRouteMode(false);
      setHasUserInteracted(true);
      setSyncWithMapBounds(false);

      const targetShards = decoded.shards.length > 0 ? decoded.shards : await resolveShardsForSpotIds(decoded.spotIds);
      if (cancelled || mySeq !== shareSeq) return;
      const merged = await ensureShardsLoaded(targetShards);
      if (cancelled || mySeq !== shareSeq) return;
      const sharedCustomList = Object.values(decoded.customSpots || {});
      const matched = [
        ...merged.filter((s) => decoded.spotIds.includes(s.id)),
        ...sharedCustomList.filter((s) => decoded.spotIds.includes(s.id))
      ];
      if (matched.length > 0) mapControlsRef.current?.fitSpotsBounds?.(matched);
      showToast(`已載入旅伴分享清單「${decoded.name}」(${decoded.spotIds.length} 處)`);
    };

    parseShareHash();
    const onHashChange = () => {
      if (!cancelled) parseShareHash();
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      cancelled = true;
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [
    ensureShardsLoaded,
    resolveShardsForSpotIds,
    mapControlsRef,
    showToast,
    setSharedPreview,
    setShowFavoritesOnly,
    setIsRouteMode,
    setHasUserInteracted,
    setSyncWithMapBounds
  ]);

  // 2. Restore URL query params immediately (#share= takes precedence); resolve station once stations load
  useEffect(() => {
    if (window.location.hash.startsWith('#share=')) {
      hasAppliedUrlParamsRef.current = true;
      return;
    }

    const urlState = parseFilterUrlParams(window.location.search);
    if (!urlState) {
      hasAppliedUrlParamsRef.current = true;
      return;
    }

    if (hasAppliedUrlParamsRef.current) {
      if (urlState.station && !hasResolvedUrlStationRef.current && stations.length > 0) {
        hasResolvedUrlStationRef.current = true;
        const found =
          stations.find((s) => s.name === urlState.station) ||
          AIRPORTS_DATA.find((a) => a.name === urlState.station || a.code === urlState.station);
        if (found) setSelectedStation(found);
      }
      return;
    }

    hasAppliedUrlParamsRef.current = true;
    pendingUrlSpotIdRef.current = urlState.spotId || '';
    Promise.resolve().then(() => {
      if (!isMountedRef.current) return;
      if (urlState.category) setSelectedCategory(urlState.category);
      if (urlState.subcategory) setSelectedSubcategory(urlState.subcategory);
      if (urlState.brand) setSelectedBrand(urlState.brand);
      if (urlState.cuisine) setSelectedCuisine(urlState.cuisine);
      if (urlState.prefecture) {
        setSelectedPrefecture(urlState.prefecture);
        const inferred = normalizeRegion('', urlState.prefecture);
        if (inferred && inferred !== '其他') {
          setSelectedRegion(inferred);
        } else if (urlState.region) {
          setSelectedRegion(urlState.region);
        }
      } else if (urlState.region) {
        setSelectedRegion(urlState.region);
      }
      if (urlState.walkFilter) setWalkFilter(urlState.walkFilter);
      if (urlState.contextScene) setContextScene(urlState.contextScene);
      if (urlState.openNowOnly) setOpenNowOnly(true);
      if (urlState.searchQuery) setSearchQuery(urlState.searchQuery);

      if (urlState.station) {
        const airportFound = AIRPORTS_DATA.find((a) => a.name === urlState.station || a.code === urlState.station);
        const stationFound = stations.length > 0 ? stations.find((s) => s.name === urlState.station) : null;
        if (stationFound || airportFound) {
          hasResolvedUrlStationRef.current = true;
          setSelectedStation(stationFound || airportFound);
        } else if (stations.length > 0) {
          hasResolvedUrlStationRef.current = true;
        }
      }

      if (urlState.spotId) {
        const customMatch = customSpotsRef.current?.[urlState.spotId];
        if (customMatch) {
          pendingUrlSpotIdRef.current = '';
          setSelectedSpot(customMatch);
          setUrlSyncNonce((n) => n + 1);
          if (customMatch.lat && customMatch.lng) mapControlsRef.current?.flyTo?.(customMatch.lat, customMatch.lng, 16);
        } else {
          ensureSearchLiteLoaded()
            .then(async (lite) => {
              if (!isMountedRef.current || pendingUrlSpotIdRef.current !== urlState.spotId) return;
              const target = lite?.find((s) => s.id === urlState.spotId);
              if (!target) {
                pendingUrlSpotIdRef.current = '';
                setUrlSyncNonce((n) => n + 1);
                showToast('找不到指定的地標，可能已下架或連結有誤');
                return;
              }
              const merged = await ensureShardsLoaded([target.shard || getShardIdForSpot(target)]);
              if (!isMountedRef.current || pendingUrlSpotIdRef.current !== urlState.spotId) return;
              pendingUrlSpotIdRef.current = '';
              const fullSpot = merged.find((s) => s.id === urlState.spotId) || target;
              setSelectedSpot(fullSpot);
              setUrlSyncNonce((n) => n + 1);
              if (fullSpot.lat && fullSpot.lng) mapControlsRef.current?.flyTo?.(fullSpot.lat, fullSpot.lng, 16);
            })
            .catch(() => {
              if (!isMountedRef.current) return;
              pendingUrlSpotIdRef.current = '';
              setUrlSyncNonce((n) => n + 1);
              showToast('目前離線或網路不穩，無法載入該分享地標');
            });
        }
      } else if (!urlState.station && urlState.searchQuery) {
        ensureSearchLiteLoaded()
          .then(async (lite) => {
            if (!isMountedRef.current || !lite || lite.length === 0) return;
            const matches = lite.filter((s) => matchesSpotQuery(s, urlState.searchQuery));
            if (matches.length > 0) {
              const merged = await ensureShardsLoaded([...new Set(matches.map((s) => s.shard || getShardIdForSpot(s)))]);
              if (!isMountedRef.current) return;
              const fullMatches = merged.filter((s) => matchesSpotQuery(s, urlState.searchQuery));
              mapControlsRef.current?.fitSpotsBounds?.(fullMatches.length > 0 ? fullMatches : matches);
            }
          })
          .catch(() => {
            // Silently ignore search index prefetch error offline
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
  }, [
    stations,
    ensureSearchLiteLoaded,
    ensureShardsLoaded,
    mapControlsRef,
    showToast,
    setSelectedSpot,
    setSelectedCategory,
    setSelectedSubcategory,
    setSelectedBrand,
    setSelectedCuisine,
    setSelectedRegion,
    setSelectedPrefecture,
    setWalkFilter,
    setContextScene,
    setOpenNowOnly,
    setSearchQuery,
    setSelectedStation,
    setHasUserInteracted
  ]);

  // 3. Sync filter state back to URL query bar via replaceState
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
      contextScene,
      openNowOnly,
      selectedStation,
      searchQuery,
      selectedSpotId:
        (selectedSpot && !selectedSpot.isExternal ? selectedSpot.id : '') ||
        pendingUrlSpotIdRef.current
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
    contextScene,
    openNowOnly,
    selectedStation,
    searchQuery,
    selectedSpot,
    urlSyncNonce
  ]);
}
