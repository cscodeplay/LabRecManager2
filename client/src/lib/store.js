import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
    DEFAULT_LOCALE_SETTINGS,
    LOCALE_PRESETS,
    registerLocaleStateReader
} from './localeUtils';

export const useAuthStore = create(
    persist(
        (set, get) => ({
            user: null,
            accessToken: null,
            refreshToken: null,
            isAuthenticated: false,
            _hasHydrated: false,

            // Academic Session State
            selectedSessionId: null,
            selectedSession: null,
            availableSessions: [],
            isReadOnlyMode: false,

            setHasHydrated: (state) => set({ _hasHydrated: state }),

            setAuth: (user, accessToken, refreshToken) => set({
                user,
                accessToken,
                refreshToken,
                isAuthenticated: true,
            }),

            logout: () => set({
                user: null,
                accessToken: null,
                refreshToken: null,
                isAuthenticated: false,
                selectedSessionId: null,
                selectedSession: null,
                availableSessions: [],
                isReadOnlyMode: false,
            }),

            updateUser: (userData) => set((state) => ({
                user: { ...state.user, ...userData },
            })),

            getAccessToken: () => get().accessToken,

            // Session Management
            setAvailableSessions: (sessions) => {
                set({ availableSessions: sessions });
                // If selectedSession has no yearLabel or is just an ID, resolve it from availableSessions
                const currentSession = get().selectedSession;
                const currentSessionId = get().selectedSessionId;
                if (currentSessionId === 'all') {
                    set({
                        selectedSession: { id: 'all', yearLabel: 'All Sessions', isCurrent: false, isAll: true },
                        isReadOnlyMode: false,
                    });
                    return;
                }
                if (currentSessionId && (!currentSession || !currentSession.yearLabel)) {
                    const matched = sessions?.find(s => s.id === currentSessionId);
                    if (matched) {
                        set({
                            selectedSession: matched,
                            isReadOnlyMode: !matched.isCurrent,
                        });
                    }
                }
            },

            setSession: (session) => {
                if (session === 'all' || session?.id === 'all') {
                    set({
                        selectedSessionId: 'all',
                        selectedSession: { id: 'all', yearLabel: 'All Sessions', isCurrent: false, isAll: true },
                        isReadOnlyMode: false,
                    });
                    return;
                }
                const sessionObj = typeof session === 'string'
                    ? (get().availableSessions || []).find(s => s.id === session) || { id: session, yearLabel: 'Active' }
                    : session;
                set({
                    selectedSessionId: sessionObj?.id || null,
                    selectedSession: sessionObj || null,
                    isReadOnlyMode: sessionObj ? !sessionObj.isCurrent : false,
                });
            },

            getSelectedSessionId: () => get().selectedSessionId,
            getIsReadOnlyMode: () => get().isReadOnlyMode,
        }),
        {
            name: 'auth-storage',
            partialize: (state) => ({
                user: state.user,
                accessToken: state.accessToken,
                refreshToken: state.refreshToken,
                isAuthenticated: state.isAuthenticated,
                selectedSessionId: state.selectedSessionId,
                selectedSession: state.selectedSession,
            }),
            onRehydrateStorage: () => (state) => {
                state?.setHasHydrated(true);
            },
        }
    )
);

export const useLanguageStore = create(
    persist(
        (set, get) => ({
            language: DEFAULT_LOCALE_SETTINGS.language,
            locale: DEFAULT_LOCALE_SETTINGS.locale,
            currency: DEFAULT_LOCALE_SETTINGS.currency,
            timezone: DEFAULT_LOCALE_SETTINGS.timezone,
            dateFormat: DEFAULT_LOCALE_SETTINGS.dateFormat,
            timeFormat: DEFAULT_LOCALE_SETTINGS.timeFormat,
            numberSystem: DEFAULT_LOCALE_SETTINGS.numberSystem,
            paperSize: DEFAULT_LOCALE_SETTINGS.paperSize,
            firstDayOfWeek: DEFAULT_LOCALE_SETTINGS.firstDayOfWeek,

            setLanguage: (language) => set((state) => {
                // Keep regional prefs, or smoothly align hi -> hi-IN if currently generic en
                const next = { language: language || 'en' };
                if (language === 'fr' && state.locale === 'en-IN') {
                    next.locale = 'fr-FR';
                } else if (language === 'es' && state.locale === 'en-IN') {
                    next.locale = 'es-ES';
                } else if (language === 'hi' && state.locale === 'en-IN') {
                    next.locale = 'hi-IN';
                } else if (language === 'en' && (state.locale === 'hi-IN' || state.locale === 'fr-FR' || state.locale === 'es-ES')) {
                    next.locale = 'en-IN';
                }
                return next;
            }),

            setLocale: (locale) => set({ locale: locale || DEFAULT_LOCALE_SETTINGS.locale }),

            setRegionPreferences: (patch = {}) => set((state) => ({
                ...state,
                ...patch
            })),

            applyLocalePreset: (presetLocale) => {
                const preset = LOCALE_PRESETS.find(p => p.locale === presetLocale);
                if (!preset) {
                    set({ locale: presetLocale });
                    return;
                }
                set({
                    locale: preset.locale,
                    currency: preset.currency,
                    timezone: preset.timezone,
                    dateFormat: preset.dateFormat,
                    timeFormat: preset.timeFormat,
                    numberSystem: preset.numberSystem,
                    paperSize: preset.paperSize,
                    firstDayOfWeek: preset.firstDayOfWeek
                });
            },

            hydrateFromUserAndSchool: (user, school) => {
                if (!user && !school) return;
                const state = get();
                const userPrefs = user?.localePrefs || {};
                const schoolPrefs = school?.localePrefs || {};
                set({
                    language: user?.preferredLanguage || school?.primaryLanguage || state.language || DEFAULT_LOCALE_SETTINGS.language,
                    locale: userPrefs.locale || schoolPrefs.locale || state.locale || DEFAULT_LOCALE_SETTINGS.locale,
                    currency: userPrefs.currency || schoolPrefs.currency || state.currency || DEFAULT_LOCALE_SETTINGS.currency,
                    timezone: userPrefs.timezone || schoolPrefs.timezone || state.timezone || DEFAULT_LOCALE_SETTINGS.timezone,
                    dateFormat: userPrefs.dateFormat || schoolPrefs.dateFormat || state.dateFormat || DEFAULT_LOCALE_SETTINGS.dateFormat,
                    timeFormat: userPrefs.timeFormat || schoolPrefs.timeFormat || state.timeFormat || DEFAULT_LOCALE_SETTINGS.timeFormat,
                    numberSystem: userPrefs.numberSystem || schoolPrefs.numberSystem || state.numberSystem || DEFAULT_LOCALE_SETTINGS.numberSystem,
                    paperSize: userPrefs.paperSize || schoolPrefs.paperSize || state.paperSize || DEFAULT_LOCALE_SETTINGS.paperSize,
                    firstDayOfWeek: userPrefs.firstDayOfWeek ?? schoolPrefs.firstDayOfWeek ?? state.firstDayOfWeek ?? DEFAULT_LOCALE_SETTINGS.firstDayOfWeek
                });
            }
        }),
        { name: 'language-storage' }
    )
);

registerLocaleStateReader(() => useLanguageStore.getState());

const applyDocumentTheme = (theme) => {
    if (typeof window === 'undefined') return;
    const root = document.documentElement;
    root.classList.remove('light', 'dark');

    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const shouldBeDark = theme === 'dark' || theme === 'contrast' || (theme === 'system' && prefersDark);

    if (shouldBeDark) {
        root.classList.add('dark');
    } else {
        root.classList.add('light');
    }

    if (theme === 'contrast') {
        root.setAttribute('data-contrast', 'true');
    } else {
        root.removeAttribute('data-contrast');
    }
};

export const useThemeStore = create(
    persist(
        (set, get) => ({
            theme: 'light', // Universal default: 'light' | 'dark' | 'system' | 'contrast'
            setTheme: (theme) => {
                set({ theme });
                applyDocumentTheme(theme);
            },
            initializeTheme: () => {
                applyDocumentTheme(get().theme);
            },
        }),
        { name: 'theme-storage' }
    )
);

export const useVoiceStore = create(
    persist(
        (set, get) => ({
            voiceProfile: 'samantha', // 'samantha' | 'daniel' | 'rishi' | 'custom'
            voiceName: 'Samantha',
            rate: 1.0,
            pitch: 1.0,
            volume: 1.0,
            autoReadAiResponses: true,
            setVoiceProfile: (voiceProfile) => set({ voiceProfile }),
            setVoiceName: (voiceName) => set({ voiceName }),
            setRate: (rate) => set({ rate }),
            setPitch: (pitch) => set({ pitch }),
            setVolume: (volume) => set({ volume }),
            setAutoReadAiResponses: (autoReadAiResponses) => set({ autoReadAiResponses }),
            updateVoiceSettings: (settings) => set((state) => ({ ...state, ...settings })),
        }),
        { name: 'ai-voice-storage' }
    )
);

export const useAIStatusStore = create((set, get) => ({
    status: 'checking', // 'checking' | 'available' | 'unavailable'
    available: false,
    activeProvider: null,
    activeModel: null,
    providers: [],
    message: 'Checking AI model availability...',
    checkedAt: null,
    isChecking: false,
    checkModelAvailability: async (force = false) => {
        if (get().isChecking && !force) return;
        set({ isChecking: true, ...(get().checkedAt ? {} : { status: 'checking' }) });
        try {
            const { aiAPI } = await import('./api');
            const res = await aiAPI.getStatus(force);
            const data = res.data?.data || {};
            const isAvail = Boolean(data.available);
            set({
                status: isAvail ? 'available' : 'unavailable',
                available: isAvail,
                activeProvider: data.activeProvider || null,
                activeModel: data.activeModel || null,
                providers: Array.isArray(data.providers) ? data.providers : [],
                message: data.message || (isAvail ? 'AI model ready' : 'No AI model available'),
                checkedAt: data.checkedAt || new Date().toISOString(),
                isChecking: false
            });
            return data;
        } catch (err) {
            set({
                status: 'unavailable',
                available: false,
                activeProvider: null,
                activeModel: null,
                message: err.response?.data?.message || err.message || 'Unable to reach AI service',
                checkedAt: new Date().toISOString(),
                isChecking: false
            });
            return null;
        }
    }
}));
