import React from 'react';
import { MapPin, Moon, Sun, Sparkles, Heart } from 'lucide-react';

const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.2.0';
const BUILD_TIME = typeof __BUILD_TIME__ !== 'undefined' ? __BUILD_TIME__ : '';

export default function Navbar({
  totalSpots = 0,
  isLoadingData = false,
  theme,
  onToggleTheme,
  favoritesCount = 0,
  showFavoritesOnly = false,
  onToggleFavoritesOnly
}) {
  return (
    <header className="navbar">
      <div className="brand-section">
        <div className="brand-badge">
          <MapPin size={16} />
          <span>MAP</span>
        </div>
        <div>
          <h1 className="brand-title">
            <span>日本在地導覽地圖</span>
            <span
              className="app-version-badge"
              title={BUILD_TIME ? `版本 v${APP_VERSION}（建置時間：${BUILD_TIME}）` : `版本 v${APP_VERSION}`}
            >
              v{APP_VERSION}
            </span>
          </h1>
          <p className="brand-subtitle">
            依車站距離快速查找飯店、在地美食與便利生活圈
          </p>
        </div>
      </div>

      <div className="nav-actions">
        {isLoadingData ? (
          <div className="nav-spots-badge desktop-only">
            <Sparkles size={13} color="var(--primary)" />
            <span>載入地標中…</span>
          </div>
        ) : totalSpots > 0 && (
          <div className="nav-spots-badge desktop-only" title="日本全國已收錄門市總數">
            <Sparkles size={13} color="var(--primary)" />
            <span>{totalSpots.toLocaleString()} 處地標</span>
          </div>
        )}

        {onToggleFavoritesOnly && (
          <button
            type="button"
            onClick={onToggleFavoritesOnly}
            className={`nav-fav-btn ${showFavoritesOnly ? 'active' : ''}`}
            title={showFavoritesOnly ? '返回所有地標' : '查看已收藏地標'}
            aria-label="切換收藏清單"
          >
            <Heart
              size={15}
              fill={showFavoritesOnly || favoritesCount > 0 ? (showFavoritesOnly ? '#ffffff' : '#e11d48') : 'none'}
              color={showFavoritesOnly ? '#ffffff' : (favoritesCount > 0 ? '#e11d48' : 'currentColor')}
            />
            <span className="desktop-only">收藏</span>
            {favoritesCount > 0 && (
              <span className="nav-fav-count">{favoritesCount}</span>
            )}
          </button>
        )}

        <button
          onClick={onToggleTheme}
          className="map-control-btn theme-toggle-btn"
          title="切換深淺色主題"
          aria-label="切換主題"
        >
          {theme === 'dark' ? <Sun size={17} color="#f59e0b" /> : <Moon size={17} color="var(--text-muted)" />}
        </button>
      </div>
    </header>
  );
}
