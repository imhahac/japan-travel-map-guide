import React from 'react';
import { LIVING_CIRCLE_DIMENSIONS } from '../utils/livingCircleScore.js';

const DEFAULT_COLORS = [
  { stroke: '#2563eb', fill: 'rgba(37, 99, 235, 0.22)' },
  { stroke: '#ea580c', fill: 'rgba(234, 88, 12, 0.20)' },
  { stroke: '#16a34a', fill: 'rgba(22, 163, 74, 0.20)' }
];

function polarPoint(cx, cy, r, idx, total) {
  const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / total;
  return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
}

/**
 * 純 SVG 7 維度生活圈便利度雷達圖（零額外套件、支援單點詳細清單與最多 3 間飯店疊加 PK）
 */
export default function LivingCircleRadar({
  series = [],
  size = 210,
  showBreakdown = true,
  onSelectSpot,
  isLoading = false
}) {
  if (isLoading) {
    return (
      <div className="living-radar-loading" role="status">
        正在載入周邊 1.2km 分片並計算生活圈評分…
      </div>
    );
  }
  if (!Array.isArray(series) || series.length === 0) return null;

  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.34;
  const totalAxes = LIVING_CIRCLE_DIMENSIONS.length;
  const rings = [0.25, 0.5, 0.75, 1];
  const primary = series[0]?.profile;

  return (
    <div className="living-radar-card">
      <div className="living-radar-svg-wrap">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="生活圈便利度雷達圖">
          {rings.map((ratio) => {
            const pts = LIVING_CIRCLE_DIMENSIONS.map((_, i) => polarPoint(cx, cy, maxR * ratio, i, totalAxes).join(',')).join(' ');
            return <polygon key={ratio} points={pts} className="radar-grid-ring" />;
          })}

          {LIVING_CIRCLE_DIMENSIONS.map((dim, i) => {
            const [x, y] = polarPoint(cx, cy, maxR, i, totalAxes);
            const [lx, ly] = polarPoint(cx, cy, maxR + 22, i, totalAxes);
            return (
              <g key={dim.key}>
                <line x1={cx} y1={cy} x2={x} y2={y} className="radar-grid-axis" />
                <text x={lx} y={ly} textAnchor="middle" dominantBaseline="central" className="radar-axis-label">
                  {dim.shortLabel}
                </text>
              </g>
            );
          })}

          {series.map((entry, sIdx) => {
            const palette = entry.color || DEFAULT_COLORS[sIdx % DEFAULT_COLORS.length];
            const pts = entry.profile.dimensions
              .map((d, i) => polarPoint(cx, cy, maxR * (Math.max(0, Math.min(100, d.score)) / 100), i, totalAxes).join(','))
              .join(' ');
            return (
              <polygon
                key={entry.label || sIdx}
                points={pts}
                fill={palette.fill}
                stroke={palette.stroke}
                strokeWidth={2}
                strokeLinejoin="round"
              />
            );
          })}
        </svg>

        {series.length > 1 ? (
          <div className="living-radar-legend">
            {series.map((entry, sIdx) => {
              const palette = entry.color || DEFAULT_COLORS[sIdx % DEFAULT_COLORS.length];
              return (
                <span key={entry.label || sIdx} className="living-radar-legend-item">
                  <span className="legend-dot" style={{ background: palette.stroke }} />
                  <span>{entry.label}（{entry.profile.totalScore} 分）</span>
                </span>
              );
            })}
          </div>
        ) : primary ? (
          <div className="living-radar-score-summary">
            <span className={`living-grade-pill grade-${primary.grade.toLowerCase()}`}>{primary.grade}</span>
            <strong>{primary.totalScore}</strong>
            <span className="score-max">/ 100 分</span>
          </div>
        ) : null}
      </div>

      {showBreakdown && primary && series.length === 1 && (
        <ul className="living-radar-breakdown">
          {primary.dimensions.map((d) => {
            const clickable = Boolean(onSelectSpot && d.nearestSpot?.id);
            return (
              <li key={d.key} className="living-radar-row">
                <span className="dim-label">{d.icon} {d.label}</span>
                <span className="dim-bar-track">
                  <span className="dim-bar-fill" style={{ width: `${d.score}%` }} />
                </span>
                <span className="dim-val">
                  {clickable ? (
                    <button
                      type="button"
                      className="dim-spot-link"
                      onClick={() => onSelectSpot(d.nearestSpot)}
                      title={`定位至最近的 ${d.nearestSpot.name}`}
                    >
                      {d.nearestMeters !== null ? `${d.nearestMeters}m` : '—'}
                    </button>
                  ) : (
                    d.nearestMeters !== null ? `${d.nearestMeters}m` : '—'
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {showBreakdown && series.length === 1 && (
        <div className="living-radar-footnote">
          加權：超商18/藥妝18/機場18/宵夜14/免稅14/雨天10/早餐8（早餐依已收錄咖啡與免費早餐估算）
        </div>
      )}
    </div>
  );
}
