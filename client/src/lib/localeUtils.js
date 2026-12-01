/**
 * Centralized Locale, Date/Time, Timezone, Number, Currency & Speech Formatting Utilities.
 * Works safely in SSR, Vite/Node tests, and Browser with automatic Zustand/localStorage fallback.
 */

export const DEFAULT_LOCALE_SETTINGS = {
    language: 'en',
    locale: 'en-IN',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    dateFormat: 'auto', // 'auto' | 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD' | 'DD MMM YYYY'
    timeFormat: '12h', // '12h' | '24h'
    numberSystem: 'en-IN', // 'en-IN' (lakhs/crores) | 'en-US' | 'en-GB' | 'de-DE' | 'fr-FR'
    paperSize: 'A4', // 'A4' | 'Letter'
    firstDayOfWeek: 1 // 0 = Sunday, 1 = Monday
};

export const CURRENCY_CATALOG = {
    INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee (INR)', decimals: 2, defaultLocale: 'en-IN' },
    USD: { code: 'USD', symbol: '$', name: 'US Dollar (USD)', decimals: 2, defaultLocale: 'en-US' },
    EUR: { code: 'EUR', symbol: '€', name: 'Euro (EUR)', decimals: 2, defaultLocale: 'fr-FR' },
    GBP: { code: 'GBP', symbol: '£', name: 'British Pound (GBP)', decimals: 2, defaultLocale: 'en-GB' },
    AED: { code: 'AED', symbol: 'AED', name: 'UAE Dirham (AED)', decimals: 2, defaultLocale: 'en-AE' },
    JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen (JPY)', decimals: 0, defaultLocale: 'ja-JP' },
    CAD: { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar (CAD)', decimals: 2, defaultLocale: 'en-CA' },
    AUD: { code: 'AUD', symbol: 'A$', name: 'Australian Dollar (AUD)', decimals: 2, defaultLocale: 'en-AU' },
    SGD: { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar (SGD)', decimals: 2, defaultLocale: 'en-SG' }
};

export const LOCALE_PRESETS = [
    {
        locale: 'en-IN',
        label: 'India (English / Regional)',
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        dateFormat: 'DD/MM/YYYY',
        timeFormat: '12h',
        numberSystem: 'en-IN',
        paperSize: 'A4',
        firstDayOfWeek: 1
    },
    {
        locale: 'hi-IN',
        label: 'India (हिन्दी)',
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        dateFormat: 'DD/MM/YYYY',
        timeFormat: '12h',
        numberSystem: 'en-IN',
        paperSize: 'A4',
        firstDayOfWeek: 1
    },
    {
        locale: 'en-US',
        label: 'United States (US)',
        currency: 'USD',
        timezone: 'America/New_York',
        dateFormat: 'MM/DD/YYYY',
        timeFormat: '12h',
        numberSystem: 'en-US',
        paperSize: 'Letter',
        firstDayOfWeek: 0
    },
    {
        locale: 'en-GB',
        label: 'United Kingdom (UK)',
        currency: 'GBP',
        timezone: 'Europe/London',
        dateFormat: 'DD/MM/YYYY',
        timeFormat: '24h',
        numberSystem: 'en-GB',
        paperSize: 'A4',
        firstDayOfWeek: 1
    },
    {
        locale: 'fr-FR',
        label: 'France / EU (EUR)',
        currency: 'EUR',
        timezone: 'Europe/Paris',
        dateFormat: 'DD/MM/YYYY',
        timeFormat: '24h',
        numberSystem: 'fr-FR',
        paperSize: 'A4',
        firstDayOfWeek: 1
    },
    {
        locale: 'es-ES',
        label: 'Spain / LatAm (ES)',
        currency: 'EUR',
        timezone: 'Europe/Madrid',
        dateFormat: 'DD/MM/YYYY',
        timeFormat: '24h',
        numberSystem: 'es-ES',
        paperSize: 'A4',
        firstDayOfWeek: 1
    },
    {
        locale: 'en-AE',
        label: 'UAE / Gulf (AED)',
        currency: 'AED',
        timezone: 'Asia/Dubai',
        dateFormat: 'DD/MM/YYYY',
        timeFormat: '12h',
        numberSystem: 'en-US',
        paperSize: 'A4',
        firstDayOfWeek: 0
    },
    {
        locale: 'en-SG',
        label: 'Singapore (SGD)',
        currency: 'SGD',
        timezone: 'Asia/Singapore',
        dateFormat: 'DD/MM/YYYY',
        timeFormat: '12h',
        numberSystem: 'en-US',
        paperSize: 'A4',
        firstDayOfWeek: 1
    }
];

export const TIMEZONE_OPTIONS = [
    { value: 'Asia/Kolkata', label: 'India (IST, UTC+05:30)' },
    { value: 'Asia/Dubai', label: 'UAE / Dubai (GST, UTC+04:00)' },
    { value: 'Asia/Singapore', label: 'Singapore (SGT, UTC+08:00)' },
    { value: 'Asia/Kathmandu', label: 'Nepal (NPT, UTC+05:45)' },
    { value: 'Europe/London', label: 'UK / London (GMT/BST)' },
    { value: 'Europe/Paris', label: 'Central Europe / Paris (CET)' },
    { value: 'America/New_York', label: 'US Eastern (ET)' },
    { value: 'America/Chicago', label: 'US Central (CT)' },
    { value: 'America/Los_Angeles', label: 'US Pacific (PT)' },
    { value: 'Australia/Sydney', label: 'Australia / Sydney (AEST)' },
    { value: 'UTC', label: 'UTC (Coordinated Universal Time)' }
];

export const SPEECH_LOCALE_MAP = {
    en: 'en-IN',
    hi: 'hi-IN',
    bn: 'bn-IN',
    te: 'te-IN',
    mr: 'mr-IN',
    ta: 'ta-IN',
    gu: 'gu-IN',
    kn: 'kn-IN',
    ml: 'ml-IN',
    or: 'or-IN',
    pa: 'pa-IN',
    as: 'as-IN',
    sa: 'hi-IN',
    ur: 'ur-PK',
    ne: 'ne-NP',
    fr: 'fr-FR',
    es: 'es-ES'
};

let registeredStateReader = null;

export function registerLocaleStateReader(readerFn) {
    registeredStateReader = typeof readerFn === 'function' ? readerFn : null;
}

export function getActiveLocaleState(overrides = {}) {
    let base = { ...DEFAULT_LOCALE_SETTINGS };
    if (registeredStateReader) {
        try {
            const s = registeredStateReader();
            if (s && typeof s === 'object') {
                base = {
                    ...base,
                    language: s.language || base.language,
                    locale: s.locale || base.locale,
                    currency: s.currency || base.currency,
                    timezone: s.timezone || base.timezone,
                    dateFormat: s.dateFormat || base.dateFormat,
                    timeFormat: s.timeFormat || base.timeFormat,
                    numberSystem: s.numberSystem || base.numberSystem,
                    paperSize: s.paperSize || base.paperSize,
                    firstDayOfWeek: s.firstDayOfWeek ?? base.firstDayOfWeek
                };
            }
        } catch {
            // ignore
        }
    } else if (typeof window !== 'undefined') {
        try {
            const raw = window.localStorage.getItem('language-storage');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed?.state) {
                    base = { ...base, ...parsed.state };
                }
            }
        } catch {
            // ignore
        }
    }
    return { ...base, ...(overrides || {}) };
}

export function getSpeechLocale(language, locale) {
    const lang = language || 'en';
    if (lang === 'en' && locale && locale.startsWith('en-')) {
        return locale;
    }
    return SPEECH_LOCALE_MAP[lang] || locale || 'en-IN';
}

export function getCurrencySymbol(currencyCode, locale) {
    const code = String(currencyCode || getActiveLocaleState().currency || 'INR').toUpperCase();
    if (CURRENCY_CATALOG[code]?.symbol) return CURRENCY_CATALOG[code].symbol;
    try {
        const parts = new Intl.NumberFormat(locale || getActiveLocaleState().locale, {
            style: 'currency',
            currency: code
        }).formatToParts(0);
        const sym = parts.find(p => p.type === 'currency');
        return sym?.value || code;
    } catch {
        return code;
    }
}

function toValidDate(date) {
    if (!date) return null;
    const d = date instanceof Date ? date : new Date(date);
    return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDateLocale(date, options = {}, overrides = {}) {
    const d = toValidDate(date);
    if (!d) return 'N/A';
    const state = getActiveLocaleState(overrides);
    const loc = state.locale || 'en-IN';
    const tz = state.timezone || undefined;

    if (!options.month && !options.day && !options.year && state.dateFormat && state.dateFormat !== 'auto') {
        try {
            const parts = new Intl.DateTimeFormat('en-GB', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                ...(tz ? { timeZone: tz } : {})
            }).formatToParts(d);
            const get = (t) => parts.find(p => p.type === t)?.value || '';
            const dd = get('day');
            const mm = get('month');
            const yyyy = get('year');
            if (state.dateFormat === 'DD/MM/YYYY') return `${dd}/${mm}/${yyyy}`;
            if (state.dateFormat === 'MM/DD/YYYY') return `${mm}/${dd}/${yyyy}`;
            if (state.dateFormat === 'YYYY-MM-DD') return `${yyyy}-${mm}-${dd}`;
        } catch {
            // fallback cleanly
        }
    }

    try {
        return new Intl.DateTimeFormat(loc, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            ...(tz ? { timeZone: tz } : {}),
            ...options
        }).format(d);
    } catch {
        return d.toLocaleDateString('en-IN');
    }
}

export function formatTimeLocale(date, options = {}, overrides = {}) {
    const d = toValidDate(date);
    if (!d) return 'N/A';
    const state = getActiveLocaleState(overrides);
    const loc = state.locale || 'en-IN';
    const tz = state.timezone || undefined;
    const hour12 = state.timeFormat !== '24h';
    try {
        return new Intl.DateTimeFormat(loc, {
            hour: 'numeric',
            minute: '2-digit',
            hour12,
            ...(tz ? { timeZone: tz } : {}),
            ...options
        }).format(d);
    } catch {
        return d.toLocaleTimeString('en-IN');
    }
}

export function formatDateTimeLocale(date, options = {}, overrides = {}) {
    const d = toValidDate(date);
    if (!d) return 'N/A';
    const datePart = formatDateLocale(d, { day: 'numeric', month: 'short', year: 'numeric', ...options }, overrides);
    const timePart = formatTimeLocale(d, options, overrides);
    return `${datePart}, ${timePart}`;
}

export function formatRelativeTimeLocale(date, overrides = {}) {
    const d = toValidDate(date);
    if (!d) return 'N/A';
    const state = getActiveLocaleState(overrides);
    const loc = state.language && state.language !== 'en' ? state.language : (state.locale || 'en-IN');
    const diffSecs = Math.round((d.getTime() - Date.now()) / 1000);
    const absSecs = Math.abs(diffSecs);

    try {
        const rtf = new Intl.RelativeTimeFormat(loc, { numeric: 'auto' });
        if (absSecs < 45) return rtf.format(0, 'second');
        if (absSecs < 3600) return rtf.format(Math.round(diffSecs / 60), 'minute');
        if (absSecs < 86400) return rtf.format(Math.round(diffSecs / 3600), 'hour');
        const diffDays = Math.round(diffSecs / 86400);
        if (Math.abs(diffDays) < 7) return rtf.format(diffDays, 'day');
    } catch {
        // fallback below
    }
    return formatDateLocale(d, {}, overrides);
}

export function formatNumberLocale(value, options = {}, overrides = {}) {
    const num = Number(value);
    if (value === '' || value === null || value === undefined || Number.isNaN(num)) {
        return String(value ?? '');
    }
    const state = getActiveLocaleState(overrides);
    const loc = options.locale || state.numberSystem || state.locale || 'en-IN';
    try {
        return new Intl.NumberFormat(loc, {
            ...(typeof options.decimals === 'number'
                ? { minimumFractionDigits: options.decimals, maximumFractionDigits: options.decimals }
                : {}),
            ...(typeof options.minimumFractionDigits === 'number' ? { minimumFractionDigits: options.minimumFractionDigits } : {}),
            ...(typeof options.maximumFractionDigits === 'number' ? { maximumFractionDigits: options.maximumFractionDigits } : {})
        }).format(num);
    } catch {
        return String(num);
    }
}

export function formatCurrencyLocale(amount, options = {}, overrides = {}) {
    const num = Number(amount);
    if (amount === '' || amount === null || amount === undefined || Number.isNaN(num)) {
        return String(amount ?? '');
    }
    const state = getActiveLocaleState(overrides);
    const code = String(options.currency || state.currency || 'INR').toUpperCase();
    const meta = CURRENCY_CATALOG[code] || CURRENCY_CATALOG.INR;
    const loc = options.locale || state.numberSystem || meta.defaultLocale || state.locale || 'en-IN';
    const dec = typeof options.decimals === 'number' ? options.decimals : meta.decimals;
    try {
        return new Intl.NumberFormat(loc, {
            style: 'currency',
            currency: code,
            minimumFractionDigits: dec,
            maximumFractionDigits: dec
        }).format(num);
    } catch {
        return `${meta.symbol}${num.toFixed(dec)}`;
    }
}
