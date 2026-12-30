import {afterEach, describe, expect, it, vi} from 'vitest'
import {buildShareUrl, createShare, getShareIdFromSearch, isValidShareId} from './shareUtils'

describe('shareUtils', () => {
    const validUuid = '550e8400-e29b-41d4-a716-446655440000'

    it('accepts valid UUID v4 strings', () => {
        expect(isValidShareId(validUuid)).toBe(true)
        expect(isValidShareId(validUuid.toUpperCase())).toBe(true)
    })

    it('rejects invalid UUIDs, path traversal, and non-v4 strings', () => {
        expect(isValidShareId('')).toBe(false)
        expect(isValidShareId(null)).toBe(false)
        expect(isValidShareId('../etc/passwd')).toBe(false)
        expect(isValidShareId('not-a-uuid')).toBe(false)
        expect(isValidShareId('550e8400-e29b-11d4-a716-446655440000')).toBe(false)
    })

    it('extracts lowercase share id from query string', () => {
        expect(getShareIdFromSearch(`?s=${validUuid.toUpperCase()}`)).toBe(validUuid)
        expect(getShareIdFromSearch('?s=bad')).toBe(null)
        expect(getShareIdFromSearch('')).toBe(null)
    })

    it('builds clean permanent share URL', () => {
        expect(buildShareUrl(validUuid, 'https://rtl.ernoxin.com/')).toBe(
            `https://rtl.ernoxin.com/?s=${validUuid}`,
        )
    })

    it('reports when the server reused an existing link for duplicate content', async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({id: validUuid, reused: true}),
        })
        vi.stubGlobal('fetch', fetchMock)

        await expect(createShare('# same content')).resolves.toEqual({
            id: validUuid,
            url: `${window.location.origin}/?s=${validUuid}`,
            reused: true,
        })
        expect(fetchMock).toHaveBeenCalledWith('./api/share.php', expect.objectContaining({method: 'POST'}))
    })

    afterEach(() => vi.unstubAllGlobals())
})
