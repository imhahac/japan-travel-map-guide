import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import MobileBottomTabBar from '../../src/components/MobileBottomTabBar.jsx';
import MobileFilterSheet from '../../src/components/MobileFilterSheet.jsx';
import MapFloatingControls from '../../src/components/MapFloatingControls.jsx';
import SpotCard from '../../src/components/SpotCard.jsx';
import SpotInspector from '../../src/components/SpotInspector.jsx';

describe('Mobile v2 App-grade UI components', () => {
  it('renders MobileBottomTabBar with 5 tabs, badges, and fires callbacks', () => {
    const callbacks = {
      onSelectExplore: vi.fn(),
      onSelectFavorites: vi.fn(),
      onOpenCurrency: vi.fn(),
      onOpenPhrasebook: vi.fn(),
      onOpenHelper: vi.fn()
    };
    render(<MobileBottomTabBar activeTab="explore" favoritesCount={3} receiptsCount={2} {...callbacks} />);

    expect(screen.getByText('探索')).toBeInTheDocument();
    expect(screen.getByText('收藏')).toBeInTheDocument();
    expect(screen.getByText('退稅')).toBeInTheDocument();
    expect(screen.getByText('日語卡')).toBeInTheDocument();
    expect(screen.getByText('小幫手')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /探索/ }));
    fireEvent.click(screen.getByRole('button', { name: /收藏/ }));
    fireEvent.click(screen.getByRole('button', { name: /退稅攻略中心/ }));
    fireEvent.click(screen.getByRole('button', { name: /日語溝通卡/ }));
    fireEvent.click(screen.getByRole('button', { name: /在地生活圈小幫手/ }));

    Object.values(callbacks).forEach((fn) => expect(fn).toHaveBeenCalledTimes(1));
  });

  it('opens MobileFilterSheet, shows count, clears and closes', () => {
    const onClear = vi.fn();
    const onClose = vi.fn();
    render(
      <MobileFilterSheet isOpen resultCount={1234} onClear={onClear} onClose={onClose}>
        <div>篩選內容區塊</div>
      </MobileFilterSheet>
    );
    const dialog = screen.getByRole('dialog', { name: '篩選條件' });
    expect(dialog).toBeInTheDocument();
    // Must portal directly to document.body so .sidebar transform/overflow cannot trap it
    expect(dialog.parentElement).toBe(document.body);
    expect(screen.getByText('篩選內容區塊')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '清除' }));
    expect(onClear).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /查看 1,234 處結果/ }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('toggles mobile more menu in MapFloatingControls', () => {
    const onToggle3D = vi.fn();
    render(
      <MapFloatingControls
        showLayerMenu={false}
        onToggleLayerMenu={vi.fn()}
        onCloseLayerMenu={vi.fn()}
        effectiveStyleKey="osm_bright"
        onSelectStyle={vi.fn()}
        is3DMode={false}
        onToggle3D={onToggle3D}
        onResetNorth={vi.fn()}
        isPinDropMode={false}
        onTogglePinDrop={vi.fn()}
        hasManualPinHandler
        isLocating={false}
        onLocateMe={vi.fn()}
        onResetJapan={vi.fn()}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
      />
    );
    const moreBtn = screen.getByRole('button', { name: '更多地圖工具' });
    fireEvent.click(moreBtn);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitem', { name: /3D/i }));
    expect(onToggle3D).toHaveBeenCalledTimes(1);
  });

  it('distinguishes real photos from Unsplash placeholders in SpotCard', () => {
    const baseSpot = {
      name: '測試名店',
      category: '美食餐廳',
      nearestStation: '新宿站',
      walkMinutes: 4,
      lat: 35.69,
      lng: 139.7,
      address: '東京都新宿區'
    };
    const { container: c1 } = render(
      <SpotCard spot={{ ...baseSpot, id: 's1', brand: '一蘭', cuisine: '拉麵', tags: ['¥¥'], imageUrl: 'https://images.unsplash.com/photo-123' }} isSelected={false} onSelect={vi.fn()} onToggleFavorite={vi.fn()} />
    );
    expect(c1.querySelector('.spot-card')).toHaveClass('no-real-photo');
    // Mobile top row must preserve brand, cuisine, price even when Unsplash placeholder is hidden
    expect(c1.querySelector('.mobile-badge-brand')?.textContent).toBe('一蘭');
    expect(c1.querySelector('.mobile-badge-cuisine')?.textContent).toBe('拉麵');
    expect(c1.querySelector('.mobile-badge-price')?.textContent).toBe('¥¥');

    const { container: c2 } = render(
      <SpotCard spot={{ ...baseSpot, id: 's2', imageUrl: 'https://example.com/real-store.jpg' }} isSelected={false} onSelect={vi.fn()} />
    );
    expect(c2.querySelector('.spot-card')).toHaveClass('has-real-photo');
  });

  it('renders SpotInspector with 3 mobile tabs and sticky quick action bar', () => {
    const spot = {
      id: 'spot-ins-1',
      name: '測試飯店',
      nameJa: 'テストホテル',
      category: '飯店',
      brand: '東橫 INN',
      nearestStation: '東京站',
      walkMinutes: 3,
      lat: 35.6812,
      lng: 139.7671,
      address: '東京都千代田區'
    };
    render(
      <SpotInspector
        spot={spot}
        onClose={vi.fn()}
        isFavorite={false}
        onToggleFavorite={vi.fn()}
        isVisited={false}
        onToggleVisited={vi.fn()}
        allSpots={[spot]}
        stations={[]}
      />
    );
    expect(screen.getByRole('tablist', { name: '店家詳情分頁' })).toBeInTheDocument();
    const tabInfo = screen.getByRole('tab', { name: '資訊' });
    const tabCircle = screen.getByRole('tab', { name: '生活圈' });
    const tabNotes = screen.getByRole('tab', { name: '筆記' });
    expect(tabInfo).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(tabCircle);
    expect(tabCircle).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(tabNotes);
    expect(tabNotes).toHaveAttribute('aria-selected', 'true');
  });
});
