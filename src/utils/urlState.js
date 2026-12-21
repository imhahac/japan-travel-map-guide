/**
 * v0.3.2 URL 查詢參數安全解析與雙向同步模組
 * - 嚴格白名單驗證與長度限制，防範 URL 注入
 * - 若網址帶有 #share= 旅伴分享連結，一律由 #share= 優先，不套用 ?query 篩選
 */

import { CATEGORIES, SUBCATEGORIES_MAP, BRANDS_REGISTRY, CUISINE_TYPES } from '../constants/taxonomy.js';
import { PREFECTURE_CENTERS } from './search.js';

const VALID_CATEGORIES = new Set(CATEGORIES.map((c) => c.id));
const VALID_SUBCATEGORIES = new Set(
  Object.values(SUBCATEGORIES_MAP).flat().map((item) => item.id).filter((id) => id !== 'all')
);
const VALID_BRANDS = new Set(BRANDS_REGISTRY.map((b) => b.id));
const VALID_CUISINES = new Set(CUISINE_TYPES.map((c) => c.id));
const VALID_PREFECTURES = new Set(Object.keys(PREFECTURE_CENTERS));
const VALID_REGIONS = new Set([
  '全部地區',
  '北海道',
  '東北',
  '關東',
  '東海・甲信越・北陸',
  '近畿',
  '中國・四國',
  '九州・沖繩'
]);
const VALID_WALK = new Set(['all', '3', '5', '10']);
const VALID_SCENES = new Set(['all', 'late_night', 'rainy_indoor', 'airport_arrival']);

function cleanParam(raw, maxLen = 60) {
  if (typeof raw !== 'string') return '';
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code >= 32 && code !== 127) out += raw[i];
  }
  return out.trim().slice(0, maxLen);
}

/**
 * 解析網址查詢字串，回傳通過安全驗證之篩選物件；若為 #share= 連結或無有效參數則回傳 null
 */
export function parseFilterUrlParams(searchStr = '', hashStr = '') {
  if (typeof hashStr === 'string' && hashStr.startsWith('#share=')) {
    return null;
  }
  if (!searchStr || typeof searchStr !== 'string') return null;

  const params = new URLSearchParams(searchStr);
  const parsed = {};
  let hasAny = false;

  const cat = cleanParam(params.get('cat') || '', 20);
  if (cat && cat !== 'all' && VALID_CATEGORIES.has(cat)) {
    parsed.category = cat;
    hasAny = true;
  }

  const sub = cleanParam(params.get('sub') || '', 30);
  if (sub && sub !== 'all' && VALID_SUBCATEGORIES.has(sub)) {
    parsed.subcategory = sub;
    hasAny = true;
  }

  const brand = cleanParam(params.get('brand') || '', 40);
  if (brand && brand !== 'all' && VALID_BRANDS.has(brand)) {
    parsed.brand = brand;
    hasAny = true;
  }

  const cuisine = cleanParam(params.get('cuisine') || '', 30);
  if (cuisine && cuisine !== 'all' && VALID_CUISINES.has(cuisine)) {
    parsed.cuisine = cuisine;
    hasAny = true;
  }

  const region = cleanParam(params.get('region') || '', 30);
  if (region && region !== '全部地區' && VALID_REGIONS.has(region)) {
    parsed.region = region;
    hasAny = true;
  }

  const pref = cleanParam(params.get('pref') || '', 20);
  if (pref && pref !== '全部都道府縣' && VALID_PREFECTURES.has(pref)) {
    parsed.prefecture = pref;
    hasAny = true;
  }

  const walk = cleanParam(params.get('walk') || '', 10);
  if (walk && walk !== 'all' && VALID_WALK.has(walk)) {
    parsed.walkFilter = walk;
    hasAny = true;
  }

  const scene = cleanParam(params.get('scene') || '', 30);
  if (scene && scene !== 'all' && VALID_SCENES.has(scene)) {
    parsed.contextScene = scene;
    hasAny = true;
  }

  const openNow = cleanParam(params.get('open') || '', 6);
  if (openNow === '1' || openNow === 'true') {
    parsed.openNowOnly = true;
    hasAny = true;
  }

  const station = cleanParam(params.get('station') || '', 40);
  if (station) {
    parsed.station = station;
    hasAny = true;
  }

  const q = cleanParam(params.get('q') || '', 60);
  if (q) {
    parsed.searchQuery = q;
    hasAny = true;
  }

  const spotId = cleanParam(params.get('spot') || '', 80);
  if (spotId && /^[a-z0-9_-]{2,80}$/i.test(spotId)) {
    parsed.spotId = spotId;
    hasAny = true;
  }

  return hasAny ? parsed : null;
}

/**
 * 將目前篩選條件序列化為乾淨查詢字串（全預設時回傳空字串）
 */
export function buildFilterUrlSearch({
  selectedCategory = 'all',
  selectedSubcategory = 'all',
  selectedBrand = 'all',
  selectedCuisine = 'all',
  selectedRegion = '全部地區',
  selectedPrefecture = '全部都道府縣',
  walkFilter = 'all',
  contextScene = 'all',
  openNowOnly = false,
  selectedStation = null,
  searchQuery = '',
  selectedSpotId = ''
} = {}) {
  const params = new URLSearchParams();

  if (selectedCategory && selectedCategory !== 'all' && VALID_CATEGORIES.has(selectedCategory)) {
    params.set('cat', selectedCategory);
  }
  if (selectedSubcategory && selectedSubcategory !== 'all' && VALID_SUBCATEGORIES.has(selectedSubcategory)) {
    params.set('sub', cleanParam(selectedSubcategory, 30));
  }
  if (selectedBrand && selectedBrand !== 'all' && VALID_BRANDS.has(selectedBrand)) {
    params.set('brand', cleanParam(selectedBrand, 40));
  }
  if (selectedCuisine && selectedCuisine !== 'all' && VALID_CUISINES.has(selectedCuisine)) {
    params.set('cuisine', selectedCuisine);
  }
  if (selectedRegion && selectedRegion !== '全部地區' && VALID_REGIONS.has(selectedRegion)) {
    params.set('region', selectedRegion);
  }
  if (selectedPrefecture && selectedPrefecture !== '全部都道府縣' && VALID_PREFECTURES.has(selectedPrefecture)) {
    params.set('pref', cleanParam(selectedPrefecture, 20));
  }
  if (walkFilter && walkFilter !== 'all' && VALID_WALK.has(String(walkFilter))) {
    params.set('walk', String(walkFilter));
  }
  if (contextScene && contextScene !== 'all' && VALID_SCENES.has(contextScene)) {
    params.set('scene', contextScene);
  }
  if (openNowOnly) {
    params.set('open', '1');
  }
  if (selectedStation?.name) {
    params.set('station', cleanParam(selectedStation.name, 40));
  }
  const cleanQ = cleanParam(searchQuery, 60);
  if (cleanQ) {
    params.set('q', cleanQ);
  }
  const cleanSpotId = cleanParam(selectedSpotId, 80);
  if (cleanSpotId && /^[a-z0-9_-]{2,80}$/i.test(cleanSpotId)) {
    params.set('spot', cleanSpotId);
  }

  const qs = params.toString();
  return qs ? `?${qs}` : '';
}
