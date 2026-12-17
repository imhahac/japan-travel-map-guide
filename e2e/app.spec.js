import { test, expect } from '@playwright/test';

test.describe('Japan Travel Map Guide - Real Browser E2E', () => {
  test('1. Desktop cold boot, shard loading, category filter & spot inspector subview', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    await expect(page.locator('.brand-title')).toContainText('日本在地導覽地圖');
    await expect(page.locator('.nav-spots-badge')).toContainText('23,');

    // Click category card "飯店旅館" -> sidebar enters results list
    await page.locator('.welcome-cat-card').first().click();
    await expect(page.locator('.sidebar .spot-card').first()).toBeVisible({ timeout: 15_000 });

    // Click first hotel card -> enters subview inspector without crushing results list
    const firstTitle = await page.locator('.sidebar .spot-card .card-title span').first().innerText();
    await page.locator('.sidebar .spot-card .card-title').first().click();
    await expect(page.locator('.sidebar-inspector-subview .inspector-title')).toHaveText(firstTitle);
    await expect(page.locator('.inspector-actions-primary')).toBeVisible();

    // Back to list preserves cards cleanly
    await page.locator('.inspector-back-list-btn').click();
    await expect(page.locator('.sidebar .spot-card').first()).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('2. Dark theme uses OpenFreeMap Dark without Carto watermark & keeps readable contrast', async ({ page }) => {
    const cartoRequests = [];
    page.on('request', (req) => {
      if (/basemaps\.cartocdn\.com/i.test(req.url())) {
        cartoRequests.push(req.url());
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?station=%E6%96%B0%E5%AE%BF%E7%AB%99', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sidebar .spot-card').first()).toBeVisible({ timeout: 15_000 });

    await page.locator('.theme-toggle-btn').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.waitForTimeout(800);

    expect(cartoRequests).toEqual([]);

    const titleColor = await page.locator('.sidebar .spot-card .card-title').first().evaluate(
      (el) => getComputedStyle(el).color
    );
    const match = titleColor.match(/\d+/g);
    expect(match).toBeTruthy();
    const [r, g, b] = match.map(Number);
    expect(Math.max(r, g, b)).toBeGreaterThan(180);
  });

  test('3. Mobile viewport (390x844): drawer tap expands, favorites auto-expand, Phrasebook & CurrencyTaxModal', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?cat=%E9%A3%AF%E5%BA%97', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.mobile-drawer-header-bar')).toBeVisible({ timeout: 15_000 });

    // Mobile drawer starts at peek; tap bar to expand to half so spot card actions are inside viewport
    await page.locator('.mobile-drawer-header-bar').click();
    await expect(page.locator('.sidebar.snap-half')).toBeVisible();
    await page.locator('.sidebar .spot-card .card-fav-btn').first().click();

    // Tap twice to collapse back to peek (half -> full -> peek), then verify clicking Favorites auto-expands
    await page.locator('.mobile-drawer-header-bar').click();
    await page.locator('.mobile-drawer-header-bar').click();
    await page.locator('.nav-fav-btn').click();
    await expect(page.locator('.sidebar .spot-card').first()).toBeVisible();
    const box = await page.locator('.sidebar').boundingBox();
    expect(box.height).toBeGreaterThan(220);

    // Open PhrasebookModal
    await page.locator('button[aria-label="開啟日語溝通卡"]').click();
    await expect(page.locator('.phrasebook-modal-card')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.phrasebook-modal-card')).toBeHidden();

    // Open CurrencyTaxModal
    await page.locator('button[aria-label="開啟日幣與免稅試算器"]').click();
    await expect(page.locator('.currency-modal-card')).toBeVisible();
    await page.locator('.currency-modal-card input[type="number"]').first().fill('5500');
    await expect(page.locator('.taxfree-ok')).toBeVisible();
    await page.keyboard.press('Escape');

    expect(pageErrors).toEqual([]);
  });

  test('4. #share= v4 roundtrip imports group & Preload Tokyo offline pack + Offline reload survives', async ({ page, context }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?cat=%E9%A3%AF%E5%BA%97', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sidebar .spot-card').first()).toBeVisible({ timeout: 15_000 });

    await page.locator('.sidebar .spot-card .card-fav-btn').nth(0).click();
    await page.locator('.sidebar .spot-card .card-fav-btn').nth(1).click();
    await page.locator('.nav-fav-btn').click();
    await page.locator('.collections-manage-btn').click();
    const shareInput = page.locator('input[aria-label="分享網址"]');
    await expect(shareInput).toBeVisible();
    const shareUrl = await shareInput.inputValue();
    expect(shareUrl).toContain('#share=');

    await page.locator('button:has-text("預載東京圈")').click();
    await expect(page.locator('.offline-preload-status')).toContainText('已完成', { timeout: 15_000 });

    const secondPage = await context.newPage();
    await secondPage.goto(shareUrl, { waitUntil: 'domcontentloaded' });
    await expect(secondPage.locator('.shared-preview-banner')).toBeVisible({ timeout: 15_000 });
    await secondPage.close();

    // Verify offline mode reload with Service Worker ready
    await page.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.ready.catch(() => {});
      }
    });
    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
    const hasRoot = await page.locator('#root').count();
    expect(hasRoot).toBe(1);
    await context.setOffline(false);
  });
});
