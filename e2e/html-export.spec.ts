import {expect, test} from '@playwright/test'
import {readFileSync} from 'node:fs'

test('downloads a self-contained offline HTML document', async ({page}) => {
    test.setTimeout(120_000)
    const htmlRequests: string[] = []
    const exportFetchRequests: string[] = []
    const consoleErrors: string[] = []
    page.on('request', (request) => {
        if (request.url() !== 'about:blank' && !request.url().startsWith('data:')) {
            htmlRequests.push(request.url())
        }
        if (request.resourceType() === 'fetch' || request.resourceType() === 'xhr') {
            exportFetchRequests.push(request.url())
        }
    })
    page.on('console', (message) => {
        if (message.type() === 'error') consoleErrors.push(message.text())
    })
    await page.goto('/')
    await page.getByRole('tab', {name: /ویرایش/}).click()
    await page.locator('textarea.textarea').fill([
        '# خروجی آفلاین',
        '',
        'فرمول $E=mc^2$ باید بدون اینترنت نمایش داده شود.',
        '',
        '| شناسه | توضیح |',
        '| --- | --- |',
        '| ۱ | متن جدول |',
    ].join('\n'))
    await page.getByRole('tab', {name: /پیش‌نمایش/}).click()
    await expect(page.locator('.markdown-body')).toContainText('خروجی آفلاین')
    await expect(page.locator('[data-preview-pending]')).toHaveCount(0, {timeout: 30_000})

    const exportButton = page.getByRole('button', {name: /خروجی/})
    await expect(exportButton).toBeEnabled()
    exportFetchRequests.length = 0
    await exportButton.click()
    await expect(page.getByRole('menu')).toBeVisible()
    const downloadPromise = page.waitForEvent('download', {timeout: 90_000})
    await page.getByRole('button', {name: /فایل وب آفلاین/}).click()
    const download = await downloadPromise
    expect(exportFetchRequests, 'HTML export must use bundled fonts without browser Fetch/XHR').toEqual([])
    expect(download.suggestedFilename()).toMatch(/\.html$/i)
    const path = await download.path()
    expect(path).toBeTruthy()
    const html = readFileSync(path!, 'utf8')
    expect(html).toContain('خروجی آفلاین')
    expect(html).toContain('E=mc^2')
    expect(html).not.toMatch(/<script\b/i)
    expect(html).not.toMatch(/(?:src|href)="https?:\/\//i)

    // Block every HTTP(S) request before opening the exported artifact. The
    // only permitted resources are data URLs embedded in the HTML itself.
    htmlRequests.length = 0
    consoleErrors.length = 0
    await page.route(/^https?:/, (route) => route.abort())
    await page.setContent(html)
    await expect(page.locator('.markdown-body')).toContainText('خروجی آفلاین')
    await expect(page.locator('.katex')).toHaveCount(1)
    await expect(page.locator('.katex .katex-html')).toContainText('E')
    await page.evaluate(() => document.fonts.ready)
    const fonts = await page.evaluate(() => ({
        katex: document.fonts.check('16px KaTeX_Main'),
        persian: document.fonts.check('16px Vazirmatn'),
    }))
    expect(fonts).toEqual({katex: true, persian: true})
    expect(htmlRequests).toEqual([])
    expect(consoleErrors).toEqual([])
    const table = await page.locator('table').evaluate((el) => ({
        width: el.getBoundingClientRect().width,
        parent: el.parentElement!.getBoundingClientRect().width,
    }))
    expect(table.width).toBeLessThanOrEqual(table.parent + 1)
})
