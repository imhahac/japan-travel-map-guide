import { test, expect } from './fixtures.js';

test.describe('Japan Travel Map Guide - Mobile Touch E2E (hasTouch: true)', () => {
  test('M1. Mobile navbar has no horizontal overflow and Touch drawer drag/tap works cleanly', async ({ page, consoleErrors }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.navbar .brand-title')).toBeVisible({ timeout: 15_000 });

    // Confirm navbar fits inside 390px viewport with all standalone buttons
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);

    // Confirm mobile bottom tab bar replaces crowded top navbar buttons & receipt modal is 1 tap inside 退稅
    await page.locator('.mobile-bottom-tab-bar button[aria-label="開啟日幣與退稅攻略中心"]').tap();
    await expect(page.locator('.currency-modal-card')).toBeVisible();
    await page.locator('.currency-modal-card button.taxfree-receipt-shortcut-btn').tap();
    await expect(page.locator('.tax-receipt-modal-card')).toBeVisible();
    await page.locator('button[aria-label="關閉收據紀錄本"]').tap();
    await expect(page.locator('.tax-receipt-modal-card')).not.toBeVisible();

    // Open category on mobile drawer & verify tap on card opens inspector
    await page.locator('.mobile-drawer-header-bar').tap();
    await expect(page.locator('.sidebar')).not.toHaveClass(/collapsed/);
    await page.locator('.welcome-cat-card').first().tap();
    await expect(page.locator('.sidebar .spot-card .mobile-card-meta-badges').first()).toBeVisible({ timeout: 15_000 });

    await page.locator('.sidebar .spot-card .card-title').first().tap();
    await expect(page.locator('.sidebar-inspector-subview .inspector-title')).toBeVisible();
    expect(consoleErrors.errors).toEqual([]);
    expect(consoleErrors.pageErrors).toEqual([]);
  });

  test('M2. Ultra-narrow 320px, 375px and tablet 768px have no horizontal overflow', async ({ page, consoleErrors }) => {
    for (const vp of [{ width: 320, height: 640 }, { width: 375, height: 812 }, { width: 768, height: 1024 }]) {
      await page.setViewportSize(vp);
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.navbar .brand-title')).toBeVisible({ timeout: 15_000 });
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth
      }));
      expect(overflow.scrollWidth, `overflow at ${vp.width}px`).toBeLessThanOrEqual(overflow.clientWidth + 1);
    }
    expect(consoleErrors.errors).toEqual([]);
    expect(consoleErrors.pageErrors).toEqual([]);
  });

  test('M3. Cold start shows 探索分類; after GPS exit in Tokyo, 查看列表 (N) always displays real spot cards', async ({ page, context, consoleErrors }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 35.6939, longitude: 139.7825, accuracy: 20 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.navbar .brand-title')).toBeVisible({ timeout: 15_000 });

    // Cold start (no shards loaded yet) shows honest "探索分類" label instead of misleading "查看列表 (0)"
    await expect(page.locator('.mobile-view-switch-btn')).toContainText('探索分類');

    // Trigger GPS 我附近 to load Tokyo shard & fly to 馬喰町
    await page.locator('.map-quick-chips-row button', { hasText: '我附近' }).tap();
    await expect(page.locator('.sidebar .spot-card').first()).toBeVisible({ timeout: 15_000 });

    // Exit 我附近 mode: quick bar stays available with GPS dot, and viewport spots stay synced
    await page.locator('.map-quick-chips-row button', { hasText: '我附近' }).tap();
    await page.locator('.mobile-view-switch-btn').tap(); // collapse to peek
    await expect(page.locator('.mobile-living-quick-bar')).toBeVisible();
    await expect(page.locator('.mobile-view-switch-btn')).toContainText(/查看列表 \(\d+\)/);

    // Tapping 查看列表 (N) must display real store cards (never empty WelcomeExplorer)
    await page.locator('.mobile-view-switch-btn').tap();
    await expect(page.locator('.sidebar .spot-card').first()).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.welcome-explorer-container')).toHaveCount(0);

    expect(consoleErrors.errors).toEqual([]);
    expect(consoleErrors.pageErrors).toEqual([]);
  });
});
