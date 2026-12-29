import {expect, test} from '@playwright/test'
import {readFileSync} from 'node:fs'

test('Markdown download preserves the editor source byte for byte', async ({page}) => {
    await page.goto('/')
    await page.getByRole('tab', {name: /ویرایش/}).click()
    const source = [
        '# متن اصلی',
        '',
        'فرمول خام: $\\ce{H2O}$ و متن فارسی.',
        '',
        '    چهار فاصلهٔ عمدی',
        '',
        'URL: https://example.com/a?b=(c)&d=1',
    ].join('\n')
    await page.locator('textarea.textarea').fill(source)

    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', {name: /خروجی/}).click()
    await page.getByRole('button', {name: /فایل Markdown/}).click()
    const download = await downloadPromise
    const path = await download.path()
    expect(path).toBeTruthy()
    expect(readFileSync(path!, 'utf8')).toBe(source)
})
