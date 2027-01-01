/**
 * =========================================================================
 * 日本在地商店、旅館導覽地圖 - Google Sheet 雙向橋接程式 (GAS Webhook)
 * =========================================================================
 * 
 * 部署說明：
 * 1. 在您的 Google Sheet 中點選上方選單：「擴充功能 (Extensions)」 -> 「Apps Script」
 * 2. 清除原有程式碼，將本檔案全部內容複製貼上。
 * 3. 點選右上角「部署 (Deploy)」 -> 「新部署 (New deployment)」
 * 4. 點選左側齒輪選「網頁應用程式 (Web app)」：
 *    - 說明：Japan Map Webhook
 *    - 執行身分：我 (Me)
 *    - 誰可以存取：任何人 (Anyone)
 *    - 必設指令碼屬性 (Script Properties)：WEBHOOK_SECRET（Fail-Closed 驗證）
 * 5. 點擊「部署」，並複製產生的「網頁應用程式網址 (Web App URL)」。
 * 6. 將此網址設定至專案的環境變數 `GAS_WEBHOOK_URL` 即可！
 */

const ALLOWED_SHEETS = new Set(['飯店', '購物藥妝', '美食餐廳', '米其林餐廳', 'Tabelog名店', '便利商店', '待爬清單']);

const HEADERS = [
  'ID',
  'Category',
  'Brand',
  'Name',
  'NameJa',
  'Region',
  'Prefecture',
  'NearestStation',
  'StationAccess',
  'WalkMinutes',
  'Address',
  'Coordinates',
  'Phone',
  'BookingUrl',
  'GoogleMapUrl',
  'ImageUrl',
  'Tags',
  'Notes',
  'OpeningHours',
  'GooglePlaceId'
];

const QUEUE_HEADERS = [
  'URL',
  'Category',
  'Status',
  'CreatedAt',
  'ProcessedAt',
  'Notes'
];

function doGet(e) {
  const params = e ? e.parameter : {};
  const action = params.action || 'status';

  if (action === 'getQueue') {
    return jsonResponse({
      success: false,
      error: 'Method Not Allowed: use POST with action="getQueue" so secret is not exposed in URL'
    });
  }

  return jsonResponse({
    success: true,
    message: 'Japan Travel Map Guide Webhook is ready!'
  });
}

/**
 * 防止 Google Sheets 公式注入（Formula Injection）
 */
function sanitizeCellValue(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  const str = String(val);
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function sanitizeHttpCellUrl(val) {
  if (!val) return '';
  const str = String(val).trim();
  return /^https?:\/\//i.test(str) ? str : '';
}

function constantTimeEqual(a, b) {
  const left = String(a || '');
  const right = String(b || '');
  const maxLen = Math.max(left.length, right.length);
  let diff = left.length ^ right.length;
  for (let i = 0; i < maxLen; i++) {
    const c1 = i < left.length ? left.charCodeAt(i) : 0;
    const c2 = i < right.length ? right.charCodeAt(i) : 0;
    diff |= c1 ^ c2;
  }
  return diff === 0;
}

/**
 * 驗證 Webhook 共用密鑰（請在 Apps Script「專案設定 -> 指令碼屬性」新增 WEBHOOK_SECRET）
 */
function isAuthorizedSecret(providedSecret) {
  const expected = PropertiesService.getScriptProperties().getProperty('WEBHOOK_SECRET');
  if (!expected) return false;
  return constantTimeEqual(providedSecret || '', expected);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  let hasLock = false;
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ success: false, error: 'Missing request body' });
    }
    const postData = JSON.parse(e.postData.contents);
    if (!postData || typeof postData !== 'object' || Array.isArray(postData)) {
      return jsonResponse({ success: false, error: 'Invalid JSON payload root' });
    }
    if (!isAuthorizedSecret(postData.secret)) {
      return jsonResponse({ success: false, error: 'Unauthorized: invalid webhook secret' });
    }

    const action = postData.action || 'upsert';

    if (action === 'getQueue') {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const queueSheet = ss.getSheetByName('待爬清單');
      if (!queueSheet) {
        return jsonResponse({ success: true, queue: [] });
      }
      const data = queueSheet.getDataRange().getValues();
      const queue = [];
      for (let i = 1; i < data.length; i++) {
        const row = data[i];
        if (row[2] === 'PENDING' || !row[2]) {
          queue.push({
            rowNumber: i + 1,
            url: row[0],
            category: row[1] || '飯店',
            status: row[2] || 'PENDING'
          });
        }
      }
      return jsonResponse({ success: true, queue: queue });
    }

    if (action === 'geocode') {
      const query = String(postData.query || '').trim();
      if (!query) {
        return jsonResponse({ success: false, error: 'Missing query' });
      }
      try {
        const res = Maps.newGeocoder().setRegion('jp').setLanguage('ja').geocode(query);
        if (res && res.status === 'OK' && res.results && res.results.length > 0) {
          const top = res.results[0];
          return jsonResponse({
            success: true,
            lat: top.geometry.location.lat,
            lng: top.geometry.location.lng,
            address: top.formatted_address || ''
          });
        }
        const status = res ? String(res.status || '') : 'NO_RESPONSE';
        if (/OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED/i.test(status)) {
          return jsonResponse({ success: false, error: 'Quota exceeded', status: 'OVER_QUERY_LIMIT' });
        }
        if (status === 'ZERO_RESULTS') {
          return jsonResponse({ success: false, error: 'Not found', status: 'ZERO_RESULTS' });
        }
        return jsonResponse({ success: false, error: 'Geocode service error', status: status || 'SERVICE_ERROR' });
      } catch (geoErr) {
        const msg = String(geoErr && geoErr.message ? geoErr.message : geoErr);
        if (/(單日叫用|次數過多|too many times|OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|quota)/i.test(msg)) {
          return jsonResponse({ success: false, error: 'Quota exceeded', status: 'OVER_QUERY_LIMIT' });
        }
        console.error('[GAS Geocode Error]', geoErr);
        return jsonResponse({ success: false, error: 'Geocode service error', status: 'SERVICE_ERROR' });
      }
    }

    lock.waitLock(30000);
    hasLock = true;

    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'upsert') {
      const targetSheetName = String(postData.sheetName || postData.category || '飯店').trim();
      if (!ALLOWED_SHEETS.has(targetSheetName)) {
        return jsonResponse({ success: false, error: 'Forbidden sheetName: ' + targetSheetName });
      }
      let sheet = ss.getSheetByName(targetSheetName);
      if (!sheet) {
        sheet = ss.insertSheet(targetSheetName);
        sheet.appendRow(HEADERS);
        sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#f3f4f6');
      }

      const rawRows = Array.isArray(postData.rows) ? postData.rows : [postData.row || postData];
      if (rawRows.length > 500) {
        return jsonResponse({ success: false, error: 'Too many rows in single batch (max 500)' });
      }
      const rows = rawRows.filter(function (item) {
        return item && typeof item === 'object';
      });
      const existingData = sheet.getDataRange().getValues();
      const headerRow = existingData[0] || [];
      if (headerRow.length < HEADERS.length || !headerRow[18] || !headerRow[19]) {
        sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold').setBackground('#f3f4f6');
      }
      const idMap = new Map();

      for (let r = 1; r < existingData.length; r++) {
        const normalizedRow = existingData[r].slice(0, HEADERS.length);
        while (normalizedRow.length < HEADERS.length) normalizedRow.push('');
        existingData[r] = normalizedRow;
        const id = String(normalizedRow[0]);
        if (id) idMap.set(id, { rowIndex: r, data: normalizedRow });
      }

      let inserted = 0;
      let updated = 0;
      const dirtyRowIndices = new Set();
      const newRowsToAppend = [];
      const pendingNewIdMap = new Map();

      rows.forEach(item => {
        const rowValues = [
          item.id || item.ID || '',
          item.category || item.Category || targetSheetName,
          item.brand || item.Brand || '',
          item.name || item.Name || '',
          item.nameJa || item.NameJa || '',
          item.region || item.Region || '',
          item.prefecture || item.Prefecture || '',
          item.nearestStation || item.NearestStation || '',
          item.stationAccess || item.StationAccess || '',
          item.walkMinutes !== undefined && item.walkMinutes !== null ? item.walkMinutes : (item.WalkMinutes ?? ''),
          item.address || item.Address || '',
          item.coordinates || item.Coordinates || '',
          item.phone || item.Phone || '',
          item.bookingUrl || item.BookingUrl ? sanitizeHttpCellUrl(item.bookingUrl || item.BookingUrl) : '',
          item.googleMapUrl || item.GoogleMapUrl ? sanitizeHttpCellUrl(item.googleMapUrl || item.GoogleMapUrl) : '',
          item.imageUrl || item.ImageUrl ? sanitizeHttpCellUrl(item.imageUrl || item.ImageUrl) : '',
          item.tags || item.Tags || '',
          item.notes || item.Notes || '',
          item.openingHours || item.OpeningHours || item.hours || '',
          item.googlePlaceId || item.GooglePlaceId || ''
        ].map(sanitizeCellValue);

        const id = String(rowValues[0]);
        if (id && idMap.has(id)) {
          const existing = idMap.get(id);
          if (!rowValues[17] && existing.data[17]) {
            rowValues[17] = existing.data[17];
          }
          if (!rowValues[18] && existing.data[18]) {
            rowValues[18] = existing.data[18];
          }
          if (!rowValues[19] && existing.data[19]) {
            rowValues[19] = existing.data[19];
          }
          existingData[existing.rowIndex] = rowValues;
          existing.data = rowValues;
          dirtyRowIndices.add(existing.rowIndex);
          updated++;
        } else if (id && pendingNewIdMap.has(id)) {
          const pendingIdx = pendingNewIdMap.get(id);
          if (!rowValues[17] && newRowsToAppend[pendingIdx][17]) {
            rowValues[17] = newRowsToAppend[pendingIdx][17];
          }
          if (!rowValues[18] && newRowsToAppend[pendingIdx][18]) {
            rowValues[18] = newRowsToAppend[pendingIdx][18];
          }
          if (!rowValues[19] && newRowsToAppend[pendingIdx][19]) {
            rowValues[19] = newRowsToAppend[pendingIdx][19];
          }
          newRowsToAppend[pendingIdx] = rowValues;
        } else {
          if (id) pendingNewIdMap.set(id, newRowsToAppend.length);
          newRowsToAppend.push(rowValues);
          inserted++;
        }
      });

      // Coalesce contiguous modified row indices into bounded batch writes inside ScriptLock
      if (dirtyRowIndices.size > 0) {
        const sortedIndices = Array.from(dirtyRowIndices).sort((a, b) => a - b);
        let runStart = sortedIndices[0];
        let runEnd = runStart;
        for (let idx = 1; idx <= sortedIndices.length; idx++) {
          const cur = sortedIndices[idx];
          if (idx < sortedIndices.length && cur === runEnd + 1) {
            runEnd = cur;
          } else {
            const sliceRows = existingData.slice(runStart, runEnd + 1);
            sheet.getRange(runStart + 1, 1, sliceRows.length, HEADERS.length).setValues(sliceRows);
            runStart = cur;
            runEnd = cur;
          }
        }
      }

      // Atomic 2D batch write for all newly inserted rows (prevents 6-minute GAS timeout)
      if (newRowsToAppend.length > 0) {
        const startRow = sheet.getLastRow() + 1;
        sheet.getRange(startRow, 1, newRowsToAppend.length, HEADERS.length).setValues(newRowsToAppend);
      }

      return jsonResponse({
        success: true,
        sheet: targetSheetName,
        inserted: inserted,
        updated: updated,
        total: rows.length
      });
    }

    if (action === 'addQueue') {
      const url = String(postData.url || '').trim();
      if (url.length > 2048 || !/^https?:\/\//i.test(url) || /^https?:\/\/[^/]*@/i.test(url)) {
        return jsonResponse({ success: false, error: 'Invalid or disallowed URL' });
      }
      const host = url.replace(/^https?:\/\//i, '').split(/[/?#]/)[0].replace(/\.+$/, '').replace(/:\d+$/, '').toLowerCase();
      const disallowedHostRe = /^(?:localhost|.*\.localhost|metadata\.google\.internal|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+|198\.1[89]\.\d+\.\d+|22[4-9]\.\d+\.\d+\.\d+|23\d\.\d+\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+|0\.0\.0\.0|\d+|0x[0-9a-f]+|0\d+\.|\[?(?:::1|::ffff:|fc[0-9a-f]{2}:|fd[0-9a-f]{2}:|fe80:))/i;
      if (!host || disallowedHostRe.test(host)) {
        return jsonResponse({ success: false, error: 'Invalid or disallowed URL' });
      }
      const category = String(postData.category || '飯店').trim();
      if (!ALLOWED_SHEETS.has(category)) {
        return jsonResponse({ success: false, error: 'Forbidden queue category: ' + category });
      }
      let queueSheet = ss.getSheetByName('待爬清單');
      if (!queueSheet) {
        queueSheet = ss.insertSheet('待爬清單');
        queueSheet.appendRow(QUEUE_HEADERS);
        queueSheet.getRange(1, 1, 1, QUEUE_HEADERS.length).setFontWeight('bold').setBackground('#fef3c7');
      }
      queueSheet.appendRow([
        sanitizeCellValue(url),
        sanitizeCellValue(category),
        'PENDING',
        new Date().toISOString(),
        '',
        sanitizeCellValue(postData.notes || '')
      ]);
      return jsonResponse({ success: true, message: 'Added to queue' });
    }

    if (action === 'markQueueDone') {
      const queueSheet = ss.getSheetByName('待爬清單');
      if (queueSheet) {
        const data = queueSheet.getDataRange().getValues();
        const targetUrl = String(postData.url || '').trim();
        if (!targetUrl || !data || data.length === 0 || !data[0]) {
          return jsonResponse({ success: true, message: 'No rows updated' });
        }
        const nowIso = new Date().toISOString();
        let changed = false;
        for (let i = 1; i < data.length; i++) {
          if (data[i][0] === targetUrl) {
            data[i][2] = 'DONE';
            data[i][4] = nowIso;
            changed = true;
          }
        }
        if (changed) {
          queueSheet.getRange(1, 1, data.length, data[0].length).setValues(data);
        }
      }
      return jsonResponse({ success: true, message: 'Marked as DONE' });
    }

    return jsonResponse({ success: false, error: 'Unknown action: ' + action });
  } catch (err) {
    console.error('[GAS Webhook Error]', err);
    return jsonResponse({ success: false, error: 'Internal server error' });
  } finally {
    if (hasLock) lock.releaseLock();
  }
}

function jsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
