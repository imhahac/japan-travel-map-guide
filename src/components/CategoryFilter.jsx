import React, { useState } from 'react';
import {
  LayoutGrid,
  BedDouble,
  ShoppingBag,
  Utensils,
  Award,
  Trophy,
  Store,
  Layers,
  Sparkles
} from 'lucide-react';
import {
  CATEGORIES,
  SUBCATEGORIES_MAP,
  BRANDS_REGISTRY,
  CUISINE_TYPES,
  usesCuisineTier3,
  isBrandMatch
} from '../constants/taxonomy.js';

const ICON_MAP = {
  LayoutGrid,
  BedDouble,
  ShoppingBag,
  Utensils,
  Award,
  Trophy,
  Store
};

export default function CategoryFilter({
  currentCategory = 'all',
  onSelectCategory,
  categoryCounts = {},
  currentSubcategory = 'all',
  onSelectSubcategory = () => {},
  subcategoryCounts = {},
  currentBrand = 'all',
  onSelectBrand = () => {},
  brandCounts = {},
  currentCuisine = 'all',
  onSelectCuisine = () => {},
  cuisineCounts = {}
}) {
  const filterScopeKey = `${currentCategory}:${currentSubcategory}`;
  const [expandedScopeKey, setExpandedScopeKey] = useState('');
  const showAllBrands = expandedScopeKey === filterScopeKey;

  // 1. 動態計算當前可選的 Tier 2 子分類清單
  const availableSubcategories = SUBCATEGORIES_MAP[currentCategory] || [
    { id: 'all', label: '全部業態' },
    { id: '商務飯店', label: '商務飯店' },
    { id: '藥妝量販', label: '綜合藥妝量販' },
    { id: 'Outlet・大型商場', label: 'Outlet・商場百貨' },
    { id: '鞋履・運動', label: '鞋履・運動戶外' },
    { id: '3C家電', label: '3C數位家電' },
    { id: '拉麵', label: '日式拉麵' },
    { id: '牛丼', label: '平價牛丼' },
    { id: '壽司', label: '迴轉壽司' },
    { id: '定食', label: '和風定食' },
    { id: '連鎖超商', label: '連鎖超商' }
  ];

  // 2. 動態篩選當前可見的 Tier 3 品牌清單
  let matchedBrands = BRANDS_REGISTRY;
  if (currentCategory !== 'all') {
    matchedBrands = matchedBrands.filter(b => b.category === currentCategory);
  }
  if (currentSubcategory !== 'all') {
    matchedBrands = matchedBrands.filter(b => b.subcategory === currentSubcategory);
  }

  // 3. 組合「全部品牌」按鈕標籤與數量
  let allBrandLabel = '全部品牌';
  let allBrandCount = categoryCounts.all || 0;

  if (currentCategory === '飯店') {
    allBrandLabel = '全部飯店品牌';
    allBrandCount = categoryCounts['飯店'] || 0;
  } else if (currentCategory === '購物藥妝') {
    const shoppingAllLabels = {
      '3C家電': '全部 3C 品牌',
      '藥妝量販': '全部藥妝品牌',
      'Outlet・大型商場': '全部 Outlet・商場',
      '鞋履・運動': '全部鞋履・運動',
      '流行服飾': '全部服飾品牌',
      '生活雜貨': '全部雜貨品牌',
      '平價百貨': '全部平價百貨'
    };
    allBrandLabel = shoppingAllLabels[currentSubcategory] || '全部購物品牌';
    allBrandCount = currentSubcategory !== 'all' ? (subcategoryCounts[currentSubcategory] || 0) : (categoryCounts['購物藥妝'] || 0);
  } else if (currentCategory === '美食餐廳') {
    allBrandLabel = currentSubcategory !== 'all' ? `全部${currentSubcategory}品牌` : '全部美食品牌';
    allBrandCount = currentSubcategory !== 'all' ? (subcategoryCounts[currentSubcategory] || 0) : (categoryCounts['美食餐廳'] || 0);
  } else if (currentCategory === '米其林餐廳') {
    allBrandLabel = currentSubcategory !== 'all' ? `全部${currentSubcategory}` : '全部米其林';
    allBrandCount = currentSubcategory !== 'all' ? (subcategoryCounts[currentSubcategory] || 0) : (categoryCounts['米其林餐廳'] || 0);
  } else if (currentCategory === 'Tabelog名店') {
    allBrandLabel = currentSubcategory !== 'all' ? `全部${currentSubcategory}` : '全部 Tabelog';
    allBrandCount = currentSubcategory !== 'all' ? (subcategoryCounts[currentSubcategory] || 0) : (categoryCounts['Tabelog名店'] || 0);
  } else if (currentCategory === '便利商店') {
    allBrandLabel = '全部超商品牌';
    allBrandCount = categoryCounts['便利商店'] || 0;
  }

  // 計算每個品牌的實際門市數量 (透過健壯配對確保不會漏算)
  const getBrandTotal = (brandItem) => {
    let total = 0;
    // 直接比對 brandCounts 中的所有 key
    Object.keys(brandCounts).forEach(spotBrandKey => {
      if (isBrandMatch(spotBrandKey, brandItem.id) || isBrandMatch(spotBrandKey, brandItem.label)) {
        total += brandCounts[spotBrandKey] || 0;
      }
    });
    return total;
  };

  const isCuisineMode = usesCuisineTier3(currentCategory);

  const displayCuisineChips = isCuisineMode
    ? [
        { id: 'all', label: '全部類型', isAll: true, totalCount: allBrandCount },
        ...CUISINE_TYPES
          .map((c) => ({
            id: c.id,
            label: c.label,
            totalCount: cuisineCounts[c.id] || 0,
            color: '#b45309',
            dotBg: '#d97706',
            activeBg: 'var(--cuisine-active-bg, #fef3c7)',
            activeText: 'var(--cuisine-active-text, #92400e)'
          }))
          .filter((c) => c.totalCount > 0)
          .sort((a, b) => b.totalCount - a.totalCount)
      ]
    : [];

  const hasBrandCounts = Object.keys(brandCounts || {}).length > 0;
  let rankedBrandItems = matchedBrands.map(b => ({
    ...b,
    totalCount: getBrandTotal(b),
    isSelectedBrand: currentBrand === b.id || isBrandMatch(currentBrand, b.id)
  }));

  if (hasBrandCounts) {
    rankedBrandItems = rankedBrandItems
      .filter(b => b.totalCount > 0 || b.isSelectedBrand)
      .sort((a, b) => {
        if (a.isSelectedBrand !== b.isSelectedBrand) return a.isSelectedBrand ? -1 : 1;
        return b.totalCount - a.totalCount;
      });
  }

  const canCollapseShoppingBrands =
    currentCategory === '購物藥妝' &&
    currentSubcategory === 'all' &&
    rankedBrandItems.length > 10;

  const visibleBrandItems =
    canCollapseShoppingBrands && !showAllBrands
      ? rankedBrandItems.slice(0, 8)
      : rankedBrandItems;
  const hiddenBrandCount = canCollapseShoppingBrands
    ? Math.max(0, rankedBrandItems.length - visibleBrandItems.length)
    : 0;

  const displayBrandChips = [
    { id: 'all', label: allBrandLabel, isAll: true, totalCount: allBrandCount },
    ...visibleBrandItems
  ];

  const activeTier3Chips = isCuisineMode ? displayCuisineChips : displayBrandChips;

  return (
    <div className="filter-system-redesign" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.25rem' }}>
      {/* ─────────────────────────────────────────────────────────── */}
      {/* 【Tier 1】 頂層大分類膠囊 (Category Navigation Bar) */}
      {/* ─────────────────────────────────────────────────────────── */}
      <div className="category-pills" style={{
        display: 'flex',
        gap: '0.4rem',
        overflowX: 'auto',
        paddingBottom: '0.2rem',
        scrollbarWidth: 'none'
      }}>
        {CATEGORIES.map(cat => {
          const Icon = ICON_MAP[cat.iconName] || LayoutGrid;
          const count = categoryCounts[cat.id] || 0;
          const isActive = currentCategory === cat.id;

          return (
            <button
              key={cat.id}
              type="button"
              className={`pill-btn ${isActive ? 'active' : ''}`}
              onClick={() => {
                onSelectCategory(cat.id);
                onSelectSubcategory('all');
                onSelectBrand('all');
                onSelectCuisine('all');
              }}
              style={{
                flexShrink: 0,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.42rem 0.75rem',
                borderRadius: '24px',
                fontSize: '0.82rem',
                fontWeight: isActive ? 700 : 500,
                border: isActive ? '1.5px solid var(--primary, #00489d)' : '1px solid var(--border, #e2e8f0)',
                background: isActive ? 'var(--primary, #00489d)' : 'var(--bg-card, #ffffff)',
                color: isActive ? '#ffffff' : 'var(--text-main, #334155)',
                cursor: 'pointer',
                transition: 'all 0.18s ease',
                boxShadow: isActive ? '0 2px 8px rgba(0, 72, 157, 0.22)' : 'none'
              }}
            >
              <Icon size={14} style={{ opacity: isActive ? 1 : 0.75 }} />
              <span>{cat.label}</span>
              {count > 0 && (
                <span style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  opacity: isActive ? 0.95 : 0.85,
                  background: isActive ? 'rgba(255, 255, 255, 0.25)' : 'var(--bg-page, #f1f5f9)',
                  color: isActive ? '#ffffff' : 'var(--text-muted, #64748b)',
                  padding: '1px 6px',
                  borderRadius: '10px'
                }}>
                  {count.toLocaleString()}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ─────────────────────────────────────────────────────────── */}
      {/* 【Tier 2】 次級業態 / 料理生活子分類 (Subcategory Segmented Rail) */}
      {/* ─────────────────────────────────────────────────────────── */}
      {currentCategory !== 'all' && availableSubcategories.length > 1 && (
        <div className="subcategory-rail" style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.35rem',
          padding: '0.3rem 0.5rem',
          background: 'var(--bg-page, #f8fafc)',
          borderRadius: '10px',
          border: '1px solid var(--border, #e2e8f0)',
          overflowX: 'auto',
          whiteSpace: 'nowrap',
          scrollbarWidth: 'none'
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.25rem',
            fontSize: '0.72rem',
            fontWeight: 800,
            color: 'var(--primary-text, #00489d)',
            paddingRight: '0.35rem',
            borderRight: '1px solid var(--border, #e2e8f0)',
            flexShrink: 0
          }}>
            <Layers size={13} />
            <span>子類</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            {availableSubcategories.map(sub => {
              const isSubActive = currentSubcategory === sub.id;
              const subCount = sub.id === 'all'
                ? (categoryCounts[currentCategory] || categoryCounts.all || 0)
                : (subcategoryCounts[sub.id] || 0);

              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => {
                    onSelectSubcategory(sub.id);
                    onSelectBrand('all');
                    onSelectCuisine('all');
                  }}
                  style={{
                    background: isSubActive ? 'var(--primary, #00489d)' : 'var(--bg-card, #ffffff)',
                    color: isSubActive ? '#ffffff' : 'var(--text-main, #334155)',
                    border: isSubActive ? '1px solid var(--primary, #00489d)' : '1px solid var(--border, #e2e8f0)',
                    borderRadius: '16px',
                    padding: '0.22rem 0.6rem',
                    fontSize: '0.75rem',
                    fontWeight: isSubActive ? 700 : 500,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    flexShrink: 0,
                    transition: 'all 0.15s ease',
                    boxShadow: isSubActive ? '0 2px 6px rgba(0, 72, 157, 0.18)' : '0 1px 2px rgba(0,0,0,0.02)'
                  }}
                >
                  <span>{sub.label}</span>
                  {subCount > 0 && (
                    <span style={{
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      opacity: isSubActive ? 0.95 : 0.8,
                      background: isSubActive ? 'rgba(255, 255, 255, 0.25)' : 'var(--bg-page, #f1f5f9)',
                      color: isSubActive ? '#ffffff' : 'var(--text-muted, #64748b)',
                      padding: '1px 5px',
                      borderRadius: '8px'
                    }}>
                      {subCount.toLocaleString()}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────── */}
      {/* 【Tier 3】 品牌 / 料理類型晶片列 (僅於選定具體分類時展開，避免「全部 20,297」冗餘佔空間) */}
      {/* ─────────────────────────────────────────────────────────── */}
      {currentCategory !== 'all' && (
        <div className="brand-chips-container" style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.35rem',
        padding: '0.3rem 0.5rem',
        background: 'var(--bg-card, #ffffff)',
        borderRadius: '10px',
        border: '1px solid var(--border, #e2e8f0)',
        overflowX: 'auto',
        whiteSpace: 'nowrap',
        scrollbarWidth: 'none'
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.25rem',
          fontSize: '0.72rem',
          fontWeight: 800,
          color: 'var(--text-muted, #64748b)',
          paddingRight: '0.35rem',
          borderRight: '1px solid var(--border, #e2e8f0)',
          flexShrink: 0
        }}>
          {isCuisineMode ? (
            <>
              <Utensils size={13} color="#b45309" />
              <span>類型</span>
            </>
          ) : (
            <>
              <Sparkles size={13} color="var(--primary-text, #00489d)" />
              <span>品牌</span>
            </>
          )}
        </div>

        <div className="tier3-chips-scroll" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          {activeTier3Chips.map(brand => {
            const isChipActive = isCuisineMode
              ? currentCuisine === brand.id
              : brand.isAll
                ? currentBrand === 'all'
                : (currentBrand === brand.id || isBrandMatch(currentBrand, brand.id));

            return (
              <button
                key={brand.id}
                type="button"
                className={`brand-chip-btn ${isChipActive ? 'active' : ''}`}
                onClick={() => (isCuisineMode ? onSelectCuisine(brand.id) : onSelectBrand(brand.id))}
                style={{
                  background: isChipActive
                    ? (brand.activeBg || 'var(--primary-light, #eff6ff)')
                    : 'transparent',
                  color: isChipActive
                    ? (brand.activeText || 'var(--primary-text, #00489d)')
                    : 'var(--text-main, #334155)',
                  border: isChipActive
                    ? `1.5px solid ${brand.color || 'var(--primary, #00489d)'}`
                    : '1px solid var(--border, #e2e8f0)',
                  borderRadius: '16px',
                  padding: '0.22rem 0.65rem',
                  fontSize: '0.75rem',
                  fontWeight: isChipActive ? 700 : 500,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  flexShrink: 0,
                  transition: 'all 0.15s ease',
                  boxShadow: isChipActive ? '0 2px 6px rgba(0, 72, 157, 0.12)' : 'none'
                }}
              >
                {!brand.isAll && (
                  <span style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    background: brand.dotBg || brand.color || 'var(--primary)',
                    display: 'inline-block',
                    flexShrink: 0
                  }} />
                )}
                <span>{brand.label}</span>
                {brand.totalCount > 0 && (
                  <span style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    opacity: 0.85,
                    background: isChipActive ? 'rgba(0, 72, 157, 0.12)' : 'var(--bg-page, #f1f5f9)',
                    color: isChipActive ? (brand.activeText || 'var(--primary-text)') : 'var(--text-muted)',
                    padding: '1px 5px',
                    borderRadius: '8px'
                  }}>
                    {brand.totalCount}
                  </span>
                )}
              </button>
            );
          })}
          {!isCuisineMode && canCollapseShoppingBrands && (
            <button
              type="button"
              className="brand-chip-btn brand-expand-toggle"
              onClick={() => setExpandedScopeKey((prev) => (prev === filterScopeKey ? '' : filterScopeKey))}
              style={{
                borderRadius: '16px',
                padding: '0.22rem 0.65rem',
                fontSize: '0.74rem',
                fontWeight: 700,
                border: '1px dashed var(--primary, #00489d)',
                background: 'var(--primary-light, #eff6ff)',
                color: 'var(--primary-text, #00489d)',
                cursor: 'pointer',
                flexShrink: 0
              }}
            >
              {showAllBrands ? '收合品牌 ▲' : `+ 展開全部 ${rankedBrandItems.length} 家 (還有 ${hiddenBrandCount})`}
            </button>
          )}
        </div>
        </div>
      )}
    </div>
  );
}
