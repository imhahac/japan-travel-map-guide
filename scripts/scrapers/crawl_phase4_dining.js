/**
 * Phase 4 實測驗證通過之官方人氣連鎖美食爬蟲：
 * 1. AFURI（柚子鹽拉麵） - https://afuri.com/findus/
 * 2. 敘敘苑（燒肉）       - https://www.jojoen.co.jp/shopsearch/?no=tab1
 * 3. どうとんぼり神座（拉麵）- https://kamukura.co.jp/category/shop/...
 *
 * 所有門市皆取自官方公開頁面真實地址，並經國土地理院 (GSI) 官方地理編碼驗證經緯度。
 */

import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import * as cheerio from 'cheerio';
import { validateSpot } from '../core/validator.js';
import { normalizePrefecture, normalizeRegion } from '../../src/utils/search.js';

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

async function geocodeGSI(rawAddress) {
  if (!rawAddress) return null;
  const clean = rawAddress
    .replace(/^〒?\s*\d{3}[-－]\d{4}\s*/, '')
    .replace(/[\u3000\s]+/g, ' ')
    .trim();

  // Try full cleaned address, then strip building/floor suffix
  const candidates = [
    clean,
    clean.split(/\s+/)[0],
    clean.replace(/[0-9A-Za-z０-９]+F.*$/i, '').replace(/地下.*$/, '').trim()
  ].filter((c, i, arr) => c && c.length >= 5 && arr.indexOf(c) === i);

  for (const q of candidates) {
    try {
      const url = `https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(q)}`;
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(6000)
      });
      if (!res.ok) continue;
      const list = await res.json();
      if (Array.isArray(list) && list.length > 0 && list[0].geometry?.coordinates) {
        const [lng, lat] = list[0].geometry.coordinates;
        if (lat >= 24 && lat <= 46 && lng >= 122 && lng <= 146) {
          return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
        }
      }
    } catch {
      // retry next candidate
    }
  }
  return null;
}

function buildSpot({ id, brand, subcategory, name, nameJa, address, phone, bookingUrl, tags, notes, lat, lng }) {
  const pref = normalizePrefecture('', address, name, lat, lng);
  const reg = normalizeRegion('', pref);
  return {
    id,
    category: '美食餐廳',
    subcategory,
    brand,
    name,
    nameJa: nameJa || name,
    region: reg,
    prefecture: pref,
    nearestStation: '鄰近車站',
    stationLine: '',
    stationAccess: '步行可達',
    walkMinutes: 5,
    address,
    coordinates: `${lat}, ${lng}`,
    lat,
    lng,
    phone: phone || '',
    bookingUrl: bookingUrl || '',
    googleMapUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${nameJa || name} ${address}`)}`,
    imageUrl: '',
    tags,
    notes
  };
}

async function crawlAfuri() {
  console.log('\n🍜 [AFURI] 爬取官網門市清單 (https://afuri.com/findus/)...');
  const html = await (await fetch('https://afuri.com/findus/', { headers: { 'User-Agent': USER_AGENT } })).text();
  const $ = cheerio.load(html);

  const options = [...html.matchAll(/<option\s+value="#([a-z0-9_-]+)"[^>]*>([^<]+)<\/option>/gi)]
    .map((m) => ({ anchor: m[1], label: m[2].trim() }))
    .filter((o) => !/portland|lisbon|hong kong|singapore/i.test(o.label));

  const spots = [];
  for (const opt of options) {
    const el = $(`#${opt.anchor}`);
    if (!el.length) continue;
    const blockText = el.parent().text().replace(/\s+/g, ' ').trim();
    const addrMatch = blockText.match(/(?:東京都|神奈川県|北海道|大阪府|京都府|愛知県|福岡県|千葉県|埼玉県)[^\n]{5,60}?(?=\s*TEL|\s*1[0-9]:|$)/i);
    if (!addrMatch) continue;
    const address = addrMatch[0].trim();
    const phone = blockText.match(/0\d{1,4}[-－−‐ー–—]\d{1,4}[-－−‐ー–—]\d{3,4}/)?.[0] || '';
    const jpName = opt.label.split('/')[0].trim();

    const coords = await geocodeGSI(address);
    if (!coords) continue;

    const spot = buildSpot({
      id: `dining-afuri-${opt.anchor}`,
      brand: 'AFURI',
      subcategory: '拉麵',
      name: `AFURI ${jpName}`,
      nameJa: `AFURI ${jpName}`,
      address,
      phone,
      bookingUrl: `https://afuri.com/findus/#${opt.anchor}`,
      tags: ['柚子鹽拉麵', '淡麗系拉麵', '排隊名店'],
      notes: 'AFURI 官方門市，招牌柚子鹽拉麵與炙燒叉燒。',
      ...coords
    });
    if (validateSpot(spot).isValid) {
      spots.push(spot);
    }
  }
  console.log(`✅ [AFURI] 有效通過驗證: ${spots.length} 間`);
  return spots;
}

async function crawlJojoen() {
  console.log('\n🥩 [敘敘苑] 爬取官網門市清單 (https://www.jojoen.co.jp/shopsearch/?no=tab1)...');
  const html = await (await fetch('https://www.jojoen.co.jp/shopsearch/?no=tab1', { headers: { 'User-Agent': USER_AGENT } })).text();
  const $ = cheerio.load(html);

  const rawItems = [];
  const seen = new Set();
  $('a[href*="/shop/"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const name = $(el).text().trim();
    if (!name || name.length > 40 || seen.has(href)) return;
    if (!/\/shop\/(jojoen|yugentei|sansantei)\//i.test(href)) return;
    seen.add(href);

    const container = $(el).closest('li, tr, div, section');
    const txt = container.text().replace(/\s+/g, ' ').trim();
    const addrMatch = txt.match(/(?:〒\d{3}-\d{4}\s*)?(?:東京都|大阪府|京都府|北海道|神奈川県|埼玉県|千葉県|愛知県|兵庫県|福岡県|広島県|宮城県|石川県|沖縄県)[^\n]{4,55}/);
    const address = addrMatch ? addrMatch[0].replace(/TEL.*$/i, '').replace(/営業時間.*$/, '').trim() : '';
    const phone = txt.match(/0\d{1,4}[-－−‐ー–—]\d{1,4}[-－−‐ー–—]\d{3,4}/)?.[0] || '';
    const fullUrl = href.startsWith('http') ? href : `https://www.jojoen.co.jp${href.startsWith('/') ? '' : '/'}${href}`;
    rawItems.push({ href, name, address, phone, fullUrl });
  });

  const spots = [];
  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i];
    let address = item.address;
    let phone = item.phone;

    // Fetch store detail page only if list page lacked address
    if (!address) {
      try {
        const dHtml = await (await fetch(item.fullUrl, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(6000) })).text();
        const dTxt = cheerio.load(dHtml)('body').text().replace(/\s+/g, ' ');
        const m = dTxt.match(/(?:〒\d{3}-\d{4}\s*)?(?:東京都|大阪府|京都府|北海道|神奈川県|埼玉県|千葉県|愛知県|兵庫県|福岡県|広島県|宮城県|石川県|沖縄県)[^\n]{5,55}/);
        if (m) address = m[0].replace(/TEL.*$/i, '').replace(/アクセス.*$/, '').replace(/営業時間.*$/, '').trim();
        if (!phone) phone = dTxt.match(/0\d{1,4}[-－−‐ー–—]\d{1,4}[-－−‐ー–—]\d{3,4}/)?.[0] || '';
      } catch {
        // skip
      }
    }
    if (!address) continue;

    const coords = await geocodeGSI(address);
    if (!coords) continue;

    const slug = item.href.replace(/[^a-z0-9]/gi, '-').replace(/^-+|-+$/g, '').slice(-32) || String(i);
    const spot = buildSpot({
      id: `dining-jojoen-${slug}`,
      brand: '敘敘苑',
      subcategory: '燒肉',
      name: item.name.startsWith('叙々苑') || item.name.startsWith('游玄亭') ? item.name : `敘敘苑 ${item.name}`,
      nameJa: item.name.startsWith('叙々苑') || item.name.startsWith('游玄亭') ? item.name : `叙々苑 ${item.name}`,
      address,
      phone,
      bookingUrl: item.fullUrl,
      tags: ['高級燒肉', '午間套餐', '可預約'],
      notes: '日本知名高級燒肉連鎖敘敘苑官方門市。',
      ...coords
    });
    if (validateSpot(spot).isValid) {
      spots.push(spot);
    }
  }
  console.log(`✅ [敘敘苑] 有效通過驗證: ${spots.length} 間`);
  return spots;
}

async function crawlKamukura() {
  console.log('\n🍜 [神座拉麵] 爬取官網各縣市門市清單 (https://kamukura.co.jp/shop/)...');
  const indexHtml = await (await fetch('https://kamukura.co.jp/shop/', { headers: { 'User-Agent': USER_AGENT } })).text();
  const $idx = cheerio.load(indexHtml);
  const prefUrls = [...new Set(
    $idx('a[href*="/category/shop/"]')
      .map((_, el) => $idx(el).attr('href'))
      .get()
      .filter((h) => h && /\/category\/shop\/[a-z]+\/[a-z]+\/?$/i.test(h))
  )];

  const spots = [];
  const seenUrls = new Set();

  for (const pUrl of prefUrls) {
    try {
      const pHtml = await (await fetch(pUrl, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(8000) })).text();
      const $p = cheerio.load(pHtml);
      const cards = [];

      $p('article, .shop-list li, .p-shop-list__item, a[href*="/shop/"]').each((_, el) => {
        const linkEl = $p(el).is('a') ? $p(el) : $p(el).find('a[href*="/shop/"]').first();
        const href = linkEl.attr('href') || '';
        if (!href || seenUrls.has(href) || href.includes('/category/')) return;
        const txt = $p(el).text().replace(/\s+/g, ' ').trim();
        const addrMatch = txt.match(/〒\d{3}-\d{4}\s*(?:東京都|大阪府|京都府|北海道|神奈川県|埼玉県|千葉県|愛知県|兵庫県|奈良県|和歌山県|滋賀県|茨城県|福岡県)[^\n]{4,55}/);
        if (!addrMatch) return;
        const title = ($p(el).find('h2, h3, h4, .title').first().text().trim() || linkEl.text().trim()).split('〒')[0].trim();
        if (!title || title.length > 50) return;

        seenUrls.add(href);
        cards.push({
          href,
          title,
          address: addrMatch[0].replace(/TEL.*$/i, '').replace(/営業時間.*$/, '').trim(),
          phone: txt.match(/0\d{1,4}[-－−‐ー–—]\d{1,4}[-－−‐ー–—]\d{3,4}/)?.[0] || ''
        });
      });

      for (const c of cards) {
        const coords = await geocodeGSI(c.address);
        if (!coords) continue;
        const slug = c.href.replace(/https?:\/\/[^/]+/, '').replace(/[^a-z0-9]/gi, '-').replace(/^-+|-+$/g, '').slice(-32);
        const spot = buildSpot({
          id: `dining-kamukura-${slug}`,
          brand: '神座拉麵',
          subcategory: '拉麵',
          name: c.title.includes('神座') ? c.title : `どうとんぼり神座 ${c.title}`,
          nameJa: c.title.includes('神座') ? c.title : `どうとんぼり神座 ${c.title}`,
          address: c.address,
          phone: c.phone,
          bookingUrl: c.href,
          tags: ['白菜拉麵', '關西人氣拉麵', 'おいしいラーメン'],
          notes: '大阪道頓堀發源人氣拉麵「どうとんぼり神座」官方門市。',
          ...coords
        });
        if (validateSpot(spot).isValid) {
          spots.push(spot);
        }
      }
    } catch {
      // continue next prefecture
    }
  }

  console.log(`✅ [神座拉麵] 有效通過驗證: ${spots.length} 間`);
  return spots;
}

async function run() {
  const outDir = path.resolve('src/data');
  const onlyArg = process.argv.find((a) => a.startsWith('--only='))?.split('=')[1];

  const afuri = !onlyArg || onlyArg === 'afuri' ? await crawlAfuri() : [];
  const jojoen = !onlyArg || onlyArg === 'jojoen' ? await crawlJojoen() : [];
  const kamukura = !onlyArg || onlyArg === 'kamukura' ? await crawlKamukura() : [];

  if (afuri.length > 0) {
    fs.writeFileSync(path.join(outDir, 'afuri_seed.json'), JSON.stringify(afuri, null, 2), 'utf8');
  }
  if (jojoen.length > 0) {
    fs.writeFileSync(path.join(outDir, 'jojoen_seed.json'), JSON.stringify(jojoen, null, 2), 'utf8');
  }
  if (kamukura.length > 0) {
    fs.writeFileSync(path.join(outDir, 'kamukura_seed.json'), JSON.stringify(kamukura, null, 2), 'utf8');
  }

  console.log('\n🎉 Phase 4 實測官方爬蟲完成:', {
    afuri: afuri.length,
    jojoen: jojoen.length,
    kamukura: kamukura.length
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch(console.error);
}
