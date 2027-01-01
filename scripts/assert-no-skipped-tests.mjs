import {readFileSync} from 'node:fs'
import {getTestReportViolations} from './test-report-policy.mjs'

const [format, reportPath] = process.argv.slice(2)
if (!format || !reportPath) {
    throw new Error('Usage: node scripts/assert-no-skipped-tests.mjs <vitest|playwright> <report.json>')
}

const report = JSON.parse(readFileSync(reportPath, 'utf8'))
const violations = getTestReportViolations(format, report)
if (violations.length > 0) {
    console.error(`Test policy failed (${format}): ${violations.join(', ')}`)
    process.exitCode = 1
} else {
    console.log(`Test policy passed (${format}): no failures, skips, todos, or retries`)
}
