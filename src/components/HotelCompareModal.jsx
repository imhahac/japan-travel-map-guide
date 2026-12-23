import React, { useEffect, useMemo, useRef } from 'react';
import { X, Trophy, Train, Utensils, ShoppingBag, Store, ExternalLink, MapPin, Moon, Sparkles, Plane } from 'lucide-react';
import { compareHotelsSurrounding } from '../utils/hotelCompare.js';
import { computeLivingCircleProfile } from '../utils/livingCircleScore.js';
import { TRAVEL_FEATURES } from '../utils/features.js';
import { sanitizeHttpUrl } from '../utils/sanitize.js';
import { useModalFocusTrap } from '../utils/focusTrap.js';
import LivingCircleRadar from './LivingCircleRadar.jsx';

export default function HotelCompareModal({
  isOpen,
  hotels = [],
  allSpots = [],
  stations = [],
  onRemoveHotel,
  onClearAll,
  onFocusHotel,
  onClose
}) {
  const modalCardRef = useRef(null);
  useModalFocusTrap(isOpen && hotels.length > 0, modalCardRef);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const comparison = useMemo(
    () => compareHotelsSurrounding(hotels, allSpots, stations, 500),
    [hotels, allSpots, stations]
  );

  const radarSeries = useMemo(
    () =>
      hotels.map((hotel) => ({
        label: hotel.name.length > 14 ? `${hotel.name.slice(0, 14)}…` : hotel.name,
        profile: computeLivingCircleProfile(hotel, allSpots, stations)
      })),
    [hotels, allSpots, stations]
  );

  if (!isOpen || hotels.length === 0) return null;

  const { items, winners, radiusMeters } = comparison;

  const renderWinBadge = (winnerSet, hotelId) =>
    winnerSet.has(hotelId) ? (
      <span className="compare-win-badge" title="此項目最優">
        <Trophy size={11} />
      </span>
    ) : null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="飯店 500m 生活圈 PK 比較" onClick={onClose}>
      <div ref={modalCardRef} className="compare-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="compare-modal-header">
          <div>
            <h3>🏨 飯店 {radiusMeters}m 生活圈 PK 比較</h3>
            <p>依真實收錄地標即時計算周邊步行 500 公尺機能</p>
          </div>
          <div className="compare-header-actions">
            <button type="button" className="banner-reset-btn" onClick={onClearAll}>
              清空全部
            </button>
            <button type="button" className="inspector-close-btn" onClick={onClose} aria-label="關閉比較視窗">
              <X size={16} />
              <span>關閉</span>
            </button>
          </div>
        </div>

        <div className="compare-radar-wrap">
          <LivingCircleRadar series={radarSeries} size={220} showBreakdown={false} />
        </div>

        <div className="compare-table-wrap">
          <table className="compare-table">
            <thead>
              <tr>
                <th className="compare-metric-col">比較項目</th>
                {items.map(({ hotel }) => (
                  <th key={hotel.id} className="compare-hotel-col">
                    <div className="compare-hotel-head">
                      <span className="compare-brand-pill">{hotel.brand || '飯店'}</span>
                      <button
                        type="button"
                        className="compare-remove-btn"
                        onClick={() => onRemoveHotel?.(hotel.id)}
                        title="移出比較"
                        aria-label={`移出 ${hotel.name}`}
                      >
                        <X size={13} />
                      </button>
                    </div>
                    <div className="compare-hotel-name">{hotel.name}</div>
                    <div className="compare-hotel-pref">{hotel.prefecture}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="compare-golden-row">
                <td className="compare-metric-label">
                  <Sparkles size={13} />
                  <span>黃金三角總評分</span>
                </td>
                {items.map(({ hotel, goldenScore, bestForLabel, isAirportHub }) => (
                  <td key={hotel.id} className={winners.goldenScore.has(hotel.id) ? 'is-winner' : ''}>
                    <div className="compare-cell-val compare-golden-val">
                      <strong className="compare-score-num">{goldenScore}</strong>
                      <span className="compare-sub-val">/ 100 分</span>
                      {renderWinBadge(winners.goldenScore, hotel.id)}
                    </div>
                    <div className="compare-best-for-row">
                      <span className="compare-best-for-pill">{bestForLabel}</span>
                      {isAirportHub && (
                        <span className="compare-airport-badge" title="鄰近機場快線直達樞紐">
                          <Plane size={10} /> 機場快線
                        </span>
                      )}
                    </div>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="compare-metric-label">
                  <Train size={13} />
                  <span>最近車站 / 步行</span>
                </td>
                {items.map(({ hotel, walkMinutes }) => (
                  <td key={hotel.id} className={winners.walkMinutes.has(hotel.id) ? 'is-winner' : ''}>
                    <div className="compare-cell-val">
                      <span>{hotel.nearestStation || '—'}</span>
                      {walkMinutes !== null && (
                        <span className="compare-sub-val">約 {walkMinutes} 分</span>
                      )}
                      {renderWinBadge(winners.walkMinutes, hotel.id)}
                    </div>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="compare-metric-label">
                  <Train size={13} />
                  <span>500m 內樞紐車站</span>
                </td>
                {items.map(({ hotel, nearbyStationsCount }) => (
                  <td key={hotel.id} className={winners.nearbyStationsCount.has(hotel.id) ? 'is-winner' : ''}>
                    <div className="compare-cell-val">
                      <strong>{nearbyStationsCount}</strong> 站
                      {renderWinBadge(winners.nearbyStationsCount, hotel.id)}
                    </div>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="compare-metric-label">
                  <Utensils size={13} />
                  <span>500m 內美食餐廳</span>
                </td>
                {items.map(({ hotel, foodCount }) => (
                  <td key={hotel.id} className={winners.foodCount.has(hotel.id) ? 'is-winner' : ''}>
                    <div className="compare-cell-val">
                      <strong>{foodCount}</strong> 家
                      {renderWinBadge(winners.foodCount, hotel.id)}
                    </div>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="compare-metric-label">
                  <ShoppingBag size={13} />
                  <span>500m 內購物藥妝</span>
                </td>
                {items.map(({ hotel, shoppingCount }) => (
                  <td key={hotel.id} className={winners.shoppingCount.has(hotel.id) ? 'is-winner' : ''}>
                    <div className="compare-cell-val">
                      <strong>{shoppingCount}</strong> 家
                      {renderWinBadge(winners.shoppingCount, hotel.id)}
                    </div>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="compare-metric-label">
                  <Store size={13} />
                  <span>500m 內超商</span>
                </td>
                {items.map(({ hotel, convenienceCount }) => (
                  <td key={hotel.id} className={winners.convenienceCount.has(hotel.id) ? 'is-winner' : ''}>
                    <div className="compare-cell-val">
                      <strong>{convenienceCount}</strong> 家
                      {renderWinBadge(winners.convenienceCount, hotel.id)}
                    </div>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="compare-metric-label">
                  <span>✨ 周邊機能總計</span>
                </td>
                {items.map(({ hotel, totalAmenities }) => (
                  <td key={hotel.id} className={winners.totalAmenities.has(hotel.id) ? 'is-winner' : ''}>
                    <div className="compare-cell-val">
                      <strong>{totalAmenities}</strong> 處
                      {renderWinBadge(winners.totalAmenities, hotel.id)}
                    </div>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="compare-metric-label">
                  <Moon size={13} />
                  <span>500m 深夜宵夜/24H</span>
                </td>
                {items.map(({ hotel, lateNightCount }) => (
                  <td key={hotel.id} className={winners.lateNightCount.has(hotel.id) ? 'is-winner' : ''}>
                    <div className="compare-cell-val">
                      <strong>{lateNightCount}</strong> 處
                      {renderWinBadge(winners.lateNightCount, hotel.id)}
                    </div>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="compare-metric-label">
                  <Trophy size={13} />
                  <span>1km 米其林/Tabelog</span>
                </td>
                {items.map(({ hotel, gourmetPrestigeCount }) => (
                  <td key={hotel.id} className={winners.gourmetPrestigeCount.has(hotel.id) ? 'is-winner' : ''}>
                    <div className="compare-cell-val">
                      <strong>{gourmetPrestigeCount}</strong> 家
                      {renderWinBadge(winners.gourmetPrestigeCount, hotel.id)}
                    </div>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="compare-metric-label">
                  <ShoppingBag size={13} />
                  <span>800m 連鎖購物品牌</span>
                </td>
                {items.map(({ hotel, shoppingBrandCount }) => (
                  <td key={hotel.id} className={winners.shoppingBrandCount.has(hotel.id) ? 'is-winner' : ''}>
                    <div className="compare-cell-val">
                      <strong>{shoppingBrandCount}</strong> 品牌
                      {renderWinBadge(winners.shoppingBrandCount, hotel.id)}
                    </div>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="compare-metric-label">
                  <span>🏷️ 旅途設施標籤</span>
                </td>
                {items.map(({ hotel, features }) => (
                  <td key={hotel.id}>
                    <div className="compare-features-wrap">
                      {features.length > 0 ? (
                        features.map((fid) => (
                          <span key={fid} className="compare-feat-chip">
                            {TRAVEL_FEATURES[fid]?.shortLabel || fid}
                          </span>
                        ))
                      ) : (
                        <span className="compare-muted">—</span>
                      )}
                    </div>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="compare-metric-label">
                  <span>快速操作</span>
                </td>
                {items.map(({ hotel }) => {
                  const safeBooking = sanitizeHttpUrl(hotel.bookingUrl);
                  return (
                    <td key={hotel.id}>
                      <div className="compare-actions-col">
                        <button
                          type="button"
                          className="btn-action btn-secondary"
                          onClick={() => {
                            onFocusHotel?.(hotel);
                            onClose?.();
                          }}
                        >
                          <MapPin size={12} />
                          <span>地圖查看</span>
                        </button>
                        {safeBooking && (
                          <a
                            href={safeBooking}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-action btn-primary"
                          >
                            <span>官方預約</span>
                            <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
