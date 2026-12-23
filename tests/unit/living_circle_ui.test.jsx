import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import LivingCircleRadar from '../../src/components/LivingCircleRadar.jsx';
import SmartQueryPreviewChips from '../../src/components/SmartQueryPreviewChips.jsx';
import JstAdvisorBar from '../../src/components/JstAdvisorBar.jsx';
import DetourSupplyCard from '../../src/components/DetourSupplyCard.jsx';
import LivingHelperSheet from '../../src/components/LivingHelperSheet.jsx';
import MobileOverlayControls from '../../src/components/MobileOverlayControls.jsx';
import VoiceSearchButton from '../../src/components/VoiceSearchButton.jsx';
import { computeLivingCircleProfile } from '../../src/utils/livingCircleScore.js';

describe('在地生活圈新元件 UI 測試', () => {
  it('LivingCircleRadar 渲染 SVG 雷達圖與 7 維度明細且可點擊代表門市', () => {
    const onSelectSpot = vi.fn();
    const anchor = { id: 'h1', name: '測試飯店', category: '飯店', lat: 35.6896, lng: 139.7004 };
    const spots = [
      anchor,
      { id: 'c1', name: 'FamilyMart 新宿', category: '便利商店', brand: 'FamilyMart', lat: 35.6899, lng: 139.7006 }
    ];
    const profile = computeLivingCircleProfile(anchor, spots, [{ name: '新宿站', lat: 35.6896, lng: 139.7004 }]);
    render(<LivingCircleRadar series={[{ label: anchor.name, profile }]} onSelectSpot={onSelectSpot} />);
    expect(screen.getByRole('img', { name: '生活圈便利度雷達圖' })).toBeInTheDocument();
    expect(screen.getByText(/超商機能/)).toBeInTheDocument();
    fireEvent.click(screen.getAllByTitle(/定位至最近的 FamilyMart 新宿/)[0]);
    expect(onSelectSpot).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1' }));
  });

  it('SmartQueryPreviewChips 觸發一鍵套用與純文字搜尋', () => {
    const onApply = vi.fn();
    const onKeepPlain = vi.fn();
    const parsed = {
      isSmart: true,
      rawQuery: '新宿 晚上11點 拉麵',
      remainingQuery: '',
      chips: [{ kind: 'station', label: '🚉 新宿站' }, { kind: 'targetHour', label: '23:00 營業' }]
    };
    render(<SmartQueryPreviewChips parsed={parsed} onApply={onApply} onKeepPlain={onKeepPlain} />);
    fireEvent.click(screen.getByText('一鍵套用以上條件'));
    expect(onApply).toHaveBeenCalledWith(parsed);
    fireEvent.click(screen.getByText('純文字搜尋'));
    expect(onKeepPlain).toHaveBeenCalledWith('新宿 晚上11點 拉麵');
  });

  it('JstAdvisorBar 顯示日本時段與一鍵推薦預設', () => {
    const onApplyPreset = vi.fn();
    render(<JstAdvisorBar onApplyPreset={onApplyPreset} />);
    expect(screen.getByText(/JST \d{2}:\d{2}/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '深夜急救' }));
    fireEvent.click(screen.getByText('🌙 深夜宵夜'));
    expect(onApplyPreset).toHaveBeenCalledWith(expect.objectContaining({ id: 'late_scene' }));
  });

  it('DetourSupplyCard 顯示繞路距離並觸發點擊', () => {
    const onSelectSpot = vi.fn();
    render(
      <DetourSupplyCard
        hotelName="APA 新宿"
        result={{
          directMeters: 420,
          tooClose: false,
          tooFar: false,
          maxDetourMeters: 250,
          gmapsUrl: 'https://www.google.com/maps/dir/?api=1&origin=1,2',
          items: [{ kind: 'cvs', kindLabel: '🏪 超商', detourMeters: 35, stars: 5, spot: { id: 'c1', name: 'Lawson 新宿' } }]
        }}
        onSelectSpot={onSelectSpot}
      />
    );
    fireEvent.click(screen.getByText('Lawson 新宿'));
    expect(onSelectSpot).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1' }));
    expect(screen.getByRole('link', { name: /Google Maps 經停回飯店導航/ })).toHaveAttribute('href', expect.stringContaining('google.com/maps/dir'));
  });

  it('LivingHelperSheet 渲染 4 大外部設施與 2 大站內工具', () => {
    const onOpenCurrencyModal = vi.fn();
    const onOpenPhrasebook = vi.fn();
    const onClose = vi.fn();
    render(
      <LivingHelperSheet
        isOpen
        anchor={{ name: '新宿站', nameJa: '新宿駅', lat: 35.6896, lng: 139.7004 }}
        onClose={onClose}
        onOpenCurrencyModal={onOpenCurrencyModal}
        onOpenPhrasebook={onOpenPhrasebook}
      />
    );
    expect(screen.getByText('投幣寄物櫃 (Coin Locker)')).toBeInTheDocument();
    expect(screen.getByText('7-11 / 郵局 ATM 提款')).toBeInTheDocument();
    fireEvent.click(screen.getByText('免稅 ¥5,000 湊單試算'));
    expect(onOpenCurrencyModal).toHaveBeenCalled();
    fireEvent.click(screen.getByText('日語指差溝通卡'));
    expect(onOpenPhrasebook).toHaveBeenCalled();
  });

  it('MobileOverlayControls 在 peek + 聚焦車站時顯示單手動作列，有預覽卡時互斥隱藏', () => {
    const onMobileQuickAction = vi.fn();
    const onOpenLivingHelper = vi.fn();
    const { rerender } = render(
      <MobileOverlayControls
        selectedSpot={null}
        selectedStation={{ name: '新宿站', lat: 35.6896, lng: 139.7004 }}
        mobileDrawerSnap="peek"
        isMobileDrawerPeek
        inBoundsCount={20}
        onSetDrawerSnap={vi.fn()}
        onClearSelectedSpot={vi.fn()}
        onMobileQuickAction={onMobileQuickAction}
        onOpenLivingHelper={onOpenLivingHelper}
      />
    );
    expect(screen.getByRole('toolbar', { name: '手機一鍵生活圈動作' })).toBeInTheDocument();
    fireEvent.click(screen.getByText('🏪 超商'));
    expect(onMobileQuickAction).toHaveBeenCalledWith('cvs');
    fireEvent.click(screen.getByText('🧰 小幫手'));
    expect(onOpenLivingHelper).toHaveBeenCalled();

    rerender(
      <MobileOverlayControls
        selectedSpot={{ id: 's1', name: '某間店', category: '美食餐廳' }}
        selectedStation={{ name: '新宿站', lat: 35.6896, lng: 139.7004 }}
        mobileDrawerSnap="peek"
        isMobileDrawerPeek
        inBoundsCount={20}
        onSetDrawerSnap={vi.fn()}
        onClearSelectedSpot={vi.fn()}
        onMobileQuickAction={onMobileQuickAction}
        onOpenLivingHelper={onOpenLivingHelper}
      />
    );
    expect(screen.queryByRole('toolbar', { name: '手機一鍵生活圈動作' })).toBeNull();
  });

  it('VoiceSearchButton 在不支援 SpeechRecognition 的環境下優雅隱藏', () => {
    const orig = window.SpeechRecognition;
    const origWebkit = window.webkitSpeechRecognition;
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;
    const { container } = render(<VoiceSearchButton onTranscript={vi.fn()} />);
    expect(container.firstChild).toBeNull();
    if (orig) window.SpeechRecognition = orig;
    if (origWebkit) window.webkitSpeechRecognition = origWebkit;
  });
});
