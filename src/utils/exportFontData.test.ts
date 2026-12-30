import {expect, test} from 'vitest'
import {getExportFontData, loadExportFontGroup} from './exportFontData'

test('offline export font families are lazy and available as embedded data URLs', async () => {
    await expect(getExportFontData('vazirmatn-arabic-400-normal.woff2'))
        .resolves.toMatch(/^data:font\/woff2;base64,/)
    await expect(getExportFontData('KaTeX_Main-Regular.woff2'))
        .resolves.toMatch(/^data:font\/woff2;base64,/)
    await expect(getExportFontData('Shabnam.woff2'))
        .resolves.toMatch(/^data:font\/woff2;base64,/)
    await expect(loadExportFontGroup('katex')).resolves.toHaveProperty('KaTeX_Main-Regular.woff2')
    await expect(getExportFontData('unknown-font.woff2')).resolves.toBeUndefined()
})
