import React, { useEffect, useRef, useState } from 'react';
import { Locate, RotateCcw, ZoomIn, ZoomOut, Layers, MapPinPlus, Compass, MoreHorizontal } from 'lucide-react';
import { MAPLIBRE_STYLE_PROVIDERS } from '../utils/mapGeoJson.js';

export default function MapFloatingControls({
  showLayerMenu,
  onToggleLayerMenu,
  onCloseLayerMenu,
  effectiveStyleKey,
  onSelectStyle,
  is3DMode,
  onToggle3D,
  onResetNorth,
  isPinDropMode,
  onTogglePinDrop,
  hasManualPinHandler,
  isLocating,
  onLocateMe,
  onResetJapan,
  onZoomIn,
  onZoomOut
}) {
  const layerWrapRef = useRef(null);
  const moreWrapRef = useRef(null);
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  useEffect(() => {
    if (!showMoreMenu) return undefined;
    const handlePointerDown = (e) => {
      if (moreWrapRef.current && !moreWrapRef.current.contains(e.target)) {
        setShowMoreMenu(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setShowMoreMenu(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showMoreMenu]);

  useEffect(() => {
    if (!showLayerMenu) return undefined;
    const handlePointerDown = (e) => {
      if (layerWrapRef.current && !layerWrapRef.current.contains(e.target)) {
        onCloseLayerMenu?.();
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onCloseLayerMenu?.();
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showLayerMenu, onCloseLayerMenu]);

  return (
    <div className="map-floating-panel">
      <div ref={layerWrapRef} style={{ position: 'relative' }}>
        <button
          className="map-control-btn"
          onClick={onToggleLayerMenu}
          title="切換地圖圖層風格"
          aria-label="切換地圖圖層風格"
          aria-expanded={showLayerMenu}
        >
          <Layers size={18} color="var(--primary-text, #00489d)" />
        </button>

        {showLayerMenu && (
          <div
            role="menu"
            style={{
              position: 'absolute',
              top: 0,
              right: '48px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: '12px',
              boxShadow: 'var(--shadow-lg)',
              padding: '0.4rem',
              width: 'min(235px, calc(100vw - 72px))',
              zIndex: 1100,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.3rem'
            }}
          >
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700, padding: '0.2rem 0.5rem' }}>
              選擇向量 / 官方地圖圖資
            </div>
            {Object.values(MAPLIBRE_STYLE_PROVIDERS).map((p) => (
              <button
                key={p.id}
                role="menuitem"
                onClick={() => onSelectStyle(p.id)}
                style={{
                  background: effectiveStyleKey === p.id ? 'var(--primary-light)' : 'transparent',
                  color: effectiveStyleKey === p.id ? 'var(--primary-text)' : 'var(--text-main)',
                  border: 'none',
                  textAlign: 'left',
                  padding: '0.45rem 0.6rem',
                  borderRadius: '6px',
                  fontSize: '0.78rem',
                  fontWeight: effectiveStyleKey === p.id ? 700 : 500,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}
              >
                <span>{p.name}</span>
                {effectiveStyleKey === p.id && <span style={{ fontSize: '0.75rem' }}>✓</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      <button
        className={`map-control-btn desktop-only map-3d-btn ${is3DMode ? 'active-3d' : ''}`}
        onClick={onToggle3D}
        title={is3DMode ? '切換回 2D 平面視角' : '切換為 3D 立體建築視角'}
        aria-label="切換 2D / 3D 視角"
        aria-pressed={is3DMode}
      >
        <span>{is3DMode ? '2D' : '3D'}</span>
      </button>

      <button
        className="map-control-btn desktop-only"
        onClick={onResetNorth}
        title="指北針歸零（重設旋轉與傾角）"
        aria-label="重設正北方向"
      >
        <Compass size={17} />
      </button>

      {hasManualPinHandler && (
        <button
          className={`map-control-btn desktop-only ${isPinDropMode ? 'active-pin-drop' : ''}`}
          onClick={onTogglePinDrop}
          title="在地圖手動插針建立自訂私房點（或桌機右鍵／手機長按地圖）"
          aria-label="手動插針建立私房點"
          aria-pressed={isPinDropMode}
        >
          <MapPinPlus size={18} color={isPinDropMode ? '#ffffff' : 'var(--pin-accent, #7c3aed)'} />
        </button>
      )}

      <button
        className={`map-control-btn ${isLocating ? 'locating' : ''}`}
        onClick={onLocateMe}
        title="定位我的目前位置"
        aria-label="定位我的目前位置"
      >
        <Locate size={18} color="var(--primary-text)" />
      </button>
      <button className="map-control-btn desktop-only" onClick={onResetJapan} title="重設地圖檢視全日本" aria-label="重設地圖檢視全日本">
        <RotateCcw size={16} />
      </button>
      <button className="map-control-btn map-zoom-btn desktop-only" onClick={onZoomIn} title="放大" aria-label="放大地圖">
        <ZoomIn size={18} />
      </button>
      <button className="map-control-btn map-zoom-btn desktop-only" onClick={onZoomOut} title="縮小" aria-label="縮小地圖">
        <ZoomOut size={18} />
      </button>

      <div ref={moreWrapRef} className="mobile-only" style={{ position: 'relative' }}>
        <button
          type="button"
          className="map-control-btn"
          onClick={() => setShowMoreMenu((prev) => !prev)}
          aria-label="更多地圖工具"
          aria-expanded={showMoreMenu}
        >
          <MoreHorizontal size={18} />
        </button>
        {showMoreMenu && (
          <div className="map-more-popover" role="menu">
            <button type="button" role="menuitem" onClick={() => { onToggle3D?.(); setShowMoreMenu(false); }}>
              <span>{is3DMode ? '切回 2D 視角' : '切換 3D 建築視角'}</span>
            </button>
            <button type="button" role="menuitem" onClick={() => { onResetNorth?.(); setShowMoreMenu(false); }}>
              <Compass size={14} /><span>指北針歸零</span>
            </button>
            <button type="button" role="menuitem" onClick={() => { onResetJapan?.(); setShowMoreMenu(false); }}>
              <RotateCcw size={14} /><span>日本全覽</span>
            </button>
            {hasManualPinHandler && (
              <button type="button" role="menuitem" onClick={() => { onTogglePinDrop?.(); setShowMoreMenu(false); }}>
                <MapPinPlus size={14} /><span>{isPinDropMode ? '取消插針模式' : '手動插針私房點'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
