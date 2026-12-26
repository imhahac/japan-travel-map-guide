import React, { useState } from 'react';
import {
  Train,
  Navigation,
  Phone,
  ExternalLink,
  MapPin,
  Heart,
  BedDouble,
  Utensils,
  ShoppingBag,
  Store,
  Star,
  Scale,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  Share2,
  Clock,
  AlertTriangle
} from 'lucide-react';
import { buildWalkingNavUrl, buildGoogleMapSearchUrl } from '../utils/navigation.js';
import { calculateDistance } from '../utils/geo.js';
import { sanitizeHttpUrl, sanitizeTelHref } from '../utils/sanitize.js';
import { formatDistanceWalk } from '../utils/nearby.js';
import { evaluateJapanOpenStatus, extractSpotFeatures } from '../utils/features.js';
import {
  SCHEDULE_SLOTS,
  SCHEDULE_SLOT_LABELS,
  MAX_SCHEDULE_DAY,
  checkScheduleConflict
} from '../utils/collections.js';

function getCategoryPlaceholderMeta(spot) {
  if (spot.isCustom || spot.category === '自訂私房點') {
    return {
      gradient: 'linear-gradient(135deg, #6d28d9 0%, #8b5cf6 100%)',
      Icon: Star,
      label: spot.brand || '自訂私房點'
    };
  }
  if (spot.category === '米其林餐廳') {
    return {
      gradient: 'linear-gradient(135deg, #7f1d1d 0%, #991b1b 55%, #b45309 100%)',
      Icon: Utensils,
      label: spot.brand || spot.subcategory || '米其林餐廳'
    };
  }
  if (spot.category === 'Tabelog名店') {
    return {
      gradient: 'linear-gradient(135deg, #92400e 0%, #b45309 55%, #d97706 100%)',
      Icon: Utensils,
      label: spot.brand || spot.subcategory || 'Tabelog 名店'
    };
  }
  if (spot.category === '美食餐廳') {
    const isRamen = spot.subcategory === '拉麵' || spot.subcategory === '日式拉麵' || /拉麵|ラーメン|神座|一蘭|一風堂|六厘舎|舎鈴|AFURI/.test(spot.brand || spot.name || '');
    return {
      gradient: isRamen
        ? 'linear-gradient(135deg, #991b1b 0%, #dc2626 55%, #ea580c 100%)'
        : 'linear-gradient(135deg, #c2410c 0%, #ea580c 60%, #f59e0b 100%)',
      Icon: Utensils,
      label: spot.brand || spot.subcategory || '在地美食'
    };
  }
  if (spot.category === '購物藥妝') {
    return {
      gradient: 'linear-gradient(135deg, #1d4ed8 0%, #7c3aed 100%)',
      Icon: ShoppingBag,
      label: spot.brand || spot.subcategory || '購物藥妝'
    };
  }
  if (spot.category === '便利商店') {
    return {
      gradient: 'linear-gradient(135deg, #15803d 0%, #16a34a 100%)',
      Icon: Store,
      label: spot.brand || '便利商店'
    };
  }
  const HOTEL_GRADIENTS = {
    APA飯店: 'linear-gradient(135deg, #92400e 0%, #d97706 100%)',
    'Super Hotel': 'linear-gradient(135deg, #3f6212 0%, #65a30d 100%)',
    'Dormy Inn': 'linear-gradient(135deg, #115e59 0%, #0d9488 100%)',
    御宿野乃: 'linear-gradient(135deg, #881337 0%, #9f1239 100%)'
  };
  return {
    gradient: HOTEL_GRADIENTS[spot.brand] || 'linear-gradient(135deg, #003575 0%, #00489d 60%, #1a68d1 100%)',
    Icon: BedDouble,
    label: spot.brand === '御宿野乃' ? '御宿 野乃' : (spot.brand || '商務飯店')
  };
}

function getBookingButtonLabel(spot) {
  if (spot.category === '飯店') return '官方預約';
  if (spot.category === '美食餐廳' || spot.category === '米其林餐廳') return '官方資訊';
  if (spot.category === 'Tabelog名店') return 'Tabelog';
  if (spot.category === '購物藥妝' || spot.category === '便利商店') return '官方門市';
  return '前往官網';
}

export default function SpotCard({
  spot,
  isSelected,
  selectedStation,
  userLocation = null,
  isNearbyMode = false,
  onSelect,
  onHover,
  isFavorite = false,
  onToggleFavorite,
  isVisited = false,
  onToggleVisited,
  onShareSpot,
  isCompared = false,
  onToggleCompare,
  routeIndex = null,
  totalRouteCount = 0,
  legInfo = null,
  onMoveRoute,
  scheduleEntry = null,
  onUpdateSchedule
}) {
  const [failedImgUrl, setFailedImgUrl] = useState('');
  const openStatusMeta = evaluateJapanOpenStatus(spot.openingHours);
  const spotFeatures = spot.category === '購物藥妝' ? extractSpotFeatures(spot) : [];
  const isZeroTaxFee = spotFeatures.includes('zero_tax_fee');
  const scheduleConflict = routeIndex !== null ? checkScheduleConflict(spot, scheduleEntry) : null;

  // Calculate distance from GPS location (Nearby Mode) or selected station
  let distText = '';
  if (isNearbyMode && userLocation && spot.lat && spot.lng) {
    const distMeters = typeof spot.distanceToUser === 'number' && Number.isFinite(spot.distanceToUser)
      ? spot.distanceToUser
      : calculateDistance(userLocation.lat, userLocation.lng, spot.lat, spot.lng);
    distText = `距我 ${formatDistanceWalk(distMeters)}`;
  } else if (selectedStation && spot.lat && spot.lng) {
    const distMeters = calculateDistance(selectedStation.lat, selectedStation.lng, spot.lat, spot.lng);
    distText = `距 ${selectedStation.name} ${formatDistanceWalk(distMeters)}`;
  }

  // Google Maps Smart Walking Navigation URL (預設目前位置 GPS 出發，避免誤錨舊搜尋車站)
  const navUrl = buildWalkingNavUrl(spot, null, true);
  const safeImageUrl = sanitizeHttpUrl(spot.imageUrl);
  const isRealPhoto = Boolean(safeImageUrl) && !/images\.unsplash\.com/i.test(safeImageUrl) && failedImgUrl !== safeImageUrl;
  const showRealImage = Boolean(safeImageUrl) && failedImgUrl !== safeImageUrl;
  const safeBookingUrl = sanitizeHttpUrl(spot.bookingUrl);
  const safeGoogleMapUrl = sanitizeHttpUrl(spot.googleMapUrl) || buildGoogleMapSearchUrl(spot);
  const safeTelHref = sanitizeTelHref(spot.phone);
  const placeholder = getCategoryPlaceholderMeta(spot);
  const PlaceholderIcon = placeholder.Icon;
  const bookingLabel = getBookingButtonLabel(spot);
  const spotTagsArr = Array.isArray(spot.tags)
    ? spot.tags
    : typeof spot.tags === 'string'
      ? spot.tags.split(/[,，]/).map((t) => t.trim())
      : [];
  const priceBadge = spotTagsArr.find((t) => /^¥{1,4}$/.test(t)) || '';

  return (
    <div
      className={`spot-card ${isSelected ? 'selected' : ''} ${isRealPhoto ? 'has-real-photo' : 'no-real-photo'}`}
      data-cat={spot.category || ''}
      onClick={() => onSelect(spot)}
      onMouseEnter={() => onHover?.(spot.id)}
      onMouseLeave={() => onHover?.(null)}
    >
      <div className="card-image-box">
        {showRealImage ? (
          <img
            src={safeImageUrl}
            alt={spot.name}
            className="card-img"
            loading="lazy"
            onError={() => setFailedImgUrl(safeImageUrl)}
          />
        ) : (
          <div
            className="card-img-placeholder"
            style={{ background: placeholder.gradient }}
            aria-hidden="true"
          >
            <div className="card-placeholder-icon-wrap">
              <PlaceholderIcon size={28} strokeWidth={2} color="#ffffff" />
            </div>
            <span className="card-placeholder-label">{placeholder.label}</span>
            {spot.subcategory && spot.subcategory !== placeholder.label && (
              <span className="card-placeholder-sub">{spot.subcategory}</span>
            )}
          </div>
        )}

        <div className="card-top-badges">
          {routeIndex !== null && (
            <span className="badge-route-num" title={`行程第 ${routeIndex + 1} 站`}>
              {routeIndex + 1}
            </span>
          )}
          <span className="badge-brand">{spot.brand || spot.category}</span>
          {isZeroTaxFee && (
            <span className="badge-zero-taxfee" title="2026 新制 0% 免退稅系統手續費友善門市">
              💎 0%退稅費
            </span>
          )}
          {spot.cuisine && (
            <span className="badge-cuisine">🍽️ {spot.cuisine}</span>
          )}
          {(() => {
            const tagsArr = Array.isArray(spot.tags)
              ? spot.tags
              : typeof spot.tags === 'string'
                ? spot.tags.split(/[,，]/).map((t) => t.trim())
                : [];
            const price = tagsArr.find((t) => /^¥{1,4}$/.test(t));
            return price ? <span className="badge-price">{price}</span> : null;
          })()}
          {spot.nearestStation !== '周邊生活圈' && Number.isFinite(spot.walkMinutes) && spot.walkMinutes > 0 && !distText && (
            <span className="badge-walk">
              步行 {spot.walkMinutes} 分
            </span>
          )}
          {isVisited && (
            <span className="badge-visited" title="已標記去過">
              ✓ 已去過
            </span>
          )}
        </div>

        <div className="card-top-right-btns">
          {onToggleVisited && (
            <button
              type="button"
              className={`card-visited-btn ${isVisited ? 'is-visited' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleVisited(spot);
              }}
              title={isVisited ? '取消已去過標記' : '標記為已去過'}
              aria-label={isVisited ? '取消已去過標記' : '標記為已去過'}
            >
              <CheckCircle2 size={13} />
            </button>
          )}
          {onShareSpot && !spot.isExternal && (
            <button
              type="button"
              className="card-share-btn"
              onClick={(e) => {
                e.stopPropagation();
                onShareSpot(spot);
              }}
              title="複製此地標分享連結"
              aria-label="複製此地標分享連結"
            >
              <Share2 size={13} />
            </button>
          )}
          {spot.category === '飯店' && onToggleCompare && (
            <button
              type="button"
              className={`card-compare-btn ${isCompared ? 'active' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleCompare(spot);
              }}
              title={isCompared ? '移出飯店 PK 比較' : '加入飯店 500m 生活圈 PK 比較'}
              aria-label="比較此飯店"
            >
              <Scale size={13} />
              <span>{isCompared ? '已選' : '比較'}</span>
            </button>
          )}
          {onToggleFavorite && (
            <button
              type="button"
              className={`card-fav-btn ${isFavorite ? 'active' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(spot);
              }}
              title={isFavorite ? '取消收藏' : '加入收藏名單'}
              aria-label={isFavorite ? '取消收藏' : '加入收藏名單'}
            >
              <Heart size={14} fill={isFavorite ? '#e11d48' : 'none'} color={isFavorite ? '#e11d48' : '#ffffff'} />
            </button>
          )}
        </div>

        {distText && (
          <div className="card-distance-tag">
            <Navigation size={12} color="#10b981" />
            <span>{distText}</span>
          </div>
        )}
      </div>

      <div className="card-body">
        <div className="mobile-card-top-row mobile-only">
          <div className="mobile-card-top-badges">
            <span className="mobile-badge-brand">{spot.brand || spot.category}</span>
            {spot.cuisine && <span className="mobile-badge-cuisine">{spot.cuisine}</span>}
            {priceBadge && <span className="mobile-badge-price">{priceBadge}</span>}
          </div>
          {onToggleFavorite && (
            <button
              type="button"
              className={`card-fav-btn mobile-inline-fav-btn ${isFavorite ? 'active' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(spot);
              }}
              aria-label={isFavorite ? '取消收藏' : '加入收藏名單'}
            >
              <Heart size={16} fill={isFavorite ? '#e11d48' : 'none'} color={isFavorite ? '#e11d48' : 'var(--text-muted)'} />
            </button>
          )}
        </div>
        <div>
          <h3 className="card-title">
            {routeIndex !== null && <span className="mobile-route-inline-num">{routeIndex + 1}</span>}
            <span>{spot.name}</span>
            {isVisited && <span className="mobile-visited-inline-badge">✓ 已去過</span>}
          </h3>
          {(isZeroTaxFee || distText || (spot.nearestStation !== '周邊生活圈' && Number.isFinite(spot.walkMinutes) && spot.walkMinutes > 0)) && (
            <div className="mobile-card-meta-badges">
              {isZeroTaxFee && <span className="mobile-meta-zero-tf">💎 0%退稅費</span>}
              {distText ? (
                <span className="mobile-meta-dist">📍 {distText}</span>
              ) : spot.nearestStation !== '周邊生活圈' && Number.isFinite(spot.walkMinutes) && spot.walkMinutes > 0 ? (
                <span className="mobile-meta-walk">🚶 {spot.walkMinutes}分</span>
              ) : null}
            </div>
          )}
          {spot.nameJa && spot.nameJa !== spot.name && (
            <p className="card-subtext">{spot.nameJa}</p>
          )}
        </div>

        {(spot.stationAccess || spot.nearestStation) && (
        <div className="card-station-row">
          <Train size={15} />
          <span>{spot.stationAccess || `最鄰近：${spot.nearestStation}`}</span>
        </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          <MapPin size={13} style={{ flexShrink: 0 }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {spot.address || spot.prefecture}
          </span>
        </div>

        {spot.statusNote && (
          <div className="spot-status-warning" title={spot.statusNote}>
            ⚠️ {spot.status === 'closing_soon' ? '閉店預告' : '暫停營業提醒'}：{spot.statusNote}
          </div>
        )}

        {spot.openingHours ? (
          <div className="card-hours-row" title={`營業時間：${spot.openingHours}`}>
            <Clock size={12} style={{ flexShrink: 0 }} />
            <span className="card-hours-text">{spot.openingHours}</span>
            {openStatusMeta.label && (
              <span className={`jst-open-badge status-${openStatusMeta.status}`}>
                {openStatusMeta.label}
              </span>
            )}
          </div>
        ) : (isNearbyMode || selectedStation) && spot.category !== '飯店' ? (
          <div className="card-hours-row is-unknown">
            <Clock size={12} style={{ flexShrink: 0 }} />
            <span className="card-hours-text">未附時間</span>
          </div>
        ) : null}

        {spot.tags && (() => {
          const parsedTags = (Array.isArray(spot.tags) ? spot.tags : spot.tags.split(/[,，]/))
            .map((t) => String(t || '').trim())
            .filter(Boolean);
          if (parsedTags.length === 0) return null;
          const visibleTags = parsedTags.slice(0, 3);
          const extraCount = parsedTags.length - visibleTags.length;
          return (
            <div className="card-tags">
              {visibleTags.map((t, i) => (
                <span key={i} className="tag-chip">{t}</span>
              ))}
              {extraCount > 0 && <span className="tag-chip tag-chip-more">+{extraCount}</span>}
            </div>
          );
        })()}

        {routeIndex !== null && (
          <div className="route-card-controls" onClick={(e) => e.stopPropagation()}>
            <div className="route-order-btns">
              <button
                type="button"
                className="route-step-btn"
                disabled={routeIndex === 0}
                onClick={() => onMoveRoute?.(spot.id, -1)}
                title="往前一站"
                aria-label="上移此站"
              >
                <ArrowUp size={12} />
              </button>
              <button
                type="button"
                className="route-step-btn"
                disabled={routeIndex >= totalRouteCount - 1}
                onClick={() => onMoveRoute?.(spot.id, 1)}
                title="往後一站"
                aria-label="下移此站"
              >
                <ArrowDown size={12} />
              </button>
            </div>
            {legInfo && (
              <span className="route-leg-hint">
                {legInfo.isTransit ? (
                  <>
                    ↓ 距下一站 {legInfo.distText} ·{' '}
                    <a
                      href={legInfo.transitUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="route-transit-link"
                    >
                      🚃 查看電車轉乘
                    </a>
                  </>
                ) : (
                  <>↓ 距下一站 {legInfo.distText}（步行約 {legInfo.walkMins} 分）</>
                )}
              </span>
            )}
            {onUpdateSchedule && (
              <div className="route-schedule-row">
                <select
                  aria-label="選擇行程天數"
                  className="route-schedule-select"
                  value={scheduleEntry?.day || ''}
                  onChange={(e) =>
                    onUpdateSchedule(spot.id, {
                      day: e.target.value ? Number(e.target.value) : null,
                      slot: scheduleEntry?.slot || ''
                    })
                  }
                >
                  <option value="">不限天數</option>
                  {Array.from({ length: MAX_SCHEDULE_DAY }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>Day {d}</option>
                  ))}
                </select>
                <select
                  aria-label="選擇行程時段"
                  className="route-schedule-select"
                  value={scheduleEntry?.slot || ''}
                  onChange={(e) =>
                    onUpdateSchedule(spot.id, {
                      day: scheduleEntry?.day || null,
                      slot: e.target.value
                    })
                  }
                >
                  <option value="">不限時段</option>
                  {SCHEDULE_SLOTS.map((slotKey) => (
                    <option key={slotKey} value={slotKey}>
                      {SCHEDULE_SLOT_LABELS[slotKey]}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {scheduleConflict && (
              <div className="route-schedule-conflict" title={scheduleConflict}>
                <AlertTriangle size={12} />
                <span>{scheduleConflict}</span>
              </div>
            )}
          </div>
        )}

        <div className="card-actions" onClick={(e) => e.stopPropagation()}>
          <a
            href={navUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-action btn-secondary"
            title="開啟 Google 地圖步行導航"
          >
            <Navigation size={14} color="var(--primary-text, #00489d)" />
            <span>步行導航</span>
          </a>

          {safeBookingUrl ? (
            <a
              href={safeBookingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-action btn-primary"
              title={`前往${bookingLabel}`}
            >
              <span>{bookingLabel}</span>
              <ExternalLink size={13} />
            </a>
          ) : safeTelHref ? (
            <a
              href={safeTelHref}
              className="btn-action btn-primary"
              title="撥打電話"
            >
              <Phone size={13} />
              <span>{spot.phone}</span>
            </a>
          ) : (
            <a
              href={safeGoogleMapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-action btn-primary"
            >
              <span>查看詳情</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
