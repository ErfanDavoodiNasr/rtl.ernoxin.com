import {lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState,} from 'react'
import Logo from './components/Logo'
import PreviewErrorBoundary from './components/PreviewErrorBoundary'
import {ensureFontsReady, loadFontsForSettings} from './utils/fontLoader'
import {waitForExportPreview, waitForPreviewSync,} from './utils/previewReady'
import {preprocessMarkdown} from './utils/markdownUtils'
import {
    clearContent,
    contentByteSize,
    type HistoryEntry,
    loadContentDetailed,
    loadHistoryLimit,
    loadReaderSettings,
    loadTheme,
    MAX_CONTENT_BYTES,
    MAX_HISTORY_LIMIT,
    type ReaderSettings,
    saveContent,
    saveFailureMessage,
    type SaveFailureReason,
    saveReaderSettings,
    saveTheme,
    type Theme,
} from './utils/storageUtils'
import {clearHistory, loadHistory, pushHistory, setHistoryLimitAndTrim,} from './utils/historyStore'
import {insertClipboardText} from './utils/clipboardInsert'
import {createShare, fetchSharedContent, getShareIdFromSearch} from './utils/shareUtils'
import {createBugReport} from './utils/reportUtils'
import './App.css'

const MarkdownPreview = lazy(() => import('./components/MarkdownPreview'))
const APP_VERSION = '1.6.0'


type ViewMode = 'preview' | 'raw' | 'split'

function historySnippet(text: string): string {
    const oneLine = text.replace(/\s+/g, ' ').trim()
    return oneLine.length > 48 ? `${oneLine.slice(0, 48)}…` : oneLine
}

function getFontStack(font: string): string {
    switch (font) {
        case 'Shabnam':
            return "'Shabnam', 'Vazirmatn', sans-serif"
        case 'Samim':
            return "'Samim', 'Vazirmatn', sans-serif"
        case 'Sahel':
            return "'Sahel', 'Vazirmatn', sans-serif"
        case 'Lalezar':
            return "'Lalezar', cursive, sans-serif"
        case 'Noto Sans Arabic':
            return "'Noto Sans Arabic', 'Vazirmatn', sans-serif"
        case 'Noto Naskh Arabic':
            return "'Noto Naskh Arabic', serif"
        case 'VazirCode':
            return "'Vazirmatn', monospace"
        case 'System':
            return 'system-ui, -apple-system, sans-serif'
        case 'Vazirmatn':
        default:
            return "'Vazirmatn', 'Vazir', sans-serif"
    }
}

function getFontStackEn(font: string): string {
    switch (font) {
        case 'Roboto':
            return "'Roboto', sans-serif"
        case 'Poppins':
            return "'Poppins', sans-serif"
        case 'Plus Jakarta Sans':
            return "'Plus Jakarta Sans', sans-serif"
        case 'JetBrains Mono':
            return "'JetBrains Mono', monospace"
        case 'Fira Code':
            return "'Fira Code', monospace"
        case 'Outfit':
            return "'Outfit', sans-serif"
        case 'Inter':
        default:
            return "'Inter', sans-serif"
    }
}

function getFontStackAr(font: string): string {
    switch (font) {
        case 'Cairo':
            return "'Cairo', sans-serif"
        case 'Scheherazade New':
            return "'Scheherazade New', serif"
        case 'Almarai':
            return "'Almarai', sans-serif"
        case 'Readex Pro':
            return "'Readex Pro', sans-serif"
        case 'Amiri':
        default:
            return "'Amiri', serif"
    }
}

export default function App() {
    const initialContent = useMemo(() => loadContentDetailed(), [])
    const sharedId = useMemo(() => getShareIdFromSearch(window.location.search), [])
    const isSharedView = sharedId !== null
    const [text, setText] = useState(isSharedView ? '' : initialContent.text)
    const [isSharing, setIsSharing] = useState(false)
    const [shareDialogUrl, setShareDialogUrl] = useState('')
    const [shareWasReused, setShareWasReused] = useState(false)
    const [isReportDialogOpen, setIsReportDialogOpen] = useState(false)
    const [isReporting, setIsReporting] = useState(false)
    const [isSharedLoading, setIsSharedLoading] = useState(isSharedView)
    const [sharedError, setSharedError] = useState<string | null>(null)
    const [viewMode, setViewMode] = useState<ViewMode>('preview')
    const [theme, setTheme] = useState<Theme>(loadTheme)
    const [toast, setToast] = useState<string | null>(null)
    const [saveWarning, setSaveWarning] = useState<string | null>(null)
    const [isExportOpen, setIsExportOpen] = useState(false)
    const [isExporting, setIsExporting] = useState(false)
    const [isSettingsOpen, setIsSettingsOpen] = useState(false)
    const [isHistoryOpen, setIsHistoryOpen] = useState(false)
    const [isToolsOpen, setIsToolsOpen] = useState(false)
    const [readerSettings, setReaderSettings] = useState<ReaderSettings>(loadReaderSettings)
    const [historyLimit, setHistoryLimit] = useState(loadHistoryLimit)
    const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([])

    const textareaRef = useRef<HTMLTextAreaElement>(null)
    const previewContentRef = useRef<HTMLDivElement>(null)
    const exportMenuRef = useRef<HTMLDivElement>(null)
    const settingsPopoverRef = useRef<HTMLDivElement>(null)
    const historyMenuRef = useRef<HTMLDivElement>(null)
    const toolsDropdownRef = useRef<HTMLDivElement>(null)
    const modalRef = useRef<HTMLElement>(null)
    const modalReturnFocusRef = useRef<HTMLElement | null>(null)
    const activeScrollRef = useRef<'textarea' | 'preview' | null>(null)
    const isProgrammaticScrollRef = useRef(false)
    const scrollTimeoutRef = useRef<number | null>(null)
    const toastTimeoutRef = useRef<number | null>(null)
    const lastSavedRef = useRef(text)
    const lastSaveFailureRef = useRef<SaveFailureReason | null>(null)
    const pendingCursorRef = useRef<number | null>(null)
    const lastCaretRef = useRef<{ start: number; end: number }>({
        start: text.length,
        end: text.length,
    })
    const historyBusyRef = useRef(false)

    useEffect(() => {
        if (!sharedId) return
        let cancelled = false
        setIsSharedLoading(true)
        setSharedError(null)
        void fetchSharedContent(sharedId)
            .then((content) => {
                if (!cancelled) {
                    setText(content)
                    setIsSharedLoading(false)
                }
            })
            .catch((err: unknown) => {
                if (!cancelled) {
                    setSharedError(err instanceof Error ? err.message : 'خطا در بارگذاری محتوا')
                    setIsSharedLoading(false)
                }
            })
        return () => {
            cancelled = true
        }
    }, [sharedId])

    const deferredText = useDeferredValue(text)
    const processedMarkdown = useMemo(() => preprocessMarkdown(deferredText), [deferredText])
    const isEmpty = !text.trim()
    const isPreviewStale = deferredText !== text
    const charCount = text.length
    const wordCount = useMemo(() => {
        const trimmed = text.trim()
        return trimmed ? trimmed.split(/\s+/).length : 0
    }, [text])

    const textRef = useRef(text)
    const deferredTextRef = useRef(deferredText)
    textRef.current = text
    deferredTextRef.current = deferredText

    const showToast = useCallback((message: string) => {
        setToast(message)
        if (toastTimeoutRef.current) window.clearTimeout(toastTimeoutRef.current)
        toastTimeoutRef.current = window.setTimeout(() => setToast(null), 2200)
    }, [])

    const handleShare = useCallback(async () => {
        if (isSharing || isSharedView) return
        const content = textRef.current
        if (!content.trim()) {
            showToast('ابتدا متنی برای اشتراک‌گذاری وارد کنید')
            return
        }

        setIsSharing(true)
        try {
            const share = await createShare(content)
            setShareWasReused(share.reused)
            setShareDialogUrl(share.url)
        } catch (err) {
            showToast(err instanceof Error ? `خطا در اشتراک‌گذاری: ${err.message}` : 'خطا در اشتراک‌گذاری')
        } finally {
            setIsSharing(false)
        }
    }, [isSharing, isSharedView, showToast])

    const handleCopyShareLink = useCallback(async () => {
        if (!shareDialogUrl) return
        try {
            await navigator.clipboard.writeText(shareDialogUrl)
            showToast('لینک اشتراک‌گذاری کپی شد')
        } catch {
            const input = document.createElement('textarea')
            input.value = shareDialogUrl
            input.setAttribute('readonly', '')
            input.style.position = 'fixed'
            input.style.opacity = '0'
            document.body.appendChild(input)
            input.select()
            const copied = document.execCommand('copy')
            input.remove()
            showToast(copied ? 'لینک اشتراک‌گذاری کپی شد' : 'لینک را انتخاب و کپی کنید')
        }
    }, [shareDialogUrl, showToast])

    const handleNativeShare = useCallback(async () => {
        if (!shareDialogUrl) return
        if (!navigator.share) {
            showToast('از دکمهٔ کپی یا پیام‌رسان‌ها استفاده کنید')
            return
        }
        try {
            await navigator.share({title: 'متن اشتراک‌گذاری‌شده', url: shareDialogUrl})
        } catch (err) {
            if (err instanceof Error && err.name !== 'AbortError') {
                showToast('اشتراک‌گذاری دستگاه انجام نشد')
            }
        }
    }, [shareDialogUrl, showToast])

    const handleSubmitBugReport = useCallback(async () => {
        if (isReporting) return
        const content = textRef.current
        if (!content.trim()) {
            showToast('برای گزارش، ابتدا یک متن در پیش‌نمایش قرار دهید')
            return
        }

        setIsReporting(true)
        try {
            const {id} = await createBugReport(content, {
                appVersion: APP_VERSION,
                userAgent: navigator.userAgent,
                viewport: `${window.innerWidth}x${window.innerHeight}`,
            })
            setIsReportDialogOpen(false)
            showToast(`گزارش خطا ثبت شد · ${id.slice(0, 8)}`)
        } catch (err) {
            showToast(err instanceof Error ? `ثبت گزارش ناموفق بود: ${err.message}` : 'ثبت گزارش ناموفق بود')
        } finally {
            setIsReporting(false)
        }
    }, [isReporting, showToast])

    useEffect(() => {
        if (initialContent.truncated) {
            showToast(saveFailureMessage('too-large'))
            setSaveWarning(saveFailureMessage('too-large'))
        }
    }, [initialContent.truncated, showToast])

    useEffect(() => {
        let cancelled = false
        void loadHistory().then((entries) => {
            if (!cancelled) setHistoryEntries(entries)
        })
        return () => {
            cancelled = true
        }
    }, [])

    const rememberHistory = useCallback(async (previous: string, force = false) => {
        if (!previous.trim() || historyBusyRef.current) return
        historyBusyRef.current = true
        try {
            const result = await pushHistory(previous, {limit: historyLimit, force})
            setHistoryEntries(result.entries)
            if (!result.ok && result.reason === 'quota') {
                showToast('حافظهٔ تاریخچه پر است؛ سند فعلی امن است')
            }
        } catch {
            // History must never break editing.
        } finally {
            historyBusyRef.current = false
        }
    }, [historyLimit, showToast])

    const captureCaret = useCallback(() => {
        const textarea = textareaRef.current
        if (!textarea) return
        lastCaretRef.current = {
            start: textarea.selectionStart ?? 0,
            end: textarea.selectionEnd ?? 0,
        }
    }, [])
    const applyTextChange = useCallback((next: string) => {
        if (contentByteSize(next) > MAX_CONTENT_BYTES) {
            const message = saveFailureMessage('too-large')
            showToast(message)
            setSaveWarning(message)
            return false
        }
        setText(next)
        return true
    }, [showToast])

    useEffect(() => {
        return () => {
            if (toastTimeoutRef.current) window.clearTimeout(toastTimeoutRef.current)
            if (scrollTimeoutRef.current) window.clearTimeout(scrollTimeoutRef.current)
        }
    }, [])

    const toggleTheme = useCallback(() => {
        setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
    }, [])

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme)
        saveTheme(theme)
    }, [theme])

    useEffect(() => {
        document.documentElement.style.setProperty('--preview-font-family', getFontStack(readerSettings.fontFamily))
        document.documentElement.style.setProperty('--preview-font-en', getFontStackEn(readerSettings.fontFamilyEn))
        document.documentElement.style.setProperty('--preview-font-ar', getFontStackAr(readerSettings.fontFamilyAr))
        document.documentElement.style.setProperty('--preview-font-size', `${readerSettings.fontSize}px`)
        document.documentElement.style.setProperty('--preview-line-height', `${readerSettings.lineHeight}`)
        saveReaderSettings(readerSettings)
        void loadFontsForSettings(readerSettings)
    }, [readerSettings])

    useEffect(() => {
        if (isSharedView) return
        const id = window.setTimeout(() => {
            if (text === lastSavedRef.current) return
            const previous = lastSavedRef.current
            const result = saveContent(text)
            if (result.ok) {
                void rememberHistory(previous, false)
                lastSavedRef.current = text
                lastSaveFailureRef.current = null
                setSaveWarning(null)
                return
            }
            const message = saveFailureMessage(result.reason)
            setSaveWarning(message)
            if (lastSaveFailureRef.current !== result.reason) {
                lastSaveFailureRef.current = result.reason
                showToast(message)
            }
        }, 500)
        return () => window.clearTimeout(id)
    }, [text, isSharedView, showToast, rememberHistory])

    useEffect(() => {
        if (isSharedView) return
        const flushSave = () => {
            const current = textRef.current
            if (current === lastSavedRef.current) return
            const result = saveContent(current)
            if (result.ok) {
                lastSavedRef.current = current
                lastSaveFailureRef.current = null
            }
        }

        const handleBeforeUnload = (event: BeforeUnloadEvent) => {
            const current = textRef.current
            if (current === lastSavedRef.current) return
            const result = saveContent(current)
            if (result.ok) {
                lastSavedRef.current = current
                lastSaveFailureRef.current = null
                return
            }
            event.preventDefault()
            event.returnValue = ''
        }

        window.addEventListener('beforeunload', handleBeforeUnload)
        window.addEventListener('pagehide', flushSave)
        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload)
            window.removeEventListener('pagehide', flushSave)
        }
    }, [isSharedView])

    useEffect(() => {
        if (viewMode !== 'raw' && viewMode !== 'split') return
        const cursor = pendingCursorRef.current
        if (cursor == null || !textareaRef.current) return
        pendingCursorRef.current = null
        const textarea = textareaRef.current
        textarea.focus()
        textarea.setSelectionRange(cursor, cursor)
    }, [viewMode, text])

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            const target = event.target as Node
            if (exportMenuRef.current && !exportMenuRef.current.contains(target)) {
                setIsExportOpen(false)
            }
            if (settingsPopoverRef.current && !settingsPopoverRef.current.contains(target)) {
                setIsSettingsOpen(false)
            }
            if (historyMenuRef.current && !historyMenuRef.current.contains(target)) {
                setIsHistoryOpen(false)
            }
            if (toolsDropdownRef.current && !toolsDropdownRef.current.contains(target)) {
                setIsToolsOpen(false)
            }
        }

        document.addEventListener('mousedown', handleClickOutside)
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [])

    const isModalOpen = Boolean(shareDialogUrl) || isReportDialogOpen

    useEffect(() => {
        if (!isModalOpen) {
            modalReturnFocusRef.current?.focus()
            modalReturnFocusRef.current = null
            return
        }

        const dialog = modalRef.current
        if (!dialog) return
        const focusable = () => Array.from(dialog.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ))
        focusable()[0]?.focus()

        function keepFocusInside(event: KeyboardEvent) {
            if (event.key !== 'Tab' || !dialog) return
            const items = focusable()
            if (items.length === 0) {
                event.preventDefault()
                dialog.focus()
                return
            }
            const first = items[0]
            const last = items[items.length - 1]
            if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
                event.preventDefault()
                last.focus()
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault()
                first.focus()
            }
        }

        document.addEventListener('keydown', keepFocusInside)
        return () => document.removeEventListener('keydown', keepFocusInside)
    }, [isModalOpen])

    const handleTextareaScroll = useCallback(() => {
        if (viewMode !== 'split' || !textareaRef.current || !previewContentRef.current) return
        if (isProgrammaticScrollRef.current) return
        if (activeScrollRef.current && activeScrollRef.current !== 'textarea') return

        activeScrollRef.current = 'textarea'
        const textarea = textareaRef.current
        const preview = previewContentRef.current

        const maxTextareaScroll = textarea.scrollHeight - textarea.clientHeight
        const maxPreviewScroll = preview.scrollHeight - preview.clientHeight

        if (maxTextareaScroll > 0 && maxPreviewScroll > 0) {
            isProgrammaticScrollRef.current = true
            const percentage = textarea.scrollTop / maxTextareaScroll
            preview.scrollTop = percentage * maxPreviewScroll
            requestAnimationFrame(() => {
                isProgrammaticScrollRef.current = false
            })
        }

        if (scrollTimeoutRef.current) window.clearTimeout(scrollTimeoutRef.current)
        scrollTimeoutRef.current = window.setTimeout(() => {
            activeScrollRef.current = null
        }, 150)
    }, [viewMode])

    const handlePreviewScroll = useCallback(() => {
        if (viewMode !== 'split' || !textareaRef.current || !previewContentRef.current) return
        if (isProgrammaticScrollRef.current) return
        if (activeScrollRef.current && activeScrollRef.current !== 'preview') return

        activeScrollRef.current = 'preview'
        const textarea = textareaRef.current
        const preview = previewContentRef.current

        const maxTextareaScroll = textarea.scrollHeight - textarea.clientHeight
        const maxPreviewScroll = preview.scrollHeight - preview.clientHeight

        if (maxTextareaScroll > 0 && maxPreviewScroll > 0) {
            isProgrammaticScrollRef.current = true
            const percentage = preview.scrollTop / maxPreviewScroll
            textarea.scrollTop = percentage * maxTextareaScroll
            requestAnimationFrame(() => {
                isProgrammaticScrollRef.current = false
            })
        }

        if (scrollTimeoutRef.current) window.clearTimeout(scrollTimeoutRef.current)
        scrollTimeoutRef.current = window.setTimeout(() => {
            activeScrollRef.current = null
        }, 150)
    }, [viewMode])

    const handlePaste = useCallback(async () => {
        try {
            if (!navigator.clipboard?.readText) throw new Error('No clipboard API')
            const clip = await navigator.clipboard.readText()
            if (!clip) {
                showToast('کلیپ‌بورد خالی است')
                return
            }

            const current = textRef.current
            const textarea = textareaRef.current
            const selection =
                viewMode === 'preview' || !textarea
                    ? null
                    : {
                        start: textarea.selectionStart ?? lastCaretRef.current.start,
                        end: textarea.selectionEnd ?? lastCaretRef.current.end,
                    }

            const inserted = insertClipboardText(current, clip, selection)

            if (contentByteSize(inserted.text) > MAX_CONTENT_BYTES) {
                showToast(saveFailureMessage('too-large'))
                setSaveWarning(saveFailureMessage('too-large'))
                return
            }

            await rememberHistory(current, true)

            if (!applyTextChange(inserted.text)) return
            lastCaretRef.current = {start: inserted.cursor, end: inserted.cursor}
            showToast('متن از کلیپ‌بورد جایگذاری شد')

            if (textarea && viewMode !== 'preview') {
                requestAnimationFrame(() => {
                    textarea.focus()
                    textarea.setSelectionRange(inserted.cursor, inserted.cursor)
                })
            }
        } catch {
            textareaRef.current?.focus()
            showToast('دسترسی به کلیپ‌بورد ممکن نیست')
        }
    }, [showToast, applyTextChange, rememberHistory, viewMode])

    const handleClearDocument = useCallback(() => {
        if (!textRef.current.trim()) return
        const ok = window.confirm('کل سند از صفحه و حافظهٔ مرورگر پاک شود؟ نسخه‌های قبلی در تاریخچه می‌مانند.')
        if (!ok) return
        const current = textRef.current
        const result = clearContent()
        if (!result.ok) {
            showToast(saveFailureMessage(result.reason))
            return
        }
        void rememberHistory(current, true)
        setText('')
        lastSavedRef.current = ''
        lastCaretRef.current = {start: 0, end: 0}
        lastSaveFailureRef.current = null
        setSaveWarning(null)
        showToast('سند پاک شد')
    }, [showToast, rememberHistory])

    const handleRestoreHistory = useCallback((entry: HistoryEntry) => {
        const current = textRef.current
        if (current === entry.text) {
            setIsHistoryOpen(false)
            showToast('همین نسخه الان باز است')
            return
        }
        if (contentByteSize(entry.text) > MAX_CONTENT_BYTES) {
            showToast(saveFailureMessage('too-large'))
            return
        }
        void rememberHistory(current, true)
        setText(entry.text)
        lastCaretRef.current = {start: entry.text.length, end: entry.text.length}
        setIsHistoryOpen(false)
        showToast('نسخه از تاریخچه بازیابی شد')
    }, [showToast, rememberHistory])

    const handleHistoryLimitChange = useCallback((raw: string) => {
        void setHistoryLimitAndTrim(Number(raw)).then(({limit, entries}) => {
            setHistoryLimit(limit)
            setHistoryEntries(entries)
        })
    }, [])

    const handleClearHistory = useCallback(() => {
        if (historyEntries.length === 0) return
        const ok = window.confirm('همهٔ نسخه‌های تاریخچه پاک شوند؟')
        if (!ok) return
        void clearHistory().then((result) => {
            setHistoryEntries(result.entries)
            showToast('تاریخچه پاک شد')
        })
    }, [historyEntries.length, showToast])

    const handleExport = useCallback(async (format: 'md' | 'html' | 'pdf' | 'png') => {
        if (isExporting) return
        setIsExportOpen(false)
        const exportText = textRef.current
        if (!exportText.trim()) {
            showToast('متنی برای خروجی گرفتن وجود ندارد')
            return
        }

        setIsExporting(true)
        const previousViewMode = viewMode
        let switchedFromRaw = false
        try {
            const {
                exportAsHtml,
                exportAsMarkdown,
                exportAsPdf,
                exportAsPng,
            } = await import('./utils/exportUtils')

            if (format === 'md') {
                exportAsMarkdown(exportText)
                showToast('فایل Markdown دانلود شد')
                return
            }

            if (viewMode === 'raw') {
                switchedFromRaw = true
                setViewMode('preview')
            }

            await waitForPreviewSync(() => textRef.current === deferredTextRef.current)
            if (textRef.current !== exportText) {
                showToast('محتوا هنگام خروجی تغییر کرد؛ دوباره تلاش کنید')
                return
            }
            await ensureFontsReady(readerSettings)

            const processed = preprocessMarkdown(exportText)
            const preview = await waitForExportPreview(
                () => previewContentRef.current,
                processed,
            )

            if (textRef.current !== exportText) {
                showToast('محتوا هنگام خروجی تغییر کرد؛ دوباره تلاش کنید')
                return
            }

            const typography = {
                fontKey: readerSettings.fontFamily,
                fontKeyEn: readerSettings.fontFamilyEn,
                fontKeyAr: readerSettings.fontFamilyAr,
                fontFamily: getFontStack(readerSettings.fontFamily),
                fontFamilyEn: getFontStackEn(readerSettings.fontFamilyEn),
                fontFamilyAr: getFontStackAr(readerSettings.fontFamilyAr),
                fontSize: readerSettings.fontSize,
                lineHeight: readerSettings.lineHeight,
            }

            if (format === 'html') {
                await exportAsHtml(preview, 'light', 'document.html', typography)
                showToast('فایل HTML آفلاین دانلود شد')
            } else if (format === 'pdf') {
                showToast('در حال ساخت فایل PDF...')
                const result = await exportAsPdf(preview, 'light', 'document.pdf')
                showToast(result.truncated
                    ? 'ساخت PDF ناقص شد'
                    : 'فایل PDF دانلود شد')
            } else if (format === 'png') {
                showToast('در حال ساخت تصویر...')
                const result = await exportAsPng(preview, 'light')
                showToast(result.scaledDown
                    ? 'تصویر کامل دانلود شد؛ به‌خاطر طول سند با وضوح کمتری ذخیره شد'
                    : 'تصویر PNG دانلود شد')
            }
        } catch (err) {
            console.error(err)
            const message = err instanceof Error ? err.message : ''
            if (message.includes('Preview not ready') || message.includes('Preview sync')) {
                showToast('پیش‌نمایش هنوز آماده نیست؛ دوباره تلاش کنید')
            } else if (format === 'pdf') {
                showToast('ساخت PDF ناموفق بود')
            } else {
                showToast('خطا در دریافت خروجی')
            }
        } finally {
            if (switchedFromRaw) setViewMode(previousViewMode)
            setIsExporting(false)
        }
    }, [showToast, viewMode, readerSettings, isExporting])

    useEffect(() => {
        const handleWindowPaste = (e: ClipboardEvent) => {
            if (document.activeElement === textareaRef.current) return
            const clip = e.clipboardData?.getData('text/plain')
            if (!clip) return
            e.preventDefault()

            const current = textRef.current
            if (contentByteSize(clip) > MAX_CONTENT_BYTES) {
                showToast(saveFailureMessage('too-large'))
                setSaveWarning(saveFailureMessage('too-large'))
                return
            }

            void rememberHistory(current, true)
            if (!applyTextChange(clip)) return
            lastCaretRef.current = {start: clip.length, end: clip.length}
            showToast('متن از کلیپ‌بورد جایگذاری شد')
        }

        window.addEventListener('paste', handleWindowPaste)
        return () => window.removeEventListener('paste', handleWindowPaste)
    }, [showToast, applyTextChange, rememberHistory])

    useEffect(() => {
        function handleKeyDown(e: KeyboardEvent) {
            if (e.key === 'Escape') {
                setIsExportOpen(false)
                setIsToolsOpen(false)
                setIsSettingsOpen(false)
                setIsHistoryOpen(false)
                setShareDialogUrl('')
                if (!isReporting) setIsReportDialogOpen(false)
                return
            }
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v' && document.activeElement !== textareaRef.current) {
                e.preventDefault()
                void handlePaste()
                return
            }
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault()
                setViewMode((prev) => (prev === 'preview' ? 'split' : 'preview'))
            }
        }

        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [handlePaste, isReporting])

    const renderInputPanel = (
        <section
            className="panel panel-input"
            aria-label="ورودی متن"
        >
            <div className="panel-header">
                <span className="panel-title">متن خود را اینجا بچسبانید</span>
                <span className="panel-hint">
                    {charCount.toLocaleString('fa-IR')} نویسه · {wordCount.toLocaleString('fa-IR')} واژه
                </span>
            </div>
            <textarea
                ref={textareaRef}
                className="textarea"
                value={text}
                onChange={(e) => applyTextChange(e.target.value)}
                onSelect={captureCaret}
                onKeyUp={captureCaret}
                onClick={captureCaret}
                onBlur={captureCaret}
                onScroll={handleTextareaScroll}
                placeholder="متن فارسی، فرمول هوش مصنوعی یا کدهای خود را اینجا بنویسید یا جایگذاری کنید…"
                dir="auto"
                spellCheck={false}
                disabled={isExporting}
            />
        </section>
    )

    const renderPreviewPanel = (
        <section className="panel panel-preview" aria-label="پیش‌نمایش">
            <div className="panel-header">
                <span className="panel-title">پیش‌نمایش راست‌چین</span>
            </div>
            <div
                ref={previewContentRef}
                onScroll={handlePreviewScroll}
                className={`preview-content ${isEmpty ? 'empty' : ''} ${isPreviewStale ? 'is-stale' : ''}`}
                dir="rtl"
            >
                {isEmpty ? (
                    <div className="empty-state">
                        <div className="empty-icon" aria-hidden="true">
                            <DocumentIcon/>
                        </div>
                        <p>هنوز متنی وارد نشده</p>
                        <span>متن را در حالت ویرایش جایگذاری کنید یا دکمه جایگذاری را بزنید</span>
                        {!isSharedView && <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => {
                                if (viewMode === 'split') {
                                    textareaRef.current?.focus()
                                } else {
                                    setViewMode('raw')
                                    setTimeout(() => textareaRef.current?.focus(), 50)
                                }
                            }}
                        >
                            رفتن به ویرایش
                        </button>}
                    </div>
                ) : (
                    <article className="markdown-body">
                        <Suspense
                            fallback={
                                <p className="preview-loading" aria-busy="true" data-preview-pending="true">
                                    در حال آماده‌سازی پیش‌نمایش…
                                </p>
                            }
                        >
                            <PreviewErrorBoundary>
                                <MarkdownPreview markdown={processedMarkdown} theme={isExporting ? 'light' : theme}/>
                            </PreviewErrorBoundary>
                        </Suspense>
                    </article>
                )}
            </div>
        </section>
    )

    return (
        <div className="app">
            <div className="bg-gradient" aria-hidden="true"/>
            <div className="bg-grid" aria-hidden="true"/>

            <header className="header">
                <div className="header-brand">
                    <Logo size={44}/>
                    <div className="header-brand-copy">
                        <h1>نمایشگر فارسی ارنوکسین</h1>
                        <span>نوشتن، خواندن و خروجی گرفتن از Markdown</span>
                    </div>
                </div>

                <div className="header-actions">
                    {!isSharedView && <button
                        type="button"
                        className="btn btn-primary btn-share"
                        onClick={(event) => { modalReturnFocusRef.current = event.currentTarget; void handleShare() }}
                        disabled={isSharing}
                        title={isEmpty
                            ? 'برای اشتراک‌گذاری ابتدا متن وارد کنید'
                            : 'ساخت لینک دائمی اشتراک‌گذاری (فقط خواندنی)'}
                    >
                        <ShareIcon/>
                        <span className="btn-label">{isSharing ? 'در حال ساخت لینک…' : 'اشتراک'}</span>
                    </button>}
                    <div className="dropdown" ref={exportMenuRef}>
                        <button
                            type="button"
                            className="btn btn-secondary btn-export"
                            onClick={() => setIsExportOpen((prev) => !prev)}
                            disabled={isEmpty || isExporting || isPreviewStale}
                            aria-expanded={isExportOpen}
                            aria-haspopup="menu"
                            title={
                                isPreviewStale
                                    ? 'پیش‌نمایش در حال به‌روزرسانی است'
                                    : isExporting
                                        ? 'در حال آماده‌سازی خروجی...'
                                        : 'خروجی و دانلود'
                            }
                        >
                            <DownloadIcon/>
                            <span className="btn-label">خروجی</span>
                            <ChevronDownIcon/>
                        </button>
                        {isExportOpen && (
                            <div className="dropdown-menu" role="menu">
                                <button type="button" className="dropdown-item" onClick={() => void handleExport('md')}>
                                    <FileTextIcon/>
                                    <span>فایل Markdown (.md)</span>
                                </button>
                                <button type="button" className="dropdown-item"
                                        onClick={() => void handleExport('html')}>
                                    <CodeIcon/>
                                    <span>فایل وب آفلاین (.html)</span>
                                </button>
                                <button type="button" className="dropdown-item"
                                        onClick={() => void handleExport('pdf')}>
                                    <PdfIcon/>
                                    <span>سند PDF (.pdf)</span>
                                </button>
                                <button type="button" className="dropdown-item"
                                        onClick={() => void handleExport('png')}>
                                    <ImageIcon/>
                                    <span>تصویر PNG (.png)</span>
                                </button>
                            </div>
                        )}
                    </div>
                    <div className="dropdown tools-dropdown" ref={toolsDropdownRef}>
                        <button
                            type="button"
                            className="btn btn-ghost btn-tools"
                            onClick={() => {
                                setIsToolsOpen((open) => !open)
                                setIsSettingsOpen(false)
                                setIsHistoryOpen(false)
                            }}
                            aria-expanded={isToolsOpen}
                            aria-controls="utility-tools"
                        >
                            <MoreIcon/>
                            <span>ابزارها</span>
                            <ChevronDownIcon/>
                        </button>
                        {isToolsOpen && <div className="tools-panel" id="utility-tools" role="region" aria-label="ابزارهای بیشتر">
                            <div className="tools-panel-heading">
                                <strong>ابزارهای بیشتر</strong>
                                <span>تنظیم محیط کار و مدیریت سند</span>
                            </div>
                    <div className="dropdown" ref={settingsPopoverRef}>
                        <button
                            type="button"
                            className="btn btn-ghost"
                            onClick={() => setIsSettingsOpen((prev) => !prev)}
                            title="تنظیمات ظاهر و تایپوگرافی"
                            aria-expanded={isSettingsOpen}
                            aria-haspopup="dialog"
                        >
                            <SlidersIcon/>
                            <span className="btn-label">ظاهر</span>
                        </button>
                        {isSettingsOpen && (
                            <div className="settings-popover" role="dialog" aria-label="تنظیمات تایپوگرافی">
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <span>فونت متن فارسی</span>
                                    </div>
                                    <select
                                        className="settings-select"
                                        value={readerSettings.fontFamily}
                                        onChange={(e) => setReaderSettings((prev) => ({
                                            ...prev,
                                            fontFamily: e.target.value,
                                        }))}
                                    >
                                        <option value="Vazirmatn">وزیرمتن (پیش‌فرض)</option>
                                        <option value="Shabnam">شبنم</option>
                                        <option value="Samim">صمیم</option>
                                        <option value="Sahel">ساحل</option>
                                        <option value="Lalezar">لاله‌زار</option>
                                        <option value="Noto Sans Arabic">نوتو سنس (Noto Sans)</option>
                                        <option value="Noto Naskh Arabic">نوتو نسخ (Noto Naskh)</option>
                                        <option value="VazirCode">وزیر کد (کدنویسی)</option>
                                        <option value="System">فونت سیستم</option>
                                    </select>
                                </div>

                                <div className="settings-row">
                                    <div className="settings-label">
                                        <span>فونت انگلیسی</span>
                                    </div>
                                    <select
                                        className="settings-select"
                                        value={readerSettings.fontFamilyEn || 'Inter'}
                                        onChange={(e) => setReaderSettings((prev) => ({
                                            ...prev,
                                            fontFamilyEn: e.target.value,
                                        }))}
                                    >
                                        <option value="Inter">Inter (پیش‌فرض)</option>
                                        <option value="Roboto">Roboto</option>
                                        <option value="Poppins">Poppins (پوپینز)</option>
                                        <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                                        <option value="Outfit">Outfit</option>
                                        <option value="JetBrains Mono">JetBrains Mono (کد)</option>
                                        <option value="Fira Code">Fira Code (کد)</option>
                                    </select>
                                </div>

                                <div className="settings-row">
                                    <div className="settings-label">
                                        <span>فونت عربی</span>
                                    </div>
                                    <select
                                        className="settings-select"
                                        value={readerSettings.fontFamilyAr || 'Amiri'}
                                        onChange={(e) => setReaderSettings((prev) => ({
                                            ...prev,
                                            fontFamilyAr: e.target.value,
                                        }))}
                                    >
                                        <option value="Amiri">امیری - Amiri (پیش‌فرض)</option>
                                        <option value="Cairo">قاهره - Cairo</option>
                                        <option value="Scheherazade New">شهرزاد - Scheherazade</option>
                                        <option value="Almarai">المراعی - Almarai</option>
                                        <option value="Readex Pro">ریدکس پرو - Readex Pro</option>
                                    </select>
                                </div>

                                <div className="settings-row">
                                    <div className="settings-label">
                                        <span>اندازه قلم</span>
                                        <span className="settings-value">{readerSettings.fontSize}px</span>
                                    </div>
                                    <input
                                        type="range"
                                        className="settings-range"
                                        min={12}
                                        max={28}
                                        step={1}
                                        value={readerSettings.fontSize}
                                        onChange={(e) => setReaderSettings((prev) => ({
                                            ...prev,
                                            fontSize: Number(e.target.value),
                                        }))}
                                        aria-label="اندازه قلم"
                                    />
                                </div>

                                <div className="settings-row">
                                    <div className="settings-label">
                                        <span>فاصله خطوط</span>
                                        <span className="settings-value">{readerSettings.lineHeight.toFixed(1)}</span>
                                    </div>
                                    <input
                                        type="range"
                                        className="settings-range"
                                        min={1.4}
                                        max={2.8}
                                        step={0.1}
                                        value={readerSettings.lineHeight}
                                        onChange={(e) => setReaderSettings((prev) => ({
                                            ...prev,
                                            lineHeight: Number(Number(e.target.value).toFixed(1)),
                                        }))}
                                        aria-label="فاصله خطوط"
                                    />
                                </div>
                            </div>
                        )}
                    </div>



                    <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={(event) => { modalReturnFocusRef.current = event.currentTarget; setIsToolsOpen(false); setIsReportDialogOpen(true) }}
                        title="گزارش مشکل نمایش متن"
                        aria-label="گزارش مشکل نمایش متن"
                    >
                        <BugIcon/>
                        <span className="btn-label">گزارش خطا</span>
                    </button>


                    <button
                        type="button"
                        className="btn btn-theme"
                        onClick={toggleTheme}
                        title={theme === 'dark' ? 'تم روشن' : 'تم تاریک'}
                        aria-label={theme === 'dark' ? 'تغییر به تم روشن' : 'تغییر به تم تاریک'}
                    >
                        {theme === 'dark' ? <SunIcon/> : <MoonIcon/>}
                        <span>{theme === 'dark' ? 'تم روشن' : 'تم تاریک'}</span>
                    </button>
                    {!isSharedView && <div className="dropdown" ref={historyMenuRef}>
                        <button
                            type="button"
                            className="btn btn-ghost"
                            onClick={() => setIsHistoryOpen((prev) => !prev)}
                            title="تاریخچه تغییرات"
                            aria-label="تاریخچه تغییرات"
                            aria-expanded={isHistoryOpen}
                            aria-haspopup="dialog"
                        >
                            <HistoryIcon/>
                            <span className="btn-label">تاریخچه</span>
                        </button>
                        {isHistoryOpen && (
                            <div className="history-popover" role="dialog" aria-label="تاریخچه تغییرات">
                                <div className="settings-row">
                                    <div className="settings-label">
                                        <span>حداکثر نسخه</span>
                                        <span className="settings-value">{historyLimit}</span>
                                    </div>
                                    <input
                                        className="settings-input"
                                        type="number"
                                        min={1}
                                        max={MAX_HISTORY_LIMIT}
                                        value={historyLimit}
                                        onChange={(e) => handleHistoryLimitChange(e.target.value)}
                                        aria-label="حداکثر تعداد نسخه‌های تاریخچه"
                                    />
                                    <p className="history-hint">پیش‌فرض ۱۰؛ در IndexedDB مرورگر ذخیره می‌شود.</p>
                                </div>
                                {historyEntries.length === 0 ? (
                                    <p className="history-empty">هنوز نسخه‌ای ذخیره نشده است.</p>
                                ) : (
                                    <ul className="history-list">
                                        {historyEntries.map((entry) => (
                                            <li key={entry.id}>
                                                <button
                                                    type="button"
                                                    className="history-item"
                                                    onClick={() => handleRestoreHistory(entry)}
                                                >
                                                    <span className="history-item-time">
                                                        {new Date(entry.savedAt).toLocaleString('fa-IR')}
                                                    </span>
                                                    <span className="history-item-snippet">
                                                        {historySnippet(entry.text)}
                                                    </span>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                <button
                                    type="button"
                                    className="btn btn-ghost history-clear"
                                    onClick={handleClearHistory}
                                    disabled={historyEntries.length === 0}
                                >
                                    پاک کردن تاریخچه
                                </button>
                            </div>
                        )}
                    </div>}
                    {!isSharedView && <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={handleClearDocument}
                        disabled={isEmpty}
                        title="پاک کردن سند"
                        aria-label="پاک کردن سند"
                    >
                        <span className="btn-label">پاک کردن</span>
                    </button>}
                    <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => void handlePaste()}
                        title="جایگذاری از کلیپ‌بورد"
                        aria-label="جایگذاری از کلیپ‌بورد"
                    >
                        <PasteIcon/>
                        <span className="btn-label">جایگذاری</span>
                    </button>
                        </div>}
                    </div>
                </div>
            </header>

            {isSharedView ? (
                <div className="mode-toggle" role="status" aria-live="polite" style={{justifyContent: 'center'}}>
                    <span className="mode-label" style={{padding: '0.4rem 0.9rem'}}>
                        {isSharedLoading
                            ? 'در حال بارگذاری محتوای اشتراک‌گذاری‌شده…'
                            : sharedError
                                ? sharedError
                                : 'نسخه اشتراک‌گذاری‌شده (فقط خواندنی)'}
                    </span>
                </div>
            ) : (
            <div className="mode-toggle" role="tablist" aria-label="حالت نمایش">
                <button
                    type="button"
                    role="tab"
                    aria-selected={viewMode === 'preview'}
                    className={`mode-btn ${viewMode === 'preview' ? 'active' : ''}`}
                    onClick={() => setViewMode('preview')}
                >
                    <EyeIcon/>
                    <span className="mode-label">پیش‌نمایش</span>
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={viewMode === 'split'}
                    className={`mode-btn ${viewMode === 'split' ? 'active' : ''}`}
                    onClick={() => setViewMode('split')}
                >
                    <SplitIcon/>
                    <span className="mode-label">دو پنجره</span>
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={viewMode === 'raw'}
                    className={`mode-btn ${viewMode === 'raw' ? 'active' : ''}`}
                    onClick={() => setViewMode('raw')}
                >
                    <EditIcon/>
                    <span className="mode-label">ویرایش</span>
                </button>
            </div>
            )}

            <main className={`workspace mode-${isSharedView ? 'preview' : viewMode}`}>
                {!isSharedView && viewMode === 'raw' && renderInputPanel}
                {(isSharedView || viewMode === 'preview') && renderPreviewPanel}
                {!isSharedView && viewMode === 'split' && (
                    <>
                        {renderInputPanel}
                        {renderPreviewPanel}
                    </>
                )}
            </main>

            {shareDialogUrl && <div
                className="modal-backdrop"
                onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setShareDialogUrl('')
                }}
            >
                <section ref={modalRef} tabIndex={-1} className="share-dialog" role="dialog" aria-modal="true" aria-labelledby="share-dialog-title" dir="rtl">
                    <button type="button" className="dialog-close" onClick={() => setShareDialogUrl('')} aria-label="بستن پنجره اشتراک‌گذاری">×</button>
                    <div className="dialog-icon share-dialog-icon"><ShareIcon/></div>
                    <h2 id="share-dialog-title">لینک آمادهٔ اشتراک‌گذاری است</h2>
                    <p className="dialog-description">هر کسی این لینک را داشته باشد می‌تواند نسخهٔ فقط‌خواندنی متن را ببیند.</p>
                    {shareWasReused && <p className="share-reused-note" role="status">
                        این متن قبلاً اشتراک‌گذاری شده بود؛ همان لینک قبلی دوباره استفاده شد.
                    </p>}
                    <label className="share-link-label" htmlFor="share-link">لینک اشتراک‌گذاری</label>
                    <input
                        id="share-link"
                        className="share-link-input"
                        type="url"
                        value={shareDialogUrl}
                        readOnly
                        onFocus={(event) => event.currentTarget.select()}
                    />
                    <div className="share-dialog-actions">
                        <button type="button" className="btn btn-primary" onClick={() => void handleCopyShareLink()}>
                            <CopyIcon/> کپی لینک
                        </button>
                        <button type="button" className="btn btn-secondary" onClick={() => void handleNativeShare()}>
                            <ShareIcon/> اشتراک‌گذاری دستگاه
                        </button>
                    </div>
                    <div className="share-social-actions" aria-label="اشتراک در شبکه‌های اجتماعی">
                        <a href={`https://wa.me/?text=${encodeURIComponent(shareDialogUrl)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
                        <a href={`https://t.me/share/url?url=${encodeURIComponent(shareDialogUrl)}`} target="_blank" rel="noopener noreferrer">Telegram</a>
                        <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareDialogUrl)}`} target="_blank" rel="noopener noreferrer">Facebook</a>
                    </div>
                </section>
            </div>}

            {isReportDialogOpen && <div
                className="modal-backdrop"
                onMouseDown={(event) => {
                    if (event.target === event.currentTarget && !isReporting) setIsReportDialogOpen(false)
                }}
            >
                <section ref={modalRef} tabIndex={-1} className="report-dialog" role="dialog" aria-modal="true" aria-labelledby="report-dialog-title" dir="rtl">
                    <button type="button" className="dialog-close" onClick={() => !isReporting && setIsReportDialogOpen(false)} aria-label="بستن گزارش خطا">×</button>
                    <div className="dialog-icon report-dialog-icon"><BugIcon/></div>
                    <h2 id="report-dialog-title">گزارش مشکل نمایش</h2>
                    <p className="dialog-description">متن فعلی، مشخصات مرورگر و اندازهٔ صفحه همراه گزارش ذخیره می‌شوند تا مدیر بتواند مشکل را بازتولید کند. پیش از ارسال، اطلاعات حساس را از سند پاک کنید.</p>
                    <div className="report-content-preview" aria-label="متنی که همراه گزارش ارسال می‌شود">
                        <strong>متن همراه گزارش</strong>
                        <pre>{text || 'سند خالی است؛ برای گزارش محتوای خراب‌شده ابتدا متن را وارد کنید.'}</pre>
                    </div>
                    <div className="report-dialog-actions">
                        <button type="button" className="btn btn-secondary" disabled={isReporting} onClick={() => setIsReportDialogOpen(false)}>انصراف</button>
                        <button type="button" className="btn btn-primary" disabled={isReporting || !text.trim()} onClick={() => void handleSubmitBugReport()}>
                            <BugIcon/>{isReporting ? 'در حال ثبت…' : 'ثبت گزارش'}
                        </button>
                    </div>
                </section>
            </div>}

            {saveWarning && (
                <div className="save-warning" role="status" aria-live="polite">
                    {saveWarning}
                </div>
            )}
            {toast && (
                <div className="toast" role="status" aria-live="polite">
                    {toast}
                </div>
            )}
        </div>
    )
}

function SunIcon() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
             strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="5"/>
            <line x1="12" y1="1" x2="12" y2="3"/>
            <line x1="12" y1="21" x2="12" y2="23"/>
            <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/>
            <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
            <line x1="1" y1="12" x2="3" y2="12"/>
            <line x1="21" y1="12" x2="23" y2="12"/>
            <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/>
            <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
        </svg>
    )
}

function MoonIcon() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
             strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
        </svg>
    )
}

function PasteIcon() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
             strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>
            <rect x="8" y="2" width="8" height="4" rx="1" ry="1"/>
        </svg>
    )
}

function HistoryIcon() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
             strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 12a9 9 0 1 0 3-6.7"/>
            <polyline points="3 4 3 9 8 9"/>
            <polyline points="12 7 12 12 16 14"/>
        </svg>
    )
}

function MoreIcon() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
             strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="5" cy="12" r="1"/>
            <circle cx="12" cy="12" r="1"/>
            <circle cx="19" cy="12" r="1"/>
        </svg>
    )
}

function DownloadIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
             strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
        </svg>
    )
}

function ChevronDownIcon() {
    return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
             strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="6 9 12 15 18 9"/>
        </svg>
    )
}

function FileTextIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
             strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
            <line x1="16" y1="13" x2="8" y2="13"/>
            <line x1="16" y1="17" x2="8" y2="17"/>
            <polyline points="10 9 9 9 8 9"/>
        </svg>
    )
}

function CodeIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
             strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="16 18 22 12 16 6"/>
            <polyline points="8 6 2 12 8 18"/>
        </svg>
    )
}

function PdfIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
             strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <path d="M14 2v6h6"/>
            <path d="M9 15h2a1.5 1.5 0 0 0 0-3H9v6"/>
        </svg>
    )
}

function ImageIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
             strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
            <circle cx="8.5" cy="8.5" r="1.5"/>
            <polyline points="21 15 16 10 5 21"/>
        </svg>
    )
}

function EyeIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
             strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
            <circle cx="12" cy="12" r="3"/>
        </svg>
    )
}

function SplitIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
             strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
            <line x1="12" y1="3" x2="12" y2="21"/>
        </svg>
    )
}

function EditIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
             strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
        </svg>
    )
}

function DocumentIcon() {
    return (
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"
             strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
            <line x1="16" y1="13" x2="8" y2="13"/>
            <line x1="16" y1="17" x2="8" y2="17"/>
            <polyline points="10 9 9 9 8 9"/>
        </svg>
    )
}

function SlidersIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
             strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="4" y1="21" x2="4" y2="14"/>
            <line x1="4" y1="10" x2="4" y2="3"/>
            <line x1="12" y1="21" x2="12" y2="12"/>
            <line x1="12" y1="8" x2="12" y2="3"/>
            <line x1="20" y1="21" x2="20" y2="16"/>
            <line x1="20" y1="12" x2="20" y2="3"/>
            <line x1="1" y1="14" x2="7" y2="14"/>
            <line x1="9" y1="8" x2="15" y2="8"/>
            <line x1="17" y1="16" x2="23" y2="16"/>
        </svg>
    )
}

function ShareIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
             strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="18" cy="5" r="3"/>
            <circle cx="6" cy="12" r="3"/>
            <circle cx="18" cy="19" r="3"/>
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/>
            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>
        </svg>
    )
}

function CopyIcon() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="8" y="8" width="13" height="13" rx="2"/>
            <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>
        </svg>
    )
}

function BugIcon() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M8 3l2 2M16 3l-2 2M9 5h6a2 2 0 0 1 2 2v11a5 5 0 0 1-10 0V7a2 2 0 0 1 2-2Z"/>
            <path d="M3 9h4M17 9h4M3 15h4M17 15h4M10 10v1M14 10v1M10 15v1M14 15v1"/>
        </svg>
    )
}
