import React from 'react';
import { Navigation, Footprints } from 'lucide-react';

export default function DetourSupplyCard({
  result,
  hotelName = '',
  availableHotels = [],
  onSelectHotel,
  onSelectSpot
}) {
  if (!result && availableHotels.length === 0) return null;

  const selectedHotel = availableHotels.find((h) => h.name === hotelName) || availableHotels[0];
  return (
    <div className="detour-supply-card" role="region" aria-label="回飯店順路補給">
      <div className="detour-supply-head">
        <span className="detour-supply-title">
          <Footprints size={14} />
          <span>回飯店順路補給（繞路 ≤ {result?.maxDetourMeters ?? 250}m）</span>
        </span>
      </div>

      {availableHotels.length > 1 && onSelectHotel && (
        <div className="detour-hotel-picker">
          <label htmlFor="detour-hotel-select">返回目標：</label>
          <select
            id="detour-hotel-select"
            className="select-compact"
            value={selectedHotel?.id || ''}
            onChange={(e) => {
              const hit = availableHotels.find((h) => h.id === e.target.value);
              if (hit) onSelectHotel(hit);
            }}
          >
            {availableHotels.map((h) => (
              <option key={h.id} value={h.id}>{h.name}</option>
            ))}
          </select>
        </div>
      )}

      {!result ? (
        <div className="detour-empty-msg">請先收藏或選擇一間住宿飯店，系統將自動計算沿途最順路補給。</div>
      ) : result.tooClose ? (
        <div className="detour-empty-msg">目前位置已在飯店附近（約 {result.directMeters}m）。</div>
      ) : result.items.length === 0 ? (
        <div className="detour-empty-msg">
          直線距離約 {result.directMeters}m，走廊 250m 內暫無額外順路超商／藥妝／宵夜。
        </div>
      ) : (
        <>
          <div className="detour-meta-line">
            距 {hotelName} 直線約 {result.directMeters >= 1000 ? `${(result.directMeters / 1000).toFixed(1)}km` : `${result.directMeters}m`}
            {result.tooFar ? '（距離較遠，建議搭車）' : ''}
          </div>
          <ul className="detour-supply-list">
            {result.items.map((item) => (
              <li key={item.spot.id}>
                <button
                  type="button"
                  className="detour-item-btn"
                  onClick={() => onSelectSpot?.(item.spot)}
                >
                  <span className="detour-kind">{item.kindLabel}</span>
                  <span className="detour-name">{item.spot.name}</span>
                  <span className="detour-extra">
                    +{item.detourMeters}m · {'★'.repeat(item.stars)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {result.gmapsUrl && (
            <a
              href={result.gmapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="detour-gmaps-btn"
            >
              <Navigation size={12} />
              <span>Google Maps 經停回飯店導航</span>
            </a>
          )}
        </>
      )}
    </div>
  );
}
