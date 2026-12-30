import {afterEach, describe, expect, it, vi} from 'vitest'
import {createBugReport} from './reportUtils'

const reportId = '123e4567-e89b-42d3-a456-426614174000'

afterEach(() => vi.unstubAllGlobals())

describe('createBugReport', () => {
    it('sends the source document and minimal device context to the private report endpoint', async () => {
        const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({id: reportId}), {status: 201}))
        vi.stubGlobal('fetch', fetchMock)
        const metadata = {appVersion: '1.5.0', userAgent: 'Browser test', viewport: '390x844'}

        await expect(createBugReport('# ماتریس خراب', metadata)).resolves.toEqual({id: reportId})
        expect(fetchMock).toHaveBeenCalledWith('./api/report.php', expect.objectContaining({
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
        }))
        expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({
            markdown: '# ماتریس خراب',
            metadata,
        })
    })

    it('surfaces server errors and rejects malformed success responses', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({error: 'too large'}), {status: 413})))
        await expect(createBugReport('text', {appVersion: '', userAgent: '', viewport: ''})).rejects.toThrow('too large')

        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({id: '../private'}), {status: 201})))
        await expect(createBugReport('text', {appVersion: '', userAgent: '', viewport: ''})).rejects.toThrow('پاسخ نامعتبر')
    })
})
