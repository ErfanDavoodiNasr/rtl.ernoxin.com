import {expect, test} from '@playwright/test'
import {readFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '../tests/fixtures/rendering')
const fixtures = [
    {file: 'notebooklm-matrices.md', text: 'ماتریس ضرایب'},
    {file: 'engineering-protocol-8283.md', text: 'ISO-8283/PORT-A'},
    {file: 'mixed-bidi.md', text: 'API'},
    {file: 'tables.md', text: 'Col1'},
    {file: 'unicode.md', text: '👩‍💻'},
] as const

for (const item of fixtures) {
    test(`rich fixture ${item.file} fits portrait and landscape mobile preview`, async ({page}) => {
        const markdown = readFileSync(join(root, item.file), 'utf8')
        for (const viewport of [{width: 320, height: 640}, {width: 568, height: 320}]) {
            await page.setViewportSize(viewport)
            await page.goto('/')
            await page.getByRole('tab', {name: /ویرایش/}).click()
            await page.locator('textarea.textarea').fill(markdown)
            await page.getByRole('tab', {name: /پیش‌نمایش/}).click()
            await expect(page.locator('.markdown-body')).toContainText(item.text, {timeout: 30_000})
            await expect(page.locator('[data-katex-status="pending"]')).toHaveCount(0, {timeout: 30_000})

            const dimensions = await page.evaluate(() => ({
                viewport: document.documentElement.clientWidth,
                document: document.documentElement.scrollWidth,
                preview: document.querySelector('.preview-content')?.clientWidth ?? 0,
                article: document.querySelector('.markdown-body')?.scrollWidth ?? 0,
            }))
            expect(dimensions.document - dimensions.viewport, `${item.file} at ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(1)
            expect(dimensions.article - dimensions.preview, `${item.file} preview overflow`).toBeLessThanOrEqual(1)
        }
    })
}
