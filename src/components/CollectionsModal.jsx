import React, { useState, useEffect, useRef, useMemo } from 'react';
import QRCode from 'qrcode';
import {
  X,
  Plus,
  Trash2,
  Share2,
  Copy,
  Check,
  Download,
  Upload,
  FolderHeart,
  QrCode,
  Edit3,
  Trophy,
  Image as ImageIcon,
  HardDrive
} from 'lucide-react';
import {
  encodeSharedCollection,
  exportCollectionsJson,
  exportGroupToCsv,
  exportGroupToKml,
  exportGroupToGpx,
  formatGroupAsItineraryText,
  MAX_QR_URL_LENGTH,
  MAX_GROUP_NAME_LEN
} from '../utils/collections.js';
import { getLoadedShardIds } from '../utils/dataLoader.js';
import {
  computeTravelAchievements,
  renderAchievementCardDataUrl
} from '../utils/achievementCard.js';
import {
  renderItineraryShareCardDataUrl,
  loadQrIntoItineraryCard
} from '../utils/itineraryShareCard.js';
import { ALL_SHARD_IDS } from '../utils/shards.js';
import { useModalFocusTrap } from '../utils/focusTrap.js';
import { loadTaxReceipts, summarizeTaxReceipts } from '../utils/taxReceiptsStorage.js';
import { parseExternalSpotsText } from '../utils/externalImport.js';

export default function CollectionsModal({
  isOpen,
  onClose,
  collectionsState,
  allSpots = [],
  categoryCounts = {},
  spotsById,
  resolveShardsForSpotIds,
  ensureShardsLoaded,
  onSelectGroup,
  onCreateGroup,
  onRenameGroup,
  onDeleteGroup,
  onImportJson,
  onNotify
}) {
  const [newGroupName, setNewGroupName] = useState('');
  const [renamingGroupId, setRenamingGroupId] = useState(null);
  const [renameText, setRenameText] = useState('');
  const [shareUrl, setShareUrl] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrTooLong, setQrTooLong] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [achievementPreviewUrl, setAchievementPreviewUrl] = useState('');
  const [preloadBusy, setPreloadBusy] = useState(false);
  const [preloadSummary, setPreloadSummary] = useState('');
  const [storageEstimateText, setStorageEstimateText] = useState('');
  const [importText, setImportText] = useState('');
  const fileInputRef = useRef(null);
  const modalCardRef = useRef(null);
  const copyTimerRef = useRef(null);

  useModalFocusTrap(isOpen, modalCardRef);

  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  const achievements = useMemo(
    () => computeTravelAchievements(allSpots, collectionsState?.visitedIds || [], categoryCounts),
    [allSpots, collectionsState?.visitedIds, categoryCounts]
  );

  const [preTripSummary] = useState(() => {
    const receipts = loadTaxReceipts();
    const s = summarizeTaxReceipts(receipts);
    const todayKey = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
    return { ...s, todayMs: Date.parse(`${todayKey}T00:00:00Z`) };
  });

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    const visitedIds = collectionsState?.visitedIds || [];
    if (visitedIds.length > 0 && resolveShardsForSpotIds && ensureShardsLoaded) {
      resolveShardsForSpotIds(visitedIds).then((shards) => ensureShardsLoaded(shards)).catch(() => {});
    }
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      navigator.storage.estimate().then((est) => {
        if (typeof est?.usage === 'number') {
          setStorageEstimateText(`${(est.usage / (1024 * 1024)).toFixed(1)} MB`);
        }
      }).catch(() => {});
    }
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose, collectionsState?.visitedIds, resolveShardsForSpotIds, ensureShardsLoaded]);

  const activeGroup = collectionsState?.groups?.find(
    (g) => g.id === collectionsState.activeGroupId
  ) || collectionsState?.groups?.[0];

  // Generate compressed #share= URL & real scannable QR Code whenever active group changes
  useEffect(() => {
    let cancelled = false;
    if (!isOpen || !activeGroup || activeGroup.spotIds.length === 0) {
      return undefined;
    }

    (async () => {
      const shards = resolveShardsForSpotIds ? await resolveShardsForSpotIds(activeGroup.spotIds) : [];
      const token = await encodeSharedCollection(activeGroup, shards, collectionsState.customSpots || {});
      if (cancelled || !token) return;

      const base = `${window.location.origin}${window.location.pathname}`;
      const fullUrl = `${base}#share=${token}`;
      setShareUrl(fullUrl);

      if (fullUrl.length <= MAX_QR_URL_LENGTH) {
        setQrTooLong(false);
        try {
          const dataUrl = await QRCode.toDataURL(fullUrl, {
            width: 184,
            margin: 1,
            color: { dark: '#0f172a', light: '#ffffff' }
          });
          if (!cancelled) setQrDataUrl(dataUrl);
        } catch {
          if (!cancelled) setQrDataUrl('');
        }
      } else {
        setQrTooLong(true);
        setQrDataUrl('');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen, activeGroup, collectionsState?.customSpots, resolveShardsForSpotIds]);

  if (!isOpen || !collectionsState) return null;

  const hasSpotsInActive = Boolean(activeGroup && activeGroup.spotIds.length > 0);
  const displayShareUrl = hasSpotsInActive ? shareUrl : '';
  const displayQrDataUrl = hasSpotsInActive ? qrDataUrl : '';
  const displayQrTooLong = hasSpotsInActive ? qrTooLong : false;

  const handleCreate = (e) => {
    e.preventDefault();
    const trimmed = newGroupName.trim();
    if (!trimmed) return;
    onCreateGroup?.(trimmed);
    setNewGroupName('');
  };

  const handleConfirmRename = (groupId) => {
    const trimmed = renameText.trim();
    if (trimmed) {
      onRenameGroup?.(groupId, trimmed);
    }
    setRenamingGroupId(null);
    setRenameText('');
  };

  const handleCopyShareUrl = () => {
    if (!shareUrl) return;
    navigator.clipboard?.writeText(shareUrl).then(() => {
      setCopiedUrl(true);
      onNotify?.('已複製分享連結（含行程 Day 排程），可直接傳給旅伴開啟！');
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedUrl(false), 1800);
    }).catch(() => {
      onNotify?.('複製失敗，請手動選取網址複製');
    });
  };

  const handleCopyLineText = async () => {
    if (!hasSpotsInActive) return;
    const map = await buildExportSpotsMap();
    const text = formatGroupAsItineraryText(activeGroup, map);
    if (!text) return;
    navigator.clipboard?.writeText(text).then(() => {
      onNotify?.('已複製 LINE 純文字版行程（含 Day / 車站 / Google Maps 連結）！');
    }).catch(() => {
      onNotify?.('無法寫入剪貼簿，建議先匯出 CSV 或 KML');
    });
  };

  const triggerDownload = (content, filename, mimeType) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const content = exportCollectionsJson(collectionsState, { taxReceipts: loadTaxReceipts() });
    triggerDownload(content, `japan-map-collections-${new Date().toISOString().slice(0, 10)}.json`, 'application/json;charset=utf-8');
    onNotify?.('已下載口袋名單與退稅收據 JSON 備份檔');
  };

  const buildExportSpotsMap = async () => {
    const nextMap = new Map(spotsById || []);
    if (activeGroup?.spotIds?.length > 0 && resolveShardsForSpotIds && ensureShardsLoaded) {
      const shards = await resolveShardsForSpotIds(activeGroup.spotIds);
      const loaded = await ensureShardsLoaded(shards);
      loaded.forEach((s) => nextMap.set(s.id, s));
    }
    Object.values(collectionsState?.customSpots || {}).forEach((s) => nextMap.set(s.id, s));
    return nextMap;
  };

  const sanitizeFilename = (name) =>
    String(name || 'japan-map').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'japan-map';

  const handleExportKml = async () => {
    if (!hasSpotsInActive) return;
    const map = await buildExportSpotsMap();
    const kml = exportGroupToKml(activeGroup, map);
    triggerDownload(kml, `${sanitizeFilename(activeGroup.name)}.kml`, 'application/vnd.google-earth.kml+xml;charset=utf-8');
    onNotify?.('已匯出分日圖層 KML（可直接匯入 Google 我的地圖）');
  };

  const handleExportGpx = async () => {
    if (!hasSpotsInActive) return;
    const map = await buildExportSpotsMap();
    const gpx = exportGroupToGpx(activeGroup, map);
    triggerDownload(gpx, `${sanitizeFilename(activeGroup.name)}.gpx`, 'application/gpx+xml;charset=utf-8');
    onNotify?.('已匯出 GPX 軌跡點（適用 Organic Maps / OsmAnd / YAMAP）');
  };

  const handleExportCsv = async () => {
    if (!hasSpotsInActive) return;
    const map = await buildExportSpotsMap();
    const csv = exportGroupToCsv(activeGroup, map);
    triggerDownload(csv, `${sanitizeFilename(activeGroup.name)}.csv`, 'text/csv;charset=utf-8');
    onNotify?.('已匯出 CSV 清單（支援 Excel / Notion）');
  };

  const handlePreloadOfflineRegion = async (label, shardIds) => {
    if (preloadBusy || !ensureShardsLoaded) return;
    setPreloadBusy(true);
    setPreloadSummary(`正在預載「${label}」離線資料...`);
    try {
      await ensureShardsLoaded(shardIds);
      const loadedNow = new Set(getLoadedShardIds());
      const missingShards = (shardIds || []).filter((id) => !loadedNow.has(id));
      if (missingShards.length > 0) {
        throw new Error(`Missing shards: ${missingShards.join(',')}`);
      }
      const [metaRes, liteRes] = await Promise.all([
        fetch('./data/meta_index.json'),
        fetch('./data/search_lite.json')
      ]);
      if (!metaRes.ok || !liteRes.ok) {
        throw new Error('Failed to precache index JSON');
      }
      if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
        const est = await navigator.storage.estimate().catch(() => null);
        if (typeof est?.usage === 'number') {
          setStorageEstimateText(`${(est.usage / (1024 * 1024)).toFixed(1)} MB`);
        }
      }
      setPreloadSummary(`✅ 已完成「${label}」離線快取預載（飛航模式可正常瀏覽與搜尋）`);
      onNotify?.(`已完成「${label}」離線資料預載，無網路時仍可正常查閱`);
    } catch {
      setPreloadSummary(`⚠️ 「${label}」預載部分失敗，請確認網路連線後再試`);
      onNotify?.(`「${label}」離線預載失敗，請確認網路連線`);
    } finally {
      setPreloadBusy(false);
    }
  };

  const handleGenerateAchievementCard = (downloadImmediately = false) => {
    const dataUrl = renderAchievementCardDataUrl(achievements, activeGroup?.name || '我的日本足跡');
    if (!dataUrl) {
      onNotify?.('目前環境不支援生成圖卡');
      return;
    }
    setAchievementPreviewUrl(dataUrl);
    if (downloadImmediately) {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${sanitizeFilename(activeGroup?.name || 'japan-achievements')}-badge.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onNotify?.('已下載旅途成就分享圖卡 (PNG)');
    }
  };

  const handleExportItineraryPng = async () => {
    if (!hasSpotsInActive) return;
    const map = await buildExportSpotsMap();
    const raw = renderItineraryShareCardDataUrl({
      group: activeGroup,
      spotsById: map,
      qrDataUrl: displayQrDataUrl || ''
    });
    const dataUrl = await loadQrIntoItineraryCard(raw);
    if (!dataUrl) {
      onNotify?.('目前環境不支援生成行程圖卡');
      return;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${sanitizeFilename(activeGroup?.name || 'japan-itinerary')}-share.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onNotify?.('已下載每日行程分享圖卡（含 QR Code，可直發 IG / LINE）');
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 500_000) {
      onNotify?.('備份檔案超過 500 KB 上限，請確認檔案正確');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      onImportJson?.(String(reader.result || ''));
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleExternalTextImport = () => {
    const { spots, skipped, error } = parseExternalSpotsText(importText);
    if (error) {
      onNotify?.(`匯入失敗：${error}`);
      return;
    }
    if (spots.length === 0) {
      onNotify?.('未解析到有效日本地點（請確認每行格式為「名稱, Google Maps 網址」或「名稱, 緯度, 經度」）');
      return;
    }
    const targetGroupId = activeGroup?.id || 'grp-import';
    const customSpots = {};
    const notes = {};
    spots.forEach((s) => {
      customSpots[s.id] = s;
      if (s.notes) notes[s.id] = s.notes;
    });
    const payload = {
      version: 2,
      groups: [
        {
          id: targetGroupId,
          name: activeGroup?.name || '外部匯入清單',
          spotIds: spots.map((s) => s.id),
          notes
        }
      ],
      customSpots
    };
    const result = onImportJson?.(JSON.stringify(payload));
    if (result && result.ok === false) return;
    setImportText('');
    onNotify?.(`已成功匯入 ${spots.length} 筆自訂地點${skipped > 0 ? `（略過 ${skipped} 筆無效）` : ''}`);
  };

  return (
    <div className="collections-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="分組口袋名單與分享">
      <div ref={modalCardRef} className="collections-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="collections-modal-header">
          <div className="collections-modal-title-wrap">
            <FolderHeart size={18} color="#e11d48" />
            <div>
              <h3>分組口袋名單與分享</h3>
              <p>免帳號純本機保存，一鍵產生連結 / QR Code 分享給旅伴</p>
            </div>
          </div>
          <button type="button" className="collections-modal-close" onClick={onClose} aria-label="關閉">
            <X size={18} />
          </button>
        </div>

        <div className="collections-modal-body">
          {/* 1. Group Management */}
          <div className="collections-section">
            <div className="collections-section-title">我的行程分組</div>
            <div className="collections-group-list">
              {collectionsState.groups.map((g) => {
                const isActive = g.id === activeGroup?.id;
                const isEditing = renamingGroupId === g.id;
                return (
                  <div
                    key={g.id}
                    className={`collection-group-row ${isActive ? 'active' : ''}`}
                  >
                    {isEditing ? (
                      <div className="collection-rename-wrap">
                        <input
                          type="text"
                          value={renameText}
                          maxLength={MAX_GROUP_NAME_LEN}
                          onChange={(e) => setRenameText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleConfirmRename(g.id);
                            if (e.key === 'Escape') {
                              e.stopPropagation();
                              setRenamingGroupId(null);
                            }
                          }}
                          autoFocus
                        />
                        <button type="button" onClick={() => handleConfirmRename(g.id)}>儲存</button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="collection-group-info collection-group-select-btn"
                          onClick={() => onSelectGroup?.(g.id)}
                          aria-pressed={isActive}
                        >
                          <span className="collection-group-name">{g.name}</span>
                          <span className="collection-group-count">{g.spotIds.length} 處</span>
                        </button>
                        <div className="collection-group-actions">
                          <button
                            type="button"
                            title="重新命名"
                            aria-label={`重新命名 ${g.name}`}
                            onClick={() => {
                              setRenamingGroupId(g.id);
                              setRenameText(g.name);
                            }}
                          >
                            <Edit3 size={13} />
                          </button>
                          {collectionsState.groups.length > 1 && (
                            <button
                              type="button"
                              title="刪除群組"
                              aria-label={`刪除群組 ${g.name}`}
                              className="danger"
                              onClick={() => onDeleteGroup?.(g.id)}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            <form className="collection-create-form" onSubmit={handleCreate}>
              <input
                type="text"
                placeholder="新增分組（如：東京 Day 1、必吃拉麵）"
                value={newGroupName}
                maxLength={MAX_GROUP_NAME_LEN}
                onChange={(e) => setNewGroupName(e.target.value)}
              />
              <button type="submit" disabled={!newGroupName.trim()}>
                <Plus size={14} />
                <span>新增</span>
              </button>
            </form>
          </div>

          {/* 2. Share Active Group (URL + Real QR Code) */}
          <div className="collections-section">
            <div className="collections-section-title">
              <Share2 size={13} />
              <span>分享目前分組「{activeGroup?.name}」</span>
            </div>

            {!hasSpotsInActive ? (
              <div className="collections-empty-share">
                此分組尚無地標，先點擊卡片上的愛心加入地點後即可產生分享連結與 QR Code。
              </div>
            ) : (
              <div className="collections-share-box">
                <div className="share-url-row">
                  <input
                    type="text"
                    readOnly
                    value={displayShareUrl}
                    aria-label="分享網址"
                    onFocus={(e) => e.target.select()}
                  />
                  <button type="button" className="btn-action btn-primary" onClick={handleCopyShareUrl}>
                    {copiedUrl ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedUrl ? '已複製' : '複製連結'}</span>
                  </button>
                </div>

                {displayQrTooLong ? (
                  <div className="share-qr-notice">
                    <QrCode size={15} />
                    <span>此分組地標較多（連結超過 {MAX_QR_URL_LENGTH} 字元），為確保掃描成功已隱藏 QR Code，請直接使用上方「複製連結」或下方「匯出 JSON」。</span>
                  </div>
                ) : displayQrDataUrl && (
                  <div className="share-qr-preview">
                    <img src={displayQrDataUrl} alt={`${activeGroup?.name} 分享 QR Code`} />
                    <span>手機相機掃描即可在地圖開啟此清單</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. Travel Achievements & PNG Export Card */}
          <div className="collections-section">
            <div className="collections-section-title">
              <Trophy size={13} />
              <span>旅途制霸成就卡（已打卡 {achievements.totalVisited} 處）</span>
            </div>
            <div className="achievements-grid">
              {achievements.milestones.map((m) => (
                <div key={m.key} className="achievement-stat-pill">
                  <span className="achievement-stat-label">{m.label}</span>
                  <strong className="achievement-stat-count">
                    {m.visited} / {m.total}
                  </strong>
                </div>
              ))}
            </div>
            <div className="achievements-actions-row">
              <button
                type="button"
                className="btn-action btn-secondary"
                onClick={() => handleGenerateAchievementCard(false)}
              >
                <ImageIcon size={14} />
                <span>預覽成就圖卡</span>
              </button>
              <button
                type="button"
                className="btn-action btn-primary"
                onClick={() => handleGenerateAchievementCard(true)}
              >
                <Download size={14} />
                <span>下載成就 PNG</span>
              </button>
            </div>
            {achievementPreviewUrl && (
              <div className="achievement-preview-box">
                <img src={achievementPreviewUrl} alt="旅途制霸成就圖卡預覽" />
              </div>
            )}
          </div>

          {/* 3.5 Pre-departure Airport & Tax-Free Checklist */}
          <div className="collections-section pretrip-checklist-box" role="region" aria-label="出發前機場與退稅檢核表">
            <div className="collections-section-title">
              <span>✈️ 出發前機場／退稅 Checklist</span>
              {activeGroup?.tripStartDate && (() => {
                const daysLeft = Math.ceil((Date.parse(`${activeGroup.tripStartDate}T00:00:00Z`) - preTripSummary.todayMs) / 86_400_000);
                return Number.isFinite(daysLeft) ? (
                  <span className="pretrip-countdown-pill">
                    {daysLeft > 0 ? `距離出發 ${daysLeft} 天` : daysLeft === 0 ? '今天出發 🎉' : '旅程進行中／已出發'}
                  </span>
                ) : null;
              })()}
            </div>
            <ul className="pretrip-checklist-list">
              <li>✅ 預先下載上方「區域離線包」，抵達機場免漫遊也可查地圖與 110 / 119 緊急電話</li>
              <li>
                {preTripSummary.jprefundPendingCount > 0
                  ? `⚠️ 有 ${preTripSummary.jprefundPendingCount} 筆 JPrefund 單據需先註冊帳號並綁定信用卡`
                  : '✅ 若計畫於 JPrefund 通路消費，記得事前完成護照上傳與信用卡綁定'}
              </li>
              <li>
                {preTripSummary.pendingCustomsCount > 0
                  ? `🧾 尚有 ${preTripSummary.pendingCustomsCount} 筆免稅收據待機場海關掃碼核驗`
                  : '✅ 液體／藥妝超過 100ml 請先托運，海關掃描前勿撕封或丟棄單據'}
              </li>
            </ul>
          </div>

          {/* 4. Pre-trip Offline Region Pack Preloader */}
          {ensureShardsLoaded && (
            <div className="collections-section">
              <div className="collections-section-title">
                <HardDrive size={13} />
                <span>
                  出國前離線包預載{storageEstimateText ? `（目前快取 ${storageEstimateText}）` : ''}
                </span>
              </div>
              <div className="collections-backup-actions">
                <button
                  type="button"
                  className="btn-action btn-secondary"
                  disabled={preloadBusy}
                  onClick={() => handlePreloadOfflineRegion('東京＆關東圈', ['tokyo', 'kanto_other'])}
                >
                  <Download size={14} />
                  <span>預載東京圈</span>
                </button>
                <button
                  type="button"
                  className="btn-action btn-secondary"
                  disabled={preloadBusy}
                  onClick={() => handlePreloadOfflineRegion('大阪＆京都近畿圈', ['kinki'])}
                >
                  <Download size={14} />
                  <span>預載關西圈</span>
                </button>
                <button
                  type="button"
                  className="btn-action btn-primary"
                  disabled={preloadBusy}
                  onClick={() => handlePreloadOfflineRegion('全日本 8 大區', ALL_SHARD_IDS)}
                >
                  <Download size={14} />
                  <span>預載全日本完整離線包</span>
                </button>
              </div>
              {preloadSummary && <p className="offline-preload-status">{preloadSummary}</p>}
            </div>
          )}

          {/* 5. JSON Backup Export / Import */}
          <div className="collections-section">
            <div className="collections-section-title">跨裝置備份與還原</div>
            <div className="collections-backup-actions">
              <button
                type="button"
                className="btn-action btn-primary"
                disabled={!hasSpotsInActive}
                onClick={handleExportItineraryPng}
                title="生成 900x1200 視覺行程分享圖卡（含可掃描 QR Code）"
              >
                <ImageIcon size={14} />
                <span>下載行程分享 PNG 卡</span>
              </button>
              <button
                type="button"
                className="btn-action btn-primary"
                disabled={!hasSpotsInActive}
                onClick={handleCopyLineText}
                title="整理為依天數與時段排序的純文字行程，貼到 LINE 群組最方便"
              >
                <Copy size={14} />
                <span>複製 LINE 文字行程</span>
              </button>
              <button type="button" className="btn-action btn-secondary" onClick={handleExportJson}>
                <Download size={14} />
                <span>匯出 JSON 備份</span>
              </button>
              <button
                type="button"
                className="btn-action btn-secondary"
                disabled={!hasSpotsInActive}
                onClick={handleExportKml}
                title="可匯入 Google My Maps 建立依天數分層的旅遊地圖"
              >
                <Download size={14} />
                <span>匯出 KML (分天)</span>
              </button>
              <button
                type="button"
                className="btn-action btn-secondary"
                disabled={!hasSpotsInActive}
                onClick={handleExportGpx}
                title="匯出 GPX 軌跡點供離線地圖 App 讀取"
              >
                <Download size={14} />
                <span>匯出 GPX</span>
              </button>
              <button
                type="button"
                className="btn-action btn-secondary"
                disabled={!hasSpotsInActive}
                onClick={handleExportCsv}
                title="匯出 UTF-8 CSV 表格供 Excel / Notion 使用"
              >
                <Download size={14} />
                <span>匯出 CSV</span>
              </button>
              <button
                type="button"
                className="btn-action btn-secondary"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={14} />
                <span>匯入 JSON 合併</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                style={{ display: 'none' }}
                onChange={handleFileChange}
              />
            </div>

            <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px dashed var(--border)' }}>
              <label htmlFor="collections-external-import" style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '6px', color: 'var(--text-main)' }}>
                從 Google Maps 連結 / CSV / JSON 批次匯入自訂地點
              </label>
              <textarea
                id="collections-external-import"
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                rows={3}
                placeholder={'每行一筆，例：\n敘敘苑 晴空塔, 35.7101, 139.8107, 東京都墨田区押上1-1-2\n阿夫利 惠比壽, https://www.google.com/maps/@35.6467,139.7101,17z'}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  background: 'var(--bg-soft)',
                  color: 'var(--text-main)',
                  padding: '8px',
                  fontSize: '0.76rem',
                  fontFamily: 'inherit',
                  resize: 'vertical'
                }}
              />
              <button
                type="button"
                className="btn-action btn-secondary"
                disabled={!importText.trim()}
                onClick={handleExternalTextImport}
                style={{ marginTop: '6px' }}
              >
                <Upload size={14} />
                <span>解析並匯入目前分組</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
