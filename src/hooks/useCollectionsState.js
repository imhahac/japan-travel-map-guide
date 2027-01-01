import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  loadCollectionsState,
  saveCollectionsState,
  getAllSavedSpotIds,
  createGroup,
  renameGroup,
  deleteGroup,
  toggleSpotInGroup,
  batchAddSpotsToGroup,
  setSpotNoteInGroup,
  setCustomSpotUrl,
  reorderSpotInGroup,
  setSpotScheduleInGroup,
  setGroupTripStartDate,
  addManualPinToGroup,
  mergeImportedCollectionsJson,
  toggleVisitedSpot,
  optimizeGroupRouteOrder
} from '../utils/collections.js';

export function useCollectionsState(showToast, onMergeTaxReceipts = null) {
  const [collectionsState, setCollectionsState] = useState(loadCollectionsState);
  const [sharedPreview, setSharedPreview] = useState(null);
  const collectionsStateRef = useRef(collectionsState);

  const quotaWarnedRef = useRef(false);

  useEffect(() => {
    collectionsStateRef.current = collectionsState;
    const result = saveCollectionsState(collectionsState);
    if (result && !result.ok && !quotaWarnedRef.current) {
      quotaWarnedRef.current = true;
      showToast?.('瀏覽器儲存空間已滿或受限，建議匯出 JSON 備份以免遺失變更');
    }
  }, [collectionsState, showToast]);

  const activeGroup = useMemo(
    () =>
      collectionsState.groups.find((g) => g.id === collectionsState.activeGroupId) ||
      collectionsState.groups[0],
    [collectionsState]
  );

  const favoriteSet = useMemo(() => getAllSavedSpotIds(collectionsState), [collectionsState]);
  const visitedSet = useMemo(() => new Set(collectionsState.visitedIds || []), [collectionsState.visitedIds]);
  const activeGroupSpotSet = useMemo(() => new Set(activeGroup?.spotIds || []), [activeGroup]);
  const sharedSpotSet = useMemo(
    () => (sharedPreview ? new Set(sharedPreview.spotIds) : null),
    [sharedPreview]
  );

  const handleToggleFavorite = useCallback((spot) => {
    if (!spot?.id || !activeGroup) return;
    const latestGroup = collectionsStateRef.current?.groups?.find((g) => g.id === activeGroup.id) || activeGroup;
    const isInActive = Array.isArray(latestGroup.spotIds) && latestGroup.spotIds.includes(spot.id);
    setCollectionsState((prev) => toggleSpotInGroup(prev, activeGroup.id, spot.id, spot));
    if (isInActive) {
      showToast?.(`已從「${activeGroup.name}」移除「${spot.name}」`);
    } else if (spot.isExternal || spot.isCustom) {
      showToast?.(`已存為自訂私房點並加入「${activeGroup.name}」：${spot.name}`);
    } else {
      showToast?.(`已加入「${activeGroup.name}」：${spot.name}`);
    }
  }, [activeGroup, showToast]);

  const handleImportSharedPreview = useCallback((onAfterImport) => {
    if (!sharedPreview) return;
    if ((collectionsStateRef.current?.groups?.length || 0) >= 20) {
      showToast?.('已達 20 個口袋名單分組上限，請先刪除一個分組後再匯入');
      return;
    }
    setCollectionsState((prev) => {
      if (prev.groups.length >= 20) return prev;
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
            ? {
                ...g,
                spotIds: [...sharedPreview.spotIds],
                notes: { ...(sharedPreview.notes || {}) },
                ...(sharedPreview.schedule && typeof sharedPreview.schedule === 'object'
                  ? { schedule: { ...sharedPreview.schedule } }
                  : {})
              }
            : g
        )
      };
    });
    const importedName = sharedPreview.name;
    setSharedPreview(null);
    if (window.location.hash.startsWith('#share=')) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
    onAfterImport?.();
    showToast?.(`已匯入「${importedName}」到我的口袋名單`);
  }, [sharedPreview, showToast]);

  const handleCloseSharedPreview = useCallback((onAfterClose) => {
    setSharedPreview(null);
    if (window.location.hash.startsWith('#share=')) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
    onAfterClose?.();
  }, []);

  const handleImportJson = useCallback((rawText) => {
    try {
      const { state: nextState, importedGroupCount, importedTaxReceipts } = mergeImportedCollectionsJson(collectionsStateRef.current, rawText);
      collectionsStateRef.current = nextState;
      setCollectionsState(nextState);
      if (Array.isArray(importedTaxReceipts) && importedTaxReceipts.length > 0 && onMergeTaxReceipts) {
        onMergeTaxReceipts(importedTaxReceipts);
        showToast?.(`成功匯入 ${importedGroupCount} 個口袋名單分組與 ${importedTaxReceipts.length} 筆退稅收據`);
      } else {
        showToast?.(`成功匯入並合併 ${importedGroupCount} 個口袋名單分組`);
      }
      return { ok: true, importedGroupCount };
    } catch (err) {
      const message = err?.message || 'JSON 格式錯誤';
      showToast?.(`匯入失敗：${message}`);
      return { ok: false, error: message };
    }
  }, [showToast, onMergeTaxReceipts]);

  const handleUpdateNote = useCallback((spotId, val) => {
    if (!activeGroup) return;
    setCollectionsState((prev) => setSpotNoteInGroup(prev, activeGroup.id, spotId, val));
  }, [activeGroup]);

  const handleUpdateCustomUrl = useCallback((spotId, url) => {
    setCollectionsState((prev) => setCustomSpotUrl(prev, spotId, url));
  }, []);

  const handleReorderSpot = useCallback((spotId, direction) => {
    if (!activeGroup) return;
    setCollectionsState((prev) => reorderSpotInGroup(prev, activeGroup.id, spotId, direction));
  }, [activeGroup]);

  const handleUpdateSchedule = useCallback((spotId, slotInput) => {
    if (!activeGroup) return;
    setCollectionsState((prev) => setSpotScheduleInGroup(prev, activeGroup.id, spotId, slotInput));
  }, [activeGroup]);

  const handleSetTripStartDate = useCallback((dateStr) => {
    if (!activeGroup) return;
    setCollectionsState((prev) => setGroupTripStartDate(prev, activeGroup.id, dateStr));
  }, [activeGroup]);

  const handleAddManualPin = useCallback((groupId, pinInput) => {
    const res = addManualPinToGroup(collectionsStateRef.current, groupId || activeGroup?.id, pinInput);
    if (!res || !res.spot) return null;
    collectionsStateRef.current = res.state;
    setCollectionsState(res.state);
    showToast?.(`已建立自訂私房點：${res.spot.name}`);
    return res.spot;
  }, [activeGroup, showToast]);

  const handleToggleVisited = useCallback((spot) => {
    if (!spot?.id) return;
    const wasVisited = visitedSet.has(spot.id);
    setCollectionsState((prev) => toggleVisitedSpot(prev, spot.id));
    showToast?.(wasVisited ? `已取消「已去過」標記：${spot.name}` : `已標記為「✅ 已去過」：${spot.name}`);
  }, [visitedSet, showToast]);

  const handleOptimizeRoute = useCallback((spotsById, startPoint = null, targetDay = 'all') => {
    if (!activeGroup) return;
    setCollectionsState((prev) => optimizeGroupRouteOrder(prev, activeGroup.id, spotsById, startPoint, targetDay));
    const daySuffix = targetDay === 'all' ? '全行程' : targetDay === 'unscheduled' ? '未排程項目' : `Day ${targetDay}`;
    showToast?.(`已依步行距離為您完成「${daySuffix}」順路最佳化排序`);
  }, [activeGroup, showToast]);

  const handleBatchAddToGroup = useCallback((spots = [], label = '補給包') => {
    if (!activeGroup || !Array.isArray(spots) || spots.length === 0) return;
    const { state: nextState, addedCount } = batchAddSpotsToGroup(collectionsStateRef.current, activeGroup.id, spots);
    if (addedCount > 0) {
      collectionsStateRef.current = nextState;
      setCollectionsState(nextState);
      showToast?.(`已將「${label}」共 ${addedCount} 個地標加入「${activeGroup.name}」`);
    } else {
      showToast?.(`此${label}全部地標已在「${activeGroup.name}」中`);
    }
  }, [activeGroup, showToast]);

  return {
    collectionsState,
    setCollectionsState,
    sharedPreview,
    setSharedPreview,
    activeGroup,
    favoriteSet,
    visitedSet,
    activeGroupSpotSet,
    sharedSpotSet,
    totalFavoritesCount: favoriteSet.size,
    createGroup: (name) => setCollectionsState((prev) => createGroup(prev, name)),
    renameGroup: (id, name) => setCollectionsState((prev) => renameGroup(prev, id, name)),
    deleteGroup: (id) => setCollectionsState((prev) => deleteGroup(prev, id)),
    handleToggleFavorite,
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
  };
}
