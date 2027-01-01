export function getTestReportViolations(format, report) {
    if (format === 'vitest') {
        const fields = ['numTotalTests', 'numFailedTests', 'numPendingTests', 'numTodoTests']
        if (!report || fields.some((field) => typeof report[field] !== 'number')) {
            throw new Error('Invalid Vitest JSON report: required test counts are missing')
        }
        return [
            ['failed', report.numFailedTests ?? 0],
            ['skipped/pending', report.numPendingTests ?? 0],
            ['todo', report.numTodoTests ?? 0],
        ]
            .filter(([, count]) => count > 0)
            .map(([label, count]) => `${label}: ${count}`)
    }

    if (format === 'playwright') {
        const stats = report.stats ?? {}
        const fields = ['expected', 'skipped', 'unexpected', 'flaky']
        if (fields.some((field) => typeof stats[field] !== 'number')) {
            throw new Error('Invalid Playwright JSON report: required test counts are missing')
        }
        return [
            ['failed/unexpected', stats.unexpected ?? 0],
            ['skipped', stats.skipped ?? 0],
            ['flaky/retried', stats.flaky ?? 0],
        ]
            .filter(([, count]) => count > 0)
            .map(([label, count]) => `${label}: ${count}`)
    }

    throw new Error(`Unknown test report format: ${format}`)
}
