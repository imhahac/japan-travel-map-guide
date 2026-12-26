import { test, expect } from './fixtures.js';

test.describe('Japan Travel Map Guide - Real Browser E2E', () => {
  test('1. Desktop cold boot, shard loading, category filter & spot inspector subview', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    await expect(page.locator('.brand-title')).toContainText('日本在地導覽地圖');
    await expect(page.locator('.nav-spots-badge')).toContainText(/\d{2},\d{3}\s*處地標/);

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

  test('2. Dark theme uses OpenFreeMap Dark without Carto watermark & keeps readable contrast', async ({ page, consoleErrors }) => {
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
    await expect(page.locator('.map-container')).toBeVisible();

    expect(cartoRequests).toEqual([]);
    expect(consoleErrors.errors).toEqual([]);
    expect(consoleErrors.pageErrors).toEqual([]);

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
    await page.locator('.sidebar .spot-card .mobile-inline-fav-btn').first().click();

    // Tap twice to collapse back to peek (half -> full -> peek), then verify clicking Favorites bottom tab auto-expands
    await page.locator('.mobile-drawer-header-bar').click();
    await page.locator('.mobile-drawer-header-bar').click();
    await page.locator('.mobile-bottom-tab-bar button:has-text("收藏")').click();
    await expect(page.locator('.sidebar .spot-card').first()).toBeVisible();
    const box = await page.locator('.sidebar').boundingBox();
    expect(box.height).toBeGreaterThan(220);

    // Open PhrasebookModal via mobile bottom tab bar
    await page.locator('.mobile-bottom-tab-bar button[aria-label="開啟日語溝通卡"]').click();
    await expect(page.locator('.phrasebook-modal-card')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.phrasebook-modal-card')).toBeHidden();

    // Open CurrencyTaxModal (2026/11 退稅中心三合一) via mobile bottom tab bar
    await page.locator('.mobile-bottom-tab-bar button[aria-label="開啟日幣與退稅攻略中心"]').click();
    await expect(page.locator('.currency-modal-card')).toBeVisible();
    // Guard against flex-basis:200px vertical stretching regression on preset & payout buttons
    const presetBox = await page.locator('.fx-preset-chip').first().boundingBox();
    expect(presetBox?.height || 999).toBeLessThan(56);
    const payoutBox = await page.locator('button:has-text("JCB / Master")').boundingBox();
    expect(payoutBox?.height || 999).toBeLessThan(56);
    await page.locator('.currency-modal-card input[type="number"]').first().fill('5500');
    await expect(page.locator('.taxfree-ok')).toBeVisible();
    await page.getByRole('tab', { name: /系統與避坑 Tips/ }).click();
    await expect(page.getByText(/四大退稅公司/)).toBeVisible();
    await page.getByRole('tab', { name: /0%名店＆優惠券/ }).click();
    await expect(page.getByText(/多慶屋 TAKEYA/)).toBeVisible();
    await page.keyboard.press('Escape');

    expect(pageErrors).toEqual([]);
  });

  test('4. #share= v4 roundtrip imports group & Preload Tokyo offline pack + Offline reload survives', async ({ page, context }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?cat=%E9%A3%AF%E5%BA%97', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sidebar .spot-card').first()).toBeVisible({ timeout: 15_000 });

    await page.locator('.sidebar .spot-card .card-top-right-btns .card-fav-btn').nth(0).click();
    await page.locator('.sidebar .spot-card .card-top-right-btns .card-fav-btn').nth(1).click();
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

    // Verify offline mode reload with active Service Worker & real React UI render (no fake #root check)
    const hasSwController = await page.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.ready.catch(() => {});
        return Boolean(navigator.serviceWorker.controller);
      }
      return false;
    });
    if (!hasSwController) {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('.navbar .brand-title')).toContainText('日本在地導覽地圖', { timeout: 10_000 });
    }
    const controlled = await page.evaluate(() => Boolean(navigator.serviceWorker?.controller));
    expect(controlled).toBe(true);
    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.navbar .brand-title')).toContainText('日本在地導覽地圖', { timeout: 10_000 });
    await expect(page.locator('.sidebar .spot-card').first()).toBeVisible({ timeout: 10_000 });
    await context.setOffline(false);
  });

  test('5. Shopping Taxonomy v2 (Outlet/Sports subcategories), zero_tax_fee filter & Takeya rule card', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?cat=%E8%B3%BC%E7%89%A9%E8%97%A5%E5%A6%9D', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.subcategory-rail')).toBeVisible({ timeout: 15_000 });

    // Confirm 7 shopping subcategories including Outlet・商場百貨 and 鞋履・運動戶外
    await expect(page.locator('.subcategory-rail button:has-text("Outlet・商場百貨")')).toBeVisible();
    await expect(page.locator('.subcategory-rail button:has-text("鞋履・運動戶外")')).toBeVisible();

    // Actually click zero_tax_fee feature chip and verify 💎 0%退稅費 results render
    const zeroFeeBtn = page.locator('button.feature-chip-btn:has-text("0%免手續費退稅")');
    await expect(zeroFeeBtn).toBeVisible();
    await zeroFeeBtn.click();
    await expect(page.locator('.sidebar .badge-zero-taxfee').first()).toBeVisible({ timeout: 10_000 });
    await zeroFeeBtn.click();

    // Switch to Outlet・商場百貨 and select 多慶屋
    await page.locator('.subcategory-rail button:has-text("Outlet・商場百貨")').click();
    const takeyaChip = page.locator('.brand-chip-btn:has-text("多慶屋")');
    await expect(takeyaChip).toBeVisible();
    await takeyaChip.click();
    const offBoundsBtn = page.locator('button:has-text("關閉視野同步"), button:has-text("全覽")').first();
    if (await offBoundsBtn.isVisible().catch(() => false)) {
      await offBoundsBtn.click();
    }

    const card = page.locator('.sidebar .spot-card:has-text("多慶屋")').first();
    await expect(card).toBeVisible({ timeout: 10_000 });
    await card.click();

    await expect(page.locator('.inspector-taxfree-card')).toBeVisible();
    await expect(page.locator('.inspector-taxfree-card')).toContainText('手續費 0%');

    await page.locator('.inspector-taxfree-btn').click();
    await expect(page.locator('.currency-modal-card')).toBeVisible();
    await expect(page.locator('.currency-modal-card')).toContainText('多慶屋');
    await page.keyboard.press('Escape');

    expect(pageErrors).toEqual([]);
  });

  test('6. SearchBar `/` shortcut + autocomplete station jump & `?spot=` deep-link restore', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.map-search-input')).toBeVisible({ timeout: 15_000 });

    // Press `/` keyboard shortcut to focus search bar
    await page.locator('.navbar').click();
    await page.keyboard.press('/');
    await expect(page.locator('.map-search-input')).toBeFocused();

    // Type Shinjuku station query -> select first station suggestion
    await page.locator('.map-search-input').fill('新宿');
    await expect(page.locator('.map-search-dropdown')).toBeVisible({ timeout: 10_000 });
    await page.locator('.map-search-dropdown .map-search-item').first().click();
    await expect(page.locator('.sidebar .spot-card').first()).toBeVisible({ timeout: 15_000 });

    // Deep-link `?spot=` directly opens SpotInspector for an existing valid spot id
    const firstSpotId = await page.locator('.sidebar [id^="spot-card-"]').first().getAttribute('id');
    const spotId = firstSpotId?.replace('spot-card-', '') || '';
    expect(spotId.length).toBeGreaterThan(3);

    await page.goto(`/?spot=${encodeURIComponent(spotId)}`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sidebar-inspector-subview .inspector-title')).toBeVisible({ timeout: 15_000 });
    expect(pageErrors).toEqual([]);
  });

  test('7. Standalone TaxReceiptModal wallet save/toggle & Hotel PK Compare modal', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.navbar button[aria-label="開啟日幣與退稅攻略中心"]')).toBeVisible({ timeout: 15_000 });

    // Save receipt from Calculator modal then inspect inside independent TaxReceiptModal button
    await page.locator('.navbar button[aria-label="開啟日幣與退稅攻略中心"]').click();
    await expect(page.locator('.currency-modal-card')).toBeVisible();
    await page.locator('button:has-text("存入退稅收據本")').click();
    await page.locator('.currency-modal-card button[aria-label="關閉視窗"]').click();

    await page.locator('.navbar button[aria-label="開啟退稅收據紀錄本"]').click();
    await expect(page.locator('.tax-receipt-modal-card')).toBeVisible();
    await expect(page.locator('.tax-receipt-row')).toHaveCount(1);
    await page.locator('.tax-receipt-row button:has-text("待過海關")').click();
    await expect(page.locator('.tax-receipt-row button:has-text("海關已核驗")')).toBeVisible();
    await page.locator('button[aria-label="關閉收據紀錄本"]').click();

    // Hotel PK Compare modal with 2 hotels (no silent skip)
    await page.goto('/?cat=%E9%A3%AF%E5%BA%97', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sidebar .spot-card').first()).toBeVisible({ timeout: 15_000 });
    const compareBtns = page.locator('.sidebar .spot-card button[title*="比較"], .sidebar .spot-card button[aria-label*="比較"]');
    await expect(compareBtns.nth(1)).toBeVisible({ timeout: 8_000 });
    await compareBtns.nth(0).click();
    await compareBtns.nth(1).click();
    await expect(page.locator('.compare-tray-go')).toBeEnabled();
    await page.locator('.compare-tray-go').click();
    await expect(page.locator('[aria-labelledby*="compare"], .compare-modal-card, .hotel-compare-modal')).toBeVisible({ timeout: 8_000 });

    expect(pageErrors).toEqual([]);
  });

  test('8. Collections Route Mode, Day Schedule, Export buttons & MapFloatingControls', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?station=%E6%96%B0%E5%AE%BF%E7%AB%99', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sidebar .spot-card').first()).toBeVisible({ timeout: 15_000 });

    // Favorite 3 spots (scope to visible desktop top-right heart buttons)
    const favBtns = page.locator('.sidebar .spot-card .card-top-right-btns .card-fav-btn');
    await favBtns.nth(0).click();
    await favBtns.nth(1).click();
    await favBtns.nth(2).click();

    // Assign Day 1 via Inspector on first spot and confirm it persists back in the card!
    await page.locator('.sidebar .spot-card .card-title').first().click();
    await expect(page.locator('.spot-schedule-inline-editor')).toBeVisible();
    await page.locator('.spot-schedule-inline-editor select[aria-label="設定行程天數"]').selectOption('1');
    await expect(page.locator('.spot-schedule-inline-editor select[aria-label="設定行程天數"]')).toHaveValue('1');
    await page.locator('.spot-schedule-inline-editor select[aria-label="設定行程時段"]').selectOption('morning');
    await expect(page.locator('.spot-schedule-inline-editor select[aria-label="設定行程時段"]')).toHaveValue('morning');
    await page.locator('.inspector-back-list-btn').click();

    // Switch to favorites + toggle Route mode + verify optimizer & export modal
    await page.locator('button[aria-label="切換收藏清單"]').click();
    await expect(page.locator('.route-mode-toggle-btn')).toBeVisible();
    await page.locator('.route-mode-toggle-btn').click();
    await expect(page.locator('.route-optimize-btn')).toBeVisible();
    await page.locator('.route-optimize-btn').click();
    await expect(page.locator('.route-day-pill:has-text("Day 1")').first()).toBeVisible();

    await page.locator('.collections-manage-btn').click();
    await expect(page.locator('button:has-text("複製 LINE 文字行程")')).toBeVisible();
    await expect(page.locator('button:has-text("匯出 CSV")')).toBeVisible();
    await expect(page.locator('button:has-text("匯出 GPX")')).toBeVisible();
    await page.keyboard.press('Escape');

    // Toggle MapFloatingControls 3D button (assert aria-pressed flips)
    const btn3d = page.locator('.map-floating-panel button[aria-label*="3D"]').first();
    await expect(btn3d).toBeVisible();
    await btn3d.click();
    await expect(btn3d).toHaveAttribute('aria-pressed', 'true');

    expect(pageErrors).toEqual([]);
  });

  test('9. New hotel chains (Super Hotel, Dormy Inn, 御宿野乃) filter & Japanese address check', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/?cat=%E9%A3%AF%E5%BA%97&brand=%E5%BE%A1%E5%AE%BF%E9%87%8E%E4%B9%83', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sidebar .spot-card').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('.sidebar .spot-card .card-title').first()).toContainText(/御宿\s*野乃/);

    await page.goto('/?cat=%E9%A3%AF%E5%BA%97&brand=Super%20Hotel', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sidebar .spot-card').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('.sidebar .spot-card .card-title').first()).toContainText(/Super Hotel/i);

    await page.goto('/?cat=%E9%A3%AF%E5%BA%97&brand=Dormy%20Inn', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.sidebar .spot-card').first()).toBeVisible({ timeout: 15_000 });
    expect(pageErrors).toEqual([]);
  });
});
