import { test as base, expect } from '@playwright/test';

const ALLOWED_EXTERNAL_ERROR_RE = /tiles\.openfreemap\.org|fonts\.googleapis\.com|fonts\.gstatic\.com|cyberjapandata\.gsi\.go\.jp|images\.unsplash\.com|nominatim\.openstreetmap\.org|photon\.komoot\.io|open\.er-api\.com|api\.frankfurter/i;

export const test = base.extend({
  consoleErrors: [
    async ({ page }, use) => {
      const errors = [];
      const pageErrors = [];
      const onConsole = (msg) => {
        if (msg.type() === 'error') {
          const text = msg.text();
          if (!ALLOWED_EXTERNAL_ERROR_RE.test(text)) {
            errors.push(text);
          }
        }
      };
      const onPageError = (err) => {
        pageErrors.push(err.message);
      };
      page.on('console', onConsole);
      page.on('pageerror', onPageError);
      await use({ errors, pageErrors });
      page.off('console', onConsole);
      page.off('pageerror', onPageError);
    },
    { auto: true }
  ]
});

export { expect };
