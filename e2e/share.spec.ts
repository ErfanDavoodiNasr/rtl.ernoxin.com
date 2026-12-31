import {expect, test} from '@playwright/test'

const shareId = '123e4567-e89b-42d3-a456-426614174000'

test.describe('read only sharing', () => {
    test('explains why an empty document cannot be shared', async ({page}) => {
        let postCount = 0
        await page.route('**/api/share.php', async (route) => {
            postCount++
            await route.abort()
        })

        await page.goto('/')
        const shareButton = page.getByRole('button', {name: /اشتراک/})
        await expect(shareButton).toBeEnabled()
        await shareButton.click()
        await expect(page.locator('.toast')).toContainText('ابتدا متنی برای اشتراک‌گذاری وارد کنید')
        expect(postCount).toBe(0)
    })

    test('creates a share link and opens its content in preview mode', async ({page}) => {
        await page.addInitScript(() => {
            Object.defineProperty(navigator, 'clipboard', {
                configurable: true,
                value: {writeText: async (value: string) => localStorage.setItem('test-copied-link', value)},
            })
        })
        await page.route('**/api/share.php', async (route) => {
            await route.fulfill({
                status: 201,
                contentType: 'application/json',
                body: JSON.stringify({id: shareId, url: `/?s=${shareId}`}),
            })
        })
        await page.route(`**/shares/${shareId}/content.json`, async (route) => {
            await route.fulfill({
                contentType: 'application/json',
                body: JSON.stringify({content: '# محتوای اشتراکی\n\nمتن فقط خواندنی'}),
            })
        })

        await page.goto('/')
        await page.getByRole('tab', {name: /ویرایش/}).click()
        await page.locator('textarea.textarea').fill('# محتوای اشتراکی\n\nمتن فقط خواندنی')
        await page.getByRole('button', {name: /اشتراک/}).click()
        const dialog = page.getByRole('dialog', {name: /لینک آماده/})
        await expect(dialog).toBeVisible()
        const origin = await page.evaluate(() => window.location.origin)
        await expect(dialog.getByLabel('لینک اشتراک‌گذاری')).toHaveValue(`${origin}/?s=${shareId}`)
        await expect(dialog.getByRole('link', {name: 'WhatsApp'})).toHaveAttribute('href', /wa\.me/)
        await expect(dialog.getByRole('link', {name: 'Telegram'})).toHaveAttribute('href', /t\.me\/share\/url/)
        await dialog.getByRole('button', {name: /کپی لینک/}).click()
        await expect.poll(() => page.evaluate(() => localStorage.getItem('test-copied-link'))).toBe(`${origin}/?s=${shareId}`)
        await page.goto(`/?s=${shareId}`)
        await page.evaluate(() => localStorage.setItem('arnooxine-content', 'متن شخصی محلی'))
        await expect(page.getByRole('status')).toContainText('نسخه اشتراک‌گذاری‌شده')
        await expect(page.locator('.markdown-body')).toContainText('محتوای اشتراکی')
        await expect(page.getByRole('tab', {name: /ویرایش/})).toHaveCount(0)
        await expect(page.getByRole('button', {name: /اشتراک/})).toHaveCount(0)
        await expect(page.getByRole('button', {name: /تاریخچه تغییرات/})).toHaveCount(0)
        await expect(page.getByRole('button', {name: /پاک کردن سند/})).toHaveCount(0)
        await expect.poll(() => page.evaluate(() => localStorage.getItem('arnooxine-content'))).toBe('متن شخصی محلی')
    })

    test('explains when identical content reuses the previous link', async ({page}) => {
        await page.route('**/api/share.php', (route) => route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({id: shareId, url: `/?s=${shareId}`, reused: true}),
        }))

        await page.goto('/')
        await page.getByRole('tab', {name: /ویرایش/}).click()
        await page.locator('textarea.textarea').fill('# متن تکراری')
        await page.getByRole('button', {name: /اشتراک/}).click()

        const dialog = page.getByRole('dialog', {name: /لینک آماده/})
        await expect(dialog).toBeVisible()
        await expect(dialog.locator('.share-reused-note')).toContainText('همان لینک قبلی دوباره استفاده شد')
        const origin = await page.evaluate(() => window.location.origin)
        await expect(dialog.getByLabel('لینک اشتراک‌گذاری')).toHaveValue(`${origin}/?s=${shareId}`)
    })

    test('reports the current broken document and confirms the stored report', async ({page}) => {
        let reportPayload: {markdown?: string; metadata?: {viewport?: string}} | null = null
        await page.route('**/api/report.php', async (route) => {
            reportPayload = route.request().postDataJSON()
            await route.fulfill({
                status: 201,
                contentType: 'application/json',
                body: JSON.stringify({id: shareId}),
            })
        })

        await page.goto('/')
        await page.getByRole('tab', {name: /ویرایش/}).click()
        const source = '# ماتریس مشکل‌دار\n\nمتن ترکیبی RTL و ISO 8283 / A→B'
        await page.locator('textarea.textarea').fill(source)
        await page.getByRole('button', {name: /ابزارها/}).click()
        await page.getByRole('button', {name: 'گزارش مشکل نمایش متن'}).click()

        const dialog = page.getByRole('dialog', {name: 'گزارش مشکل نمایش'})
        await expect(dialog.locator('pre')).toHaveText(source)
        await dialog.getByRole('button', {name: 'ثبت گزارش'}).click()
        await expect(dialog).toHaveCount(0)
        await expect(page.getByRole('status')).toContainText('گزارش خطا ثبت شد')
        expect(reportPayload?.markdown).toBe(source)
        expect(reportPayload?.metadata?.viewport).toMatch(/^\d+x\d+$/)
    })

    test('keeps the report dialog available after a server error', async ({page}) => {
        await page.route('**/api/report.php', (route) => route.fulfill({
            status: 413,
            contentType: 'application/json',
            body: JSON.stringify({error: 'گزارش بزرگ است'}),
        }))
        await page.goto('/')
        await page.getByRole('tab', {name: /ویرایش/}).click()
        await page.locator('textarea.textarea').fill('# گزارش آزمایشی')
        await page.getByRole('button', {name: /ابزارها/}).click()
        await page.getByRole('button', {name: 'گزارش مشکل نمایش متن'}).click()
        const dialog = page.getByRole('dialog', {name: 'گزارش مشکل نمایش'})
        await dialog.getByRole('button', {name: 'ثبت گزارش'}).click()
        await expect(dialog).toBeVisible()
        await expect(page.getByRole('status')).toContainText('گزارش بزرگ است')
        await dialog.getByRole('button', {name: 'انصراف'}).click()
        await expect(dialog).toHaveCount(0)
    })

    test('supports clipboard fallback and the device share sheet', async ({page}) => {
        await page.addInitScript(() => {
            Object.defineProperty(navigator, 'clipboard', {
                configurable: true,
                value: {writeText: async () => { throw new Error('clipboard denied') }},
            })
            Object.defineProperty(navigator, 'share', {
                configurable: true,
                value: async (data: {url?: string}) => sessionStorage.setItem('test-native-share', data.url || ''),
            })
            document.execCommand = (command: string) => {
                if (command === 'copy') {
                    const input = document.activeElement instanceof HTMLTextAreaElement
                        ? document.activeElement
                        : document.querySelector('textarea')
                    sessionStorage.setItem('test-copy-fallback', input?.value || '')
                    return true
                }
                return false
            }
        })
        await page.route('**/api/share.php', (route) => route.fulfill({
            status: 201,
            contentType: 'application/json',
            body: JSON.stringify({id: shareId}),
        }))

        await page.goto('/')
        await page.getByRole('tab', {name: /ویرایش/}).click()
        await page.locator('textarea.textarea').fill('# لینک برای کپی')
        await page.getByRole('button', {name: /اشتراک/}).click()
        const dialog = page.getByRole('dialog', {name: /لینک آماده/})
        const origin = await page.evaluate(() => window.location.origin)
        await dialog.getByRole('button', {name: /کپی لینک/}).click()
        await expect.poll(() => page.evaluate(() => sessionStorage.getItem('test-copy-fallback'))).toBe(`${origin}/?s=${shareId}`)
        await dialog.getByRole('button', {name: /اشتراک‌گذاری دستگاه/}).click()
        await expect.poll(() => page.evaluate(() => sessionStorage.getItem('test-native-share'))).toBe(`${origin}/?s=${shareId}`)
    })
})
