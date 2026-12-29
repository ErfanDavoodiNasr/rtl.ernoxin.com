/** Lazy-load font CSS only when the user selects a non-default family. */

const inflight = new Map<string, Promise<void>>()

async function loadOnce(key: string, loader: () => Promise<unknown>): Promise<void> {
    const existing = inflight.get(key)
    if (existing) return existing

    const promise = loader()
        .then(() => undefined)
        .catch((err: unknown) => {
            inflight.delete(key)
            throw err
        })
    inflight.set(key, promise)
    return promise
}

export async function loadFontFamily(name: string): Promise<void> {
    switch (name) {
        case 'System':
        case 'VazirCode':
            return
        case 'Vazirmatn':
            // Already in the critical CSS bundle
            inflight.set('Vazirmatn', Promise.resolve())
            return
        case 'Shabnam':
            await loadOnce('Shabnam', () => import('../assets/fonts/shabnam.css'))
            break
        case 'Samim':
            await loadOnce('Samim', () => import('../assets/fonts/samim.css'))
            break
        case 'Sahel':
            await loadOnce('Sahel', () => import('../assets/fonts/sahel.css'))
            break
        case 'Lalezar':
            await loadOnce('Lalezar', () => import('../assets/fonts/lalezar.css'))
            break
        case 'Inter':
            await loadOnce('Inter', async () => {
                await import('@fontsource/inter/latin-400.css')
                await import('@fontsource/inter/latin-700.css')
            })
            break
        case 'Roboto':
            await loadOnce('Roboto', async () => {
                await import('@fontsource/roboto/latin-400.css')
                await import('@fontsource/roboto/latin-700.css')
            })
            break
        case 'JetBrains Mono':
            await loadOnce('JetBrains Mono', async () => {
                await import('@fontsource/jetbrains-mono/latin-400.css')
                await import('@fontsource/jetbrains-mono/latin-700.css')
            })
            break
        case 'Fira Code':
            await loadOnce('Fira Code', async () => {
                await import('@fontsource/fira-code/latin-400.css')
                await import('@fontsource/fira-code/latin-700.css')
            })
            break
        case 'Outfit':
            await loadOnce('Outfit', async () => {
                await import('@fontsource/outfit/latin-400.css')
                await import('@fontsource/outfit/latin-700.css')
            })
            break
        case 'Amiri':
            await loadOnce('Amiri', async () => {
                await import('@fontsource/amiri/arabic-400.css')
                await import('@fontsource/amiri/arabic-700.css')
                await import('@fontsource/amiri/latin-400.css')
                await import('@fontsource/amiri/latin-700.css')
            })
            break
        case 'Cairo':
            await loadOnce('Cairo', async () => {
                await import('@fontsource/cairo/arabic-400.css')
                await import('@fontsource/cairo/arabic-700.css')
                await import('@fontsource/cairo/latin-400.css')
                await import('@fontsource/cairo/latin-700.css')
            })
            break
        case 'Scheherazade New':
            await loadOnce('Scheherazade New', async () => {
                await import('@fontsource/scheherazade-new/arabic-400.css')
                await import('@fontsource/scheherazade-new/arabic-700.css')
                await import('@fontsource/scheherazade-new/latin-400.css')
                await import('@fontsource/scheherazade-new/latin-700.css')
            })
            break
        case 'Noto Sans Arabic':
            await loadOnce('Noto Sans Arabic', async () => {
                await import('@fontsource/noto-sans-arabic/arabic-400.css')
                await import('@fontsource/noto-sans-arabic/arabic-700.css')
            })
            break
        case 'Noto Naskh Arabic':
            await loadOnce('Noto Naskh Arabic', async () => {
                await import('@fontsource/noto-naskh-arabic/arabic-400.css')
                await import('@fontsource/noto-naskh-arabic/arabic-700.css')
            })
            break
        case 'Poppins':
            await loadOnce('Poppins', async () => {
                await import('@fontsource/poppins/latin-400.css')
                await import('@fontsource/poppins/latin-700.css')
            })
            break
        case 'Plus Jakarta Sans':
            await loadOnce('Plus Jakarta Sans', async () => {
                await import('@fontsource/plus-jakarta-sans/latin-400.css')
                await import('@fontsource/plus-jakarta-sans/latin-700.css')
            })
            break
        case 'Almarai':
            await loadOnce('Almarai', async () => {
                await import('@fontsource/almarai/arabic-400.css')
                await import('@fontsource/almarai/arabic-700.css')
            })
            break
        case 'Readex Pro':
            await loadOnce('Readex Pro', async () => {
                await import('@fontsource/readex-pro/arabic-400.css')
                await import('@fontsource/readex-pro/arabic-700.css')
                await import('@fontsource/readex-pro/latin-400.css')
                await import('@fontsource/readex-pro/latin-700.css')
            })
            break
    }
}

export interface FontSettings {
    fontFamily: string
    fontFamilyEn: string
    fontFamilyAr: string
}

export async function loadFontsForSettings(settings: FontSettings): Promise<void> {
    const run = () =>
        Promise.all([
            loadFontFamily(settings.fontFamily),
            loadFontFamily(settings.fontFamilyEn),
            loadFontFamily(settings.fontFamilyAr),
        ])

    // Defer secondary fonts so first paint isn't blocked
    if (typeof requestIdleCallback === 'function') {
        requestIdleCallback(() => {
            void run()
        }, {timeout: 1500})
    } else {
        setTimeout(() => {
            void run()
        }, 50)
    }
}

export async function ensureFontsReady(settings: FontSettings): Promise<void> {
    await Promise.all([
        loadFontFamily(settings.fontFamily),
        loadFontFamily(settings.fontFamilyEn),
        loadFontFamily(settings.fontFamilyAr),
    ])
    if (typeof document !== 'undefined' && document.fonts?.ready) {
        await document.fonts.ready
    }
}

export function ensureMonoFont(): void {
    void loadFontFamily('JetBrains Mono')
}
