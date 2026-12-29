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
        await expect(page.locator('.toast')).toBeVisible()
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
})
