import { defineConfig, devices } from '@playwright/test'

// macOS: Ist der Bildschirm aus, behält WindowServer jede Fensteraufnahme von WebKit, bis er abstürzt und die
// Anmeldung samt allen Programmen beendet (microsoft/playwright#43066). Deshalb dort Traces ohne Bilder;
// global-setup.mjs hält zusätzlich den Bildschirm wach.
const trace = process.platform === 'darwin' ? { mode: 'retain-on-failure', screenshots: false, snapshots: true, sources: true } : 'retain-on-failure'

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.mjs',
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { trace, screenshot: 'only-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], colorScheme: 'light' } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], colorScheme: 'dark' } }
  ]
})
