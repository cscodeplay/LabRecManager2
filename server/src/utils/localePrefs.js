const prisma = require('../config/database');

const DEFAULT_PREFS = {
    locale: 'en-IN',
    timezone: 'Asia/Kolkata',
    currency: 'INR',
    dateFormat: 'DD/MM/YYYY',
    timeFormat: '12h',
    numberSystem: 'en-IN',
    paperSize: 'A4',
    firstDayOfWeek: 1
};

function sanitizePrefs(raw = {}) {
    const out = {};
    if (typeof raw.locale === 'string' && raw.locale.trim()) out.locale = raw.locale.trim().slice(0, 20);
    if (typeof raw.timezone === 'string' && raw.timezone.trim()) out.timezone = raw.timezone.trim().slice(0, 64);
    if (typeof raw.currency === 'string' && raw.currency.trim()) out.currency = raw.currency.trim().toUpperCase().slice(0, 10);
    if (typeof raw.dateFormat === 'string' && raw.dateFormat.trim()) out.dateFormat = raw.dateFormat.trim().slice(0, 20);
    if (raw.timeFormat === '12h' || raw.timeFormat === '24h') out.timeFormat = raw.timeFormat;
    if (typeof raw.numberSystem === 'string' && raw.numberSystem.trim()) out.numberSystem = raw.numberSystem.trim().slice(0, 20);
    if (raw.paperSize === 'A4' || raw.paperSize === 'Letter') out.paperSize = raw.paperSize;
    if (raw.firstDayOfWeek === 0 || raw.firstDayOfWeek === 1) out.firstDayOfWeek = raw.firstDayOfWeek;
    return out;
}

async function getSchoolLocalePrefs(schoolId) {
    if (!schoolId) return { ...DEFAULT_PREFS };
    try {
        const rows = await prisma.$queryRawUnsafe(`
            SELECT "locale", "timezone", "currency", "date_format", "time_format",
                   "number_system", "paper_size", "first_day_of_week"
            FROM "school_locale_preferences"
            WHERE "school_id" = $1::uuid
            LIMIT 1
        `, schoolId);
        if (rows && rows[0]) {
            const r = rows[0];
            return {
                locale: r.locale || DEFAULT_PREFS.locale,
                timezone: r.timezone || DEFAULT_PREFS.timezone,
                currency: r.currency || DEFAULT_PREFS.currency,
                dateFormat: r.date_format || DEFAULT_PREFS.dateFormat,
                timeFormat: r.time_format || DEFAULT_PREFS.timeFormat,
                numberSystem: r.number_system || DEFAULT_PREFS.numberSystem,
                paperSize: r.paper_size || DEFAULT_PREFS.paperSize,
                firstDayOfWeek: r.first_day_of_week ?? DEFAULT_PREFS.firstDayOfWeek
            };
        }
    } catch {
        // Table may not exist yet or DB unavailable
    }
    return { ...DEFAULT_PREFS };
}

async function upsertSchoolLocalePrefs(schoolId, prefs = {}) {
    if (!schoolId) return { ...DEFAULT_PREFS };
    const clean = { ...DEFAULT_PREFS, ...sanitizePrefs(prefs) };
    try {
        await prisma.$queryRawUnsafe(`
            INSERT INTO "school_locale_preferences" (
                "school_id", "locale", "timezone", "currency", "date_format",
                "time_format", "number_system", "paper_size", "first_day_of_week", "updated_at"
            ) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
            ON CONFLICT ("school_id") DO UPDATE SET
                "locale" = EXCLUDED."locale",
                "timezone" = EXCLUDED."timezone",
                "currency" = EXCLUDED."currency",
                "date_format" = EXCLUDED."date_format",
                "time_format" = EXCLUDED."time_format",
                "number_system" = EXCLUDED."number_system",
                "paper_size" = EXCLUDED."paper_size",
                "first_day_of_week" = EXCLUDED."first_day_of_week",
                "updated_at" = NOW()
        `,
            schoolId, clean.locale, clean.timezone, clean.currency, clean.dateFormat,
            clean.timeFormat, clean.numberSystem, clean.paperSize, clean.firstDayOfWeek
        );
    } catch {
        // non-fatal
    }
    return clean;
}

async function getUserLocalePrefs(userId) {
    if (!userId) return null;
    try {
        const rows = await prisma.$queryRawUnsafe(`
            SELECT "locale", "timezone", "currency", "date_format", "time_format",
                   "number_system", "paper_size", "first_day_of_week"
            FROM "user_locale_preferences"
            WHERE "user_id" = $1::uuid
            LIMIT 1
        `, userId);
        if (rows && rows[0]) {
            const r = rows[0];
            return {
                locale: r.locale || undefined,
                timezone: r.timezone || undefined,
                currency: r.currency || undefined,
                dateFormat: r.date_format || undefined,
                timeFormat: r.time_format || undefined,
                numberSystem: r.number_system || undefined,
                paperSize: r.paper_size || undefined,
                firstDayOfWeek: r.first_day_of_week ?? undefined
            };
        }
    } catch {
        // non-fatal
    }
    return null;
}

async function upsertUserLocalePrefs(userId, prefs = {}) {
    if (!userId) return null;
    const clean = sanitizePrefs(prefs);
    if (Object.keys(clean).length === 0) return getUserLocalePrefs(userId);
    const existing = (await getUserLocalePrefs(userId)) || {};
    const merged = { ...DEFAULT_PREFS, ...existing, ...clean };
    try {
        await prisma.$queryRawUnsafe(`
            INSERT INTO "user_locale_preferences" (
                "user_id", "locale", "timezone", "currency", "date_format",
                "time_format", "number_system", "paper_size", "first_day_of_week", "updated_at"
            ) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
            ON CONFLICT ("user_id") DO UPDATE SET
                "locale" = EXCLUDED."locale",
                "timezone" = EXCLUDED."timezone",
                "currency" = EXCLUDED."currency",
                "date_format" = EXCLUDED."date_format",
                "time_format" = EXCLUDED."time_format",
                "number_system" = EXCLUDED."number_system",
                "paper_size" = EXCLUDED."paper_size",
                "first_day_of_week" = EXCLUDED."first_day_of_week",
                "updated_at" = NOW()
        `,
            userId, merged.locale, merged.timezone, merged.currency, merged.dateFormat,
            merged.timeFormat, merged.numberSystem, merged.paperSize, merged.firstDayOfWeek
        );
    } catch {
        // non-fatal
    }
    return merged;
}

module.exports = {
    DEFAULT_PREFS,
    getSchoolLocalePrefs,
    upsertSchoolLocalePrefs,
    getUserLocalePrefs,
    upsertUserLocalePrefs
};
