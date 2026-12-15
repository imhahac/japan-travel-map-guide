/**
 * 100% 離線日本自由行實戰「指差日語溝通卡」資料庫
 */

export const PHRASEBOOK_CATEGORIES = [
  {
    id: 'restaurant',
    label: '🍽️ 餐廳入座與點餐',
    phrases: [
      {
        id: 'rest-seat-2',
        zh: '請問現在有 2 個位子嗎？',
        ja: 'すみません、2名です。今すぐ入れますか？',
        romaji: 'Sumimasen, ni-mei desu. Ima sugu hairemasu ka?'
      },
      {
        id: 'rest-booked',
        zh: '我有事先預約（請確認訂位姓名）',
        ja: '予約しています。名前はこちらです。',
        romaji: 'Yoyaku shite imasu. Namae wa kochira desu.'
      },
      {
        id: 'rest-no-beef-pork',
        zh: '不好意思，我不吃牛肉／豬肉，有不含的餐點嗎？',
        ja: '牛肉・豚肉が食べられません。使っていないメニューはありますか？',
        romaji: 'Gyūniku, butaniku ga taberaremasen. Tsukatte inai menyū wa arimasu ka?'
      },
      {
        id: 'rest-no-crustacean',
        zh: '我有蝦蟹過敏，請不要放蝦子或螃蟹',
        ja: '甲殻類（エビ・カニ）のアレルギーがあります。抜いてもらえますか？',
        romaji: 'Kōkakurui (ebi, kani) no arerugī ga arimasu. Nuite moraemasu ka?'
      },
      {
        id: 'rest-card-ok',
        zh: '請問這裡可以刷信用卡或掃碼嗎？',
        ja: 'クレジットカードや電子マネーは使えますか？',
        romaji: 'Kurejitto kādo ya denshi manē wa tsukaemasu ka?'
      },
      {
        id: 'rest-bill-separate',
        zh: '麻煩幫我們結帳（請問可以在桌上結嗎？）',
        ja: 'お会計をお願いします。',
        romaji: 'Okaikei o onegaishimasu.'
      }
    ]
  },
  {
    id: 'shopping',
    label: '🛍️ 購物退稅與庫存',
    phrases: [
      {
        id: 'shop-tax-free',
        zh: '請問這筆結帳可以辦理免稅（Tax-Free）嗎？',
        ja: 'すみません、免税（Tax-Free）の手続きはできますか？',
        romaji: 'Sumimasen, menzei no tetsuzuki wa dekimasu ka?'
      },
      {
        id: 'shop-new-stock',
        zh: '請問這個商品還有全新未拆封的庫存嗎？',
        ja: 'これの新しい在庫（未開封）はありますか？',
        romaji: 'Kore no atarashii zaiko wa arimasu ka?'
      },
      {
        id: 'shop-ic-card',
        zh: '請問可以使用 Suica / PASMO / Apple Pay 付款嗎？',
        ja: 'Suicaなどの交通系ICカードは使えますか？',
        romaji: 'Suica nado no kōtsū-kei IC kādo wa tsukaemasu ka?'
      },
      {
        id: 'shop-bag',
        zh: '請給我一個大提袋（需要付費也沒關係）',
        ja: 'レジ袋を1枚お願いします。',
        romaji: 'Reji-bukuro o ichi-mai onegaishimasu.'
      }
    ]
  },
  {
    id: 'hotel',
    label: '🏨 飯店寄放與交通',
    phrases: [
      {
        id: 'hotel-luggage-before',
        zh: '我今天要入住，可以先寄放行李嗎？',
        ja: '本日チェックイン予定です。荷物を預かっていただけますか？',
        romaji: 'Honjitsu chekku-in yotei desu. Nimotsu o azukatte itadakemasu ka?'
      },
      {
        id: 'hotel-luggage-after',
        zh: '剛退房，可以把行李寄放到傍晚再來拿嗎？',
        ja: 'チェックアウト後ですが、夕方まで荷物を預かってもらえますか？',
        romaji: 'Chekku-auto go desu ga, yūgata made nimotsu o azukatte moraemasu ka?'
      },
      {
        id: 'hotel-call-taxi',
        zh: '不好意思，可以幫我叫一輛計程車嗎？',
        ja: 'すみません、タクシーを呼んでいただけますか？',
        romaji: 'Sumimasen, takushī o yonde itadakemasu ka?'
      }
    ]
  }
];
