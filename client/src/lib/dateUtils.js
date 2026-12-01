/**
 * Universal Locale-Aware Human-Readable Date & Time Utilities for LabRecManager
 */

import {
    formatDateLocale,
    formatDateTimeLocale,
    formatTimeLocale,
    formatRelativeTimeLocale
} from './localeUtils';

/**
 * Formats a date into a clean, human-readable date string honoring active locale/timezone/format.
 * @param {Date|string|number} date
 * @param {Intl.DateTimeFormatOptions} [options]
 * @returns {string}
 */
export function formatDate(date, options = {}) {
    return formatDateLocale(date, options);
}

/**
 * Formats a date into a clean, human-readable date & time string.
 * @param {Date|string|number} date
 * @returns {string}
 */
export function formatDateTime(date) {
    return formatDateTimeLocale(date);
}

/**
 * Formats a date into a localized time string.
 * @param {Date|string|number} date
 * @returns {string}
 */
export function formatTime(date) {
    return formatTimeLocale(date);
}

/**
 * Formats a date into a localized human-friendly relative time via Intl.RelativeTimeFormat.
 * @param {Date|string|number} date
 * @returns {string}
 */
export function formatRelativeTime(date) {
    return formatRelativeTimeLocale(date);
}

/**
 * Formats a start and end date range cleanly (e.g., "12 Aug 2026 – 15 Aug 2026" or "Aug 2025 – May 2026").
 * @param {Date|string|number} startDate 
 * @param {Date|string|number} endDate 
 * @param {boolean} [monthYearOnly=false]
 * @returns {string}
 */
export function formatDateRange(startDate, endDate, monthYearOnly = false) {
    if (!startDate && !endDate) return 'N/A';
    const opts = monthYearOnly
        ? { month: 'short', year: 'numeric' }
        : { day: 'numeric', month: 'short', year: 'numeric' };
    const startStr = startDate ? formatDate(startDate, opts) : 'N/A';
    const endStr = endDate ? formatDate(endDate, opts) : 'Ongoing';
    return `${startStr} – ${endStr}`;
}
