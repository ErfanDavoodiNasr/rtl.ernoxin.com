/** Lazy-load math processing only when math/chem is present. KaTeX CSS is global. */

type RehypePlugin = unknown

let loading: Promise<RehypePlugin> | null = null
let cached: RehypePlugin | null = null

export async function loadKatexPlugin(): Promise<RehypePlugin> {
    if (cached) return cached
    if (!loading) {
        loading = (async () => {
            await import('katex/contrib/mhchem')
            const mod = await import('rehype-katex')
            cached = mod.default
            return cached
        })()
    }
    return loading
}
