import React, { useState, useEffect, useRef } from 'react';
import { X, MapPin, Link2, StickyNote } from 'lucide-react';
import { MAX_CUSTOM_NAME_LEN, MAX_CUSTOM_URL_LEN, MAX_NOTE_LEN } from '../utils/collections.js';
import { cleanReferenceUrl } from '../utils/sanitize.js';
import { isTabelogUrl } from '../utils/navigation.js';
import { useModalFocusTrap } from '../utils/focusTrap.js';

export default function ManualPinModal({
  coords,
  groups = [],
  activeGroupId,
  onSave,
  onClose
}) {
  const formRef = useRef(null);
  const [name, setName] = useState('');
  const [referenceUrl, setReferenceUrl] = useState('');
  const [note, setNote] = useState('');
  const [groupId, setGroupId] = useState(activeGroupId || groups[0]?.id || 'default');
  const [error, setError] = useState('');

  useModalFocusTrap(Boolean(coords), formRef);

  useEffect(() => {
    if (!coords) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [coords, onClose]);

  if (!coords) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('請輸入私房點名稱');
      return;
    }
    const trimmedUrl = referenceUrl.trim();
    let cleanedUrl = '';
    if (trimmedUrl) {
      cleanedUrl = cleanReferenceUrl(trimmedUrl, MAX_CUSTOM_URL_LEN);
      if (!cleanedUrl) {
        setError('參考網址請輸入以 https:// 或 http:// 開頭的有效連結');
        return;
      }
    }
    onSave?.(groupId, {
      name: trimmedName,
      lat: coords.lat,
      lng: coords.lng,
      referenceUrl: cleanedUrl,
      note: note.trim()
    });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="新增地圖手動私房點" onClick={onClose}>
      <form ref={formRef} className="manual-pin-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="manual-pin-header">
          <div className="manual-pin-title">
            <MapPin size={16} color="#7c3aed" />
            <span>在此建立自訂私房點</span>
          </div>
          <button type="button" className="inspector-close-btn" onClick={onClose} aria-label="關閉">
            <X size={15} />
          </button>
        </div>

        <div className="manual-pin-coords">
          座標：{coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
        </div>

        <label className="manual-pin-field">
          <span>地點名稱（必填）</span>
          <input
            type="text"
            autoFocus
            maxLength={MAX_CUSTOM_NAME_LEN}
            placeholder="例如：隱藏版巷弄拉麵、預約民宿"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
          />
        </label>

        <label className="manual-pin-field">
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <Link2 size={12} />
            <span>參考網址（選填：Tabelog / IG / 官網）</span>
            {isTabelogUrl(referenceUrl) && <span className="tabelog-detected-pill">🍽️ Tabelog</span>}
          </span>
          <input
            type="url"
            maxLength={MAX_CUSTOM_URL_LEN}
            placeholder="https://tabelog.com/..."
            value={referenceUrl}
            onChange={(e) => {
              setReferenceUrl(e.target.value);
              setError('');
            }}
          />
        </label>

        <label className="manual-pin-field">
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <StickyNote size={12} />
            <span>個人備註（選填）</span>
          </span>
          <input
            type="text"
            maxLength={MAX_NOTE_LEN}
            placeholder="例如：預約 19:30、必點沾麵"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>

        {groups.length > 0 && (
          <label className="manual-pin-field">
            <span>存入分組</span>
            <select value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.spotIds.length})
                </option>
              ))}
            </select>
          </label>
        )}

        {error && <div className="inspector-url-error">{error}</div>}

        <div className="manual-pin-actions">
          <button type="button" className="btn-action btn-secondary" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="btn-action btn-custom-save">
            ⭐ 建立並存入分組
          </button>
        </div>
      </form>
    </div>
  );
}
