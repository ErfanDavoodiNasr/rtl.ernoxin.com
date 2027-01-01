import {afterAll, beforeAll, describe, expect, it} from 'vitest'
import {spawn, spawnSync, type ChildProcess} from 'node:child_process'
import {createServer, request as httpRequest} from 'node:http'
import {once} from 'node:events'
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')
const phpAvailable = spawnSync('php', ['-v'], {stdio: 'ignore'}).status === 0
const dockerPhpAvailable = !phpAvailable &&
    spawnSync('docker', ['info'], {stdio: 'ignore', timeout: 3_000}).status === 0 &&
    spawnSync('docker', ['image', 'inspect', 'php:8.2-cli'], {stdio: 'ignore', timeout: 3_000}).status === 0
const phpRuntime = phpAvailable ? 'php' : dockerPhpAvailable ? 'docker' : null
if (!phpRuntime) {
    throw new Error('PHP endpoint integration tests require PHP 8.2+ or Docker with php:8.2-cli available')
}

type ShareResponse = {id?: string; reused?: boolean; error?: string}

describe('share endpoint content de-duplication (PHP integration)', () => {
    let rootDir = ''
    let port = 0
    let server: ChildProcess | undefined
    let dockerContainerName = ''
    const legacyId = '123e4567-e89b-42d3-a456-426614174000'
    const legacyContent = '# legacy shared content\n'

    beforeAll(async () => {
        rootDir = mkdtempSync(join(projectRoot, '.php-share-endpoint-'))
        mkdirSync(join(rootDir, 'api'), {recursive: true})
        mkdirSync(join(rootDir, 'shares', legacyId), {recursive: true})
        copyFileSync(join(projectRoot, 'public/api/share.php'), join(rootDir, 'api/share.php'))
        const oldAccessRules = readFileSync(join(projectRoot, 'public/shares/.htaccess'), 'utf8')
            .split('\n# Keep the internal content index')[0] + '\n'
        writeFileSync(join(rootDir, 'shares/.htaccess'), oldAccessRules)
        writeFileSync(join(rootDir, 'shares/index.html'), '')
        writeFileSync(join(rootDir, 'shares', legacyId, 'index.html'), '')
        writeFileSync(join(rootDir, 'shares', legacyId, 'content.json'), JSON.stringify({
            id: legacyId,
            content: legacyContent,
            createdAt: '2026-01-01T00:00:00+00:00',
        }))

        const portProbe = createServer()
        await new Promise<void>((resolve) => portProbe.listen(0, '127.0.0.1', resolve))
        port = (portProbe.address() as {port: number}).port
        await new Promise<void>((resolve, reject) => portProbe.close((error) => error ? reject(error) : resolve()))

        if (phpRuntime === 'php') {
            server = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', rootDir], {
                stdio: 'ignore',
                env: {...process.env, PHP_CLI_SERVER_WORKERS: '4'},
            })
        } else {
            dockerContainerName = `rtl-share-endpoint-${process.pid}-${Date.now()}`
            server = spawn('docker', [
                'run', '--rm', '--name', dockerContainerName,
                '-p', `127.0.0.1:${port}:${port}`,
                '-e', 'PHP_CLI_SERVER_WORKERS=4',
                '-v', `${rootDir}:/srv`,
                '-w', '/srv',
                'php:8.2-cli', 'php', '-S', `0.0.0.0:${port}`, '-t', '/srv',
            ], {stdio: 'ignore'})
        }
        for (let attempt = 0; attempt < 60; attempt++) {
            try {
                await postShare('')
            } catch {
                await new Promise((resolve) => setTimeout(resolve, 50))
                continue
            }
            break
        }
    }, 10_000)

    afterAll(async () => {
        if (server && !server.killed) {
            const exited = once(server, 'exit')
            server.kill('SIGTERM')
            await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 2_000))])
        }
        if (dockerContainerName) {
            spawnSync('docker', ['rm', '-f', dockerContainerName], {stdio: 'ignore', timeout: 5_000})
        }
        if (rootDir) rmSync(rootDir, {recursive: true, force: true})
    })

    function postShare(content: string): Promise<{status: number; body: ShareResponse}> {
        return new Promise((resolve, reject) => {
            const req = httpRequest({
                hostname: '127.0.0.1',
                port,
                path: '/api/share.php',
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
            }, (res) => {
                const chunks: Buffer[] = []
                res.on('data', (chunk: Buffer) => chunks.push(chunk))
                res.on('end', () => {
                    try {
                        resolve({
                            status: res.statusCode ?? 0,
                            body: JSON.parse(Buffer.concat(chunks).toString('utf8')) as ShareResponse,
                        })
                    } catch (error) {
                        reject(error)
                    }
                })
            })
            req.on('error', reject)
            req.end(JSON.stringify({content}))
        })
    }

    it('reuses a matching share created before the index existed', async () => {
        const result = await postShare(legacyContent)
        expect(result).toEqual({status: 200, body: {id: legacyId, url: `/?s=${legacyId}`, reused: true}})
        expect(readFileSync(join(rootDir, 'shares/.htaccess'), 'utf8')).toContain('^(\\.share-index')
        expect(readdirSync(join(rootDir, 'shares')).filter((name) => /^[0-9a-f-]{36}$/i.test(name))).toEqual([legacyId])
    })

    it('creates one record for concurrent duplicates and a new link after content changes', async () => {
        const unchangedContent = `# duplicate request ${Date.now()}\n`
        const results = await Promise.all(Array.from({length: 6}, () => postShare(unchangedContent)))
        const ids = new Set(results.map(({body}) => body.id))
        expect(ids.size).toBe(1)
        expect(results.filter(({status}) => status === 201)).toHaveLength(1)
        expect(results.filter(({status, body}) => status === 200 && body.reused)).toHaveLength(5)

        const changed = await postShare(`${unchangedContent}updated\n`)
        expect(changed.status).toBe(201)
        expect(changed.body.id).not.toBe(results[0].body.id)
        expect(changed.body.reused).toBe(false)
    })
})
