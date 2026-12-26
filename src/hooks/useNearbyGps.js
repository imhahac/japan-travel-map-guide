import { useState, useCallback, useRef, useEffect } from 'react';
import { getShardsForViewport } from '../utils/shards.js';
import { isLowAccuracy, getGeolocationErrorMessage, getViewportForPoint } from '../utils/nearby.js';

export function useNearbyGps({
  ensureShardsLoaded,
  mapControlsRef,
  showToast,
  onEnterNearby,
  onExitNearby
}) {
  const [userLocation, setUserLocation] = useState(null);
  const [isNearbyMode, setIsNearbyMode] = useState(false);
  const [nearbyRadius, setNearbyRadius] = useState(1000);
  const [isLocatingNearby, setIsLocatingNearby] = useState(false);
  const isLocatingRef = useRef(false);
  const mountedRef = useRef(true);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestSeqRef.current += 1;
    };
  }, []);

  const toggleNearby = useCallback(() => {
    if (isNearbyMode) {
      requestSeqRef.current += 1;
      setIsNearbyMode(false);
      onExitNearby?.();
      return;
    }

    if (isLocatingNearby || isLocatingRef.current) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast?.('您的裝置或瀏覽器不支援 GPS 定位功能');
      return;
    }

    const reqSeq = ++requestSeqRef.current;
    isLocatingRef.current = true;
    setIsLocatingNearby(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        if (!mountedRef.current || reqSeq !== requestSeqRef.current) {
          isLocatingRef.current = false;
          return;
        }
        isLocatingRef.current = false;
        setIsLocatingNearby(false);
        const { latitude, longitude, accuracy } = pos.coords;
        const loc = { lat: latitude, lng: longitude, accuracy: accuracy || 0 };
        setUserLocation(loc);
        setIsNearbyMode(true);
        onEnterNearby?.();

        mapControlsRef?.current?.flyTo?.(latitude, longitude, 15);
        const nearbyShards = getShardsForViewport(getViewportForPoint(latitude, longitude, 2500));
        const loader = typeof ensureShardsLoaded === 'function' ? ensureShardsLoaded : ensureShardsLoaded?.current;
        await loader?.(nearbyShards);
        if (!mountedRef.current || reqSeq !== requestSeqRef.current) return;

        if (isLowAccuracy(accuracy)) {
          showToast?.(`已定位，但室內誤差約 ±${Math.round(accuracy)}m，距離僅供參考`);
        } else {
          showToast?.('已開啟「我附近」模式，依步行距離由近到遠排序');
        }
      },
      (err) => {
        isLocatingRef.current = false;
        if (!mountedRef.current || reqSeq !== requestSeqRef.current) return;
        setIsLocatingNearby(false);
        showToast?.(getGeolocationErrorMessage(err));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  }, [isNearbyMode, isLocatingNearby, ensureShardsLoaded, mapControlsRef, showToast, onEnterNearby, onExitNearby]);

  return {
    userLocation,
    isNearbyMode,
    setIsNearbyMode,
    nearbyRadius,
    setNearbyRadius,
    isLocatingNearby,
    toggleNearby
  };
}
