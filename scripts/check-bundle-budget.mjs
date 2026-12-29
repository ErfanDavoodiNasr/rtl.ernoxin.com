import {readdirSync, statSync} from 'node:fs'
import {join} from 'node:path'

const root = 'dist'
const budget = 12 * 1024 * 1024

function totalBytes(directory) {
    return readdirSync(directory).reduce((total, name) => {
        const path = join(directory, name)
        const stat = statSync(path)
        return total + (stat.isDirectory() ? totalBytes(path) : stat.size)
    }, 0)
}

const bytes = totalBytes(root)
console.log(`Production bundle: ${(bytes / 1024 / 1024).toFixed(2)} MiB (budget: 12 MiB)`)
if (bytes > budget) {
    throw new Error(`Production bundle exceeds the 12 MiB budget by ${((bytes - budget) / 1024 / 1024).toFixed(2)} MiB`)
}
