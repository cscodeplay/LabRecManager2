'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { Globe, ChevronDown, Check, Search, SlidersHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLanguageStore, useAuthStore } from '@/lib/store';
import { SUPPORTED_LANGUAGES } from '@/lib/i18n';
import { getCurrencySymbol } from '@/lib/localeUtils';
import { authAPI } from '@/lib/api';

export default function LanguageSelector({
    isCollapsed = false,
    compact = false,
    dropDirection = 'up',
    onOpenChange,
}) {
    const { t, i18n } = useTranslation('common');
    const { language, locale, currency, paperSize, setLanguage } = useLanguageStore();
    const [isOpen, setIsOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const dropdownRef = useRef(null);

    const currentLang = SUPPORTED_LANGUAGES.find(l => l.code === language) || SUPPORTED_LANGUAGES[0];

    const setMenuOpen = (next) => {
        setIsOpen(next);
        onOpenChange?.(next);
        if (!next) setSearchQuery('');
    };

    // Close dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
                onOpenChange?.(false);
                setSearchQuery('');
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [onOpenChange]);

    const handleLanguageChange = async (langCode) => {
        setLanguage(langCode);
        try {
            const { loadLanguageBundle } = await import('@/lib/i18n');
            if (typeof loadLanguageBundle === 'function') {
                await loadLanguageBundle(langCode);
            }
        } catch {
            // fallback to bundled strings
        }
        await i18n.changeLanguage(langCode);
        setMenuOpen(false);

        const selectedLang = SUPPORTED_LANGUAGES.find(l => l.code === langCode);
        if (typeof document !== 'undefined') {
            document.documentElement.lang = langCode || 'en';
            document.documentElement.dir = selectedLang?.dir === 'rtl' ? 'rtl' : 'ltr';
        }

        // Persist user language preference silently when signed in
        const authState = useAuthStore.getState();
        if (authState?.user?.id) {
            authState.setAuth(
                { ...authState.user, preferredLanguage: langCode },
                authState.accessToken,
                authState.refreshToken
            );
            authAPI.updateProfile({ preferredLanguage: langCode }).catch(() => {});
        }
    };

    const filteredLanguages = SUPPORTED_LANGUAGES.filter(lang =>
        lang.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        lang.nativeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        lang.code.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const indianLanguages = filteredLanguages.filter(l => l.group === 'indian');
    const internationalLanguages = filteredLanguages.filter(l => l.group === 'international');

    const positionClass = dropDirection === 'down'
        ? 'top-full mt-2 end-0'
        : dropDirection === 'right'
            ? 'start-full bottom-0 ms-3'
            : isCollapsed
                ? 'start-full ms-2 bottom-0'
                : 'start-0 bottom-full mb-2';

    return (
        <div className="relative" ref={dropdownRef} data-popover="language-selector">
            {compact ? (
                <button
                    type="button"
                    onClick={() => setMenuOpen(!isOpen)}
                    className="h-8 px-2.5 rounded-full border flex items-center justify-center gap-1.5 shrink-0 transition-colors active:scale-95 cursor-pointer bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-bold"
                    title={`${t('language.selectLanguage')}: ${currentLang.nativeName} (${locale})`}
                    aria-label={t('language.selectLanguage')}
                >
                    <Globe className="w-3.5 h-3.5 text-indigo-500" />
                    <span className="uppercase">{currentLang.code}</span>
                </button>
            ) : (
                <button
                    type="button"
                    onClick={() => setMenuOpen(!isOpen)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg 
                        text-slate-600 dark:text-slate-400 
                        hover:bg-slate-100 dark:hover:bg-slate-800 
                        transition w-full ${isCollapsed ? 'justify-center px-2' : ''}`}
                    title={isCollapsed ? `${t('language.selectLanguage')}: ${currentLang.nativeName}` : undefined}
                    aria-label={t('language.selectLanguage')}
                >
                    <Globe className="w-5 h-5 flex-shrink-0" />
                    {!isCollapsed && (
                        <>
                            <span className="font-medium text-sm flex-1 text-start truncate">
                                {currentLang.nativeName}
                            </span>
                            <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                        </>
                    )}
                </button>
            )}

            {isOpen && (
                <div className={`absolute ${positionClass} w-72 bg-white dark:bg-slate-800 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden z-[130]`}>
                    {/* Search Input */}
                    <div className="p-2 border-b border-slate-200 dark:border-slate-700">
                        <div className="relative">
                            <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder={t('common.search') + '...'}
                                className="w-full ps-9 pe-3 py-2 text-sm rounded-lg
                                    bg-slate-100 dark:bg-slate-700
                                    border-none focus:ring-2 focus:ring-primary-500
                                    text-slate-900 dark:text-slate-100
                                    placeholder:text-slate-400"
                                autoFocus
                            />
                        </div>
                    </div>

                    {/* Language List */}
                    <div className="max-h-64 overflow-y-auto">
                        {/* International Languages */}
                        {internationalLanguages.length > 0 && (
                            <div>
                                <div className="px-3 py-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider bg-slate-50 dark:bg-slate-900/50">
                                    {t('language.internationalLanguages')}
                                </div>
                                {internationalLanguages.map((lang) => (
                                    <button
                                        key={lang.code}
                                        type="button"
                                        onClick={() => handleLanguageChange(lang.code)}
                                        className={`w-full flex items-center gap-3 px-3 py-2 text-start
                                            hover:bg-slate-100 dark:hover:bg-slate-700 transition
                                            ${language === lang.code ? 'bg-primary-50 dark:bg-primary-900/20' : ''}`}
                                    >
                                        <span className="flex-1">
                                            <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                                                {lang.nativeName}
                                            </span>
                                            <span className="block text-xs text-slate-500 dark:text-slate-400">
                                                {lang.name}
                                            </span>
                                        </span>
                                        {language === lang.code && (
                                            <Check className="w-4 h-4 text-primary-500" />
                                        )}
                                    </button>
                                ))}
                            </div>
                        )}

                        {/* Indian Languages */}
                        {indianLanguages.length > 0 && (
                            <div>
                                <div className="px-3 py-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider bg-slate-50 dark:bg-slate-900/50">
                                    {t('language.indianLanguages')}
                                </div>
                                {indianLanguages.map((lang) => (
                                    <button
                                        key={lang.code}
                                        type="button"
                                        onClick={() => handleLanguageChange(lang.code)}
                                        className={`w-full flex items-center gap-3 px-3 py-2 text-start
                                            hover:bg-slate-100 dark:hover:bg-slate-700 transition
                                            ${language === lang.code ? 'bg-primary-50 dark:bg-primary-900/20' : ''}`}
                                    >
                                        <span className="flex-1">
                                            <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                                                {lang.nativeName}
                                            </span>
                                            <span className="block text-xs text-slate-500 dark:text-slate-400">
                                                {lang.name}{lang.dir === 'rtl' ? ' • RTL' : ''}
                                            </span>
                                        </span>
                                        {language === lang.code && (
                                            <Check className="w-4 h-4 text-primary-500" />
                                        )}
                                    </button>
                                ))}
                            </div>
                        )}

                        {filteredLanguages.length === 0 && (
                            <div className="px-3 py-4 text-center text-sm text-slate-500 dark:text-slate-400">
                                {t('common.noData')}
                            </div>
                        )}
                    </div>

                    {/* Active Region Footer */}
                    <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="truncate font-medium">
                            {locale} • {currency} ({getCurrencySymbol(currency)}) • {paperSize}
                        </span>
                        <Link
                            href="/settings?tab=appearance"
                            onClick={() => setMenuOpen(false)}
                            className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                        >
                            <SlidersHorizontal className="w-3 h-3" />
                            <span>{t('settings.regional', { defaultValue: 'Region' })}</span>
                        </Link>
                    </div>
                </div>
            )}
        </div>
    );
}
