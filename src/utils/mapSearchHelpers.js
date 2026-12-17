import {
  BedDouble,
  Utensils,
  Award,
  Trophy,
  ShoppingBag,
  Store
} from 'lucide-react';

export const RECENT_STORAGE_KEY = 'japan_guide_recent_searches_v1';

export const POPULAR_SUGGESTIONS = [
  { label: '新宿站', type: 'keyword' },
  { label: '一蘭拉麵', type: 'keyword' },
  { label: '東橫INN', type: 'keyword' },
  { label: '唐吉訶德', type: 'keyword' },
  { label: '京都站', type: 'keyword' },
  { label: '淺草', type: 'keyword' },
  { label: 'UNIQLO', type: 'keyword' },
  { label: '博多站', type: 'keyword' }
];

export const QUICK_MAP_CHIPS = [
  { id: '飯店', label: '飯店旅館', icon: BedDouble, color: '#00489d' },
  { id: '美食餐廳', label: '在地美食', icon: Utensils, color: '#ea580c' },
  { id: '米其林餐廳', label: '米其林餐廳', icon: Award, color: '#991b1b' },
  { id: 'Tabelog名店', label: 'Tabelog 名店', icon: Trophy, color: '#b45309' },
  { id: '購物藥妝', label: '購物藥妝', icon: ShoppingBag, color: '#ca8a04' },
  { id: '便利商店', label: '便利商店', icon: Store, color: '#16a34a' }
];

export function loadRecentSearches() {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === 'object' && typeof item.label === 'string' && item.label.trim().length > 0)
      .slice(0, 6);
  } catch {
    return [];
  }
}

export function saveRecentSearch(entry) {
  try {
    const current = loadRecentSearches();
    const filtered = current.filter(
      (item) => !(item.type === entry.type && item.label === entry.label)
    );
    const updated = [entry, ...filtered].slice(0, 6);
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
}
