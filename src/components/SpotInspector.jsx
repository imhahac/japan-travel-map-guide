import React, { useMemo, useState } from 'react';
import {
  MapPin,
  Train,
  X,
  Heart,
  Copy,
  Check,
  Navigation,
  ExternalLink,
  StickyNote,
  Globe,
  Star,
  Utensils,
  Link2,
  CarFront,
  Scale,
  CheckCircle2,
  Share2,
  Clock,
  Phone,
  Eye,
  ChevronLeft,
  ChevronRight,
  Languages,
  Calculator,
  PackageCheck
} from 'lucide-react';
import {
  buildWalkingNavUrl,
  buildGoogleMapSearchUrl,
  buildTabelogSpotSearchUrl,
  isTabelogUrl
} from '../utils/navigation.js';
import { sanitizeHttpUrl, cleanReferenceUrl, sanitizeTelHref } from '../utils/sanitize.js';
import { MAX_NOTE_LEN, MAX_CUSTOM_URL_LEN } from '../utils/collections.js';
import { evaluateJapanOpenStatus } from '../utils/features.js';
import { extractHotelSupplyBundle } from '../utils/hotelCompare.js';

export default function SpotInspector({
  spot,
  allSpots = [],
  selectedStation,
  activeGroup,
  sharedPreview,
  isFavorited,
  isInActiveGroup,
  isVisited = false,
  copiedAddress,
  onToggleFavorite,
  onBatchAddToGroup,
  onToggleVisited,
  onShareSpot,
  onClose,
  onCopyAddress,
  onUpdateNote,
  onUpdateCustomUrl,
  onOpenTaxiCard,
  onOpenEmbedPreview,
  onOpenPhrasebook,
  onOpenCurrencyModal,
  canNavigatePrev = false,
  canNavigateNext = false,
  onNavigateSpot,
  isCompared = false,
  onToggleCompare
}) {
  const [urlDraft, setUrlDraft] = useState(spot?.referenceUrl || '');
  const [urlError, setUrlError] = useState('');

  const hotelSupplyBundle = useMemo(
    () =>
      spot?.category === '飯店' && Array.isArray(allSpots) && allSpots.length > 0
        ? extractHotelSupplyBundle(spot, allSpots, 600)
        : null,
    [spot, allSpots]
  );

  if (!spot) return null;

  const safeRefUrl = sanitizeHttpUrl(spot.referenceUrl);
  const safeBookingUrl = sanitizeHttpUrl(spot.bookingUrl);
  const safeTelHref = sanitizeTelHref(spot.phone);
  const openStatusMeta = evaluateJapanOpenStatus(spot.openingHours);

  return (
    <div className="selected-spot-inspector">
      <div className="inspector-card">
        <div className="inspector-header">
          <span
            className={`inspector-badge ${
              spot.isExternal || spot.isCustom ? 'external' : ''
            }`}
          >
            <span>
              {spot.isCustom
                ? '⭐ 自訂私房點'
                : spot.isExternal
                  ? '🌐 外部地點（未收錄）'
                  : '📍 地圖選取商家'}
            </span>
            {!spot.isExternal && !spot.isCustom && (
              <>
                <span style={{ opacity: 0.75 }}>•</span>
                <span>{spot.brand || spot.category}</span>
                {spot.cuisine && (
                  <>
                    <span style={{ opacity: 0.75 }}>•</span>
                    <span>🍽️ {spot.cuisine}</span>
                  </>
                )}
              </>
            )}
          </span>
          <div className="inspector-header-actions">
            {onNavigateSpot && (
              <div className="inspector-nav-pair">
                <button
                  type="button"
                  className="inspector-icon-btn"
                  disabled={!canNavigatePrev}
                  onClick={() => onNavigateSpot(-1)}
                  title="上一間地標"
                  aria-label="上一間地標"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  className="inspector-icon-btn"
                  disabled={!canNavigateNext}
                  onClick={() => onNavigateSpot(1)}
                  title="下一間地標"
                  aria-label="下一間地標"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
            <button
              type="button"
              className={`inspector-icon-btn ${isFavorited ? 'favorited' : ''}`}
              onClick={() => onToggleFavorite?.(spot)}
              title={isFavorited ? '取消收藏' : '加入收藏'}
              aria-label="收藏此地標"
            >
              <Heart
                size={14}
                fill={isFavorited ? '#e11d48' : 'none'}
                color={isFavorited ? '#e11d48' : 'currentColor'}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inspector-close-btn"
              title="解除聚焦"
            >
              <X size={14} />
              <span>關閉</span>
            </button>
          </div>
        </div>

        <h3 className="inspector-title">{spot.name}</h3>
        {spot.nameJa && spot.nameJa !== spot.name && (
          <p className="inspector-subname">{spot.nameJa}</p>
        )}

        {/* Address with 1-click Copy */}
        <div className="inspector-address-row">
          <MapPin size={13} className="inspector-pin-icon" />
          <span className="inspector-address-text">
            {spot.address || `${spot.prefecture} (無詳細地址)`}
          </span>
          {spot.address && (
            <button
              type="button"
              className="inspector-copy-btn"
              onClick={() => onCopyAddress?.(spot.address)}
              title="複製地址"
            >
              {copiedAddress ? <Check size={12} /> : <Copy size={12} />}
              <span>{copiedAddress ? '已複製' : '複製'}</span>
            </button>
          )}
        </div>

        {/* Nearest Station */}
        {spot.nearestStation && (
          <div className="inspector-station-pill">
            <Train size={13} />
            <span>
              鄰近 <strong>{spot.nearestStation}</strong>
              {Number.isFinite(Number(spot.walkMinutes)) && Number(spot.walkMinutes) > 0
                ? ` (步行約 ${Number(spot.walkMinutes)} 分鐘)`
                : ''}
            </span>
          </div>
        )}

        {/* Structured Opening Hours, Status Notice & Clickable Phone */}
        {(spot.statusNote || spot.openingHours || spot.phone) && (
          <div className="inspector-meta-rows">
            {spot.statusNote && (
              <div className="spot-status-warning">
                ⚠️ {spot.status === 'closing_soon' ? '閉店預告' : '營業異動'}：{spot.statusNote}
              </div>
            )}
            {spot.openingHours && (
              <div
                className={`inspector-hours-row ${
                  /24小時|24時間/.test(spot.openingHours) ? 'is-24h' : ''
                }`}
              >
                <Clock size={13} className="inspector-meta-icon" />
                <span>營業時間：{spot.openingHours}</span>
                {openStatusMeta.label && (
                  <span className={`jst-open-badge status-${openStatusMeta.status}`}>
                    {openStatusMeta.label}
                  </span>
                )}
              </div>
            )}
            {safeTelHref ? (
              <a href={safeTelHref} className="inspector-phone-link" title="撥打門市電話">
                <Phone size={13} className="inspector-meta-icon" />
                <span>{spot.phone}</span>
              </a>
            ) : spot.phone ? (
              <span className="inspector-phone-link">
                <Phone size={13} className="inspector-meta-icon" />
                <span>{spot.phone}</span>
              </span>
            ) : null}
          </div>
        )}

        {/* Personal Short Note for Saved / Shared Spot */}
        {hotelSupplyBundle && hotelSupplyBundle.hasAnyNearby && (
          <div className="hotel-supply-bundle-card">
            <div className="hotel-supply-header">
              <div className="hotel-supply-title">
                <PackageCheck size={14} />
                <span>🎒 周邊 600m 機能補給包</span>
              </div>
              {onBatchAddToGroup && !sharedPreview && (
                <button
                  type="button"
                  className="hotel-supply-batch-btn"
                  onClick={() => onBatchAddToGroup(hotelSupplyBundle.bundleSpots, '飯店周邊補給包')}
                  title="一鍵將此飯店與周邊最近超商、藥妝、宵夜全部加入目前口袋名單分組"
                >
                  一鍵存 {hotelSupplyBundle.bundleSpots.length} 處進口袋
                </button>
              )}
            </div>
            <ul className="hotel-supply-list">
              {hotelSupplyBundle.nearestConvenience && (
                <li>
                  <span className="supply-kind">🏪 超商</span>
                  <span className="supply-name">{hotelSupplyBundle.nearestConvenience.spot.name}</span>
                  <span className="supply-dist">{hotelSupplyBundle.nearestConvenience.distMeters}m</span>
                </li>
              )}
              {hotelSupplyBundle.nearestDrugstore && (
                <li>
                  <span className="supply-kind">💊 藥妝</span>
                  <span className="supply-name">{hotelSupplyBundle.nearestDrugstore.spot.name}</span>
                  <span className="supply-dist">{hotelSupplyBundle.nearestDrugstore.distMeters}m</span>
                </li>
              )}
              {hotelSupplyBundle.diningPick && (
                <li>
                  <span className="supply-kind">{hotelSupplyBundle.nearestLateNight ? '🌙 宵夜' : '🍽️ 餐飲'}</span>
                  <span className="supply-name">{hotelSupplyBundle.diningPick.spot.name}</span>
                  <span className="supply-dist">{hotelSupplyBundle.diningPick.distMeters}m</span>
                </li>
              )}
            </ul>
          </div>
        )}

        {/* Personal Short Note for Saved / Shared Spot */}
        {sharedPreview?.notes?.[spot.id] ? (
          <div className="inspector-note-readonly">
            <StickyNote size={13} />
            <span>旅伴備註：{sharedPreview.notes[spot.id]}</span>
          </div>
        ) : isInActiveGroup && activeGroup ? (
          <div className="inspector-note-editor">
            <StickyNote size={13} className="note-icon" />
            <input
              type="text"
              placeholder={`在「${activeGroup.name}」加上備忘（如：預約 19:00）`}
              value={activeGroup.notes?.[spot.id] || ''}
              maxLength={MAX_NOTE_LEN}
              onChange={(e) => onUpdateNote?.(spot.id, e.target.value)}
            />
          </div>
        ) : null}

        {/* Reference URL Editor for Saved Custom Spot (Tabelog / IG / Website) */}
        {spot.isCustom && isInActiveGroup && !sharedPreview && (
          <div className="inspector-url-editor-wrap">
            <div className="inspector-note-editor inspector-url-editor">
              <Link2 size={13} className="note-icon" />
              <input
                type="url"
                placeholder="貼上 Tabelog / IG / 官網連結（選填，https://...）"
                value={urlDraft}
                maxLength={MAX_CUSTOM_URL_LEN}
                onChange={(e) => {
                  const val = e.target.value;
                  setUrlDraft(val);
                  setUrlError('');
                  const trimmed = val.trim();
                  if (!trimmed) {
                    onUpdateCustomUrl?.(spot.id, '');
                    return;
                  }
                  const cleaned = cleanReferenceUrl(trimmed, MAX_CUSTOM_URL_LEN);
                  if (cleaned) {
                    onUpdateCustomUrl?.(spot.id, cleaned);
                  }
                }}
                onBlur={() => {
                  const trimmed = urlDraft.trim();
                  if (!trimmed) {
                    setUrlError('');
                    return;
                  }
                  const cleaned = cleanReferenceUrl(trimmed, MAX_CUSTOM_URL_LEN);
                  if (cleaned) {
                    setUrlDraft(cleaned);
                    onUpdateCustomUrl?.(spot.id, cleaned);
                    setUrlError('');
                  } else {
                    setUrlError('請輸入以 https:// 開頭的完整有效網址');
                  }
                }}
              />
              {isTabelogUrl(urlDraft) && (
                <span className="tabelog-detected-pill">🍽️ Tabelog</span>
              )}
            </div>
            {urlError && <div className="inspector-url-error">{urlError}</div>}
          </div>
        )}

        {/* Action Buttons: Primary Street Actions vs Secondary Tools */}
        <div className="inspector-actions">
          <div className="inspector-actions-primary">
            {(spot.isExternal || spot.isCustom) && (
              <button
                type="button"
                className={`btn-action ${isInActiveGroup ? 'btn-secondary' : 'btn-custom-save'}`}
                onClick={() => onToggleFavorite?.(spot)}
              >
                <Star size={14} fill={isInActiveGroup ? '#7c3aed' : 'none'} />
                <span>{isInActiveGroup ? '已存私房點' : '存成私房點'}</span>
              </button>
            )}

            <a
              href={buildWalkingNavUrl(spot, null, true)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-action btn-primary"
              title="從手機目前所在位置步行導航前往"
            >
              <Navigation size={14} />
              <span>步行導航</span>
            </a>

            {selectedStation && (
              <a
                href={buildWalkingNavUrl(spot, selectedStation, false)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-action btn-secondary"
                title={`以目前選取的「${selectedStation.name}」為起點規劃步行路線`}
              >
                <Train size={14} />
                <span>從車站出發</span>
              </a>
            )}

            {onOpenTaxiCard && (
              <button
                type="button"
                className="btn-action btn-secondary"
                onClick={() => onOpenTaxiCard(spot)}
                title="全螢幕放大顯示日文店名與地址，方便搭計程車給司機看"
              >
                <CarFront size={14} />
                <span>計程車卡</span>
              </button>
            )}

            {onOpenPhrasebook && (
              <button
                type="button"
                className="btn-action btn-secondary"
                onClick={() => onOpenPhrasebook(spot)}
                title="100% 離線日語指差溝通卡（點餐／退稅／寄放行李）"
              >
                <Languages size={14} />
                <span>日語溝通卡</span>
              </button>
            )}

            {onOpenCurrencyModal && (spot.category === '購物藥妝' || spot.category === '便利商店') && (
              <button
                type="button"
                className="btn-action btn-secondary"
                onClick={() => onOpenCurrencyModal(spot)}
                title="離線計算含/未稅日幣換算與 ¥5,000 免稅湊單"
              >
                <Calculator size={14} />
                <span>免稅試算</span>
              </button>
            )}
          </div>

          <div className="inspector-actions-secondary">
            {spot.category === '飯店' && onToggleCompare && (
              <button
                type="button"
                className={`btn-action ${isCompared ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => onToggleCompare(spot)}
              >
                <Scale size={13} />
                <span>{isCompared ? '已加入比較' : 'PK 比較'}</span>
              </button>
            )}

            {onOpenEmbedPreview && Number.isFinite(spot.lat) && Number.isFinite(spot.lng) && (
              <button
                type="button"
                className="btn-action btn-secondary"
                onClick={() => onOpenEmbedPreview(spot, 'streetview')}
                title="預覽 Google 360° 街景外觀與官方商家卡"
              >
                <Eye size={13} />
                <span>360° 街景</span>
              </button>
            )}

            {onToggleVisited && (
              <button
                type="button"
                className={`btn-action ${isVisited ? 'btn-visited-active' : 'btn-secondary'}`}
                onClick={() => onToggleVisited(spot)}
                title={isVisited ? '取消已去過標記' : '標記為已去過'}
              >
                <CheckCircle2 size={13} />
                <span>{isVisited ? '已去過' : '標記去過'}</span>
              </button>
            )}

            {onShareSpot && !spot.isExternal && (
              <button
                type="button"
                className="btn-action btn-secondary"
                onClick={() => onShareSpot(spot)}
                title="複製此地標直達分享連結"
              >
                <Share2 size={13} />
                <span>分享此店</span>
              </button>
            )}

            {safeRefUrl ? (
              isTabelogUrl(safeRefUrl) ? (
                <a
                  href={safeRefUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-action btn-tabelog"
                >
                  <Utensils size={13} />
                  <span>開啟 Tabelog</span>
                </a>
              ) : (
                <>
                  <a
                    href={safeRefUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-action btn-secondary"
                  >
                    <Link2 size={13} />
                    <span>參考連結</span>
                  </a>
                  <a
                    href={buildTabelogSpotSearchUrl(spot)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-action btn-tabelog"
                  >
                    <Utensils size={13} />
                    <span>Tabelog</span>
                  </a>
                </>
              )
            ) : spot.category === 'Tabelog名店' && safeBookingUrl ? (
              <a
                href={safeBookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-action btn-tabelog"
              >
                <Utensils size={13} />
                <span>Tabelog 原店頁面</span>
              </a>
            ) : spot.category === '美食餐廳' || spot.category === '米其林餐廳' || spot.category === 'Tabelog名店' || spot.isExternal || spot.isCustom ? (
              <a
                href={buildTabelogSpotSearchUrl(spot)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-action btn-tabelog"
              >
                <Utensils size={13} />
                <span>Tabelog 查評分</span>
              </a>
            ) : null}

            {spot.category === 'Tabelog名店' && safeBookingUrl ? null : safeBookingUrl ? (
              <a
                href={safeBookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-action btn-secondary"
              >
                <ExternalLink size={13} />
                <span>前往官網</span>
              </a>
            ) : (
              <a
                href={buildGoogleMapSearchUrl(spot)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-action btn-secondary"
              >
                <Globe size={13} />
                <span>Google Maps</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
