import {defineConfig, devices} from '@playwright/test'

const port = process.env.PLAYWRIGHT_PORT || '4173'
const baseURL = process.env.PLAYWRIGHT_BASE_URL || `http://127.0.0.1:${port}`

export default defineConfig({
    testDir: './e2e',
    testMatch: /^(?!.*\/\._).*\.spec\.ts$/,
    testIgnore: ['**/._*', '**/._*.ts'],
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    reporter: 'list',
    use: {
        baseURL,
        trace: 'on-first-retry',
    },
    webServer: {
        command: `npx vite preview --port ${port} --host 127.0.0.1`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
    },
    projects: [
        {name: 'chromium', use: {...devices['Desktop Chrome']}},
        {name: 'firefox', use: {...devices['Desktop Firefox']}},
        {name: 'webkit', use: {...devices['Desktop Safari']}},
        {name: 'mobile', use: {...devices['Pixel 5']}},
    ],
})
