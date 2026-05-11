import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL: 'https://omg-qa-task.vercel.app',
    extraHTTPHeaders: { 'Accept': 'application/json' },
  },
  reporter: [['list'], ['html', { open: 'never' }]],
});
