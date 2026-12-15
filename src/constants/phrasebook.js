/**
 * 100% 離線日本自由行實戰「指差日語溝通卡」資料庫
 * 共 6 大情境、65 句高頻實用會話（每場景皆達 10 句以上）
 */

export const PHRASEBOOK_CATEGORIES = [
  {
    id: 'greeting',
    label: '👋 打招呼與禮貌',
    phrases: [
      {
        id: 'greet-excuse-me',
        zh: '不好意思（呼叫店員／借過／問路通用開場）',
        ja: 'すみません。',
        romaji: 'Sumimasen.'
      },
      {
        id: 'greet-thank-you',
        zh: '非常謝謝您！',
        ja: 'ありがとうございます。',
        romaji: 'Arigatō gozaimasu.'
      },
      {
        id: 'greet-morning',
        zh: '早安（早上於飯店、咖啡店打招呼）',
        ja: 'おはようございます。',
        romaji: 'Ohayō gozaimasu.'
      },
      {
        id: 'greet-afternoon',
        zh: '午安・你好（白天進店或問路）',
        ja: 'こんにちは。',
        romaji: 'Konnichiwa.'
      },
      {
        id: 'greet-evening',
        zh: '晚上好（傍晚進餐廳、居酒屋或飯店櫃檯）',
        ja: 'こんばんは。',
        romaji: 'Konbanwa.'
      },
      {
        id: 'greet-speak-slow',
        zh: '不好意思我不太會日文，可以說慢一點嗎？',
        ja: '日本語があまり話せません。もう少しゆっくり話していただけますか？',
        romaji: 'Nihongo ga amari hanasemasen. Mō sukoshi yukkuri hanashite itadakemasu ka?'
      },
      {
        id: 'greet-english-ok',
        zh: '請問可以使用英文或簡單的翻譯溝通嗎？',
        ja: '英語、または翻訳アプリを使ってもよろしいですか？',
        romaji: 'Eigo, mata wa hon’yaku apuri o tsukatte mo yoroshii desu ka?'
      },
      {
        id: 'greet-restroom',
        zh: '不好意思，請問洗手間在哪裡？',
        ja: 'すみません、お手洗い（トイレ）はどこですか？',
        romaji: 'Sumimasen, otearai (toire) wa doko desu ka?'
      },
      {
        id: 'greet-photo-ok',
        zh: '不好意思，這裡可以拍照嗎？',
        ja: '写真を撮っても大丈夫ですか？',
        romaji: 'Shashin o totte mo daijōbu desu ka?'
      },
      {
        id: 'greet-delicious',
        zh: '非常好吃，多謝款待！（離店時致謝）',
        ja: 'とても美味しかったです。ごちそうさまでした！',
        romaji: 'Totemo oishikatta desu. Gochisōsama deshita!'
      }
    ]
  },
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
        id: 'rest-wait-time',
        zh: '請問客滿的話大約要等幾分鐘呢？',
        ja: '満席の場合、何分くらい待ちますか？',
        romaji: 'Manseki no baai, nan-pun kurai machimasu ka?'
      },
      {
        id: 'rest-photo-menu',
        zh: '請問有附照片、英文或中文的菜單嗎？',
        ja: '写真付き、または英語・中国語のメニューはありますか？',
        romaji: 'Shashin-tsuki, mata wa eigo・chūgokugo no menyū wa arimasu ka?'
      },
      {
        id: 'rest-recommend',
        zh: '不好意思，請問店裡最推薦哪一道料理？',
        ja: '一番おすすめの料理はどれですか？',
        romaji: 'Ichiban osusume no ryōri wa dore desu ka?'
      },
      {
        id: 'rest-this-one',
        zh: '請幫我點這個，一份／兩份（配合指著菜單）',
        ja: 'すみません、これをお願いします。',
        romaji: 'Sumimasen, kore o onegaishimasu.'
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
        id: 'rest-water-no-ice',
        zh: '麻煩請給我一杯水／去冰（不要加冰塊）',
        ja: 'お水をいただけますか？（氷なしでお願いします）',
        romaji: 'Omizu o itadakemasu ka? (Kōri nashi de onegaishimasu)'
      },
      {
        id: 'rest-takeout',
        zh: '請問這個可以外帶嗎？',
        ja: 'テイクアウト（お持ち帰り）はできますか？',
        romaji: 'Teikuauto (omochikaeri) wa dekimasu ka?'
      },
      {
        id: 'rest-card-ok',
        zh: '請問這裡可以刷信用卡或電子支付嗎？',
        ja: 'クレジットカードや電子マネーは使えますか？',
        romaji: 'Kurejitto kādo ya denshi manē wa tsukaemasu ka?'
      },
      {
        id: 'rest-bill-separate',
        zh: '麻煩幫我們結帳（請問可以分開結嗎？）',
        ja: 'お会計をお願いします。（別々でお支払いできますか？）',
        romaji: 'Okaikei o onegaishimasu. (Betsubetsu de oshiharai dekimasu ka?)'
      }
    ]
  },
  {
    id: 'hotel',
    label: '🏨 住宿與櫃檯服務',
    phrases: [
      {
        id: 'hotel-checkin',
        zh: '你好，我要辦理入住（Check-in），這是我的護照',
        ja: 'チェックインをお願いします。パスポートはこちらです。',
        romaji: 'Chekku-in o onegaishimasu. Pasupōto wa kochira desu.'
      },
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
        id: 'hotel-wifi',
        zh: '請問房間的 Wi-Fi 名稱與密碼是什麼？',
        ja: '部屋のWi-Fiのパスワードを教えていただけますか？',
        romaji: 'Heya no Wi-Fi no pasuwādo o oshiete itadakemasu ka?'
      },
      {
        id: 'hotel-breakfast',
        zh: '請問早餐是在幾樓、幾點到幾點供應呢？',
        ja: '朝食は何階の何時から何時までですか？',
        romaji: 'Chōshoku wa nan-kai no nan-ji kara nan-ji made desu ka?'
      },
      {
        id: 'hotel-late-checkout',
        zh: '請問可以延遲退房嗎？費用是多少？',
        ja: 'レイトチェックアウトはできますか？料金はいくらですか？',
        romaji: 'Reito chekku-auto wa dekimasu ka? Ryōkin wa ikura desu ka?'
      },
      {
        id: 'hotel-extra-key',
        zh: '不小心把房卡鎖在裡面了／可以多借一張房卡嗎？',
        ja: '部屋に鍵を忘れたようです。スペアキーをお願いできますか？',
        romaji: 'Heya ni kagi o wasureta yō desu. Supea kī o onegai dekimasu ka?'
      },
      {
        id: 'hotel-quiet-room',
        zh: '如果有空房的話，希望能安排安靜或高樓層禁菸房',
        ja: '可能でしたら、静かな高層階の禁煙ルームをお願いできますか？',
        romaji: 'Kanō deshitara, shizuka na kōsōkai no kin’en rūmu o onegai dekimasu ka?'
      },
      {
        id: 'hotel-laundry',
        zh: '請問投幣式洗衣機、微波爐或製冰機在哪一樓？',
        ja: 'コインランドリーと製氷機・電子レンジは何階にありますか？',
        romaji: 'Koin randorī to seihyōki・denshi renji wa nan-kai ni arimasu ka?'
      },
      {
        id: 'hotel-towels',
        zh: '不好意思，今天不需打掃房間，可以只給我新毛巾與備品嗎？',
        ja: '今日は清掃不要ですが、新しいタオルとアメニティだけいただけますか？',
        romaji: 'Kyō wa seisō fuyō desu ga, atarashii taoru to ameniti dake itadakemasu ka?'
      },
      {
        id: 'hotel-call-taxi',
        zh: '不好意思，可以幫我叫一輛計程車嗎？',
        ja: 'すみません、タクシーを呼んでいただけますか？',
        romaji: 'Sumimasen, takushī o yonde itadakemasu ka?'
      }
    ]
  },
  {
    id: 'transit',
    label: '🚆 搭車・交通與問路',
    phrases: [
      {
        id: 'transit-does-stop',
        zh: '不好意思，請問這班電車有停靠這一站嗎？',
        ja: 'すみません、この電車はこの駅に止まりますか？',
        romaji: 'Sumimasen, kono densha wa kono eki ni tomarimasu ka?'
      },
      {
        id: 'transit-which-platform',
        zh: '請問前往這個車站／機場要到第幾月台搭車？',
        ja: 'こちらへ行く電車は何番線（ホーム）ですか？',
        romaji: 'Kochira e iku densha wa nan-bansen (hōmu) desu ka?'
      },
      {
        id: 'transit-how-to-exit',
        zh: '請問距離這個地點最近的出口（電梯）在哪裡？',
        ja: '一番近い出口（エレベーター）はどちらですか？',
        romaji: 'Ichiban chikai deguchi (erebētā) wa dochira desu ka?'
      },
      {
        id: 'transit-express-fee',
        zh: '這班是特急／指定席嗎？是否需要另買特急券？',
        ja: 'これは特急列車ですか？別料金（特急券）が必要ですか？',
        romaji: 'Kore wa tokkyū ressha desu ka? Betsu-ryōkin (tokkyūken) ga hitsuyō desu ka?'
      },
      {
        id: 'transit-ic-charge',
        zh: '請問哪一台機器可以儲值 Suica / PASMO / ICOCA？',
        ja: '交通系ICカード（Suicaなど）のチャージはどこでできますか？',
        romaji: 'Kōtsū-kei IC kādo no chāji wa doko de dekimasu ka?'
      },
      {
        id: 'transit-wrong-train',
        zh: '不好意思我搭錯方向了／錯過轉乘，請問怎麼回去？',
        ja: '乗り間違えてしまいました。戻るにはどうすればいいですか？',
        romaji: 'Norimachigaete shimaimashita. Modoru ni wa dō sureba ii desu ka?'
      },
      {
        id: 'transit-shinkansen-gate',
        zh: '請問新幹線的轉乘改札口（剪票口）往哪邊走？',
        ja: '新幹線の乗り換え改札口はどちらですか？',
        romaji: 'Shinkansen no norikae kaisatsuguchi wa dochira desu ka?'
      },
      {
        id: 'transit-coin-locker',
        zh: '請問這附近有可以放大型行李箱的投幣置物櫃嗎？',
        ja: '近くに大きなスーツケースが入るコインロッカーはありますか？',
        romaji: 'Chikaku ni ōkina sūtsukēsu ga hairu koin rokkā wa arimasu ka?'
      },
      {
        id: 'transit-bus-dest',
        zh: '請問這台公車會經過／開往這個地點嗎？',
        ja: 'このバスはここへ行きますか？（止まりますか？）',
        romaji: 'Kono basu wa koko e ikimasu ka? (Tomarimasu ka?)'
      },
      {
        id: 'transit-taxi-stop',
        zh: '司機先生，麻煩請在前面這裡停車就可以了，謝謝',
        ja: '運転手さん、この辺りで止めていただけますか。ありがとうございます。',
        romaji: 'Untenshu-san, kono atari de tomete itadakemasu ka. Arigatō gozaimasu.'
      },
      {
        id: 'transit-last-train',
        zh: '請問往這個方向的末班車是幾點？',
        ja: 'この方面の終電は何時ですか？',
        romaji: 'Kono hōmen no shūden wa nan-ji desu ka?'
      }
    ]
  },
  {
    id: 'shopping',
    label: '🛍️ 購物・藥妝與退稅',
    phrases: [
      {
        id: 'shop-tax-free',
        zh: '請問這筆結帳可以辦理免稅（Tax-Free）嗎？',
        ja: 'すみません、免税（Tax-Free）の手続きはできますか？',
        romaji: 'Sumimasen, menzei no tetsuzuki wa dekimasu ka?'
      },
      {
        id: 'shop-tax-counter',
        zh: '請問免稅退稅專用櫃檯在哪一層樓？',
        ja: '免税カウンターは何階にありますか？',
        romaji: 'Menzei kauntā wa nan-kai ni arimasu ka?'
      },
      {
        id: 'shop-new-stock',
        zh: '請問這個商品還有全新未拆封的庫存嗎？',
        ja: 'これの新しい在庫（未開封）はありますか？',
        romaji: 'Kore no atarashii zaiko wa arimasu ka?'
      },
      {
        id: 'shop-price-check',
        zh: '不好意思，請問這個含稅總共多少錢？',
        ja: 'すみません、これは税込でおいくらですか？',
        romaji: 'Sumimasen, kore wa zeikomi de oikura desu ka?'
      },
      {
        id: 'shop-size-color',
        zh: '請問有 M / L 號尺寸，或是其他顏色可以拿嗎？',
        ja: 'これの別サイズ（M・L）や他の色はありますか？',
        romaji: 'Kore no betsu saizu (M・L) ya hoka no iro wa arimasu ka?'
      },
      {
        id: 'shop-try-on',
        zh: '不好意思，請問可以試穿一下嗎？試衣間在哪裡？',
        ja: '試着してもいいですか？試着室はどこですか？',
        romaji: 'Shichaku shite mo ii desu ka? Shichakushitsu wa doko desu ka?'
      },
      {
        id: 'shop-coupon',
        zh: '結帳時可以使用這張觀光客優惠券（Coupon）嗎？',
        ja: 'このクーポン割引は使えますか？',
        romaji: 'Kono kūpon waribiki wa tsukaemasu ka?'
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
      },
      {
        id: 'shop-seal-bag',
        zh: '因為是免稅消耗品，可以分開包裝嗎？（馬上用的放這袋）',
        ja: 'すぐ使うものと免税品を分けてお会計できますか？',
        romaji: 'Sugu tsukau mono to menzeihin o wakete okaikei dekimasu ka?'
      },
      {
        id: 'shop-gift-wrap',
        zh: '請問這件商品可以幫忙做成送禮包裝嗎？',
        ja: 'プレゼント用にラッピングしてもらえますか？',
        romaji: 'Purezento-yō ni rappingu shite moraemasu ka?'
      }
    ]
  },
  {
    id: 'emergency',
    label: '🆘 緊急協助與藥局',
    phrases: [
      {
        id: 'emerg-lost-item',
        zh: '不好意思，我遺失了錢包／護照／手機，請問能協助聯繫嗎？',
        ja: '財布（パスポート・携帯）を紛失しました。手伝っていただけますか？',
        romaji: 'Saifu (pasupōto・keitai) o funshitsu shimashita. Tetsudatte itadakemasu ka?'
      },
      {
        id: 'emerg-sick',
        zh: '我身體不太舒服（發燒／頭痛／肚子痛），需要就醫或休息',
        ja: '体調が悪いです（熱・頭痛・腹痛）。病院か休める場所はありますか？',
        romaji: 'Taichō ga warui desu (netsu・zutsū・fukutsū). Byōin ka yasumeru basho wa arimasu ka?'
      },
      {
        id: 'emerg-cold-med',
        zh: '請問推薦哪一種感冒／止痛／腸胃成藥？（不含嗜睡成分佳）',
        ja: '風邪薬・鎮痛剤・胃薬のおすすめはどれですか？（眠くなりにくいもの）',
        romaji: 'Kazegusuri・chintsūzai・igusuri no osusume wa dore desu ka?'
      },
      {
        id: 'emerg-bandaid',
        zh: '不小心磨破腳／受傷了，請問有賣 OK 繃與消毒藥膏嗎？',
        ja: '靴擦れ・ケガをしました。絆創膏と消毒薬はありますか？',
        romaji: 'Kutsuzure・kega o shimashita. Bansōkō to shōdokuyaku wa arimasu ka?'
      },
      {
        id: 'emerg-ambulance',
        zh: '發生緊急狀況！請幫忙撥打救護車（119）或警察（110）',
        ja: '緊急事態です！救急車（119）または警察（110）を呼んでください！',
        romaji: 'Kinkyū jitai desu! Kyūkyūsha (119) mata wa keisatsu (110) o yonde kudasai!'
      },
      {
        id: 'emerg-pharmacy-hospital',
        zh: '請問這附近有能看外國人的醫院或夜間藥局嗎？',
        ja: '近くに外国人対応の病院、または開いている薬局はありますか？',
        romaji: 'Chikaku ni gaikokujin taiō no byōin, mata wa aite iru yakkyoku wa arimasu ka?'
      },
      {
        id: 'emerg-battery',
        zh: '手機快沒電了，請問這裡可以借用行動電源或插座嗎？',
        ja: 'スマホの充電が切れそうです。充電器やコンセントを借りられますか？',
        romaji: 'Sumaho no jūden ga kiresō desu. Jūdenki ya konsento o kariraremasu ka?'
      },
      {
        id: 'emerg-allergy-med',
        zh: '我有藥物過敏（盤尼西林／NSAIDs 消炎藥等），請幫我確認成分',
        ja: '薬のアレルギーがあります。成分を確認していただけますか？',
        romaji: 'Kusuri no arerugī ga arimasu. Seibun o kakunin shite itadakemasu ka?'
      },
      {
        id: 'emerg-call-hotel',
        zh: '我不太會講日文，可以幫我打電話給這間飯店嗎？',
        ja: '日本語が難しいので、このホテルへ電話をかけていただけますか？',
        romaji: 'Nihongo ga muzukashii node, kono hoteru e denwa o kakete itadakemasu ka?'
      },
      {
        id: 'emerg-koban',
        zh: '請問最近的派出所（交番）往哪裡走？我要報遺失物',
        ja: '一番近い交番（警察）はどこですか？遺失物届を出したいです。',
        romaji: 'Ichiban chikai kōban wa doko desu ka? Ishitsubutsu-todoke o dashitai desu.'
      }
    ]
  }
];
