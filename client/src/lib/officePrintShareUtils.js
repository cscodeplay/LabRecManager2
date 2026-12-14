import { getActiveLocaleState, formatDateLocale, formatTimeLocale } from './localeUtils';

/**
 * Shared utilities for LabSuite Print Settings, 3-Zone Headers & Footers,
 * Color Contrast Detection, and Regex-safe Search across LabSheets, LabDocs, and LabSlides.
 */

export const DEFAULT_HEADER_FOOTER_CONFIG = {
    enabled: true,
    differentFirstPage: false,
    differentOddEven: false,
    applyToAllSheets: true,
    headerMarginPt: 24,
    footerMarginPt: 24,
    pageNumberFormat: '1', // '1' | 'i' | 'I' | 'a' | 'A'
    startPageNumber: 1,
    dateFormat: 'DD MMM YYYY', // 'locale' | 'DD MMM YYYY' | 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD'
    timeFormat: '12h', // '12h' | '24h'
    alignWithMargins: true,
    scaleWithDoc: true,
    logoUrl: '',
    logoHeightPt: 18,
    folderPath: '',
    fileName: '',
    style: {
        fontFamily: 'system-ui, sans-serif',
        fontSizePt: 9,
        bold: false,
        italic: false,
        underline: false,
        color: '#475569'
    },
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

export const PAPER_DIMENSIONS_MM = {
    A4: { widthMm: 210, heightMm: 297, label: 'A4 (210 × 297 mm)' },
    Letter: { widthMm: 215.9, heightMm: 279.4, label: 'US Letter (8.5 × 11 in)' },
    Legal: { widthMm: 215.9, heightMm: 355.6, label: 'US Legal (8.5 × 14 in)' }
};

export const MARGIN_PRESETS_MM = {
    normal: { topMm: 19, bottomMm: 19, leftMm: 18, rightMm: 18, headerMm: 8, footerMm: 8, label: 'Normal' },
    narrow: { topMm: 12, bottomMm: 12, leftMm: 10, rightMm: 10, headerMm: 5, footerMm: 5, label: 'Narrow' },
    wide: { topMm: 25, bottomMm: 25, leftMm: 25, rightMm: 25, headerMm: 10, footerMm: 10, label: 'Wide' }
};

export const MM_TO_PX = 96 / 25.4;

export const EXCEL_HF_PRESETS = [
    {
        id: 'none',
        label: '(none)',
        header: { left: '', center: '', right: '' },
        footer: { left: '', center: '', right: '' }
    },
    {
        id: 'page_1',
        label: 'Page 1',
        header: { left: '', center: '', right: '' },
        footer: { left: '', center: 'Page &[Page]', right: '' }
    },
    {
        id: 'page_of_pages',
        label: 'Page 1 of ?',
        header: { left: '', center: '&[Sheet]', right: '' },
        footer: { left: '', center: 'Page &[Page] of &[Pages]', right: '' }
    },
    {
        id: 'sheet_title_date',
        label: 'Workbook, Sheet, Page 1 of ?',
        header: { left: '&[File]', center: '&[Sheet]', right: '&[Date]' },
        footer: { left: '&[School]', center: '', right: 'Page &[Page] of &[Pages]' }
    },
    {
        id: 'confidential_date_page',
        label: 'Confidential, Date, Page 1',
        header: { left: '&[Title]', center: '', right: '&[Sheet]' },
        footer: { left: 'Confidential', center: '&[Date]', right: 'Page &[Page]' }
    },
    {
        id: 'classic_academic',
        label: 'Academic Standard',
        header: { left: '&[School]', center: '', right: '&[Title]' },
        footer: { left: 'Prepared by &[Author] • &[Date]', center: '', right: 'Page &[Page] of &[Pages]' }
    },
    {
        id: 'exam',
        label: 'Exam / Practical Sheet',
        header: { left: '&[School] Practical Exam', center: '&[Sheet]', right: 'Max Marks: ___' },
        footer: { left: 'Confidential — Instructor Copy', center: '&[Date]', right: 'Page &[Page] of &[Pages]' }
    },
    {
        id: 'letterhead',
        label: 'Official School Crest & Letterhead',
        header: { left: '&[Logo]', center: '&[School]', right: '&[Date]' },
        footer: { left: '&[Path]&[File]', center: '&[Sheet]', right: 'Page &[Page] of &[Pages]' }
    }
];

export function createDefaultPrintSettings(appType = 'word') {
    const active = getActiveLocaleState();
    const paperSize = active.paperSize || 'A4';
    return {
        destination: 'system', // 'system' | 'pdf'
        scope: appType === 'excel' ? 'active' : 'all', // 'active' | 'workbook' | 'selection' | 'print_area' | 'all' | 'current' | 'custom'
        customRange: '',
        printArea: '',
        pageSize: paperSize, // 'A4' | 'Letter' | 'Legal'
        orientation: appType === 'word' ? 'portrait' : 'landscape',
        margins: 'normal', // 'normal' | 'narrow' | 'wide' | 'custom'
        customMargins: { ...MARGIN_PRESETS_MM.normal },
        viewMode: 'normal', // 'normal' | 'page_layout' | 'page_break'
        showRulers: true,
        showMarginsOverlay: true,
        rulerUnit: paperSize === 'Letter' || paperSize === 'Legal' ? 'in' : 'cm',
        scaleMode: 'actual', // 'actual' | 'fitCols' | 'fitRows' | 'fitPage' | 'custom'
        scaleExplicit: false,
        scalePercent: 100,
        fitPagesWide: 1,
        fitPagesTall: 0,
        pageOrder: 'downThenOver', // 'downThenOver' | 'overThenDown'
        centerHorizontally: false,
        centerVertically: false,
        includeHeaderFooter: true,
        // Excel options
        showGridlines: true,
        showHeaders: false,
        printGridlines: true,
        printRowColHeaders: false,
        repeatHeaderRow: false,
        repeatRowsCount: 0,
        repeatColsCount: 0,
        blackAndWhite: false,
        cellErrorsMode: 'displayed', // 'displayed' | 'blank' | 'dash' | 'na'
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

export function resolveEffectiveMarginsMm(printSettings = {}) {
    const presetName = printSettings?.margins || 'normal';
    const preset = MARGIN_PRESETS_MM[presetName] || MARGIN_PRESETS_MM.normal;
    if (presetName === 'custom' && printSettings?.customMargins) {
        const cm = printSettings.customMargins;
        return {
            topMm: Math.max(4, Math.min(70, Number(cm.topMm ?? preset.topMm) || 19)),
            bottomMm: Math.max(4, Math.min(70, Number(cm.bottomMm ?? preset.bottomMm) || 19)),
            leftMm: Math.max(4, Math.min(70, Number(cm.leftMm ?? preset.leftMm) || 18)),
            rightMm: Math.max(4, Math.min(70, Number(cm.rightMm ?? preset.rightMm) || 18)),
            headerMm: Math.max(2, Math.min(40, Number(cm.headerMm ?? preset.headerMm) || 8)),
            footerMm: Math.max(2, Math.min(40, Number(cm.footerMm ?? preset.footerMm) || 8))
        };
    }
    return {
        topMm: preset.topMm,
        bottomMm: preset.bottomMm,
        leftMm: preset.leftMm,
        rightMm: preset.rightMm,
        headerMm: preset.headerMm,
        footerMm: preset.footerMm
    };
}

export function getPaperDimensionsPx(paperSize = 'A4', orientation = 'landscape') {
    const spec = PAPER_DIMENSIONS_MM[paperSize] || PAPER_DIMENSIONS_MM.A4;
    const isLandscape = orientation === 'landscape';
    const widthMm = isLandscape ? spec.heightMm : spec.widthMm;
    const heightMm = isLandscape ? spec.widthMm : spec.heightMm;
    return {
        widthMm,
        heightMm,
        widthPx: Math.round(widthMm * MM_TO_PX),
        heightPx: Math.round(heightMm * MM_TO_PX)
    };
}

export function normalizeHeaderFooterConfig(raw = {}, fallbackTitle = '') {
    const base = {
        ...DEFAULT_HEADER_FOOTER_CONFIG,
        style: { ...DEFAULT_HEADER_FOOTER_CONFIG.style },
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

    // Migrate legacy flat keys (headerLeft/headerCenter/headerRight/footerLeft) and server aliases (firstHeader/evenHeader)
    const legacyHeader = (raw.headerLeft || raw.headerCenter || raw.headerRight)
        ? {
            left: raw.headerLeft ?? '',
            center: raw.headerCenter ?? '',
            right: raw.headerRight ?? ''
        }
        : null;
    const legacyFooter = (raw.footerLeft || raw.footerCenter || raw.footerRight)
        ? {
            left: raw.footerLeft ?? '',
            center: raw.footerCenter ?? '',
            right: raw.footerRight ?? ''
        }
        : null;

    const firstH = { ...base.firstPageHeader, ...(raw.firstPageHeader || raw.firstHeader || {}) };
    const firstF = { ...base.firstPageFooter, ...(raw.firstPageFooter || raw.firstFooter || {}) };
    const evenH = { ...base.evenPageHeader, ...(raw.evenPageHeader || raw.evenHeader || {}) };
    const evenF = { ...base.evenPageFooter, ...(raw.evenPageFooter || raw.evenFooter || {}) };

    return {
        ...base,
        ...raw,
        style: { ...base.style, ...(raw.style || {}) },
        header: { ...base.header, ...(legacyHeader || {}), ...(raw.header || {}) },
        footer: { ...base.footer, ...(legacyFooter || {}), ...(raw.footer || {}) },
        firstPageHeader: firstH,
        firstPageFooter: firstF,
        evenPageHeader: evenH,
        evenPageFooter: evenF,
        // Keep server-compatible aliases synchronized
        firstHeader: firstH,
        firstFooter: firstF,
        evenHeader: evenH,
        evenFooter: evenF
    };
}

export function getEffectiveSheetHeaderFooter(tab = null, activeSheet = null) {
    if (activeSheet?.headerFooter && (activeSheet.headerFooter.applyToAllSheets === false || tab?.headerFooter?.applyToAllSheets === false)) {
        return normalizeHeaderFooterConfig(activeSheet.headerFooter, tab?.title || activeSheet?.name || 'Sheet');
    }
    return normalizeHeaderFooterConfig(tab?.headerFooter || null, tab?.title || 'Workbook');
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

export function formatCustomHeaderDate(now = new Date(), dateFormat = 'DD MMM YYYY') {
    if (!dateFormat || dateFormat === 'locale') {
        return formatDateLocale(now, { dateFormat: 'DD MMM YYYY' });
    }
    const pad = (n) => String(n).padStart(2, '0');
    const dd = pad(now.getDate());
    const mm = pad(now.getMonth() + 1);
    const yyyy = String(now.getFullYear());
    if (dateFormat === 'DD/MM/YYYY') return `${dd}/${mm}/${yyyy}`;
    if (dateFormat === 'MM/DD/YYYY') return `${mm}/${dd}/${yyyy}`;
    if (dateFormat === 'YYYY-MM-DD') return `${yyyy}-${mm}-${dd}`;
    return formatDateLocale(now, { dateFormat: 'DD MMM YYYY' });
}

export function formatCustomHeaderTime(now = new Date(), timeFormat = '12h') {
    try {
        if (timeFormat === '24h') {
            return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
        }
        return formatTimeLocale(now);
    } catch {
        return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
}

export function resolveHeaderFooterToken(template = '', ctx = {}) {
    if (!template) return '';
    const now = ctx.now instanceof Date ? ctx.now : new Date();
    const basePageNum = Number(ctx.pageNumber) || 1;
    const totalPagesNum = Number(ctx.totalPages) || 1;
    const fmt = ctx.pageNumberFormat || '1';
    const pageNum = formatPageNumber(basePageNum, fmt);
    const totalPages = formatPageNumber(totalPagesNum, fmt);
    const dateStr = ctx.dateText || formatCustomHeaderDate(now, ctx.dateFormat);
    const timeStr = formatCustomHeaderTime(now, ctx.timeFormat);
    const titleStr = ctx.fileName || ctx.title || 'Untitled Document';
    const rawPath = ctx.folderPath ? `${String(ctx.folderPath).replace(/\/+$/, '')}/` : 'Office Cloud/';

    return String(template)
        .replace(/&\[Page\]\s*([+\-])\s*(\d+)/gi, (_, op, num) => {
            const delta = parseInt(num, 10) || 0;
            const adjusted = op === '+' ? basePageNum + delta : Math.max(1, basePageNum - delta);
            return formatPageNumber(adjusted, fmt);
        })
        .replace(/&\[Pages\]|\{totalPages\}/gi, totalPages)
        .replace(/&\[Page\]|\{page\}/gi, pageNum)
        .replace(/&\[Date\]|\{date\}/gi, dateStr)
        .replace(/&\[Time\]|\{time\}/gi, timeStr)
        .replace(/&\[File\]/gi, titleStr)
        .replace(/&\[Path\]/gi, rawPath)
        .replace(/&\[Title\]|\{title\}/gi, ctx.title || titleStr)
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
        pageNumberFormat: cfg.pageNumberFormat || '1',
        dateFormat: cfg.dateFormat,
        timeFormat: cfg.timeFormat,
        fileName: cfg.fileName || ctx.fileName,
        folderPath: cfg.folderPath || ctx.folderPath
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

    return { showHeader, showFooter, header, footer, style: cfg.style };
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

function sheetColLetterLocal(idx) {
    let s = '';
    let n = idx;
    while (n >= 0) {
        s = String.fromCharCode((n % 26) + 65) + s;
        n = Math.floor(n / 26) - 1;
    }
    return s;
}

function parseSheetRangeRefLocal(rangeStr = '') {
    const clean = String(rangeStr || '').trim().toUpperCase().replace(/\$/g, '');
    if (!clean) return null;
    const parts = clean.includes('!') ? clean.split('!').pop() : clean;
    const m = /^([A-Z]+)([0-9]+)(?::([A-Z]+)([0-9]+))?$/.exec(parts || '');
    if (!m) return null;
    const colToIdx = (c) => c.split('').reduce((acc, ch) => acc * 26 + (ch.charCodeAt(0) - 64), 0) - 1;
    const c1 = colToIdx(m[1]);
    const r1 = parseInt(m[2], 10);
    const c2 = colToIdx(m[3] || m[1]);
    const r2 = parseInt(m[4] || m[2], 10);
    return {
        minC: Math.max(0, Math.min(c1, c2)),
        maxC: Math.max(0, Math.max(c1, c2)),
        minR: Math.max(1, Math.min(r1, r2)),
        maxR: Math.max(1, Math.max(r1, r2))
    };
}

/**
 * Deterministic spreadsheet print pagination engine shared across
 * Page Layout View, Page Break Preview, and Print Margins Preview.
 */
export function computeSheetPrintPages(sheet = {}, printSettings = {}, options = {}) {
    const cells = sheet?.cells || {};
    const paper = getPaperDimensionsPx(printSettings?.pageSize || 'A4', printSettings?.orientation || 'landscape');
    const marginsMm = resolveEffectiveMarginsMm(printSettings);
    const topPadPx = Math.round(marginsMm.topMm * MM_TO_PX);
    const bottomPadPx = Math.round(marginsMm.bottomMm * MM_TO_PX);
    const leftPadPx = Math.round(marginsMm.leftMm * MM_TO_PX);
    const rightPadPx = Math.round(marginsMm.rightMm * MM_TO_PX);
    const innerWidthPx = Math.max(200, paper.widthPx - leftPadPx - rightPadPx);
    const innerHeightPx = Math.max(200, paper.heightPx - topPadPx - bottomPadPx);

    const hiddenCols = new Set(Array.isArray(sheet?.hiddenCols) ? sheet.hiddenCols.map(Number) : []);
    const hiddenRows = new Set(Array.isArray(sheet?.hiddenRows) ? sheet.hiddenRows.map(Number) : []);
    const defaultColW = Number(options.defaultColW) || 96;
    const defaultRowH = Number(options.defaultRowH) || 26;
    const getColW = (cIdx) => Math.max(36, Number(sheet?.colWidths?.[sheetColLetterLocal(cIdx)]) || defaultColW);
    const getRowH = (rNum) => Math.max(18, Number(sheet?.rowHeights?.[rNum]) || defaultRowH);

    // Resolve bounds: explicit selection, Print Area, or used sheet cells (minimum F12 so empty sheets render cleanly)
    let bounds = null;
    if ((printSettings?.scope === 'selection' || printSettings?.scope === 'selected') && options.selectionRange) {
        const s = typeof options.selectionRange === 'string'
            ? options.selectionRange
            : (options.selectionRange.start && options.selectionRange.end
                ? `${options.selectionRange.start}:${options.selectionRange.end}`
                : options.selectionRange.start);
        bounds = parseSheetRangeRefLocal(s);
    } else if (printSettings?.printArea || sheet?.printArea) {
        bounds = parseSheetRangeRefLocal(printSettings?.printArea || sheet?.printArea);
    }

    if (!bounds) {
        let minC = 0;
        let maxC = 0;
        let minR = 1;
        let maxR = 1;
        let hasAny = false;
        Object.keys(cells).forEach((ref) => {
            const p = parseSheetRangeRefLocal(ref);
            if (!p) return;
            const c = cells[ref];
            const populated = c && (
                (c.val !== undefined && c.val !== null && c.val !== '') ||
                c.formula || c.bg || (c.colSpan > 1) || (c.rowSpan > 1)
            );
            if (!populated) return;
            const cEnd = p.maxC + Math.max(0, (Number(c.colSpan) || 1) - 1);
            const rEnd = p.maxR + Math.max(0, (Number(c.rowSpan) || 1) - 1);
            if (!hasAny) {
                minC = 0;
                minR = 1;
                maxC = cEnd;
                maxR = rEnd;
                hasAny = true;
            } else {
                maxC = Math.max(maxC, cEnd);
                maxR = Math.max(maxR, rEnd);
            }
        });
        bounds = {
            minC,
            maxC: Math.max(Number(options.minCols) || 5, maxC),
            minR,
            maxR: Math.max(Number(options.minRows) || 12, maxR)
        };
    }

    const visibleCols = [];
    for (let c = bounds.minC; c <= bounds.maxC; c++) {
        if (!hiddenCols.has(c)) visibleCols.push(c);
    }
    const visibleRows = [];
    for (let r = bounds.minR; r <= bounds.maxR; r++) {
        if (!hiddenRows.has(r)) visibleRows.push(r);
    }
    if (visibleCols.length === 0) visibleCols.push(0);
    if (visibleRows.length === 0) visibleRows.push(1);

    const repeatRowsCount = Math.max(0, Number(printSettings?.repeatRowsCount ?? (printSettings?.repeatHeaderRow ? 1 : 0)) || 0);
    const repeatColsCount = Math.max(0, Number(printSettings?.repeatColsCount) || 0);
    const repeatCols = repeatColsCount > 0 ? visibleCols.slice(0, Math.min(repeatColsCount, visibleCols.length - 1)) : [];
    const repeatRows = repeatRowsCount > 0 ? visibleRows.slice(0, Math.min(repeatRowsCount, visibleRows.length - 1)) : [];

    const totalGridW = visibleCols.reduce((acc, c) => acc + getColW(c), 0) + (printSettings?.printRowColHeaders ? 34 : 0);
    const totalGridH = visibleRows.reduce((acc, r) => acc + getRowH(r), 0) + (printSettings?.printRowColHeaders ? 22 : 0);

    // Determine effective scale (default to 100% actual unless explicitly chosen so page breaks never rescale sheets implicitly)
    const rawScaleMode = printSettings?.scaleMode || 'actual';
    const scaleMode = (rawScaleMode === 'fitCols' && !printSettings?.scaleExplicit) ? 'actual' : rawScaleMode;
    let effectiveScale = 1;
    if (scaleMode === 'fitCols') {
        effectiveScale = Math.min(1, innerWidthPx / Math.max(1, totalGridW));
    } else if (scaleMode === 'fitRows') {
        effectiveScale = Math.min(1, innerHeightPx / Math.max(1, totalGridH));
    } else if (scaleMode === 'fitPage') {
        effectiveScale = Math.min(1, innerWidthPx / Math.max(1, totalGridW), innerHeightPx / Math.max(1, totalGridH));
    } else if (scaleMode === 'custom') {
        effectiveScale = Math.max(0.1, Math.min(4, (Number(printSettings?.scalePercent) || 100) / 100));
    }

    const capW = innerWidthPx / effectiveScale;
    const capH = innerHeightPx / effectiveScale;
    const manualCols = new Set((sheet?.pageBreaks?.cols || []).map(Number).filter((c) => c > bounds.minC && c <= bounds.maxC));
    const manualRows = new Set((sheet?.pageBreaks?.rows || []).map(Number).filter((r) => r > bounds.minR && r <= bounds.maxR));

    // Split columns into horizontal page slices
    const colChunks = [];
    const autoColBreaks = [];
    const repeatColW = repeatCols.reduce((acc, c) => acc + getColW(c), 0) + (printSettings?.printRowColHeaders ? 34 : 0);
    let curCols = [];
    let curW = printSettings?.printRowColHeaders ? 34 : 0;

    for (let i = 0; i < visibleCols.length; i++) {
        const cIdx = visibleCols[i];
        const w = getColW(cIdx);
        const isManualStart = manualCols.has(cIdx) && curCols.length > 0;
        const overflows = scaleMode !== 'fitCols' && scaleMode !== 'fitPage' && curCols.length > 0 && (curW + w > capW);

        if (isManualStart || overflows) {
            colChunks.push({ colIndices: curCols, isFirstChunk: colChunks.length === 0 });
            if (!isManualStart) autoColBreaks.push(cIdx);
            const includeRepeat = repeatCols.filter((rc) => rc < cIdx);
            curCols = [cIdx];
            curW = (includeRepeat.length > 0 ? repeatColW : (printSettings?.printRowColHeaders ? 34 : 0)) + w;
        } else {
            curCols.push(cIdx);
            curW += w;
        }
    }
    if (curCols.length > 0) colChunks.push({ colIndices: curCols, isFirstChunk: colChunks.length === 0 });

    // Split rows into vertical page slices
    const rowChunks = [];
    const autoRowBreaks = [];
    const repeatRowH = repeatRows.reduce((acc, r) => acc + getRowH(r), 0) + (printSettings?.printRowColHeaders ? 22 : 0);
    let curRows = [];
    let curH = printSettings?.printRowColHeaders ? 22 : 0;

    for (let i = 0; i < visibleRows.length; i++) {
        const rNum = visibleRows[i];
        const h = getRowH(rNum);
        const isManualStart = manualRows.has(rNum) && curRows.length > 0;
        const overflows = scaleMode !== 'fitRows' && scaleMode !== 'fitPage' && curRows.length > 0 && (curH + h > capH);

        if (isManualStart || overflows) {
            rowChunks.push({ rowNumbers: curRows, isFirstChunk: rowChunks.length === 0 });
            if (!isManualStart) autoRowBreaks.push(rNum);
            const includeRepeat = repeatRows.filter((rr) => rr < rNum);
            curRows = [rNum];
            curH = (includeRepeat.length > 0 ? repeatRowH : (printSettings?.printRowColHeaders ? 22 : 0)) + h;
        } else {
            curRows.push(rNum);
            curH += h;
        }
    }
    if (curRows.length > 0) rowChunks.push({ rowNumbers: curRows, isFirstChunk: rowChunks.length === 0 });

    // Order pages (Down, then over OR Over, then down)
    const rawGrid = [];
    const pageOrder = printSettings?.pageOrder || 'downThenOver';
    if (pageOrder === 'overThenDown') {
        for (let r = 0; r < rowChunks.length; r++) {
            for (let c = 0; c < colChunks.length; c++) {
                rawGrid.push({ rowGridIndex: r, colGridIndex: c, rowChunk: rowChunks[r], colChunk: colChunks[c] });
            }
        }
    } else {
        for (let c = 0; c < colChunks.length; c++) {
            for (let r = 0; r < rowChunks.length; r++) {
                rawGrid.push({ rowGridIndex: r, colGridIndex: c, rowChunk: rowChunks[r], colChunk: colChunks[c] });
            }
        }
    }

    const totalPages = rawGrid.length;
    const pages = rawGrid.map((tile, idx) => {
        const rSlice = tile.rowChunk.rowNumbers;
        const cSlice = tile.colChunk.colIndices;
        const activeRepeatCols = tile.colChunk.isFirstChunk ? [] : repeatCols.filter((rc) => rc < cSlice[0]);
        const activeRepeatRows = tile.rowChunk.isFirstChunk ? [] : repeatRows.filter((rr) => rr < rSlice[0]);
        return {
            pageNumber: idx + 1,
            totalPages,
            rowGridIndex: tile.rowGridIndex,
            colGridIndex: tile.colGridIndex,
            colIndices: [...activeRepeatCols, ...cSlice],
            rowNumbers: [...activeRepeatRows, ...rSlice],
            repeatCols: activeRepeatCols,
            repeatRows: activeRepeatRows,
            colStart: cSlice[0],
            colEnd: cSlice[cSlice.length - 1],
            rowStart: rSlice[0],
            rowEnd: rSlice[rSlice.length - 1],
            effectiveScale,
            paperWidthPx: paper.widthPx,
            paperHeightPx: paper.heightPx,
            innerWidthPx,
            innerHeightPx,
            marginsMm
        };
    });

    return {
        pages,
        totalPages,
        colChunks,
        rowChunks,
        usedBounds: bounds,
        visibleCols,
        visibleRows,
        autoColBreaks,
        autoRowBreaks,
        manualColBreaks: Array.from(manualCols).sort((a, b) => a - b),
        manualRowBreaks: Array.from(manualRows).sort((a, b) => a - b),
        effectiveScale,
        paper,
        marginsMm
    };
}
