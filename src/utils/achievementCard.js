/**
 * 旅途制霸成就統計與純向量 Canvas PNG 分享圖卡匯出（CORS 安全，不繪入外部跨域圖片）
 */

export function computeTravelAchievements(spots = [], visitedIds = [], categoryCounts = null) {
  const visitedSet = visitedIds instanceof Set ? visitedIds : new Set(visitedIds || []);
  const totalByCategory = {
    tabelog: 0,
    michelin: 0,
    dining: 0,
    shopping: 0,
    hotel: 0
  };
  const visitedByCategory = {
    tabelog: 0,
    michelin: 0,
    dining: 0,
    shopping: 0,
    hotel: 0
  };

  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    if (!s || !s.id) continue;
    const isHit = visitedSet.has(s.id);
    if (s.category === 'Tabelog名店') {
      totalByCategory.tabelog++;
      if (isHit) visitedByCategory.tabelog++;
    } else if (s.category === '米其林餐廳') {
      totalByCategory.michelin++;
      if (isHit) visitedByCategory.michelin++;
    } else if (s.category === '美食餐廳') {
      totalByCategory.dining++;
      if (isHit) visitedByCategory.dining++;
    } else if (s.category === '購物藥妝') {
      totalByCategory.shopping++;
      if (isHit) visitedByCategory.shopping++;
    } else if (s.category === '飯店') {
      totalByCategory.hotel++;
      if (isHit) visitedByCategory.hotel++;
    }
  }

  const pickTotal = (catName, fallback) => {
    const metaTotal = categoryCounts?.[catName];
    return Number.isFinite(metaTotal) && metaTotal > 0 ? metaTotal : fallback;
  };

  return {
    totalVisited: visitedSet.size,
    milestones: [
      { key: 'tabelog', label: '🏆 Tabelog 名店', visited: visitedByCategory.tabelog, total: pickTotal('Tabelog名店', totalByCategory.tabelog) },
      { key: 'michelin', label: '🎖️ 米其林餐廳', visited: visitedByCategory.michelin, total: pickTotal('米其林餐廳', totalByCategory.michelin) },
      { key: 'dining', label: '🍜 在地美食連鎖', visited: visitedByCategory.dining, total: pickTotal('美食餐廳', totalByCategory.dining) },
      { key: 'shopping', label: '🛍️ 購物藥妝門市', visited: visitedByCategory.shopping, total: pickTotal('購物藥妝', totalByCategory.shopping) },
      { key: 'hotel', label: '🏨 日本商務飯店', visited: visitedByCategory.hotel, total: pickTotal('飯店', totalByCategory.hotel) }
    ]
  };
}

/**
 * 於純向量畫布生成 900x520 PNG Data URL（無 Tainted Canvas CORS 風險）
 */
export function renderAchievementCardDataUrl(achievements, groupName = '我的日本足跡') {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 520;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return '';

  // Gradient background
  const grad = ctx.createLinearGradient(0, 0, 900, 520);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.55, '#003575');
  grad.addColorStop(1, '#1e3a8a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 900, 520);

  // Subtle decorative badge circle
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.beginPath();
  ctx.arc(780, 110, 140, 0, Math.PI * 2);
  ctx.fill();

  // Header
  ctx.fillStyle = '#93c5fd';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('JAPAN TRAVEL MAP GUIDE • ACHIEVEMENT', 48, 62);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText(String(groupName || '我的日本足跡').slice(0, 22), 48, 116);

  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(`累計已打卡征服 ${achievements?.totalVisited || 0} 處日本地標`, 48, 166);

  // Milestone progress bars
  const list = achievements?.milestones || [];
  let y = 220;
  list.forEach((m) => {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(48, y, 804, 42);

    const pct = m.total > 0 ? Math.min(1, m.visited / m.total) : 0;
    ctx.fillStyle = 'rgba(16, 185, 129, 0.35)';
    ctx.fillRect(48, y, Math.max(pct > 0 ? 12 : 0, Math.round(804 * pct)), 42);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText(m.label, 64, y + 28);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(`${m.visited} / ${m.total || 0}`, 832, y + 28);
    ctx.textAlign = 'left';

    y += 54;
  });

  // Footer
  const hostLabel =
    typeof window !== 'undefined' && window.location?.host
      ? window.location.host
      : 'japan-travel-map-guide.pages.dev';
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '15px sans-serif';
  ctx.fillText(`日本在地生活圈導覽地圖 • ${hostLabel}`, 48, 494);

  return canvas.toDataURL('image/png');
}
