/**
 * 一次性 / 可重跑之全國車站真實鐵道座標校準腳本
 * 1. 讀取 src/data/station_master.json 中所有尚未具備權威座標的車站
 * 2. 優先透過 HeartRails Express Station API (依站名 + 都道府縣精確比對) 取得真實站體座標
 * 3. 其次以 OSM Photon (station/railway) 作為備援，並檢查距離原點 < 5km 防同名站錯配
 * 4. 產出離線權威檔 src/data/station_coords_master.json
 */

import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { calculateDistance } from './geo.js';
import { PRECISE_STATION_COORDS, isInvalidStationName, normalizeStationName } from './station_anchors.js';

const EXTRA_QUERY_ALIASES = {
  'Omoromachi站': 'おもろまち',
  '大鳥居站': '大鳥居',
  '難波站': 'なんば',
  '薄野站': 'すすきの',
  '動物園前站': '動物園前',
  '堺筋本町站': '堺筋本町',
  '馬喰町站': '馬喰町',
  '藏前站': '蔵前',
  '後樂園站': '後楽園',
  '四條站': '四条',
  '五條站': '五条',
  '二條城前站': '二条城前',
  '新榮町站': '新栄町',
  '濱大津站': 'びわ湖浜大津',
  '中心南站': 'センター南',
  '南町田Grandberry Park站': '南町田グランベリーパーク',
  '天王洲島站': '天王洲アイル',
  '天滿橋站': '天満橋',
  '關內站': '関内',
  '濱町站': '浜町',
  '櫻木町站': '桜木町',
  '惠美須町站': '恵美須町',
  '門前仲町站': '門前仲町',
  '河內永和站': '河内永和',
  '大橋通站': '大橋通',
  '湊川公園站': '湊川公園',
  '四橋站': '四ツ橋',
  '八戶站': '八戸',
  '櫪木足利站': '足利',
  '橋站': '前橋',
  '埼玉岩槻站': '岩槻',
  '埼玉三鄉站': '三郷',
  '流山大鷹之森站': '流山おおたかの森',
  '京茅場町站': '茅場町',
  '京福生站': '福生',
  '京秋川站': '秋川',
  '姬路站': '姫路',
  '條站': '西条',
  '德山站': '徳山',
  '鹿兒島站': '鹿児島',
  '一關站': '一ノ関',
  '會津若松站': '会津若松',
  '群馬太田站': '太田',
  '戶田站': '戸田',
  '松戶站': '松戸',
  '印旛日本醫大站': '印旛日本医大',
  '袖浦站': '袖ケ浦',
  '京站': '東京',
  '京山手線大塚站': '大塚',
  '京赤羽站': '赤羽',
  '久留米站': '東久留米',
  '橫濱新子安站': '新子安',
  '富士山三島站': '三島',
  '富士山沼津站': '沼津',
  '丸之內站': '丸の内',
  '名鐵知立站': '知立',
  '大阪鶴橋站': '鶴橋',
  '帶廣站': '帯広',
  '磐城站': 'いわき',
  '三鄉中央站': '三郷中央',
  '成田機場站': '成田空港',
  '線木場站': '木場',
  '京鶯谷站': '鶯谷',
  '京上野田原町站': '田原町',
  '上野田原町站': '田原町',
  '京大塚站': '大塚',
  '京品川旗之台站': '旗の台',
  '橫濱鶴見站': '鶴見',
  '二俁川站': '二俣川',
  '彥根站': '彦根',
  '大阪門真市站': '門真市',
  '大阪堺站': '堺',
  '吳站': '呉',
  '鐵久留米站': '西鉄久留米',
  '中央站': '千葉中央',
  '御茶之水站': '御茶ノ水',
  '穴守稻荷站': '穴守稲荷',
  '綾瀨站': '綾瀬',
  '巢鴨站': '巣鴨',
  '小傳馬町站': '小伝馬町',
  '兩國站': '両国',
  '上站': '北上',
  '埼玉新都心站': 'さいたま新都心',
  '千葉新鎌谷站': '新鎌ヶ谷',
  '京三之輪站': '三ノ輪',
  '線王子站': '王子',
  '京町田站': '町田',
  '京八王子站': '八王子',
  '茅之崎站': '茅ヶ崎',
  '茅崎站': '茅ヶ崎',
  '水戶站': '水戸',
  '群馬伊勢崎站': '伊勢崎',
  '京昭島站': '昭島',
  '京王線橋本站': '橋本',
  '橫濱線淵野邊站': '淵野辺',
  '富士山大月站': '大月',
  '靜岡清水站': '清水',
  '奈良王寺站': '王寺',
  '大阪阪急十三站': '十三',
  '大阪淀屋橋站': '淀屋橋',
  '神戶站': '神戸',
  '德島站': '徳島',
  '京立川站': '立川',
  '鎌倉藤澤站': '藤沢',
  '名站': '名古屋'
};

function toJaPrefecture(pref = '') {
  return pref.replace(/縣$/, '県').replace(/廣島/, '広島').replace(/沖繩/, '沖縄').replace(/靜岡/, '静岡').replace(/鹿兒島/, '鹿児島').replace(/愛媛/, '愛媛').replace(/德島/, '徳島').replace(/福島/, '福島').replace(/山口/, '山口').replace(/岡山/, '岡山').replace(/島根/, '島根').replace(/鳥取/, '鳥取').replace(/兵庫/, '兵庫').replace(/滋賀/, '滋賀').replace(/三重/, '三重').replace(/愛知/, '愛知').replace(/岐阜/, '岐阜').replace(/長野/, '長野').replace(/山梨/, '山梨').replace(/新潟/, '新潟').replace(/福井/, '福井').replace(/石川/, '石川').replace(/富山/, '富山').replace(/神奈川/, '神奈川').replace(/千葉/, '千葉').replace(/埼玉/, '埼玉').replace(/群馬/, '群馬').replace(/栃木/, '栃木').replace(/茨城/, '茨城').replace(/宮城/, '宮城').replace(/岩手/, '岩手').replace(/青森/, '青森');
}

function toQueryKeyword(stName) {
  if (EXTRA_QUERY_ALIASES[stName]) return EXTRA_QUERY_ALIASES[stName];
  return stName
    .replace(/站$/, '')
    .replace(/^JR/, '')
    .replace(/臺/, '台')
    .replace(/廣/, '広')
    .replace(/濱/, '浜')
    .replace(/櫻/, '桜')
    .replace(/澤/, '沢')
    .replace(/關/, '関')
    .replace(/樂/, '楽')
    .replace(/條/, '条')
    .replace(/島/, '島')
    .replace(/鐵/, '鉄')
    .replace(/龜/, '亀')
    .replace(/邊/, '辺')
    .replace(/學/, '学')
    .replace(/驛/, '駅')
    .replace(/國/, '国')
    .replace(/榮/, '栄')
    .replace(/豐/, '豊')
    .replace(/靜/, '静')
    .replace(/鹽/, '塩')
    .replace(/寶/, '宝')
    .replace(/總/, '総')
    .replace(/縣/, '県')
    .replace(/龍/, '竜')
    .replace(/鶴/, '鶴')
    .replace(/藏/, '蔵')
    .replace(/橫/, '横')
    .replace(/淺/, '浅')
    .replace(/澀/, '渋')
    .trim();
}

async function queryHeartRails(nameQuery, jaPref) {
  try {
    const url = `https://express.heartrails.com/api/json?method=getStations&name=${encodeURIComponent(nameQuery)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const json = await res.json();
    const list = json?.response?.station;
    if (!Array.isArray(list) || list.length === 0) return null;

    // Prefer exact prefecture match
    const prefFiltered = jaPref ? list.filter(item => item.prefecture === jaPref) : list;
    const picked = prefFiltered[0] || list[0];
    if (picked && typeof picked.y === 'number' && typeof picked.x === 'number') {
      return {
        lat: Number(picked.y.toFixed(6)),
        lng: Number(picked.x.toFixed(6)),
        line: picked.line || '',
        source: 'heartrails_railway'
      };
    }
  } catch {
    // Ignore timeout/network error
  }
  return null;
}

async function queryPhoton(nameQuery, st) {
  try {
    const q = `${nameQuery} 駅 ${toJaPrefecture(st.prefecture || '')}`.trim();
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=3&lat=${st.lat}&lon=${st.lng}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const json = await res.json();
    const features = json?.features || [];
    for (const f of features) {
      const [lng, lat] = f.geometry?.coordinates || [];
      if (typeof lat === 'number' && typeof lng === 'number') {
        const d = calculateDistance(st.lat, st.lng, lat, lng);
        if (d < 5000) {
          return {
            lat: Number(lat.toFixed(6)),
            lng: Number(lng.toFixed(6)),
            line: st.line || '',
            source: 'osm_photon_station'
          };
        }
      }
    }
  } catch {
    // Ignore
  }
  return null;
}

async function main() {
  const smPath = path.resolve('src/data/station_master.json');
  const outPath = path.resolve('src/data/station_coords_master.json');
  const existing = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, 'utf8')) : {};
  const sm = JSON.parse(fs.readFileSync(smPath, 'utf8'));

  const results = { ...existing };
  let heartrailsCount = 0;
  let photonCount = 0;
  const unresolved = [];

  // Deduplicate normalized names
  const todo = new Map();
  for (const st of sm) {
    const normName = normalizeStationName(st.name);
    if (isInvalidStationName(normName)) continue;
    if (PRECISE_STATION_COORDS[normName]) continue;
    if (!todo.has(normName)) todo.set(normName, { ...st, name: normName });
  }

  console.log(`🔍 待校準車站總數: ${todo.size} 站...`);

  for (const [stName, st] of todo.entries()) {
    if (results[stName] && results[stName].lat && results[stName].lng) continue;
    const kw = toQueryKeyword(stName);
    const jaPref = toJaPrefecture(st.prefecture || '');
    let found = await queryHeartRails(kw, jaPref);

    // Check reasonable distance (< 5000m) from current station anchor to prevent wrong-prefecture hits
    if (found && st.lat && st.lng) {
      const dist = calculateDistance(st.lat, st.lng, found.lat, found.lng);
      if (dist > 5000) {
        found = null;
      }
    }

    if (found) {
      heartrailsCount++;
    } else {
      found = await queryPhoton(kw, st);
      if (found) photonCount++;
    }

    if (found) {
      results[stName] = {
        lat: found.lat,
        lng: found.lng,
        prefecture: st.prefecture,
        region: st.region,
        line: found.line || st.line || 'JR / 私鐵',
        source: found.source
      };
    } else {
      unresolved.push(`${stName} (${st.prefecture})`);
    }

    await new Promise(r => setTimeout(r, 80));
  }

  fs.writeFileSync(outPath, JSON.stringify(results, null, 2), 'utf8');
  console.log(`✅ 校準完成！HeartRails: ${heartrailsCount}, Photon: ${photonCount}, 未解析: ${unresolved.length}`);
  if (unresolved.length > 0) {
    console.log('⚠️ 未解析清單:', unresolved);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
