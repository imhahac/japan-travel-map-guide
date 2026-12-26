/**
 * 每日行程視覺分享 PNG 圖卡生成器（900x1200，IG Stories / LINE 群組友善）
 * 100% 純向量 Canvas 繪製，支援嵌入可掃描之 #share= QR Code Data URL（無 CORS 汙染風險）。
 */

export function renderItineraryShareCardDataUrl({
  group,
  spotsById,
  qrDataUrl = '',
  hostLabel = ''
}) {
  if (typeof document === 'undefined' || !group) return '';
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1200;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return '';

  const grad = ctx.createLinearGradient(0, 0, 900, 1200);
  grad.addColorStop(0, '#0b1120');
  grad.addColorStop(0.5, '#003575');
  grad.addColorStop(1, '#1e3a8a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 900, 1200);

  // Subtle decorative glow circles
  ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
  ctx.beginPath();
  ctx.arc(820, 130, 190, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(16, 185, 129, 0.10)';
  ctx.beginPath();
  ctx.arc(90, 1080, 180, 0, Math.PI * 2);
  ctx.fill();

  // Brand Eyebrow
  ctx.fillStyle = '#93c5fd';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('JAPAN TRAVEL MAP GUIDE · ITINERARY', 56, 74);

  // Title
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText(String(group.name || '我的日本行程').slice(0, 18), 56, 138);

  const metaParts = [`共 ${group.spotIds?.length || 0} 處精選地標`];
  if (group.tripStartDate) metaParts.push(`出發日 ${group.tripStartDate}`);
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(metaParts.join(' · '), 56, 182);

  // Divider
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fillRect(56, 210, 788, 2);

  // Collect ordered stops grouped by day (top 10 shown on card)
  const sched = group.schedule || {};
  const entries = (group.spotIds || [])
    .map((id) => ({
      id,
      spot: spotsById?.get ? spotsById.get(id) : spotsById?.[id],
      day: sched[id]?.day || null,
      slot: sched[id]?.slot || ''
    }))
    .filter((e) => Boolean(e.spot));

  entries.sort((a, b) => (a.day || 999) - (b.day || 999));

  const slotMap = { morning: '早', lunch: '午', afternoon: '下午', dinner: '晚', night: '深夜' };
  const visible = entries.slice(0, 10);
  let y = 256;
  visible.forEach((item, idx) => {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(56, y, 788, 60);

    // Index badge
    ctx.fillStyle = item.spot.category === '飯店' ? '#f59e0b' : '#38bdf8';
    ctx.fillRect(70, y + 12, 36, 36);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(idx + 1), 88, y + 37);
    ctx.textAlign = 'left';

    const dayTag = item.day ? `Day ${item.day}${item.slot && slotMap[item.slot] ? `·${slotMap[item.slot]}` : ''}` : (item.spot.category || '');
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(String(item.spot.name || '').slice(0, 22), 124, y + 30);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '16px sans-serif';
    const subLine = [
      dayTag,
      item.spot.nearestStation || item.spot.prefecture || ''
    ].filter(Boolean).join(' · ');
    ctx.fillText(subLine.slice(0, 42), 124, y + 52);

    y += 70;
  });

  if (entries.length > 10) {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'italic 18px sans-serif';
    ctx.fillText(`……另含 ${entries.length - 10} 處地標，掃描 QR 開啟完整地圖`, 56, y + 26);
  }

  // Footer with optional QR code
  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.fillRect(56, 986, 788, 166);
  ctx.fillStyle = '#93c5fd';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('掃描右側 QR Code 立即匯入地圖', 84, 1044);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '17px sans-serif';
  ctx.fillText('含車站步行距離、JST 即時營業狀態與 2026 退稅攻略', 84, 1080);
  const host = hostLabel || (typeof window !== 'undefined' && window.location?.host ? window.location.host : 'japan-travel-map-guide.pages.dev');
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '15px sans-serif';
  ctx.fillText(host, 84, 1118);

  if (qrDataUrl && typeof Image !== 'undefined') {
    return { canvas, ctx, qrDataUrl };
  }
  return canvas.toDataURL('image/png');
}

export function loadQrIntoItineraryCard(baseResult) {
  if (!baseResult) return Promise.resolve('');
  if (typeof baseResult === 'string') return Promise.resolve(baseResult);
  const { canvas, ctx, qrDataUrl } = baseResult;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(686, 1002, 134, 134);
        ctx.drawImage(img, 692, 1008, 122, 122);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(canvas.toDataURL('image/png'));
      }
    };
    img.onerror = () => resolve(canvas.toDataURL('image/png'));
    img.src = qrDataUrl;
  });
}
