import {afterEach, beforeEach, describe, expect, it} from 'vitest'
import {createRoot, type Root} from 'react-dom/client'
import {act} from 'react'
import MarkdownPreview from './MarkdownPreview'
import {preprocessMarkdown} from '../utils/markdownUtils'

async function flush(ms = 0) {
    await act(async () => {
        await new Promise((r) => setTimeout(r, ms))
    })
}

async function waitForKatexReady(host: HTMLElement, timeoutMs = 5000) {
    const start = Date.now()
    while (Date.now() - start < timeoutMs) {
        if (host.querySelector('[data-katex-status]')?.getAttribute('data-katex-status') === 'ready') {
            return
        }
        await flush(50)
    }
    throw new Error('Timed out waiting for KaTeX ready')
}

const COMPLEX_CASES: Array<{ name: string; md: string; minKatex: number }> = [
    {
        name: 'nested matrices with fractions (bmatrix + pmatrix + dfrac)',
        md: String.raw`$$M = \begin{bmatrix} \dfrac{1}{2} & \begin{pmatrix} \frac{a}{b} & \frac{c}{d} \\ \frac{e}{f} & \frac{g}{h} \end{pmatrix} \\ -\frac{3}{7} & \begin{vmatrix} x & y \\ z & w \end{vmatrix} \end{bmatrix}$$`,
        minKatex: 1,
    },
    {
        name: 'augmented matrix with array syntax',
        md: String.raw`$$\left[\begin{array}{ccc|c} 1 & 2 & -1 & 4 \\ 0 & \frac{1}{2} & 3 & -2 \\ 0 & 0 & 1 & \frac{3}{7} \end{array}\right]$$`,
        minKatex: 1,
    },
    {
        name: 'continued fractions and nested sums/integrals',
        md: String.raw`$$\int_0^\infty \sum_{n=1}^{\infty} \frac{1}{n^2 + x^2} \, dx = \cfrac{1}{1 + \cfrac{1}{2 + \cfrac{1}{3 + \ddots}}}$$`,
        minKatex: 1,
    },
    {
        name: 'overset, underset, underbrace, overbrace',
        md: String.raw`$$\underbrace{a + b + \cdots + z}_{26 \text{ terms}} \overset{\text{def}}{=} \underset{i}{\sum} x_i$$`,
        minKatex: 1,
    },
    {
        name: 'inline math adjacent to Persian punctuation and bold',
        md: 'اگر $A = \\begin{bmatrix} 1 & 0 \\\\ 0 & 1 \\end{bmatrix}$ باشد، آنگاه **نتیجه** این است: $(A^{-1})^t = (A^t)^{-1}$.',
        minKatex: 2,
    },
    {
        name: 'chemistry reactions and physical units inside and outside math',
        md: String.raw`واکنش \ce{2H2(g) + O2(g) -> 2H2O(l)} با آنتالپی \pu{-572 kJ/mol} و $$\ce{Fe2(SO4)3 + 6NaOH -> 2Fe(OH)3 v + 3Na2SO4}$$`,
        minKatex: 3,
    },
    {
        name: 'deeply indented prose after $$ inside numbered list',
        md: [
            '1. **مرحله اول:**',
            '   $$\\begin{bmatrix} 1 & 2 \\\\ 3 & 4 \\end{bmatrix}$$',
            '   پس $x = \\frac{1}{2}$ و **تمام** است.',
            '      $$y = \\frac{3}{4}$$',
            '      بنابراین $x + y = \\frac{5}{4}$ برقرار است.',
        ].join('\n'),
        minKatex: 4,
    },
    {
        name: 'wide table with inline math inside cells',
        md: [
            '| ستون ۱ | ستون ۲ | ستون ۳ | ستون ۴ | ستون ۵ | ستون ۶ |',
            '|---|---|---|---|---|---|',
            '| $A$ | $\\det(A)$ | $\\operatorname{tr}(A)$ | $A^{-1}$ | $A^t$ | $\\lambda_1, \\lambda_2$ |',
            '| $\\begin{bmatrix}1&0\\\\0&1\\end{bmatrix}$ | $1$ | $2$ | $I$ | $I$ | $1, 1$ |',
        ].join('\n'),
        minKatex: 12,
    },
]

describe('Complex math & edge-case stress tests', () => {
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

    for (const tc of COMPLEX_CASES) {
        it(`renders cleanly without errors or code-block leaks: ${tc.name}`, async () => {
            const once = preprocessMarkdown(tc.md)
            // Must be strictly idempotent
            expect(preprocessMarkdown(once)).toBe(once)

            await act(async () => {
                root.render(<MarkdownPreview markdown={once} theme="light"/>)
            })
            await waitForKatexReady(host)

            expect(host.querySelectorAll('.katex-error').length).toBe(0)
            expect(host.querySelectorAll('.katex').length).toBeGreaterThanOrEqual(tc.minKatex)
            expect(host.querySelectorAll('pre, code').length).toBe(0)

            // No raw LaTeX delimiters/commands outside KaTeX
            const clone = host.cloneNode(true) as HTMLElement
            clone.querySelectorAll('.katex').forEach((el) => el.remove())
            const text = clone.textContent || ''
            expect(text).not.toContain('$$')
            expect(text).not.toContain('\\begin{')
            expect(text).not.toContain('\\frac')
            expect(text).not.toContain('\\ce{')
            expect(text).not.toContain('\\pu{')
        })
    }
})
