import {describe, expect, it} from 'vitest'
import {existsSync, readFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '../..')

describe('shares security & production config', () => {
    it('ships public/shares/.htaccess blocking directory listing and script execution', () => {
        const htaccessPath = join(rootDir, 'public/shares/.htaccess')
        expect(existsSync(htaccessPath)).toBe(true)
        const content = readFileSync(htaccessPath, 'utf8')
        expect(content).toContain('Options -Indexes')
        expect(content).toContain('Require all denied')
        expect(content).toContain('nosniff')
    })

    it('ships empty public/shares/index.html fallback', () => {
        const indexPath = join(rootDir, 'public/shares/index.html')
        expect(existsSync(indexPath)).toBe(true)
        expect(readFileSync(indexPath, 'utf8')).toBe('')
    })

    it('ships hardened public/api/share.php with UUID v4, size limit, and auto-protection', () => {
        const phpPath = join(rootDir, 'public/api/share.php')
        expect(existsSync(phpPath)).toBe(true)
        const content = readFileSync(phpPath, 'utf8')
        expect(content).toContain("REQUEST_METHOD'] !== 'POST'")
        expect(content).toContain('random_bytes(16)')
        expect(content).toContain('Options -Indexes')
        expect(content).toContain('LOCK_EX')
        expect(content).toContain('file_exists($targetFile)')
        expect(content).not.toContain('unlink(')
    })
})
