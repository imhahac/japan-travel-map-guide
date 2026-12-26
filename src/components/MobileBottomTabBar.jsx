import React from 'react';
import { Compass, Heart, Calculator, Languages, Wrench } from 'lucide-react';

export default function MobileBottomTabBar({
  activeTab = 'explore', // 'explore' | 'favorites'
  favoritesCount = 0,
  receiptsCount = 0,
  onSelectExplore,
  onSelectFavorites,
  onOpenCurrency,
  onOpenPhrasebook,
  onOpenHelper
}) {
  return (
    <nav className="mobile-bottom-tab-bar mobile-only" aria-label="手機底部主導覽">
      <button
        type="button"
        className={`mobile-tab-item ${activeTab === 'explore' ? 'active' : ''}`}
        aria-current={activeTab === 'explore' ? 'page' : undefined}
        onClick={onSelectExplore}
      >
        <Compass size={20} />
        <span>探索</span>
      </button>

      <button
        type="button"
        className={`mobile-tab-item ${activeTab === 'favorites' ? 'active' : ''}`}
        aria-current={activeTab === 'favorites' ? 'page' : undefined}
        onClick={onSelectFavorites}
      >
        <span className="mobile-tab-icon-wrap">
          <Heart size={20} fill={activeTab === 'favorites' ? 'currentColor' : 'none'} />
          {favoritesCount > 0 && <span className="mobile-tab-badge">{favoritesCount > 99 ? '99+' : favoritesCount}</span>}
        </span>
        <span>收藏</span>
      </button>

      <button
        type="button"
        className="mobile-tab-item"
        onClick={onOpenCurrency}
        aria-label="開啟日幣與退稅攻略中心"
      >
        <span className="mobile-tab-icon-wrap">
          <Calculator size={20} />
          {receiptsCount > 0 && <span className="mobile-tab-badge is-blue">{receiptsCount > 99 ? '99+' : receiptsCount}</span>}
        </span>
        <span>退稅</span>
      </button>

      <button
        type="button"
        className="mobile-tab-item"
        onClick={onOpenPhrasebook}
        aria-label="開啟日語溝通卡"
      >
        <Languages size={20} />
        <span>日語卡</span>
      </button>

      <button
        type="button"
        className="mobile-tab-item"
        onClick={onOpenHelper}
        aria-label="開啟在地生活圈小幫手"
      >
        <Wrench size={20} />
        <span>小幫手</span>
      </button>
    </nav>
  );
}
