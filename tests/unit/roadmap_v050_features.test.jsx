import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

import { evaluateJapanOpenStatus } from '../../src/utils/features.js';
import { spotMatchesContextScene } from '../../src/utils/contextModes.js';
import { parseFilterUrlParams, buildFilterUrlSearch } from '../../src/utils/urlState.js';
import { matchesSpotQuery, searchMapEntities } from '../../src/utils/search.js';
import { compareHotelsSurrounding } from '../../src/utils/hotelCompare.js';
import {
  loadCollectionsState,
  saveCollectionsState,
  setSpotScheduleInGroup,
  toggleSpotInGroup,
  checkScheduleConflict,
  exportGroupToCsv,
  exportCollectionsJson,
  mergeImportedCollectionsJson
} from '../../src/utils/collections.js';
import { PHRASEBOOK_CATEGORIES } from '../../src/constants/phrasebook.js';
import { computeTravelAchievements, renderAchievementCardDataUrl } from '../../src/utils/achievementCard.js';
import {
  normalizeTextForJapaneseTts,
  pickJapaneseVoice,
  speakJapanesePhrase,
  stopJapaneseSpeech
} from '../../src/utils/speech.js';
import HotelCompareModal from '../../src/components/HotelCompareModal.jsx';
import PhrasebookModal from '../../src/components/PhrasebookModal.jsx';
import SpotInspector from '../../src/components/SpotInspector.jsx';
import SpotCard from '../../src/components/SpotCard.jsx';
import MapSearchBar from '../../src/components/MapSearchBar.jsx';

describe('v0.5.0 Roadmap: Bug Fixes & Feature Upgrades', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('1. evaluateJapanOpenStatus 應依日本時間 (JST) 保守判斷營業狀態', () => {
    // 2026-12-14T05:00:00Z === 2026-12-14 14:00 JST (Mon)
    const mon1400Jst = new Date('2026-12-14T05:00:00Z');
    // 2026-12-14T14:30:00Z === 2026-12-14 23:30 JST (Mon)
    const mon2330Jst = new Date('2026-12-14T14:30:00Z');
    // 2026-12-14T16:00:00Z === 2026-12-15 01:00 JST (Tue)
    const tue0100Jst = new Date('2026-12-14T16:00:00Z');

    expect(evaluateJapanOpenStatus('24小時營業', mon2330Jst).status).toBe('open_24h');
    expect(evaluateJapanOpenStatus('11:00～22:00', mon1400Jst).status).toBe('open');
    expect(evaluateJapanOpenStatus('11:00～22:00', mon2330Jst).status).toBe('closed');
    expect(evaluateJapanOpenStatus('18:00～02:00', tue0100Jst).status).toBe('open');

    // 不確定/例外交給 unknown，避免誤導；具體 L.O. 與日文星期則精準判斷
    expect(evaluateJapanOpenStatus('不定休', mon1400Jst).status).toBe('unknown');
    expect(evaluateJapanOpenStatus('11:00～22:00 ※售完為止', mon1400Jst).status).toBe('unknown');
    expect(evaluateJapanOpenStatus('11:00～22:00 (L.O. 21:30)', mon1400Jst).status).toBe('open');
    // 2026-12-14 21:20 JST (Mon) -> 21:30 L.O. 前 10 分鐘應顯示 closing_soon
    const mon2120Jst = new Date('2026-12-14T12:20:00Z');
    expect(evaluateJapanOpenStatus('11:00～22:00 (L.O. 21:30)', mon2120Jst).status).toBe('closing_soon');
    // 複合午休制與日文星期 (月～金)
    const splitHours = '月～金 11:30～14:30(L.O.14:00) / 17:30～22:00(L.O.21:30)';
    expect(evaluateJapanOpenStatus(splitHours, new Date('2026-12-14T06:30:00Z')).status).toBe('closed'); // 15:30 JST 中休み
    expect(evaluateJapanOpenStatus(splitHours, new Date('2026-12-14T10:00:00Z')).status).toBe('open'); // 19:00 JST 晚餐
    // 2026-11-23 JST 為日本勤勞感謝之日 (祝日)
    expect(evaluateJapanOpenStatus('土日祝 10:00～20:00', new Date('2026-11-23T03:00:00Z')).status).toBe('open');
    expect(evaluateJapanOpenStatus('平日 10:00～20:00', new Date('2026-11-23T03:00:00Z')).status).toBe('closed');
  });

  it('2. contextModes 與 urlState 應精準過濾深夜／雨天／機場快線並往返同步網址參數', () => {
    const donki = { category: '購物藥妝', brand: '唐吉訶德', openingHours: '24小時營業', walkMinutes: 4, nearestStation: '新宿站' };
    const streetCafe = { category: '美食餐廳', brand: 'Blue Bottle', name: '藍瓶清澄白河', openingHours: '08:00～17:00', walkMinutes: 9, nearestStation: '清澄白河站' };
    const chikaShop = { category: '購物藥妝', brand: 'UNIQLO', name: 'UNIQLO 新宿地下街店', address: '東京都新宿区西新宿1 小田急エース', walkMinutes: 2, nearestStation: '新宿站' };

    expect(spotMatchesContextScene(donki, 'late_night')).toBe(true);
    expect(spotMatchesContextScene(streetCafe, 'late_night')).toBe(false);
    expect(spotMatchesContextScene(chikaShop, 'rainy_indoor')).toBe(true);
    expect(spotMatchesContextScene({ ...chikaShop, walkMinutes: 6 }, 'rainy_indoor')).toBe(false);
    expect(spotMatchesContextScene(donki, 'airport_arrival')).toBe(true);
    expect(spotMatchesContextScene(streetCafe, 'airport_arrival')).toBe(false);

    const parsed = parseFilterUrlParams('?cat=美食餐廳&scene=late_night&open=1');
    expect(parsed.contextScene).toBe('late_night');
    expect(parsed.openNowOnly).toBe(true);
    expect(parseFilterUrlParams('?scene=invalid')).toBeNull();

    const qs = buildFilterUrlSearch({
      selectedCategory: '美食餐廳',
      contextScene: 'rainy_indoor',
      openNowOnly: true
    });
    expect(qs).toContain('scene=rainy_indoor');
    expect(qs).toContain('open=1');
  });

  it('3. 羅馬拼音與英文關鍵字應可搜尋中文店名與車站', () => {
    const ichiran = { id: 's1', name: '一蘭 新宿中央東口店', brand: '一蘭', category: '美食餐廳', nearestStation: '新宿站', address: '東京都新宿区新宿3' };
    const donki = { id: 's2', name: '唐吉訶德 銀座本館', brand: '唐吉訶德', category: '購物藥妝', nearestStation: '新橋站', address: '東京都中央区銀座8' };

    expect(matchesSpotQuery(ichiran, 'ichiran')).toBe(true);
    expect(matchesSpotQuery(ichiran, 'shinjuku')).toBe(true);
    expect(matchesSpotQuery(donki, 'donki')).toBe(true);

    const hits = searchMapEntities('shinjuku', {
      stations: [{ name: '新宿站', pref: '東京都', lat: 35.69, lng: 139.7 }],
      airports: [],
      spots: [ichiran, donki]
    });
    expect(hits.stations.some((h) => h.name === '新宿站')).toBe(true);
    expect(hits.spots.some((h) => h.id === 's1')).toBe(true);
  });

  it('4. 飯店黃金三角 4 維度應計入 Tabelog 名店、深夜、米其林與購物品牌並繪製 PK 視窗', () => {
    const hotelA = {
      id: 'h-a',
      name: '東橫INN 東京站新大橋前',
      brand: '東橫INN',
      category: '飯店',
      prefecture: '東京都',
      nearestStation: '東京站',
      walkMinutes: 4,
      lat: 35.6812,
      lng: 139.7671
    };
    const hotelB = {
      id: 'h-b',
      name: '郊區飯店',
      brand: 'APA飯店',
      category: '飯店',
      prefecture: '千葉縣',
      nearestStation: '稻毛站',
      walkMinutes: 9,
      lat: 35.637,
      lng: 140.092
    };
    const nearbySpots = [
      { id: 't1', category: 'Tabelog名店', brand: '百名店', lat: 35.6815, lng: 139.7675 },
      { id: 'm1', category: '米其林餐廳', brand: '米其林一星', lat: 35.6820, lng: 139.7680 },
      { id: 'd1', category: '購物藥妝', brand: '唐吉訶德', openingHours: '24小時營業', lat: 35.6814, lng: 139.7674 },
      { id: 'u1', category: '購物藥妝', brand: 'UNIQLO', lat: 35.6818, lng: 139.7678 },
      { id: 'c1', category: '便利商店', brand: '7-ELEVEN', lat: 35.6813, lng: 139.7672 }
    ];

    const res = compareHotelsSurrounding([hotelA, hotelB], nearbySpots, [], 500);
    expect(res.items[0].foodCount).toBe(2); // Tabelog名店 + 米其林餐廳
    expect(res.items[0].lateNightCount).toBe(2); // Donki + 7-11
    expect(res.items[0].gourmetPrestigeCount).toBe(2);
    expect(res.items[0].shoppingBrandCount).toBe(2); // Donki + UNIQLO
    expect(res.items[0].isAirportHub).toBe(true);
    expect(res.items[0].goldenScore).toBeGreaterThan(res.items[1].goldenScore);
    expect(res.winners.goldenScore.has('h-a')).toBe(true);

    render(
      <HotelCompareModal
        isOpen
        hotels={[hotelA, hotelB]}
        allSpots={nearbySpots}
        stations={[]}
        onClose={() => {}}
      />
    );
    expect(screen.getByText('黃金三角總評分')).toBeInTheDocument();
    expect(screen.getByText(/1km 米其林\/Tabelog/)).toBeInTheDocument();
  });

  it('5. 行程 Day/時段排程應支援衝突偵測、持久化、移除清理與 CSV 匯出', () => {
    let state = loadCollectionsState();
    state = toggleSpotInGroup(state, 'default', 'spot-lunch');
    state = setSpotScheduleInGroup(state, 'default', 'spot-lunch', { day: 2, slot: 'dinner' });
    saveCollectionsState(state);

    const reloaded = loadCollectionsState();
    expect(reloaded.groups[0].schedule['spot-lunch']).toEqual({ day: 2, slot: 'dinner' });

    const conflict = checkScheduleConflict({ openingHours: '11:00～15:00' }, { day: 2, slot: 'dinner' });
    expect(conflict).toContain('晚餐時段可能與營業時間');
    expect(checkScheduleConflict({ openingHours: '11:00～15:00' }, { day: 2, slot: 'lunch' })).toBeNull();
    expect(checkScheduleConflict({ openingHours: '24小時營業' }, { day: 2, slot: 'night' })).toBeNull();

    const csv = exportGroupToCsv(
      reloaded.groups[0],
      new Map([['spot-lunch', { id: 'spot-lunch', name: '午餐名店', prefecture: '東京都' }]])
    );
    expect(csv).toContain('Day 2');
    expect(csv).toContain('晚餐');

    const afterRemove = toggleSpotInGroup(reloaded, 'default', 'spot-lunch');
    expect(afterRemove.groups[0].schedule['spot-lunch']).toBeUndefined();
  });

  it('6. 旅途成就統計、純向量 Canvas 匯出、指差溝通卡與 UI 按鈕整合', () => {
    const spots = [
      { id: '1', category: 'Tabelog名店', name: 'A', prefecture: '東京都', openingHours: '11:00～15:00' },
      { id: '2', category: '米其林餐廳', name: 'B', prefecture: '京都府' },
      { id: '3', category: '飯店', name: 'C', prefecture: '大阪府' }
    ];
    const ach = computeTravelAchievements(spots, ['1', '3']);
    expect(ach.totalVisited).toBe(2);
    expect(ach.milestones.find((m) => m.key === 'tabelog')?.visited).toBe(1);
    expect(ach.milestones.find((m) => m.key === 'hotel')?.visited).toBe(1);

    // Canvas fallback test under jsdom without throwing
    expect(() => renderAchievementCardDataUrl(ach, '東京行')).not.toThrow();

    // Phrasebook categories check: at least 5 categories including 打招呼/餐廳/住宿/搭車/購物 & >=10 phrases per category
    const ids = PHRASEBOOK_CATEGORIES.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(['greeting', 'restaurant', 'hotel', 'transit', 'shopping', 'emergency']));
    for (const cat of PHRASEBOOK_CATEGORIES) {
      expect(cat.phrases.length).toBeGreaterThanOrEqual(10);
      for (const p of cat.phrases) {
        expect(p.zh.trim().length).toBeGreaterThan(0);
        expect(p.ja.trim().length).toBeGreaterThan(0);
        expect(p.romaji.trim().length).toBeGreaterThan(0);
      }
    }

    // Export / Import JSON roundtrip preserves schedule entries
    let schedState = toggleSpotInGroup(loadCollectionsState(), 'default', 'h1');
    schedState = setSpotScheduleInGroup(schedState, schedState.activeGroupId, 'h1', { day: 2, slot: 'dinner' });
    const exportedJson = exportCollectionsJson(schedState);
    const reimported = mergeImportedCollectionsJson(loadCollectionsState(), exportedJson);
    expect(reimported.state.groups[0].schedule.h1).toEqual({ day: 2, slot: 'dinner' });

    // PhrasebookModal defaults tab to hotel, supports search across categories & opens focus card
    const onClosePhrase = vi.fn();
    render(<PhrasebookModal isOpen spot={{ id: 'h1', category: '飯店', name: 'APA' }} onClose={onClosePhrase} />);
    expect(screen.getByRole('tab', { name: /住宿與櫃檯服務/ })).toHaveAttribute('aria-selected', 'true');
    const searchInput = screen.getByLabelText('搜尋日語溝通語句');
    fireEvent.change(searchInput, { target: { value: '末班車' } });
    expect(screen.getByText(/終電/)).toBeInTheDocument();
    fireEvent.change(searchInput, { target: { value: '' } });

    fireEvent.click(screen.getByText('我今天要入住，可以先寄放行李嗎？'));
    expect(screen.getByText('本日チェックイン予定です。荷物を預かっていただけますか？')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByText('返回清單')).not.toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClosePhrase).toHaveBeenCalledTimes(1);

    cleanup();

    // SpotInspector navigation + Phrasebook button + SpotCard schedule select
    const onNav = vi.fn();
    const onOpenPhrase = vi.fn();
    render(
      <SpotInspector
        spot={spots[0]}
        canNavigatePrev={false}
        canNavigateNext
        onNavigateSpot={onNav}
        onOpenPhrasebook={onOpenPhrase}
        onClose={() => {}}
      />
    );
    expect(screen.getByLabelText('上一間地標')).toBeDisabled();
    fireEvent.click(screen.getByLabelText('下一間地標'));
    expect(onNav).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole('button', { name: /日語溝通卡/ }));
    expect(onOpenPhrase).toHaveBeenCalledWith(spots[0]);

    cleanup();
    const onUpdateSchedule = vi.fn();
    render(
      <SpotCard
        spot={spots[0]}
        isVisited
        onToggleVisited={vi.fn()}
        onSelect={() => {}}
        routeIndex={0}
        totalRouteCount={1}
        scheduleEntry={{ day: 1, slot: 'dinner' }}
        onUpdateSchedule={onUpdateSchedule}
      />
    );
    expect(screen.getByLabelText('取消已去過標記').className).toContain('is-visited');
    expect(screen.getByText(/晚餐時段可能與營業時間/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('選擇行程天數'), { target: { value: '3' } });
    expect(onUpdateSchedule).toHaveBeenCalledWith('1', { day: 3, slot: 'dinner' });
  });

  it('7. MapSearchBar 應包含 Tabelog 名店快捷膠囊並避開彈窗快捷鍵衝突', () => {
    render(
      <>
        <div className="phrasebook-modal-backdrop" />
        <MapSearchBar
          stations={[]}
          airports={[]}
          spots={[]}
          onQuickCategory={vi.fn()}
          onSelectStation={vi.fn()}
          onSelectEntityFilter={vi.fn()}
          onSelectSpot={vi.fn()}
          onSubmitKeyword={vi.fn()}
          onToggleFavoritesOnly={vi.fn()}
          onToggleNearby={vi.fn()}
        />
      </>
    );
    expect(screen.getByRole('button', { name: /Tabelog 名店/ })).toBeInTheDocument();
    const input = screen.getByLabelText('搜尋地圖地標、車站、品牌或地區');
    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement).not.toBe(input);
  });

  it('8. 日語發音工具與 PhrasebookModal 語音控制應正確選聲、防護競爭並支援正常/慢速朗讀', () => {
    const origSynthDescriptor = Object.getOwnPropertyDescriptor(window, 'speechSynthesis');
    const origUtterance = globalThis.SpeechSynthesisUtterance;

    const spokenUtterances = [];
    const mockCancel = vi.fn();
    const mockSpeak = vi.fn((utt) => {
      spokenUtterances.push(utt);
      utt.onstart?.();
    });
    const jaKyoko = { lang: 'ja-JP', name: 'Kyoko', localService: true };
    const enVoice = { lang: 'en-US', name: 'Samantha', localService: true };

    class MockSpeechSynthesisUtterance {
      constructor(text) {
        this.text = text;
        this.lang = '';
        this.rate = 1;
        this.pitch = 1;
        this.voice = null;
        this.onstart = null;
        this.onend = null;
        this.onerror = null;
      }
    }

    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      writable: true,
      value: {
        speak: mockSpeak,
        cancel: mockCancel,
        getVoices: () => [enVoice, jaKyoko]
      }
    });
    globalThis.SpeechSynthesisUtterance = MockSpeechSynthesisUtterance;

    try {
      expect(pickJapaneseVoice([enVoice, { lang: 'ja-JP', name: 'Default', localService: false }, jaKyoko])).toBe(jaKyoko);
      expect(normalizeTextForJapaneseTts('大・中・小   サイズ')).toBe('大、中、小 サイズ');

      // Token protection: stale utterance onend must not overwrite newer utterance callbacks
      const onEndFirst = vi.fn();
      const onEndSecond = vi.fn();
      speakJapanesePhrase('ありがとうございます', { rate: 0.95, onEnd: onEndFirst });
      const firstUtt = spokenUtterances[0];
      speakJapanesePhrase('すみません', { rate: 0.72, onEnd: onEndSecond });
      const secondUtt = spokenUtterances[1];

      expect(firstUtt.lang).toBe('ja-JP');
      expect(firstUtt.voice).toBe(jaKyoko);
      expect(secondUtt.rate).toBe(0.72);

      firstUtt.onend?.();
      expect(onEndFirst).not.toHaveBeenCalled();
      secondUtt.onend?.();
      expect(onEndSecond).toHaveBeenCalledTimes(1);

      spokenUtterances.length = 0;
      mockSpeak.mockClear();
      mockCancel.mockClear();

      render(<PhrasebookModal isOpen spot={{ id: 'h1', category: '飯店', name: 'APA' }} onClose={vi.fn()} />);

      const itemSpeakBtn = screen.getByRole('button', { name: '朗讀 我今天要入住，可以先寄放行李嗎？' });
      fireEvent.click(itemSpeakBtn);
      expect(mockSpeak).toHaveBeenCalledTimes(1);
      expect(spokenUtterances[0].text).toBe('本日チェックイン予定です。荷物を預かっていただけますか？');
      expect(spokenUtterances[0].rate).toBe(0.95);

      // Clicking again while speaking acts as Stop toggle
      const stopBtn = screen.getByRole('button', { name: '停止朗讀 我今天要入住，可以先寄放行李嗎？' });
      fireEvent.click(stopBtn);
      expect(mockCancel).toHaveBeenCalled();

      // Open Focus Card and test normal + slow speed controls
      fireEvent.click(screen.getByText('我今天要入住，可以先寄放行李嗎？'));
      fireEvent.click(screen.getByRole('button', { name: '播放日語發音' }));
      expect(spokenUtterances[1].rate).toBe(0.95);
      // Switching to slow stops normal & launches 0.72x
      fireEvent.click(screen.getByRole('button', { name: '慢速跟讀' }));
      expect(spokenUtterances[2].rate).toBe(0.72);
    } finally {
      stopJapaneseSpeech();
      cleanup();
      if (origSynthDescriptor) {
        Object.defineProperty(window, 'speechSynthesis', origSynthDescriptor);
      } else {
        delete window.speechSynthesis;
      }
      if (origUtterance === undefined) {
        delete globalThis.SpeechSynthesisUtterance;
      } else {
        globalThis.SpeechSynthesisUtterance = origUtterance;
      }
    }
  });
});
