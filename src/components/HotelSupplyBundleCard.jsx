import React from 'react';
import { PackageCheck } from 'lucide-react';

export default function HotelSupplyBundleCard({
  bundle,
  sharedPreview = null,
  onBatchAddToGroup,
  onSelectSpot
}) {
  if (!bundle || !bundle.hasAnyNearby) return null;

  const renderSupplyItem = (iconLabel, item) => (
    <li>
      {onSelectSpot ? (
        <button
          type="button"
          className="supply-item-btn"
          onClick={() => onSelectSpot(item.spot)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            width: '100%',
            background: 'transparent',
            border: 'none',
            padding: 0,
            color: 'inherit',
            font: 'inherit',
            cursor: 'pointer',
            textAlign: 'left'
          }}
        >
          <span className="supply-kind">{iconLabel}</span>
          <span className="supply-name">{item.spot.name}</span>
          <span className="supply-dist">{item.distMeters}m</span>
        </button>
      ) : (
        <>
          <span className="supply-kind">{iconLabel}</span>
          <span className="supply-name">{item.spot.name}</span>
          <span className="supply-dist">{item.distMeters}m</span>
        </>
      )}
    </li>
  );

  return (
    <div className="hotel-supply-bundle-card">
      <div className="hotel-supply-header">
        <div className="hotel-supply-title">
          <PackageCheck size={14} />
          <span>🎒 周邊 {bundle.radiusMeters}m 機能補給包</span>
        </div>
        {onBatchAddToGroup && !sharedPreview && (
          <button
            type="button"
            className="hotel-supply-batch-btn"
            onClick={() => onBatchAddToGroup(bundle.bundleSpots, '飯店周邊補給包')}
            title="一鍵將此飯店與周邊最近超商、藥妝、宵夜全部加入目前口袋名單分組"
          >
            一鍵存 {bundle.bundleSpots.length} 處進口袋
          </button>
        )}
      </div>
      <ul className="hotel-supply-list">
        {bundle.nearestConvenience && renderSupplyItem('🏪 超商', bundle.nearestConvenience)}
        {bundle.nearestDrugstore && renderSupplyItem('💊 藥妝', bundle.nearestDrugstore)}
        {bundle.diningPick && renderSupplyItem(bundle.nearestLateNight ? '🌙 宵夜' : '🍽️ 餐飲', bundle.diningPick)}
      </ul>
    </div>
  );
}
