const SUPPORTED_LANG_SET = new Set([
    'en', 'hi', 'bn', 'te', 'mr', 'ta', 'gu', 'kn',
    'ml', 'or', 'pa', 'as', 'sa', 'ur', 'ne', 'fr', 'es'
]);

function normalizeLangCode(raw = '') {
    if (!raw || typeof raw !== 'string') return 'en';
    const first = raw.split(',')[0].trim();
    const base = first.split('-')[0].toLowerCase();
    return SUPPORTED_LANG_SET.has(base) ? base : 'en';
}

function normalizeBcp47Locale(raw = '', fallback = 'en-IN') {
    if (!raw || typeof raw !== 'string') return fallback;
    const clean = raw.split(',')[0].trim();
    return /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(clean) ? clean : fallback;
}

/**
 * Extracts active language, regional BCP-47 locale, timezone, currency, dateFormat & paperSize
 * from request headers with safe Indian/institutional defaults.
 */
function localeMiddleware(req, _res, next) {
    const rawLang = req.headers['accept-language'] || req.query?.lang || 'en';
    const language = normalizeLangCode(rawLang);
    const defaultLocale = language === 'hi' ? 'hi-IN' : language === 'fr' ? 'fr-FR' : language === 'es' ? 'es-ES' : 'en-IN';
    const locale = normalizeBcp47Locale(req.headers['x-locale'] || req.query?.locale || defaultLocale, defaultLocale);
    const timezone = typeof req.headers['x-timezone'] === 'string' && req.headers['x-timezone'].trim()
        ? req.headers['x-timezone'].trim()
        : 'Asia/Kolkata';
    const currency = typeof req.headers['x-currency'] === 'string' && /^[A-Z]{3}$/i.test(req.headers['x-currency'].trim())
        ? req.headers['x-currency'].trim().toUpperCase()
        : 'INR';

    req.localeContext = {
        language,
        locale,
        timezone,
        currency,
        paperSize: locale === 'en-US' ? 'Letter' : 'A4'
    };
    next();
}

function formatServerDate(date = new Date(), ctx = {}) {
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return '';
    try {
        return new Intl.DateTimeFormat(ctx.locale || 'en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            timeZone: ctx.timezone || 'Asia/Kolkata'
        }).format(d);
    } catch {
        return d.toISOString().slice(0, 10);
    }
}

function formatServerTime(date = new Date(), ctx = {}) {
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return '';
    try {
        return new Intl.DateTimeFormat(ctx.locale || 'en-IN', {
            hour: 'numeric',
            minute: '2-digit',
            hour12: ctx.timeFormat !== '24h',
            timeZone: ctx.timezone || 'Asia/Kolkata'
        }).format(d);
    } catch {
        return d.toISOString().slice(11, 16);
    }
}

module.exports = {
    localeMiddleware,
    normalizeLangCode,
    normalizeBcp47Locale,
    formatServerDate,
    formatServerTime
};
