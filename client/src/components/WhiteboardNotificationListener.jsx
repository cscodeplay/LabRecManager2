'use client';

import { useEffect, useState, useRef } from 'react';
import { useAuthStore } from '@/lib/store';
import { useRouter, usePathname } from 'next/navigation';
import io from 'socket.io-client';
import toast from 'react-hot-toast';
import { Pencil, X } from 'lucide-react';

const STORAGE_KEY = 'active_whiteboard_session';

export default function WhiteboardNotificationListener() {
    const router = useRouter();
    const pathname = usePathname();
    const { user, isAuthenticated, _hasHydrated } = useAuthStore();
    const socketRef = useRef(null);

    // Notification state
    const [sharedSession, setSharedSession] = useState(null);
    const sharedSessionRef = useRef(null);
    sharedSessionRef.current = sharedSession;
    const [showBadge, setShowBadge] = useState(false);

    const isStudent = user?.role === 'student';

    // Load persisted session on mount
    useEffect(() => {
        if (!_hasHydrated || !isStudent) return;

        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) {
                const session = JSON.parse(saved);
                // Check if session is still valid (within 2 hours)
                if (session && session.timestamp && (Date.now() - session.timestamp < 2 * 60 * 60 * 1000)) {
                    setSharedSession(session);
                    setShowBadge(true);
                } else {
                    localStorage.removeItem(STORAGE_KEY);
                }
            }
        } catch (e) {
            localStorage.removeItem(STORAGE_KEY);
        }
    }, [_hasHydrated, isStudent]);

    // Save session to localStorage when it changes
    useEffect(() => {
        if (sharedSession) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                ...sharedSession,
                timestamp: Date.now()
            }));
        }
    }, [sharedSession]);

    useEffect(() => {
        if (!_hasHydrated || !isAuthenticated || !isStudent) return;

        // Initialize socket connection
        const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5001');
        socketRef.current = io(socketUrl, {
            path: '/socket.io',
            transports: ['websocket', 'polling'],
            auth: (cb) => cb({ token: useAuthStore.getState().accessToken || null })
        });

        socketRef.current.on('connect', () => {
            console.log('[WhiteboardListener] Socket connected');

            // Join user room
            if (user?.id) {
                socketRef.current.emit('join-user', user.id);
            }

            // Join class room if available
            if (user?.classId) {
                socketRef.current.emit('join-class', user.classId);
            }

            // Join group rooms if available
            if (user?.groups && Array.isArray(user.groups)) {
                user.groups.forEach(group => {
                    socketRef.current.emit('join-group', group.id);
                });
            }
        });

        // Listen for whiteboard sharing
        socketRef.current.on('whiteboard:shared-with-you', (data) => {
            console.log('[WhiteboardListener] Whiteboard shared:', data);
            setSharedSession(data);
            
            // If already on live-board or whiteboard, do not show pop-up toast or bottom badge
            if (pathname?.includes('/live-board') || pathname?.includes('/whiteboard')) {
                return;
            }

            setShowBadge(true);

            // Show toast notification with view button
            toast.custom((t) => (
                <div className={`${t.visible ? 'animate-enter' : 'animate-leave'} max-w-md w-full bg-white shadow-lg rounded-lg pointer-events-auto flex ring-1 ring-black ring-opacity-5`}>
                    <div className="flex-1 w-0 p-4">
                        <div className="flex items-start">
                            <div className="flex-shrink-0 pt-0.5">
                                <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center">
                                    <Pencil className="w-5 h-5 text-amber-600" />
                                </div>
                            </div>
                            <div className="ml-3 flex-1">
                                <p className="text-sm font-medium text-slate-900">Live Whiteboard</p>
                                <p className="mt-1 text-sm text-slate-500">
                                    {data.instructorName} is sharing a whiteboard with you
                                </p>
                            </div>
                        </div>
                    </div>
                    <div className="flex border-l border-slate-200">
                        <button
                            onClick={() => { toast.dismiss(t.id); router.push('/live-board'); }}
                            className="w-full border border-transparent rounded-none rounded-r-lg p-4 flex items-center justify-center text-sm font-medium text-amber-600 hover:text-amber-500 focus:outline-none"
                        >
                            View
                        </button>
                    </div>
                </div>
            ), { duration: 10000 });
        });

        // Listen for whiteboard end
        socketRef.current.on('whiteboard:ended', (data) => {
            const currentSession = sharedSessionRef.current;
            if (!currentSession || currentSession.sessionId === data?.sessionId) {
                setSharedSession(null);
                setShowBadge(false);
                localStorage.removeItem(STORAGE_KEY);
                if (currentSession && !pathname?.includes('/live-board')) {
                    toast('Whiteboard session ended', { icon: '📋' });
                }
            }
        });

        return () => {
            if (socketRef.current) {
                socketRef.current.disconnect();
            }
        };
    }, [_hasHydrated, isAuthenticated, isStudent, user, router, pathname]);

    const handleDismiss = () => {
        setShowBadge(false);
        setSharedSession(null);
        localStorage.removeItem(STORAGE_KEY);
    };

    const handleNavigate = () => {
        router.push('/live-board');
    };

    // Only render for students, and hide floating badge if currently on /live-board or /whiteboard
    if (!isStudent || pathname?.includes('/live-board') || pathname?.includes('/whiteboard')) return null;

    return (
        <>
            {/* Floating notification badge - shows when session active */}
            {sharedSession && showBadge && (
                <div className="fixed bottom-4 right-4 z-50">
                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleNavigate}
                            className="flex items-center gap-3 px-4 py-3 bg-amber-500 text-white rounded-xl shadow-lg hover:bg-amber-600 transition animate-bounce"
                        >
                            <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center">
                                <Pencil className="w-4 h-4" />
                            </div>
                            <div className="text-left">
                                <p className="font-medium text-sm">Live Whiteboard</p>
                                <p className="text-xs text-white/80">{sharedSession.instructorName}</p>
                            </div>
                            <span className="w-3 h-3 bg-red-500 rounded-full animate-pulse" />
                        </button>
                        <button
                            onClick={handleDismiss}
                            className="p-2 bg-white rounded-full shadow-lg hover:bg-slate-100 transition"
                            title="Dismiss"
                        >
                            <X className="w-4 h-4 text-slate-500" />
                        </button>
                    </div>
                </div>
            )}
        </>
    );
}
