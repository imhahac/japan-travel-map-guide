/**
 * =========================================================================
 * 日本 2026/11 新制退稅系統・手續費・優惠券與淨額計算單一事實來源 (SSOT)
 * =========================================================================
 * 基準時期：2026.11 ～ 2026.12
 * 參考來源：林氏璧日本新制退稅實測系列 (?p=53374 / ?p=53470 / ?p=53059 / ?p=20443)
 * 與各大退稅平台 / 商家官網公開條款（嚴格註明出處與注意事項，不做未驗證保證）
 */

export const TAX_FREE_SOURCE_UPDATED = '2026.11–12';

export const TAX_FREE_SOURCES = [
  {
    id: 'linshibi-jtaxrefund',
    title: 'J-TaxRefund 系統詳解・8間 0% 免手續費名店',
    url: 'https://linshibi.com/?p=53374',
    publisher: '林氏璧日本旅遊情報'
  },
  {
    id: 'linshibi-jprefund',
    title: 'JPrefund 必先註冊說明與實測三層手續費',
    url: 'https://linshibi.com/?p=53470',
    publisher: '林氏璧日本旅遊情報'
  },
  {
    id: 'linshibi-fees',
    title: '日本 4 大主力退稅系統＋各品牌手續費總整理',
    url: 'https://linshibi.com/?p=53059',
    publisher: '林氏璧日本旅遊情報'
  },
  {
    id: 'linshibi-coupons',
    title: '2026 日本旅遊優惠券大平台總整理',
    url: 'https://linshibi.com/?p=20443',
    publisher: '林氏璧日本旅遊情報'
  }
];

export const TAX_FREE_PLATFORMS = {
  j_taxrefund: {
    id: 'j_taxrefund',
    name: 'J-TaxRefund',
    tier: 'major',
    officialUrl: 'https://j-taxrefund.com/',
    deadlineLabel: '出境前後 180 天內',
    preRegisterRule: 'airport_cash_optional',
    preRegisterLabel: '機場領現可免建帳（建議仍註冊以防漏單）',
    supportsAirportCash: true,
    airportCashFeeNote: '機場現金領取通常另加收約 1%～1.1% 手續費',
    visaExtraFeeNote: '退 VISA 卡多扣約 USD 0.7（僅唐吉訶德自行吸收）',
    notes: '涵蓋唐吉訶德、Bic Camera、多慶屋、松本清、大國、UNIQLO、無印等；網站紀錄預設不預顯示預扣金額，需以實際入帳為準。'
  },
  jprefund: {
    id: 'jprefund',
    name: 'JPrefund (Smart Detax)',
    tier: 'major',
    officialUrl: 'https://jprefund.jp/',
    deadlineLabel: '最長 200 天內',
    preRegisterRule: 'mandatory_both',
    preRegisterLabel: '領現金與退刷皆須預先註冊上傳護照＋綁卡',
    supportsAirportCash: true,
    airportCashFeeNote: '機場領現需事前綁定帳號並另計現場領現手續費',
    visaExtraFeeNote: '建議優先綁定 JCB / Mastercard',
    notes: '系統明細透明呈現商店／平台／匯款費；ABC-MART GRAND STAGE、3COINS、HANDS、Welcia、國民藥妝等採用。'
  },
  global_blue: {
    id: 'global_blue',
    name: 'Global Blue',
    tier: 'major',
    officialUrl: 'https://www.globalblue.com/',
    deadlineLabel: '依合作商店單據公告',
    preRegisterRule: 'recommended',
    preRegisterLabel: '機場領現免強制建帳（建議開帳號追蹤進度）',
    supportsAirportCash: true,
    airportCashFeeNote: '機場領現金可能產生匯差與現金處理費，改退信用卡更划算',
    visaExtraFeeNote: '建議優先退至 JCB / Mastercard',
    notes: '百貨（大丸、高島屋、三越伊勢丹、東武）及友都八喜、SUGI 藥局、部分 SUNDRUG 採用。'
  },
  pie_vat: {
    id: 'pie_vat',
    name: 'PIE VAT',
    tier: 'major',
    officialUrl: 'https://pievat.com/',
    deadlineLabel: '18 個月內',
    preRegisterRule: 'app_recommended',
    preRegisterLabel: '無現金領取選項，強烈建議先裝 App 綁卡',
    supportsAirportCash: false,
    airportCashFeeNote: '不提供機場櫃檯領現金（僅退信用卡 / 電子支付）',
    visaExtraFeeNote: '建議使用 JCB / Mastercard',
    notes: '三井 Outlet Park、LaLaport、澀谷 109 等商場系統（手續費約 1.5%）。'
  },
  planet: {
    id: 'planet',
    name: 'Global Tax Free (Planet)',
    tier: 'minor',
    officialUrl: 'https://www.weareplanet.com/',
    deadlineLabel: '依單據公告',
    preRegisterRule: 'recommended',
    preRegisterLabel: '建議行前確認合作商場 App / 單據條碼',
    supportsAirportCash: true,
    airportCashFeeNote: '以機場合作櫃台匯率與現金手續費為準',
    visaExtraFeeNote: '建議使用 JCB / Mastercard',
    notes: '部分 AEON 永旺夢樂城等商場合作退稅平台（手續費約 1.5%）。'
  },
  ocean: {
    id: 'ocean',
    name: 'OCEAN',
    tier: 'minor',
    officialUrl: '',
    deadlineLabel: '依門市單據公告',
    preRegisterRule: 'recommended',
    preRegisterLabel: '依收銀單據指示於離境前辦理',
    supportsAirportCash: true,
    airportCashFeeNote: '依合作現場櫃檯說明',
    visaExtraFeeNote: '',
    notes: '日本區域零售合作退稅系統之一。'
  },
  japan_tax_free: {
    id: 'japan_tax_free',
    name: 'Japan Tax-Free',
    tier: 'minor',
    officialUrl: '',
    deadlineLabel: '依門市單據公告',
    preRegisterRule: 'recommended',
    preRegisterLabel: '依收銀單據指示登錄護照',
    supportsAirportCash: true,
    airportCashFeeNote: '依合作現場櫃檯說明',
    visaExtraFeeNote: '',
    notes: '部分地區免稅店與藥妝採用之系統。'
  },
  smaregi: {
    id: 'smaregi',
    name: 'Smaregi Tax-Free',
    tier: 'minor',
    officialUrl: '',
    preRegisterRule: 'recommended',
    deadlineLabel: '依門市單據公告',
    preRegisterLabel: '依收銀 POS 單據掃描登錄',
    supportsAirportCash: false,
    airportCashFeeNote: '以收銀單據說明之入帳方式為準',
    visaExtraFeeNote: '',
    notes: '雲端 POS 整合型退稅系統，多見於獨立選物店與專門店。'
  },
  tourego: {
    id: 'tourego',
    name: 'Tourego',
    tier: 'minor',
    officialUrl: '',
    preRegisterRule: 'recommended',
    preRegisterLabel: '建議事前下載對應檢視頁面',
    supportsAirportCash: true,
    airportCashFeeNote: '以實際收據與退稅條款為準',
    visaExtraFeeNote: '',
    notes: '部分觀光商場合作退稅系統。'
  }
};

/**
 * 收錄站內既有品牌＋本次新增商場/運動品牌＋退稅攻略名錄 (35+ 商家)
 * - feeType: 'percent' | 'fixed_jpy'
 * - taxFreeScope: 'all_stores' | 'selected_stores' | 'mall_counter'
 */
export const TAX_FREE_BRAND_RULES = [
  // ── 0% 友善退稅名店 ──
  {
    id: 'takeya',
    name: '多慶屋 TAKEYA',
    brandMatch: '多慶屋',
    aliases: ['多慶屋', 'TAKEYA'],
    categoryType: 'outlet_mall',
    platformId: 'j_taxrefund',
    taxFreeScope: 'all_stores',
    feeType: 'percent',
    feeValue: 0,
    feeNote: '0% 免系統手續費；搭 JCB＋優惠券最高享 12% 折扣退稅（至 2027/4/30）。',
    visaAbsorbed: false,
    couponSummary: 'JCB 卡 + 優惠券最高 12% 組合',
    couponUrl: 'https://linshibi.com/?p=20443',
    zeroFeeEligible: true,
    inMapBrandId: '多慶屋'
  },
  {
    id: 'donki',
    name: '唐吉訶德 (DON DON DONKI)',
    brandMatch: '唐吉訶德',
    aliases: ['唐吉訶德', 'ドン・キホーテ', 'Don Quijote', 'Donki'],
    categoryType: 'drugstore',
    platformId: 'j_taxrefund',
    taxFreeScope: 'all_stores',
    feeType: 'percent',
    feeValue: 0,
    feeNote: '0% 免退稅手續費，且為目前唯一由店家吸收 J-TaxRefund VISA USD 0.7 扣款之連鎖。',
    visaAbsorbed: true,
    couponSummary: '滿 10,000 円：10% 退稅 + 5% OFF 優惠券',
    couponUrl: 'https://linshibi.com/?p=20443',
    zeroFeeEligible: true,
    inMapBrandId: '唐吉訶德'
  },
  {
    id: 'biccamera',
    name: 'Bic Camera',
    brandMatch: 'Bic Camera',
    aliases: ['Bic Camera', 'ビックカメラ'],
    categoryType: 'electronics',
    platformId: 'j_taxrefund',
    taxFreeScope: 'all_stores',
    feeType: 'percent',
    feeValue: 0,
    feeNote: '0% 免系統手續費；結帳出示優惠券另有高折數（相機/家電最高 10%+7%）。',
    visaAbsorbed: false,
    couponSummary: '10% 退稅 + 最高 7% OFF 優惠券',
    couponUrl: 'https://linshibi.com/?p=20443',
    zeroFeeEligible: true,
    inMapBrandId: 'Bic Camera'
  },
  {
    id: 'kojima',
    name: 'Kojima × Bic Camera',
    brandMatch: 'Kojima × Bic Camera',
    aliases: ['Kojima', 'コジマ', 'Kojima × Bic Camera'],
    categoryType: 'electronics',
    platformId: 'j_taxrefund',
    taxFreeScope: 'all_stores',
    feeType: 'percent',
    feeValue: 0,
    feeNote: '適用 Bic Camera 集團 0% 免退稅手續費規格與聯名優惠券。',
    visaAbsorbed: false,
    couponSummary: '10% 退稅 + 最高 7% OFF 優惠券',
    couponUrl: 'https://linshibi.com/?p=20443',
    zeroFeeEligible: true,
    inMapBrandId: 'Kojima × Bic Camera'
  },
  {
    id: 'sofmap',
    name: 'Sofmap',
    brandMatch: 'Sofmap',
    aliases: ['Sofmap', 'ソフマップ'],
    categoryType: 'electronics',
    platformId: 'j_taxrefund',
    taxFreeScope: 'selected_stores',
    feeType: 'percent',
    feeValue: 0,
    feeNote: 'Bic Camera 集團門市，免稅門市適用 0% 系統手續費（部分小型中古分店依店面為準）。',
    visaAbsorbed: false,
    couponSummary: '10% 退稅 + 優惠券折扣',
    couponUrl: 'https://linshibi.com/?p=20443',
    zeroFeeEligible: true,
    inMapBrandId: 'Sofmap (ソフマップ)'
  },
  {
    id: 'daikoku',
    name: '大國藥妝 (Daikoku Drug)',
    brandMatch: '大國藥妝',
    aliases: ['大國藥妝', 'ダイコクドラッグ', 'Daikoku'],
    categoryType: 'drugstore',
    platformId: 'j_taxrefund',
    taxFreeScope: 'all_stores',
    feeType: 'percent',
    feeValue: 0,
    feeNote: '0% 免退稅系統手續費；觀光商圈店鋪齊全，建議綁 JCB / Mastercard 退稅。',
    visaAbsorbed: false,
    couponSummary: '免稅門市享優惠券折扣（依各分店活動）',
    couponUrl: 'https://daikokudrug.com/store/tax-free/',
    zeroFeeEligible: true,
    inMapBrandId: '大國藥妝'
  },
  {
    id: 'satudora',
    name: '札幌藥妝 (Satudora)',
    brandMatch: '札幌藥妝',
    aliases: ['札幌藥妝', 'サツドラ', 'Satudora'],
    categoryType: 'drugstore',
    platformId: 'j_taxrefund',
    taxFreeScope: 'selected_stores',
    feeType: 'percent',
    feeValue: 0,
    feeNote: '系統名義收 1%，門市結帳當場先折 1% 抵銷，實質等於 0% 手續費！（僅免稅對應門市適用）',
    visaAbsorbed: false,
    couponSummary: '10% 退稅 + 優惠券 5% OFF（結帳先折 1% 抵稅費）',
    couponUrl: 'https://shop.satudora.co.jp/all/?shop_service=%E5%85%8D%E7%A8%8E%E5%AF%BE%E5%BF%9C',
    zeroFeeEligible: true,
    inMapBrandId: '札幌藥妝'
  },
  {
    id: 'sugi',
    name: 'SUGI 藥局 (スギ薬局)',
    brandMatch: 'SUGI 藥局',
    aliases: ['SUGI', 'スギ薬局', 'SUGI藥局'],
    categoryType: 'drugstore',
    platformId: 'global_blue',
    taxFreeScope: 'selected_stores',
    feeType: 'percent',
    feeValue: 0,
    feeNote: '原為 Global Blue 1.56%，2026/12/1 起調整為 0% 免手續費（攻略名錄收錄）。',
    visaAbsorbed: false,
    couponSummary: '10% 退稅 + 4%～8% OFF 優惠券',
    couponUrl: 'https://linshibi.com/?p=20443',
    zeroFeeEligible: true,
    inMapBrandId: null
  },
  {
    id: 'sundrug',
    name: 'SUNDRUG 尚都樂客',
    brandMatch: 'SUNDRUG',
    aliases: ['SUNDRUG', 'サンドラッグ'],
    categoryType: 'drugstore',
    platformId: 'j_taxrefund',
    altPlatformNote: '部分分店採用 Global Blue 系統，手續費為 1.56%。',
    taxFreeScope: 'selected_stores',
    feeType: 'percent',
    feeValue: 0,
    feeNote: 'J-TaxRefund 通路門市為 0% 手續費；少部分分店為 Global Blue (1.56%)，結帳請確認收據。',
    visaAbsorbed: false,
    couponSummary: '10% 退稅 + 最高 7% OFF 優惠券',
    couponUrl: 'https://linshibi.com/?p=20443',
    zeroFeeEligible: true,
    inMapBrandId: null
  },
  {
    id: 'tsuruha',
    name: '鶴羽藥妝 (ツルハドラッグ)',
    brandMatch: '鶴羽藥妝',
    aliases: ['鶴羽', 'ツルハ'],
    categoryType: 'drugstore',
    platformId: 'j_taxrefund',
    taxFreeScope: 'selected_stores',
    feeType: 'percent',
    feeValue: 0,
    feeNote: '0% 免退稅手續費藥妝代表之一（攻略名錄收錄）。',
    visaAbsorbed: false,
    couponSummary: '依店內免稅活動與優惠券折扣',
    couponUrl: 'https://linshibi.com/?p=53374',
    zeroFeeEligible: true,
    inMapBrandId: null
  },
  {
    id: 'yamada-labi',
    name: '山田電機 LABI',
    brandMatch: '山田電機 LABI',
    aliases: ['山田電機', 'LABI', 'ヤマダデンキ'],
    categoryType: 'electronics',
    platformId: 'j_taxrefund',
    taxFreeScope: 'selected_stores',
    feeType: 'percent',
    feeValue: 0,
    feeNote: '0% 免退稅手續費電器連鎖（攻略名錄收錄）。',
    visaAbsorbed: false,
    couponSummary: '10% 退稅 + 最高 7% OFF 優惠券',
    couponUrl: 'https://linshibi.com/?p=20443',
    zeroFeeEligible: true,
    inMapBrandId: null
  },

  // ── 低手續費（0.33% ～ 1.3%）──
  {
    id: 'matsukiyo',
    name: '松本清 / Cocokara Fine',
    brandMatch: '松本清',
    aliases: ['松本清', 'マツモトキヨシ', 'Matsumoto Kiyoshi', 'Cocokara', 'ココカラファイン'],
    categoryType: 'drugstore',
    platformId: 'j_taxrefund',
    taxFreeScope: 'all_stores',
    feeType: 'percent',
    feeValue: 0.33,
    feeNote: '極低手續費 0.33%；雖非 0% 但搭配高折扣優惠券整體常更划算。',
    visaAbsorbed: false,
    couponSummary: '10% 退稅 + 3%～7% OFF 優惠券',
    couponUrl: 'https://linshibi.com/?p=20443',
    zeroFeeEligible: false,
    inMapBrandId: '松本清'
  },
  {
    id: 'ginza-ok',
    name: '銀座 OK 超市',
    brandMatch: '銀座 OK',
    aliases: ['OK超市', 'オーケー銀座'],
    categoryType: 'variety',
    platformId: 'j_taxrefund',
    taxFreeScope: 'selected_stores',
    feeType: 'percent',
    feeValue: 0.4,
    feeNote: '手續費僅 0.4%，生活食品伴手禮高 CP 值選擇。',
    visaAbsorbed: false,
    couponSummary: '',
    couponUrl: 'https://linshibi.com/?p=53059',
    zeroFeeEligible: false,
    inMapBrandId: null
  },
  {
    id: 'niki',
    name: '二木菓子',
    brandMatch: '二木菓子',
    aliases: ['二木菓子', '二木の菓子'],
    categoryType: 'variety',
    platformId: 'j_taxrefund',
    taxFreeScope: 'selected_stores',
    feeType: 'percent',
    feeValue: 0.4,
    feeNote: '上野阿美橫丁伴手禮名店，手續費僅 0.4%。',
    visaAbsorbed: false,
    couponSummary: '',
    couponUrl: 'https://linshibi.com/?p=53059',
    zeroFeeEligible: false,
    inMapBrandId: null
  },
  {
    id: '3coins',
    name: '3COINS',
    brandMatch: '3COINS',
    aliases: ['3COINS', 'スリーコインズ'],
    categoryType: 'variety',
    platformId: 'jprefund',
    taxFreeScope: 'selected_stores',
    feeType: 'percent',
    feeValue: 0.5,
    feeNote: '手續費僅 0.5%（JPrefund 需先註冊綁定）；請注意僅部分大型/指定分店提供免稅。',
    visaAbsorbed: false,
    couponSummary: '',
    couponUrl: 'https://linshibi.com/?p=53470',
    zeroFeeEligible: false,
    inMapBrandId: '3COINS'
  },
  {
    id: 'hands',
    name: 'HANDS (原東急手創館)',
    brandMatch: 'HANDS',
    aliases: ['HANDS', 'ハンズ', '東急手創館'],
    categoryType: 'variety',
    platformId: 'jprefund',
    taxFreeScope: 'selected_stores',
    feeType: 'percent',
    feeValue: 0.5,
    feeNote: '手續費 0.5%（JPrefund 系統，領現或退刷均需事先註冊綁卡）。',
    visaAbsorbed: false,
    couponSummary: '',
    couponUrl: 'https://linshibi.com/?p=53470',
    zeroFeeEligible: false,
    inMapBrandId: null
  },
  {
    id: 'kitamura',
    name: '新宿 北村寫真機店',
    brandMatch: '北村寫真機店',
    aliases: ['北村寫真機', 'キタムラ'],
    categoryType: 'electronics',
    platformId: 'j_taxrefund',
    taxFreeScope: 'all_stores',
    feeType: 'percent',
    feeValue: 0.5,
    feeNote: '相機玩家常用，手續費僅 0.5%。',
    visaAbsorbed: false,
    couponSummary: '',
    couponUrl: 'https://linshibi.com/?p=53059',
    zeroFeeEligible: false,
    inMapBrandId: null
  },
  {
    id: 'uniqlo',
    name: 'UNIQLO / GU',
    brandMatch: 'UNIQLO',
    aliases: ['UNIQLO', 'ユニクロ', '優衣庫', 'GU'],
    categoryType: 'fashion',
    platformId: 'j_taxrefund',
    taxFreeScope: 'all_stores',
    feeType: 'percent',
    feeValue: 1,
    feeNote: 'J-TaxRefund 系統手續費 1%（無印為 1.3%，UNIQLO/GU 為 1%）。',
    visaAbsorbed: false,
    couponSummary: '',
    couponUrl: 'https://linshibi.com/?p=53059',
    zeroFeeEligible: false,
    inMapBrandId: 'UNIQLO'
  },
  {
    id: 'tobu',
    name: '東武百貨 (TOBU)',
    brandMatch: '東武百貨',
    aliases: ['東武百貨', 'TOBU'],
    categoryType: 'department',
    platformId: 'global_blue',
    taxFreeScope: 'all_stores',
    feeType: 'percent',
    feeValue: 1,
    feeNote: '百貨業最低退稅手續費僅 1%（多數大型百貨收取 2.3%）。',
    visaAbsorbed: false,
    couponSummary: '10% 退稅 + 5% OFF 遊客優惠券',
    couponUrl: 'https://linshibi.com/?p=20443',
    zeroFeeEligible: false,
    inMapBrandId: null
  },
  {
    id: 'welcia',
    name: 'Welcia (ウエルシア)',
    brandMatch: 'Welcia',
    aliases: ['Welcia', 'ウエルシア'],
    categoryType: 'drugstore',
    platformId: 'jprefund',
    taxFreeScope: 'selected_stores',
    feeType: 'percent',
    feeValue: 1.18,
    feeNote: 'JPrefund 手續費約 1.18%（需事前註冊帳號與綁卡）。',
    visaAbsorbed: false,
    couponSummary: '',
    couponUrl: 'https://linshibi.com/?p=53470',
    zeroFeeEligible: false,
    inMapBrandId: null
  },
  {
    id: 'kokumin',
    name: '國民藥妝 (コクミンドラッグ)',
    brandMatch: '國民藥妝',
    aliases: ['國民藥妝', 'コクミン', 'Kokumin'],
    categoryType: 'drugstore',
    platformId: 'jprefund',
    taxFreeScope: 'selected_stores',
    feeType: 'percent',
    feeValue: 1.25,
    feeNote: 'JPrefund 手續費約 1.25%（需事前註冊綁卡）。',
    visaAbsorbed: false,
    couponSummary: '',
    couponUrl: 'https://linshibi.com/?p=53470',
    zeroFeeEligible: false,
    inMapBrandId: null
  },
  {
    id: 'muji',
    name: '無印良品 (MUJI)',
    brandMatch: '無印良品',
    aliases: ['無印良品', 'MUJI'],
    categoryType: 'variety',
    platformId: 'j_taxrefund',
    taxFreeScope: 'selected_stores',
    feeType: 'percent',
    feeValue: 1.3,
    feeNote: '手續費 1.3%；請注意僅部分旗艦／大型分店有提供退稅（非全國每店皆可免稅）。',
    visaAbsorbed: false,
    couponSummary: '',
    couponUrl: 'https://linshibi.com/?p=53059',
    zeroFeeEligible: false,
    inMapBrandId: '無印良品'
  },

  // ── 您指定新增之 Outlet・商場・鞋履運動＆常見連鎖 (1.5% ～ 2.5% / 定額) ──
  {
    id: 'abcmart-gs',
    name: 'ABC-MART GRAND STAGE',
    brandMatch: 'ABC-MART GRAND STAGE',
    aliases: ['ABC-MART', 'ABC-MART GRAND STAGE', 'GRAND STAGE'],
    categoryType: 'sports_shoes',
    platformId: 'jprefund',
    taxFreeScope: 'selected_stores',
    feeType: 'percent',
    feeValue: 1.5,
    feeNote: '手續費約 1.5%（JPrefund 需預先註冊護照＆綁卡）；部分一般小型門市不適用免稅，旗艦 GRAND STAGE 為主。',
    visaAbsorbed: false,
    couponSummary: '',
    couponUrl: 'https://gs.abc-mart.net/',
    zeroFeeEligible: false,
    inMapBrandId: 'ABC-MART GRAND STAGE'
  },
  {
    id: 'mitsui-mop',
    name: '三井 Outlet Park',
    brandMatch: '三井 Outlet Park',
    aliases: ['三井 Outlet Park', '三井Outlet', '三井アウトレットパーク'],
    categoryType: 'outlet_mall',
    platformId: 'pie_vat',
    taxFreeScope: 'mall_counter',
    feeType: 'percent',
    feeValue: 1.5,
    feeNote: 'PIE VAT 系統手續費約 1.5%（無機場現金領取，建議先裝 App）；館內各專櫃退稅與否依品牌櫃檯標示為準。',
    visaAbsorbed: false,
    couponSummary: '旅客中心可換商場電子優惠券',
    couponUrl: 'https://mitsui-shopping-park.com/mop/',
    zeroFeeEligible: false,
    inMapBrandId: '三井 Outlet Park'
  },
  {
    id: 'lalaport',
    name: 'LaLaport (三井購物園區)',
    brandMatch: 'LaLaport',
    aliases: ['LaLaport', 'ららぽーと'],
    categoryType: 'outlet_mall',
    platformId: 'pie_vat',
    taxFreeScope: 'mall_counter',
    feeType: 'percent',
    feeValue: 1.5,
    feeNote: 'PIE VAT 系統手續費約 1.5%（無機場領現選項）；請留意館內並非每一專櫃皆為免稅加盟店。',
    visaAbsorbed: false,
    couponSummary: '旅客中心 QR 領取商場美食購物券',
    couponUrl: 'https://mitsui-shopping-park.com/lalaport/',
    zeroFeeEligible: false,
    inMapBrandId: 'LaLaport'
  },
  {
    id: 'aeonmall',
    name: 'AEON 永旺夢樂城 (AEON Mall)',
    brandMatch: 'AEON 永旺夢樂城',
    aliases: ['AEON', 'AEON Mall', 'AEON 永旺夢樂城', 'イオンモール'],
    categoryType: 'outlet_mall',
    platformId: 'jprefund',
    altPlatformNote: '部分門市或專櫃改採 Global Tax Free (Planet) 1.5% 比例制。',
    taxFreeScope: 'mall_counter',
    feeType: 'fixed_jpy',
    feeValue: 239,
    feeNote: 'AEON 直營／集中櫃檯約定額 239 円（另有部分分店採 Planet 1.5%）；集中退稅買越多攤平手續費越低。',
    visaAbsorbed: false,
    couponSummary: '5% OFF 旅客優惠券條碼（依館別適用櫃位）',
    couponUrl: 'https://www.aeon.jp/sc/',
    zeroFeeEligible: false,
    inMapBrandId: 'AEON 永旺夢樂城'
  },
  {
    id: 'alpen',
    name: 'Alpen 運動用品店 (Alpen / Sports DEPO / GOLF5)',
    brandMatch: 'Alpen',
    aliases: ['Alpen', 'アルペン', 'Sports DEPO', 'スポーツデポ', 'ゴルフ5', 'ゴルフ５'],
    categoryType: 'sports_shoes',
    platformId: 'j_taxrefund',
    taxFreeScope: 'all_stores',
    feeType: 'percent',
    feeValue: 2,
    feeNote: '已收錄日本全國 431 處門市（含 Alpen TOKYO、Sports DEPO、Alpen Outdoors、GOLF5）；退稅手續費約 2.0%，但可併用 5% OFF 運動用品優惠券！',
    visaAbsorbed: false,
    couponSummary: '10% 退稅 + 5% OFF 優惠券',
    couponUrl: 'https://linshibi.com/?p=20443',
    zeroFeeEligible: false,
    inMapBrandId: 'Alpen'
  },
  {
    id: 'xebio',
    name: 'Super Sports Xebio (スーパースポーツゼビオ)',
    brandMatch: 'Super Sports Xebio',
    aliases: ['Xebio', 'ゼビオ', 'Super Sports Xebio', 'Victoria'],
    categoryType: 'sports_shoes',
    platformId: 'j_taxrefund',
    taxFreeScope: 'selected_stores',
    feeType: 'percent',
    feeValue: 2,
    feeNote: '新制退稅手續費約 2.0%；建議出發前確認 Victoria / Xebio 官方優惠券併用條件。',
    visaAbsorbed: false,
    couponSummary: '部分都市主力館可併用運動折扣券',
    couponUrl: 'https://store.supersports.com/',
    zeroFeeEligible: false,
    inMapBrandId: 'Super Sports Xebio'
  },
  {
    id: 'onitsuka',
    name: '鬼塚虎 (Onitsuka Tiger)',
    brandMatch: '鬼塚虎',
    aliases: ['鬼塚虎', 'Onitsuka Tiger', 'オニツカタイガー', 'ジ・オニツカ'],
    categoryType: 'sports_shoes',
    platformId: 'j_taxrefund',
    taxFreeScope: 'selected_stores',
    feeType: 'percent',
    feeValue: 2,
    feeNote: '退稅手續費約 2.0%；已收錄官網公開日本直營門市據點（表參道、渋谷、新宿、銀座、心齋橋、京都、福岡等），百貨櫃位依館別規定為準。',
    visaAbsorbed: false,
    couponSummary: '',
    couponUrl: 'https://www.onitsukatiger.com/jp/magazine/our-stores/',
    zeroFeeEligible: false,
    inMapBrandId: '鬼塚虎'
  },
  {
    id: 'okinawa-parcocity',
    name: '沖繩 PARCO CITY',
    brandMatch: '沖繩 PARCO CITY',
    aliases: ['PARCO CITY', '沖繩 PARCO CITY'],
    categoryType: 'outlet_mall',
    platformId: 'global_blue',
    taxFreeScope: 'mall_counter',
    feeType: 'percent',
    feeValue: 2.5,
    feeNote: '新制手續費約 2.5%（較高）；依館內專櫃個別規定，結帳前請先確認 Tax-Free 標示。',
    visaAbsorbed: false,
    couponSummary: '',
    couponUrl: 'https://www.parcocity.jp/',
    zeroFeeEligible: false,
    inMapBrandId: '沖繩 PARCO CITY'
  },
  {
    id: 'okinawa-ashibinaa',
    name: '沖繩 OUTLET ASHIBINAA',
    brandMatch: '沖繩 ASHIBINAA',
    aliases: ['ASHIBINAA', 'あしびなー', '沖繩 ASHIBINAA'],
    categoryType: 'outlet_mall',
    platformId: 'global_blue',
    taxFreeScope: 'mall_counter',
    feeType: 'percent',
    feeValue: 2.5,
    feeNote: '新制手續費約 2.5%（較高）；距離那霸機場約 15 分，留意退稅實拿約 7.5% 左右。',
    visaAbsorbed: false,
    couponSummary: '',
    couponUrl: 'https://www.ashibinaa.com/',
    zeroFeeEligible: false,
    inMapBrandId: '沖繩 ASHIBINAA'
  },
  {
    id: 'premium-outlets',
    name: 'Premium Outlets（御殿場・臨空・佐野等）',
    brandMatch: 'Premium Outlets',
    aliases: ['Premium Outlets', '御殿場', '臨空城', '佐野', 'Rinku', 'Gotemba', 'Sano'],
    categoryType: 'outlet_mall',
    platformId: 'global_blue',
    altPlatformNote: '各品牌專櫃個別辦理或依館別指定平台（部分專櫃為 J-TaxRefund / Global Blue 1.5%～2.3%）。',
    taxFreeScope: 'mall_counter',
    feeType: 'percent',
    feeValue: 1.5,
    feeNote: '三菱地所 Premium Outlets（御殿場・臨空・佐野等）採專櫃個別退稅或指定櫃台辦理，手續費依專櫃約 1.5%～2.3%；出發前記得先於官網或服務中心掃碼領取旅客電子折扣券！',
    visaAbsorbed: false,
    couponSummary: '官網 / 服務中心掃碼領取旅客專屬 5%～10% 折扣券',
    couponUrl: 'https://www.premiumoutlets.co.jp/',
    zeroFeeEligible: false,
    inMapBrandId: null
  },

  // ── 較高手續費 / 定額制參考對照 ──
  {
    id: 'yodobashi',
    name: '友都八喜 (Yodobashi Camera)',
    brandMatch: '友都八喜',
    aliases: ['友都八喜', 'ヨドバシ', 'Yodobashi'],
    categoryType: 'electronics',
    platformId: 'global_blue',
    taxFreeScope: 'all_stores',
    feeType: 'percent',
    feeValue: 2.3,
    feeNote: '注意：Global Blue 手續費 2.3%（相對 Bic Camera 的 0% 差距頗大）。',
    visaAbsorbed: false,
    couponSummary: '部分信用卡如刷卡另有活動折抵，需比價評估',
    couponUrl: 'https://linshibi.com/?p=53059',
    zeroFeeEligible: false,
    inMapBrandId: '友都八喜 (Yodobashi)'
  },
  {
    id: 'department-23',
    name: '大丸・高島屋・三越伊勢丹・近鐵百貨',
    brandMatch: '大型百貨',
    aliases: ['大丸', '高島屋', '三越', '伊勢丹', '近鐵百貨'],
    categoryType: 'department',
    platformId: 'global_blue',
    taxFreeScope: 'all_stores',
    feeType: 'percent',
    feeValue: 2.3,
    feeNote: '主流百貨多收約 2.3% 退稅手續費；建議搭配各百貨 5% 貴賓優惠券補回。',
    visaAbsorbed: false,
    couponSummary: '10% 退稅 + 5% OFF 百貨貴賓券（大丸/高島屋等）',
    couponUrl: 'https://linshibi.com/?p=20443',
    zeroFeeEligible: false,
    inMapBrandId: null
  },
  {
    id: 'lumine',
    name: 'LUMINE 百貨',
    brandMatch: 'LUMINE',
    aliases: ['LUMINE', 'ルミネ'],
    categoryType: 'department',
    platformId: 'global_blue',
    taxFreeScope: 'mall_counter',
    feeType: 'percent',
    feeValue: 2.42,
    feeNote: '退稅手續費 2.42%，館內服飾雜貨集中免稅櫃台辦理。',
    visaAbsorbed: false,
    couponSummary: '',
    couponUrl: 'https://linshibi.com/?p=53059',
    zeroFeeEligible: false,
    inMapBrandId: null
  },
  {
    id: 'edion-joshin',
    name: '愛電王 EDION / 上新電機 Joshin',
    brandMatch: 'EDION / Joshin',
    aliases: ['EDION', 'Joshin', '愛電王', '上新電機'],
    categoryType: 'electronics',
    platformId: 'global_blue',
    taxFreeScope: 'all_stores',
    feeType: 'percent',
    feeValue: 1.5,
    altPlatformNote: '實際退稅手續費依分店系統約 1.5%～2.3%，可於試算頁微調比較與 coupon 併用價差。',
    feeNote: 'EDION (10%+7%券) 與 Joshin (10%+8%券) 優惠折扣極高。',
    visaAbsorbed: false,
    couponSummary: 'EDION 10%+7% / Joshin 10%+8% OFF',
    couponUrl: 'https://linshibi.com/?p=20443',
    zeroFeeEligible: false,
    inMapBrandId: null
  },
  {
    id: 'surugaya',
    name: '駿河屋 / 指南針 (動漫二手定額)',
    brandMatch: '駿河屋',
    aliases: ['駿河屋', '指南針', 'らしんばん'],
    categoryType: 'variety',
    platformId: 'jprefund',
    altPlatformNote: '駿河屋部分系統若轉 J-TaxRefund 抽費更高 (約 4%)。',
    taxFreeScope: 'selected_stores',
    feeType: 'fixed_jpy',
    feeValue: 320,
    feeNote: '定額每單約 320 円：若剛好買 ¥5,000 等於扣 6.4%（建議湊單越高越划算！）。',
    visaAbsorbed: false,
    couponSummary: '',
    couponUrl: 'https://linshibi.com/?p=53059',
    zeroFeeEligible: false,
    inMapBrandId: null
  },
  {
    id: 'loft',
    name: 'LOFT (ロフト)',
    brandMatch: 'LOFT',
    aliases: ['LOFT', 'ロフト'],
    categoryType: 'variety',
    platformId: 'j_taxrefund',
    taxFreeScope: 'selected_stores',
    feeType: 'percent',
    feeValue: 1.55,
    feeNote: '百貨專櫃／大型 LOFT 免稅櫃檯手續費多介於 1.5%～2.3% 之間（未提供 5% 優惠券需依現場標示為準）。',
    visaAbsorbed: false,
    couponSummary: '',
    couponUrl: 'https://linshibi.com/?p=53059',
    zeroFeeEligible: false,
    inMapBrandId: 'LOFT'
  },
  {
    id: 'daiso',
    name: '大創百貨 (DAISO)',
    brandMatch: 'DAISO',
    aliases: ['DAISO', '大創', 'ダイソー'],
    categoryType: 'variety',
    platformId: 'j_taxrefund',
    taxFreeScope: 'selected_stores',
    feeType: 'percent',
    feeValue: 0,
    feeNote: '僅極少數超大型觀光旗艦館提供免稅（多數百円商店一般門市不參與退稅，不列入 0% 友善退稅清單）。',
    visaAbsorbed: false,
    couponSummary: '',
    couponUrl: '',
    zeroFeeEligible: false,
    inMapBrandId: 'DAISO'
  }
];

export const CUSTOM_TAX_FREE_RULE = {
  id: 'custom',
  name: '自行設定商家費率',
  brandMatch: '',
  aliases: [],
  categoryType: 'custom',
  platformId: 'j_taxrefund',
  taxFreeScope: 'all_stores',
  feeType: 'percent',
  feeValue: 0,
  feeNote: '可手動輸入商家公布之退稅系統手續費（例如 0%、1.3%、2.3%）試算實拿淨額。',
  visaAbsorbed: false,
  couponSummary: '',
  couponUrl: '',
  zeroFeeEligible: false,
  inMapBrandId: null
};

export const TAX_FREE_TIPS_SECTIONS = {
  steps: [
    {
      step: '1',
      title: '門市先刷「含稅全額」',
      detail: '2026/11 新制改為事後退稅！結帳時務必親自出示「實體護照正本」，並在收銀台完成登錄，此時仍先支付 10%（或 8%）含稅全額。'
    },
    {
      step: '2',
      title: '出境經日本海關查驗確認',
      detail: '搭機離境通過海關電子／人員查驗確認物品隨身帶出日本，紀錄傳送至各店家合作退稅系統。'
    },
    {
      step: '3',
      title: '系統商發放退款（依各家期限）',
      detail: '依退稅公司於 180 天、200 天或 18 個月內退至綁定信用卡（推薦 JCB / Master）或於機場指定櫃檯領現金。'
    }
  ],
  pitfalls: [
    {
      title: '退稅綁卡首選 JCB / Mastercard，避開 VISA 額外扣款',
      detail: '實測 J-TaxRefund 退進 VISA 卡會多扣約 USD 0.7（約 ¥105）匯款手續費；僅唐吉訶德會替顧客吸收。改退 JCB 或 Mastercard 可省下這筆扣費！'
    },
    {
      title: '結帳刷哪張卡 與 退稅綁哪張卡「沒有綁定關係」',
      detail: '在門市結帳時可以照刷高回饋海外卡（如 VISA / Apple Pay），登錄退稅系統時再輸入你的 JCB / Mastercard 卡號收退款，兩張卡不必同一張！'
    },
    {
      title: '「JPrefund」務必行前先註冊上傳護照與綁卡',
      detail: '3COINS、HANDS、ABC-MART、Welcia、國民藥妝等屬 JPrefund：無論想退卡或機場領現都強制先開通帳號綁定；至於 J-TaxRefund 與 Global Blue 機場領現可免建帳，但仍強烈建議註冊以防漏單找不到收據。'
    },
    {
      title: '機場現金手續費 + 排隊風險提醒（PIE VAT 無現金）',
      detail: '就算店家本身 0% 手續費，去機場現金櫃檯領現仍常被多扣約 1%～1.1% 手續費，遇人潮易趕不上飛機，可直接改在線上操作退進信用卡；三井 Outlet / LaLaport 的 PIE VAT 則完全無現金櫃檯。'
    },
    {
      title: '護照本名與讀取掃描排錯（現場常見問題）',
      detail: '若現場讀卡反光無法讀取請拿下透明保護套；輸入姓名務必與護照機讀區英文拼字一致（無多餘連字號與空白差異），且信用卡持卡人須與護照本人同姓名避免入帳退件。'
    }
  ]
};

/**
 * 依據門市物件找出對應退稅規則（僅適用於 購物藥妝）
 */
export function matchTaxFreeBrandRule(spotOrBrand) {
  if (!spotOrBrand) return null;
  if (typeof spotOrBrand === 'object') {
    if (spotOrBrand.category && spotOrBrand.category !== '購物藥妝') return null;
  }
  const brandStr =
    typeof spotOrBrand === 'string'
      ? spotOrBrand
      : String(spotOrBrand.brand || spotOrBrand.name || '').trim();
  if (!brandStr) return null;

  const clean = (s) => String(s || '').replace(/[\s()（）\-_×]/g, '').toLowerCase();
  const target = clean(brandStr);

  for (const rule of TAX_FREE_BRAND_RULES) {
    if (rule.brandMatch && clean(rule.brandMatch) === target) return rule;
    if (Array.isArray(rule.aliases)) {
      if (rule.id === 'biccamera' && /kojima|コジマ/.test(target)) continue;
      for (const alias of rule.aliases) {
        const ca = clean(alias);
        if (!ca) continue;
        if (ca.length <= 3 ? target === ca : (target === ca || target.includes(ca))) {
          return rule;
        }
      }
    }
  }
  return null;
}

/**
 * 計算新制淨退稅金額與各階段費用明細（支援單筆與混合稅率購物籃）
 * - 日本規定同日同店未稅滿 ¥5,000 才符合退稅資格；未滿門檻則預估淨退稅為 0
 */
export function computeNetTaxRefund({
  taxIncludedJpy = 0,
  taxExcludedJpy = 0,
  taxRate = 10,
  feeType = 'percent',
  feeValue = 0,
  payoutMethod = 'card_jcb_mc', // 'card_jcb_mc' | 'card_visa' | 'airport_cash'
  visaAbsorbed = false,
  platformId = 'j_taxrefund',
  fxRate = 0.215,
  cardFeePct = 1.5,
  basketItems = null
}) {
  const safeRate = Math.min(10, Math.max(0.0001, Number(fxRate) || 0.215));
  const safeCardFactor = 1 + Math.max(0, Number(cardFeePct) || 0) / 100;

  let effectiveIncluded = Math.max(0, Math.round(Number(taxIncludedJpy) || 0));
  let effectiveExcluded = Math.max(0, Math.round(Number(taxExcludedJpy) || 0));
  let grossTaxJpy = Math.max(0, effectiveIncluded - effectiveExcluded);

  if (Array.isArray(basketItems) && basketItems.length > 0) {
    effectiveIncluded = basketItems.reduce((sum, item) => sum + Math.round(Number(item.jpy) || 0), 0);
    effectiveExcluded = basketItems.reduce((sum, item) => sum + Math.round(Number(item.taxExcludedJpy) || 0), 0);
    grossTaxJpy = Math.max(0, effectiveIncluded - effectiveExcluded);
  } else if (effectiveIncluded > 0 && effectiveExcluded === 0) {
    const mult = 1 + (taxRate === 8 ? 0.08 : 0.1);
    effectiveExcluded = Math.round(effectiveIncluded / mult);
    grossTaxJpy = Math.max(0, effectiveIncluded - effectiveExcluded);
  }

  const isTaxFreeEligible = effectiveExcluded >= 5000;
  const remainingForTaxFree = Math.max(0, 5000 - effectiveExcluded);
  const supportsAirportCash = platformId !== 'pie_vat';

  let platformFeeJpy = 0;
  let airportCashFeeJpy = 0;
  let visaPenaltyJpy = 0;

  if (isTaxFreeEligible) {
    if (feeType === 'fixed_jpy') {
      platformFeeJpy = Math.max(0, Math.round(Number(feeValue) || 0));
    } else {
      const pct = Math.max(0, Number(feeValue) || 0);
      platformFeeJpy = Math.round(effectiveExcluded * (pct / 100));
    }

    if (payoutMethod === 'airport_cash' && supportsAirportCash) {
      // 保守以未稅金額約 1.05% 估算機場領現另計處理／匯差費
      airportCashFeeJpy = Math.round(effectiveExcluded * 0.0105);
    } else if (payoutMethod === 'card_visa' && platformId === 'j_taxrefund' && !visaAbsorbed) {
      // J-TaxRefund 退 VISA 卡另扣約 USD 0.7 ≈ ¥105
      visaPenaltyJpy = 105;
    }
  }

  const estimatedNetRefundJpy = isTaxFreeEligible
    ? Math.max(0, grossTaxJpy - platformFeeJpy - airportCashFeeJpy - visaPenaltyJpy)
    : 0;

  const netPaidJpy = Math.max(0, effectiveIncluded - estimatedNetRefundJpy);
  const effectiveSaveRatePct =
    isTaxFreeEligible && effectiveIncluded > 0
      ? Number(((estimatedNetRefundJpy / effectiveIncluded) * 100).toFixed(2))
      : 0;

  return {
    effectiveIncluded,
    effectiveExcluded,
    grossTaxJpy,
    isTaxFreeEligible,
    remainingForTaxFree,
    supportsAirportCash,
    platformFeeJpy,
    airportCashFeeJpy,
    visaPenaltyJpy,
    estimatedNetRefundJpy,
    netPaidJpy,
    effectiveSaveRatePct,
    convertedGrossPaid: Math.round(effectiveIncluded * safeCardFactor * safeRate),
    convertedNetRefund: Math.round(estimatedNetRefundJpy * safeRate),
    convertedFinalCost: Math.max(0, Math.round(effectiveIncluded * safeCardFactor * safeRate) - Math.round(estimatedNetRefundJpy * safeRate))
  };
}
