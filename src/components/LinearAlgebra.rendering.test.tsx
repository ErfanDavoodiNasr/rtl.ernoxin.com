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

const LINEAR_ALGEBRA_SAMPLE = String.raw`
# حل تشریحی تمرینات مبانی ماتریس‌ها و جبر خطی

* افزودن مضرب یک سطر به سطر دیگر: $c D_i + D_j \to D_j$
* تعویض دو سطر: $D_i \leftrightarrow D_j$

## ضرب ماتریس‌ها و مثال نقض

$$A = \begin{bmatrix} 0 & 1 \\ 0 & 0 \end{bmatrix} \neq 0, \quad B = \begin{bmatrix} 1 & 0 \\ 0 & 0 \end{bmatrix} \neq 0$$

$$AB = \begin{bmatrix} 0 & 1 \\ 0 & 0 \end{bmatrix} \begin{bmatrix} 1 & 0 \\ 0 & 0 \end{bmatrix} = \begin{bmatrix} (0)(1) + (1)(0) & (0)(0) + (1)(0) \\ (0)(1) + (0)(0) & (0)(0) + (0)(0) \end{bmatrix} = \begin{bmatrix} 0 & 0 \\ 0 & 0 \end{bmatrix} = 0$$

## ماتریس قطری و بلوکی

$$A^k = \operatorname{diag}(a_1^k, a_2^k, \dots, a_n^k)$$

$$A^n = \begin{bmatrix} 1 & n & 2n & \frac{n(n+1)}{2} \\ 0 & 1 & 0 & 0 \\ 0 & 0 & 1 & n \\ 0 & 0 & 0 & 1 \end{bmatrix}$$

## سیگمای دوگانه و کرونکر

$$\operatorname{tr}(AB) = \sum_{i=1}^n c_{ii} = \sum_{i=1}^n \sum_{k=1}^n a_{ik} b_{ki}$$

$$E_{pq} E_{rs} = \begin{cases} E_{ps} & q = r \\ 0 & q \neq r \end{cases}$$

## ماتریس افزوده و اعمال سطری

$$\begin{bmatrix} 1 & 2 & -1 & \mid & -1 \\ 2 & 2 & 1 & \mid & 1 \\ 3 & 5 & -2 & \mid & -1 \end{bmatrix} \xrightarrow{\substack{-2D_1 + D_2 \to D_2 \\ -3D_1 + D_3 \to D_3}} \begin{bmatrix} 1 & 2 & -1 & \mid & -1 \\ 0 & -2 & 3 & \mid & 3 \\ 0 & -1 & 1 & \mid & 2 \end{bmatrix}$$

## دترمینان و چندجمله‌ای مشخصه

$$C_A(\lambda) = \det(\lambda I - A) = \begin{vmatrix} \lambda & 2 & 3 \\ 1 & \lambda - 1 & 1 \\ -2 & -2 & \lambda - 5 \end{vmatrix} = \lambda^3 - 6\lambda^2 + 11\lambda - 6 = 0$$

## فضای ویژه و ترکیبات خطی

$$E_1 = \left\{ t \begin{bmatrix} -1 \\ -1 \\ 1 \end{bmatrix} \;\middle|\; t \in \mathbb{R} \right\} = \operatorname{span}\left\{\begin{bmatrix} -1 \\ -1 \\ 1 \end{bmatrix}\right\}$$

$$\det(A^2 + B^2) = \det(A + iB) \cdot \overline{\det(A + iB)} = |\det(A + iB)|^2 \ge 0$$

$$a_{ij} = \binom{n+i}{j}$$

| بخش | موضوع | وضعیت |
|---|---|---|
| ۱ | ماتریس‌ها و ضرب | حل شده |
| ۲ | دترمینان و وارون | حل شده |
| ۳ | مقادیر ویژه | حل شده |
`

describe('Linear algebra real-world rendering', () => {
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

    it('preprocessMarkdown is strictly idempotent on full linear algebra document', () => {
        const once = preprocessMarkdown(LINEAR_ALGEBRA_SAMPLE)
        const twice = preprocessMarkdown(once)
        expect(twice).toBe(once)
    })

    it('renders every matrix, determinant, cases, substack, xrightarrow, and sum without KaTeX errors or raw LaTeX leaks', async () => {
        const processed = preprocessMarkdown(LINEAR_ALGEBRA_SAMPLE)
        await act(async () => {
            root.render(<MarkdownPreview markdown={processed} theme="light"/>)
        })
        await waitForKatexReady(host)

        // Must render all 13 KaTeX formulas in the sample (2 inline + 11 display)
        const katexNodes = host.querySelectorAll('.katex')
        expect(katexNodes.length).toBe(13)

        // Zero KaTeX parse errors
        const katexErrors = host.querySelectorAll('.katex-error')
        expect(katexErrors.length).toBe(0)

        // No raw LaTeX commands leaked as plain text outside KaTeX
        const clone = host.cloneNode(true) as HTMLElement
        clone.querySelectorAll('.katex').forEach((el) => el.remove())
        const nonMathText = clone.textContent || ''
        expect(nonMathText).not.toContain('\\begin{')
        expect(nonMathText).not.toContain('\\xrightarrow')
        expect(nonMathText).not.toContain('\\operatorname')
        expect(nonMathText).not.toContain('$$')

        // Table must also render properly
        expect(host.querySelectorAll('table').length).toBe(1)
        expect(host.querySelectorAll('tbody tr').length).toBe(3)
    })

    it('does not turn indented prose lines after $$ blocks into code blocks (regression)', async () => {
        const md = preprocessMarkdown([
            '  1. **استقلال خطی:**',
            '     $$\\begin{bmatrix} \\alpha & \\beta \\\\ \\gamma & \\delta \\end{bmatrix} = 0$$',
            '     پس $S$ مستقل خطی است.',
            '  2. **مولد بودن:**',
            '     $$A = \\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}$$',
            '     پس $\\operatorname{span}(S) = M_{2\\times 2}$ و در نتیجه $S$ یک پایه برای $M_{2\\times 2}$ است.',
        ].join('\n'))

        await act(async () => {
            root.render(<MarkdownPreview markdown={md} theme="light"/>)
        })
        await waitForKatexReady(host)

        // Must NOT produce any code blocks from indented prose!
        expect(host.querySelectorAll('pre, code').length).toBe(0)
        expect(host.querySelectorAll('.katex-error').length).toBe(0)
        expect(host.querySelectorAll('.katex').length).toBeGreaterThanOrEqual(6)
    })

    it('preserves MathML under/over tags (sum, xrightarrow) after sanitization', async () => {
        const md = preprocessMarkdown(String.raw`$$\sum_{i=1}^n a_i \xrightarrow{n \to \infty} L$$`)
        await act(async () => {
            root.render(<MarkdownPreview markdown={md} theme="dark"/>)
        })
        await waitForKatexReady(host)

        expect(host.querySelectorAll('.katex-error').length).toBe(0)
        // munder/munderover must NOT be stripped by rehype-sanitize
        expect(host.querySelectorAll('munderover, munder, mover').length).toBeGreaterThan(0)
    })
})
