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
  Image as ImageIcon
} from 'lucide-react';
import {
  encodeSharedCollection,
  exportCollectionsJson,
  exportGroupToCsv,
  exportGroupToKml,
  MAX_QR_URL_LENGTH,
  MAX_GROUP_NAME_LEN
} from '../utils/collections.js';
import {
  computeTravelAchievements,
  renderAchievementCardDataUrl
} from '../utils/achievementCard.js';

export default function CollectionsModal({
  isOpen,
  onClose,
  collectionsState,
  allSpots = [],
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
  const fileInputRef = useRef(null);

  const achievements = useMemo(
    () => computeTravelAchievements(allSpots, collectionsState?.visitedIds || []),
    [allSpots, collectionsState?.visitedIds]
  );

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    const visitedIds = collectionsState?.visitedIds || [];
    if (visitedIds.length > 0 && resolveShardsForSpotIds && ensureShardsLoaded) {
      resolveShardsForSpotIds(visitedIds).then((shards) => ensureShardsLoaded(shards)).catch(() => {});
    }
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, collectionsState?.visitedIds, resolveShardsForSpotIds, ensureShardsLoaded]);

  const activeGroup = collectionsState?.groups?.find(
    (g) => g.id === collectionsState.activeGroupId
  ) || collectionsState?.groups?.[0];

  // Generate compressed #share= URL & real scannable QR Code whenever active group changes
  useEffect(() => {
    let cancelled = false;
    if (!isOpen || !activeGroup || activeGroup.spotIds.length === 0) {
      return;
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
      onNotify?.('已複製分享連結，可直接傳給旅伴開啟！');
      setTimeout(() => setCopiedUrl(false), 1800);
    }).catch(() => {
      onNotify?.('複製失敗，請手動選取網址複製');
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
    const content = exportCollectionsJson(collectionsState);
    triggerDownload(content, `japan-map-collections-${new Date().toISOString().slice(0, 10)}.json`, 'application/json;charset=utf-8');
    onNotify?.('已下載口袋名單 JSON 備份檔');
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
    onNotify?.('已匯出 KML（可直接匯入 Google 我的地圖）');
  };

  const handleExportCsv = async () => {
    if (!hasSpotsInActive) return;
    const map = await buildExportSpotsMap();
    const csv = exportGroupToCsv(activeGroup, map);
    triggerDownload(csv, `${sanitizeFilename(activeGroup.name)}.csv`, 'text/csv;charset=utf-8');
    onNotify?.('已匯出 CSV 清單（支援 Excel / Notion）');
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

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onImportJson?.(String(reader.result || ''));
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  return (
    <div className="collections-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="分組口袋名單與分享">
      <div className="collections-modal-card" onClick={(e) => e.stopPropagation()}>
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
                    onClick={() => !isEditing && onSelectGroup?.(g.id)}
                  >
                    {isEditing ? (
                      <div className="collection-rename-wrap" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="text"
                          value={renameText}
                          maxLength={MAX_GROUP_NAME_LEN}
                          onChange={(e) => setRenameText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleConfirmRename(g.id);
                            if (e.key === 'Escape') setRenamingGroupId(null);
                          }}
                          autoFocus
                        />
                        <button type="button" onClick={() => handleConfirmRename(g.id)}>儲存</button>
                      </div>
                    ) : (
                      <>
                        <div className="collection-group-info">
                          <span className="collection-group-name">{g.name}</span>
                          <span className="collection-group-count">{g.spotIds.length} 處</span>
                        </div>
                        <div className="collection-group-actions" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            title="重新命名"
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
                    value={shareUrl}
                    aria-label="分享網址"
                    onFocus={(e) => e.target.select()}
                  />
                  <button type="button" className="btn-action btn-primary" onClick={handleCopyShareUrl}>
                    {copiedUrl ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedUrl ? '已複製' : '複製連結'}</span>
                  </button>
                </div>

                {qrTooLong ? (
                  <div className="share-qr-notice">
                    <QrCode size={15} />
                    <span>此分組地標較多（連結超過 {MAX_QR_URL_LENGTH} 字元），為確保掃描成功已隱藏 QR Code，請直接使用上方「複製連結」或下方「匯出 JSON」。</span>
                  </div>
                ) : qrDataUrl && (
                  <div className="share-qr-preview">
                    <img src={qrDataUrl} alt={`${activeGroup?.name} 分享 QR Code`} />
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

          {/* 4. JSON Backup Export / Import */}
          <div className="collections-section">
            <div className="collections-section-title">跨裝置備份與還原</div>
            <div className="collections-backup-actions">
              <button type="button" className="btn-action btn-secondary" onClick={handleExportJson}>
                <Download size={14} />
                <span>匯出 JSON 備份</span>
              </button>
              <button
                type="button"
                className="btn-action btn-secondary"
                disabled={!hasSpotsInActive}
                onClick={handleExportKml}
                title="可匯入 Google My Maps 建立個人旅遊地圖"
              >
                <Download size={14} />
                <span>匯出 KML</span>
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
          </div>
        </div>
      </div>
    </div>
  );
}
