import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 20_000,
  use: {
    browserName: 'chromium',
    channel: process.env.PW_CHANNEL || undefined,
    viewport: { width: 1366, height: 900 },
    locale: 'zh-CN',
    offline: true,
    screenshot: 'only-on-failure',
  },
  reporter: 'list',
})
