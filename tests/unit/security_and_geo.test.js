import { describe, it, expect } from 'vitest';
import { escapeHtml, sanitizeHttpUrl } from '../../src/utils/sanitize.js';
import { calculateDistance, STATION_RADIUS_METERS } from '../../src/utils/geo.js';

describe('Security Utilities (XSS & URL Sanitization)', () => {
  it('escapeHtml 應完整跳脫 HTML 特殊字元，防禦 XSS 注入', () => {
    const payload = `<img src=x onerror="alert('xss')">&\`test\``;
    const escaped = escapeHtml(payload);
    expect(escaped).not.toContain('<img');
    expect(escaped).not.toContain('"');
    expect(escaped).toBe('&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;&amp;&#96;test&#96;');
  });

  it('sanitizeHttpUrl 應僅允許 http/https 協議並阻擋 javascript/data 協議', () => {
    expect(sanitizeHttpUrl('https://www.toyoko-inn.com/china/search/detail/00055/')).toBe(
      'https://www.toyoko-inn.com/china/search/detail/00055/'
    );
    expect(sanitizeHttpUrl('http://example.com/path')).toBe('http://example.com/path');
    expect(sanitizeHttpUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe('');
    expect(sanitizeHttpUrl('   ')).toBe('');
  });
});

describe('Cloudflare Worker Auth Protection', () => {
  it('Worker /crawl/apa 應拒絕 GET 請求（405）並拒絕未帶 Token 的 POST 請求（401）', async () => {
    const { default: worker } = await import('../../workers/apa-crawler/src/index.js');

    const getRes = await worker.fetch(new Request('https://worker.test/crawl/apa', { method: 'GET' }), {}, {});
    expect(getRes.status).toBe(405);

    const unauthPost = await worker.fetch(
      new Request('https://worker.test/crawl/apa', { method: 'POST' }),
      { CRAWLER_API_TOKEN: 'secret-token-123' },
      {}
    );
    expect(unauthPost.status).toBe(401);
  });
});

describe('Shared Geo Utilities', () => {
  it('calculateDistance 應精準計算兩點公尺距離且 STATION_RADIUS_METERS 統一為 2500m', () => {
    expect(STATION_RADIUS_METERS).toBe(2500);
    // 新宿站到新宿歌舞伎町約 400~600m
    const dist = calculateDistance(35.689592, 139.700413, 35.6940, 139.7010);
    expect(dist).toBeGreaterThan(400);
    expect(dist).toBeLessThan(600);
  });
});
