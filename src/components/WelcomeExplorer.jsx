import React, { useState } from 'react';
import { BedDouble, Utensils, Award, Trophy, ShoppingBag, Store, Train, Compass, MapPin, Plane, ChevronDown, ChevronUp, ShieldCheck } from 'lucide-react';
import { formatAirportShortName, getAirportTransitMeta } from '../utils/airports.js';
import JstAdvisorBar from './JstAdvisorBar.jsx';

const QUICK_CATEGORIES = [
  {
    id: '飯店',
    name: '飯店旅館',
    icon: BedDouble,
    desc: '東橫 INN、APA、Super Hotel、Dormy Inn 等',
    color: '#00489d',
    darkColor: '#93c5fd',
    bg: '#eff6ff',
    border: '#bfdbfe'
  },
  {
    id: '美食餐廳',
    name: '在地美食',
    icon: Utensils,
    desc: '一蘭、一風堂、牛丼、壽司、定食',
    color: '#c2410c',
    darkColor: '#fdba74',
    bg: '#fff7ed',
    border: '#fed7aa'
  },
  {
    id: '米其林餐廳',
    name: '米其林餐廳',
    icon: Award,
    desc: '日本三星、二星、一星、必比登推介',
    color: '#991b1b',
    darkColor: '#fca5a5',
    bg: '#fef2f2',
    border: '#fecaca'
  },
  {
    id: 'Tabelog名店',
    name: 'Tabelog 名店',
    icon: Trophy,
    desc: 'Award 金銀銅賞與 72 類百名店',
    color: '#b45309',
    darkColor: '#fcd34d',
    bg: '#fffbeb',
    border: '#fde68a'
  },
  {
    id: '購物藥妝',
    name: '購物藥妝',
    icon: ShoppingBag,
    desc: '唐吉訶德、松本清、Bic Camera',
    color: '#854d0e',
    darkColor: '#fde047',
    bg: '#fefce8',
    border: '#fef08a'
  },
  {
    id: '便利商店',
    name: '便利商店',
    icon: Store,
    desc: '7-11、全家、Lawson 車站生活圈',
    color: '#15803d',
    darkColor: '#86efac',
    bg: '#f0fdf4',
    border: '#bbf7d0'
  }
];

const HOT_STATIONS = [
  { name: '新宿站', region: '關東', pref: '東京都', lat: 35.689592, lng: 139.700413 },
  { name: '東京站', region: '關東', pref: '東京都', lat: 35.681236, lng: 139.767125 },
  { name: '澀谷站', region: '關東', pref: '東京都', lat: 35.658034, lng: 139.701636 },
  { name: '池袋站', region: '關東', pref: '東京都', lat: 35.729756, lng: 139.711075 },
  { name: '上野站', region: '關東', pref: '東京都', lat: 35.713768, lng: 139.777254 },
  { name: '秋葉原站', region: '關東', pref: '東京都', lat: 35.698383, lng: 139.773072 },
  { name: '難波站', region: '近畿', pref: '大阪府', lat: 34.662947, lng: 135.500808 },
  { name: '梅田站', region: '近畿', pref: '大阪府', lat: 34.702485, lng: 135.495951 },
  { name: '京都站', region: '近畿', pref: '京都府', lat: 34.985849, lng: 135.758767 },
  { name: '博多站', region: '九州・沖繩', pref: '福岡縣', lat: 33.590184, lng: 130.420675 },
  { name: '札幌站', region: '北海道', pref: '北海道', lat: 43.068661, lng: 141.350755 },
  { name: '縣廳前站', region: '九州・沖繩', pref: '沖繩縣', lat: 26.214444, lng: 127.68 }
];

const POPULAR_PREFECTURES = [
  { name: '東京都', region: '關東' },
  { name: '大阪府', region: '近畿' },
  { name: '京都府', region: '近畿' },
  { name: '北海道', region: '北海道' },
  { name: '福岡縣', region: '九州・沖繩' },
  { name: '沖繩縣', region: '九州・沖繩' }
];

const TW_DEPARTURE_FILTERS = [
  { code: 'ALL', label: '全部航點' },
  { code: 'TPE', label: '桃園 TPE' },
  { code: 'TSA', label: '松山 TSA' },
  { code: 'RMQ', label: '台中 RMQ' },
  { code: 'KHH', label: '高雄 KHH' }
];

export default function WelcomeExplorer({
  totalSpots = 0,
  stations = [],
  airports = [],
  categoryCounts = {},
  generatedAt = '',
  onSelectCategory,
  onSelectStation,
  onSelectAirport,
  onSelectPrefecture,
  onBrowseAll,
  onApplyJstPreset
}) {
  const formattedUpdated = generatedAt
    ? String(generatedAt).slice(0, 10).replace(/-/g, '/')
    : '';
  const [showAllAirports, setShowAllAirports] = useState(false);
  const [twDeparture, setTwDeparture] = useState('ALL');
  const filteredByTw = twDeparture === 'ALL'
    ? airports
    : airports.filter((ap) => Array.isArray(ap.twDepartures) && ap.twDepartures.includes(twDeparture));
  const featuredAirports = filteredByTw.filter((ap) => ap.isFeatured !== false);
  const extraAirportCount = Math.max(0, filteredByTw.length - featuredAirports.length);
  const visibleAirports = twDeparture !== 'ALL' || showAllAirports
    ? filteredByTw
    : (featuredAirports.length > 0 ? featuredAirports : filteredByTw);

  return (
    <div className="welcome-explorer-container" style={{ padding: '1.25rem 1rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* 探索指引橫幅（商用級首頁 Hero） */}
      <div className="welcome-hero-card">
        <div className="welcome-hero-icon" aria-hidden="true">
          <Compass size={20} />
        </div>
        <h3 className="welcome-hero-title">探索日本鐵道生活圈</h3>
        <p className="welcome-hero-desc">
          依車站步行距離快速查找連鎖飯店、米其林、Tabelog 名店、0% 免稅通路與深夜超商補給。
        </p>
        <div className="welcome-stats-strip" role="list" aria-label="資料庫收錄統計">
          <div className="welcome-stat-item" role="listitem">
            <span className="welcome-stat-value">{totalSpots > 0 ? totalSpots.toLocaleString() : '30,007'}</span>
            <span className="welcome-stat-label">驗證地標</span>
          </div>
          <div className="welcome-stat-item" role="listitem">
            <span className="welcome-stat-value">{stations.length > 0 ? stations.length.toLocaleString() : '988'}</span>
            <span className="welcome-stat-label">鐵道車站</span>
          </div>
          <div className="welcome-stat-item" role="listitem">
            <span className="welcome-stat-value">{airports.length > 0 ? airports.length : 33}</span>
            <span className="welcome-stat-label">直飛機場</span>
          </div>
        </div>
      </div>

      {onApplyJstPreset && (
        <JstAdvisorBar onApplyPreset={onApplyJstPreset} />
      )}

      {/* 1. 四大主題分類快速選擇 */}
      <div>
        <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.6rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
          <span>🎯 熱門分類快速探索</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.6rem' }}>
          {QUICK_CATEGORIES.map(cat => {
            const Icon = cat.icon;
            const count = categoryCounts[cat.id];
            return (
              <button
                key={cat.id}
                type="button"
                className="welcome-cat-card"
                onClick={() => onSelectCategory(cat.id)}
                style={{
                  '--cat-color': cat.color,
                  '--cat-color-dark': cat.darkColor,
                  '--cat-bg': cat.bg,
                  '--cat-border': cat.border,
                  background: 'var(--bg-card, #ffffff)',
                  border: `1px solid var(--cat-border)`,
                  borderRadius: '10px',
                  padding: '0.75rem 0.6rem',
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.35rem',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                  transition: 'all 0.2s ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', width: '100%' }}>
                  <div className="welcome-cat-icon" style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '6px',
                    background: 'var(--cat-bg)',
                    color: 'var(--cat-color)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}>
                    <Icon size={15} />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', minWidth: 0 }}>
                    <span style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {cat.name}
                    </span>
                    {count !== undefined && count > 0 && (
                      <span className="welcome-cat-count" style={{ fontSize: '0.68rem', color: 'var(--cat-color)', fontWeight: 700, background: 'var(--cat-bg)', padding: '1px 6px', borderRadius: '10px', flexShrink: 0 }}>
                        {count.toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.3 }}>
                  {cat.desc}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. 熱門樞紐車站生活圈 */}
      <div>
        <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
          <Train size={14} color="var(--primary-text, #00489d)" />
          <span>熱門樞紐車站步行圈</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
          {HOT_STATIONS.map(st => {
            const fullStation = stations.find(s => s.name.includes(st.name.replace(/站$/, '')));
            return (
              <button
                key={st.name}
                type="button"
                className="welcome-station-pill"
                onClick={() => {
                  if (fullStation) {
                    onSelectStation(fullStation);
                  } else {
                    onSelectStation({ name: st.name, lat: st.lat, lng: st.lng, region: st.region, prefecture: st.pref });
                  }
                }}
                style={{
                  background: 'var(--bg-card, #ffffff)',
                  border: '1px solid var(--border, #e2e8f0)',
                  borderRadius: '20px',
                  padding: '0.3rem 0.65rem',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  color: 'var(--text-main)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  transition: 'all 0.15s ease'
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.borderColor = 'var(--primary, #00489d)';
                  e.currentTarget.style.color = 'var(--primary-text, #00489d)';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.borderColor = 'var(--border, #e2e8f0)';
                  e.currentTarget.style.color = 'var(--text-main)';
                }}
              >
                <span>{st.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2.5 主要國際機場樞紐（含台灣出發地篩選） */}
      {airports.length > 0 && (
        <div>
          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.45rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.3rem' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <Plane size={14} color="var(--primary-text, #2563eb)" />
              <span>台灣直飛日本機場樞紐</span>
            </span>
            {twDeparture === 'ALL' && extraAirportCount > 0 && (
              <button
                type="button"
                onClick={() => setShowAllAirports((prev) => !prev)}
                aria-expanded={showAllAirports}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--primary-text, #2563eb)',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.15rem',
                  padding: 0
                }}
              >
                <span>{showAllAirports ? '收合' : `展開全部 ${filteredByTw.length} 座`}</span>
                {showAllAirports ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            )}
          </div>
          <div role="group" aria-label="篩選台灣出發機場" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.28rem', marginBottom: '0.45rem' }}>
            {TW_DEPARTURE_FILTERS.map((dep) => {
              const active = twDeparture === dep.code;
              const count = dep.code === 'ALL'
                ? airports.length
                : airports.filter((ap) => Array.isArray(ap.twDepartures) && ap.twDepartures.includes(dep.code)).length;
              return (
                <button
                  key={dep.code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTwDeparture(dep.code)}
                  style={{
                    background: active ? 'var(--primary, #00489d)' : 'var(--bg-page, #f1f5f9)',
                    color: active ? '#ffffff' : 'var(--text-muted, #475569)',
                    border: active ? '1px solid var(--primary, #00489d)' : '1px solid var(--border, #e2e8f0)',
                    borderRadius: '14px',
                    padding: '0.18rem 0.5rem',
                    fontSize: '0.69rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {dep.label} <span style={{ opacity: 0.8 }}>{count}</span>
                </button>
              );
            })}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
            {visibleAirports.map((ap) => (
              <button
                key={ap.code}
                type="button"
                className="welcome-airport-pill"
                onClick={() => (onSelectAirport || onSelectStation)?.(ap)}
                title={`${ap.transitSummary}${Array.isArray(ap.twDepartures) && ap.twDepartures.length ? `（台灣直飛：${ap.twDepartures.join(' / ')}）` : ''}`}
                style={{
                  background: 'var(--bg-card, #ffffff)',
                  border: '1px solid var(--border, #e2e8f0)',
                  borderRadius: '20px',
                  padding: '0.28rem 0.6rem',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  color: 'var(--text-main)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.24rem',
                  transition: 'all 0.15s ease'
                }}
              >
                <span aria-hidden="true" style={{ fontSize: '0.72rem' }}>{getAirportTransitMeta(ap).icon}</span>
                <span style={{ fontSize: '0.67rem', fontWeight: 800, color: 'var(--primary-text, #2563eb)' }}>{ap.code}</span>
                <span>{formatAirportShortName(ap.name)}</span>
              </button>
            ))}
          </div>
          <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', marginTop: '0.38rem' }}>
            🚆 電車直達・🚌 機場巴士・🚗 離島無鐵道（建議自駕／公車）
          </div>
        </div>
      )}

      {/* 3. 熱門都道府縣捷徑 */}
      <div>
        <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
          <MapPin size={14} color="#ea580c" />
          <span>主要都道府縣</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
          {POPULAR_PREFECTURES.map(p => (
            <button
              key={p.name}
              type="button"
              onClick={() => onSelectPrefecture(p.name, p.region)}
              style={{
                background: 'var(--bg-card, #ffffff)',
                border: '1px solid var(--border, #e2e8f0)',
                borderRadius: '6px',
                padding: '0.28rem 0.55rem',
                fontSize: '0.75rem',
                fontWeight: 600,
                color: 'var(--text-muted)',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={e => {
                e.currentTarget.style.borderColor = '#ea580c';
                e.currentTarget.style.color = '#ea580c';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.borderColor = 'var(--border, #e2e8f0)';
                e.currentTarget.style.color = 'var(--text-muted)';
              }}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      {/* 4. 次要操作：直接瀏覽全部 + 資料可信度與高價值工具入口 */}
      {totalSpots > 0 && onBrowseAll && (
        <div style={{ textAlign: 'center', paddingTop: '0.45rem', borderTop: '1px dashed var(--border, #e2e8f0)' }}>
          <button
            type="button"
            onClick={onBrowseAll}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--primary-text, #00489d)',
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: 'pointer',
              textDecoration: 'underline',
              padding: '0.2rem 0.5rem'
            }}
          >
            直接瀏覽全日本所有地標（共 {totalSpots.toLocaleString()} 處）›
          </button>
        </div>
      )}

      <div className="welcome-trust-footer" aria-label="資料驗證與開放服務資訊">
        <div className="welcome-trust-title">
          <ShieldCheck size={14} color="var(--accent-green, #047857)" />
          <span>官方門市地址 ＋ GSI 國土地理院座標核驗</span>
        </div>
        <span>
          支援 100% 離線 PWA、2026/11 新制退稅試算、JST 即時營業狀態與免費 API / MCP 查詢。
          {formattedUpdated && (
            <>
              {' '}
              <strong className="welcome-data-updated">資料更新：{formattedUpdated}</strong>
            </>
          )}
        </span>
      </div>
    </div>
  );
}
