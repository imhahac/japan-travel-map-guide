import React from 'react';
import { Train, Navigation, Phone, ExternalLink, MapPin, Heart } from 'lucide-react';
import { buildWalkingNavUrl, buildGoogleMapSearchUrl } from '../utils/navigation.js';
import { calculateDistance } from '../utils/geo.js';
import { sanitizeHttpUrl } from '../utils/sanitize.js';
import { formatDistanceWalk } from '../utils/nearby.js';

export default function SpotCard({
  spot,
  isSelected,
  selectedStation,
  userLocation = null,
  isNearbyMode = false,
  onSelect,
  onHover,
  isFavorite = false,
  onToggleFavorite
}) {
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

  // Google Maps Smart Walking Navigation URL (官方店名 + 日本在地地址)
  const navUrl = buildWalkingNavUrl(spot, isNearbyMode ? null : selectedStation, isNearbyMode);
  const safeBookingUrl = sanitizeHttpUrl(spot.bookingUrl);
  const safeGoogleMapUrl = sanitizeHttpUrl(spot.googleMapUrl) || buildGoogleMapSearchUrl(spot);

  return (
    <div
      className={`spot-card ${isSelected ? 'selected' : ''}`}
      onClick={() => onSelect(spot)}
      onMouseEnter={() => onHover?.(spot.id)}
      onMouseLeave={() => onHover?.(null)}
    >
      <div className="card-image-box">
        <img
          src={spot.imageUrl || 'https://www.toyoko-inn.com/images/ogp/ogp_default.png'}
          alt={spot.name}
          className="card-img"
          loading="lazy"
          onError={(e) => {
            e.target.onerror = null;
            e.target.src = 'https://www.toyoko-inn.com/images/ogp/ogp_default.png';
          }}
        />

        <div className="card-top-badges">
          <span className="badge-brand">{spot.brand || spot.category}</span>
          {spot.walkMinutes && (
            <span className="badge-walk">
              步行 {spot.walkMinutes} 分
            </span>
          )}
        </div>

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

        {distText && (
          <div className="card-distance-tag">
            <Navigation size={12} color="#10b981" />
            <span>{distText}</span>
          </div>
        )}
      </div>

      <div className="card-body">
        <div>
          <h3 className="card-title">{spot.name}</h3>
          {spot.nameJa && spot.nameJa !== spot.name && (
            <p className="card-subtext">{spot.nameJa}</p>
          )}
        </div>

        <div className="card-station-row">
          <Train size={15} />
          <span>{spot.stationAccess || `最鄰近：${spot.nearestStation}`}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          <MapPin size={13} style={{ flexShrink: 0 }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {spot.address || spot.prefecture}
          </span>
        </div>

        {spot.tags && (
          <div className="card-tags">
            {(Array.isArray(spot.tags) ? spot.tags : spot.tags.split(/[,，]/)).map((t, i) => (
              <span key={i} className="tag-chip">
                {t.trim()}
              </span>
            ))}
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
            <Navigation size={14} color="#00489d" />
            <span>步行導航</span>
          </a>

          {safeBookingUrl ? (
            <a
              href={safeBookingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-action btn-primary"
              title="前往官方預約"
            >
              <span>官方預約</span>
              <ExternalLink size={13} />
            </a>
          ) : spot.phone ? (
            <a
              href={`tel:${spot.phone}`}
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
