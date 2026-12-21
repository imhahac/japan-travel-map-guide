/**
 * 100% 離線日本自由行實戰「指差日語溝通卡」資料庫
 * 共 6 大情境、65 句高頻實用會話（每場景皆達 10 句以上）
 * 已逐句校對繁體中文語意、日文敬語文法與 1:1 平文式羅馬拼音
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
        zh: '不好意思我不太會講日文，可以請您說慢一點嗎？',
        ja: '日本語があまり話せません。もう少しゆっくり話していただけますか？',
        romaji: 'Nihongo ga amari hanasemasen. Mō sukoshi yukkuri hanashite itadakemasu ka?'
      },
      {
        id: 'greet-english-ok',
        zh: '請問可以使用英文或翻譯軟體溝通嗎？',
        ja: '英語、または翻訳アプリを使ってもよろしいですか？',
        romaji: "Eigo, mata wa hon'yaku apuri o tsukatte mo yoroshii desu ka?"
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
        ja: 'すみません、写真を撮ってもよろしいですか？',
        romaji: 'Sumimasen, shashin o totte mo yoroshii desu ka?'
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
        zh: '請問我們共 2 位，現在有位子嗎？',
        ja: 'すみません、2名です。今すぐ入れますか？',
        romaji: 'Sumimasen, ni-mei desu. Ima sugu hairemasu ka?'
      },
      {
        id: 'rest-booked',
        zh: '我有事先預約，訂位大名是這個（配合出示姓名）',
        ja: '予約しています。名前はこちらです。',
        romaji: 'Yoyaku shite imasu. Namae wa kochira desu.'
      },
      {
        id: 'rest-wait-time',
        zh: '如果目前客滿的話，大約需要候位幾分鐘呢？',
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
        zh: '請問店裡最推薦哪一道料理？',
        ja: '一番おすすめの料理はどれですか？',
        romaji: 'Ichiban osusume no ryōri wa dore desu ka?'
      },
      {
        id: 'rest-this-one',
        zh: '不好意思，麻煩請幫我點這一道（配合指著菜單）',
        ja: 'すみません、これをお願いします。',
        romaji: 'Sumimasen, kore o onegaishimasu.'
      },
      {
        id: 'rest-no-beef-pork',
        zh: '不好意思，我不吃牛肉／豬肉，有不含牛豬的餐點嗎？',
        ja: '牛肉・豚肉が食べられません。使っていないメニューはありますか？',
        romaji: 'Gyūniku, butaniku ga taberaremasen. Tsukatte inai menyū wa arimasu ka?'
      },
      {
        id: 'rest-no-crustacean',
        zh: '我有甲殼類（蝦・蟹）過敏，可以幫我去掉嗎？',
        ja: '甲殻類（エビ・カニ）のアレルギーがあります。抜いてもらえますか？',
        romaji: 'Kōkakurui (ebi, kani) no arerugī ga arimasu. Nuite moraemasu ka?'
      },
      {
        id: 'rest-water-no-ice',
        zh: '麻煩請給我一杯水（請幫我去冰）',
        ja: 'お水をいただけますか？（氷なしでお願いします。）',
        romaji: 'Omizu o itadakemasu ka? (Kōri nashi de onegaishimasu.)'
      },
      {
        id: 'rest-takeout',
        zh: '請問這個可以外帶嗎？',
        ja: 'テイクアウト（お持ち帰り）はできますか？',
        romaji: 'Teikuauto (omochikaeri) wa dekimasu ka?'
      },
      {
        id: 'rest-ticket-machine',
        zh: '請問這台食券機要怎麼點餐／如何切換外語介面？',
        ja: 'すみません、この券売機の使い方を教えていただけますか？外国語表示はありますか？',
        romaji: 'Sumimasen, kono kenbaiki no tsukaikata o oshiete itadakemasu ka? Gaikokugo hyōji wa arimasu ka?'
      },
      {
        id: 'rest-wait-ticket',
        zh: '請問要在哪裡抽號碼牌（整理券）或登記候位？',
        ja: '整理券や順番待ちの記帳はどこでできますか？',
        romaji: 'Seiriken ya junbanmachi no kichō wa doko de dekimasu ka?'
      },
      {
        id: 'rest-no-spicy',
        zh: '請問可以做成「不辣」的口味嗎？',
        ja: '辛くない（辛さなし）で作ってもらえますか？',
        romaji: 'Karakunai (karasa nashi) de tsukutte moraemasu ka?'
      },
      {
        id: 'rest-card-ok',
        zh: '請問這裡可以使用信用卡或電子支付嗎？',
        ja: 'クレジットカードや電子マネーは使えますか？',
        romaji: 'Kurejitto kādo ya denshi manē wa tsukaemasu ka?'
      },
      {
        id: 'rest-bill-separate',
        zh: '麻煩幫我們結帳（請問可以分開結帳嗎？）',
        ja: 'お会計をお願いします。（別々にお会計できますか？）',
        romaji: 'Okaikei o onegaishimasu. (Betsubetsu ni okaikei dekimasu ka?)'
      }
    ]
  },
  {
    id: 'hotel',
    label: '🏨 住宿與櫃檯服務',
    phrases: [
      {
        id: 'hotel-checkin',
        zh: '您好，我要辦理入住（Check-in），這是我的護照',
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
        zh: '已辦理退房，請問可以把行李寄放到傍晚再取嗎？',
        ja: 'チェックアウト後ですが、夕方まで荷物を預かってもらえますか？',
        romaji: 'Chekku-auto go desu ga, yūgata made nimotsu o azukatte moraemasu ka?'
      },
      {
        id: 'hotel-wifi',
        zh: '請問房間的 Wi-Fi 名稱（ID）與密碼是什麼？',
        ja: '部屋のWi-FiのID（ネットワーク名）とパスワードを教えていただけますか？',
        romaji: 'Heya no Wi-Fi no ID (nettowāku-mei) to pasuwādo o oshiete itadakemasu ka?'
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
        zh: '不小心把房卡忘在房間裡了，可以幫我補發或再借一張嗎？',
        ja: 'カードキーを部屋の中に忘れてしまいました。スペアキーをお願いできますか？',
        romaji: 'Kādo kī o heya no naka ni wasurete shimaimashita. Supea kī o onegai dekimasu ka?'
      },
      {
        id: 'hotel-quiet-room',
        zh: '如果允許的話，希望能安排安靜高樓層的禁菸房',
        ja: '可能でしたら、静かな高層階の禁煙ルームをお願いできますか？',
        romaji: "Kanō deshitara, shizuka na kōsōkai no kin'en rūmu o onegai dekimasu ka?"
      },
      {
        id: 'hotel-laundry',
        zh: '請問投幣式洗衣機、製冰機與微波爐在哪一樓？',
        ja: 'コインランドリーと製氷機・電子レンジは何階にありますか？',
        romaji: 'Koin randorī to seihyōki・denshi renji wa nan-kai ni arimasu ka?'
      },
      {
        id: 'hotel-towels',
        zh: '今天不需打掃房間，請問可以只給我新毛巾與備品嗎？',
        ja: '今日は清掃は不要です。新しいタオルとアメニティだけいただけますか？',
        romaji: 'Kyō wa seisō wa fuyō desu. Atarashii taoru to ameniti dake itadakemasu ka?'
      },
      {
        id: 'hotel-call-taxi',
        zh: '不好意思，可以請您幫我叫一輛計程車嗎？',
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
        zh: '請問前往這個車站／地點要到第幾月台搭車？',
        ja: 'こちら（この駅）へ行く電車は何番線（ホーム）ですか？',
        romaji: 'Kochira (kono eki) e iku densha wa nan-bansen (hōmu) desu ka?'
      },
      {
        id: 'transit-how-to-exit',
        zh: '請問最近的出口（電梯）往哪一邊走？',
        ja: '一番近い出口（エレベーター）はどちらですか？',
        romaji: 'Ichiban chikai deguchi (erebētā) wa dochira desu ka?'
      },
      {
        id: 'transit-express-fee',
        zh: '這班是特急列車嗎？是否需要另外購買特急券？',
        ja: 'これは特急列車ですか？別料金（特急券）が必要ですか？',
        romaji: 'Kore wa tokkyū ressha desu ka? Betsu-ryōkin (tokkyūken) ga hitsuyō desu ka?'
      },
      {
        id: 'transit-ic-charge',
        zh: '請問交通 IC 卡（Suica 等）要在哪裡儲值？',
        ja: '交通系ICカード（Suicaなど）のチャージはどこでできますか？',
        romaji: 'Kōtsū-kei IC kādo (Suica nado) no chāji wa doko de dekimasu ka?'
      },
      {
        id: 'transit-wrong-train',
        zh: '不好意思我搭錯車了，請問要怎麼搭回去？',
        ja: '乗り間違えてしまいました。戻るにはどうすればいいですか？',
        romaji: 'Norimachigaete shimaimashita. Modoru ni wa dō sureba ii desu ka?'
      },
      {
        id: 'transit-shinkansen-gate',
        zh: '請問新幹線的轉乘剪票口（乗り換え改札口）往哪邊？',
        ja: '新幹線の乗り換え改札口はどちらですか？',
        romaji: 'Shinkansen no norikae kaisatsuguchi wa dochira desu ka?'
      },
      {
        id: 'transit-coin-locker',
        zh: '請問這附近有能放進大行李箱的投幣置物櫃嗎？',
        ja: '近くに大きなスーツケースが入るコインロッカーはありますか？',
        romaji: 'Chikaku ni ōkina sūtsukēsu ga hairu koin rokkā wa arimasu ka?'
      },
      {
        id: 'transit-bus-dest',
        zh: '請問這班公車會經過這個地點嗎？（會停靠嗎？）',
        ja: 'このバスはこの場所を通りますか？（止まりますか？）',
        romaji: 'Kono basu wa kono basho o tōrimasu ka? (Tomarimasu ka?)'
      },
      {
        id: 'transit-taxi-stop',
        zh: '不好意思，麻煩請在這附近讓我下車就可以了，謝謝您',
        ja: 'すみません、この辺りで降ろしていただけますか？ありがとうございます。',
        romaji: 'Sumimasen, kono atari de oroshite itadakemasu ka? Arigatō gozaimasu.'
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
        romaji: 'Sumimasen, menzei (Tax-Free) no tetsuzuki wa dekimasu ka?'
      },
      {
        id: 'shop-tax-counter',
        zh: '請問免稅櫃檯在哪一樓？',
        ja: '免税カウンターは何階にありますか？',
        romaji: 'Menzei kauntā wa nan-kai ni arimasu ka?'
      },
      {
        id: 'shop-new-stock',
        zh: '請問這個商品還有全新未拆封的庫存嗎？',
        ja: 'これの新しい在庫（未開封）はありますか？',
        romaji: 'Kore no atarashii zaiko (mikaifū) wa arimasu ka?'
      },
      {
        id: 'shop-price-check',
        zh: '不好意思，請問這個含稅總共多少錢？',
        ja: 'すみません、これは税込でおいくらですか？',
        romaji: 'Sumimasen, kore wa zeikomi de oikura desu ka?'
      },
      {
        id: 'shop-size-color',
        zh: '請問有其他尺寸（M・L）或是別種顏色嗎？',
        ja: 'これの他のサイズ（M・L）や別の色はありますか？',
        romaji: 'Kore no hoka no saizu (M・L) ya betsu no iro wa arimasu ka?'
      },
      {
        id: 'shop-try-on',
        zh: '請問可以試穿嗎？試衣間在哪裡？',
        ja: '試着してもいいですか？試着室はどこですか？',
        romaji: 'Shichaku shite mo ii desu ka? Shichakushitsu wa doko desu ka?'
      },
      {
        id: 'shop-coupon',
        zh: '請問結帳可以使用這張優惠券嗎？',
        ja: 'このクーポンは使えますか？',
        romaji: 'Kono kūpon wa tsukaemasu ka?'
      },
      {
        id: 'shop-ic-card',
        zh: '請問可以使用 Suica 等交通 IC 卡或 Apple Pay 付款嗎？',
        ja: 'Suicaなどの交通系ICカードやApple Payは使えますか？',
        romaji: 'Suica nado no kōtsū-kei IC kādo ya Apple Pay wa tsukaemasu ka?'
      },
      {
        id: 'shop-bag',
        zh: '請給我一個大提袋（自費購買也可）',
        ja: '大きいレジ袋を1枚お願いします。',
        romaji: 'Ōkii reji-bukuro o ichi-mai onegaishimasu.'
      },
      {
        id: 'shop-seal-bag',
        zh: '（2026/11 前舊制）可以把「馬上要用的」和「免稅商品」分開結帳嗎？（新制統一離境核驗退稅）',
        ja: '今すぐ使うものと免税品は、分けてお会計できますか？',
        romaji: 'Ima sugu tsukau mono to menzeihin wa, wakete okaikei dekimasu ka?'
      },
      {
        id: 'shop-gift-wrap',
        zh: '請問可以幫忙做成送禮包裝嗎？',
        ja: 'プレゼント用にラッピングをお願いできますか？',
        romaji: 'Purezento-yō ni rappingu o onegai dekimasu ka?'
      },
      {
        id: 'shop-taxfree-passport',
        zh: '這本是我的實體護照正本，請問消費額已達 ¥5,000 免稅門檻嗎？',
        ja: 'パスポートの原本です。税抜5,000円以上の免税対象になりますか？',
        romaji: 'Pasupōto no genpon desu. Zeinuki go-sen-en ijō no menzei taishō ni narimasu ka?'
      },
      {
        id: 'shop-cash-only',
        zh: '請問這台機器（或結帳櫃檯）只收現金嗎？可以刷卡嗎？',
        ja: 'こちらは現金のみですか？クレジットカードは使えますか？',
        romaji: 'Kochira wa genkin nomi desu ka? Kurejitto kādo wa tsukaemasu ka?'
      }
    ]
  },
  {
    id: 'emergency',
    label: '🆘 緊急協助與藥局',
    phrases: [
      {
        id: 'emerg-lost-item',
        zh: '我遺失了錢包（護照／手機），請問可以協助我嗎？',
        ja: '財布（パスポート・携帯）を紛失しました。手伝っていただけますか？',
        romaji: 'Saifu (pasupōto・keitai) o funshitsu shimashita. Tetsudatte itadakemasu ka?'
      },
      {
        id: 'emerg-sick',
        zh: '我身體不太舒服（發燒・頭痛・肚子痛），附近有醫院或能休息的地方嗎？',
        ja: '体調が悪いです（熱・頭痛・腹痛）。病院か休める場所はありますか？',
        romaji: 'Taichō ga warui desu (netsu・zutsū・fukutsū). Byōin ka yasumeru basho wa arimasu ka?'
      },
      {
        id: 'emerg-cold-med',
        zh: '請問推薦哪一種感冒藥／止痛藥／胃藥？（不含嗜睡成分佳）',
        ja: '風邪薬・鎮痛剤・胃薬のおすすめはどれですか？（眠くなりにくいもの）',
        romaji: 'Kazegusuri・chintsūzai・igusuri no osusume wa dore desu ka? (Nemuku narinikui mono)'
      },
      {
        id: 'emerg-bandaid',
        zh: '磨破腳或受傷了，請問有 OK 繃與消毒藥嗎？',
        ja: '靴擦れやケガをしました。絆創膏と消毒薬はありますか？',
        romaji: 'Kutsuzure ya kega o shimashita. Bansōkō to shōdokuyaku wa arimasu ka?'
      },
      {
        id: 'emerg-ambulance',
        zh: '發生緊急狀況！請幫忙撥打救護車（119）或警察（110）！',
        ja: '緊急事態です！救急車（119）または警察（110）を呼んでください！',
        romaji: 'Kinkyū jitai desu! Kyūkyūsha (119) mata wa keisatsu (110) o yonde kudasai!'
      },
      {
        id: 'emerg-pharmacy-hospital',
        zh: '請問這附近有可接待外國人的醫院，或目前營業中的藥局嗎？',
        ja: '近くに外国人対応の病院、または開いている薬局はありますか？',
        romaji: 'Chikaku ni gaikokujin taiō no byōin, mata wa aite iru yakkyoku wa arimasu ka?'
      },
      {
        id: 'emerg-battery',
        zh: '手機快沒電了，請問可以借用充電器或使用插座嗎？',
        ja: 'スマホの充電が切れそうです。充電器をお借りするか、コンセントを使えますか？',
        romaji: 'Sumaho no jūden ga kiresō desu. Jūdenki o okari suru ka, konsento o tsukaemasu ka?'
      },
      {
        id: 'emerg-allergy-med',
        zh: '我有藥物過敏，請幫我確認裡面的成分',
        ja: '薬のアレルギーがあります。成分を確認していただけますか？',
        romaji: 'Kusuri no arerugī ga arimasu. Seibun o kakunin shite itadakemasu ka?'
      },
      {
        id: 'emerg-call-hotel',
        zh: '日文溝通對我有點困難，可以請您幫我打電話給這間飯店嗎？',
        ja: '日本語が難しいので、このホテルへ電話をかけていただけますか？',
        romaji: 'Nihongo ga muzukashii node, kono hoteru e denwa o kakete itadakemasu ka?'
      },
      {
        id: 'emerg-koban',
        zh: '請問最近的派出所（交番）在哪裡？我要申報遺失物',
        ja: '一番近い交番（警察）はどこですか？落とし物の届出をしたいです。',
        romaji: 'Ichiban chikai kōban (keisatsu) wa doko desu ka? Otoshimono no todokede o shitai desu.'
      },
      {
        id: 'emerg-disaster-shelter',
        zh: '發生地震（颱風）了，請問最近的避難場所在哪裡？電車有停駛嗎？',
        ja: '地震（台風）です。一番近い避難場所はどこですか？電車は止まっていますか？',
        romaji: 'Jishin (taifū) desu. Ichiban chikai hinan basho wa doko desu ka? Densha wa tomatte imasu ka?'
      },
      {
        id: 'emerg-hotlines-tw-hk',
        zh: '緊急專線：日本警察 110｜救護 119｜醫療諮詢 #7119｜JNTO 24H 英語中文 050-3816-2787｜台灣駐日急難 080-1009-7179（東京）・090-8794-4568（大阪）｜香港入境處 +852 1868',
        ja: '緊急通報：警察110・救急119・医療相談#7119・JNTO 050-3816-2787',
        romaji: 'Keisatsu hyaku-tō / Kyūkyū hyaku-jūkyū / #7119 / JNTO 050-3816-2787'
      },
      {
        id: 'emerg-dietary-vegan',
        zh: '我吃素（不吃肉與魚高湯），請問這道菜有不含肉類／魚貝類的嗎？',
        ja: 'ベジタリアンです（肉・魚・だしは食べられません）。肉や魚介を使わない料理はありますか？',
        romaji: 'Bejitarian desu (niku・sakana・dashi wa taberaremasen). Niku ya gyokai o tsukawanai ryōri wa arimasu ka?'
      }
    ]
  }
];
