import React, { useEffect, useRef, useState } from 'react';
import { X, Eye, MapPin, ExternalLink, WifiOff, RefreshCw } from 'lucide-react';
import {
  getGoogleMapsEmbedKey,
  buildGoogleStreetViewUrl,
  buildGoogleMapSearchUrl,
  buildGoogleEmbedStreetViewUrl,
  buildGoogleEmbedPlaceUrl
} from '../utils/navigation.js';
import { useModalFocusTrap } from '../utils/focusTrap.js';

/**
 * Google Maps Embed API 按需互動預覽視窗（360° 街頭實景 + 官方商家卡）
 * - 零背景流量浪費：僅在點擊展開時掛載 iframe
 * - 不擠壓側欄清單：獨立彈窗呈現並支援手機滿版瀏覽
 * - 雙重優雅降級：無 Key 自動降級為免費 Street View / Google Maps 直達連結；離線顯示明確提示
 */
export default function SpotEmbedModal(props) {
  if (!props.spot) return null;
  return (
    <SpotEmbedModalInner
      key={`${props.spot.id}-${props.initialMode || 'streetview'}`}
      {...props}
    />
  );
}

function SpotEmbedModalInner({
  spot,
  initialMode = 'streetview',
  embedApiKey,
  onClose
}) {
  const modalCardRef = useRef(null);
  const [mode, setMode] = useState(initialMode === 'place' ? 'place' : 'streetview');
  const [forceQueryFallback, setForceQueryFallback] = useState(false);
  const embedKey = `${spot.id}-${mode}-${forceQueryFallback ? 'q' : 'pid'}`;
  const [loadedKey, setLoadedKey] = useState('');
  const [slowKey, setSlowKey] = useState('');
  const embedLoaded = loadedKey === embedKey;
  const embedLoadSlow = slowKey === embedKey;
  const [isOnline, setIsOnline] = useState(
    typeof navigator === 'undefined' ? true : navigator.onLine !== false
  );

  useModalFocusTrap(Boolean(spot), modalCardRef);

  useEffect(() => {
    const timer = setTimeout(() => setSlowKey(embedKey), 6500);
    return () => clearTimeout(timer);
  }, [embedKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!spot) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [spot, onClose]);

  if (!spot) return null;

  const activeKey = embedApiKey !== undefined ? String(embedApiKey || '').trim() : getGoogleMapsEmbedKey();
  const hasEmbedKey = Boolean(activeKey);
  const embedSrc = hasEmbedKey
    ? mode === 'place'
      ? buildGoogleEmbedPlaceUrl(spot, activeKey, { forceQueryFallback })
      : buildGoogleEmbedStreetViewUrl(spot, activeKey)
    : '';

  const streetViewExternalUrl = buildGoogleStreetViewUrl(spot);
  const googlePlaceExternalUrl = buildGoogleMapSearchUrl(spot);

  return (
    <div
      className="embed-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${spot.name} Google 實景預覽`}
      onClick={onClose}
    >
      <div ref={modalCardRef} className="embed-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="embed-modal-header">
          <div className="embed-modal-title-group">
            <h3 className="embed-modal-title">{spot.name}</h3>
            {spot.address && <p className="embed-modal-subtitle">{spot.address}</p>}
          </div>
          <button
            type="button"
            className="embed-modal-close"
            onClick={onClose}
            aria-label="關閉實景預覽"
          >
            <X size={18} />
          </button>
        </div>

        <div className="embed-modal-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'streetview'}
            className={`embed-tab-btn ${mode === 'streetview' ? 'active' : ''}`}
            onClick={() => setMode('streetview')}
          >
            <Eye size={14} />
            <span>360° 街頭實景</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'place'}
            className={`embed-tab-btn ${mode === 'place' ? 'active' : ''}`}
            onClick={() => setMode('place')}
          >
            <MapPin size={14} />
            <span>Google 商家卡</span>
          </button>
        </div>

        <div className="embed-modal-viewport">
          {!isOnline ? (
            <div className="embed-fallback-box">
              <WifiOff size={32} className="embed-fallback-icon" />
              <div className="embed-fallback-title">目前處於離線模式</div>
              <p className="embed-fallback-desc">
                離線狀態無法即時載入 Google 360° 街景或商家資訊，請連線後再試。
              </p>
            </div>
          ) : hasEmbedKey && embedSrc ? (
            <div style={{ position: 'relative', width: '100%', height: '100%' }}>
              <iframe
                key={`${spot.id}-${mode}-${forceQueryFallback ? 'q' : 'pid'}`}
                title={`${spot.name} ${mode === 'place' ? 'Google 商家預覽' : 'Google 360° 街頭實景'}`}
                src={embedSrc}
                className="embed-iframe"
                loading="lazy"
                onLoad={() => setLoadedKey(embedKey)}
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
              {embedLoadSlow && !embedLoaded && (
                <div className="embed-slow-hint">
                  <span>若預覽長時間未顯示或遭網域限制，建議</span>
                  <a href={mode === 'place' ? googlePlaceExternalUrl : streetViewExternalUrl} target="_blank" rel="noopener noreferrer">
                    直接開啟 Google 頁面 ↗
                  </a>
                </div>
              )}
            </div>
          ) : (
            <div className="embed-fallback-box">
              <Eye size={32} className="embed-fallback-icon" />
              <div className="embed-fallback-title">免金鑰快速開啟實景視角</div>
              <p className="embed-fallback-desc">
                目前部署環境未啟用站內 Embed 金鑰，點擊下方按鈕可直接免費開啟 Google 官方實景街景或商家頁確認店門口外觀。
              </p>
              <div className="embed-fallback-actions">
                <a
                  href={streetViewExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-action btn-primary"
                >
                  <Eye size={14} />
                  <span>開啟 Google 360° 街景</span>
                  <ExternalLink size={12} />
                </a>
                <a
                  href={googlePlaceExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-action btn-secondary"
                >
                  <MapPin size={14} />
                  <span>開啟 Google 商家資訊</span>
                  <ExternalLink size={12} />
                </a>
              </div>
            </div>
          )}
        </div>

        <div className="embed-modal-footer">
          {hasEmbedKey && mode === 'place' && spot.googlePlaceId && (
            <button
              type="button"
              className="embed-footer-switch-btn"
              onClick={() => setForceQueryFallback((prev) => !prev)}
            >
              <RefreshCw size={13} />
              <span>
                {forceQueryFallback ? '切回 Place ID 精準鎖定' : '改以「店名＋地址」搜尋'}
              </span>
            </button>
          )}
          <a
            href={mode === 'streetview' ? streetViewExternalUrl : googlePlaceExternalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="embed-footer-ext-link"
          >
            <ExternalLink size={13} />
            <span>在 Google Maps App 開啟</span>
          </a>
        </div>
      </div>
    </div>
  );
}
