export interface BugReportMetadata {
    appVersion: string
    userAgent: string
    viewport: string
}

export interface BugReportResult {
    id: string
}

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function createBugReport(
    markdown: string,
    metadata: BugReportMetadata,
): Promise<BugReportResult> {
    const response = await fetch('./api/report.php', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({markdown, metadata}),
    })

    if (!response.ok) {
        const error = await response.json().catch(() => null) as {error?: string} | null
        throw new Error(error?.error || `HTTP ${response.status}`)
    }

    const data = await response.json() as {id?: unknown}
    if (typeof data.id !== 'string' || !UUID_V4_RE.test(data.id)) {
        throw new Error('پاسخ نامعتبر از سرور گزارش خطا')
    }
    return {id: data.id.toLowerCase()}
}
