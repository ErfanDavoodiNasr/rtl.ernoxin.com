import {describe, expect, it} from 'vitest'
import {getTestReportViolations} from './test-report-policy.mjs'

describe('test report policy', () => {
    it('accepts Vitest reports with no failed, pending, or todo tests', () => {
        expect(getTestReportViolations('vitest', {
            numTotalTests: 4,
            numFailedTests: 0,
            numPendingTests: 0,
            numTodoTests: 0,
        })).toEqual([])
    })

    it('rejects failed, skipped, and todo Vitest tests', () => {
        expect(getTestReportViolations('vitest', {
            numTotalTests: 4,
            numFailedTests: 1,
            numPendingTests: 2,
            numTodoTests: 1,
        })).toEqual(['failed: 1', 'skipped/pending: 2', 'todo: 1'])
    })

    it('rejects malformed Vitest reports instead of treating missing counts as zero', () => {
        expect(() => getTestReportViolations('vitest', {})).toThrow('Invalid Vitest JSON report')
    })

    it('accepts a passing Playwright report with no retries', () => {
        expect(getTestReportViolations('playwright', {
            stats: {expected: 42, skipped: 0, unexpected: 0, flaky: 0},
        })).toEqual([])
    })

    it('rejects failed, skipped, and retried Playwright tests', () => {
        expect(getTestReportViolations('playwright', {
            stats: {expected: 38, skipped: 1, unexpected: 2, flaky: 1},
        })).toEqual(['failed/unexpected: 2', 'skipped: 1', 'flaky/retried: 1'])
    })

    it('rejects malformed Playwright reports instead of treating missing counts as zero', () => {
        expect(() => getTestReportViolations('playwright', {stats: {}})).toThrow('Invalid Playwright JSON report')
    })
})
