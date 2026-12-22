import React, { useState, useEffect, useCallback, useRef } from 'react';
import { MapPin, Moon, Sun, Sparkles, Heart, RefreshCw, ArrowUpCircle, Languages, Calculator, ReceiptText } from 'lucide-react';
import { checkStaticVersion, applyStaticUpdate } from '../utils/versionCheck.js';

const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.3.0';
const BUILD_HASH = typeof __BUILD_HASH__ !== 'undefined' ? __BUILD_HASH__ : 'local';
const BUILD_TIME = typeof __BUILD_TIME__ !== 'undefined' ? __BUILD_TIME__ : '';

export default function Navbar({
  totalSpots = 0,
  isLoadingData = false,
  theme,
  onToggleTheme,
  favoritesCount = 0,
  showFavoritesOnly = false,
  onToggleFavoritesOnly,
  onOpenPhrasebook,
  onOpenCurrencyModal,
  onOpenReceiptModal,
  receiptsCount = 0
}) {
  const [versionState, setVersionState] = useState({
    status: 'idle', // 'idle' | 'checking' | 'latest' | 'update_available' | 'error'
    remoteVersion: APP_VERSION,
    remoteBuildHash: BUILD_HASH,
    remoteBuildTime: BUILD_TIME
  });
  const [isVersionPopoverOpen, setIsVersionPopoverOpen] = useState(false);
  const lastCheckedRef = useRef(0);
  const versionWrapRef = useRef(null);

  useEffect(() => {
    if (!isVersionPopoverOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsVersionPopoverOpen(false);
    };
    const onPointerDown = (e) => {
      if (versionWrapRef.current && !versionWrapRef.current.contains(e.target)) {
        setIsVersionPopoverOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [isVersionPopoverOpen]);

  const runVersionCheck = useCallback(async () => {
    lastCheckedRef.current = Date.now();
    setVersionState((prev) => ({ ...prev, status: 'checking' }));
    const result = await checkStaticVersion({
      currentVersion: APP_VERSION,
      currentBuildHash: BUILD_HASH
    });
    setVersionState((prev) => ({
      ...prev,
      status: result.status,
      remoteVersion: result.remoteVersion || prev.remoteVersion,
      remoteBuildHash: result.remoteBuildHash || prev.remoteBuildHash,
      remoteBuildTime: result.remoteBuildTime || prev.remoteBuildTime
    }));
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      runVersionCheck();
    }, 300);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastCheckedRef.current > 60000) {
        runVersionCheck();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [runVersionCheck]);

  const buildMetaText = BUILD_TIME ? `Build #${BUILD_HASH} (${BUILD_TIME})` : `Build #${BUILD_HASH}`;

  return (
    <>
      <header className="navbar">
        <div className="brand-section">
          <div className="brand-badge">
            <MapPin size={16} />
            <span>MAP</span>
          </div>
          <div>
            <h1 className="brand-title">
              <span>日本在地導覽地圖</span>
              <span className="version-popover-anchor" ref={versionWrapRef}>
                <button
                  type="button"
                  className="app-version-badge"
                  onClick={() => setIsVersionPopoverOpen((prev) => !prev)}
                  title={`版本 v${APP_VERSION} · ${buildMetaText}（點擊查看版本資訊與檢查更新）`}
                  aria-expanded={isVersionPopoverOpen}
                >
                  v{APP_VERSION}
                </button>
                {versionState.status === 'update_available' && (
                  <button
                    type="button"
                    className="version-status-pill update"
                    onClick={applyStaticUpdate}
                    title={`發現新版本 v${versionState.remoteVersion} (#${versionState.remoteBuildHash})，點擊立即更新`}
                  >
                    <ArrowUpCircle size={12} />
                    <span>發現新版，點此更新</span>
                  </button>
                )}
                {isVersionPopoverOpen && (
                  <div className="version-info-popover" role="dialog" aria-label="靜態建置與離線版本資訊">
                    <div className="version-popover-row">
                      <span>目前版本</span>
                      <strong>v{APP_VERSION} ({buildMetaText})</strong>
                    </div>
                    <div className="version-popover-row">
                      <span>部署狀態</span>
                      <span>
                        {versionState.status === 'update_available'
                          ? `有新版 v${versionState.remoteVersion}`
                          : versionState.status === 'checking'
                            ? '檢查中…'
                            : versionState.status === 'error'
                              ? '暫無法連線檢查'
                              : '已是最新靜態版本'}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn-action btn-secondary version-popover-btn"
                      onClick={runVersionCheck}
                      disabled={versionState.status === 'checking'}
                    >
                      <RefreshCw size={12} className={versionState.status === 'checking' ? 'spinning' : ''} />
                      <span>檢查靜態部署更新</span>
                    </button>
                  </div>
                )}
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

          {onOpenCurrencyModal && (
            <button
              type="button"
              onClick={onOpenCurrencyModal}
              className="nav-phrase-btn"
              title="2026/11 日本新制退稅中心・匯率淨額試算與 0% 免手續費名店"
              aria-label="開啟日幣與退稅攻略中心"
            >
              <Calculator size={15} />
              <span className="desktop-only">退稅／試算</span>
            </button>
          )}

          {onOpenReceiptModal && (
            <button
              type="button"
              onClick={onOpenReceiptModal}
              className="nav-phrase-btn"
              title="2026/11 離境退稅收據紀錄本（追蹤待過海關核驗與退稅入帳）"
              aria-label="開啟退稅收據紀錄本"
            >
              <ReceiptText size={15} />
              <span className="desktop-only">收據本</span>
              {receiptsCount > 0 && (
                <span className="nav-fav-count">{receiptsCount}</span>
              )}
            </button>
          )}

          {onOpenPhrasebook && (
            <button
              type="button"
              onClick={onOpenPhrasebook}
              className="nav-phrase-btn"
              title="100% 離線日語指差溝通卡（點餐／退稅／飯店寄放）"
              aria-label="開啟日語溝通卡"
            >
              <Languages size={15} />
              <span className="desktop-only">日語卡</span>
            </button>
          )}

          {onToggleFavoritesOnly && (
            <button
              type="button"
              onClick={onToggleFavoritesOnly}
              className={`nav-fav-btn ${showFavoritesOnly ? 'active' : ''}`}
              aria-pressed={showFavoritesOnly}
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

      {/* Mobile-only static deploy update banner (only visible when a newer build is detected) */}
      {versionState.status === 'update_available' && (
        <div className="mobile-update-banner" role="status">
          <span>
            發現新版本 <strong>v{versionState.remoteVersion}</strong> (#{versionState.remoteBuildHash})
          </span>
          <button type="button" className="mobile-update-btn" onClick={applyStaticUpdate}>
            <ArrowUpCircle size={13} />
            <span>點此立即更新</span>
          </button>
        </div>
      )}
    </>
  );
}
