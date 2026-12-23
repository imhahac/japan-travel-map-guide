/**
 * 台灣旅客口語同義詞、錯字容錯與輕量模糊比對字典
 * 獨立拆分自 search.js，保持模組精簡高內聚。
 */

export const TW_COLLOQUIAL_ALIASES = {
  // 便利商店
  '小七': '7-eleven',
  '小7': '7-eleven',
  '711': '7-eleven',
  '7-11': '7-eleven',
  'seven': '7-eleven',
  '全家': 'familymart',
  'fami': 'familymart',
  '勞森': 'lawson',
  '羅森': 'lawson',
  'ローソン': 'lawson',
  '自然羅森': 'natural lawson',
  // 藥妝 / 購物
  '唐吉': '唐吉訶德',
  '唐吉哥德': '唐吉訶德',
  '驚安殿堂': '唐吉訶德',
  '驚安': '唐吉訶德',
  'ドンキ': '唐吉訶德',
  '藥局': '藥妝',
  '藥妝店': '藥妝',
  '退稅': '免稅',
  'taxfree': '免稅',
  '優衣庫': 'uniqlo',
  '無印': '無印良品',
  '大創': 'daiso',
  '百圓店': 'daiso',
  '百元店': 'daiso',
  '三コインズ': '3coins',
  '阿卡將': '藥妝',
  '大國': '大國藥妝',
  '松清': '松本清',
  '畢克': 'bic camera',
  '必酷': 'bic camera',
  '友都八喜': 'yodobashi',
  // 餐飲
  '牛肉飯': '牛丼',
  '拉面': '拉麵',
  '一蘭拉面': '一蘭',
  '一風堂拉面': '一風堂',
  '烏龍': '烏龍麵',
  '迴轉壽司': '壽司',
  '壽司朗': '壽司郎',
  '藏寿司': '藏壽司',
  '薩利亞': '薩莉亞',
  '宵夜': '深夜',
  '半夜': '深夜',
  '消夜': '深夜',
  '和牛燒肉': '燒肉',
  '烤肉': '燒肉',
  '烤雞串': '燒鳥',
  '串燒': '燒鳥',
  '豬排': '炸豬排',
  '咖啡廳': '咖啡',
  '早點': '早餐',
  // 飯店
  '東橫': '東橫inn',
  '多米': 'dormy inn',
  '超級酒店': 'super hotel',
  '溫泉飯店': '大浴場',
  '溫泉': '大浴場',
  '野乃': '御宿野乃',
  '平價飯店': '東橫inn'
};

/**
 * 輕量 Damerau-Levenshtein 距離（僅限上限 maxDist，超過立即提早返回以維持 < 15ms 效能）
 */
export function isWithinEditDistance(a = '', b = '', maxDist = 1) {
  const s = String(a);
  const t = String(b);
  if (s === t) return true;
  const lenA = s.length;
  const lenB = t.length;
  if (Math.abs(lenA - lenB) > maxDist) return false;
  if (lenA < 3 || lenB < 3) return false;

  const dp = Array.from({ length: lenA + 1 }, () => new Array(lenB + 1).fill(0));
  for (let i = 0; i <= lenA; i++) dp[i][0] = i;
  for (let j = 0; j <= lenB; j++) dp[0][j] = j;

  for (let i = 1; i <= lenA; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= lenB; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + cost);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return false;
  }
  return dp[lenA][lenB] <= maxDist;
}

export function resolveColloquialAlias(token = '') {
  return TW_COLLOQUIAL_ALIASES[token] || '';
}
