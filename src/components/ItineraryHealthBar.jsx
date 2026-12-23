import React from 'react';
import { AlertTriangle, Calendar, Wand2, Footprints } from 'lucide-react';

export default function ItineraryHealthBar({
  health,
  tripStartDate = '',
  onChangeTripStartDate,
  onOptimize
}) {
  if (!health) return null;

  const distLabel = health.totalDistanceMeters >= 1000
    ? `${(health.totalDistanceMeters / 1000).toFixed(1)} km`
    : `${health.totalDistanceMeters} m`;

  return (
    <div className="itinerary-health-bar" role="region" aria-label="智慧行程健檢">
      <div className="health-summary-row">
        <span className="health-stat">
          <Footprints size={12} />
          <span>總移動約 <strong>{distLabel}</strong>（步行約 {health.walkMinutesEstimate} 分{health.transitLegs > 0 ? ` · 建議搭車 ${health.transitLegs} 段` : ''}）</span>
        </span>
        {health.savedByOptimizeMeters >= 200 && onOptimize && (
          <button type="button" className="health-optimize-btn" onClick={onOptimize}>
            <Wand2 size={11} />
            <span>順路排可省 {health.savedByOptimizeMeters >= 1000 ? `${(health.savedByOptimizeMeters / 1000).toFixed(1)}km` : `${health.savedByOptimizeMeters}m`}</span>
          </button>
        )}
      </div>

      {onChangeTripStartDate && (
        <div className="health-date-row">
          <label htmlFor="trip-start-date-input">
            <Calendar size={12} />
            <span>出發日期（選填）</span>
          </label>
          <input
            id="trip-start-date-input"
            type="date"
            value={tripStartDate}
            onChange={(e) => onChangeTripStartDate(e.target.value)}
            className="health-date-input"
          />
          {!health.hasTripStartDate && (
            <span className="health-date-hint">填寫後可檢查星期公休與日本祝日</span>
          )}
        </div>
      )}

      {health.warnings.length > 0 && (
        <ul className="health-warning-list">
          {health.warnings.slice(0, 4).map((w, idx) => (
            <li key={`${w.spotId}-${idx}`} className="health-warning-item">
              <AlertTriangle size={12} />
              <span><strong>{w.spotName}</strong>：{w.message}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
