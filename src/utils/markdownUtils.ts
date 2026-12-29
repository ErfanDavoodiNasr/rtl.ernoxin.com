/**
 * Markdown preprocessing for AI chat output
 * (ChatGPT / Claude / DeepSeek / Cursor / Gemini).
 */

function preprocessAsciiTables(text: string): string {
    const lines = text.split('\n')
    const result: string[] = []
    let inTable = false
    let inCodeBlock = false
    let tableLines: string[] = []

    const isBorder = (line: string) => /(?=.*[-_])^[+\-_|\s=:]+$/.test(line.trim())
    const isData = (line: string) => {
        const trimmed = line.trim()
        if (!trimmed.includes('|')) return false
        if (isBorder(line)) return false
        const pipes = (trimmed.match(/\|/g) || []).length
        return pipes >= 2 || (trimmed.startsWith('|') && trimmed.endsWith('|'))
    }

    const processTable = (block: string[]): string[] => {
        const dataLines = block.filter((line) => !isBorder(line))
        if (dataLines.length === 0) return block

        const borderLines = block.filter((line) => isBorder(line))
        const alignmentRow = borderLines.find((line) => line.includes(':'))

        const res: string[] = []
        let header = dataLines[0].trim()
        if (!header.startsWith('|')) header = '| ' + header
        if (!header.endsWith('|')) header = header + ' |'
        res.push(header)

        if (alignmentRow) {
            let sep = alignmentRow.trim().replace(/^\+/, '|').replace(/\+$/, '|').replace(/\+/g, '|')
            if (!sep.startsWith('|')) sep = '| ' + sep
            if (!sep.endsWith('|')) sep = sep + ' |'
            res.push(sep)
        } else {
            const colCount = (header.match(/\|/g) || []).length - 1
            const separator = '|' + Array(Math.max(1, colCount)).fill('---').join('|') + '|'
            res.push(separator)
        }

        for (let i = 1; i < dataLines.length; i++) {
            let row = dataLines[i].trim()
            if (!row.startsWith('|')) row = '| ' + row
            if (!row.endsWith('|')) row = row + ' |'
            res.push(row)
        }
        return res
    }

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]

        if (line.trim().startsWith('```') || line.trim().startsWith('~~~')) {
            inCodeBlock = !inCodeBlock
            if (inTable) {
                result.push(...processTable(tableLines))
                tableLines = []
                inTable = false
            }
            result.push(line)
            continue
        }

        if (inCodeBlock) {
            result.push(line)
            continue
        }

        if (!inTable) {
            if (isBorder(line) && i + 1 < lines.length && isData(lines[i + 1])) {
                inTable = true
                tableLines.push(line)
            } else if (isData(line) && i + 1 < lines.length && isBorder(lines[i + 1])) {
                inTable = true
                tableLines.push(line)
            } else {
                result.push(line)
            }
        } else if (isBorder(line) || isData(line)) {
            tableLines.push(line)
        } else {
            result.push(...processTable(tableLines))
            tableLines = []
            inTable = false
            result.push(line)
        }
    }

    if (tableLines.length > 0) {
        result.push(...processTable(tableLines))
    }

    return result.join('\n')
}

function protectCodeBlocks(text: string): { text: string; blocks: string[] } {
    const blocks: string[] = []
    const protectedText = text.replace(/(```[\s\S]*?```|~~~[\s\S]*?~~~)/g, (match) => {
        blocks.push(match)
        return `\0CODE_BLOCK_${blocks.length - 1}\0`
    })
    return {text: protectedText, blocks}
}

function restoreCodeBlocks(text: string, blocks: string[]): string {
    return text.replace(/\0CODE_BLOCK_(\d+)\0/g, (_, index) => blocks[Number(index)] || '')
}

/** Display math is block syntax; isolate it when pasted inline with prose (idempotent). */
function normalizeDisplayMathBlocks(text: string): string {
    return text.replace(/\n*\$\$([\s\S]*?)\$\$\n*/g, (_match, body: string) => {
        const math = body.trim()
        return math ? `\n\n$$\n${math}\n$$\n\n` : '\n\n'
    })
}

/** ```math / ```latex / ```tex → $$...$$ so KaTeX can render them. */
function preprocessMathFences(text: string): string {
    return text.replace(/```(?:math|latex|tex)\s*\n([\s\S]*?)```/gi, (_, body: string) => {
        const trimmed = body.replace(/^\n+|\n+$/g, '')
        return `\n$$\n${trimmed}\n$$\n`
    })
}

function protectMathBlocks(text: string): { text: string; blocks: string[] } {
    const blocks: string[] = []
    // Protect display math ($$...$$) first, then single-line inline math ($...$)
    const protectedText = text.replace(
        /\$\$[\s\S]*?\$\$|(?<!\\)\$(?!\s)(?:\\.|[^$\\\n])+?(?<!\s)\$/g,
        (match) => {
            blocks.push(match)
            return `\0MATH_BLOCK_${blocks.length - 1}\0`
        },
    )
    return {text: protectedText, blocks}
}

function restoreMathBlocks(text: string, blocks: string[]): string {
    return text.replace(/\0MATH_BLOCK_(\d+)\0/g, (_, index) => blocks[Number(index)] || '')
}

/** Wrap bare macros like \ce{...} and \pu{...} outside math blocks, supporting nested braces. */
function wrapBareChemMacros(text: string): string {
    const macroRe = /\\(ce|pu)\{/g
    let out = ''
    let lastIndex = 0
    let match: RegExpExecArray | null

    while ((match = macroRe.exec(text)) !== null) {
        const start = match.index
        let depth = 1
        let i = start + match[0].length
        while (i < text.length && depth > 0) {
            if (text[i] === '\\' && i + 1 < text.length) {
                i += 2
                continue
            }
            if (text[i] === '{') depth++
            else if (text[i] === '}') depth--
            i++
        }
        if (depth === 0) {
            out += text.slice(lastIndex, start)
            out += `$${text.slice(start, i)}$`
            lastIndex = i
            macroRe.lastIndex = i
        }
    }

    out += text.slice(lastIndex)
    return out
}

const LATEX_ENV_NAMES = [
    'align',
    'align\\*',
    'aligned',
    'alignat',
    'alignat\\*',
    'equation',
    'equation\\*',
    'gather',
    'gather\\*',
    'gathered',
    'multline',
    'multline\\*',
    'flalign',
    'flalign\\*',
    'eqnarray',
    'eqnarray\\*',
    'split',
    'subequations',
    'matrix',
    'pmatrix',
    'bmatrix',
    'Bmatrix',
    'vmatrix',
    'Vmatrix',
    'smallmatrix',
    'cases',
    'dcases',
    'rcases',
    'drcases',
    'array',
    'darray',
    'CD',
    'chemical',
]

function preprocessMathDelimiters(text: string): string {
    let out = text

    // \[...\] → $$...$$  (display)
    out = out.replace(/\\\[([\s\S]*?)\\\]/g, (_, math: string) => `$$${math}$$`)

    // \(...\) → $...$  (inline)
    out = out.replace(/\\\(([\s\S]*?)\\\)/g, (_, math: string) => `$${math}$`)

    return out
}

function wrapBareEnvironments(text: string): string {
    const envRegex = new RegExp(
        `\\n*\\\\begin\\{(${LATEX_ENV_NAMES.join('|')})\\}[\\s\\S]*?\\\\end\\{\\1\\}\\n*`,
        'g',
    )
    return text.replace(envRegex, (match) => `\n\n$$\n${match.trim()}\n$$\n\n`)
}

/**
 * ChatGPT sometimes pastes GFM tables without a blank line before them,
 * which some parsers mishandle. Ensure a blank line before table headers.
 */
function ensureBlankLineBeforeTables(text: string): string {
    const lines = text.split('\n')
    const out: string[] = []
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]
        const next = lines[i + 1]
        const looksLikeHeader = /^\|.+\|/.test(line.trim())
        const looksLikeSep = next !== undefined && /^\|?\s*:?-{3,}/.test(next.trim())
        if (
            looksLikeHeader &&
            looksLikeSep &&
            out.length > 0 &&
            out[out.length - 1].trim() !== '' &&
            !out[out.length - 1].trim().startsWith('|')
        ) {
            out.push('')
        }
        out.push(line)
    }
    return out.join('\n')
}

/**
 * When display math ($$...$$) is extracted from an indented list item,
 * the prose lines that follow still carry 4+ leading spaces.
 * CommonMark treats those as indented code blocks (<pre><code>),
 * which breaks inline $...$, **bold**, and RTL rendering.
 * Strip leading indentation on the first prose line after an extracted
 * display-math block. Blank lines alone must not trigger dedenting because
 * four spaces after a normal paragraph intentionally starts an indented code block.
 */
function dedentPostMathProse(text: string): string {
    const lines = text.split('\n')
    let afterMath = false
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]
        const trimmed = line.trim()
        if (trimmed === '' && afterMath) {
            continue
        }
        if (/^\0MATH_BLOCK_\d+\0$/.test(trimmed)) {
            afterMath = true
            continue
        }
        if (afterMath && /^[ ]{4,}/.test(line)) {
            // Do not touch list items nested with bullet/number markers unless it's plain prose
            if (!/^[ ]{4,}(?:[-*+]|\d+[.)])\s+/.test(line)) {
                lines[i] = line.replace(/^[ ]+/, '')
            }
        }
        afterMath = false
    }
    return lines.join('\n')
}

export function preprocessMarkdown(text: string): string {
    if (!text) return ''

    // Convert math/latex fences before protecting remaining code blocks
    const prepared = preprocessMathFences(text)
    const {text: withoutCode, blocks: codeBlocks} = protectCodeBlocks(prepared)

    // Convert \[...\] and \(...\) delimiters first, then isolate display math blocks
    let processed = preprocessMathDelimiters(withoutCode)
    processed = normalizeDisplayMathBlocks(processed)

    // Protect all existing math blocks ($$...$$ and $...$) so inner \ce, \pu,
    // \begin{...}, and pipe chars `|` are never double-wrapped or mangled as tables
    const {text: withoutMath, blocks: mathBlocks} = protectMathBlocks(processed)
    processed = wrapBareChemMacros(withoutMath)
    processed = wrapBareEnvironments(processed)
    processed = dedentPostMathProse(processed)
    processed = preprocessAsciiTables(processed)
    processed = ensureBlankLineBeforeTables(processed)

    processed = restoreMathBlocks(processed, mathBlocks)
    return restoreCodeBlocks(processed, codeBlocks)
}
