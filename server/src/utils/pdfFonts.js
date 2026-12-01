const fs = require('fs');

const UNICODE_REGULAR_CANDIDATES = [
    process.env.PDF_UNICODE_FONT_PATH,
    '/System/Library/Fonts/Supplemental/Arial Unicode.ttf',
    '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/truetype/freefont/FreeSans.ttf'
].filter(Boolean);

const UNICODE_BOLD_CANDIDATES = [
    process.env.PDF_UNICODE_BOLD_FONT_PATH,
    '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf'
].filter(Boolean);

let cachedRegularPath = undefined;
let cachedBoldPath = undefined;

function findFirstExistingPath(candidates, fallback = null) {
    for (const p of candidates) {
        try {
            if (p && fs.existsSync(p)) return p;
        } catch {
            // ignore
        }
    }
    return fallback;
}

function getUnicodeFontPaths() {
    if (cachedRegularPath === undefined) {
        cachedRegularPath = findFirstExistingPath(UNICODE_REGULAR_CANDIDATES, null);
    }
    if (cachedBoldPath === undefined) {
        cachedBoldPath = findFirstExistingPath(UNICODE_BOLD_CANDIDATES, cachedRegularPath);
    }
    return {
        regularPath: cachedRegularPath,
        boldPath: cachedBoldPath || cachedRegularPath
    };
}

function containsNonLatin1(text) {
    if (!text) return false;
    return /[^\x00-\xFF]/.test(String(text));
}

/**
 * Registers Unicode-capable TTF fonts on a PDFKit instance when text contains non-Latin-1 glyphs
 * (Devanagari, Bengali, Tamil, Telugu, Gujarati, Gurmukhi, Urdu, symbols like ₹, etc.).
 */
function resolvePdfFontSet(doc, textSample = '') {
    const needsUnicode = containsNonLatin1(textSample);
    const { regularPath, boldPath } = getUnicodeFontPaths();

    if (needsUnicode && regularPath && doc && typeof doc.registerFont === 'function') {
        try {
            doc.registerFont('LabUnicode', regularPath);
            doc.registerFont('LabUnicodeBold', boldPath || regularPath);
            return {
                regular: 'LabUnicode',
                bold: 'LabUnicodeBold',
                oblique: 'LabUnicode'
            };
        } catch {
            // Fall through to standard core PDF fonts if TTF registration fails
        }
    }

    return {
        regular: 'Helvetica',
        bold: 'Helvetica-Bold',
        oblique: 'Helvetica-Oblique'
    };
}

function formatLocalizedDateTime(dateInput = new Date(), localeCtx = {}) {
    const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (isNaN(dt.getTime())) return '';
    const loc = localeCtx.locale || 'en-IN';
    const tz = localeCtx.timezone || 'Asia/Kolkata';
    try {
        return {
            date: new Intl.DateTimeFormat(loc, { day: '2-digit', month: 'short', year: 'numeric', timeZone: tz }).format(dt),
            time: new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(dt)
        };
    } catch {
        return {
            date: dt.toLocaleDateString(),
            time: dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
    }
}

module.exports = {
    getUnicodeFontPaths,
    containsNonLatin1,
    resolvePdfFontSet,
    formatLocalizedDateTime
};
