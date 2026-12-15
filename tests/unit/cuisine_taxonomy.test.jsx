import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  normalizeCuisineType,
  usesCuisineTier3
} from '../../src/constants/taxonomy.js';
import {
  parseFilterUrlParams,
  buildFilterUrlSearch
} from '../../src/utils/urlState.js';
import { hydrateSearchLiteData } from '../../src/utils/dataLoader.js';
import CategoryFilter from '../../src/components/CategoryFilter.jsx';

describe('Cuisine Taxonomy Normalization & Tier 3 Upgrade', () => {
  it('merges Japanese and Traditional Chinese cuisine synonyms cleanly', () => {
    expect(normalizeCuisineType(['Award 銅賞', '日本料理'])).toBe('日本料理');
    expect(normalizeCuisineType(['米其林一星', '日本菜', '¥¥¥'])).toBe('日本料理');
    expect(normalizeCuisineType(['Award 銀賞', 'フレンチ'])).toBe('法式料理');
    expect(normalizeCuisineType(['必比登推介', 'フランス料理'])).toBe('法式料理');
    expect(normalizeCuisineType(['百名店・義式料理', 'イタリアン'])).toBe('義式料理');
    expect(normalizeCuisineType(['Award 金賞', '寿司'])).toBe('壽司');
    expect(normalizeCuisineType(['百名店', '百名店・拉麵'])).toBe('拉麵');
    expect(normalizeCuisineType(['米其林二星', '天ぷら'])).toBe('天婦羅');
    expect(normalizeCuisineType(['Award 銅賞', '焼き鳥・鳥料理'])).toBe('燒鳥・串燒');
    expect(normalizeCuisineType(['米其林一星', 'イノベーティブ'])).toBe('創新料理');
    expect(normalizeCuisineType(['百名店', '百名店・咖哩'])).toBe('咖哩');
    expect(normalizeCuisineType(['百名店', '百名店・漢堡'])).toBe('漢堡');
    expect(normalizeCuisineType(['百名店', '百名店・炸豬排'])).toBe('炸豬排');
    expect(normalizeCuisineType(['百名店', '百名店・和菓子・甘味'])).toBe('和菓子・甘味');
    expect(normalizeCuisineType(['百名店', '百名店・烘焙麵包'])).toBe('烘焙麵包');
    expect(normalizeCuisineType(['百名店', '百名店・鰻魚'])).toBe('鰻魚');
    expect(normalizeCuisineType(['百名店', '百名店・壽喜燒・涮涮鍋'])).toBe('壽喜燒・涮涮鍋');
    expect(normalizeCuisineType(['百名店', '百名店・西班牙料理'])).toBe('西班牙料理');
    expect(normalizeCuisineType(['百名店', '百名店・亞洲料理'])).toBe('亞洲料理');
    expect(normalizeCuisineType(['米其林入選', '秘魯菜'])).toBe('異國・其他料理');

    expect(usesCuisineTier3('Tabelog名店')).toBe(true);
    expect(usesCuisineTier3('米其林餐廳')).toBe(true);
    expect(usesCuisineTier3('美食餐廳')).toBe(false);
  });

  it('parses and serializes ?cuisine= URL param with whitelist validation', () => {
    const parsed = parseFilterUrlParams('?cat=Tabelog%E5%90%8D%E5%BA%97&sub=Award+%E9%8A%85%E8%B3%9E&cuisine=%E5%A3%BD%E5%8F%B8', '');
    expect(parsed.category).toBe('Tabelog名店');
    expect(parsed.subcategory).toBe('Award 銅賞');
    expect(parsed.cuisine).toBe('壽司');

    const invalid = parseFilterUrlParams('?cuisine=EvilScript', '');
    expect(invalid).toBeNull();

    const qs = buildFilterUrlSearch({
      selectedCategory: '米其林餐廳',
      selectedSubcategory: '米其林一星',
      selectedCuisine: '法式料理'
    });
    const params = new URLSearchParams(qs);
    expect(params.get('cat')).toBe('米其林餐廳');
    expect(params.get('sub')).toBe('米其林一星');
    expect(params.get('cuisine')).toBe('法式料理');
  });

  it('hydrates 12th tuple element (cuisine) in search_lite v2 cleanly', () => {
    const hydrated = hydrateSearchLiteData({
      v: 2,
      d: {
        b: ['Award 金賞'],
        c: ['Tabelog名店'],
        p: ['東京都'],
        st: ['澀谷站'],
        sh: ['tokyo'],
        cu: ['壽司']
      },
      r: [['tabelog-1', 'Sushi Test', '', 0, 0, 0, 0, 5, 35.65, 139.7, 0, 0]]
    });
    expect(hydrated[0].cuisine).toBe('壽司');
  });

  it('renders dynamic cuisine chips sorted by count in Tier 3 for Tabelog and Michelin', () => {
    const onSelectCuisine = vi.fn();
    render(
      <CategoryFilter
        currentCategory="Tabelog名店"
        categoryCounts={{ Tabelog名店: 872 }}
        currentSubcategory="Award 銅賞"
        subcategoryCounts={{ 'Award 銅賞': 480 }}
        currentCuisine="all"
        onSelectCuisine={onSelectCuisine}
        cuisineCounts={{
          日本料理: 140,
          壽司: 95,
          法式料理: 50,
          拉麵: 0
        }}
      />
    );

    expect(screen.getByText('類型')).toBeTruthy();
    expect(screen.getByText('全部類型')).toBeTruthy();
    expect(screen.getByText('日本料理')).toBeTruthy();
    expect(screen.getByText('壽司')).toBeTruthy();
    expect(screen.getByText('法式料理')).toBeTruthy();
    expect(screen.queryByText('拉麵')).toBeNull();

    fireEvent.click(screen.getByText('壽司'));
    expect(onSelectCuisine).toHaveBeenCalledWith('壽司');
  });
});
