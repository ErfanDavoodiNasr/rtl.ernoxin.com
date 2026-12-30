import {chmodSync, readdirSync, rmSync, statSync} from 'node:fs'
import {join} from 'node:path'

function clean(dir) {
    chmodSync(dir, 0o755)
    for (const name of readdirSync(dir)) {
        const path = join(dir, name)
        if (name.startsWith('._') || name === '.DS_Store') {
            rmSync(path, {recursive: true, force: true})
            continue
        }
        if (statSync(path).isDirectory()) {
            clean(path)
        } else {
            // Public files can inherit owner-only permissions from a developer's
            // checkout. Normalize the release tree so Apache/LiteSpeed and CDN
            // workers can read root assets after the ZIP is extracted on cPanel.
            chmodSync(path, 0o644)
        }
    }
}

clean('dist')
