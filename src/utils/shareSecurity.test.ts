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
        expect(content).toContain('^(\\.share-index')
        expect(content).toContain('content\\.json\\.tmp-')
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
        expect(content).toContain("$_SERVER['REQUEST_METHOD'] ?? ''")
        expect(content).toContain('random_bytes(16)')
        expect(content).toContain('Options -Indexes')
        expect(content).toContain('LOCK_EX')
        expect(content).toContain('is_file($targetPath)')
        expect(content).toContain("hash('sha256', $content)")
        expect(content).toContain("flock($lockHandle, LOCK_EX)")
        expect(content).toContain("'reused' => true")
        expect(content).toContain('rebuildShareIndex')
        expect(content).toContain('rename($temporaryPath, $targetPath)')
        expect(content).not.toContain('unlink($targetPath')
    })

    it('stores bug reports behind an access-denied rule with capped and validated payloads', () => {
        const api = readFileSync(join(rootDir, 'public/api/report.php'), 'utf8')
        const access = readFileSync(join(rootDir, 'public/reports/.htaccess'), 'utf8')
        expect(api).toContain("REQUEST_METHOD'] !== 'POST'")
        expect(api).toContain('$maxBytes = 2 * 1024 * 1024')
        expect(api).toContain("isset($data['markdown'])")
        expect(api).toContain('random_bytes(16)')
        expect(api).toContain('LOCK_EX')
        expect(api).toContain("'markdown' => $markdown")
        expect(api).not.toContain('unlink(')
        expect(access).toContain('Require all denied')
        expect(access).toContain('Options -Indexes')
        expect(existsSync(join(rootDir, 'public/reports/index.html'))).toBe(true)
    })
})
