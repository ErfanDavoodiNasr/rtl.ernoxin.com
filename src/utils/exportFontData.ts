export type ExportFontGroup = 'almarai' | 'amiri' | 'cairo' | 'fira-code' | 'inter' | 'jetbrains-mono' | 'katex' | 'local-lalezar' | 'local-sahel' | 'local-samim' | 'local-shabnam' | 'noto-naskh-arabic' | 'noto-sans-arabic' | 'outfit' | 'plus-jakarta-sans' | 'poppins' | 'readex-pro' | 'roboto' | 'scheherazade-new' | 'vazirmatn'

type FontModule = { default: Record<string, string> }
type FontLoader = () => Promise<FontModule>

const FONT_LOADERS: Record<ExportFontGroup, FontLoader> = {
    'almarai': () => import('./exportFonts/almarai'),
    'amiri': () => import('./exportFonts/amiri'),
    'cairo': () => import('./exportFonts/cairo'),
    'fira-code': () => import('./exportFonts/fira-code'),
    'inter': () => import('./exportFonts/inter'),
    'jetbrains-mono': () => import('./exportFonts/jetbrains-mono'),
    'katex': () => import('./exportFonts/katex'),
    'local-lalezar': () => import('./exportFonts/local-lalezar'),
    'local-sahel': () => import('./exportFonts/local-sahel'),
    'local-samim': () => import('./exportFonts/local-samim'),
    'local-shabnam': () => import('./exportFonts/local-shabnam'),
    'noto-naskh-arabic': () => import('./exportFonts/noto-naskh-arabic'),
    'noto-sans-arabic': () => import('./exportFonts/noto-sans-arabic'),
    'outfit': () => import('./exportFonts/outfit'),
    'plus-jakarta-sans': () => import('./exportFonts/plus-jakarta-sans'),
    'poppins': () => import('./exportFonts/poppins'),
    'readex-pro': () => import('./exportFonts/readex-pro'),
    'roboto': () => import('./exportFonts/roboto'),
    'scheherazade-new': () => import('./exportFonts/scheherazade-new'),
    'vazirmatn': () => import('./exportFonts/vazirmatn'),
}

const FILE_GROUPS: Record<string, ExportFontGroup> = {
    'almarai-arabic-400-normal.woff2': 'almarai',
    'almarai-arabic-700-normal.woff2': 'almarai',
    'amiri-latin-400-normal.woff2': 'amiri',
    'amiri-latin-700-normal.woff2': 'amiri',
    'amiri-arabic-400-normal.woff2': 'amiri',
    'amiri-arabic-700-normal.woff2': 'amiri',
    'cairo-latin-400-normal.woff2': 'cairo',
    'cairo-latin-700-normal.woff2': 'cairo',
    'cairo-arabic-400-normal.woff2': 'cairo',
    'cairo-arabic-700-normal.woff2': 'cairo',
    'fira-code-latin-400-normal.woff2': 'fira-code',
    'fira-code-latin-700-normal.woff2': 'fira-code',
    'inter-latin-400-normal.woff2': 'inter',
    'inter-latin-700-normal.woff2': 'inter',
    'jetbrains-mono-latin-400-normal.woff2': 'jetbrains-mono',
    'jetbrains-mono-latin-700-normal.woff2': 'jetbrains-mono',
    'KaTeX_AMS-Regular.woff2': 'katex',
    'KaTeX_Caligraphic-Bold.woff2': 'katex',
    'KaTeX_Caligraphic-Regular.woff2': 'katex',
    'KaTeX_Fraktur-Bold.woff2': 'katex',
    'KaTeX_Fraktur-Regular.woff2': 'katex',
    'KaTeX_Main-Bold.woff2': 'katex',
    'KaTeX_Main-BoldItalic.woff2': 'katex',
    'KaTeX_Main-Italic.woff2': 'katex',
    'KaTeX_Main-Regular.woff2': 'katex',
    'KaTeX_Math-BoldItalic.woff2': 'katex',
    'KaTeX_Math-Italic.woff2': 'katex',
    'KaTeX_SansSerif-Bold.woff2': 'katex',
    'KaTeX_SansSerif-Italic.woff2': 'katex',
    'KaTeX_SansSerif-Regular.woff2': 'katex',
    'KaTeX_Script-Regular.woff2': 'katex',
    'KaTeX_Size1-Regular.woff2': 'katex',
    'KaTeX_Size2-Regular.woff2': 'katex',
    'KaTeX_Size3-Regular.woff2': 'katex',
    'KaTeX_Size4-Regular.woff2': 'katex',
    'KaTeX_Typewriter-Regular.woff2': 'katex',
    'Lalezar.ttf': 'local-lalezar',
    'Sahel.woff2': 'local-sahel',
    'Sahel-Bold.woff2': 'local-sahel',
    'Samim.woff2': 'local-samim',
    'Samim-Bold.woff2': 'local-samim',
    'Shabnam.woff2': 'local-shabnam',
    'Shabnam-Bold.woff2': 'local-shabnam',
    'noto-naskh-arabic-arabic-400-normal.woff2': 'noto-naskh-arabic',
    'noto-naskh-arabic-arabic-700-normal.woff2': 'noto-naskh-arabic',
    'noto-sans-arabic-arabic-400-normal.woff2': 'noto-sans-arabic',
    'noto-sans-arabic-arabic-700-normal.woff2': 'noto-sans-arabic',
    'outfit-latin-400-normal.woff2': 'outfit',
    'outfit-latin-700-normal.woff2': 'outfit',
    'plus-jakarta-sans-latin-400-normal.woff2': 'plus-jakarta-sans',
    'plus-jakarta-sans-latin-700-normal.woff2': 'plus-jakarta-sans',
    'poppins-latin-400-normal.woff2': 'poppins',
    'poppins-latin-700-normal.woff2': 'poppins',
    'readex-pro-latin-400-normal.woff2': 'readex-pro',
    'readex-pro-latin-700-normal.woff2': 'readex-pro',
    'readex-pro-arabic-400-normal.woff2': 'readex-pro',
    'readex-pro-arabic-700-normal.woff2': 'readex-pro',
    'roboto-latin-400-normal.woff2': 'roboto',
    'roboto-latin-700-normal.woff2': 'roboto',
    'scheherazade-new-latin-400-normal.woff2': 'scheherazade-new',
    'scheherazade-new-latin-700-normal.woff2': 'scheherazade-new',
    'scheherazade-new-arabic-400-normal.woff2': 'scheherazade-new',
    'scheherazade-new-arabic-700-normal.woff2': 'scheherazade-new',
    'vazirmatn-arabic-400-normal.woff2': 'vazirmatn',
    'vazirmatn-latin-400-normal.woff2': 'vazirmatn',
    'vazirmatn-arabic-700-normal.woff2': 'vazirmatn',
    'vazirmatn-latin-700-normal.woff2': 'vazirmatn',
}

const pendingGroups: Partial<Record<ExportFontGroup, Promise<Record<string, string>>>> = {}

export function loadExportFontGroup(group: ExportFontGroup): Promise<Record<string, string>> {
    if (!pendingGroups[group]) {
        pendingGroups[group] = FONT_LOADERS[group]().then((module) => module.default)
    }
    return pendingGroups[group]!
}

export async function getExportFontData(filename: string): Promise<string | undefined> {
    const group = FILE_GROUPS[filename]
    if (!group) return undefined
    return (await loadExportFontGroup(group))[filename]
}
