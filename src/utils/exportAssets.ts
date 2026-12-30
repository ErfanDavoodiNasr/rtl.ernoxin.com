import {getExportFontData, loadExportFontGroup} from './exportFontData'

async function fontFace(
    family: string,
    weight: number,
    style: string,
    url: string,
    format: string,
    unicodeRange?: string,
): Promise<string> {
    const filename = url.split('/').pop()?.split('?')[0] || url
    const dataUrl = await getExportFontData(filename)
    if (!dataUrl?.startsWith('data:')) throw new Error(`Embedded export font is missing: ${filename}`)
    return [
        '@font-face{',
        `font-family:'${family}';`,
        `font-style:${style};`,
        `font-weight:${weight};`,
        'font-display:swap;',
        `src:url('${dataUrl}') format('${format}');`,
        unicodeRange ? `unicode-range:${unicodeRange};` : '',
        '}',
    ].join('')
}

export interface ReaderTypography {
    fontKey: string
    fontKeyEn?: string
    fontKeyAr?: string
    fontFamily: string
    fontFamilyEn: string
    fontFamilyAr: string
    fontSize: number
    lineHeight: number
}

const ARABIC_RANGE =
    'U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC'
const LATIN_RANGE =
    'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2212,U+2215,U+FEFF,U+FFFD'

async function loadVazirmatnCss(): Promise<string> {
    const arabic400 = 'vazirmatn-arabic-400-normal.woff2'
    const latin400 = 'vazirmatn-latin-400-normal.woff2'
    const arabic700 = 'vazirmatn-arabic-700-normal.woff2'
    const latin700 = 'vazirmatn-latin-700-normal.woff2'

    return (
        await Promise.all([
            fontFace('Vazirmatn', 400, 'normal', arabic400, 'woff2', ARABIC_RANGE),
            fontFace('Vazirmatn', 400, 'normal', latin400, 'woff2', LATIN_RANGE),
            fontFace('Vazirmatn', 700, 'normal', arabic700, 'woff2', ARABIC_RANGE),
            fontFace('Vazirmatn', 700, 'normal', latin700, 'woff2', LATIN_RANGE),
        ])
    ).join('')
}

async function loadOptionalLocalFont(
    name: string,
    files: Array<{ weight: number; url: string; format: string }>,
): Promise<string> {
    return (await Promise.all(files.map((file) =>
        fontFace(name, file.weight, 'normal', file.url, file.format),
    ))).join('')
}

async function loadFontsourceFamily(
    family: string,
    pkg: string,
    scripts: Array<'latin' | 'arabic'>,
): Promise<string> {
    const files = FONT_FILES[pkg]
    const faces = await Promise.all(([400, 700] as const).flatMap((weight) =>
        scripts.map((script) => {
            const url = files[`${script}-${weight}`]
            return fontFace(
                family,
                weight,
                'normal',
                url,
                'woff2',
                script === 'arabic' ? ARABIC_RANGE : LATIN_RANGE,
            )
        }),
    ))
    return faces.join('')
}

// Keep export font filenames explicit. A templated asset URL makes Vite emit
// every weight and language subset from every @fontsource package (25 MB+).
const FONT_FILES: Record<string, Record<string, string>> = {
    inter: {
        'latin-400': 'inter-latin-400-normal.woff2',
        'latin-700': 'inter-latin-700-normal.woff2',
    },
    roboto: {
        'latin-400': 'roboto-latin-400-normal.woff2',
        'latin-700': 'roboto-latin-700-normal.woff2',
    },
    'jetbrains-mono': {
        'latin-400': 'jetbrains-mono-latin-400-normal.woff2',
        'latin-700': 'jetbrains-mono-latin-700-normal.woff2',
    },
    'fira-code': {
        'latin-400': 'fira-code-latin-400-normal.woff2',
        'latin-700': 'fira-code-latin-700-normal.woff2',
    },
    outfit: {
        'latin-400': 'outfit-latin-400-normal.woff2',
        'latin-700': 'outfit-latin-700-normal.woff2',
    },
    amiri: {
        'latin-400': 'amiri-latin-400-normal.woff2',
        'latin-700': 'amiri-latin-700-normal.woff2',
        'arabic-400': 'amiri-arabic-400-normal.woff2',
        'arabic-700': 'amiri-arabic-700-normal.woff2',
    },
    cairo: {
        'latin-400': 'cairo-latin-400-normal.woff2',
        'latin-700': 'cairo-latin-700-normal.woff2',
        'arabic-400': 'cairo-arabic-400-normal.woff2',
        'arabic-700': 'cairo-arabic-700-normal.woff2',
    },
    'scheherazade-new': {
        'latin-400': 'scheherazade-new-latin-400-normal.woff2',
        'latin-700': 'scheherazade-new-latin-700-normal.woff2',
        'arabic-400': 'scheherazade-new-arabic-400-normal.woff2',
        'arabic-700': 'scheherazade-new-arabic-700-normal.woff2',
    },
    'noto-sans-arabic': {
        'arabic-400': 'noto-sans-arabic-arabic-400-normal.woff2',
        'arabic-700': 'noto-sans-arabic-arabic-700-normal.woff2',
    },
    'noto-naskh-arabic': {
        'arabic-400': 'noto-naskh-arabic-arabic-400-normal.woff2',
        'arabic-700': 'noto-naskh-arabic-arabic-700-normal.woff2',
    },
    poppins: {
        'latin-400': 'poppins-latin-400-normal.woff2',
        'latin-700': 'poppins-latin-700-normal.woff2',
    },
    'plus-jakarta-sans': {
        'latin-400': 'plus-jakarta-sans-latin-400-normal.woff2',
        'latin-700': 'plus-jakarta-sans-latin-700-normal.woff2',
    },
    almarai: {
        'arabic-400': 'almarai-arabic-400-normal.woff2',
        'arabic-700': 'almarai-arabic-700-normal.woff2',
    },
    'readex-pro': {
        'latin-400': 'readex-pro-latin-400-normal.woff2',
        'latin-700': 'readex-pro-latin-700-normal.woff2',
        'arabic-400': 'readex-pro-arabic-400-normal.woff2',
        'arabic-700': 'readex-pro-arabic-700-normal.woff2',
    },
}

async function loadSecondaryFontCss(name: string): Promise<string> {
    switch (name) {
        case 'Inter':
            return loadFontsourceFamily('Inter', 'inter', ['latin'])
        case 'Roboto':
            return loadFontsourceFamily('Roboto', 'roboto', ['latin'])
        case 'JetBrains Mono':
            return loadFontsourceFamily('JetBrains Mono', 'jetbrains-mono', ['latin'])
        case 'Fira Code':
            return loadFontsourceFamily('Fira Code', 'fira-code', ['latin'])
        case 'Outfit':
            return loadFontsourceFamily('Outfit', 'outfit', ['latin'])
        case 'Amiri':
            return loadFontsourceFamily('Amiri', 'amiri', ['arabic', 'latin'])
        case 'Cairo':
            return loadFontsourceFamily('Cairo', 'cairo', ['arabic', 'latin'])
        case 'Scheherazade New':
            return loadFontsourceFamily('Scheherazade New', 'scheherazade-new', ['arabic', 'latin'])
        case 'Poppins':
            return loadFontsourceFamily('Poppins', 'poppins', ['latin'])
        case 'Plus Jakarta Sans':
            return loadFontsourceFamily('Plus Jakarta Sans', 'plus-jakarta-sans', ['latin'])
        case 'Almarai':
            return loadFontsourceFamily('Almarai', 'almarai', ['arabic'])
        case 'Readex Pro':
            return loadFontsourceFamily('Readex Pro', 'readex-pro', ['arabic', 'latin'])
        case 'Noto Sans Arabic':
            return loadFontsourceFamily('Noto Sans Arabic', 'noto-sans-arabic', ['arabic'])
        case 'Noto Naskh Arabic':
            return loadFontsourceFamily('Noto Naskh Arabic', 'noto-naskh-arabic', ['arabic'])
        default:
            return ''
    }
}

async function loadReaderFontCss(typography: ReaderTypography): Promise<string> {
    const chunks = await Promise.all([
        loadVazirmatnCss(),
        loadSecondaryFontCss(typography.fontKeyEn ?? 'Inter'),
        loadSecondaryFontCss(typography.fontKeyAr ?? 'Amiri'),
    ])

    switch (typography.fontKey) {
        case 'Shabnam':
            chunks.push(
                await loadOptionalLocalFont('Shabnam', [
                    {
                        weight: 400,
                        url: 'Shabnam.woff2',
                        format: 'woff2',
                    },
                    {
                        weight: 700,
                        url: 'Shabnam-Bold.woff2',
                        format: 'woff2',
                    },
                ]),
            )
            break
        case 'Samim':
            chunks.push(
                await loadOptionalLocalFont('Samim', [
                    {
                        weight: 400,
                        url: 'Samim.woff2',
                        format: 'woff2',
                    },
                    {
                        weight: 700,
                        url: 'Samim-Bold.woff2',
                        format: 'woff2',
                    },
                ]),
            )
            break
        case 'Sahel':
            chunks.push(
                await loadOptionalLocalFont('Sahel', [
                    {
                        weight: 400,
                        url: 'Sahel.woff2',
                        format: 'woff2',
                    },
                    {
                        weight: 700,
                        url: 'Sahel-Bold.woff2',
                        format: 'woff2',
                    },
                ]),
            )
            break
        case 'Lalezar':
            chunks.push(
                await loadOptionalLocalFont('Lalezar', [
                    {
                        weight: 400,
                        url: 'Lalezar.ttf',
                        format: 'truetype',
                    },
                ]),
            )
            break
        case 'Noto Sans Arabic':
            chunks.push(await loadSecondaryFontCss('Noto Sans Arabic'))
            break
        case 'Noto Naskh Arabic':
            chunks.push(await loadSecondaryFontCss('Noto Naskh Arabic'))
            break
        default:
            break
    }

    return chunks.join('')
}

async function loadKatexCssOffline(): Promise<string> {
    const [{default: katexCssRaw}] = await Promise.all([import('katex/dist/katex.min.css?raw')])
    const dataUrls = await loadExportFontGroup('katex')

    return katexCssRaw.replace(/url\((['"]?)([^)'"]+)\1\)/g, (_full, _q: string, raw: string) => {
        const file = raw.replace(/^\.\//, '').split('/').pop() || raw
        const dataUrl = dataUrls[file]
        // Drop unresolved font URLs so export CSP (font-src data:) is not violated by leftovers.
        return dataUrl ? `url('${dataUrl}')` : 'local(none)'
    })
}

export async function loadOfflineExportCss(typography: ReaderTypography): Promise<{
    fontCss: string
    katexCss: string
}> {
    const [fontCss, katexCss] = await Promise.all([
        loadReaderFontCss(typography),
        loadKatexCssOffline(),
    ])
    return {fontCss, katexCss}
}
