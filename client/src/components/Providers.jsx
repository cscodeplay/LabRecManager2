'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, useEffect, useRef } from 'react';
import AppLayout from './AppLayout';
import { useThemeStore, useLanguageStore, useAuthStore, useAIStatusStore } from '@/lib/store';
import WhiteboardNotificationListener from './WhiteboardNotificationListener';
import TimetableNotificationListener from './TimetableNotificationListener';
import MeetingNotificationListener from './MeetingNotificationListener';
import '@/lib/i18n'; // Initialize i18n
import { ConfirmProvider } from './ConfirmDialog';
import { GlobalMeetingProvider, useGlobalMeeting } from './GlobalMeetingContext';
import MeetingProvider from './MeetingProvider';
import LiveMeetingBanner from './LiveMeetingBanner';
import DynamicIsland from './DynamicIsland';
import InstructorLectureIsland from './InstructorLectureIsland';
import { DriveImportProvider } from '@/context/DriveImportContext';

function LanguageInitializer() {
    const { language, hydrateFromUserAndSchool } = useLanguageStore();
    const { user, _hasHydrated } = useAuthStore();
    const hydratedKeyRef = useRef(null);

    useEffect(() => {
        if (!_hasHydrated || !user) return;
        const key = `${user.id || ''}:${user.preferredLanguage || ''}:${user.localePrefs?.locale || ''}:${user.school?.primaryLanguage || ''}:${user.school?.localePrefs?.locale || ''}`;
        if (hydratedKeyRef.current !== key) {
            hydratedKeyRef.current = key;
            hydrateFromUserAndSchool(user, user.school);
        }
    }, [_hasHydrated, user, hydrateFromUserAndSchool]);

    useEffect(() => {
        // Sync language, HTML attributes, RTL direction, and optional server overrides
        import('@/lib/i18n').then(async ({ default: i18n, SUPPORTED_LANGUAGES, loadLanguageBundle }) => {
            if (typeof loadLanguageBundle === 'function') {
                await loadLanguageBundle(language);
            }
            if (i18n.language !== language) {
                await i18n.changeLanguage(language);
            }
            const selectedLang = SUPPORTED_LANGUAGES.find(l => l.code === language);
            if (typeof document !== 'undefined') {
                document.documentElement.lang = language || 'en';
                document.documentElement.dir = selectedLang?.dir === 'rtl' ? 'rtl' : 'ltr';
            }
        });
    }, [language]);

    return null;
}

function ThemeInitializer() {
    const { theme, initializeTheme } = useThemeStore();

    useEffect(() => {
        // Initialize theme on mount
        initializeTheme();

        // Listen for system preference changes
        const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
        const handleChange = () => {
            if (theme === 'system') {
                initializeTheme();
            }
        };

        mediaQuery.addEventListener('change', handleChange);
        return () => mediaQuery.removeEventListener('change', handleChange);
    }, [theme, initializeTheme]);

    return null;
}


function AIModelStatusInitializer() {
    const checkModelAvailability = useAIStatusStore((s) => s.checkModelAvailability);

    useEffect(() => {
        checkModelAvailability(false);
    }, [checkModelAvailability]);

    return null;
}

export function Providers({ children }) {
    const [queryClient] = useState(() => new QueryClient({
        defaultOptions: {
            queries: {
                staleTime: 60 * 1000,
                refetchOnWindowFocus: false,
            },
        },
    }));

    return (
        <QueryClientProvider client={queryClient}>
            <GlobalMeetingProvider>
                <ConfirmProvider>
                    <ThemeInitializer />
                    <LanguageInitializer />
                    <AIModelStatusInitializer />
                    <DynamicIsland />
                    <InstructorLectureIsland />
                    <LiveMeetingBanner />
                    <DriveImportProvider>
                        <AppLayout>
                            {children}
                        </AppLayout>
                    </DriveImportProvider>
                    <WhiteboardNotificationListener />
                    <TimetableNotificationListener />
                    <MeetingNotificationListener />
                    <MeetingProvider />
                </ConfirmProvider>
            </GlobalMeetingProvider>
        </QueryClientProvider>
    );
}
