import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import {
  formatDistanceWalk,
  isLowAccuracy,
  getGeolocationErrorMessage,
  resolveDrawerSnap,
  cycleDrawerSnapOnTap,
  getViewportForPoint
} from '../../src/utils/nearby.js';
import { getShardsForViewport } from '../../src/utils/shards.js';
import SpotCard from '../../src/components/SpotCard.jsx';
import MapSearchBar from '../../src/components/MapSearchBar.jsx';

describe('Phase 2 Acceptance Tests: Nearby GPS, 3-Stage Drawer & Hover Sync', () => {
  afterEach(() => {
    cleanup();
  });

  it('1. GPS 距離格式化、室內低精度誤差警示與權限錯誤引導應正確運作', () => {
    expect(formatDistanceWalk(160)).toBe('160m · 步行約 2 分');
    expect(formatDistanceWalk(1200)).toBe('1.2km · 約 15 分');

    expect(isLowAccuracy(50)).toBe(false);
    expect(isLowAccuracy(300)).toBe(false);
    expect(isLowAccuracy(450)).toBe(true);

    expect(getGeolocationErrorMessage({ code: 1 })).toContain('定位權限被拒絕');
    expect(getGeolocationErrorMessage({ code: 2 })).toContain('GPS 訊號');
    expect(getGeolocationErrorMessage({ code: 3 })).toContain('逾時');
  });

  it('2. 三段式底部抽屜狀態機應正確處理單段/大幅滑動與點擊循環', () => {
    // 向上小滑：peek -> half -> full
    expect(resolveDrawerSnap('peek', -60)).toBe('half');
    expect(resolveDrawerSnap('half', -60)).toBe('full');
    expect(resolveDrawerSnap('full', -60)).toBe('full');

    // 向上大滑（> 140px）：peek 直接跳 full
    expect(resolveDrawerSnap('peek', -180)).toBe('full');

    // 向下小滑：full -> half -> peek
    expect(resolveDrawerSnap('full', 60)).toBe('half');
    expect(resolveDrawerSnap('half', 60)).toBe('peek');

    // 向下大滑（> 140px）：full 直接收合 peek
    expect(resolveDrawerSnap('full', 180)).toBe('peek');

    // 微小誤觸不改變狀態
    expect(resolveDrawerSnap('half', 10)).toBe('half');

    // 點擊把手循環
    expect(cycleDrawerSnapOnTap('peek')).toBe('half');
    expect(cycleDrawerSnapOnTap('half')).toBe('full');
    expect(cycleDrawerSnapOnTap('full')).toBe('peek');
  });

  it('3. GPS 座標反推視野分片應精準命中所在區域（新宿 -> tokyo、那霸 -> kyushu_okinawa）', () => {
    const shinjukuVp = getViewportForPoint(35.6896, 139.7004, 1000);
    expect(getShardsForViewport(shinjukuVp)).toContain('tokyo');

    const nahaVp = getViewportForPoint(26.2124, 127.6809, 1000);
    expect(getShardsForViewport(nahaVp)).toEqual(['kyushu_okinawa']);
  });

  it('4. SpotCard 在「我附近模式」下應顯示距我距離，並於滑鼠移入/移出觸發雙向高亮回呼', () => {
    const onHover = vi.fn();
    const mockSpot = {
      id: 'spot-shinjuku-1',
      name: '東橫INN 新宿歌舞伎町',
      brand: '東橫INN',
      category: '飯店',
      nearestStation: '新宿站',
      walkMinutes: 5,
      address: '東京都新宿區歌舞伎町',
      lat: 35.6940,
      lng: 139.7010,
      distanceToUser: 180
    };

    render(
      <SpotCard
        spot={mockSpot}
        isSelected={false}
        userLocation={{ lat: 35.6925, lng: 139.7010, accuracy: 20 }}
        isNearbyMode={true}
        onSelect={vi.fn()}
        onHover={onHover}
      />
    );

    expect(screen.getByText('距我 180m · 步行約 2 分')).toBeInTheDocument();

    const card = screen.getByText('東橫INN 新宿歌舞伎町').closest('.spot-card');
    fireEvent.mouseEnter(card);
    expect(onHover).toHaveBeenCalledWith('spot-shinjuku-1');

    fireEvent.mouseLeave(card);
    expect(onHover).toHaveBeenCalledWith(null);
  });

  it('5. MapSearchBar 應顯示「我附近」快捷晶片並正確觸發定位模式切換', () => {
    const onToggleNearby = vi.fn();
    render(
      <MapSearchBar
        stations={[]}
        spots={[]}
        isNearbyMode={false}
        onToggleNearby={onToggleNearby}
      />
    );

    const nearbyBtn = screen.getByText('我附近').closest('button');
    expect(nearbyBtn).toBeInTheDocument();
    fireEvent.click(nearbyBtn);
    expect(onToggleNearby).toHaveBeenCalledTimes(1);
  });
});
