/**
 * 日本當下時段 (JST / Asia/Tokyo) 智慧生活圈推薦引擎
 * 直接重用 features.js 的 getJapanClockInfo，確保單一時間真實來源。
 */

import { getJapanClockInfo } from './features.js';

export const JST_DAYPARTS = [
  {
    id: 'morning',
    label: '🌅 早安出發',
    range: '06:00–10:59',
    summary: '找免費早餐飯店、晨間咖啡或寄物櫃',
    presets: [
      { id: 'breakfast_hotel', label: '🍳 免費早餐飯店', category: '飯店', features: ['free_breakfast'] },
      { id: 'open_morning', label: '🟢 現在營業中', openNowOnly: true },
      { id: 'cvs_morning', label: '🏪 超商買早餐', category: '便利商店' }
    ]
  },
  {
    id: 'daytime',
    label: '☀️ 日間探索',
    range: '11:00–16:59',
    summary: '衝 Tabelog 名店、營業中餐廳與免稅採買',
    presets: [
      { id: 'tabelog_open', label: '🏆 Tabelog 名店', category: 'Tabelog名店', openNowOnly: true },
      { id: 'zero_tax', label: '💎 0% 免稅採買', category: '購物藥妝', features: ['zero_tax_fee'] },
      { id: 'rainy_pick', label: '☔ 雨天地下直結', contextScene: 'rainy_indoor' }
    ]
  },
  {
    id: 'evening',
    label: '🌆 晚間補貨',
    range: '17:00–21:59',
    summary: '吃晚餐、補貨藥妝與唐吉訶德退稅掃貨',
    presets: [
      { id: 'dinner_open', label: '🍜 營業中美食', category: '美食餐廳', openNowOnly: true },
      { id: 'drugstore_evening', label: '🛍️ 藥妝／免稅', category: '購物藥妝', features: ['tax_free'] },
      { id: 'donki_evening', label: '🌙 唐吉訶德', category: '購物藥妝', brand: '唐吉訶德' }
    ]
  },
  {
    id: 'late_night',
    label: '🌙 深夜急救',
    range: '22:00–05:59',
    summary: '24H 超商、宵夜拉麵與回飯店順路補給',
    presets: [
      { id: 'late_scene', label: '🌙 深夜宵夜', contextScene: 'late_night' },
      { id: 'cvs_24h', label: '🏪 24H 超商', category: '便利商店', features: ['24h'] },
      { id: 'open_now_night', label: '🟢 此刻營業中', openNowOnly: true }
    ]
  }
];

export function getJstDaypartInfo(nowDate = new Date()) {
  const clock = getJapanClockInfo(nowDate);
  const hour = Math.floor(clock.minutes / 60);
  let id = 'late_night';
  if (hour >= 6 && hour < 11) id = 'morning';
  else if (hour >= 11 && hour < 17) id = 'daytime';
  else if (hour >= 17 && hour < 22) id = 'evening';

  const pad = (n) => String(n).padStart(2, '0');
  const timeText = `${pad(hour)}:${pad(clock.minutes % 60)}`;
  const daypart = JST_DAYPARTS.find((d) => d.id === id) || JST_DAYPARTS[1];

  return {
    ...daypart,
    timeText,
    dayZh: clock.dayZh,
    isHoliday: clock.isHoliday
  };
}
