'use client';

import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// Import English fallback namespaces statically + common for instant UI hydration
import enCommon from '../../public/locales/en/common.json';
import enOffice from '../../public/locales/en/office.json';
import enAcademic from '../../public/locales/en/academic.json';
import enAdmin from '../../public/locales/en/admin.json';
import hiCommon from '../../public/locales/hi/common.json';
import bnCommon from '../../public/locales/bn/common.json';
import teCommon from '../../public/locales/te/common.json';
import mrCommon from '../../public/locales/mr/common.json';
import taCommon from '../../public/locales/ta/common.json';
import guCommon from '../../public/locales/gu/common.json';
import knCommon from '../../public/locales/kn/common.json';
import mlCommon from '../../public/locales/ml/common.json';
import orCommon from '../../public/locales/or/common.json';
import paCommon from '../../public/locales/pa/common.json';
import asCommon from '../../public/locales/as/common.json';
import saCommon from '../../public/locales/sa/common.json';
import urCommon from '../../public/locales/ur/common.json';
import neCommon from '../../public/locales/ne/common.json';
import frCommon from '../../public/locales/fr/common.json';
import esCommon from '../../public/locales/es/common.json';

export const I18N_NAMESPACES = ['common', 'office', 'academic', 'admin'];

// List of all supported languages with metadata
export const SUPPORTED_LANGUAGES = [
    { code: 'en', name: 'English', nativeName: 'English', dir: 'ltr', group: 'international' },
    { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', dir: 'ltr', group: 'indian' },
    { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', dir: 'ltr', group: 'indian' },
    { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', dir: 'ltr', group: 'indian' },
    { code: 'mr', name: 'Marathi', nativeName: 'मराठी', dir: 'ltr', group: 'indian' },
    { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', dir: 'ltr', group: 'indian' },
    { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', dir: 'ltr', group: 'indian' },
    { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', dir: 'ltr', group: 'indian' },
    { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', dir: 'ltr', group: 'indian' },
    { code: 'or', name: 'Odia', nativeName: 'ଓଡ଼ିଆ', dir: 'ltr', group: 'indian' },
    { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', dir: 'ltr', group: 'indian' },
    { code: 'as', name: 'Assamese', nativeName: 'অসমীয়া', dir: 'ltr', group: 'indian' },
    { code: 'sa', name: 'Sanskrit', nativeName: 'संस्कृतम्', dir: 'ltr', group: 'indian' },
    { code: 'ur', name: 'Urdu', nativeName: 'اردو', dir: 'rtl', group: 'indian' },
    { code: 'ne', name: 'Nepali', nativeName: 'नेपाली', dir: 'ltr', group: 'indian' },
    { code: 'fr', name: 'French', nativeName: 'Français', dir: 'ltr', group: 'international' },
    { code: 'es', name: 'Spanish', nativeName: 'Español', dir: 'ltr', group: 'international' },
];

const resources = {
    en: { common: enCommon, office: enOffice, academic: enAcademic, admin: enAdmin },
    hi: { common: hiCommon },
    bn: { common: bnCommon },
    te: { common: teCommon },
    mr: { common: mrCommon },
    ta: { common: taCommon },
    gu: { common: guCommon },
    kn: { common: knCommon },
    ml: { common: mlCommon },
    or: { common: orCommon },
    pa: { common: paCommon },
    as: { common: asCommon },
    sa: { common: saCommon },
    ur: { common: urCommon },
    ne: { common: neCommon },
    fr: { common: frCommon },
    es: { common: esCommon },
};

const loadedExtraNamespaces = new Set(['en']);
const loadedServerOverrides = new Set();

export async function loadLanguageBundle(langCode) {
    const lang = SUPPORTED_LANGUAGES.some(l => l.code === langCode) ? langCode : 'en';

    if (!loadedExtraNamespaces.has(lang)) {
        const extraNs = ['office', 'academic', 'admin'];
        await Promise.all(extraNs.map(async (ns) => {
            try {
                const mod = await import(`../../public/locales/${lang}/${ns}.json`);
                i18n.addResourceBundle(lang, ns, mod?.default || mod, true, true);
            } catch {
                // fallback to en bundle
            }
        }));
        loadedExtraNamespaces.add(lang);
    }

    if (typeof window !== 'undefined' && !loadedServerOverrides.has(lang)) {
        loadedServerOverrides.add(lang);
        try {
            const apiBase = (process.env.NEXT_PUBLIC_API_URL || '/api').replace(/\/$/, '');
            const resp = await fetch(`${apiBase}/translations?lang=${encodeURIComponent(lang)}`);
            if (resp.ok) {
                const payload = await resp.json();
                const items = payload?.data?.translations || [];
                items.forEach((row) => {
                    if (!row?.key || !row?.translatedText) return;
                    if (row.key.includes(':')) {
                        const [ns, ...rest] = row.key.split(':');
                        i18n.addResource(lang, I18N_NAMESPACES.includes(ns) ? ns : 'common', rest.join(':'), row.translatedText);
                    } else {
                        const firstSeg = row.key.split('.')[0];
                        const targetNs = I18N_NAMESPACES.includes(firstSeg) && firstSeg !== 'common' ? firstSeg : 'common';
                        const cleanedKey = targetNs !== 'common' ? row.key.slice(targetNs.length + 1) : row.key;
                        i18n.addResource(lang, targetNs, cleanedKey || row.key, row.translatedText);
                    }
                });
            }
        } catch {
            // Optional server terminology override fetch is best-effort
        }
    }
}

// Get initial language from localStorage or default to English
const getInitialLanguage = () => {
    if (typeof window !== 'undefined') {
        try {
            const stored = localStorage.getItem('language-storage');
            if (stored) {
                const parsed = JSON.parse(stored);
                if (parsed.state?.language) {
                    return parsed.state.language;
                }
            }
        } catch (e) {
            console.warn('Failed to parse stored language:', e);
        }
    }
    return 'en';
};

const initialLang = getInitialLanguage();

i18n
    .use(initReactI18next)
    .init({
        resources,
        lng: initialLang,
        fallbackLng: 'en',
        defaultNS: 'common',
        fallbackNS: 'common',
        ns: I18N_NAMESPACES,
        interpolation: {
            escapeValue: false,
        },
        react: {
            useSuspense: false,
        },
    });

if (typeof window !== 'undefined' && initialLang !== 'en') {
    loadLanguageBundle(initialLang).catch(() => {});
}

export default i18n;
