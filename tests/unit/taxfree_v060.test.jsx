import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import {
  matchTaxFreeBrandRule,
  computeNetTaxRefund,
  TAX_FREE_BRAND_RULES
} from '../../src/constants/taxFreeGuide.js';
import { SUBCATEGORIES_MAP, determineSubcategory } from '../../src/constants/taxonomy.js';
import { extractSpotFeatures } from '../../src/utils/features.js';
import { normalizePrefecture } from '../../src/utils/search.js';
import { getShardsForViewport } from '../../src/utils/shards.js';
import { hydrateSearchLiteData } from '../../src/utils/dataLoader.js';
import CategoryFilter from '../../src/components/CategoryFilter.jsx';
import CurrencyTaxModal from '../../src/components/CurrencyTaxModal.jsx';

describe('v0.6.0 日本新制退稅攻略中心與購物分類升級測試', () => {
  beforeEach(() => {
    cleanup();
    try {
      localStorage.clear();
    } catch {
      // ignore
    }
  });

  it('1. 退稅規則比對應精準涵蓋既有連鎖與新增 8 大商場／運動品牌', () => {
    expect(matchTaxFreeBrandRule({ category: '購物藥妝', brand: '唐吉訶德' })?.zeroFeeEligible).toBe(true);
    expect(matchTaxFreeBrandRule({ category: '購物藥妝', brand: '大國藥妝' })?.feeValue).toBe(0);
    expect(matchTaxFreeBrandRule({ category: '購物藥妝', brand: '札幌藥妝' })?.zeroFeeEligible).toBe(true);
    expect(matchTaxFreeBrandRule({ category: '購物藥妝', brand: '多慶屋' })?.id).toBe('takeya');
    expect(matchTaxFreeBrandRule({ category: '購物藥妝', brand: '三井 Outlet Park' })?.platformId).toBe('pie_vat');
    expect(matchTaxFreeBrandRule({ category: '購物藥妝', brand: 'LaLaport' })?.feeValue).toBe(1.5);
    expect(matchTaxFreeBrandRule({ category: '購物藥妝', brand: 'AEON 永旺夢樂城' })?.feeType).toBe('fixed_jpy');
    expect(matchTaxFreeBrandRule({ category: '購物藥妝', brand: 'ABC-MART GRAND STAGE' })?.platformId).toBe('jprefund');
    expect(matchTaxFreeBrandRule({ category: '購物藥妝', brand: 'Super Sports Xebio' })?.feeValue).toBe(2);
    expect(matchTaxFreeBrandRule({ category: '購物藥妝', brand: '沖繩 PARCO CITY' })?.feeValue).toBe(2.5);
    expect(matchTaxFreeBrandRule({ category: '購物藥妝', brand: '沖繩 ASHIBINAA' })?.feeValue).toBe(2.5);
    expect(matchTaxFreeBrandRule({ category: '購物藥妝', brand: '鬼塚虎' })?.inMapBrandId).toBe('鬼塚虎');
    expect(matchTaxFreeBrandRule({ category: '購物藥妝', brand: 'Alpen' })?.inMapBrandId).toBe('Alpen');
    expect(matchTaxFreeBrandRule({ category: '美食餐廳', brand: '吉野家' })).toBeNull();
    expect(TAX_FREE_BRAND_RULES.length).toBeGreaterThanOrEqual(25);
  });

  it('2. computeNetTaxRefund 應正確處理 <¥5,000 定額防呆、VISA USD0.7、PIE VAT 無現金與混合稅率籃', () => {
    // 2-1. 定額制未達 ¥5,000 時不可減出負數或退稅，應明確歸 0
    const underThreshold = computeNetTaxRefund({
      taxIncludedJpy: 2200,
      taxRate: 10,
      feeType: 'fixed_jpy',
      feeValue: 239,
      payoutMethod: 'card_jcb_mc',
      platformId: 'jprefund'
    });
    expect(underThreshold.isTaxFreeEligible).toBe(false);
    expect(underThreshold.estimatedNetRefundJpy).toBe(0);
    expect(underThreshold.remainingForTaxFree).toBe(3000);

    // 2-2. J-TaxRefund 退 VISA：非吸收店家扣 ~¥105，唐吉訶德吸收為 0
    const bicVisa = computeNetTaxRefund({
      taxIncludedJpy: 11000,
      taxRate: 10,
      feeType: 'percent',
      feeValue: 0,
      payoutMethod: 'card_visa',
      visaAbsorbed: false,
      platformId: 'j_taxrefund'
    });
    expect(bicVisa.visaPenaltyJpy).toBe(105);
    expect(bicVisa.estimatedNetRefundJpy).toBe(895);

    const donkiVisa = computeNetTaxRefund({
      taxIncludedJpy: 11000,
      taxRate: 10,
      feeType: 'percent',
      feeValue: 0,
      payoutMethod: 'card_visa',
      visaAbsorbed: true,
      platformId: 'j_taxrefund'
    });
    expect(donkiVisa.visaPenaltyJpy).toBe(0);
    expect(donkiVisa.estimatedNetRefundJpy).toBe(1000);

    // 2-3. PIE VAT (三井 Outlet / LaLaport) 不支援機場現金領取
    const pieCashAttempt = computeNetTaxRefund({
      taxIncludedJpy: 11000,
      taxRate: 10,
      feeType: 'percent',
      feeValue: 1.5,
      payoutMethod: 'airport_cash',
      platformId: 'pie_vat'
    });
    expect(pieCashAttempt.supportsAirportCash).toBe(false);
    expect(pieCashAttempt.airportCashFeeJpy).toBe(0);
    expect(pieCashAttempt.estimatedNetRefundJpy).toBe(850); // 1000 - 150

    // 2-4. 混合 10% 與 8% 購物籃逐筆加總
    const mixedBasket = computeNetTaxRefund({
      feeType: 'percent',
      feeValue: 0,
      payoutMethod: 'card_jcb_mc',
      platformId: 'j_taxrefund',
      basketItems: [
        { jpy: 5500, taxExcludedJpy: 5000, taxRate: 10 },
        { jpy: 5400, taxExcludedJpy: 5000, taxRate: 8 }
      ]
    });
    expect(mixedBasket.effectiveExcluded).toBe(10000);
    expect(mixedBasket.grossTaxJpy).toBe(900);
    expect(mixedBasket.estimatedNetRefundJpy).toBe(900);
  });

  it('3. shopping Tier 2 應擴展至 7 子類、determineSubcategory 精準歸類且 zero_tax_fee 不誤標社區非免稅店', () => {
    const subs = SUBCATEGORIES_MAP['購物藥妝'].map((s) => s.id);
    expect(subs).toContain('Outlet・大型商場');
    expect(subs).toContain('鞋履・運動');
    expect(determineSubcategory('購物藥妝', '三井 Outlet Park', '三井アウトレットパーク 木更津')).toBe('Outlet・大型商場');
    expect(determineSubcategory('購物藥妝', 'LaLaport', 'ららぽーと豊洲')).toBe('Outlet・大型商場');
    expect(determineSubcategory('購物藥妝', 'ABC-MART GRAND STAGE', 'ABC-MART GRAND STAGE 渋谷')).toBe('鞋履・運動');
    expect(determineSubcategory('購物藥妝', 'Super Sports Xebio', 'ゼビオ東京御茶ノ水')).toBe('鞋履・運動');
    expect(determineSubcategory('購物藥妝', 'Alpen', 'スポーツデポ 幕張新都心')).toBe('鞋履・運動');
    expect(determineSubcategory('購物藥妝', '鬼塚虎', 'オニツカタイガー ルミネエスト新宿')).toBe('鞋履・運動');
    // 館內品牌不可被 LaLaport / AEON 等商場名稱誤蓋成 Outlet・大型商場
    expect(determineSubcategory('購物藥妝', 'UNIQLO', 'ユニクロ ららぽーとTOKYO-BAY店')).toBe('流行服飾');
    expect(determineSubcategory('購物藥妝', 'DAISO', 'ダイソー イオンモール幕張新都心店')).toBe('平價百貨');

    // zero_tax_fee 特徵強制重算驗證
    const donki = { category: '購物藥妝', brand: '唐吉訶德', name: '唐吉訶德 新宿東口', tags: '', features: [] };
    expect(extractSpotFeatures(donki, { forceRecompute: true })).toContain('zero_tax_fee');

    const satudoraTaxFree = { category: '購物藥妝', brand: '札幌藥妝', name: 'サツドラ 狸小路', tags: '免稅, 藥妝量販' };
    expect(extractSpotFeatures(satudoraTaxFree)).toContain('zero_tax_fee');

    const satudoraLocalOnly = { category: '購物藥妝', brand: '札幌藥妝', name: 'サツドラ 中標津東店', tags: '藥妝量販', notes: '部分社區門市未提供免稅' };
    expect(extractSpotFeatures(satudoraLocalOnly)).not.toContain('zero_tax_fee');
  });

  it('4. CategoryFilter 應於有品牌統計時隱藏 0 門市品牌、超過 10 家時顯示摺疊展開鈕', () => {
    const onSelect = vi.fn();
    render(
      <CategoryFilter
        currentCategory="購物藥妝"
        onSelectCategory={onSelect}
        categoryCounts={{ '購物藥妝': 7400 }}
        currentSubcategory="all"
        subcategoryCounts={{ '藥妝量販': 1200 }}
        currentBrand="all"
        brandCounts={{
          唐吉訶德: 500,
          松本清: 1200,
          BicCamera: 50,
          大國藥妝: 130,
          札幌藥妝: 194,
          UNIQLO: 788,
          無印良品: 767,
          '3COINS': 394,
          LOFT: 193,
          DAISO: 3661,
          'ABC-MART GRAND STAGE': 116,
          '三井 Outlet Park': 14
        }}
      />
    );
    const expandBtn = screen.getByRole('button', { name: /\+ 展開全部/ });
    expect(expandBtn).toBeInTheDocument();
    fireEvent.click(expandBtn);
    expect(screen.getByRole('button', { name: /收合品牌/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Outlet・商場百貨/ })).toBeInTheDocument();
  });

  it('5. CurrencyTaxModal 三分頁切換、搜尋免稅名店、帶入試算與在地圖看門市聯動正常', () => {
    const onMapJump = vi.fn();
    render(
      <CurrencyTaxModal
        isOpen
        spotName="三井アウトレットパーク 木更津"
        spotBrand="三井 Outlet Park"
        onSelectBrandOnMap={onMapJump}
        onClose={() => {}}
      />
    );

    // 開啟時自動識別為 三井 Outlet Park (PIE VAT)
    expect(screen.getByText(/套用商家退稅手續費規格（PIE VAT）/)).toBeInTheDocument();

    // 切到分頁 2：系統與避坑
    fireEvent.click(screen.getByRole('tab', { name: /系統與避坑 Tips/ }));
    expect(screen.getByText(/四大退稅公司與註冊／領現規則對照/)).toBeInTheDocument();
    expect(screen.getByText(/領現金與退刷皆須預先註冊上傳護照＋綁卡/)).toBeInTheDocument();

    // 切到分頁 3：0%名店＆優惠券索引
    fireEvent.click(screen.getByRole('tab', { name: /0%名店＆優惠券/ }));
    const searchInput = screen.getByPlaceholderText(/搜尋店名/);
    fireEvent.change(searchInput, { target: { value: '多慶屋' } });
    expect(screen.getByText(/多慶屋 TAKEYA/)).toBeInTheDocument();

    // 點「在地圖看門市」應帶出 inMapBrandId
    fireEvent.click(screen.getByRole('button', { name: /在地圖看門市/ }));
    expect(onMapJump).toHaveBeenCalledWith('多慶屋');

    // 點「代入費率試算」切換回 Tab 1
    fireEvent.click(screen.getByRole('button', { name: /代入費率試算/ }));
    expect(screen.getByText(/套用商家退稅手續費規格（J-TaxRefund）/)).toBeInTheDocument();
  });

  it('6. Phase A/B 修正回歸：normalizePrefecture 精度、東京視野不再錯載 chubu 分片與熱海仍保留', () => {
    expect(normalizePrefecture('東京', '東京都渋谷区道玄坂1-2-3', '京都勝牛 渋谷店', 35.658, 139.701)).toBe('東京都');
    expect(normalizePrefecture('', '渋谷区道玄坂1-2-3', '京都勝牛 渋谷店', 35.658, 139.701)).toBe('東京都');
    expect(normalizePrefecture('京都', '京都市中京区', '', 35.01, 135.75)).toBe('京都府');

    // 東京都心視野不應併載中部 chubu 分片
    const tokyoViewShards = getShardsForViewport({ north: 35.75, south: 35.62, east: 139.82, west: 139.68 });
    expect(tokyoViewShards).not.toContain('chubu');
    expect(tokyoViewShards).toContain('tokyo');

    // 熱海／伊東視野應仍命中靜岡東部子框而載入 chubu
    const atamiShards = getShardsForViewport({ north: 35.15, south: 35.05, east: 139.12, west: 139.02 });
    expect(atamiShards).toContain('chubu');

    // search_lite v2 hydration 應包含 subcategory / address / region
    const hydrated = hydrateSearchLiteData({
      v: 2,
      d: { b: ['UNIQLO'], c: ['購物藥妝'], p: ['東京都'], st: ['東京站'], sh: ['tokyo'], cu: [''], sb: ['流行服飾'], cw: ['中央区銀座'], rg: ['關東'] },
      r: [['u1', 'UNIQLO TOKYO', '', 0, 0, 0, 0, 3, 35.67, 139.76, 0, 0, 0, 0, 0]]
    });
    expect(hydrated[0].subcategory).toBe('流行服飾');
    expect(hydrated[0].address).toBe('中央区銀座');
    expect(hydrated[0].region).toBe('關東');
  });
});
