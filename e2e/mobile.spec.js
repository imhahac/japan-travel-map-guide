import { test, expect } from '@playwright/test';

test.describe('Japan Travel Map Guide - Mobile Touch E2E (hasTouch: true)', () => {
  test('M1. Mobile navbar has no horizontal overflow and Touch drawer drag/tap works cleanly', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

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
    expect(pageErrors).toEqual([]);
  });
});
