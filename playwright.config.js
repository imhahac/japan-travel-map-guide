import fs from 'fs';
import { defineConfig } from '@playwright/test';

const LOCAL_CHROMIUM = '/usr/bin/chromium';
const executablePath = process.env.CHROME_PATH || (fs.existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined);

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  expect: {
    timeout: 12_000
  },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    headless: true,
    launchOptions: {
      ...(executablePath ? { executablePath } : {}),
      args: [
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--use-gl=angle',
        '--use-angle=swiftshader-webgl',
        '--enable-webgl',
        '--ignore-gpu-blocklist'
      ]
    },
    trace: 'retain-on-failure'
  },
  projects: [
    {
      name: 'desktop-chromium',
      testMatch: /.*app\.spec\.js/,
      use: { viewport: { width: 1280, height: 800 }, hasTouch: false }
    },
    {
      name: 'mobile-chromium',
      testMatch: /.*mobile\.spec\.js/,
      use: {
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true
      }
    }
  ],
  webServer: {
    command: 'npx vite preview --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000
  }
});
