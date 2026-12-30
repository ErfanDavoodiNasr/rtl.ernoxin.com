import {afterEach, beforeEach, describe, expect, it} from 'vitest'
import {createRoot, type Root} from 'react-dom/client'
import {act} from 'react'
import MarkdownPreview from './MarkdownPreview'
import {preprocessMarkdown} from '../utils/markdownUtils'
import matrixMarkdown from '../../tests/fixtures/rendering/notebooklm-matrices.md?raw'
import protocolMarkdown from '../../tests/fixtures/rendering/engineering-protocol-8283.md?raw'
import mixedBidiMarkdown from '../../tests/fixtures/rendering/mixed-bidi.md?raw'
import tablesMarkdown from '../../tests/fixtures/rendering/tables.md?raw'
import unicodeMarkdown from '../../tests/fixtures/rendering/unicode.md?raw'

const DOCUMENTS = [
    {file: 'notebooklm-matrices.md', title: 'matrix exercises', table: true, heading: true, source: matrixMarkdown},
    {file: 'engineering-protocol-8283.md', title: 'protocol-style technical prose', table: true, heading: true, source: protocolMarkdown},
    {file: 'mixed-bidi.md', title: 'mixed right-to-left and left-to-right text', table: false, heading: false, source: mixedBidiMarkdown},
    {file: 'tables.md', title: 'dense tables and wrapped values', table: true, heading: false, source: tablesMarkdown},
    {file: 'unicode.md', title: 'unicode and unusual punctuation', table: false, heading: false, source: unicodeMarkdown},
] as const

async function waitForKatexReady(host: HTMLElement) {
    const deadline = Date.now() + 5000
    while (Date.now() < deadline) {
        if (host.querySelector('[data-katex-status]')?.getAttribute('data-katex-status') === 'ready') return
        await act(async () => new Promise((resolve) => setTimeout(resolve, 30)))
    }
    throw new Error('KaTeX preview did not become ready')
}

async function waitForCodeBlock(host: HTMLElement) {
    const deadline = Date.now() + 3000
    while (Date.now() < deadline) {
        if (host.querySelector('.code-block-wrapper')) return
        await act(async () => new Promise((resolve) => setTimeout(resolve, 30)))
    }
}

describe('rich document rendering fixtures', () => {
    let host: HTMLDivElement
    let root: Root

    beforeEach(() => {
        host = document.createElement('div')
        document.body.appendChild(host)
        root = createRoot(host)
    })

    afterEach(() => {
        act(() => root.unmount())
        host.remove()
    })

    for (const fixture of DOCUMENTS) {
        it(`renders ${fixture.title} into structured, readable elements`, async () => {
            const markdown = preprocessMarkdown(fixture.source)
            await act(async () => root.render(<article className="markdown-body"><MarkdownPreview markdown={markdown} theme="light"/></article>))
            await waitForKatexReady(host)

            expect(host.querySelectorAll('.katex-error')).toHaveLength(0)
            expect(host.querySelector('.markdown-body')).not.toBeNull()
            expect((host.querySelector('p') !== null)).toBe(fixture.file !== 'tables.md')
            expect(host.querySelectorAll('h1, h2, h3').length > 0).toBe(fixture.heading)
            expect(host.querySelectorAll('table').length > 0).toBe(fixture.table)
            if (fixture.table) expect(host.querySelectorAll('th').length).toBeGreaterThan(0)
            expect(host.textContent).toContain(fixture.file === 'engineering-protocol-8283.md' ? 'ISO-8283/PORT-A' : fixture.file === 'notebooklm-matrices.md' ? 'دستگاه' : '')

            if (fixture.file === 'notebooklm-matrices.md') {
                expect(host.querySelectorAll('.katex').length).toBeGreaterThanOrEqual(8)
                expect(host.querySelectorAll('ol ul, ul ol, ol ol, ul ul').length).toBeGreaterThan(0)
                expect(host.textContent).toContain('det(A)')
                const outsideMath = host.cloneNode(true) as HTMLElement
                outsideMath.querySelectorAll('.katex').forEach((node) => node.remove())
                expect(outsideMath.textContent).not.toContain('\\begin{aligned}')
            }
            if (fixture.file === 'engineering-protocol-8283.md') {
                await waitForCodeBlock(host)
                expect(host.querySelector('.code-block-wrapper code')).not.toBeNull()
                expect(host.querySelector('.code-block-wrapper')?.getAttribute('dir')).toBe('ltr')
                expect(host.querySelectorAll('.katex').length).toBeGreaterThan(0)
                expect(host.textContent).toContain('A→B / 7.5 ms')
            }
        })
    }
})
