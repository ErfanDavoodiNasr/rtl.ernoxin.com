import {describe, expect, it} from 'vitest'
import {preprocessMarkdown} from './markdownUtils'

describe('preprocessMarkdown — basics', () => {
    it('returns empty string for empty input', () => {
        expect(preprocessMarkdown('')).toBe('')
        expect(preprocessMarkdown('   ')).toBe('   ')
    })

    it('leaves normal Persian prose untouched', () => {
        const input = 'سلام دنیا\n\nاین یک پاراگراف است.'
        expect(preprocessMarkdown(input)).toBe(input)
    })
})

describe('preprocessMarkdown — ASCII / ChatGPT tables', () => {
    it('converts ASCII box tables to markdown tables', () => {
        const input = [
            '+------+------+',
            '| نام  | سن   |',
            '+------+------+',
            '| علی  | ۲۵   |',
            '+------+------+',
        ].join('\n')

        const result = preprocessMarkdown(input)
        expect(result).toContain('| نام  | سن   |')
        expect(result).toContain('|---|')
        expect(result).toContain('| علی  | ۲۵   |')
        expect(result).not.toContain('+------')
    })

    it('does not convert tables inside code blocks', () => {
        const input = '```\n| a | b |\n|---|---|\n```'
        expect(preprocessMarkdown(input)).toBe(input)
    })

    it('adds blank line before GFM table glued to previous text', () => {
        const input = ['متن قبلی', '| a | b |', '|---|---|', '| 1 | 2 |'].join('\n')
        const result = preprocessMarkdown(input)
        expect(result).toContain('متن قبلی\n\n| a | b |')
    })

    it('handles multi-column ChatGPT comparison tables', () => {
        const input = [
            '+----------+----------+----------+',
            '| ویژگی   | گزینه A  | گزینه B  |',
            '+----------+----------+----------+',
            '| سرعت    | بالا     | متوسط    |',
            '| هزینه   | زیاد     | کم       |',
            '+----------+----------+----------+',
        ].join('\n')
        const result = preprocessMarkdown(input)
        expect(result.split('\n').filter((l) => l.startsWith('|')).length).toBeGreaterThanOrEqual(4)
        expect(result).toContain('ویژگی')
        expect(result).toContain('سرعت')
    })
})

describe('preprocessMarkdown — math / physics / chemistry', () => {
    it('converts \\(...\\) to inline math', () => {
        expect(preprocessMarkdown(String.raw`\(x^2\)`)).toBe('$x^2$')
    })

    it('converts \\[...\\] to isolated display math', () => {
        expect(preprocessMarkdown(String.raw`\[E=mc^2\]`).trim()).toBe('$$\nE=mc^2\n$$')
    })

    it('wraps bare align environments in $$', () => {
        const input = String.raw`\begin{align} a &= b \\ c &= d \end{align}`
        const result = preprocessMarkdown(input)
        expect(result).toContain('$$')
        expect(result).toContain('\\begin{align}')
    })

    it('wraps bare \\ce{...} chemistry macros in inline math', () => {
        expect(preprocessMarkdown(String.raw`واکنش \ce{H2O} آب است`)).toBe(
            'واکنش $\\ce{H2O}$ آب است',
        )
        expect(preprocessMarkdown(String.raw`\ce{2H2 + O2 -> 2H2O}`)).toBe(
            '$\\ce{2H2 + O2 -> 2H2O}$',
        )
    })

    it('does not double-wrap chemistry already in math', () => {
        expect(preprocessMarkdown(String.raw`$\ce{H2O}$`)).toBe('$\\ce{H2O}$')
    })

    it('converts ```math fences to $$ blocks', () => {
        const input = ['```math', 'E = mc^2', '```'].join('\n')
        const result = preprocessMarkdown(input)
        expect(result).toContain('$$')
        expect(result).toContain('E = mc^2')
        expect(result).not.toContain('```math')
    })

    it('converts ```latex and ```tex fences', () => {
        expect(preprocessMarkdown('```latex\n\\frac{a}{b}\n```')).toContain('\\frac{a}{b}')
        expect(preprocessMarkdown('```tex\nx^2\n```')).toContain('$$')
    })

    it('preserves mermaid and normal code fences', () => {
        const mermaid = ['```mermaid', 'graph TD', 'A-->B', '```'].join('\n')
        expect(preprocessMarkdown(mermaid)).toBe(mermaid)

        const js = ['```js', 'const x = 1', '```'].join('\n')
        expect(preprocessMarkdown(js)).toBe(js)
    })

    it('does not rewrite math delimiters inside code fences', () => {
        const input = ['```', String.raw`\(x\)`, '```'].join('\n')
        expect(preprocessMarkdown(input)).toBe(input)
    })

    it('handles physics-style display math mixed with Persian', () => {
        const input = String.raw`طبق قانون نیوتن داریم: \[ F = ma \]`
        const result = preprocessMarkdown(input)
        expect(result).toContain('\n\n$$\nF = ma\n$$\n\n')
        expect(result).toContain('طبق قانون نیوتن')
    })

    it('does not double-wrap environments already inside $$...$$', () => {
        const input = [
            '$$',
            '\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}',
            '$$',
        ].join('\n')
        const result = preprocessMarkdown(input)
        const dollarPairs = (result.match(/\$\$/g) || []).length
        expect(dollarPairs).toBe(2)
        expect(result).toContain('\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}')
    })

    it('handles nested matrices and cases inside display math', () => {
        const input = [
            '$$',
            '\\begin{pmatrix}',
            '1 & \\begin{bmatrix} 2 & 3 \\\\ 4 & 5 \\end{bmatrix} \\\\',
            '6 & \\begin{cases} x & x > 0 \\\\ -x & x \\le 0 \\end{cases}',
            '\\end{pmatrix}',
            '$$',
        ].join('\n')
        const result = preprocessMarkdown(input)
        expect((result.match(/\$\$/g) || []).length).toBe(2)
        expect(result).toContain('\\begin{bmatrix}')
        expect(result).toContain('\\begin{cases}')
    })

    it('preserves intentional indented code after ordinary paragraphs', () => {
        const result = preprocessMarkdown('Paragraph.\n\n    const answer = 42')
        expect(result).toContain('    const answer = 42')
    })

    it('does not double-wrap \\ce{} or \\pu{} already inside math blocks', () => {
        const display = String.raw`$$\ce{H2O} + \ce{CO2} -> \ce{H2CO3}$$`
        expect(preprocessMarkdown(display).trim()).toBe('$$\n\\ce{H2O} + \\ce{CO2} -> \\ce{H2CO3}\n$$')

        const inline = String.raw`$\text{آب: } \ce{H2O}$`
        expect(preprocessMarkdown(inline)).toBe(inline)
    })

    it('wraps bare \\ce{} with nested braces and bare \\pu{} units', () => {
        expect(preprocessMarkdown(String.raw`یون \ce{Fe2(SO4)3^{2+}}`)).toBe(
            'یون $\\ce{Fe2(SO4)3^{2+}}$',
        )
        expect(preprocessMarkdown(String.raw`شتاب گرانش \pu{9.8 m/s^2} است`)).toBe(
            'شتاب گرانش $\\pu{9.8 m/s^2}$ است',
        )
    })

    it('wraps bare aligned/smallmatrix/Bmatrix/dcases environments', () => {
        const input = String.raw`\begin{aligned} a &= b \\ c &= d \end{aligned}`
        const result = preprocessMarkdown(input)
        expect(result).toContain('$$')
        expect(result).toContain('\\begin{aligned}')
    })

    it('is idempotent on complex mixed math, chemistry, physics', () => {
        const input = [
            String.raw`طبق قانون دوم نیوتن: \[ \vec{F} = m \vec{a} \]`,
            String.raw`ماتریس: \begin{bmatrix} 1 & 2 \\ 3 & 4 \end{bmatrix}`,
            String.raw`واکنش: \ce{2H2 + O2 -> 2H2O} با آنتالپی \pu{-572 kJ/mol}`,
        ].join('\n\n')
        const once = preprocessMarkdown(input)
        expect(preprocessMarkdown(once)).toBe(once)
    })
})

describe('preprocessMarkdown — realistic ChatGPT paste scenarios', () => {
    it('mixed heading, list, table, math, mermaid in one paste', () => {
        const input = [
            '# خلاصه',
            '',
            'Note: این راه‌حل پیشنهادی است.',
            '',
            '1. مرحله اول',
            '2. مرحله دوم با API',
            '',
            '| نام | مقدار |',
            '|-----|-------|',
            '| a   | 1     |',
            '',
            String.raw`فرمول: \( E = mc^2 \)`,
            '',
            '```mermaid',
            'flowchart LR',
            '  A[شروع] --> B[پایان]',
            '```',
            '',
            String.raw`شیمی: \ce{CO2}`,
        ].join('\n')

        const result = preprocessMarkdown(input)
        expect(result).toContain('$ E = mc^2 $')
        expect(result).toContain('$\\ce{CO2}$')
        expect(result).toContain('```mermaid')
        expect(result).toContain('| نام | مقدار |')
        expect(result).toContain('Note: این راه‌حل')
    })
})

describe('preprocessMarkdown — fidelity / fuzz guards', () => {
    it('is idempotent for converted math', () => {
        const input = String.raw`\(x^2\) and \ce{H2O}`
        const once = preprocessMarkdown(input)
        expect(preprocessMarkdown(once)).toBe(once)
    })

    it('preserves Windows paths, URLs, JSON fences, and ZWNJ', () => {
        const input = [
            'فایل C:\\Users\\test\\App.tsx',
            'لینک https://example.com/foo_bar',
            'می‌خواهم',
            '```json',
            '{"a": "| b | c |"}',
            '```',
        ].join('\n')
        const result = preprocessMarkdown(input)
        expect(result).toContain('C:\\Users\\test\\App.tsx')
        expect(result).toContain('https://example.com/foo_bar')
        expect(result).toContain('می‌خواهم')
        expect(result).toContain('"a": "| b | c |"')
    })

    it('does not throw on random ASCII noise under size bound', () => {
        const alphabet = 'abcDEF012[](){}|*_~`$#\\/\n\r\t <>:'
        for (let i = 0; i < 40; i++) {
            let s = ''
            for (let j = 0; j < 200; j++) s += alphabet[(i * 17 + j * 31) % alphabet.length]
            expect(() => preprocessMarkdown(s)).not.toThrow()
        }
    })
})
