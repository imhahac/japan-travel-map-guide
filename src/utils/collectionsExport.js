/**
 * 收藏路線順路排程與多格式匯出模組 (CSV / KML / GPX / LINE 純文字行程)
 */

import { escapeHtml } from './sanitize.js';
import { calculateDistance } from './geo.js';
import { SCHEDULE_SLOTS, SCHEDULE_SLOT_LABELS } from './collectionsStorage.js';
import { buildGoogleMapSearchUrl } from './navigation.js';

export function optimizeGroupRouteOrder(state, groupId, spotsById, startPoint = null, targetDay = 'all') {
  const group = state.groups.find((g) => g.id === groupId);
  if (!group || group.spotIds.length <= 2) return state;

  const isTargetId = (id) => {
    if (targetDay === 'all' || targetDay === undefined || targetDay === null) return true;
    const entryDay = group.schedule?.[id]?.day || null;
    if (targetDay === 'unscheduled') return !entryDay;
    return entryDay === Number(targetDay);
  };

  const targetIds = group.spotIds.filter(isTargetId);
  if (targetIds.length <= 2) return state;

  const remaining = [];
  const unresolved = [];
  for (const id of targetIds) {
    const s = spotsById?.get ? spotsById.get(id) : spotsById?.[id];
    if (s && typeof s.lat === 'number' && typeof s.lng === 'number') {
      remaining.push(s);
    } else {
      unresolved.push(id);
    }
  }
  if (remaining.length <= 2) return state;

  const ordered = [];
  const hasStartPoint = Boolean(startPoint && typeof startPoint.lat === 'number' && typeof startPoint.lng === 'number');
  let cursor = hasStartPoint ? startPoint : remaining.shift();
  if (!hasStartPoint && cursor && cursor.id && !ordered.some((o) => o.id === cursor.id)) {
    ordered.push(cursor);
  }

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = calculateDistance(cursor.lat, cursor.lng, remaining[i].lat, remaining[i].lng);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const next = remaining.splice(bestIdx, 1)[0];
    ordered.push(next);
    cursor = next;
  }

  const reorderedTarget = [...ordered.map((s) => s.id), ...unresolved];
  let targetCursor = 0;
  const nextSpotIds =
    targetDay === 'all'
      ? reorderedTarget
      : group.spotIds.map((id) => (isTargetId(id) ? reorderedTarget[targetCursor++] : id));

  return {
    ...state,
    groups: state.groups.map((g) => (g.id === groupId ? { ...g, spotIds: nextSpotIds } : g))
  };
}

function neutralizeCsvCell(val) {
  const str = String(val ?? '');
  let idx = 0;
  while (idx < str.length && str.charCodeAt(idx) <= 32) {
    idx += 1;
  }
  const firstNonCtrl = str[idx] || '';
  const safe = firstNonCtrl && '=+-@'.includes(firstNonCtrl) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportGroupToCsv(group, spotsById) {
  if (!group) return '';
  const headers = ['順序', '天數', '時段', '名稱', '日文店名', '分類', '品牌', '都道府縣', '最近車站', '步行分鐘', '地址', '緯度', '經度', '個人備註'];
  const rows = [headers.map(neutralizeCsvCell).join(',')];

  group.spotIds.forEach((id, idx) => {
    const s = spotsById?.get ? spotsById.get(id) : spotsById?.[id];
    if (!s) return;
    const note = group.notes?.[id] || '';
    const sched = group.schedule?.[id] || {};
    rows.push(
      [
        idx + 1,
        sched.day ? `Day ${sched.day}` : '',
        sched.slot ? (SCHEDULE_SLOT_LABELS[sched.slot] || sched.slot) : '',
        s.name || '',
        s.nameJa || '',
        s.category || '',
        s.brand || '',
        s.prefecture || '',
        s.nearestStation || '',
        s.walkMinutes ?? '',
        s.address || '',
        s.lat ?? '',
        s.lng ?? '',
        note
      ].map(neutralizeCsvCell).join(',')
    );
  });

  return `\uFEFF${rows.join('\n')}`;
}

export function exportGroupToKml(group, spotsById) {
  if (!group) return '';
  const docName = escapeHtml(group.name || '日本導覽收藏清單');
  const folderBuckets = new Map();

  group.spotIds.forEach((id, idx) => {
    const s = spotsById?.get ? spotsById.get(id) : spotsById?.[id];
    if (!s || typeof s.lat !== 'number' || typeof s.lng !== 'number') return;
    const sched = group.schedule?.[id] || {};
    const folderKey = sched.day ? `Day ${sched.day}` : '未排程清單';
    if (!folderBuckets.has(folderKey)) folderBuckets.set(folderKey, []);
    const note = group.notes?.[id] || '';
    const slotLabel = sched.slot ? (SCHEDULE_SLOT_LABELS[sched.slot] || sched.slot) : '';
    const descParts = [
      slotLabel ? `[${slotLabel}]` : '',
      s.brand || s.category,
      s.address,
      s.nearestStation
        ? s.nearestStation === '周邊生活圈' || !Number.isFinite(s.walkMinutes)
          ? s.nearestStation
          : `${s.nearestStation} (步行約 ${s.walkMinutes} 分)`
        : '',
      s.openingHours ? `營業時間: ${s.openingHours}` : '',
      note
    ]
      .filter(Boolean)
      .join(' | ');

    folderBuckets.get(folderKey).push(
      `      <Placemark>\n` +
      `        <name>${escapeHtml(`${idx + 1}. ${s.name}`)}</name>\n` +
      `        <description>${escapeHtml(descParts)}</description>\n` +
      `        <ExtendedData>\n` +
      `          <Data name="category"><value>${escapeHtml(s.category || '')}</value></Data>\n` +
      `          <Data name="brand"><value>${escapeHtml(s.brand || '')}</value></Data>\n` +
      `          <Data name="nearestStation"><value>${escapeHtml(s.nearestStation || '')}</value></Data>\n` +
      `        </ExtendedData>\n` +
      `        <Point><coordinates>${s.lng},${s.lat},0</coordinates></Point>\n` +
      `      </Placemark>`
    );
  });

  const sortedFolderKeys = Array.from(folderBuckets.keys()).sort((a, b) => {
    if (a === '未排程清單') return 1;
    if (b === '未排程清單') return -1;
    return parseInt(a.replace('Day ', ''), 10) - parseInt(b.replace('Day ', ''), 10);
  });

  const foldersXml = sortedFolderKeys
    .map((key) => `    <Folder>\n      <name>${escapeHtml(key)}</name>\n${folderBuckets.get(key).join('\n')}\n    </Folder>`)
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n  <Document>\n    <name>${docName}</name>\n${foldersXml}\n  </Document>\n</kml>`;
}

export function exportGroupToGpx(group, spotsById) {
  if (!group) return '';
  const docName = escapeHtml(group.name || '日本導覽收藏清單');
  const wpts = [];
  const rtepts = [];

  group.spotIds.forEach((id, idx) => {
    const s = spotsById?.get ? spotsById.get(id) : spotsById?.[id];
    if (!s || typeof s.lat !== 'number' || typeof s.lng !== 'number') return;
    const note = group.notes?.[id] || '';
    const desc = [s.brand || s.category, s.nearestStation || '', note].filter(Boolean).join(' | ');
    const ptTitle = escapeHtml(`${idx + 1}. ${s.name}`);
    wpts.push(
      `  <wpt lat="${s.lat}" lon="${s.lng}">\n` +
      `    <name>${ptTitle}</name>\n` +
      `    <desc>${escapeHtml(desc)}</desc>\n` +
      `  </wpt>`
    );
    rtepts.push(
      `    <rtept lat="${s.lat}" lon="${s.lng}"><name>${ptTitle}</name></rtept>`
    );
  });

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<gpx version="1.1" creator="japan-travel-map-guide" xmlns="http://www.topografix.com/GPX/1/1">\n` +
    `  <metadata><name>${docName}</name></metadata>\n` +
    `${wpts.join('\n')}\n` +
    `  <rte>\n    <name>${docName}</name>\n${rtepts.join('\n')}\n  </rte>\n` +
    `</gpx>`
  );
}

export function formatGroupAsItineraryText(group, spotsById) {
  if (!group || !Array.isArray(group.spotIds) || group.spotIds.length === 0) return '';
  const dayBuckets = new Map();

  group.spotIds.forEach((id) => {
    const s = spotsById?.get ? spotsById.get(id) : spotsById?.[id];
    if (!s) return;
    const sched = group.schedule?.[id] || {};
    const key = sched.day ? `Day ${sched.day}` : '未排程清單';
    if (!dayBuckets.has(key)) dayBuckets.set(key, []);
    dayBuckets.get(key).push({ spot: s, sched, note: group.notes?.[id] || '' });
  });

  const slotRank = (slot) => {
    const idx = SCHEDULE_SLOTS.indexOf(slot);
    return idx === -1 ? 99 : idx;
  };
  const sortedKeys = Array.from(dayBuckets.keys()).sort((a, b) => {
    if (a === '未排程清單') return 1;
    if (b === '未排程清單') return -1;
    return parseInt(a.replace('Day ', ''), 10) - parseInt(b.replace('Day ', ''), 10);
  });

  const lines = [`🗾 【${group.name || '日本行程清單'}】（共 ${group.spotIds.length} 處）`];
  sortedKeys.forEach((dayKey) => {
    lines.push(`\n📅 ${dayKey}`);
    const entries = [...dayBuckets.get(dayKey)].sort((a, b) => slotRank(a.sched.slot) - slotRank(b.sched.slot));
    entries.forEach(({ spot, sched, note }, idx) => {
      const slotText = sched.slot ? `[${SCHEDULE_SLOT_LABELS[sched.slot] || sched.slot}] ` : '';
      const stationText = spot.nearestStation ? `｜${spot.nearestStation}` : '';
      const phoneText = spot.phone ? `｜TEL: ${spot.phone}` : '';
      const gmapUrl = spot.lat && spot.lng
        ? `https://www.google.com/maps/search/?api=1&query=${spot.lat},${spot.lng}`
        : spot.googleMapUrl || buildGoogleMapSearchUrl(spot);
      lines.push(`${idx + 1}. ${slotText}${spot.name}${stationText}${phoneText}`);
      if (spot.address) lines.push(`   📍 ${spot.address}`);
      if (note) lines.push(`   📝 ${note}`);
      if (gmapUrl) lines.push(`   🗺️ ${gmapUrl}`);
    });
  });

  return lines.join('\n');
}
