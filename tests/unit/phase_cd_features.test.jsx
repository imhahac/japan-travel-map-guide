import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import {
  getTodayJstDateKey,
  createTaxReceiptRecord,
  loadTaxReceipts,
  saveTaxReceipts,
  summarizeTaxReceipts
} from '../../src/utils/taxReceiptsStorage.js';
import TaxReceiptModal from '../../src/components/TaxReceiptModal.jsx';
import CurrencyTaxModal from '../../src/components/CurrencyTaxModal.jsx';
import SpotInspector from '../../src/components/SpotInspector.jsx';
import { spotMatchesContextScene } from '../../src/utils/contextModes.js';
import { buildOfflineFallbackStyle } from '../../src/utils/mapGeoJson.js';
import { matchTaxFreeBrandRule } from '../../src/constants/taxFreeGuide.js';
import { extractPostalAndAddr } from '../../scripts/scrapers/crawl_taxfree_chains.js';
import {
  fetchLiveJpyRates,
  loadCachedFxRates,
  DEFAULT_OFFLINE_FX_RATES
} from '../../src/utils/exchangeRateApi.js';

describe('Phase C/D 新增功能模組單元測試', () => {
  beforeEach(() => {
    cleanup();
    try {
      localStorage.clear();
    } catch {
      // ignore
    }
  });

  it('1. taxReceiptsStorage 正確持久化與統計 JPrefund / PIE VAT / 核驗狀態', () => {
    const r1 = createTaxReceiptRecord({
      storeName: 'ABC-MART GRAND STAGE 渋谷',
      brandId: 'abc-mart-gs',
      brandName: 'ABC-MART GRAND STAGE',
      platformId: 'jprefund',
      platformName: 'JPrefund (Smart Detax)',
      taxIncludedJpy: 11000,
      taxExcludedJpy: 10000,
      estimatedNetRefundJpy: 850,
      payoutMethod: 'card_jcb_mc'
    });
    const r2 = createTaxReceiptRecord({
      storeName: '三井 Outlet 木更津',
      brandId: 'mitsui-mop',
      brandName: '三井 Outlet Park',
      platformId: 'pie_vat',
      platformName: 'PIE VAT',
      taxIncludedJpy: 22000,
      taxExcludedJpy: 20000,
      estimatedNetRefundJpy: 1700,
      customsChecked: true,
      refundReceived: true
    });
    saveTaxReceipts([r1, r2]);
    const loaded = loadTaxReceipts();
    expect(loaded).toHaveLength(2);
    expect(loaded[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(getTodayJstDateKey(new Date('2026-12-18T16:00:00Z'))).toBe('2026-12-19');

    const summary = summarizeTaxReceipts(loaded);
    expect(summary.count).toBe(2);
    expect(summary.totalIncludedJpy).toBe(33000);
    expect(summary.totalEstimatedRefundJpy).toBe(2550);
    expect(summary.receivedRefundJpy).toBe(1700);
    expect(summary.pendingCustomsCount).toBe(1);
    expect(summary.pendingRefundCount).toBe(1);
    expect(summary.jprefundPendingCount).toBe(1);
    expect(summary.pieVatCount).toBe(0); // r2 already refundReceived=true
  });

  it('2. TaxReceiptModal 獨立視窗支援新增、JPrefund 警示與狀態勾選', () => {
    const onAdd = vi.fn();
    const onToggle = vi.fn();
    const onRemove = vi.fn();
    const sample = [
      createTaxReceiptRecord({
        storeName: '3COINS 原宿旗艦店',
        platformId: 'jprefund',
        platformName: 'JPrefund (Smart Detax)',
        taxIncludedJpy: 5500,
        taxExcludedJpy: 5000,
        estimatedNetRefundJpy: 425
      })
    ];

    render(
      <TaxReceiptModal
        isOpen
        receipts={sample}
        onAddReceipt={onAdd}
        onToggleReceiptFlag={onToggle}
        onRemoveReceipt={onRemove}
        onClearReceipts={() => {}}
        onClose={() => {}}
      />
    );

    expect(screen.getByText('2026/11 退稅收據紀錄本')).toBeInTheDocument();
    expect(screen.getByText(/偵測到 1 筆 JPrefund/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '待過海關' }));
    expect(onToggle).toHaveBeenCalledWith(sample[0].id, 'customsChecked');

    fireEvent.click(screen.getByRole('button', { name: '新增收據' }));
    fireEvent.change(screen.getByPlaceholderText(/如：唐吉訶德/), { target: { value: '唐吉訶德 道頓堀' } });
    fireEvent.click(screen.getByRole('button', { name: '儲存紀錄' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onAdd.mock.calls[0][0].storeName).toBe('唐吉訶德 道頓堀');
  });

  it('3. CurrencyTaxModal 同店當日籃分區隔離且可一鍵存入收據本 + Premium Outlets 規則匹配', () => {
    const onSaveReceipt = vi.fn();
    const gotembaRule = matchTaxFreeBrandRule({ category: '購物藥妝', name: '御殿場 Premium Outlets', brand: 'Premium Outlets' });
    expect(gotembaRule?.id).toBe('premium-outlets');

    render(
      <CurrencyTaxModal
        isOpen
        spotName="唐吉訶德 新宿東口店"
        spotBrand="唐吉訶德"
        onSaveReceipt={onSaveReceipt}
        onClose={() => {}}
      />
    );

    // 變更商家規則後購物籃應依品牌隔離
    const addBtn = screen.getByRole('button', { name: /加入湊單計算/ });
    fireEvent.click(addBtn);
    expect(screen.getByText(/已累計 1 件/)).toBeInTheDocument();

    const saveBtn = screen.getByRole('button', { name: /存入退稅收據本/ });
    fireEvent.click(saveBtn);
    expect(onSaveReceipt).toHaveBeenCalledTimes(1);
    expect(onSaveReceipt.mock.calls[0][0].taxIncludedJpy).toBe(5500);

    fireEvent.change(screen.getByLabelText('選擇商家退稅手續費規格'), { target: { value: 'biccamera' } });
    expect(screen.queryByText(/已累計 1 件/)).not.toBeInTheDocument();
  });

  it('4. contextModes 深夜急救對附早關門時間連鎖店不誤判，offline style 含車站圖層且無外部字體', () => {
    const earlyYoshinoya = {
      category: '美食餐廳',
      brand: '吉野家',
      openingHours: '07:00～21:00',
      nearestStation: '東京站',
      walkMinutes: 2
    };
    const unknownHourYoshinoya = {
      category: '美食餐廳',
      brand: '吉野家',
      openingHours: '',
      nearestStation: '東京站',
      walkMinutes: 2
    };
    expect(spotMatchesContextScene(earlyYoshinoya, 'late_night')).toBe(false);
    expect(spotMatchesContextScene(unknownHourYoshinoya, 'late_night')).toBe(true);

    const offlineStyle = buildOfflineFallbackStyle(false);
    expect(offlineStyle.glyphs).toBeUndefined();
    expect(offlineStyle.sources['jp-offline-stations'].data.features.length).toBeGreaterThanOrEqual(15);
    expect(offlineStyle.layers.some((l) => l.id === 'offline-stations-circle')).toBe(true);
  });

  it('5. SpotInspector 顯示 24H 退稅/藥師深夜提醒與支援直接指定 Day N / 時段排程', () => {
    const onUpdateSchedule = vi.fn();
    const donki24h = {
      id: 'donki-shinjuku-1',
      name: '唐吉訶德 新宿東口',
      category: '購物藥妝',
      brand: '唐吉訶德',
      address: '東京都新宿区歌舞伎町1-16-5',
      lat: 35.694,
      lng: 139.701,
      openingHours: '24小時營業',
      nearestStation: '新宿站',
      walkMinutes: 4,
      tags: '24小時營業, 免稅'
    };

    render(
      <SpotInspector
        spot={donki24h}
        activeGroup={{ id: 'g1', name: '東京採買', spotIds: ['donki-shinjuku-1'], notes: {}, schedule: {} }}
        isFavorited
        isInActiveGroup
        onUpdateSchedule={onUpdateSchedule}
        onClose={() => {}}
      />
    );

    expect(screen.getByText(/深夜購物提醒/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('設定行程天數'), { target: { value: '2' } });
    expect(onUpdateSchedule).toHaveBeenCalledWith('donki-shinjuku-1', { day: 2, slot: '' });
  });

  it('6. extractPostalAndAddr 應忽略特約停車場【提携P2】與最大料金噪音，精準解析館本體地址', () => {
    const noisyAccessHtml = `
      <html><head><title>アクセス | 三井アウトレットパーク 幕張</title></head>
      <body>
        <p>〒261-0021 千葉県千葉市美浜区ひび野1-9 ※当日最大料金：【平日】900円（25時まで） 【提携P2】ホテルスプリングス幕張</p>
        <p>〒261-0021 千葉県千葉市美浜区ひび野2-6-1 電話番号 043-212-8200(代) 受付時間 10:00~18:00</p>
      </body></html>
    `;
    const parsed = extractPostalAndAddr(noisyAccessHtml);
    expect(parsed.postal).toBe('〒261-0021');
    expect(parsed.addr).toBe('千葉県千葉市美浜区ひび野2-6-1');
    expect(parsed.phone).toBe('043-212-8200');
  });

  it('7. exchangeRateApi 支援主 API、CDN 備援、6 小時快取與來源連結顯示', async () => {
    const primaryMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        result: 'success',
        provider: 'https://www.exchangerate-api.com',
        time_last_update_utc: 'Fri, 18 Dec 2026 00:02:31 +0000',
        rates: { TWD: 0.2048, HKD: 0.0485, USD: 0.00619 }
      })
    });

    const liveRes = await fetchLiveJpyRates({ fetchImpl: primaryMock, force: true, now: 1_000_000 });
    expect(liveRes.status).toBe('live');
    expect(liveRes.sourceLabel).toBe('Rates By Exchange Rate API');
    expect(liveRes.sourceUrl).toBe('https://www.exchangerate-api.com/');
    expect(liveRes.rates.TWD).toBe(0.2048);
    expect(loadCachedFxRates()?.rates?.USD).toBe(0.00619);

    // 6 小時內再度呼叫命中快取，不再重複打網路
    const cachedRes = await fetchLiveJpyRates({ fetchImpl: primaryMock, now: 1_000_000 + 60_000 });
    expect(cachedRes.status).toBe('cached');
    expect(primaryMock).toHaveBeenCalledTimes(1);

    // 主來源失敗時自動切到 fawazahmed0 CDN 備援
    localStorage.clear();
    const fallbackMock = vi.fn()
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          date: '2026-12-18',
          jpy: { twd: 0.2041, hkd: 0.0483, usd: 0.00617 }
        })
      });
    const cdnRes = await fetchLiveJpyRates({ fetchImpl: fallbackMock, force: true });
    expect(cdnRes.status).toBe('live');
    expect(cdnRes.sourceId).toBe('fawaz_cdn');
    expect(cdnRes.sourceLabel).toContain('fawazahmed0');

    // 全斷線且無快取時優雅降級內建基準匯率
    localStorage.clear();
    const offlineMock = vi.fn().mockRejectedValue(new Error('network down'));
    const offRes = await fetchLiveJpyRates({ fetchImpl: offlineMock, force: true });
    expect(offRes.status).toBe('offline');
    expect(offRes.rates.TWD).toBe(DEFAULT_OFFLINE_FX_RATES.TWD);
  });
});
