/**
 * Zero-database immutable sharing helpers.
 * Shares are stored on disk under /shares/<uuid-v4>/content.json via /api/share.php
 * and opened read-only at /?s=<uuid-v4>.
 */

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function isValidShareId(value: string | null | undefined): value is string {
    return typeof value === 'string' && UUID_V4_RE.test(value.trim())
}

export function getShareIdFromSearch(search: string): string | null {
    const params = new URLSearchParams(search)
    const id = params.get('s')?.trim() ?? null
    return isValidShareId(id) ? id.toLowerCase() : null
}

export function buildShareUrl(id: string, origin: string): string {
    return `${origin.replace(/\/+$/, '')}/?s=${encodeURIComponent(id)}`
}

export interface CreateShareResult {
    id: string
    url: string
    reused: boolean
}

export async function createShare(content: string): Promise<CreateShareResult> {
    const res = await fetch('./api/share.php', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({content}),
    })
    if (!res.ok) {
        const err = await res.json().catch(() => null) as { error?: string } | null
        throw new Error(err?.error || `HTTP ${res.status}`)
    }
    const data = (await res.json()) as { id?: string; url?: string; reused?: boolean }
    if (!isValidShareId(data.id)) {
        throw new Error('پاسخ نامعتبر از سرور اشتراک‌گذاری')
    }
    return {
        id: data.id,
        url: buildShareUrl(data.id, window.location.origin),
        reused: data.reused === true,
    }
}

export async function fetchSharedContent(id: string): Promise<string> {
    if (!isValidShareId(id)) {
        throw new Error('شناسه اشتراک‌گذاری نامعتبر است')
    }
    const res = await fetch(`./shares/${encodeURIComponent(id)}/content.json`, {
        cache: 'no-store',
    })
    if (!res.ok) {
        throw new Error('محتوای اشتراک‌گذاری‌شده پیدا نشد')
    }
    const data = (await res.json()) as { content?: unknown }
    if (typeof data.content !== 'string') {
        throw new Error('فرمت فایل اشتراک‌گذاری نامعتبر است')
    }
    return data.content
}
