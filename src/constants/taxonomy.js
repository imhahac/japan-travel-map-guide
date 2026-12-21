/**
 * 日本旅遊地圖導覽 - 核心分類與品牌統一辭典 (Single Source of Truth)
 * 嚴格規範 Tier 1 (大類) ➔ Tier 2 (次級業態/料理子類) ➔ Tier 3 (連鎖品牌)
 */

export const CATEGORIES = [
  { id: 'all', label: '全部', iconName: 'LayoutGrid', color: '#00489d' },
  { id: '飯店', label: '飯店旅館', iconName: 'BedDouble', color: '#00489d' },
  { id: '購物藥妝', label: '購物藥妝', iconName: 'ShoppingBag', color: '#ca8a04' },
  { id: '美食餐廳', label: '在地美食', iconName: 'Utensils', color: '#ea580c' },
  { id: '米其林餐廳', label: '米其林餐廳', iconName: 'Award', color: '#991b1b' },
  { id: 'Tabelog名店', label: 'Tabelog 名店', iconName: 'Trophy', color: '#b45309' },
  { id: '便利商店', label: '便利商店', iconName: 'Store', color: '#16a34a' }
];

export const SUBCATEGORIES_MAP = {
  飯店: [
    { id: 'all', label: '全部飯店' },
    { id: '商務飯店', label: '商務飯店' }
  ],
  購物藥妝: [
    { id: 'all', label: '全部購物' },
    { id: '藥妝量販', label: '綜合藥妝量販' },
    { id: 'Outlet・大型商場', label: 'Outlet・商場百貨' },
    { id: '鞋履・運動', label: '鞋履・運動戶外' },
    { id: '3C家電', label: '3C數位家電' },
    { id: '流行服飾', label: '流行服飾配件' },
    { id: '生活雜貨', label: '生活文具雜貨' },
    { id: '平價百貨', label: '百円平價百貨' }
  ],
  美食餐廳: [
    { id: 'all', label: '全部美食' },
    { id: '鍋物料理', label: '鍋物料理' },
    { id: '燒肉', label: '日式燒肉' },
    { id: '拉麵', label: '日式拉麵' },
    { id: '牛丼', label: '平價牛丼' },
    { id: '壽司', label: '迴轉壽司' },
    { id: '定食', label: '和風定食' },
    { id: '家庭餐廳', label: '家庭餐廳' },
    { id: '漢堡輕食', label: '漢堡輕食' },
    { id: '咖啡', label: '喫茶咖啡' },
    { id: '烏龍麵', label: '烏龍麵' },
    { id: '天丼・炸物', label: '天丼・炸物' }
  ],
  米其林餐廳: [
    { id: 'all', label: '全部米其林' },
    { id: '米其林三星', label: '米其林三星' },
    { id: '米其林二星', label: '米其林二星' },
    { id: '米其林一星', label: '米其林一星' },
    { id: '必比登推介', label: '必比登推介' },
    { id: '米其林入選', label: '米其林入選' }
  ],
  Tabelog名店: [
    { id: 'all', label: '全部 Tabelog' },
    { id: 'Award 金賞', label: 'Award 金賞 (Gold)' },
    { id: 'Award 銀賞', label: 'Award 銀賞 (Silver)' },
    { id: 'Award 銅賞', label: 'Award 銅賞 (Bronze)' },
    { id: '百名店', label: '食べログ百名店' }
  ],
  便利商店: [
    { id: 'all', label: '全部超商' },
    { id: '連鎖超商', label: '連鎖超商' }
  ]
};

export const BRANDS_REGISTRY = [
  // ── 飯店旅館 (商務飯店) ──
  {
    id: '東橫INN',
    label: '東橫 INN',
    shortLabel: '東橫 INN',
    category: '飯店',
    subcategory: '商務飯店',
    aliases: ['東橫INN', '東橫 INN', 'Toyoko Inn', '東横イン'],
    color: '#00489d',
    dotBg: '#00489d',
    activeBg: '#eff6ff',
    activeText: '#1e40af'
  },
  {
    id: 'APA飯店',
    label: 'APA 飯店',
    shortLabel: 'APA 飯店',
    category: '飯店',
    subcategory: '商務飯店',
    aliases: ['APA飯店', 'APA 飯店', 'APA Hotel', 'アパホテル', 'APA'],
    color: '#d97706',
    dotBg: '#d97706',
    activeBg: '#fef3c7',
    activeText: '#92400e'
  },
  {
    id: 'Super Hotel',
    label: 'Super Hotel',
    shortLabel: 'Super Hotel',
    category: '飯店',
    subcategory: '商務飯店',
    aliases: ['Super Hotel', 'スーパーホテル', '超級酒店', 'SuperHotel'],
    color: '#65a30d',
    dotBg: '#65a30d',
    activeBg: '#ecfccb',
    activeText: '#3f6212'
  },
  {
    id: 'Dormy Inn',
    label: 'Dormy Inn',
    shortLabel: 'Dormy Inn',
    category: '飯店',
    subcategory: '商務飯店',
    aliases: ['Dormy Inn', 'ドーミーイン', '多米飯店', 'dormy', 'LA VISTA', 'ラビスタ', 'global cabin'],
    color: '#0d9488',
    dotBg: '#0d9488',
    activeBg: '#ccfbf1',
    activeText: '#115e59'
  },
  {
    id: '御宿野乃',
    label: '御宿 野乃',
    shortLabel: '御宿 野乃',
    category: '飯店',
    subcategory: '商務飯店',
    aliases: ['御宿野乃', '御宿 野乃', 'Onyado Nono', '天然温泉 御宿 野乃', '野乃'],
    color: '#9f1239',
    dotBg: '#9f1239',
    activeBg: '#ffe4e6',
    activeText: '#881337'
  },

  // ── 購物藥妝 (綜合藥妝量販) ──
  {
    id: '唐吉訶德',
    label: '唐吉訶德 (Donki)',
    shortLabel: '唐吉訶德',
    category: '購物藥妝',
    subcategory: '藥妝量販',
    aliases: ['唐吉訶德', '唐吉訶德 (Donki)', 'Don Quijote', 'ドン・キホーテ', 'Donki'],
    color: '#ca8a04',
    dotBg: '#eab308',
    activeBg: '#fef9c3',
    activeText: '#854d0e'
  },
  {
    id: '松本清',
    label: '松本清 (Matsukiyo)',
    shortLabel: '松本清',
    category: '購物藥妝',
    subcategory: '藥妝量販',
    aliases: ['松本清', '松本清 (Matsukiyo)', 'Matsumoto Kiyoshi', 'マツモトキヨシ'],
    color: '#2563eb',
    dotBg: '#3b82f6',
    activeBg: '#eff6ff',
    activeText: '#1d4ed8'
  },
  {
    id: '大國藥妝',
    label: '大國藥妝 (0%退稅)',
    shortLabel: '大國藥妝',
    category: '購物藥妝',
    subcategory: '藥妝量販',
    aliases: ['大國藥妝', 'ダイコクドラッグ', 'Daikoku', 'Daikoku Drug'],
    color: '#16a34a',
    dotBg: '#16a34a',
    activeBg: '#dcfce7',
    activeText: '#166534'
  },
  {
    id: '札幌藥妝',
    label: '札幌藥妝 (0%退稅)',
    shortLabel: '札幌藥妝',
    category: '購物藥妝',
    subcategory: '藥妝量販',
    aliases: ['札幌藥妝', 'サツドラ', 'Satudora'],
    color: '#0284c7',
    dotBg: '#0284c7',
    activeBg: '#e0f2fe',
    activeText: '#0369a1'
  },

  // ── 購物藥妝 (Outlet・大型商場) ──
  {
    id: '三井 Outlet Park',
    label: '三井 Outlet Park',
    shortLabel: '三井Outlet',
    category: '購物藥妝',
    subcategory: 'Outlet・大型商場',
    aliases: ['三井 Outlet Park', '三井Outlet', '三井アウトレットパーク'],
    color: '#7c3aed',
    dotBg: '#7c3aed',
    activeBg: '#f3e8ff',
    activeText: '#6b21a8'
  },
  {
    id: 'LaLaport',
    label: 'LaLaport',
    shortLabel: 'LaLaport',
    category: '購物藥妝',
    subcategory: 'Outlet・大型商場',
    aliases: ['LaLaport', 'ららぽーと', '三井購物園區 LaLaport'],
    color: '#9333ea',
    dotBg: '#9333ea',
    activeBg: '#faf5ff',
    activeText: '#7e22ce'
  },
  {
    id: 'AEON 永旺夢樂城',
    label: 'AEON 永旺夢樂城',
    shortLabel: 'AEON Mall',
    category: '購物藥妝',
    subcategory: 'Outlet・大型商場',
    aliases: ['AEON 永旺夢樂城', 'AEON', 'AEON Mall', 'AEON MALL', 'イオンモール'],
    color: '#a21caf',
    dotBg: '#a21caf',
    activeBg: '#fdf4ff',
    activeText: '#86198f'
  },
  {
    id: '沖繩 PARCO CITY',
    label: '沖繩 PARCO CITY',
    shortLabel: 'PARCO CITY',
    category: '購物藥妝',
    subcategory: 'Outlet・大型商場',
    aliases: ['沖繩 PARCO CITY', 'PARCO CITY', 'サンエー浦添西海岸 PARCO CITY'],
    color: '#db2777',
    dotBg: '#db2777',
    activeBg: '#fdf2f8',
    activeText: '#be185d'
  },
  {
    id: '沖繩 ASHIBINAA',
    label: '沖繩 ASHIBINAA',
    shortLabel: 'ASHIBINAA',
    category: '購物藥妝',
    subcategory: 'Outlet・大型商場',
    aliases: ['沖繩 ASHIBINAA', '沖繩 OUTLET ASHIBINAA', 'あしびなー'],
    color: '#e11d48',
    dotBg: '#e11d48',
    activeBg: '#fff1f2',
    activeText: '#be123c'
  },
  {
    id: '多慶屋',
    label: '多慶屋 (0%退稅)',
    shortLabel: '多慶屋',
    category: '購物藥妝',
    subcategory: 'Outlet・大型商場',
    aliases: ['多慶屋', '多慶屋 TAKEYA1（御徒町本店）', 'TAKEYA'],
    color: '#6d28d9',
    dotBg: '#6d28d9',
    activeBg: '#ede9fe',
    activeText: '#5b21b6'
  },

  // ── 購物藥妝 (鞋履・運動戶外) ──
  {
    id: 'ABC-MART GRAND STAGE',
    label: 'ABC-MART GS',
    shortLabel: 'ABC-MART GS',
    category: '購物藥妝',
    subcategory: '鞋履・運動',
    aliases: ['ABC-MART GRAND STAGE', 'GRAND STAGE', 'ABC-MART'],
    color: '#0f766e',
    dotBg: '#0d9488',
    activeBg: '#ccfbf1',
    activeText: '#115e59'
  },
  {
    id: 'Super Sports Xebio',
    label: 'Super Sports Xebio',
    shortLabel: 'Xebio 運動',
    category: '購物藥妝',
    subcategory: '鞋履・運動',
    aliases: ['Super Sports Xebio', 'Xebio', 'スーパースポーツゼビオ'],
    color: '#0369a1',
    dotBg: '#0284c7',
    activeBg: '#e0f2fe',
    activeText: '#075985'
  },
  {
    id: '鬼塚虎',
    label: '鬼塚虎 (Onitsuka)',
    shortLabel: '鬼塚虎',
    category: '購物藥妝',
    subcategory: '鞋履・運動',
    aliases: ['鬼塚虎', 'Onitsuka Tiger', 'Onitsuka', 'オニツカタイガー', 'ジ・オニツカ'],
    color: '#b45309',
    dotBg: '#d97706',
    activeBg: '#fef3c7',
    activeText: '#92400e'
  },
  {
    id: 'Alpen',
    label: 'Alpen 運動用品',
    shortLabel: 'Alpen',
    category: '購物藥妝',
    subcategory: '鞋履・運動',
    aliases: ['Alpen', 'Alpen 運動用品', 'アルペン', 'スポーツデポ', 'Sports DEPO', 'ゴルフ５', 'ゴルフ5', 'GOLF5'],
    color: '#0d9488',
    dotBg: '#14b8a6',
    activeBg: '#ccfbf1',
    activeText: '#115e59'
  },

  // ── 購物藥妝 (3C數位家電) ──
  {
    id: 'Bic Camera',
    label: 'Bic Camera',
    shortLabel: 'Bic Camera',
    category: '購物藥妝',
    subcategory: '3C家電',
    aliases: ['Bic Camera', 'BicCamera', 'ビックカメラ'],
    color: '#dc2626',
    dotBg: '#ef4444',
    activeBg: '#fee2e2',
    activeText: '#b91c1c'
  },
  {
    id: '友都八喜 (Yodobashi)',
    label: '友都八喜 (Yodobashi)',
    shortLabel: '友都八喜',
    category: '購物藥妝',
    subcategory: '3C家電',
    aliases: ['友都八喜', '友都八喜 (Yodobashi)', 'Yodobashi', 'Yodobashi Camera', 'ヨドバシカメラ', 'ヨドバシ'],
    color: '#0284c7',
    dotBg: '#0284c7',
    activeBg: '#e0f2fe',
    activeText: '#0369a1'
  },
  {
    id: 'Kojima × Bic Camera',
    label: 'Kojima × Bic',
    shortLabel: 'Kojima',
    category: '購物藥妝',
    subcategory: '3C家電',
    aliases: ['Kojima × Bic Camera', 'Kojima', 'コジマ×ビックカメラ', 'コジマ'],
    color: '#ea580c',
    dotBg: '#ea580c',
    activeBg: '#ffedd5',
    activeText: '#c2410c'
  },
  {
    id: 'Sofmap (ソフマップ)',
    label: 'Sofmap (索芙瑪)',
    shortLabel: 'Sofmap',
    category: '購物藥妝',
    subcategory: '3C家電',
    aliases: ['Sofmap', 'Sofmap (ソフマップ)', 'ソフマップ', '索芙瑪'],
    color: '#2563eb',
    dotBg: '#2563eb',
    activeBg: '#eff6ff',
    activeText: '#1d4ed8'
  },

  // ── 購物藥妝 (流行服飾配件) ──
  {
    id: 'UNIQLO',
    label: 'UNIQLO (優衣庫)',
    shortLabel: 'UNIQLO',
    category: '購物藥妝',
    subcategory: '流行服飾',
    aliases: ['UNIQLO', '優衣庫', 'Uniqlo', 'ユニクロ', 'UQ', 'UNIQLO (優衣庫)'],
    color: '#ef4444',
    dotBg: '#ef4444',
    activeBg: '#fee2e2',
    activeText: '#b91c1c'
  },

  // ── 購物藥妝 (生活文具雜貨) ──
  {
    id: '無印良品',
    label: '無印良品 (MUJI)',
    shortLabel: '無印良品',
    category: '購物藥妝',
    subcategory: '生活雜貨',
    aliases: ['無印良品', 'MUJI', '無印', 'ムジ', '無印良品 (MUJI)', 'CafeMUJI', 'Cafe & Meal MUJI'],
    color: '#7f1d1d',
    dotBg: '#991b1b',
    activeBg: '#fef2f2',
    activeText: '#991b1b'
  },
  {
    id: '3COINS',
    label: '3COINS (スリーコインズ)',
    shortLabel: '3COINS',
    category: '購物藥妝',
    subcategory: '生活雜貨',
    aliases: ['3COINS', '3coins', '3COINS+plus', '3COINS OOOPS', '3COINS station', 'スリーコインズ', '3コインズ', '3COINS (スリーコインズ)'],
    color: '#0d9488',
    dotBg: '#0f766e',
    activeBg: '#f0fdfa',
    activeText: '#115e59'
  },
  {
    id: 'LOFT',
    label: 'LOFT (ロフト)',
    shortLabel: 'LOFT',
    category: '購物藥妝',
    subcategory: '生活雜貨',
    aliases: ['LOFT', 'ロフト', 'Loft', 'LOFT (ロフト)'],
    color: '#eab308',
    dotBg: '#ca8a04',
    activeBg: '#fef9c3',
    activeText: '#854d0e'
  },

  // ── 購物藥妝 (百円平價百貨) ──
  {
    id: 'DAISO',
    label: '大創百貨 (DAISO)',
    shortLabel: 'DAISO',
    category: '購物藥妝',
    subcategory: '平價百貨',
    aliases: ['DAISO', '大創', '大創百貨', 'ダイソー', '大創百貨 (DAISO)', 'Standard Products', 'THREEPPY'],
    color: '#ec4899',
    dotBg: '#db2777',
    activeBg: '#fdf2f8',
    activeText: '#be185d'
  },

  // ── 在地美食 (牛丼) ──
  {
    id: '吉野家',
    label: '吉野家',
    shortLabel: '吉野家',
    category: '美食餐廳',
    subcategory: '牛丼',
    aliases: ['吉野家', 'Yoshinoya'],
    color: '#ea580c',
    dotBg: '#ea580c',
    activeBg: '#ffedd5',
    activeText: '#c2410c'
  },
  {
    id: '松屋',
    label: '松屋',
    shortLabel: '松屋',
    category: '美食餐廳',
    subcategory: '牛丼',
    aliases: ['松屋', 'Matsuya'],
    color: '#0284c7',
    dotBg: '#0284c7',
    activeBg: '#e0f2fe',
    activeText: '#0369a1'
  },
  {
    id: 'すき家',
    label: 'すき家 (Sukiya)',
    shortLabel: 'すき家',
    category: '美食餐廳',
    subcategory: '牛丼',
    aliases: ['すき家', 'すき家 (Sukiya)', 'Sukiya'],
    color: '#dc2626',
    dotBg: '#dc2626',
    activeBg: '#fee2e2',
    activeText: '#b91c1c'
  },

  // ── 在地美食 (拉麵) ──
  {
    id: '一蘭拉麵',
    label: '一蘭拉麵',
    shortLabel: '一蘭',
    category: '美食餐廳',
    subcategory: '拉麵',
    aliases: ['一蘭拉麵', '一蘭', 'Ichiran'],
    color: '#16a34a',
    dotBg: '#dc2626',
    activeBg: '#f0fdf4',
    activeText: '#15803d'
  },
  {
    id: '一風堂',
    label: '一風堂 (IPPUDO)',
    shortLabel: '一風堂',
    category: '美食餐廳',
    subcategory: '拉麵',
    aliases: ['一風堂', '一風堂 (IPPUDO)', 'IPPUDO'],
    color: '#b91c1c',
    dotBg: '#dc2626',
    activeBg: '#fef2f2',
    activeText: '#991b1b'
  },
  {
    id: '六厘舎',
    label: '六厘舎 (Rokurinsha)',
    shortLabel: '六厘舎',
    category: '美食餐廳',
    subcategory: '拉麵',
    aliases: ['六厘舎', '六厘舎 (Rokurinsha)', 'Rokurinsha', '六厘舍', 'ROKURINSHA'],
    color: '#881337',
    dotBg: '#991b1b',
    activeBg: '#fef2f2',
    activeText: '#881337'
  },
  {
    id: '舎鈴',
    label: '舎鈴 (Sharin)',
    shortLabel: '舎鈴',
    category: '美食餐廳',
    subcategory: '拉麵',
    aliases: ['舎鈴', '舎鈴 (Sharin)', 'Sharin', '舍鈴', 'SHARIN'],
    color: '#ea580c',
    dotBg: '#f97316',
    activeBg: '#fff7ed',
    activeText: '#c2410c'
  },

  // ── 在地美食 (壽司) ──
  {
    id: '壽司郎',
    label: '壽司郎 (Sushiro)',
    shortLabel: '壽司郎',
    category: '美食餐廳',
    subcategory: '壽司',
    aliases: ['壽司郎', '壽司郎 (Sushiro)', 'Sushiro', 'スシロー'],
    color: '#dc2626',
    dotBg: '#ef4444',
    activeBg: '#fee2e2',
    activeText: '#b91c1c'
  },
  {
    id: '藏壽司',
    label: '藏壽司 (Kura)',
    shortLabel: '藏壽司',
    category: '美食餐廳',
    subcategory: '壽司',
    aliases: ['藏壽司', '藏壽司 (Kura)', 'Kura Sushi', 'くら寿司'],
    color: '#0284c7',
    dotBg: '#0284c7',
    activeBg: '#e0f2fe',
    activeText: '#0369a1'
  },
  {
    id: 'はま寿司',
    label: 'はま寿司 (Hama)',
    shortLabel: 'はま寿司',
    category: '美食餐廳',
    subcategory: '壽司',
    aliases: ['はま寿司', 'はま寿司 (Hama)', 'Hama Sushi', '濱壽司', '滨寿司', 'はま'],
    color: '#0369a1',
    dotBg: '#0284c7',
    activeBg: '#e0f2fe',
    activeText: '#0369a1'
  },

  // ── 在地美食 (定食) ──
  {
    id: 'やよい軒',
    label: 'やよい軒 (彌生軒)',
    shortLabel: 'やよい軒',
    category: '美食餐廳',
    subcategory: '定食',
    aliases: ['やよい軒', 'やよい軒 (彌生軒)', '彌生軒', 'Yayoi'],
    color: '#d97706',
    dotBg: '#d97706',
    activeBg: '#fef3c7',
    activeText: '#92400e'
  },
  {
    id: '大戶屋',
    label: '大戶屋 (Ootoya)',
    shortLabel: '大戶屋',
    category: '美食餐廳',
    subcategory: '定食',
    aliases: ['大戶屋', '大戶屋 (Ootoya)', 'Ootoya'],
    color: '#1e3a8a',
    dotBg: '#1e3a8a',
    activeBg: '#eff6ff',
    activeText: '#1e40af'
  },
  {
    id: 'ねぎし',
    label: 'ねぎし (Negishi 牛舌)',
    shortLabel: 'ねぎし',
    category: '美食餐廳',
    subcategory: '定食',
    aliases: ['ねぎし', 'Negishi', 'ねぎしフードサービス', '根岸', '牛たん ねぎし', '牛たん・とろろ・麦めし ねぎし'],
    color: '#b45309',
    dotBg: '#d97706',
    activeBg: '#fef3c7',
    activeText: '#92400e'
  },

  // ── 在地美食 (咖啡) ──
  {
    id: '客美多咖啡',
    label: '客美多咖啡',
    shortLabel: '客美多',
    category: '美食餐廳',
    subcategory: '咖啡',
    aliases: ['客美多咖啡', '客美多', "Komeda's Coffee", 'コメダ珈琲店'],
    color: '#78350f',
    dotBg: '#92400e',
    activeBg: '#fef3c7',
    activeText: '#78350f'
  },

  // ── 在地美食 (家庭餐廳) ──
  {
    id: '薩莉亞',
    label: '薩莉亞 (Saizeriya)',
    shortLabel: '薩莉亞',
    category: '美食餐廳',
    subcategory: '家庭餐廳',
    aliases: ['薩莉亞', '薩莉亞 (Saizeriya)', 'Saizeriya', 'サイゼリヤ', 'サイゼ'],
    color: '#008837',
    dotBg: '#008837',
    activeBg: '#f0fdf4',
    activeText: '#15803d'
  },

  // ── 在地美食 (漢堡輕食) ──
  {
    id: 'Shake Shack',
    label: 'Shake Shack',
    shortLabel: 'Shake Shack',
    category: '美食餐廳',
    subcategory: '漢堡輕食',
    aliases: ['Shake Shack', 'ShakeShack', 'シェイクシャック', '昔客來'],
    color: '#558b2f',
    dotBg: '#689f38',
    activeBg: '#f1f8e9',
    activeText: '#33691e'
  },
  {
    id: 'Wendy\'s First Kitchen',
    label: 'Wendy\'s First Kitchen',
    shortLabel: 'Wendy\'s',
    category: '美食餐廳',
    subcategory: '漢堡輕食',
    aliases: ['Wendy\'s First Kitchen', 'Wendys', 'Wendy\'s', 'ウェンディーズ', 'ファーストキッチン', 'First Kitchen', 'WFK', '溫蒂漢堡'],
    color: '#e11d48',
    dotBg: '#e11d48',
    activeBg: '#ffe4e6',
    activeText: '#be123c'
  },

  // ── 在地美食 (鍋物料理) ──
  {
    id: 'しゃぶ葉',
    label: 'しゃぶ葉 (涮乃葉)',
    shortLabel: 'しゃぶ葉',
    category: '美食餐廳',
    subcategory: '鍋物料理',
    aliases: ['しゃぶ葉', 'しゃぶ葉 (涮乃葉)', '涮乃葉', 'Syabuyo', 'syabuyo', 'シャブヨウ', 'しゃぶしゃぶ'],
    color: '#dc2626',
    dotBg: '#dc2626',
    activeBg: '#fef2f2',
    activeText: '#991b1b'
  },

  // ── 在地美食 (日式燒肉 & Phase 4 人氣拉麵) ──
  {
    id: '敘敘苑',
    label: '敘敘苑 (叙々苑)',
    shortLabel: '敘敘苑',
    category: '美食餐廳',
    subcategory: '燒肉',
    aliases: ['敘敘苑', '叙々苑', 'Jojoen', '游玄亭', '燒肉'],
    color: '#991b1b',
    dotBg: '#991b1b',
    activeBg: '#fef2f2',
    activeText: '#7f1d1d'
  },
  {
    id: 'AFURI',
    label: 'AFURI (柚子鹽拉麵)',
    shortLabel: 'AFURI',
    category: '美食餐廳',
    subcategory: '拉麵',
    aliases: ['AFURI', '阿夫利', '柚子鹽拉麵'],
    color: '#ca8a04',
    dotBg: '#eab308',
    activeBg: '#fefce8',
    activeText: '#854d0e'
  },
  {
    id: '藍瓶咖啡',
    label: '藍瓶咖啡 (Blue Bottle)',
    shortLabel: '藍瓶咖啡',
    category: '美食餐廳',
    subcategory: '咖啡',
    aliases: ['藍瓶咖啡', 'Blue Bottle', 'Blue Bottle Coffee', 'ブルーボトルコーヒー', 'ブルーボトル'],
    color: '#0284c7',
    dotBg: '#0284c7',
    activeBg: '#e0f2fe',
    activeText: '#0369a1'
  },
  {
    id: '天丼てんや',
    label: '天丼てんや (Tenya)',
    shortLabel: '天丼てんや',
    category: '美食餐廳',
    subcategory: '天丼・炸物',
    aliases: ['天丼てんや', 'てんや', 'Tenya', '天丼', '天屋'],
    color: '#d97706',
    dotBg: '#d97706',
    activeBg: '#fef3c7',
    activeText: '#b45309'
  },
  {
    id: 'なか卯',
    label: 'なか卯 (Nakau)',
    shortLabel: 'なか卯',
    category: '美食餐廳',
    subcategory: '牛丼',
    aliases: ['なか卯', 'Nakau', 'nakau', '親子丼'],
    color: '#dc2626',
    dotBg: '#dc2626',
    activeBg: '#fef2f2',
    activeText: '#b91c1c'
  },
  {
    id: 'はなまるうどん',
    label: 'はなまるうどん (花丸烏龍麵)',
    shortLabel: 'はなまるうどん',
    category: '美食餐廳',
    subcategory: '烏龍麵',
    aliases: ['はなまるうどん', 'はなまる', '花丸烏龍麵', 'Hanamaru', 'hanamaru'],
    color: '#f97316',
    dotBg: '#f97316',
    activeBg: '#ffedd5',
    activeText: '#c2410c'
  },
  {
    id: '丸亀製麺',
    label: '丸亀製麺 (丸龜製麵)',
    shortLabel: '丸亀製麺',
    category: '美食餐廳',
    subcategory: '烏龍麵',
    aliases: ['丸亀製麺', '丸龜製麵', 'Marugame', 'marugame', '丸亀'],
    color: '#b45309',
    dotBg: '#b45309',
    activeBg: '#fef3c7',
    activeText: '#92400e'
  },
  {
    id: '神座拉麵',
    label: 'どうとんぼり神座',
    shortLabel: '神座拉麵',
    category: '美食餐廳',
    subcategory: '拉麵',
    aliases: ['神座拉麵', 'どうとんぼり神座', '神座', 'Kamukura'],
    color: '#ea580c',
    dotBg: '#f97316',
    activeBg: '#fff7ed',
    activeText: '#9a3412'
  },

  // ── 米其林餐廳 (依星級) ──
  {
    id: '米其林三星',
    label: '米其林三星',
    shortLabel: '三星',
    category: '米其林餐廳',
    subcategory: '米其林三星',
    aliases: ['米其林三星', 'THREE_STARS', '3 star'],
    color: '#b45309',
    dotBg: '#b45309',
    activeBg: '#fef3c7',
    activeText: '#92400e'
  },
  {
    id: '米其林二星',
    label: '米其林二星',
    shortLabel: '二星',
    category: '米其林餐廳',
    subcategory: '米其林二星',
    aliases: ['米其林二星', 'TWO_STARS', '2 star'],
    color: '#991b1b',
    dotBg: '#991b1b',
    activeBg: '#fee2e2',
    activeText: '#7f1d1d'
  },
  {
    id: '米其林一星',
    label: '米其林一星',
    shortLabel: '一星',
    category: '米其林餐廳',
    subcategory: '米其林一星',
    aliases: ['米其林一星', 'ONE_STAR', '1 star'],
    color: '#dc2626',
    dotBg: '#dc2626',
    activeBg: '#fee2e2',
    activeText: '#991b1b'
  },
  {
    id: '必比登推介',
    label: '必比登推介',
    shortLabel: '必比登',
    category: '米其林餐廳',
    subcategory: '必比登推介',
    aliases: ['必比登推介', 'BIB_GOURMAND', 'bib gourmand'],
    color: '#be123c',
    dotBg: '#be123c',
    activeBg: '#ffe4e6',
    activeText: '#9f1239'
  },
  {
    id: '米其林入選',
    label: '米其林入選',
    shortLabel: '米其林入選',
    category: '米其林餐廳',
    subcategory: '米其林入選',
    aliases: ['米其林入選', 'selected'],
    color: '#7c2d12',
    dotBg: '#7c2d12',
    activeBg: '#ffedd5',
    activeText: '#7c2d12'
  },

  // ── Tabelog 名店 (Award + 百名店) ──
  {
    id: 'Award 金賞',
    label: 'Award 金賞',
    shortLabel: '金賞',
    category: 'Tabelog名店',
    subcategory: 'Award 金賞',
    aliases: ['Award 金賞', 'Gold', 'GOLD'],
    color: '#b45309',
    dotBg: '#b45309',
    activeBg: '#fef3c7',
    activeText: '#92400e'
  },
  {
    id: 'Award 銀賞',
    label: 'Award 銀賞',
    shortLabel: '銀賞',
    category: 'Tabelog名店',
    subcategory: 'Award 銀賞',
    aliases: ['Award 銀賞', 'Silver', 'SILVER'],
    color: '#475569',
    dotBg: '#475569',
    activeBg: '#f1f5f9',
    activeText: '#334155'
  },
  {
    id: 'Award 銅賞',
    label: 'Award 銅賞',
    shortLabel: '銅賞',
    category: 'Tabelog名店',
    subcategory: 'Award 銅賞',
    aliases: ['Award 銅賞', 'Bronze', 'BRONZE'],
    color: '#9a3412',
    dotBg: '#9a3412',
    activeBg: '#ffedd5',
    activeText: '#7c2d12'
  },
  {
    id: '百名店',
    label: '百名店',
    shortLabel: '百名店',
    category: 'Tabelog名店',
    subcategory: '百名店',
    aliases: ['百名店', 'Hyakumeiten', '食べログ百名店'],
    color: '#d97706',
    dotBg: '#d97706',
    activeBg: '#fef3c7',
    activeText: '#92400e'
  },

  // ── 便利商店 (連鎖超商) ──
  {
    id: '7-Eleven',
    label: '7-Eleven',
    shortLabel: '7-11',
    category: '便利商店',
    subcategory: '連鎖超商',
    aliases: ['7-Eleven', '7-11', 'セブンイレブン'],
    color: '#16a34a',
    dotBg: '#ea580c',
    activeBg: '#f0fdf4',
    activeText: '#15803d'
  },
  {
    id: 'FamilyMart',
    label: '全家 FamilyMart',
    shortLabel: '全家',
    category: '便利商店',
    subcategory: '連鎖超商',
    aliases: ['FamilyMart', '全家', '全家 FamilyMart', 'ファミリーマート'],
    color: '#0284c7',
    dotBg: '#16a34a',
    activeBg: '#e0f2fe',
    activeText: '#0369a1'
  },
  {
    id: 'Lawson',
    label: '羅森 Lawson',
    shortLabel: 'Lawson',
    category: '便利商店',
    subcategory: '連鎖超商',
    aliases: ['Lawson', '羅森', '羅森 Lawson', 'ローソン'],
    color: '#0284c7',
    dotBg: '#2563eb',
    activeBg: '#eff6ff',
    activeText: '#1d4ed8'
  }
];

/**
 * 健壯的品牌配對函數 (支援 Canonical ID、別名、模糊關鍵字)
 * @param {string} spotBrand 地標自帶的品牌欄位
 * @param {string} filterBrand 使用者所選之品牌 ID 或關鍵字 ('all' 表示不限)
 * @returns {boolean}
 */
export function isBrandMatch(spotBrand, filterBrand) {
  if (!filterBrand || filterBrand === 'all') return true;
  if (!spotBrand) return false;
  if (spotBrand === filterBrand) return true;

  // 防止 Kojima x Bic Camera 誤配對為純 Bic Camera
  const hasKojimaA = /Kojima|コジマ/i.test(spotBrand);
  const hasKojimaB = /Kojima|コジマ/i.test(filterBrand);
  if (hasKojimaA !== hasKojimaB) {
    return false;
  }

  // 查找 Registry
  const registeredBrand = BRANDS_REGISTRY.find(b => 
    b.id === filterBrand || 
    b.label === filterBrand || 
    b.shortLabel === filterBrand ||
    (b.aliases && b.aliases.includes(filterBrand))
  );

  if (registeredBrand) {
    if (registeredBrand.id === spotBrand || registeredBrand.label === spotBrand) return true;
    if (registeredBrand.aliases && registeredBrand.aliases.some(a => a === spotBrand || spotBrand.includes(a))) {
      return true;
    }
  }

  // 倒過來由 spotBrand 查找
  const spotRegistry = BRANDS_REGISTRY.find(b => 
    b.id === spotBrand || 
    b.label === spotBrand || 
    (b.aliases && b.aliases.includes(spotBrand))
  );

  if (spotRegistry) {
    if (spotRegistry.id === filterBrand || spotRegistry.label === filterBrand) return true;
    if (spotRegistry.aliases && spotRegistry.aliases.some(a => a === filterBrand || filterBrand.includes(a))) {
      return true;
    }
  }

  // 清洗符號嚴格比對 (相等)
  const cleanA = spotBrand.replace(/[\s()（）\-_×]/g, '').toLowerCase();
  const cleanB = filterBrand.replace(/[\s()（）\-_×]/g, '').toLowerCase();
  return cleanA === cleanB;
}

/**
 * 依據 Category, Brand, Name 精確判斷 Tier 2 子分類
 */
export function determineSubcategory(category, brand = '', name = '') {
  if (category === '飯店' || /東橫|APA|Super Hotel|Dormy|御宿|野乃|Hotel|飯店/i.test(brand)) {
    return '商務飯店';
  }

  if (category === '購物藥妝') {
    if (
      /ABC[- ]?MART|GRAND\s*STAGE|Xebio|ゼビオ|Alpen|アルペン|Sports\s*DEPO|スポーツデポ|ゴルフ[5５]|鬼塚虎|Onitsuka/i.test(brand) ||
      (!brand && /ABC[- ]?MART|GRAND\s*STAGE|ゼビオ|スポーツデポ|オニツカタイガー/i.test(name))
    ) {
      return '鞋履・運動';
    }
    if (/UNIQLO|優衣庫|ユニクロ|服飾|^GU$/i.test(brand) || (!brand && /UNIQLO|優衣庫|ユニクロ/i.test(name))) {
      return '流行服飾';
    }
    if (/DAISO|大創|ダイソー|百円|百元|Standard Products|THREEPPY/i.test(brand) || (!brand && /DAISO|大創|ダイソー/i.test(name))) {
      return '平價百貨';
    }
    if (/MUJI|無印良品|LOFT|ロフト|3COINS|スリーコインズ|生活雜貨|文具/i.test(brand) || (!brand && /MUJI|無印良品|LOFT|ロフト|3COINS/i.test(name))) {
      return '生活雜貨';
    }
    if (
      /Bic|Camera|友都八喜|Yodobashi|Kojima|Sofmap|ビック|ヨドバシ|コジマ|ソフマップ|山田電機|LABI/i.test(brand) ||
      (!brand && /Bic|Camera|友都八喜|Yodobashi|Kojima|Sofmap|ビック|ヨドバシ|コジマ|ソフマップ/i.test(name))
    ) {
      return '3C家電';
    }
    if (/唐吉訶德|Don\s*Quijote|ドン・キホーテ|松本清|マツモトキヨシ|大國藥妝|ダイコク|札幌藥妝|サツドラ|SUGI|SUNDRUG|鶴羽/i.test(brand)) {
      return '藥妝量販';
    }
    if (
      /三井\s*Outlet|三井アウトレット|LaLaport|ららぽーと|AEON|イオンモール|PARCO\s*CITY|ASHIBINAA|あしびなー|多慶屋|TAKEYA/i.test(brand) ||
      /三井アウトレット|ららぽーと|イオンモール|PARCO\s*CITY|あしびなー|多慶屋/i.test(name)
    ) {
      return 'Outlet・大型商場';
    }
    return '藥妝量販';
  }

  if (category === '美食餐廳') {
    if (/しゃぶ葉|涮乃葉|syabuyo|鍋物|涮涮鍋|壽喜燒|しゃぶしゃぶ|温野菜/i.test(brand) || /しゃぶ葉|涮乃葉|鍋物|涮涮鍋|壽喜燒|しゃぶしゃぶ/i.test(name)) return '鍋物料理';
    if (/敘敘苑|叙々苑|焼肉|燒肉/i.test(brand) || /敘敘苑|叙々苑|焼肉|燒肉/i.test(name)) return '燒肉';
    if (/吉野家|松屋|すき家|なか卯|牛丼/i.test(brand) || /牛丼|なか卯/i.test(name)) return '牛丼';
    if (/丸亀|丸龜|はなまる|烏龍麵|うどん/i.test(brand) || /丸亀|丸龜|はなまる|烏龍麵|うどん/i.test(name)) return '烏龍麵';
    if (/てんや|天丼|Tenya/i.test(brand) || /てんや|天丼/i.test(name)) return '天丼・炸物';
    if (/一蘭|一風堂|六厘舎|舎鈴|AFURI|神座|拉麵|ラーメン|つけめん|沾麵/i.test(brand) || /拉麵|ラーメン|つけめん|六厘舎|舎鈴|AFURI|神座/i.test(name)) return '拉麵';
    if (/壽司郎|藏壽司|はま寿司|濱壽司|スシロー|くら寿司|壽司/i.test(brand) || /壽司|スシ|寿司|はま寿司/i.test(name)) return '壽司';
    if (/やよい軒|大戶屋|ねぎし|てんや|定食|彌生軒|天丼/i.test(brand) || /定食|彌生軒|ねぎし|てんや/i.test(name)) return '定食';
    if (/薩莉亞|サイゼリヤ|サイゼ|家庭餐廳/i.test(brand) || /サイゼリヤ/i.test(name)) return '家庭餐廳';
    if (/Shake\s*Shack|シェイクシャック|昔客來|Wendy|First\s*Kitchen|漢堡/i.test(brand) || /Shake\s*Shack|Wendy|First\s*Kitchen/i.test(name)) return '漢堡輕食';
    if (/客美多|藍瓶|Blue\s*Bottle|咖啡|珈琲|コメダ/i.test(brand) || /咖啡|珈琲|コメダ|Blue\s*Bottle|藍瓶/i.test(name)) return '咖啡';
    return '平價美食';
  }

  if (category === '米其林餐廳') {
    if (/三星|3\s*star/i.test(brand) || /三星/.test(name)) return '米其林三星';
    if (/二星|2\s*star/i.test(brand) || /二星/.test(name)) return '米其林二星';
    if (/一星|1\s*star/i.test(brand) || /一星/.test(name)) return '米其林一星';
    if (/必比登|bib/i.test(brand) || /必比登/.test(name)) return '必比登推介';
    return '米其林入選';
  }

  if (category === 'Tabelog名店') {
    if (/金賞|gold/i.test(brand) || /金賞|gold/i.test(name)) return 'Award 金賞';
    if (/銀賞|silver/i.test(brand) || /銀賞|silver/i.test(name)) return 'Award 銀賞';
    if (/銅賞|bronze/i.test(brand) || /銅賞|bronze/i.test(name)) return 'Award 銅賞';
    return '百名店';
  }

  if (category === '便利商店' || /7-Eleven|FamilyMart|Lawson|セブン|ファミマ|ローソン/i.test(brand)) {
    return '連鎖超商';
  }

  return '特色精選';
}

export const CUISINE_TYPES = [
  { id: '日本料理', label: '日本料理' },
  { id: '壽司', label: '壽司' },
  { id: '法式料理', label: '法式料理' },
  { id: '義式料理', label: '義式料理' },
  { id: '壽喜燒・涮涮鍋', label: '壽喜燒・涮涮鍋' },
  { id: '燒肉・肉料理', label: '燒肉・肉料理' },
  { id: '拉麵', label: '拉麵' },
  { id: '中華料理', label: '中華料理' },
  { id: '天婦羅', label: '天婦羅' },
  { id: '燒鳥・串燒', label: '燒鳥・串燒' },
  { id: '創新料理', label: '創新料理' },
  { id: '鰻魚', label: '鰻魚' },
  { id: '海鮮・魚介', label: '海鮮・魚介' },
  { id: '居酒屋・酒吧', label: '居酒屋・酒吧' },
  { id: '咖哩', label: '咖哩' },
  { id: '漢堡', label: '漢堡' },
  { id: '炸豬排', label: '炸豬排' },
  { id: '食堂・定食', label: '食堂・定食' },
  { id: '麵食・烏龍蕎麥', label: '麵食・烏龍蕎麥' },
  { id: '和菓子・甘味', label: '和菓子・甘味' },
  { id: '甜點', label: '甜點' },
  { id: '烘焙麵包', label: '烘焙麵包' },
  { id: '咖啡・喫茶', label: '咖啡・喫茶' },
  { id: '冰淇淋', label: '冰淇淋' },
  { id: '西班牙料理', label: '西班牙料理' },
  { id: '亞洲料理', label: '亞洲料理' },
  { id: '異國・其他料理', label: '異國・其他料理' }
];

const CUISINE_RULES = [
  { id: '壽司', pattern: /(壽司|寿司)/i },
  { id: '拉麵', pattern: /(拉麵|ラーメン|つけめん|沾麵)/i },
  { id: '天婦羅', pattern: /(天婦羅|天ぷら|天丼)/i },
  { id: '燒鳥・串燒', pattern: /(燒鳥|焼鳥|焼き鳥|鳥料理|雞肉串燒|串揚げ|串かつ|串炸|雞肉料理|雞肉)/i },
  { id: '壽喜燒・涮涮鍋', pattern: /(壽喜燒|涮涮鍋|すき焼き|しゃぶしゃぶ)/i },
  { id: '燒肉・肉料理', pattern: /(燒肉|焼肉|肉料理|烤肉|ステーキ|牛排|鉄板焼|鐵板燒|もつ焼|ホルモン)/i },
  { id: '法式料理', pattern: /(法式|法國菜|フレンチ|フランス料理|ビストロ|\bbistro\b)/i },
  { id: '義式料理', pattern: /(義式|義大利|イタリアン|イタリア料理|ピザ|ピッツァ|比薩|\bpizza\b)/i },
  { id: '西班牙料理', pattern: /(西班牙|スペイン)/i },
  { id: '亞洲料理', pattern: /(亞洲|東南亞|斯里蘭卡|アジア|エスニック|泰國|越南|印度|韓國|韓国|インド|タイ)/i },
  { id: '中華料理', pattern: /(中華|中菜|中国料理|餃子|飲茶|點心|四川|広東|上海|北京)/i },
  { id: '創新料理', pattern: /(創新|時尚菜|現代風|イノベーティブ|創意料理|フュージョン|creative|innovative)/i },
  { id: '鰻魚', pattern: /(うなぎ|鰻魚|河鰻|鰻)/i },
  { id: '海鮮・魚介', pattern: /(海鮮|魚介|蟹|かに|河豚|ふぐ|牡蠣)/i },
  { id: '咖哩', pattern: /(咖哩|カレー)/i },
  { id: '漢堡', pattern: /(漢堡|ハンバーガー)/i },
  { id: '炸豬排', pattern: /(炸豬排|吉列豬排|とんかつ)/i },
  { id: '食堂・定食', pattern: /(食堂|定食|洋食|お好み焼き|大阪燒)/i },
  { id: '麵食・烏龍蕎麥', pattern: /(蕎麥|そば|烏龍麵|うどん)/i },
  { id: '和菓子・甘味', pattern: /(和菓子|甘味処|甘味)/i },
  { id: '冰淇淋', pattern: /(冰淇淋|アイス|ジェラート|gelato)/i },
  { id: '烘焙麵包', pattern: /(烘焙麵包|麵包|(?:^|[\s・/,，])パン(?:[\s・/,，]|$)|\bbakery\b)/i },
  { id: '咖啡・喫茶', pattern: /(咖啡|カフェ|珈琲|喫茶)/i },
  { id: '甜點', pattern: /(甜點|スイーツ|ケーキ)/i },
  { id: '居酒屋・酒吧', pattern: /(居酒屋|酒吧|バー|\bbar\b|立飲|立ち飲み|焼酎)/i },
  { id: '日本料理', pattern: /(日本料理|日本菜|懐石|懷石|割烹|精進料理|京料理|京都料理|おでん|関東煮|關東煮|郷土料理|鍋)/i }
];

export function normalizeCuisineType(rawTags = [], rawGenre = '') {
  const tagText = Array.isArray(rawTags) ? rawTags.join(' ') : String(rawTags || '');
  const combined = `${tagText} ${rawGenre || ''}`
    .replace(/Award\s*(金賞|銀賞|銅賞)/gi, '')
    .replace(/兼獲百名店/g, '')
    .replace(/百名店・?/g, '')
    .replace(/米其林(三星|二星|一星|入選)|必比登推介/g, '')
    .trim();

  if (!combined) return '異國・其他料理';
  for (const rule of CUISINE_RULES) {
    if (rule.pattern.test(combined)) return rule.id;
  }
  return '異國・其他料理';
}

export function usesCuisineTier3(category = '') {
  return category === 'Tabelog名店' || category === '米其林餐廳';
}
