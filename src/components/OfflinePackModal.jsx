import React, { useEffect, useRef, useState } from 'react';
import { X, Download, Trash2, CheckCircle2, HardDriveDownload } from 'lucide-react';
import { useModalFocusTrap } from '../utils/focusTrap.js';
import {
  OFFLINE_PACK_DEFINITIONS,
  clearAllOfflinePacks,
  downloadOfflinePack,
  formatBytes,
  isOfflineCacheSupported,
  loadOfflinePackMeta,
  removeOfflinePack
} from '../utils/offlinePacks.js';

export default function OfflinePackModal({ isOpen, onClose, onNotify }) {
  const cardRef = useRef(null);
  const [meta, setMeta] = useState(() => loadOfflinePackMeta());
  const [busyId, setBusyId] = useState('');
  useModalFocusTrap(isOpen, cardRef);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose?.();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const supported = isOfflineCacheSupported();
  const totalBytes = Object.values(meta).reduce((sum, item) => sum + (item?.bytes || 0), 0);

  const handleDownload = async (packId) => {
    setBusyId(packId);
    try {
      const info = await downloadOfflinePack(packId);
      setMeta(loadOfflinePackMeta());
      onNotify?.(`已離線快取完成（${formatBytes(info.bytes)}）`);
    } catch (err) {
      onNotify?.(`離線快取失敗：${err?.message || '請確認網路連線'}`);
    } finally {
      setBusyId('');
    }
  };

  const handleRemove = async (packId) => {
    setBusyId(packId);
    try {
      await removeOfflinePack(packId);
      setMeta(loadOfflinePackMeta());
      onNotify?.('已移除該區域離線快取');
    } catch (err) {
      onNotify?.(`移除快取失敗：${err?.message || '請稍後再試'}`);
    } finally {
      setBusyId('');
    }
  };

  const handleClearAll = async () => {
    setBusyId('__all__');
    try {
      await clearAllOfflinePacks();
      setMeta({});
      onNotify?.('已清除全部離線資料包');
    } catch (err) {
      onNotify?.(`清除快取失敗：${err?.message || '請稍後再試'}`);
    } finally {
      setBusyId('');
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="離線資料包管理"
      onClick={onClose}
    >
      <div
        ref={cardRef}
        onClick={(e) => e.stopPropagation()}
        style={{
          background: 'var(--bg-card)',
          color: 'var(--text-main)',
          border: '1px solid var(--border)',
          borderRadius: '18px',
          maxWidth: '520px',
          width: '92vw',
          maxHeight: '85vh',
          overflowY: 'auto',
          padding: '20px',
          boxShadow: '0 24px 64px rgba(15, 23, 42, 0.32)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-main)' }}>
              <HardDriveDownload size={18} />
              <span>離線資料包管理</span>
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              出發前在 Wi-Fi 下快取目的地分片，地下鐵無訊號也能秒查店家
            </p>
          </div>
          <button
            type="button"
            className="inspector-close-btn"
            onClick={onClose}
            aria-label="關閉離線資料包管理"
            style={{ minWidth: '44px', minHeight: '44px', justifyContent: 'center', flexShrink: 0 }}
          >
            <X size={18} />
          </button>
        </div>

        {!supported && (
          <div style={{ padding: '12px', borderRadius: '10px', background: '#fef3c7', color: '#92400e', fontSize: '0.85rem' }}>
            目前瀏覽器不支援 Cache Storage 離線快取功能。
          </div>
        )}

        {supported && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', padding: '8px 12px', borderRadius: '10px', background: 'var(--bg-soft)', border: '1px solid var(--border)', fontSize: '0.82rem', color: 'var(--text-main)' }}>
              <span>已快取總容量：<strong>{formatBytes(totalBytes)}</strong></span>
              {totalBytes > 0 && (
                <button
                  type="button"
                  disabled={Boolean(busyId)}
                  onClick={handleClearAll}
                  style={{
                    minHeight: '44px',
                    padding: '0 10px',
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--danger-text, #b91c1c)',
                    cursor: 'pointer',
                    fontSize: '0.82rem',
                    fontWeight: 700
                  }}
                >
                  全部清除
                </button>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {OFFLINE_PACK_DEFINITIONS.map((pack) => {
                const info = meta[pack.id];
                const isBusy = busyId === pack.id;
                return (
                  <div
                    key={pack.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      background: 'var(--bg-soft)',
                      border: '1px solid var(--border)'
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-main)' }}>
                        <span>{pack.label}</span>
                        {info && <CheckCircle2 size={14} color="#059669" aria-label="已快取" />}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        {info
                          ? `${formatBytes(info.bytes)}・更新 ${String(info.cachedAt).slice(0, 10)}`
                          : pack.desc}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                      <button
                        type="button"
                        disabled={Boolean(busyId)}
                        onClick={() => handleDownload(pack.id)}
                        style={{
                          minHeight: '44px',
                          padding: '0 12px',
                          borderRadius: '8px',
                          border: '1px solid var(--primary-text, #0369a1)',
                          background: info ? 'transparent' : '#0369a1',
                          color: info ? 'var(--primary-text, #0369a1)' : '#ffffff',
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}
                      >
                        <Download size={14} />
                        <span>{isBusy ? '下載中…' : info ? '更新' : '快取'}</span>
                      </button>
                      {info && (
                        <button
                          type="button"
                          disabled={Boolean(busyId)}
                          onClick={() => handleRemove(pack.id)}
                          aria-label={`移除 ${pack.label} 離線快取`}
                          style={{
                            minHeight: '44px',
                            minWidth: '44px',
                            borderRadius: '8px',
                            border: '1px solid var(--border)',
                            background: 'transparent',
                            color: 'var(--text-muted)',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
