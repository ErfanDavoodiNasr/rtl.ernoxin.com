import {expect, test} from '@playwright/test'

const VIEWPORTS = [
    {name: '320x568', width: 320, height: 568},
    {name: '375x812', width: 375, height: 812},
    {name: '390x844', width: 390, height: 844},
    {name: '414x896', width: 414, height: 896},
    {name: '568x320 landscape', width: 568, height: 320},
    {name: '844x390 landscape', width: 844, height: 390},
    {name: '768x1024', width: 768, height: 1024},
    {name: '1024x768', width: 1024, height: 768},
    {name: '1366x768', width: 1366, height: 768},
    {name: '1920x1080', width: 1920, height: 1080},
] as const

test.describe('responsive shell', () => {
    for (const vp of VIEWPORTS) {
        test(`usable chrome at ${vp.name}`, async ({page}) => {
            await page.setViewportSize({width: vp.width, height: vp.height})
            await page.goto('/')

            await expect(page.getByRole('heading', {level: 1})).toBeVisible()
            await expect(page.getByRole('tab', {name: /پیش‌نمایش/})).toBeVisible()
            const toolsButton = page.getByRole('button', {name: /ابزارها/})
            await expect(toolsButton).toBeVisible()
            await expect(page.getByRole('button', {name: /اشتراک/})).toBeVisible()

            for (const control of [toolsButton, page.getByRole('button', {name: /اشتراک/}), page.getByRole('button', {name: /خروجی/})]) {
                const target = await control.boundingBox()
                expect(target).toBeTruthy()
                const cssMinimum = await control.evaluate((element) => Number.parseFloat(getComputedStyle(element).minHeight))
                expect(cssMinimum).toBeGreaterThanOrEqual(44)
                expect(Math.round(target!.height)).toBeGreaterThanOrEqual(44)
            }

            const overflowX = await page.evaluate(
                () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
            )
            expect(overflowX).toBeLessThanOrEqual(1)

            // Secondary controls live in one disclosure, and remain reachable on narrow screens.
            await toolsButton.click()
            const toolsPanel = page.getByRole('region', {name: 'ابزارهای بیشتر'})
            await expect(toolsPanel).toBeVisible()
            await expect(page.getByRole('button', {name: /جایگذاری/})).toBeVisible()
            await expect(page.getByRole('button', {name: 'گزارش مشکل نمایش متن'})).toBeVisible()
            await expect(toolsPanel.getByRole('button', {name: /تم روشن|تم تاریک/})).toBeVisible()
            const toolsBox = await toolsPanel.boundingBox()
            expect(toolsBox).toBeTruthy()
            expect(toolsBox!.x).toBeGreaterThanOrEqual(-2)
            expect(toolsBox!.x + toolsBox!.width).toBeLessThanOrEqual(vp.width + 2)

            // History works on empty docs; export is intentionally disabled until content exists.
            await page.getByRole('button', {name: /تاریخچه/}).click()
            const popover = page.locator('.history-popover')
            await expect(popover).toBeVisible()
            const box = await popover.boundingBox()
            expect(box).toBeTruthy()
            expect(box!.x).toBeGreaterThanOrEqual(-2)
            expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 2)
            expect(box!.y).toBeGreaterThanOrEqual(-2)
            await page.keyboard.press('Escape')
            await expect(popover).toHaveCount(0)
            await expect(toolsPanel).toHaveCount(0)

            await page.getByRole('tab', {name: /ویرایش/}).click()
            await page.locator('textarea.textarea').fill('متن آزمایشی برای خروجی')
            await page.getByRole('button', {name: /خروجی/}).click()
            await expect(page.getByRole('menu')).toBeVisible()
            const menuBox = await page.getByRole('menu').boundingBox()
            expect(menuBox).toBeTruthy()
            expect(menuBox!.x).toBeGreaterThanOrEqual(-2)
            expect(menuBox!.x + menuBox!.width).toBeLessThanOrEqual(vp.width + 2)
            await page.keyboard.press('Escape')
            await expect(page.getByRole('menu')).toHaveCount(0)
        })
    }

    test('share and report dialogs stay inside portrait and landscape screens', async ({page}) => {
        await page.route('**/api/share.php', (route) => route.fulfill({
            status: 201,
            contentType: 'application/json',
            body: JSON.stringify({id: '123e4567-e89b-42d3-a456-426614174000'}),
        }))

        for (const viewport of [{width: 320, height: 568}, {width: 568, height: 320}]) {
            await page.setViewportSize(viewport)
            await page.goto('/')
            await page.getByRole('tab', {name: /ویرایش/}).click()
            await page.locator('textarea.textarea').fill('# گزارش و اشتراک در صفحه کوچک')

            await page.getByRole('button', {name: /ابزارها/}).click()
            await page.getByRole('button', {name: 'گزارش مشکل نمایش متن'}).click()
            const report = page.getByRole('dialog', {name: 'گزارش مشکل نمایش'})
            const reportBackdrop = page.locator('.modal-backdrop')
            let box = await report.boundingBox()
            const overlayBox = await reportBackdrop.boundingBox()
            const layoutViewport = await page.evaluate(() => ({
                innerWidth: window.innerWidth,
                gutter: window.innerWidth - document.documentElement.clientWidth,
                contentWidth: document.documentElement.clientWidth,
                height: window.innerHeight,
            }))
            expect(await reportBackdrop.evaluate((element) => getComputedStyle(element).position)).toBe('fixed')
            expect(overlayBox).toBeTruthy()
            expect(overlayBox!.x).toBeLessThanOrEqual(layoutViewport.gutter)
            expect(overlayBox!.y).toBe(0)
            expect(overlayBox!.x + overlayBox!.width).toBe(layoutViewport.innerWidth)
            expect(overlayBox!.width).toBeGreaterThanOrEqual(layoutViewport.contentWidth)
            expect(overlayBox!.height).toBe(layoutViewport.height)
            expect(box).toBeTruthy()
            expect(box!.x).toBeGreaterThanOrEqual(-1)
            expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1)
            expect(Math.abs((box!.x + box!.width / 2) - (overlayBox!.x + overlayBox!.width / 2))).toBeLessThanOrEqual(1)
            await expect(report.locator('pre')).toContainText('# گزارش و اشتراک در صفحه کوچک')
            await page.keyboard.press('Shift+Tab')
            await expect(report.getByRole('button', {name: /ثبت گزارش/})).toBeFocused()
            await page.keyboard.press('Tab')
            await expect(report.getByRole('button', {name: 'بستن گزارش خطا'})).toBeFocused()
            await report.getByRole('button', {name: 'انصراف'}).click()

            await page.getByRole('button', {name: /اشتراک/}).click()
            const share = page.getByRole('dialog', {name: /لینک آماده/})
            const shareBackdrop = page.locator('.modal-backdrop')
            box = await share.boundingBox()
            const shareOverlayBox = await shareBackdrop.boundingBox()
            expect(await shareBackdrop.evaluate((element) => getComputedStyle(element).position)).toBe('fixed')
            expect(shareOverlayBox).toBeTruthy()
            expect(shareOverlayBox!.x).toBeLessThanOrEqual(layoutViewport.gutter)
            expect(shareOverlayBox!.y).toBe(0)
            expect(shareOverlayBox!.x + shareOverlayBox!.width).toBe(layoutViewport.innerWidth)
            expect(shareOverlayBox!.width).toBeGreaterThanOrEqual(layoutViewport.contentWidth)
            expect(shareOverlayBox!.height).toBe(layoutViewport.height)
            expect(box).toBeTruthy()
            expect(box!.x).toBeGreaterThanOrEqual(-1)
            expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1)
            expect(Math.abs((box!.x + box!.width / 2) - (shareOverlayBox!.x + shareOverlayBox!.width / 2))).toBeLessThanOrEqual(1)
            await expect(share.locator('#share-link')).toHaveValue(/123e4567-e89b-42d3-a456-426614174000/)
            const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
            expect(overflow).toBeLessThanOrEqual(1)
            await page.keyboard.press('Escape')
        }
    })
})
