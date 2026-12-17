import React from 'react';
import { PackageCheck } from 'lucide-react';

export default function HotelSupplyBundleCard({
  bundle,
  sharedPreview = null,
  onBatchAddToGroup
}) {
  if (!bundle || !bundle.hasAnyNearby) return null;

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
        {bundle.nearestConvenience && (
          <li>
            <span className="supply-kind">🏪 超商</span>
            <span className="supply-name">{bundle.nearestConvenience.spot.name}</span>
            <span className="supply-dist">{bundle.nearestConvenience.distMeters}m</span>
          </li>
        )}
        {bundle.nearestDrugstore && (
          <li>
            <span className="supply-kind">💊 藥妝</span>
            <span className="supply-name">{bundle.nearestDrugstore.spot.name}</span>
            <span className="supply-dist">{bundle.nearestDrugstore.distMeters}m</span>
          </li>
        )}
        {bundle.diningPick && (
          <li>
            <span className="supply-kind">{bundle.nearestLateNight ? '🌙 宵夜' : '🍽️ 餐飲'}</span>
            <span className="supply-name">{bundle.diningPick.spot.name}</span>
            <span className="supply-dist">{bundle.diningPick.distMeters}m</span>
          </li>
        )}
      </ul>
    </div>
  );
}
