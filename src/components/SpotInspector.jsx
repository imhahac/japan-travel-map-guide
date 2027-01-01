import React, { useMemo, useState } from 'react';
import {
  MapPin,
  Train,
  X,
  Heart,
  Copy,
  Check,
  Navigation,
  ExternalLink,
  StickyNote,
  Globe,
  Star,
  Utensils,
  Link2,
  CarFront,
  Scale,
  CheckCircle2,
  Share2,
  Clock,
  Phone,
  Eye,
  ChevronLeft,
  ChevronRight,
  Languages,
  Calculator,
  Calendar,
  Flag
} from 'lucide-react';
import {
  buildWalkingNavUrl,
  buildGoogleMapSearchUrl,
  buildTabelogSpotSearchUrl,
  isTabelogUrl
} from '../utils/navigation.js';
import { sanitizeHttpUrl, cleanReferenceUrl, sanitizeTelHref } from '../utils/sanitize.js';
import { MAX_NOTE_LEN, MAX_CUSTOM_URL_LEN } from '../utils/collections.js';
import {
  MAX_SCHEDULE_DAY,
  SCHEDULE_SLOTS,
  SCHEDULE_SLOT_LABELS,
  checkScheduleConflict
} from '../utils/collectionsStorage.js';
import { evaluateJapanOpenStatus } from '../utils/features.js';
import { getCoordConfidenceMeta, getClosingSoonAlert, extractDiningNuanceTags } from '../utils/spotInsights.js';
import { extractHotelSupplyBundle } from '../utils/hotelCompare.js';
import { computeLivingCircleProfile } from '../utils/livingCircleScore.js';
import { findDetourSupplies } from '../utils/detourSupply.js';
import { TAX_FREE_PLATFORMS, matchTaxFreeBrandRule } from '../constants/taxFreeGuide.js';
import HotelSupplyBundleCard from './HotelSupplyBundleCard.jsx';
import LivingCircleRadar from './LivingCircleRadar.jsx';
import DetourSupplyCard from './DetourSupplyCard.jsx';

export default function SpotInspector({
  spot,
  allSpots = [],
  stations = [],
  savedHotels = [],
  selectedStation,
  activeGroup,
  sharedPreview,
  isFavorited,
  isInActiveGroup,
  isVisited = false,
  copiedAddress,
  onToggleFavorite,
  onBatchAddToGroup,
  onToggleVisited,
  onShareSpot,
  onClose,
  onCopyAddress,
  onUpdateNote,
  onUpdateCustomUrl,
  onUpdateSchedule,
  onOpenTaxiCard,
  onOpenEmbedPreview,
  onOpenPhrasebook,
  onOpenCurrencyModal,
  onOpenLivingHelper,
  canNavigatePrev = false,
  canNavigateNext = false,
  onNavigateSpot,
  isCompared = false,
  onToggleCompare,
  onSelectSpot
}) {
  const [urlDraft, setUrlDraft] = useState(spot?.referenceUrl || '');
  const [urlError, setUrlError] = useState('');
  const [showRadar, setShowRadar] = useState(false);
  const [detourHotelId, setDetourHotelId] = useState('');
  const [mobileTab, setMobileTab] = useState('info');

  const hotelSupplyBundle = useMemo(
    () =>
      spot?.category === '飯店' && Array.isArray(allSpots) && allSpots.length > 0
        ? extractHotelSupplyBundle(spot, allSpots, 600)
        : null,
    [spot, allSpots]
  );

  const livingProfile = useMemo(
    () =>
      showRadar && spot?.category === '飯店' && Array.isArray(allSpots) && allSpots.length > 0
        ? computeLivingCircleProfile(spot, allSpots, stations)
        : null,
    [showRadar, spot, allSpots, stations]
  );

  const activeDetourHotel = useMemo(() => {
    if (!spot || spot.category === '飯店' || savedHotels.length === 0) return null;
    return savedHotels.find((h) => h.id === detourHotelId) || savedHotels[0];
  }, [spot, savedHotels, detourHotelId]);

  const detourResult = useMemo(
    () =>
      activeDetourHotel && spot && Array.isArray(allSpots) && allSpots.length > 0
        ? findDetourSupplies(spot, activeDetourHotel, allSpots, { maxDetourMeters: 250 })
        : null,
    [activeDetourHotel, spot, allSpots]
  );

  if (!spot) return null;

  const safeRefUrl = sanitizeHttpUrl(spot.referenceUrl);
  const safeBookingUrl = sanitizeHttpUrl(spot.bookingUrl);
  const safeTelHref = sanitizeTelHref(spot.phone);
  const openStatusMeta = evaluateJapanOpenStatus(spot.openingHours);
  const closingSoonAlert = getClosingSoonAlert(spot.openingHours);
  const coordConfidence = getCoordConfidenceMeta(spot);
  const diningNuanceTags = extractDiningNuanceTags(spot);
  const taxFreeRule = spot.category === '購物藥妝' ? matchTaxFreeBrandRule(spot) : null;
  const taxFreePlatform = taxFreeRule ? TAX_FREE_PLATFORMS[taxFreeRule.platformId] : null;
  const safeTaxFreeCouponUrl = taxFreeRule?.couponUrl ? sanitizeHttpUrl(taxFreeRule.couponUrl) : '';
  const feedbackIssueUrl =
    !spot.isExternal && !spot.isCustom
      ? `https://github.com/imhahac/japan-travel-map-guide/issues/new?title=${encodeURIComponent(
          `[資料回報] ${spot.name} (${spot.id})`
        )}&body=${encodeURIComponent(
          `地標 ID：\`${spot.id}\`\n店名：${spot.name}\n座標：${spot.lat}, ${spot.lng}\n座標來源/精度：${spot.coordSource || 'unknown'} / ${spot.coordPrecision || 'unknown'}\n地址：${spot.address || '未填'}\n\n問題類型（請勾選）：\n- [ ] 已歇業 / 搬遷\n- [ ] 地圖定位偏移\n- [ ] 營業時間 / 電話有誤\n- [ ] 退稅資訊有誤\n\n補充說明：\n`
        )}`
      : '';

  return (
    <div className="selected-spot-inspector">
      <div className="inspector-card" data-mobile-tab={mobileTab}>
        <div className="inspector-header">
          <span
            className={`inspector-badge ${
              spot.isExternal || spot.isCustom ? 'external' : ''
            }`}
          >
            <span>
              {spot.isExternal
                ? '🌐 外部地點（未收錄）'
                : spot.isCustom
                  ? '⭐ 自訂私房點'
                  : '📍 地圖選取商家'}
            </span>
            {!spot.isExternal && !spot.isCustom && (
              <>
                <span style={{ opacity: 0.75 }}>•</span>
                <span>{spot.brand || spot.category}</span>
                {spot.cuisine && (
                  <>
                    <span style={{ opacity: 0.75 }}>•</span>
                    <span>🍽️ {spot.cuisine}</span>
                  </>
                )}
              </>
            )}
          </span>
          <div className="inspector-header-actions">
            {onNavigateSpot && (
              <div className="inspector-nav-pair">
                <button
                  type="button"
                  className="inspector-icon-btn"
                  disabled={!canNavigatePrev}
                  onClick={() => onNavigateSpot(-1)}
                  title="上一間地標"
                  aria-label="上一間地標"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  className="inspector-icon-btn"
                  disabled={!canNavigateNext}
                  onClick={() => onNavigateSpot(1)}
                  title="下一間地標"
                  aria-label="下一間地標"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
            <button
              type="button"
              className={`inspector-icon-btn ${isFavorited ? 'favorited' : ''}`}
              onClick={() => onToggleFavorite?.(spot)}
              title={isFavorited ? '取消收藏' : '加入收藏'}
              aria-label="收藏此地標"
            >
              <Heart
                size={14}
                fill={isFavorited ? '#e11d48' : 'none'}
                color={isFavorited ? '#e11d48' : 'currentColor'}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inspector-close-btn"
              title="解除聚焦"
            >
              <X size={14} />
              <span>關閉</span>
            </button>
          </div>
        </div>

        <h3 className="inspector-title">{spot.name}</h3>
        {spot.nameJa && spot.nameJa !== spot.name && (
          <p className="inspector-subname">{spot.nameJa}</p>
        )}

        {/* 手機專屬：固定 3 大單手動作按鈕 + 3 分頁（告別滑 5 屏！） */}
        <div className="inspector-mobile-sticky-bar mobile-only">
          <div className="inspector-mobile-quick-actions">
            <a
              href={buildWalkingNavUrl(spot, null, true)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-action btn-primary"
            >
              <Navigation size={15} />
              <span>導航</span>
            </a>
            {onOpenEmbedPreview && (
              <button
                type="button"
                className="btn-action btn-secondary"
                onClick={() => onOpenEmbedPreview(spot, 'streetview')}
              >
                <Eye size={15} />
                <span>街景</span>
              </button>
            )}
            <button
              type="button"
              className="btn-action btn-secondary"
              onClick={() => onToggleFavorite?.(spot)}
            >
              <Heart
                size={15}
                fill={isFavorited ? '#e11d48' : 'none'}
                color={isFavorited ? '#e11d48' : 'currentColor'}
              />
              <span>{isFavorited ? '已存' : '收藏'}</span>
            </button>
          </div>
          <div className="inspector-mobile-tabs" role="tablist" aria-label="店家詳情分頁">
            {[
              { id: 'info', label: '資訊' },
              { id: 'circle', label: '生活圈' },
              { id: 'notes', label: '筆記' }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={mobileTab === t.id}
                className={`inspector-mobile-tab-btn ${mobileTab === t.id ? 'active' : ''}`}
                onClick={() => {
                  setMobileTab(t.id);
                  if (t.id === 'circle' && spot.category === '飯店') {
                    setShowRadar(true);
                  }
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="inspector-sec inspector-sec-info">
        {/* Address with 1-click Copy */}
        <div className="inspector-address-row">
          <MapPin size={13} className="inspector-pin-icon" />
          <span className="inspector-address-text">
            {spot.address || `${spot.prefecture} (無詳細地址)`}
          </span>
          {spot.address && (
            <button
              type="button"
              className="inspector-copy-btn"
              onClick={() => onCopyAddress?.(spot.address)}
              title="複製地址"
            >
              {copiedAddress ? <Check size={12} /> : <Copy size={12} />}
              <span>{copiedAddress ? '已複製' : '複製'}</span>
            </button>
          )}
        </div>

        {/* Nearest Station + Coord Confidence + Closing-Soon + Bilingual Dining Nuance */}
        {(coordConfidence || closingSoonAlert || diningNuanceTags.length > 0) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.45rem' }}>
            {closingSoonAlert && (
              <span
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '999px',
                  background: '#fef3c7',
                  color: '#92400e',
                  border: '1px solid #fcd34d'
                }}
              >
                ⏰ {closingSoonAlert.label}
              </span>
            )}
            {coordConfidence && (
              <span
                title={coordConfidence.title}
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 600,
                  padding: '2px 8px',
                  borderRadius: '999px',
                  background:
                    coordConfidence.level === 'high'
                      ? '#ecfdf5'
                      : coordConfidence.level === 'medium'
                        ? '#eff6ff'
                        : '#fff7ed',
                  color:
                    coordConfidence.level === 'high'
                      ? '#047857'
                      : coordConfidence.level === 'medium'
                        ? '#1d4ed8'
                        : '#c2410c',
                  border:
                    coordConfidence.level === 'high'
                      ? '1px solid #a7f3d0'
                      : coordConfidence.level === 'medium'
                        ? '1px solid #bfdbfe'
                        : '1px solid #fed7aa'
                }}
              >
                {coordConfidence.level === 'high' ? '✓ ' : coordConfidence.level === 'low' ? '⚠ ' : '◎ '}
                {coordConfidence.label}
              </span>
            )}
            {diningNuanceTags.map((tag) => (
              <span
                key={tag.id}
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 600,
                  padding: '2px 7px',
                  borderRadius: '999px',
                  background: '#f8fafc',
                  color: '#334155',
                  border: '1px solid #cbd5e1'
                }}
              >
                {tag.label}
              </span>
            ))}
          </div>
        )}

        {/* Nearest Station */}
        {spot.nearestStation && (
          <div className="inspector-station-pill">
            <Train size={13} />
            <span>
              {spot.nearestStation === '周邊生活圈' ? (
                <>
                  <strong>{spot.nearestStation}</strong>（周邊 2.5km 內無主要鐵道車站）
                </>
              ) : (
                <>
                  鄰近 <strong>{spot.nearestStation}</strong>
                  {Number.isFinite(Number(spot.walkMinutes)) && Number(spot.walkMinutes) > 0
                    ? ` (步行約 ${Number(spot.walkMinutes)} 分鐘)`
                    : ''}
                </>
              )}
            </span>
          </div>
        )}

        {/* Structured Opening Hours, Status Notice & Clickable Phone */}
        {(spot.statusNote || spot.openingHours || spot.phone) && (
          <div className="inspector-meta-rows">
            {spot.statusNote && (
              <div className="spot-status-warning">
                ⚠️ {spot.status === 'closing_soon' ? '閉店預告' : '營業異動'}：{spot.statusNote}
              </div>
            )}
            {spot.openingHours && (
              <div
                className={`inspector-hours-row ${
                  /24小時|24時間/.test(spot.openingHours) ? 'is-24h' : ''
                }`}
              >
                <Clock size={13} className="inspector-meta-icon" />
                <span>營業時間：{spot.openingHours}</span>
                {openStatusMeta.label && (
                  <span className={`jst-open-badge status-${openStatusMeta.status}`}>
                    {openStatusMeta.label}
                  </span>
                )}
              </div>
            )}
            {safeTelHref ? (
              <a href={safeTelHref} className="inspector-phone-link" title="撥打門市電話">
                <Phone size={13} className="inspector-meta-icon" />
                <span>{spot.phone}</span>
              </a>
            ) : spot.phone ? (
              <span className="inspector-phone-link">
                <Phone size={13} className="inspector-meta-icon" />
                <span>{spot.phone}</span>
              </span>
            ) : null}
          </div>
        )}

        </div>
        <div className="inspector-sec inspector-sec-circle">
        {!(spot.category === '飯店' && hotelSupplyBundle) && !(spot.category !== '飯店' && activeDetourHotel && detourResult) && !onOpenLivingHelper && (
          <p className="inspector-circle-empty mobile-only">
            收藏一間目標飯店後，系統會自動計算從此地回飯店繞路 250m 內的順路超商、藥妝與宵夜補給。
          </p>
        )}
        <HotelSupplyBundleCard
          bundle={hotelSupplyBundle}
          sharedPreview={sharedPreview}
          onBatchAddToGroup={onBatchAddToGroup}
          onSelectSpot={onSelectSpot}
        />

        {spot.category === '飯店' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
              <button
                type="button"
                className="chip-mini-btn"
                onClick={() => setShowRadar((prev) => !prev)}
                aria-expanded={showRadar}
              >
                {showRadar ? '收合生活圈雷達' : '📊 7維生活圈便利度雷達'}
              </button>
              {onOpenLivingHelper && (
                <button type="button" className="chip-mini-btn" onClick={() => onOpenLivingHelper(spot)}>
                  🧰 生活圈小幫手
                </button>
              )}
            </div>
            {showRadar && livingProfile && (
              <LivingCircleRadar
                series={[{ label: spot.name, profile: livingProfile }]}
                size={210}
                showBreakdown
                onSelectSpot={onSelectSpot}
              />
            )}
          </div>
        )}

        {spot.category !== '飯店' && activeDetourHotel && detourResult && (
          <DetourSupplyCard
            result={detourResult}
            hotelName={activeDetourHotel.name}
            availableHotels={savedHotels}
            onSelectHotel={(h) => setDetourHotelId(h.id)}
            onSelectSpot={onSelectSpot}
          />
        )}

        {spot.category !== '飯店' && onOpenLivingHelper && (
          <button
            type="button"
            className="chip-mini-btn"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => onOpenLivingHelper(spot)}
          >
            🧰 查周邊寄物櫃 / ATM / 醫院
          </button>
        )}

        </div>
        <div className="inspector-sec inspector-sec-info">
        {taxFreeRule && (
          <div className={`inspector-taxfree-card ${taxFreeRule.zeroFeeEligible ? 'is-zero' : ''}`}>
            <div className="inspector-taxfree-head">
              <strong>
                🧾 {taxFreePlatform?.name || '退稅系統'} · 手續費{' '}
                {taxFreeRule.zeroFeeEligible
                  ? '0%'
                  : taxFreeRule.feeType === 'fixed_jpy'
                    ? `定額 ¥${taxFreeRule.feeValue}`
                    : `${taxFreeRule.feeValue}%`}
              </strong>
              {onOpenCurrencyModal && (
                <button
                  type="button"
                  className="inspector-taxfree-btn"
                  onClick={() => onOpenCurrencyModal(spot, 'calc')}
                >
                  試算＆避坑 →
                </button>
              )}
            </div>
            <p className="inspector-taxfree-note">{taxFreeRule.feeNote}</p>
            {/24小時|24時間|24H|24\/7/i.test(`${spot.openingHours || ''} ${spot.notes || ''} ${spot.tags || ''}`) && (
              <p className="inspector-taxfree-note is-midnight-warning">
                ⏰ 深夜購物提醒：24H 門市之「一類醫藥品藥師駐店」與部分獨立退稅櫃檯可能於 21:00～22:00 停止受理，深夜結帳前請先確認現場標示。
              </p>
            )}
            {taxFreeRule.couponSummary && (
              <div className="inspector-taxfree-coupon">
                <span>🎟️ {taxFreeRule.couponSummary}</span>
                {safeTaxFreeCouponUrl && (
                  <a
                    href={safeTaxFreeCouponUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inspector-taxfree-coupon-link"
                  >
                    領券／說明 ↗
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        </div>
        <div className="inspector-sec inspector-sec-notes">
        {/* Personal Short Note for Saved / Shared Spot */}
        {sharedPreview?.notes?.[spot.id] ? (
          <div className="inspector-note-readonly">
            <StickyNote size={13} />
            <span>旅伴備註：{sharedPreview.notes[spot.id]}</span>
          </div>
        ) : isInActiveGroup && activeGroup ? (
          <>
            <div className="inspector-note-editor">
              <StickyNote size={13} className="note-icon" />
              <input
                type="text"
                placeholder={`在「${activeGroup.name}」加上備忘（如：預約 19:00）`}
                value={activeGroup.notes?.[spot.id] || ''}
                maxLength={MAX_NOTE_LEN}
                onChange={(e) => onUpdateNote?.(spot.id, e.target.value)}
              />
            </div>
            {onUpdateSchedule && (() => {
              const entry = activeGroup.schedule?.[spot.id] || {};
              const conflictMsg = checkScheduleConflict(spot, entry);
              return (
                <div className="spot-schedule-inline-editor">
                  <span className="spot-schedule-label">
                    <Calendar size={12} /> 排程
                  </span>
                  <select
                    aria-label="設定行程天數"
                    value={entry.day || ''}
                    onChange={(e) => {
                      const nextDay = e.target.value ? Number(e.target.value) : null;
                      onUpdateSchedule(spot.id, { day: nextDay, slot: nextDay ? (entry.slot || '') : '' });
                    }}
                  >
                    <option value="">不限日</option>
                    {Array.from({ length: MAX_SCHEDULE_DAY }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        Day {d}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="設定行程時段"
                    value={entry.slot || ''}
                    disabled={!entry.day}
                    onChange={(e) => onUpdateSchedule(spot.id, { day: entry.day, slot: e.target.value })}
                  >
                    <option value="">全天 / 不限時段</option>
                    {SCHEDULE_SLOTS.map((sl) => (
                      <option key={sl} value={sl}>
                        {SCHEDULE_SLOT_LABELS[sl]}
                      </option>
                    ))}
                  </select>
                  {conflictMsg && (
                    <span className="schedule-conflict-badge" title={conflictMsg}>
                      ⚠️ {conflictMsg}
                    </span>
                  )}
                </div>
              );
            })()}
          </>
        ) : null}

        {/* Reference URL Editor for Saved Custom Spot (Tabelog / IG / Website) */}
        {spot.isCustom && isInActiveGroup && !sharedPreview && (
          <div className="inspector-url-editor-wrap">
            <div className="inspector-note-editor inspector-url-editor">
              <Link2 size={13} className="note-icon" />
              <input
                type="url"
                placeholder="貼上 Tabelog / IG / 官網連結（選填，https://...）"
                value={urlDraft}
                maxLength={MAX_CUSTOM_URL_LEN}
                onChange={(e) => {
                  const val = e.target.value;
                  setUrlDraft(val);
                  setUrlError('');
                  const trimmed = val.trim();
                  if (!trimmed) {
                    onUpdateCustomUrl?.(spot.id, '');
                    return;
                  }
                  const cleaned = cleanReferenceUrl(trimmed, MAX_CUSTOM_URL_LEN);
                  if (cleaned) {
                    onUpdateCustomUrl?.(spot.id, cleaned);
                  }
                }}
                onBlur={() => {
                  const trimmed = urlDraft.trim();
                  if (!trimmed) {
                    setUrlError('');
                    return;
                  }
                  const cleaned = cleanReferenceUrl(trimmed, MAX_CUSTOM_URL_LEN);
                  if (cleaned) {
                    setUrlDraft(cleaned);
                    onUpdateCustomUrl?.(spot.id, cleaned);
                    setUrlError('');
                  } else {
                    setUrlError('請輸入以 https:// 開頭的完整有效網址');
                  }
                }}
              />
              {isTabelogUrl(urlDraft) && (
                <span className="tabelog-detected-pill">🍽️ Tabelog</span>
              )}
            </div>
            {urlError && <div className="inspector-url-error">{urlError}</div>}
          </div>
        )}

        </div>
        <div className="inspector-sec inspector-sec-info">
        {/* Action Buttons: Primary Street Actions vs Secondary Tools */}
        <div className="inspector-actions">
          <div className="inspector-actions-primary">
            {(spot.isExternal || spot.isCustom) && (
              <button
                type="button"
                className={`btn-action ${isInActiveGroup ? 'btn-secondary' : 'btn-custom-save'}`}
                onClick={() => onToggleFavorite?.(spot)}
              >
                <Star size={14} fill={isInActiveGroup ? '#7c3aed' : 'none'} />
                <span>{isInActiveGroup ? '已存私房點' : '存成私房點'}</span>
              </button>
            )}

            <a
              href={buildWalkingNavUrl(spot, null, true)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-action btn-primary"
              title="從手機目前所在位置步行導航前往"
            >
              <Navigation size={14} />
              <span>步行導航</span>
            </a>

            {selectedStation && (
              <a
                href={buildWalkingNavUrl(spot, selectedStation, false)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-action btn-secondary"
                title={`以目前選取的「${selectedStation.name}」為起點規劃步行路線`}
              >
                <Train size={14} />
                <span>從車站出發</span>
              </a>
            )}

            {onOpenTaxiCard && (
              <button
                type="button"
                className="btn-action btn-secondary"
                onClick={() => onOpenTaxiCard(spot)}
                title="全螢幕放大顯示日文店名與地址，方便搭計程車給司機看"
              >
                <CarFront size={14} />
                <span>計程車卡</span>
              </button>
            )}

            {onOpenPhrasebook && (
              <button
                type="button"
                className="btn-action btn-secondary"
                onClick={() => onOpenPhrasebook(spot)}
                title="100% 離線日語指差溝通卡（點餐／退稅／寄放行李）"
              >
                <Languages size={14} />
                <span>日語溝通卡</span>
              </button>
            )}

            {onOpenCurrencyModal && (spot.category === '購物藥妝' || spot.category === '便利商店') && (
              <button
                type="button"
                className="btn-action btn-secondary"
                onClick={() => onOpenCurrencyModal(spot, 'calc')}
                title="離線計算新制實拿淨退稅、手續費與 ¥5,000 湊單"
              >
                <Calculator size={14} />
                <span>退稅／試算</span>
              </button>
            )}
          </div>

          <div className="inspector-actions-secondary">
            {spot.category === '飯店' && onToggleCompare && (
              <button
                type="button"
                className={`btn-action ${isCompared ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => onToggleCompare(spot)}
              >
                <Scale size={13} />
                <span>{isCompared ? '已加入比較' : 'PK 比較'}</span>
              </button>
            )}

            {onOpenEmbedPreview && Number.isFinite(spot.lat) && Number.isFinite(spot.lng) && (
              <button
                type="button"
                className="btn-action btn-secondary"
                onClick={() => onOpenEmbedPreview(spot, 'streetview')}
                title="預覽 Google 360° 街景外觀與官方商家卡"
              >
                <Eye size={13} />
                <span>360° 街景</span>
              </button>
            )}

            {onToggleVisited && (
              <button
                type="button"
                className={`btn-action ${isVisited ? 'btn-visited-active' : 'btn-secondary'}`}
                onClick={() => onToggleVisited(spot)}
                title={isVisited ? '取消已去過標記' : '標記為已去過'}
              >
                <CheckCircle2 size={13} />
                <span>{isVisited ? '已去過' : '標記去過'}</span>
              </button>
            )}

            {onShareSpot && !spot.isExternal && (
              <button
                type="button"
                className="btn-action btn-secondary"
                onClick={() => onShareSpot(spot)}
                title="複製此地標直達分享連結"
              >
                <Share2 size={13} />
                <span>分享此店</span>
              </button>
            )}

            {safeRefUrl ? (
              isTabelogUrl(safeRefUrl) ? (
                <a
                  href={safeRefUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-action btn-tabelog"
                >
                  <Utensils size={13} />
                  <span>開啟 Tabelog</span>
                </a>
              ) : (
                <>
                  <a
                    href={safeRefUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-action btn-secondary"
                  >
                    <Link2 size={13} />
                    <span>參考連結</span>
                  </a>
                  <a
                    href={buildTabelogSpotSearchUrl(spot)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-action btn-tabelog"
                  >
                    <Utensils size={13} />
                    <span>Tabelog</span>
                  </a>
                </>
              )
            ) : spot.category === 'Tabelog名店' && safeBookingUrl ? (
              <a
                href={safeBookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-action btn-tabelog"
              >
                <Utensils size={13} />
                <span>Tabelog 原店頁面</span>
              </a>
            ) : spot.category === '美食餐廳' || spot.category === '米其林餐廳' || spot.category === 'Tabelog名店' || spot.isExternal || spot.isCustom ? (
              <a
                href={buildTabelogSpotSearchUrl(spot)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-action btn-tabelog"
              >
                <Utensils size={13} />
                <span>Tabelog 查評分</span>
              </a>
            ) : null}

            {spot.category === 'Tabelog名店' && safeBookingUrl ? null : safeBookingUrl ? (
              <a
                href={safeBookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-action btn-secondary"
              >
                <ExternalLink size={13} />
                <span>前往官網</span>
              </a>
            ) : (
              <a
                href={buildGoogleMapSearchUrl(spot)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-action btn-secondary"
              >
                <Globe size={13} />
                <span>Google Maps</span>
              </a>
            )}

            {feedbackIssueUrl && (
              <a
                href={feedbackIssueUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-action btn-secondary inspector-feedback-btn"
                title="透過 GitHub Issue 回報歇業、座標偏移或營業時間錯誤"
              >
                <Flag size={13} />
                <span>回報錯誤</span>
              </a>
            )}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
