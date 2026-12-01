import { getActiveLocaleState, formatDateLocale, formatTimeLocale } from './localeUtils';

/**
 * Shared utilities for LabSuite Print Settings, 3-Zone Headers & Footers,
 * Color Contrast Detection, and Regex-safe Search across LabSheets, LabDocs, and LabSlides.
 */

export const DEFAULT_HEADER_FOOTER_CONFIG = {
    enabled: true,
    differentFirstPage: false,
    differentOddEven: false,
    headerMarginPt: 24,
    footerMarginPt: 24,
    pageNumberFormat: '1', // '1' | 'i' | 'I' | 'a' | 'A'
    startPageNumber: 1,
    alignWithMargins: true,
    scaleWithDoc: true,
    header: { left: '', center: '', right: '&[Title]' },
    footer: { left: '&[School] • &[Date]', center: '', right: 'Page &[Page] of &[Pages]' },
    firstPageHeader: { left: '', center: '', right: '' },
    firstPageFooter: { left: '', center: '', right: '' },
    evenPageHeader: { left: '', center: '', right: '' },
    evenPageFooter: { left: '', center: '', right: '' },
    // PowerPoint-specific options
    showDateTime: true,
    dateTimeMode: 'auto', // 'auto' | 'fixed'
    fixedDateText: '',
    showSlideNumber: true,
    showFooterOnSlides: true,
    slideFooterText: '',
    applyToHandoutsNotes: false,
    handoutHeader: '',
    handoutFooter: '',
    handoutShowDate: true,
    handoutShowPageNumber: true
};

export function createDefaultPrintSettings(appType = 'word') {
    const active = getActiveLocaleState();
    return {
        destination: 'system', // 'system' | 'pdf'
        scope: appType === 'excel' ? 'active' : 'all', // 'active' | 'workbook' | 'selection' | 'all' | 'current' | 'custom'
        customRange: '',
        pageSize: active.paperSize || 'A4', // 'A4' | 'Letter' | 'Legal'
        orientation: appType === 'word' ? 'portrait' : 'landscape',
        margins: 'normal', // 'normal' | 'narrow' | 'wide'
        scaleMode: appType === 'excel' ? 'fitCols' : 'actual', // 'actual' | 'fitCols' | 'fitPage'
        scalePercent: 100,
        includeHeaderFooter: true,
        // Excel options
        printGridlines: true,
        printRowColHeaders: false,
        repeatHeaderRow: false,
        // Word options
        printBackgrounds: true,
        printComments: false,
        // PowerPoint options
        handoutLayout: 'full', // 'full' | 'handout2' | 'handout4' | 'handout6' | 'notes'
        frameSlides: true,
        includeHiddenSlides: false,
        pureBlackWhite: false
    };
}

export function normalizeHeaderFooterConfig(raw = {}, fallbackTitle = '') {
    const base = {
        ...DEFAULT_HEADER_FOOTER_CONFIG,
        header: { ...DEFAULT_HEADER_FOOTER_CONFIG.header },
        footer: { ...DEFAULT_HEADER_FOOTER_CONFIG.footer },
        firstPageHeader: { ...DEFAULT_HEADER_FOOTER_CONFIG.firstPageHeader },
        firstPageFooter: { ...DEFAULT_HEADER_FOOTER_CONFIG.firstPageFooter },
        evenPageHeader: { ...DEFAULT_HEADER_FOOTER_CONFIG.evenPageHeader },
        evenPageFooter: { ...DEFAULT_HEADER_FOOTER_CONFIG.evenPageFooter }
    };
    if (!raw || typeof raw !== 'object') {
        if (fallbackTitle && !base.header.right) base.header.right = fallbackTitle;
        return base;
    }
    return {
        ...base,
        ...raw,
        header: { ...base.header, ...(raw.header || {}) },
        footer: { ...base.footer, ...(raw.footer || {}) },
        firstPageHeader: { ...base.firstPageHeader, ...(raw.firstPageHeader || {}) },
        firstPageFooter: { ...base.firstPageFooter, ...(raw.firstPageFooter || {}) },
        evenPageHeader: { ...base.evenPageHeader, ...(raw.evenPageHeader || {}) },
        evenPageFooter: { ...base.evenPageFooter, ...(raw.evenPageFooter || {}) }
    };
}

export function toRomanNumeral(num, uppercase = false) {
    const n = Math.max(1, Math.min(3999, Math.floor(Number(num) || 1)));
    const pairs = [
        [1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'],
        [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'],
        [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']
    ];
    let rem = n;
    let out = '';
    for (const [val, sym] of pairs) {
        while (rem >= val) {
            out += sym;
            rem -= val;
        }
    }
    return uppercase ? out.toUpperCase() : out;
}

export function formatPageNumber(num, fmt = '1') {
    const n = Math.max(1, Math.floor(Number(num) || 1));
    if (fmt === 'i') return toRomanNumeral(n, false);
    if (fmt === 'I') return toRomanNumeral(n, true);
    if (fmt === 'a' || fmt === 'A') {
        let code = '';
        let v = n;
        while (v > 0) {
            v -= 1;
            code = String.fromCharCode((fmt === 'A' ? 65 : 97) + (v % 26)) + code;
            v = Math.floor(v / 26);
        }
        return code || (fmt === 'A' ? 'A' : 'a');
    }
    return String(n);
}

export function resolveHeaderFooterToken(template = '', ctx = {}) {
    if (!template) return '';
    const now = ctx.now instanceof Date ? ctx.now : new Date();
    const pageNum = formatPageNumber(ctx.pageNumber || 1, ctx.pageNumberFormat || '1');
    const totalPages = formatPageNumber(ctx.totalPages || 1, ctx.pageNumberFormat || '1');
    const dateStr = ctx.dateText || formatDateLocale(now, { dateFormat: 'DD MMM YYYY' });
    const timeStr = formatTimeLocale(now);

    return String(template)
        .replace(/&\[Pages\]|\{totalPages\}/gi, totalPages)
        .replace(/&\[Page\]|\{page\}/gi, pageNum)
        .replace(/&\[Date\]|\{date\}/gi, dateStr)
        .replace(/&\[Time\]|\{time\}/gi, timeStr)
        .replace(/&\[Title\]|\{title\}/gi, ctx.title || 'Untitled Document')
        .replace(/&\[Sheet\]|&\[Tab\]|\{sheet\}/gi, ctx.sheetName || 'Sheet1')
        .replace(/&\[School\]|\{school\}/gi, ctx.schoolName || 'LabSuite')
        .replace(/&\[Author\]|\{author\}/gi, ctx.authorName || 'Instructor');
}

export function resolvePageHeaderFooterBands(hfConfig, pageIndex = 1, totalPages = 1, ctx = {}) {
    const cfg = normalizeHeaderFooterConfig(hfConfig);
    if (!cfg.enabled) {
        return {
            showHeader: false,
            showFooter: false,
            header: { left: '', center: '', right: '' },
            footer: { left: '', center: '', right: '' }
        };
    }

    const startOffset = Math.max(1, Number(cfg.startPageNumber) || 1) - 1;
    const displayPage = pageIndex + startOffset;
    const displayTotal = Math.max(displayPage, totalPages + startOffset);
    const isFirst = pageIndex === 1;
    const isEven = pageIndex % 2 === 0;

    let srcH = cfg.header;
    let srcF = cfg.footer;
    if (cfg.differentFirstPage && isFirst) {
        srcH = cfg.firstPageHeader;
        srcF = cfg.firstPageFooter;
    } else if (cfg.differentOddEven && isEven) {
        srcH = cfg.evenPageHeader;
        srcF = cfg.evenPageFooter;
    }

    const tokenCtx = {
        ...ctx,
        pageNumber: displayPage,
        totalPages: displayTotal,
        pageNumberFormat: cfg.pageNumberFormat || '1'
    };

    const header = {
        left: resolveHeaderFooterToken(srcH?.left || '', tokenCtx),
        center: resolveHeaderFooterToken(srcH?.center || '', tokenCtx),
        right: resolveHeaderFooterToken(srcH?.right || '', tokenCtx)
    };
    const footer = {
        left: resolveHeaderFooterToken(srcF?.left || '', tokenCtx),
        center: resolveHeaderFooterToken(srcF?.center || '', tokenCtx),
        right: resolveHeaderFooterToken(srcF?.right || '', tokenCtx)
    };

    const showHeader = Boolean(header.left || header.center || header.right);
    const showFooter = Boolean(footer.left || footer.center || footer.right);

    return { showHeader, showFooter, header, footer };
}

export function isLightHexColor(color) {
    if (!color || typeof color !== 'string') return false;
    let clean = color.trim();
    if (!clean.startsWith('#')) {
        const lower = clean.toLowerCase();
        return lower === 'white' || lower === 'ivory' || lower === 'snow' || lower === 'lightyellow';
    }
    clean = clean.slice(1);
    if (clean.length === 3) {
        clean = clean.split('').map((c) => c + c).join('');
    }
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.62;
}

export function withHexAlpha(color, alpha = 0.25) {
    if (!color || typeof color !== 'string') return `rgba(100, 116, 139, ${alpha})`;
    let clean = color.trim().replace(/^#/, '');
    if (clean.length === 3) {
        clean = clean.split('').map((c) => c + c).join('');
    }
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return `rgba(100, 116, 139, ${alpha})`;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function escapeRegExp(value = '') {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function parsePageRange(rangeStr = '', totalPages = 1) {
    const clean = String(rangeStr || '').trim();
    if (!clean) {
        return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = new Set();
    for (const part of clean.split(',')) {
        const p = part.trim();
        if (!p) continue;
        const dash = p.match(/^(\d+)\s*-\s*(\d+)$/);
        if (dash) {
            const start = Math.max(1, Math.min(totalPages, parseInt(dash[1], 10)));
            const end = Math.max(1, Math.min(totalPages, parseInt(dash[2], 10)));
            for (let k = Math.min(start, end); k <= Math.max(start, end); k++) {
                pages.add(k);
            }
        } else if (/^\d+$/.test(p)) {
            const single = parseInt(p, 10);
            if (single >= 1 && single <= totalPages) pages.add(single);
        }
    }
    return pages.size > 0
        ? Array.from(pages).sort((a, b) => a - b)
        : Array.from({ length: totalPages }, (_, i) => i + 1);
}
