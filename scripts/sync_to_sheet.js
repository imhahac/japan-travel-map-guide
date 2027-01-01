/**
 * =========================================================================
 * Google Sheet 資料同步腳本 (Google Sheet Sync CLI)
 * =========================================================================
 * 支援將東橫 INN、APA 飯店、購物藥妝、美食餐廳、便利商店等種子資料
 * 透過 Google Apps Script (GAS) Webhook 批次同步至 Google 試算表對應分頁。
 * 
 * 使用方式：
 *   node scripts/sync_to_sheet.js [--target=all|dining|shopping|apa|toyoko|convenience]
 *   node scripts/sync_to_sheet.js <GAS_WEBHOOK_URL> [--target=all]
 */

import fs from 'fs';
import { pathToFileURL } from 'url';
import path from 'path';
import {
  OSM_CACHE_PATH,
  PLACE_ID_CACHE_PATH,
  readJsonCacheSafe,
  extractHoursFromLegacyNotes,
  mergeSpotEnrichments
} from './core/enrichment_merger.js';
import { validateSpotsBatch } from './core/validator.js';

const args = process.argv.slice(2);
const nonFlagArgs = args.filter(a => !a.startsWith('--'));
const flags = Object.fromEntries(
  args.filter(a => a.startsWith('--')).map(a => {
    const [k, v] = a.slice(2).split('=');
    return [k, v === undefined ? true : v];
  })
);

const GAS_WEBHOOK_URL = nonFlagArgs[0] || process.env.GAS_WEBHOOK_URL || '';
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || '';
const target = flags.target || 'all';
const customFile = flags.file;
const customSheet = flags.sheet || '飯店';
const customBatchSize = parseInt(flags['batch-size'] || flags.batchSize || '80', 10);

const TARGET_CONFIGS = {
  apa: [
    { file: 'src/data/apa_seed.json', sheetName: '飯店', label: 'APA 飯店' }
  ],
  toyoko: [
    { file: 'src/data/toyoko_seed.json', sheetName: '飯店', label: '東橫 INN' }
  ],
  hotel: [
    { file: 'src/data/toyoko_seed.json', sheetName: '飯店', label: '東橫 INN' },
    { file: 'src/data/apa_seed.json', sheetName: '飯店', label: 'APA 飯店' },
    { file: 'src/data/superhotel_seed.json', sheetName: '飯店', label: 'Super Hotel' },
    { file: 'src/data/dormyinn_seed.json', sheetName: '飯店', label: 'Dormy Inn / 御宿野乃' }
  ],
  superhotel: [
    { file: 'src/data/superhotel_seed.json', sheetName: '飯店', label: 'Super Hotel' }
  ],
  dormyinn: [
    { file: 'src/data/dormyinn_seed.json', sheetName: '飯店', label: 'Dormy Inn / 御宿野乃' }
  ],
  uniqlo: [
    { file: 'src/data/uniqlo_seed.json', sheetName: '購物藥妝', label: 'UNIQLO 優衣庫 (788門市)' }
  ],
  muji: [
    { file: 'src/data/muji_seed.json', sheetName: '購物藥妝', label: '無印良品 MUJI (767門市)' }
  ],
  '3coins': [
    { file: 'src/data/3coins_seed.json', sheetName: '購物藥妝', label: '3COINS (394門市)' }
  ],
  loft: [
    { file: 'src/data/loft_seed.json', sheetName: '購物藥妝', label: 'LOFT 生活雜貨 (193門市)' }
  ],
  daiso: [
    { file: 'src/data/daiso_seed.json', sheetName: '購物藥妝', label: '大創百貨 DAISO (3,661門市)' }
  ],
  taxfree_chains: [
    { file: 'src/data/taxfree_shopping_seed.json', sheetName: '購物藥妝', label: '免稅名店・Outlet・運動鞋履 (708門市)' }
  ],
  alpen: [
    { file: 'src/data/alpen_seed.json', sheetName: '購物藥妝', label: 'Alpen 運動用品集團 (Sports DEPO / GOLF5 431門市)' }
  ],
  shopping: [
    { file: 'src/data/shopping_seed.json', sheetName: '購物藥妝', label: '購物藥妝基礎 (Bic Camera/唐吉訶德/松本清)' },
    { file: 'src/data/uniqlo_seed.json', sheetName: '購物藥妝', label: 'UNIQLO 優衣庫 (788門市)' },
    { file: 'src/data/muji_seed.json', sheetName: '購物藥妝', label: '無印良品 MUJI (767門市)' },
    { file: 'src/data/3coins_seed.json', sheetName: '購物藥妝', label: '3COINS (394門市)' },
    { file: 'src/data/loft_seed.json', sheetName: '購物藥妝', label: 'LOFT 生活雜貨 (193門市)' },
    { file: 'src/data/daiso_seed.json', sheetName: '購物藥妝', label: '大創百貨 DAISO (3,661門市)' },
    { file: 'src/data/taxfree_shopping_seed.json', sheetName: '購物藥妝', label: '免稅名店・Outlet・運動鞋履 (708門市)' },
    { file: 'src/data/alpen_seed.json', sheetName: '購物藥妝', label: 'Alpen 運動用品集團 (Sports DEPO / GOLF5 431門市)' }
  ],
  matsufuji: [
    { file: 'src/data/matsufuji_seed.json', sheetName: '美食餐廳', label: '六厘舎 / 舎鈴 (84門市)' }
  ],
  syabuyo: [
    { file: 'src/data/syabuyo_seed.json', sheetName: '美食餐廳', label: 'しゃぶ葉 (342門市)' }
  ],
  wendys: [
    { file: 'src/data/wendys_seed.json', sheetName: '美食餐廳', label: 'Wendy\'s First Kitchen (77門市)' }
  ],
  negishi: [
    { file: 'src/data/negishi_seed.json', sheetName: '美食餐廳', label: 'ねぎし (52門市)' }
  ],
  afuri: [
    { file: 'src/data/afuri_seed.json', sheetName: '美食餐廳', label: 'AFURI 阿夫利拉麵 (16門市)' }
  ],
  jojoen: [
    { file: 'src/data/jojoen_seed.json', sheetName: '美食餐廳', label: '敘敘苑 燒肉 (68門市)' }
  ],
  kamukura: [
    { file: 'src/data/kamukura_seed.json', sheetName: '美食餐廳', label: '神座拉麵 (128門市)' }
  ],
  bluebottle: [
    { file: 'src/data/bluebottle_seed.json', sheetName: '美食餐廳', label: '藍瓶咖啡 Blue Bottle' }
  ],
  tenya: [
    { file: 'src/data/tenya_seed.json', sheetName: '美食餐廳', label: '天丼てんや (Tenya)' }
  ],
  nakau: [
    { file: 'src/data/nakau_seed.json', sheetName: '美食餐廳', label: 'なか卯 (Nakau)' }
  ],
  yoshinoya: [
    { file: 'src/data/yoshinoya_seed.json', sheetName: '美食餐廳', label: '吉野家 (Yoshinoya 官方直營 1,284門市)' }
  ],
  hanamaru: [
    { file: 'src/data/hanamaru_seed.json', sheetName: '美食餐廳', label: 'はなまるうどん (花丸烏龍麵)' }
  ],
  marugame: [
    { file: 'src/data/marugame_seed.json', sheetName: '美食餐廳', label: '丸亀製麺 (丸龜製麵)' }
  ],
  michelin: [
    { file: 'src/data/michelin_seed.json', sheetName: '米其林餐廳', label: '米其林餐廳 (日本全區)' }
  ],
  tabelog: [
    { file: 'src/data/tabelog_seed.json', sheetName: 'Tabelog名店', label: 'Tabelog 名店 (Award + 百名店)' }
  ],
  new_brands: [
    { file: 'src/data/muji_seed.json', sheetName: '購物藥妝', label: '無印良品 MUJI (767門市)' },
    { file: 'src/data/3coins_seed.json', sheetName: '購物藥妝', label: '3COINS (394門市)' },
    { file: 'src/data/loft_seed.json', sheetName: '購物藥妝', label: 'LOFT 生活雜貨 (193門市)' },
    { file: 'src/data/daiso_seed.json', sheetName: '購物藥妝', label: '大創百貨 DAISO (3,661門市)' }
  ],
  new_dining: [
    { file: 'src/data/matsufuji_seed.json', sheetName: '美食餐廳', label: '六厘舎 / 舎鈴 (84門市)' },
    { file: 'src/data/syabuyo_seed.json', sheetName: '美食餐廳', label: 'しゃぶ葉 (342門市)' },
    { file: 'src/data/wendys_seed.json', sheetName: '美食餐廳', label: 'Wendy\'s First Kitchen (77門市)' },
    { file: 'src/data/negishi_seed.json', sheetName: '美食餐廳', label: 'ねぎし (52門市)' }
  ],
  dining: [
    { file: 'src/data/dining_seed.json', sheetName: '美食餐廳', label: '美食餐廳 (全國連鎖名店 8,000+門市)' },
    { file: 'src/data/matsufuji_seed.json', sheetName: '美食餐廳', label: '六厘舎 / 舎鈴 (84門市)' },
    { file: 'src/data/syabuyo_seed.json', sheetName: '美食餐廳', label: 'しゃぶ葉 (342門市)' },
    { file: 'src/data/wendys_seed.json', sheetName: '美食餐廳', label: 'Wendy\'s First Kitchen (75門市)' },
    { file: 'src/data/negishi_seed.json', sheetName: '美食餐廳', label: 'ねぎし (52門市)' },
    { file: 'src/data/afuri_seed.json', sheetName: '美食餐廳', label: 'AFURI 阿夫利拉麵 (16門市)' },
    { file: 'src/data/jojoen_seed.json', sheetName: '美食餐廳', label: '敘敘苑 燒肉 (69門市)' },
    { file: 'src/data/kamukura_seed.json', sheetName: '美食餐廳', label: '神座拉麵 (128門市)' },
    { file: 'src/data/bluebottle_seed.json', sheetName: '美食餐廳', label: '藍瓶咖啡 Blue Bottle' },
    { file: 'src/data/tenya_seed.json', sheetName: '美食餐廳', label: '天丼てんや (Tenya)' },
    { file: 'src/data/nakau_seed.json', sheetName: '美食餐廳', label: 'なか卯 (Nakau)' },
    { file: 'src/data/yoshinoya_seed.json', sheetName: '美食餐廳', label: '吉野家 (Yoshinoya 官方直營 1,284門市)' },
    { file: 'src/data/hanamaru_seed.json', sheetName: '美食餐廳', label: 'はなまるうどん (花丸烏龍麵)' },
    { file: 'src/data/marugame_seed.json', sheetName: '美食餐廳', label: '丸亀製麺 (丸龜製麵)' }
  ],
  '7eleven': [
    { file: 'src/data/7eleven_seed.json', sheetName: '便利商店', label: '7-Eleven 車站生活圈 (2,438門市)' }
  ],
  convenience: [
    { file: 'src/data/convenience_seed.json', sheetName: '便利商店', label: '便利商店 (FamilyMart/Lawson)' },
    { file: 'src/data/7eleven_seed.json', sheetName: '便利商店', label: '7-Eleven 車站生活圈 (2,438門市)' }
  ],
  all: [
    { file: 'src/data/toyoko_seed.json', sheetName: '飯店', label: '東橫 INN' },
    { file: 'src/data/apa_seed.json', sheetName: '飯店', label: 'APA 飯店' },
    { file: 'src/data/superhotel_seed.json', sheetName: '飯店', label: 'Super Hotel' },
    { file: 'src/data/dormyinn_seed.json', sheetName: '飯店', label: 'Dormy Inn / 御宿野乃' },
    { file: 'src/data/shopping_seed.json', sheetName: '購物藥妝', label: '購物藥妝基礎 (Bic Camera/唐吉訶德/松本清)' },
    { file: 'src/data/uniqlo_seed.json', sheetName: '購物藥妝', label: 'UNIQLO 優衣庫 (788門市)' },
    { file: 'src/data/muji_seed.json', sheetName: '購物藥妝', label: '無印良品 MUJI (767門市)' },
    { file: 'src/data/3coins_seed.json', sheetName: '購物藥妝', label: '3COINS (394門市)' },
    { file: 'src/data/loft_seed.json', sheetName: '購物藥妝', label: 'LOFT 生活雜貨 (193門市)' },
    { file: 'src/data/daiso_seed.json', sheetName: '購物藥妝', label: '大創百貨 DAISO (3,661門市)' },
    { file: 'src/data/taxfree_shopping_seed.json', sheetName: '購物藥妝', label: '免稅名店・Outlet・運動鞋履 (708門市)' },
    { file: 'src/data/alpen_seed.json', sheetName: '購物藥妝', label: 'Alpen 運動用品集團 (Sports DEPO / GOLF5 431門市)' },
    { file: 'src/data/dining_seed.json', sheetName: '美食餐廳', label: '美食餐廳 (全國連鎖名店)' },
    { file: 'src/data/matsufuji_seed.json', sheetName: '美食餐廳', label: '六厘舎 / 舎鈴 (84門市)' },
    { file: 'src/data/syabuyo_seed.json', sheetName: '美食餐廳', label: 'しゃぶ葉 (342門市)' },
    { file: 'src/data/wendys_seed.json', sheetName: '美食餐廳', label: 'Wendy\'s First Kitchen (75門市)' },
    { file: 'src/data/negishi_seed.json', sheetName: '美食餐廳', label: 'ねぎし (52門市)' },
    { file: 'src/data/afuri_seed.json', sheetName: '美食餐廳', label: 'AFURI 阿夫利拉麵 (16門市)' },
    { file: 'src/data/jojoen_seed.json', sheetName: '美食餐廳', label: '敘敘苑 燒肉 (69門市)' },
    { file: 'src/data/kamukura_seed.json', sheetName: '美食餐廳', label: '神座拉麵 (128門市)' },
    { file: 'src/data/bluebottle_seed.json', sheetName: '美食餐廳', label: '藍瓶咖啡 Blue Bottle' },
    { file: 'src/data/tenya_seed.json', sheetName: '美食餐廳', label: '天丼てんや (Tenya)' },
    { file: 'src/data/nakau_seed.json', sheetName: '美食餐廳', label: 'なか卯 (Nakau)' },
    { file: 'src/data/yoshinoya_seed.json', sheetName: '美食餐廳', label: '吉野家 (Yoshinoya 官方直營 1,284門市)' },
    { file: 'src/data/hanamaru_seed.json', sheetName: '美食餐廳', label: 'はなまるうどん (花丸烏龍麵)' },
    { file: 'src/data/marugame_seed.json', sheetName: '美食餐廳', label: '丸亀製麺 (丸龜製麵)' },
    { file: 'src/data/michelin_seed.json', sheetName: '米其林餐廳', label: '米其林餐廳 (日本全區)' },
    { file: 'src/data/tabelog_seed.json', sheetName: 'Tabelog名店', label: 'Tabelog 名店 (Award + 百名店)' },
    { file: 'src/data/convenience_seed.json', sheetName: '便利商店', label: '便利商店 (FamilyMart/Lawson)' },
    { file: 'src/data/7eleven_seed.json', sheetName: '便利商店', label: '7-Eleven 車站生活圈 (2,438門市)' }
  ]
};

async function syncDataset(filePath, sheetName, label, webhookUrl = GAS_WEBHOOK_URL) {
  const fullPath = path.resolve(filePath);
  if (!fs.existsSync(fullPath)) {
    console.warn(`⚠️ 找不到檔案 ${filePath}，跳過 [${label}] 同步。`);
    return { success: false, count: 0 };
  }

  const rawSpots = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  const osmCache = readJsonCacheSafe(OSM_CACHE_PATH, {});
  const placeIdCache = readJsonCacheSafe(PLACE_ID_CACHE_PATH, {});
  const JP_ADDR_RE = /(〒?\s*\d{3}[-－]?\d{4}|北海道|青森県|岩手県|宮城県|秋田県|山形県|福島県|茨城県|栃木県|群馬県|埼玉県|千葉県|東京都|神奈川県|新潟県|富山県|石川県|福井県|山梨県|長野県|岐阜県|静岡県|愛知県|三重県|滋賀県|京都府|大阪府|兵庫県|奈良県|和歌山県|鳥取県|島根県|岡山県|広島県|山口県|徳島県|香川県|愛媛県|高知県|福岡県|佐賀県|長崎県|熊本県|大分県|宮崎県|鹿児島県|沖縄県)/;
  const OVERSEAS_ADDR_RE = /(上海市?|蘇州市?|苏州市?|杭州市?|無錫市?|无锡市?|嘉興市?|嘉兴市?|常熟市?|南通市|廣州市?|广州市?|北京市?|深圳市?|香港|台灣|台湾|新加坡|铺位|万象汇)/;
  const spots = rawSpots
    .filter((sp) => {
      const addr = String(sp.address || sp.Address || '');
      return JP_ADDR_RE.test(addr) || !OVERSEAS_ADDR_RE.test(addr);
    })
    .map((sp) => {
      const withLegacy = !sp.openingHours && !sp.hours
        ? { ...sp, openingHours: extractHoursFromLegacyNotes(sp.notes, sp.tags) }
        : sp;
      const merged = mergeSpotEnrichments(withLegacy, osmCache, placeIdCache);
      // Policy A+: 同步至 Google Sheet 亦清除第三方 CDN 熱連結圖片
      return { ...merged, imageUrl: '', images: [] };
    });
  const validation = validateSpotsBatch(spots);
  if (validation.invalidCount > 0) {
    const sample = validation.invalidItems[0];
    console.warn(`⚠️ [${label}] 跳過 ${validation.invalidCount} 筆未通過驗證資料（範例: ${sample?.item?.id}: ${sample?.errors?.join('; ')}）`);
  }
  const invalidSet = new Set(validation.invalidItems.map((x) => x.item));
  const safeSpots = spots.filter((sp) => !invalidSet.has(sp));
  console.log(`\n==================================================`);
  console.log(`📡 開始同步 [${label}] (共 ${safeSpots.length} 筆，通過驗證) 至 Google Sheet「${sheetName}」分頁...`);
  console.log(`==================================================`);

  const batchSize = Math.min(500, Math.max(1, Number.isInteger(customBatchSize) && customBatchSize > 0 ? customBatchSize : 80));
  let successCount = 0;
  let errorCount = 0;

  for (let i = 0; i < safeSpots.length; i += batchSize) {
    const chunk = safeSpots.slice(i, i + batchSize);
    const progress = `${i + 1} ~ ${Math.min(i + batchSize, safeSpots.length)} / ${safeSpots.length}`;

    let attempts = 0;
    let synced = false;

    while (attempts < 3 && !synced) {
      attempts++;
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 75000);
        let res;
        try {
          res = await fetch(webhookUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            },
            body: JSON.stringify({
              action: 'upsert',
              sheetName,
              secret: WEBHOOK_SECRET,
              rows: chunk
            }),
            signal: controller.signal
          });
        } finally {
          clearTimeout(timeout);
        }

        if (res.status === 401 || res.status === 403 || res.status === 400) {
          throw new Error(`FATAL_HTTP_${res.status}`);
        }

        const text = await res.text();
        let result;
        try {
          result = JSON.parse(text);
        } catch {
          throw new Error(`GAS 回傳非 JSON (HTTP ${res.status}): ${text.slice(0, 120)}`);
        }

        if (result.success) {
          successCount += chunk.length;
          console.log(`  ✅ [${progress}] 成功寫入 ${chunk.length} 筆 (累積成功: ${successCount})`);
          synced = true;
        } else {
          const errMsg = String(result.error || result.message || '');
          if (/Unauthorized|Forbidden/i.test(errMsg)) {
            throw new Error(`FATAL_GAS_AUTH: ${errMsg}`);
          }
          console.warn(`  ⚠️ [${progress}] GAS 回傳非成功 (重試 ${attempts}/3):`, errMsg || result);
          await new Promise(r => setTimeout(r, 2000 * attempts));
        }
      } catch (err) {
        if (String(err.message || '').startsWith('FATAL_')) {
          console.error(`  🛑 [${progress}] 驗證／權限錯誤不予重試: ${err.message}`);
          break;
        }
        console.warn(`  ⚠️ [${progress}] 傳輸異常 (${err.message})，重試中 (${attempts}/3)...`);
        await new Promise(r => setTimeout(r, 2000 * attempts));
      }
    }

    if (!synced) {
      errorCount += chunk.length;
      console.error(`  ❌ [${progress}] 批次推送失敗，跳過此批次`);
    }

    // 禮貌性延遲 500ms 避免 Google Apps Script 執行頻率限制
    await new Promise(r => setTimeout(r, 500));
  }

  return { success: errorCount === 0, count: successCount, total: spots.length };
}

export async function runSync(options = {}) {
  const chosenTarget = options.target || target;
  const webhookUrl = options.url || GAS_WEBHOOK_URL;
  if (!webhookUrl) {
    throw new Error('缺少 GAS_WEBHOOK_URL，請透過環境變數或 CLI 參數提供。');
  }

  console.log('=== Japan Travel Map Guide: Google Sheet 同步工具 ===');
  try {
    console.log(`目標端點: ${new URL(webhookUrl).hostname}`);
  } catch {
    console.log('目標端點: [configured]');
  }

  let tasks = [];
  if (customFile) {
    tasks.push({ file: customFile, sheetName: customSheet, label: path.basename(customFile) });
  } else if (TARGET_CONFIGS[chosenTarget]) {
    tasks = TARGET_CONFIGS[chosenTarget];
  } else {
    console.error(`未知 target: ${chosenTarget}。可選值: all, dining, shopping, apa, toyoko, convenience`);
    process.exit(1);
  }

  const results = [];
  for (const t of tasks) {
    const res = await syncDataset(t.file, t.sheetName, t.label, webhookUrl);
    results.push({ ...t, ...res });
  }

  console.log('\n==================================================');
  console.log('🎉 Google Sheet 同步作業執行完畢！總結報告：');
  results.forEach(r => {
    console.log(`  • ${r.label} -> 「${r.sheetName}」: 成功 ${r.count || 0} / ${r.total || 0} 筆`);
  });
  console.log('==================================================\n');
  const hasFailure = results.some((r) => !r.success);
  if (hasFailure) {
    process.exitCode = 1;
  }
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runSync().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
