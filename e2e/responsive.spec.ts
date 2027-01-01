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

    test('light and dark themes use a calm blue accent with readable text contrast', async ({page}) => {
        await page.goto('/')
        await page.getByRole('button', {name: /ابزارها/}).click()

        const themeButton = page.locator('.tools-panel .btn-theme')
        for (const expectedTheme of ['light', 'dark'] as const) {
            const currentTheme = await page.locator('html').getAttribute('data-theme')
            if (currentTheme !== expectedTheme) {
                await themeButton.click()
            }
            await expect(page.locator('html')).toHaveAttribute('data-theme', expectedTheme)
            await expect.poll(async () => page.locator('.btn-primary').first().evaluate((button) => {
                const root = getComputedStyle(document.documentElement)
                const buttonStyle = getComputedStyle(button)
                const resolveColor = (value: string) => {
                    const probe = document.createElement('span')
                    probe.style.color = value
                    document.body.append(probe)
                    const resolved = getComputedStyle(probe).color
                    probe.remove()
                    return resolved
                }

                return buttonStyle.backgroundColor === resolveColor(root.getPropertyValue('--accent'))
                    && buttonStyle.color === resolveColor(root.getPropertyValue('--accent-contrast'))
            })).toBe(true)

            const palette = await page.evaluate(() => {
                const parseColor = (value: string): [number, number, number] => {
                    const color = value.trim()
                    const hex = color.match(/^#([\da-f]{3}|[\da-f]{6})$/i)
                    if (hex) {
                        const digits = hex[1].length === 3
                            ? [...hex[1]].map((digit) => `${digit}${digit}`).join('')
                            : hex[1]
                        return [0, 2, 4].map((index) => Number.parseInt(digits.slice(index, index + 2), 16)) as [number, number, number]
                    }

                    const rgb = color.match(/^rgba?\(([^)]+)\)$/i)
                    if (rgb) {
                        return rgb[1].split(',').slice(0, 3).map((channel) => Number.parseFloat(channel.trim())) as [number, number, number]
                    }
                    throw new Error(`Unsupported computed color: ${color}`)
                }
                const luminance = ([red, green, blue]: [number, number, number]) => {
                    const linear = (channel: number) => {
                        const normalized = channel / 255
                        return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
                    }
                    return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)
                }
                const contrast = (foreground: [number, number, number], background: [number, number, number]) => {
                    const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
                    return (values[0] + 0.05) / (values[1] + 0.05)
                }

                const root = getComputedStyle(document.documentElement)
                const base = parseColor(root.getPropertyValue('--bg-base'))
                const surface = parseColor(root.getPropertyValue('--bg-surface'))
                const primary = parseColor(root.getPropertyValue('--text-primary'))
                const secondary = parseColor(root.getPropertyValue('--text-secondary'))
                const accent = parseColor(root.getPropertyValue('--accent'))
                const button = document.querySelector<HTMLElement>('.btn-primary')
                if (!button) throw new Error('Primary action is missing')
                const buttonStyle = getComputedStyle(button)

                return {
                    accent,
                    backgroundLuminance: luminance(base),
                    primaryContrast: contrast(primary, surface),
                    secondaryContrast: contrast(secondary, surface),
                    buttonContrast: contrast(parseColor(buttonStyle.color), parseColor(buttonStyle.backgroundColor)),
                }
            })

            expect(palette.accent[2], `${expectedTheme} accent should be blue, not green`).toBeGreaterThan(palette.accent[1])
            if (expectedTheme === 'light') {
                expect(palette.backgroundLuminance, 'light theme background luminance').toBeGreaterThan(0.8)
            } else {
                expect(palette.backgroundLuminance, 'dark theme background luminance').toBeLessThan(0.02)
            }
            expect(palette.primaryContrast, `${expectedTheme} primary text contrast`).toBeGreaterThanOrEqual(7)
            expect(palette.secondaryContrast, `${expectedTheme} secondary text contrast`).toBeGreaterThanOrEqual(4.5)
            expect(palette.buttonContrast, `${expectedTheme} primary action contrast`).toBeGreaterThanOrEqual(4.5)
        }
    })
})
