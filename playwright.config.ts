import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/browser',
  timeout: 45000,
  use: { baseURL: 'http://127.0.0.1:4321' },
  webServer: {
    command: process.env.TEST_DATABASE_URL
      ? 'node --import tsx tests/fixtures/browser-server.ts'
      : 'npm run start',
    env: { HOST: '127.0.0.1', PORT: '4321' },
    stdout: 'pipe',
    url: 'http://127.0.0.1:4321/health',
    reuseExistingServer: !process.env.CI && !process.env.TEST_DATABASE_URL,
  },
  projects: [
    { name: 'desktop', use: { browserName: 'chromium', viewport: { width: 1440, height: 1000 } } },
    { name: 'mobile', use: { browserName: 'chromium', viewport: { width: 390, height: 844 } } },
  ],
});
