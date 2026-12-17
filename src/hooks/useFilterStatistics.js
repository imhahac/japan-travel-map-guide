import { useMemo } from 'react';

/**
 * 統一聚合分類／子類／品牌／料理類統計計數，優先採用預生成之 meta_index 索引
 */
export function useFilterStatistics({ metaIndex, spots = [], selectedCategory = 'all', selectedSubcategory = 'all' }) {
  const totalSpotsCount = metaIndex?.totalSpots ?? spots.length;

  const categoryCounts = useMemo(() => {
    if (metaIndex?.categoryCounts) return metaIndex.categoryCounts;
    const counts = { all: spots.length };
    spots.forEach((s) => {
      counts[s.category] = (counts[s.category] || 0) + 1;
    });
    return counts;
  }, [metaIndex, spots]);

  const subcategoryCounts = useMemo(() => {
    if (metaIndex?.subcategoryCountsByCategory) {
      return metaIndex.subcategoryCountsByCategory[selectedCategory] || {};
    }
    const counts = {};
    spots.forEach((s) => {
      if (s.subcategory && (selectedCategory === 'all' || s.category === selectedCategory)) {
        counts[s.subcategory] = (counts[s.subcategory] || 0) + 1;
      }
    });
    return counts;
  }, [metaIndex, spots, selectedCategory]);

  const brandCounts = useMemo(() => {
    if (metaIndex?.brandCountsByScope) {
      return metaIndex.brandCountsByScope[`${selectedCategory}::${selectedSubcategory}`] || {};
    }
    const counts = {};
    spots.forEach((s) => {
      if (
        s.brand &&
        (selectedCategory === 'all' || s.category === selectedCategory) &&
        (selectedSubcategory === 'all' || s.subcategory === selectedSubcategory)
      ) {
        counts[s.brand] = (counts[s.brand] || 0) + 1;
      }
    });
    return counts;
  }, [metaIndex, spots, selectedCategory, selectedSubcategory]);

  const cuisineCounts = useMemo(() => {
    if (metaIndex?.cuisineCountsByScope) {
      return metaIndex.cuisineCountsByScope[`${selectedCategory}::${selectedSubcategory}`] || {};
    }
    const counts = {};
    spots.forEach((s) => {
      if (
        s.cuisine &&
        (selectedCategory === 'all' || s.category === selectedCategory) &&
        (selectedSubcategory === 'all' || s.subcategory === selectedSubcategory)
      ) {
        counts[s.cuisine] = (counts[s.cuisine] || 0) + 1;
      }
    });
    return counts;
  }, [metaIndex, spots, selectedCategory, selectedSubcategory]);

  return {
    totalSpotsCount,
    categoryCounts,
    subcategoryCounts,
    brandCounts,
    cuisineCounts
  };
}
