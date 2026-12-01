'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { useRouter, useParams, usePathname } from 'next/navigation';
import {
    ArrowLeft, Video, VideoOff, Mic, MicOff, Phone,
    MessageSquare, Clock, User, Send, CheckCircle, XCircle,
    Maximize2, Minimize2, Download, Save, Volume2, VolumeX,
    Settings, Sliders, MonitorUp, Pencil, Users, ChevronUp,
    ChevronDown, Eye, EyeOff, Radio, Sparkles, Pause, Play,
    GripVertical, Move, Search, ShieldCheck, ShieldAlert,
    MoreVertical, UserCheck, UserX, PenTool, Coffee, Loader2,
    Info, Copy, Check, Share2, Key, LayoutGrid, ScreenShare,
    AlertTriangle, Shield, UserPlus, Link2, ExternalLink,
    Smile, HelpCircle, Award, Zap, X, Minus
} from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useGlobalMeeting } from '@/components/GlobalMeetingContext';
import { meetingAPI } from '@/lib/api';
import toast from 'react-hot-toast';
import io from 'socket.io-client';
import fixWebmDuration from 'fix-webm-duration';
import Whiteboard from '@/components/Whiteboard';
import VideoTile from '@/components/VideoTile';
import LiveMeetingQuiz from '@/components/LiveMeetingQuiz';
import FloatingEmojiReactions from '@/components/FloatingEmojiReactions';
import { formatTime } from '@/lib/dateUtils';

function formatRoomCode(code) {
    if (!code) return '';
    const str = code.toString().replace(/[^0-9]/g, '');
    if (str.length === 10) {
        return `${str.slice(0, 3)}-${str.slice(3, 6)}-${str.slice(6)}`;
    }
    return str || code.toString();
}

const ScreenSharePresenter = React.memo(function ScreenSharePresenter({
    stream,
    isLocal,
    presenterName,
    onStartShare,
    onBackToGallery
}) {
    const videoRef = useRef(null);

    useEffect(() => {
        const videoEl = videoRef.current;
        if (!videoEl) return;

        if (stream) {
            if (videoEl.srcObject !== stream) {
                videoEl.srcObject = stream;
            }
            const playPromise = videoEl.play();
            if (playPromise !== undefined) {
                playPromise.catch((err) => {
                    console.log('Screen share playback deferred:', err.message);
                });
            }
        } else {
            videoEl.srcObject = null;
        }
    }, [stream]);

    if (!stream) {
        return (
            <div className="flex flex-col items-center justify-center text-center p-8 bg-slate-900/80 rounded-3xl border border-slate-800 max-w-md space-y-4 shadow-2xl">
                <MonitorUp className="w-12 h-12 text-slate-500" />
                <h3 className="text-base font-semibold text-white">No Active Screen Share</h3>
                <p className="text-xs text-slate-400">Click below to start sharing your screen or switch back to the gallery view.</p>
                <div className="flex items-center gap-3">
                    <button
                        onClick={onStartShare}
                        className="px-4 py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold shadow-lg transition"
                    >
                        Share My Screen
                    </button>
                    <button
                        onClick={onBackToGallery}
                        className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold border border-slate-700 transition"
                    >
                        Back to Gallery
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="relative w-full h-full max-w-7xl max-h-[85vh] bg-black rounded-3xl overflow-hidden shadow-2xl border border-slate-800 flex items-center justify-center">
            <video
                ref={videoRef}
                autoPlay
                playsInline
                muted={isLocal}
                autoPictureInPicture
                className="w-full h-full object-contain"
            />
            <div className="absolute top-4 left-4 bg-slate-900/90 backdrop-blur-md px-3 py-1.5 rounded-full border border-slate-700/80 text-xs text-white flex items-center gap-2 shadow-lg z-10">
                <MonitorUp className="w-4 h-4 text-emerald-400" />
                <span>{isLocal ? 'You are sharing your screen' : `${presenterName || 'Presenter'}'s Screen`}</span>
            </div>
        </div>
    );
});

export default function GlobalMeetingRoom() {

    const { activeMeeting, setActiveMeeting, isPiPVisible } = useGlobalMeeting();
    const pathname = usePathname();
    const router = useRouter();
    const params = useParams();
    const { user, isAuthenticated, _hasHydrated } = useAuthStore();
        
    // Fallback to useParams if activeMeeting is not set yet but we are on the route
    const code = activeMeeting?.roomCode || params?.code;
    
    const isFullScreen = pathname === `/meeting/${code}`;
    const showPiP = activeMeeting && !isFullScreen;

    // PiP Dragging State
    const [pipPosition, setPipPosition] = useState({ x: 20, y: 20 });
    const [isDraggingPiP, setIsDraggingPiP] = useState(false);
    const dragRef = useRef({ startX: 0, startY: 0, initialX: 20, initialY: 20 });
    const pipWindowRef = useRef(null);
    const [isOSPiPActive, setIsOSPiPActive] = useState(false);
    
    const handlePiPMouseDown = (e) => {
        setIsDraggingPiP(true);
        dragRef.current = { startX: e.clientX, startY: e.clientY, initialX: pipPosition.x, initialY: pipPosition.y };
    };

    useEffect(() => {
        const handleMouseMove = (e) => {
            if (!isDraggingPiP) return;
            const dx = dragRef.current.startX - e.clientX;
            const dy = dragRef.current.startY - e.clientY;
            setPipPosition({
                x: Math.max(10, Math.min(window.innerWidth - 300, dragRef.current.initialX + dx)),
                y: Math.max(10, Math.min(window.innerHeight - 200, dragRef.current.initialY + dy))
            });
        };
        const handleMouseUp = () => setIsDraggingPiP(false);
        if (isDraggingPiP) {
            window.addEventListener('mousemove', handleMouseMove);
            window.addEventListener('mouseup', handleMouseUp);
        }
        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isDraggingPiP]);



    // Session & Connection state
    const [session, setSession] = useState(null);
    const [loading, setLoading] = useState(true);
    const [sessionStatus, setSessionStatus] = useState('waiting'); // waiting, active, finished
    const [elapsedTime, setElapsedTime] = useState(0);
    const [currentTime, setCurrentTime] = useState(new Date());
    const [mySocketId, setMySocketId] = useState('');

    // Waiting Room state
    const [isWaitingInRoom, setIsWaitingInRoom] = useState(false);
    const [waitingParticipants, setWaitingParticipants] = useState([]);

    // Local Media state
    const [isVideoEnabled, setIsVideoEnabled] = useState(() => {
        if (typeof window !== 'undefined') return localStorage.getItem('labrec_camera') === 'true';
        return false;
    });
    const [isAudioEnabled, setIsAudioEnabled] = useState(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('labrec_mic');
            return saved !== null ? saved === 'true' : true;
        }
        return true;
    });
    const [isScreenSharing, setIsScreenSharing] = useState(false);
    const [localStream, setLocalStream] = useState(null);
    const [isLocalSpeaking, setIsLocalSpeaking] = useState(false);
    const [canDrawOnWhiteboard, setCanDrawOnWhiteboard] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);

    // Floating Draggable Video PIP Overlay States
    const [isFloatingVideoMinimized, setIsFloatingVideoMinimized] = useState(false);
    const [floatingVideoPos, setFloatingVideoPos] = useState({ x: 0, y: 0 });
    const [isDraggingFloatingVideo, setIsDraggingFloatingVideo] = useState(false);
    const floatingDragRef = useRef({ startX: 0, startY: 0, posX: 0, posY: 0 });

    // Multi-Device Mesh Remote Participants Map: socketId -> participant info
    const [remoteParticipants, setRemoteParticipants] = useState(new Map());
    const [pinnedSocketId, setPinnedSocketId] = useState(null);

    // =========================================================================
    // THREE PRESENTATION SPACES: 'vc_tiles' | 'whiteboard' | 'screen_share'
    // =========================================================================
    const [activeSpace, setActiveSpace] = useState('vc_tiles');

    // Layout & Overlay Controls (Zoom-style floating panels)
    const [showChat, setShowChat] = useState(false);
    const [isSidePanelMinimized, setIsSidePanelMinimized] = useState(false);
    const [activeSidePanelTab, setActiveSidePanelTab] = useState('chat'); // 'chat' | 'participants' | 'quiz' | 'invite'
    const [chatRecipient, setChatRecipient] = useState({ id: 'everyone', name: 'Everyone (in Meeting)' });
    const [participantSearchQuery, setParticipantSearchQuery] = useState('');

    // Live Quiz / Question State (PhysicsWallah-style)
    const [activeQuiz, setActiveQuiz] = useState(null);
    const [quizResponses, setQuizResponses] = useState({});
    const [quizDrafts, setQuizDrafts] = useState([]);

    // Floating Emoji Reactions State
    const [floatingReactions, setFloatingReactions] = useState([]);
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);

    // In-Meeting Global Search & Invite State
    const [inviteSearchQuery, setInviteSearchQuery] = useState('');
    const [inviteFilter, setInviteFilter] = useState('all'); // 'all' | 'student' | 'class' | 'group'
    const [inviteResults, setInviteResults] = useState({ students: [], classes: [], groups: [] });
    const [loadingInvites, setLoadingInvites] = useState(false);
    const [invitedMap, setInvitedMap] = useState({});

    const [showMicSettings, setShowMicSettings] = useState(false);
    const [showCamSettings, setShowCamSettings] = useState(false);
    const [showMeetingInfoModal, setShowMeetingInfoModal] = useState(false);
    const [copiedInfoField, setCopiedInfoField] = useState('');

    // Leave Meeting with Countdown state
    const [showLeaveConfirmModal, setShowLeaveConfirmModal] = useState(false);
    const [leaveCountdown, setLeaveCountdown] = useState(5);
    const [transferHostTo, setTransferHostTo] = useState('');
    const [isTransferringHost, setIsTransferringHost] = useState(false);
    const leaveIntervalRef = useRef(null);

    const [isVideoPaletteMinimized, setIsVideoPaletteMinimized] = useState(false);
    const [isControlsHidden, setIsControlsHidden] = useState(false);
    const [controlsDock, setControlsDock] = useState('bottom'); // 'bottom' | 'top' | 'left' | 'right'

    // Draggable positions
    const [videoPalettePos, setVideoPalettePos] = useState({ x: null, y: 20 });
    const isDraggingVideoPalette = useRef(false);
    const videoPaletteDragOffset = useRef({ x: 0, y: 0 });

    const [chatPos, setChatPos] = useState({ x: null, y: null });
    const isDraggingChat = useRef(false);
    const chatDragOffset = useRef({ x: 0, y: 0 });

    // Video Palette drag handlers
    const handleVideoPalettePointerDown = (e) => {
        e.stopPropagation();
        isDraggingVideoPalette.current = true;
        const currentX = videoPalettePos.x !== null ? videoPalettePos.x : (window.innerWidth - 220);
        const currentY = videoPalettePos.y;
        videoPaletteDragOffset.current = {
            x: e.clientX - currentX,
            y: e.clientY - currentY
        };
        e.currentTarget.setPointerCapture(e.pointerId);
    };

    const handleVideoPalettePointerMove = (e) => {
        if (!isDraggingVideoPalette.current) return;
        const newX = Math.max(10, Math.min(window.innerWidth - 210, e.clientX - videoPaletteDragOffset.current.x));
        const newY = Math.max(10, Math.min(window.innerHeight - 180, e.clientY - videoPaletteDragOffset.current.y));
        setVideoPalettePos({ x: newX, y: newY });
    };

    const handleVideoPalettePointerUp = () => {
        isDraggingVideoPalette.current = false;
    };

    // Chat / Participant window drag handlers
    const handleChatPointerDown = (e) => {
        e.stopPropagation();
        isDraggingChat.current = true;
        const currentX = chatPos.x !== null ? chatPos.x : (window.innerWidth - 400);
        const currentY = chatPos.y !== null ? chatPos.y : (window.innerHeight - 560);
        chatDragOffset.current = {
            x: e.clientX - currentX,
            y: e.clientY - currentY
        };
        e.currentTarget.setPointerCapture(e.pointerId);
    };

    const handleChatPointerMove = (e) => {
        if (!isDraggingChat.current) return;
        const newX = Math.max(10, Math.min(window.innerWidth - 380, e.clientX - chatDragOffset.current.x));
        const newY = Math.max(10, Math.min(window.innerHeight - 520, e.clientY - chatDragOffset.current.y));
        setChatPos({ x: newX, y: newY });
    };

    const handleChatPointerUp = () => {
        isDraggingChat.current = false;
    };

    // Chat state (Ref + State for persistent broadcast and private messages)
    const [messages, setMessages] = useState([]);
    const messagesRef = useRef([]);
    const [newMessage, setNewMessage] = useState('');
    const [unreadChatCount, setUnreadChatCount] = useState(0);

    // Device selection state
    const [availableDevices, setAvailableDevices] = useState({ cameras: [], microphones: [], speakers: [] });
    const [selectedCamera, setSelectedCamera] = useState('');
    const [selectedMicrophone, setSelectedMicrophone] = useState('');
    const [micLevel, setMicLevel] = useState(0);

    // In-Meeting Recording state
    const [isRecording, setIsRecording] = useState(false);
    const [recordingTime, setRecordingTime] = useState(0);
    const [recordedBlob, setRecordedBlob] = useState(null);
    const [showRecordingModal, setShowRecordingModal] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [isUploadingRecording, setIsUploadingRecording] = useState(false);

    // Refs
    const localStreamRef = useRef(null);
    const socketRef = useRef(null);
    const peersRef = useRef(new Map());
    const mediaRecorderRef = useRef(null);
    const recordedChunksRef = useRef([]);
    const recordingTimerRef = useRef(null);
    const recordingTimeRef = useRef(0);
    const sessionTimerRef = useRef(null);
    const chatContainerRef = useRef(null);
    const audioContextRef = useRef(null);
    const analyserRef = useRef(null);
    const micAnimFrameRef = useRef(null);
    const canvasAnimRef = useRef(null);
    const canvasIntervalRef = useRef(null);
    const recordingAudioCtxRef = useRef(null);
    const activeRoomIdRef = useRef(code);

    const activeSpaceRef = useRef(activeSpace);
    useEffect(() => { activeSpaceRef.current = activeSpace; }, [activeSpace]);

    const remoteParticipantsRef = useRef(remoteParticipants);
    useEffect(() => { remoteParticipantsRef.current = remoteParticipants; }, [remoteParticipants]);

    const isVideoEnabledRef = useRef(isVideoEnabled);
    useEffect(() => { isVideoEnabledRef.current = isVideoEnabled; }, [isVideoEnabled]);

    const isAudioEnabledRef = useRef(isAudioEnabled);
    useEffect(() => { isAudioEnabledRef.current = isAudioEnabled; }, [isAudioEnabled]);

    const micLevelRef = useRef(micLevel);
    useEffect(() => { micLevelRef.current = micLevel; }, [micLevel]);

    const isLocalSpeakingRef = useRef(isLocalSpeaking);
    useEffect(() => { isLocalSpeakingRef.current = isLocalSpeaking; }, [isLocalSpeaking]);

    const isInstructor = user?.role === 'instructor' || user?.role === 'admin' || user?.role === 'principal' || user?.role === 'lab_assistant';

    // Sync initial drawing permission with role
    useEffect(() => {
        if (isInstructor) {
            setCanDrawOnWhiteboard(true);
        }
    }, [isInstructor]);

    // Auto-minimize floating video for participants when in whiteboard or screen share
    useEffect(() => {
        if (!isInstructor && (activeSpace === 'whiteboard' || activeSpace === 'screen_share')) {
            setIsFloatingVideoMinimized(true);
        }
    }, [activeSpace, isInstructor]);

    // Fullscreen listeners
    useEffect(() => {
        const handleFsChange = () => {
            setIsFullscreen(!!document.fullscreenElement);
        };
        document.addEventListener('fullscreenchange', handleFsChange);
        return () => document.removeEventListener('fullscreenchange', handleFsChange);
    }, []);

    const toggleFullscreen = () => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(err => {
                console.warn('Fullscreen error:', err);
            });
        } else {
            if (document.exitFullscreen) {
                document.exitFullscreen();
            }
        }
    };

    // Floating video drag handlers
    const handleFloatingDragStart = (e) => {
        setIsDraggingFloatingVideo(true);
        floatingDragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            posX: floatingVideoPos.x,
            posY: floatingVideoPos.y
        };

        const handleMouseMove = (moveEvent) => {
            const dx = moveEvent.clientX - floatingDragRef.current.startX;
            const dy = moveEvent.clientY - floatingDragRef.current.startY;
            setFloatingVideoPos({
                x: floatingDragRef.current.posX + dx,
                y: floatingDragRef.current.posY + dy
            });
        };

        const handleMouseUp = () => {
            setIsDraggingFloatingVideo(false);
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
    };

    // Standard STUN servers for WebRTC mesh
    const iceServers = {
        iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            { urls: 'stun:stun2.l.google.com:19302' }
        ]
    };

    // Calculate passcode
    
    const getDisplayRoomCode = () => {
        if (session?.questionsAsked?.formattedRoomCode) return session.questionsAsked.formattedRoomCode;
        if (session?.questionsAsked?.roomCode) {
            const rc = session.questionsAsked.roomCode;
            return rc.length === 10 ? `${rc.slice(0, 3)}-${rc.slice(3, 6)}-${rc.slice(6)}` : rc;
        }
        const raw = (code || '').replace(/[^0-9]/g, '');
        if (raw.length === 10) {
            return `${raw.slice(0, 3)}-${raw.slice(3, 6)}-${raw.slice(6)}`;
        }
        if (session?.id) {
            const num = Math.abs(session.id.split('').reduce((acc, c) => (acc * 31 + c.charCodeAt(0)) % 9000000000, 1000000000)).toString();
            return `${num.slice(0, 3)}-${num.slice(3, 6)}-${num.slice(6)}`;
        }
        return code;
    };

    const getDisplayPasscode = () => {
        if (session?.questionsAsked?.passcode) return session.questionsAsked.passcode;
        const targetStr = session?.id || code || 'default';
        const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz';
        let passcode = '';
        let hash = targetStr.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
        for (let i = 0; i < 8; i++) {
            hash = (hash * 9301 + 49297) % 233280;
            passcode += chars.charAt(Math.floor((hash / 233280) * chars.length));
        }
        return passcode;
    };

    const meetingPasscode = getDisplayPasscode();
    const displayRoomCode = getDisplayRoomCode();


    // ===========================================
    // 1. INITIALIZATION & LIFECYCLE
    // ===========================================
    useEffect(() => {
        if (!_hasHydrated) return;
        if (!isAuthenticated) {
            toast.error('Please log in to join the meeting');
            router.push('/login');
            return;
        }

        loadSession();

        const clockInterval = setInterval(() => setCurrentTime(new Date()), 1000);

        sessionTimerRef.current = setInterval(() => {
            setElapsedTime(prev => prev + 1);
        }, 1000);

        return () => {
            clearInterval(clockInterval);
            cleanup();
        };
    }, [_hasHydrated, isAuthenticated, code]);

    const cleanup = () => {
        if (sessionTimerRef.current) clearInterval(sessionTimerRef.current);
        if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
        if (leaveIntervalRef.current) clearInterval(leaveIntervalRef.current);
        if (micAnimFrameRef.current) cancelAnimationFrame(micAnimFrameRef.current);
        if (canvasAnimRef.current) cancelAnimationFrame(canvasAnimRef.current);

        if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach(track => track.stop());
        }

        peersRef.current.forEach((pc) => pc.close());
        peersRef.current.clear();

        if (socketRef.current) {
            socketRef.current.disconnect();
        }
        if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
            audioContextRef.current.close().catch(() => {});
        }
    };

    const loadSession = async () => {
        try {
            const res = await meetingAPI.getSession(code);
            const sessionData = res.data.data.session;
            setSession(sessionData);
            activeRoomIdRef.current = sessionData.id || code;

            if (sessionData.status === 'completed') {
                toast.error('This meeting session has already ended');
                setActiveMeeting(null);
                router.push('/meetings');
                return;
            }

            // Determine if student should enter waiting room
            const isHost = sessionData.hostId === user?.id || isInstructor;
            const autoAdmit = sessionData.autoStart !== false && sessionData.questionsAsked?.autoAdmit !== false;

            if (!isHost && !autoAdmit && sessionData.status !== 'in_progress') {
                setIsWaitingInRoom(true);
            }

            await meetingAPI.joinSession(sessionData.id || code).catch(() => {});
            await initializeLocalMedia();
            initializeSocket(sessionData.id || code, isHost, autoAdmit || sessionData.status === 'in_progress');

            if (sessionData.status === 'in_progress') {
                setSessionStatus('active');
                let startTime = sessionData.actualStartTime ? new Date(sessionData.actualStartTime) : null;
                if (!startTime) {
                    const localStart = sessionStorage.getItem(`meeting_start_${code}`);
                    if (localStart) {
                        startTime = new Date(localStart);
                    } else {
                        startTime = new Date();
                        sessionStorage.setItem(`meeting_start_${code}`, startTime.toISOString());
                    }
                }
                const elapsed = Math.floor((new Date() - startTime) / 1000);
                setElapsedTime(elapsed > 0 ? elapsed : 0);
            } else {
                setSessionStatus('active');
            }
        } catch (error) {
            console.error('Load session error:', error);
            toast.error('Failed to load meeting session');
            router.push('/meetings');
        } finally {
            setLoading(false);
        }
    };

    // ===========================================
    // 2. SPACE SWITCHING & PRESENTATION ENGINE
    // ===========================================
    const switchActiveSpace = (newSpace, broadcast = true) => {
        setActiveSpace(newSpace);

        if (broadcast && isInstructor && socketRef.current) {
            socketRef.current.emit('meeting:set-active-space', {
                roomId: activeRoomIdRef.current,
                space: newSpace
            });
        }

        const labels = {
            vc_tiles: 'Gallery / Video Grid',
            whiteboard: 'Collaborative Whiteboard',
            screen_share: 'Screen Presentation'
        };
        toast.success(`Maximized ${labels[newSpace] || newSpace}`, { icon: '🔲', duration: 1500 });
    };

    // ===========================================
    // 3. LOCAL MEDIA & AUDIO MONITORING
    // ===========================================
    const initializeLocalMedia = async () => {
        // Enumerate first to restore selection if possible
        await enumerateDevices();

        const savedCam = localStorage.getItem('labrec_cam_id');
        const savedMic = localStorage.getItem('labrec_mic_id');

        let stream = new MediaStream();
        
        try {
            const audioStream = await navigator.mediaDevices.getUserMedia({ 
                audio: savedMic ? { deviceId: { exact: savedMic }, echoCancellation: true, noiseSuppression: true, autoGainControl: true } : { echoCancellation: true, noiseSuppression: true, autoGainControl: true } 
            });
            audioStream.getAudioTracks().forEach(t => {
                // Audio track starts according to isAudioEnabled state
                t.enabled = isAudioEnabled;
                stream.addTrack(t);
            });
        } catch (e) {
            console.warn("Failed to get audio:", e);
        }

        if (isVideoEnabled) {
            try {
                const videoStream = await navigator.mediaDevices.getUserMedia({ 
                    video: savedCam ? { deviceId: { exact: savedCam }, width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } : { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } 
                });
                videoStream.getVideoTracks().forEach(t => stream.addTrack(t));
            } catch (e) {
                console.warn("Failed to get video:", e);
                setIsVideoEnabled(false);
                localStorage.setItem('labrec_camera', 'false');
            }
        }

        localStreamRef.current = stream;
        setLocalStream(new MediaStream(stream.getTracks()));

        if (stream.getAudioTracks().length > 0) {
            setupAudioAnalysis(stream);
        }
    };

    const setupAudioAnalysis = (stream) => {
        try {
            const audioTrack = stream.getAudioTracks()[0];
            if (!audioTrack) return;

            const AudioContext = window.AudioContext || window.webkitAudioContext;
            const audioCtx = new AudioContext();
            audioContextRef.current = audioCtx;

            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.7;
            analyserRef.current = analyser;

            const source = audioCtx.createMediaStreamSource(stream);
            source.connect(analyser);

            const bufferLength = analyser.frequencyBinCount;
            const dataArray = new Uint8Array(bufferLength);

            const updateLevel = () => {
                if (!analyserRef.current) return;
                analyserRef.current.getByteFrequencyData(dataArray);
                let sum = 0;
                for (let i = 0; i < bufferLength; i++) {
                    sum += dataArray[i];
                }
                const avg = sum / bufferLength;
                const normalized = Math.min(100, Math.round((avg / 128) * 100));
                setMicLevel(normalized);
                setIsLocalSpeaking(normalized > 18 && isAudioEnabled);

                micAnimFrameRef.current = requestAnimationFrame(updateLevel);
            };

            updateLevel();
        } catch (err) {
            console.error('Audio analysis setup error:', err);
        }
    };

    const enumerateDevices = async () => {
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const cameras = devices.filter(d => d.kind === 'videoinput');
            const microphones = devices.filter(d => d.kind === 'audioinput');
            const speakers = devices.filter(d => d.kind === 'audiooutput');

            setAvailableDevices({ cameras, microphones, speakers });

            const savedCam = localStorage.getItem('labrec_cam_id');
            const savedMic = localStorage.getItem('labrec_mic_id');

            if (savedCam && cameras.find(c => c.deviceId === savedCam)) {
                setSelectedCamera(savedCam);
            } else if (cameras.length > 0 && !selectedCamera) {
                setSelectedCamera(cameras[0].deviceId);
            }

            if (savedMic && microphones.find(m => m.deviceId === savedMic)) {
                setSelectedMicrophone(savedMic);
            } else if (microphones.length > 0 && !selectedMicrophone) {
                setSelectedMicrophone(microphones[0].deviceId);
            }
        } catch (err) {
            console.error('Enumerate devices error:', err);
        }
    };

    const toggleVideo = async () => {
        try {
            if (isVideoEnabled) {
                // Turn camera OFF: stop video tracks to turn off hardware camera light
                const videoTracks = localStreamRef.current?.getVideoTracks() || [];
                videoTracks.forEach(track => {
                    track.stop();
                    localStreamRef.current?.removeTrack(track);
                });

                peersRef.current.forEach((pc) => {
                    const sender = pc.getSenders().find(s => s.track?.kind === 'video');
                    if (sender) {
                        sender.replaceTrack(null).catch(() => {});
                    }
                });

                setIsVideoEnabled(false);
                localStorage.setItem('labrec_camera', 'false');
                socketRef.current?.emit('meeting:media-toggle', {
                    roomId: activeRoomIdRef.current,
                    isCameraOn: false,
                    isMicOn: isAudioEnabled,
                    isScreenSharing
                });
                toast('Camera turned off', { icon: '📷' });
            } else {
                // Turn camera ON: obtain new video track from mediaDevices
                const stream = await navigator.mediaDevices.getUserMedia({
                    video: selectedCamera ? { deviceId: { exact: selectedCamera } } : true,
                    audio: false
                });
                const newVideoTrack = stream.getVideoTracks()[0];
                if (newVideoTrack) {
                    if (!localStreamRef.current) {
                        localStreamRef.current = new MediaStream();
                    }
                    localStreamRef.current.addTrack(newVideoTrack);
                    setLocalStream(new MediaStream(localStreamRef.current.getTracks()));

                    peersRef.current.forEach((pc) => {
                        const sender = pc.getSenders().find(s => s.track?.kind === 'video');
                        if (sender) {
                            sender.replaceTrack(newVideoTrack).catch(() => {});
                        } else {
                            try { pc.addTrack(newVideoTrack, localStreamRef.current); } catch (e) {}
                        }
                    });

                    setIsVideoEnabled(true);
                    localStorage.setItem('labrec_camera', 'true');
                    socketRef.current?.emit('meeting:media-toggle', {
                        roomId: activeRoomIdRef.current,
                        isCameraOn: true,
                        isMicOn: isAudioEnabled,
                        isScreenSharing
                    });
                    toast('Camera turned on', { icon: '📹' });
                }
            }
        } catch (error) {
            console.error('Toggle video error:', error);
            toast.error('Could not access camera');
        }
    };

    const toggleAudio = async () => {
        try {
            if (!localStreamRef.current || localStreamRef.current.getAudioTracks().length === 0) {
                const stream = await navigator.mediaDevices.getUserMedia({
                    audio: selectedMicrophone ? { deviceId: { exact: selectedMicrophone } } : true,
                    video: false
                });
                const newAudioTrack = stream.getAudioTracks()[0];
                localStreamRef.current.addTrack(newAudioTrack);
                setLocalStream(new MediaStream(localStreamRef.current.getTracks()));

                setupAudioAnalysis(localStreamRef.current);

                peersRef.current.forEach((pc) => {
                    const sender = pc.getSenders().find(s => s.track?.kind === 'audio');
                    if (sender) {
                        sender.replaceTrack(newAudioTrack);
                    } else {
                        pc.addTrack(newAudioTrack, localStreamRef.current);
                    }
                });
            }

            const audioTrack = localStreamRef.current?.getAudioTracks()[0];
            if (audioTrack) {
                const nextState = !audioTrack.enabled;
                audioTrack.enabled = nextState;
                setIsAudioEnabled(nextState);
                localStorage.setItem('labrec_mic', nextState.toString());

                socketRef.current?.emit('meeting:media-toggle', {
                    roomId: activeRoomIdRef.current,
                    isCameraOn: isVideoEnabled,
                    isMicOn: nextState,
                    isScreenSharing
                });
            }
        } catch (error) {
            console.error('Toggle audio error:', error);
            toast.error('Could not access microphone');
        }
    };

    const switchCamera = async (deviceId) => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { deviceId: { exact: deviceId } },
                audio: false
            });
            const newTrack = stream.getVideoTracks()[0];
            const oldTrack = localStreamRef.current?.getVideoTracks()[0];

            if (oldTrack) {
                localStreamRef.current.removeTrack(oldTrack);
                oldTrack.stop();
            }
            if (localStreamRef.current) {
                localStreamRef.current.addTrack(newTrack);
                setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
            }

            peersRef.current.forEach(async (pc) => {
                const sender = pc.getSenders().find(s => s.track?.kind === 'video');
                if (sender) await sender.replaceTrack(newTrack);
            });

            setSelectedCamera(deviceId);
            localStorage.setItem('labrec_cam_id', deviceId);
            newTrack.enabled = isVideoEnabled;
            toast.success('Camera switched');
        } catch (error) {
            console.error('Error switching camera:', error);
            toast.error('Failed to switch camera');
        }
    };

    const switchMicrophone = async (deviceId) => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: { deviceId: { exact: deviceId } },
                video: false
            });
            const newTrack = stream.getAudioTracks()[0];
            const oldTrack = localStreamRef.current?.getAudioTracks()[0];

            if (oldTrack) {
                localStreamRef.current.removeTrack(oldTrack);
                oldTrack.stop();
            }
            if (localStreamRef.current) {
                localStreamRef.current.addTrack(newTrack);
                setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
            }

            peersRef.current.forEach(async (pc) => {
                const sender = pc.getSenders().find(s => s.track?.kind === 'audio');
                if (sender) await sender.replaceTrack(newTrack);
            });

            setupAudioAnalysis(localStreamRef.current);
            setSelectedMicrophone(deviceId);
            localStorage.setItem('labrec_mic_id', deviceId);
            newTrack.enabled = isAudioEnabled;
            toast.success('Microphone switched');
        } catch (error) {
            console.error('Error switching microphone:', error);
            toast.error('Failed to switch microphone');
        }
    };

    const toggleScreenShare = async () => {
        try {
            if (isScreenSharing) {
                const currentVideo = localStreamRef.current?.getVideoTracks()[0];
                if (currentVideo) {
                    currentVideo.stop();
                    localStreamRef.current?.removeTrack(currentVideo);
                }
                setIsScreenSharing(false);
                await switchCamera(selectedCamera || '');
                if (activeSpace === 'screen_share') {
                    switchActiveSpace('vc_tiles');
                }
                socketRef.current?.emit('meeting:media-toggle', {
                    roomId: activeRoomIdRef.current,
                    isCameraOn: isVideoEnabled,
                    isMicOn: isAudioEnabled,
                    isScreenSharing: false
                });
                toast.success('Screen share stopped');
            } else {
                if (!navigator.mediaDevices?.getDisplayMedia) {
                    toast.error('Screen sharing is not supported in this browser. Please use Safari on iPadOS 13+ or desktop browser.');
                    return;
                }

                // Detect iPad / iOS / Mobile to provide clean compatible constraints (WebKit rejects 'cursor' constraint)
                const isIOSorIPad = typeof navigator !== 'undefined' && (
                    /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
                    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
                );
                const isMobile = isIOSorIPad || (typeof navigator !== 'undefined' && /Android|webOS|Mobile/i.test(navigator.userAgent));

                let screenStream;
                try {
                    // Try optimal constraints for desktop or minimal clean constraints for iPad/mobile
                    screenStream = await navigator.mediaDevices.getDisplayMedia(
                        isMobile || isIOSorIPad
                            ? { video: true, audio: false }
                            : { video: { cursor: 'always' }, audio: false }
                    );
                } catch (constraintErr) {
                    // Fallback to basic { video: true } if complex constraints fail
                    console.warn('Retrying screen share with basic constraints for iPad/Mobile:', constraintErr);
                    screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
                }

                const screenTrack = screenStream?.getVideoTracks()[0];
                if (!screenTrack) {
                    toast.error('No video track found in screen share');
                    return;
                }

                screenTrack.onended = () => {
                    setIsScreenSharing(false);
                    if (activeSpace === 'screen_share') {
                        switchActiveSpace('vc_tiles');
                    }
                    switchCamera(selectedCamera || '');
                    socketRef.current?.emit('meeting:media-toggle', {
                        roomId: activeRoomIdRef.current,
                        isCameraOn: isVideoEnabled,
                        isMicOn: isAudioEnabled,
                        isScreenSharing: false
                    });
                };

                if (!localStreamRef.current) {
                    localStreamRef.current = new MediaStream();
                }
                const oldVideoTrack = localStreamRef.current.getVideoTracks()[0];
                if (oldVideoTrack) {
                    oldVideoTrack.stop();
                    localStreamRef.current.removeTrack(oldVideoTrack);
                }
                localStreamRef.current.addTrack(screenTrack);
                setLocalStream(new MediaStream(localStreamRef.current.getTracks()));

                peersRef.current.forEach(async (pc) => {
                    try {
                        const sender = pc.getSenders().find(s => s.track?.kind === 'video');
                        if (sender) {
                            await sender.replaceTrack(screenTrack);
                        } else {
                            pc.addTrack(screenTrack, localStreamRef.current);
                        }
                    } catch (peerErr) {
                        console.warn('Error updating peer screen track:', peerErr);
                    }
                });

                setIsScreenSharing(true);
                setIsVideoEnabled(true);
                switchActiveSpace('screen_share');

                socketRef.current?.emit('meeting:media-toggle', {
                    roomId: activeRoomIdRef.current,
                    isCameraOn: true,
                    isMicOn: isAudioEnabled,
                    isScreenSharing: true
                });
                toast.success('Screen sharing started');
            }
        } catch (error) {
            if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') {
                console.error('Screen share error:', error);
                toast.error('Could not start screen share: ' + (error.message || 'Permission denied'));
            }
        }
    };

    // ===========================================
    // 4. MULTI-DEVICE MESH WEBRTC SIGNALING
    // ===========================================
    const createPeerConnection = (targetSocketId, isInitiator = false) => {
        if (peersRef.current.has(targetSocketId)) {
            const existingPc = peersRef.current.get(targetSocketId);
            if (existingPc.signalingState !== 'closed') {
                return existingPc;
            }
        }

        const pc = new RTCPeerConnection(iceServers);
        peersRef.current.set(targetSocketId, pc);

        if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach((track) => {
                try {
                    pc.addTrack(track, localStreamRef.current);
                } catch (e) {}
            });
        }

        pc.onicecandidate = (event) => {
            if (event.candidate && socketRef.current) {
                socketRef.current.emit('meeting:signal', {
                    targetSocketId,
                    signal: {
                        type: 'ice-candidate',
                        candidate: event.candidate
                    }
                });
            }
        };

        pc.ontrack = (event) => {
            setRemoteParticipants(prev => {
                const next = new Map(prev);
                const current = next.get(targetSocketId) || {
                    socketId: targetSocketId,
                    stream: new MediaStream(),
                    name: 'Participant',
                    role: 'student',
                    isCameraOn: true,
                    isMicOn: true,
                    isScreenSharing: false,
                    canDraw: false
                };

                // Add the new track to the existing stream
                if (event.streams && event.streams[0]) {
                    current.stream = event.streams[0];
                } else {
                    // Create a new stream reference so React re-renders VideoTile
                    const newStream = new MediaStream(current.stream ? current.stream.getTracks() : []);
                    if (!newStream.getTracks().find(t => t.id === event.track.id)) {
                        newStream.addTrack(event.track);
                    }
                    current.stream = newStream;
                }

                next.set(targetSocketId, { ...current });
                return next;
            });
        };

        let isNegotiating = false;
        pc.onnegotiationneeded = async () => {
            try {
                if (isNegotiating || pc.signalingState !== 'stable') return;
                isNegotiating = true;
                const offer = await pc.createOffer();
                if (pc.signalingState !== 'stable') return;
                await pc.setLocalDescription(offer);
                socketRef.current?.emit('meeting:signal', {
                    targetSocketId,
                    signal: {
                        type: 'offer',
                        sdp: offer
                    }
                });
            } catch (err) {
                console.warn('WebRTC negotiation note:', err.message || err);
            } finally {
                isNegotiating = false;
            }
        };

        return pc;
    };

    const initializeSocket = (canonicalRoomId, isHost, directAdmit) => {
        const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || process.env.NEXT_PUBLIC_API_URL || (typeof window !== 'undefined' && window.location.hostname === 'localhost' ? 'http://localhost:5001' : (typeof window !== 'undefined' ? window.location.origin : ''));
        const socket = io(socketUrl, {
            path: '/socket.io',
            transports: ['websocket', 'polling'],
            auth: (cb) => cb({ token: useAuthStore.getState().accessToken || null })
        });
        socketRef.current = socket;

        socket.on('connect', () => {
            setMySocketId(socket.id);

            if (!isHost && !directAdmit) {
                socket.emit('meeting:join-waiting-room', {
                    roomId: canonicalRoomId,
                    user: {
                        id: user?.id,
                        firstName: user?.firstName,
                        lastName: user?.lastName,
                        username: user?.username,
                        role: user?.role
                    }
                });
            } else {
                socket.emit('meeting:join', {
                    roomId: canonicalRoomId,
                    user: {
                        id: user?.id,
                        firstName: user?.firstName,
                        lastName: user?.lastName,
                        username: user?.username,
                        role: user?.role
                    },
                    isCameraOn: isVideoEnabled,
                    isMicOn: isAudioEnabled,
                    isScreenSharing
                });
            }
        });

        // Presentation Space synchronization from host
        socket.on('meeting:active-space-changed', ({ space, senderSocketId }) => {
            if (senderSocketId !== socket.id) {
                setActiveSpace(space);
                const labels = {
                    vc_tiles: 'Gallery',
                    whiteboard: 'Whiteboard',
                    screen_share: 'Screen Share'
                };
                toast(`Host switched presentation to ${labels[space] || space}`, { icon: '📺', duration: 2500 });
            }
        });

        // Waiting room status from server
        socket.on('meeting:waiting-status', ({ isWaiting }) => {
            setIsWaitingInRoom(isWaiting);
        });

        // Admitted by host
        socket.on('meeting:admitted', () => {
            setIsWaitingInRoom(false);
            toast.success('You have been admitted to the meeting room!', { icon: '🎉' });
            socket.emit('meeting:join', {
                roomId: canonicalRoomId,
                user: {
                    id: user?.id,
                    firstName: user?.firstName,
                    lastName: user?.lastName,
                    username: user?.username,
                    role: user?.role
                },
                isCameraOn: isVideoEnabled,
                isMicOn: isAudioEnabled,
                isScreenSharing
            });
        });

        // Denied by host
        socket.on('meeting:denied', () => {
            toast.error('The host has denied entry to this session');
            cleanup();
            router.push('/meetings');
        });

        // Waiting participants list for host
        socket.on('meeting:waiting-users', ({ waiting }) => {
            setWaitingParticipants(waiting || []);
        });

        // Received current list of peers in room
        socket.on('meeting:room-users', async ({ participants, yourSocketId }) => {
            setMySocketId(yourSocketId);
            const otherParticipants = (participants || []).filter(p => p.socketId !== yourSocketId);

            otherParticipants.forEach((participant) => {
                setRemoteParticipants(prev => {
                    const next = new Map(prev);
                    next.set(participant.socketId, {
                        ...participant,
                        canDraw: participant.role === 'instructor' || participant.role === 'admin' || participant.role === 'principal'
                    });
                    return next;
                });

                createPeerConnection(participant.socketId, true);
            });
        });

        // A new device / user joined the room
        socket.on('meeting:user-joined', ({ participant }) => {
            if (participant.socketId === socket.id) return;
            setRemoteParticipants(prev => {
                const next = new Map(prev);
                next.set(participant.socketId, {
                    ...participant,
                    canDraw: participant.role === 'instructor' || participant.role === 'admin' || participant.role === 'principal'
                });
                return next;
            });
            toast(`${participant.name} joined the meeting`, { icon: '👋', duration: 2500 });
        });

        // Direct WebRTC signaling packet received
        socket.on('meeting:signal', async ({ fromSocketId, signal }) => {
            if (!signal || !fromSocketId) return;

            try {
                if (signal.type === 'offer') {
                    const pc = createPeerConnection(fromSocketId, false);
                    if (pc.signalingState !== 'stable') {
                        await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
                    }
                    await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
                    const answer = await pc.createAnswer();
                    await pc.setLocalDescription(answer);
                    socket.emit('meeting:signal', {
                        targetSocketId: fromSocketId,
                        signal: {
                            type: 'answer',
                            sdp: answer
                        }
                    });
                } else if (signal.type === 'answer') {
                    const pc = peersRef.current.get(fromSocketId);
                    if (pc && pc.signalingState !== 'stable') {
                        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
                    }
                } else if (signal.type === 'ice-candidate') {
                    const pc = peersRef.current.get(fromSocketId);
                    if (pc && signal.candidate) {
                        await pc.addIceCandidate(new RTCIceCandidate(signal.candidate)).catch(() => {});
                    }
                }
            } catch (err) {
                console.warn('Signal handling note:', err.message || err);
            }
        });

        // Remote peer media toggle (camera/mic/screen)
        socket.on('meeting:media-toggle', ({ socketId, isCameraOn, isMicOn, isScreenSharing }) => {
            setRemoteParticipants(prev => {
                const next = new Map(prev);
                if (next.has(socketId)) {
                    const current = next.get(socketId);
                    next.set(socketId, {
                        ...current,
                        isCameraOn: isCameraOn !== undefined ? isCameraOn : current.isCameraOn,
                        isMicOn: isMicOn !== undefined ? isMicOn : current.isMicOn,
                        isScreenSharing: isScreenSharing !== undefined ? isScreenSharing : current.isScreenSharing
                    });
                }
                return next;
            });
        });

        // Remote Host Control Actions
        socket.on('meeting:host-action', ({ action, value }) => {
            if (action === 'mute-mic') {
                const audioTrack = localStreamRef.current?.getAudioTracks()[0];
                if (audioTrack) audioTrack.enabled = false;
                setIsAudioEnabled(false);
                socketRef.current?.emit('meeting:media-toggle', {
                    roomId: canonicalRoomId,
                    isCameraOn: isVideoEnabled,
                    isMicOn: false,
                    isScreenSharing
                });
                toast('Host muted your microphone', { icon: '🔇' });
            } else if (action === 'unmute-mic') {
                toast('Host requested you to unmute your microphone', { icon: '🎙️' });
            } else if (action === 'stop-video') {
                const videoTrack = localStreamRef.current?.getVideoTracks()[0];
                if (videoTrack) videoTrack.enabled = false;
                setIsVideoEnabled(false);
                socketRef.current?.emit('meeting:media-toggle', {
                    roomId: canonicalRoomId,
                    isCameraOn: false,
                    isMicOn: isAudioEnabled,
                    isScreenSharing
                });
                toast('Host stopped your camera', { icon: '📷' });
            } else if (action === 'start-video') {
                toast('Host requested you to start your camera', { icon: '🎥' });
            } else if (action === 'stop-screen') {
                if (isScreenSharing) {
                    toggleScreenShare();
                    toast('Host stopped your screen sharing', { icon: '🖥️' });
                }
            } else if (action === 'toggle-draw') {
                setCanDrawOnWhiteboard(prev => {
                    const next = value !== undefined ? value : !prev;
                    toast(next ? 'Host enabled your whiteboard drawing access' : 'Host disabled your whiteboard drawing access', { icon: '✏️' });
                    return next;
                });
            }
        });

        // Peer left
        socket.on('meeting:user-left', ({ socketId }) => {
            if (peersRef.current.has(socketId)) {
                peersRef.current.get(socketId).close();
                peersRef.current.delete(socketId);
            }
            setRemoteParticipants(prev => {
                const next = new Map(prev);
                next.delete(socketId);
                return next;
            });
            if (pinnedSocketId === socketId) setPinnedSocketId(null);
        });

        // In-meeting Chat messages (persistent)
        socket.on('meeting:chat-message', (message) => {
            messagesRef.current = [...messagesRef.current, message];
            setMessages([...messagesRef.current]);
            if (!showChat) {
                setUnreadChatCount(prev => prev + 1);
            }
            setTimeout(() => {
                if (chatContainerRef.current) {
                    chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
                }
            }, 100);
        });

        // Floating Emoji Reactions
        socket.on('meeting:reaction', (reaction) => {
            const count = 6;
            const newParticles = [];
            const baseLeft = Math.floor(Math.random() * 60) + 20;

            for (let i = 0; i < count; i++) {
                newParticles.push({
                    id: `${reaction.id || Date.now()}-p-${i}-${Math.random()}`,
                    emoji: reaction.emoji,
                    userName: i === 0 ? reaction.userName : null,
                    left: baseLeft + (Math.random() * 14 - 7),
                    driftX: (Math.random() * 80 - 40),
                    scale: 0.9 + Math.random() * 0.8,
                    duration: 2.0 + Math.random() * 0.8,
                    delay: i * 0.08
                });
            }

            setFloatingReactions(prev => [...prev.slice(-30), ...newParticles]);
        });

        // Live Quiz / Questions (PhysicsWallah-style)
        socket.on('meeting:quiz-start', (quiz) => {
            setActiveQuiz(quiz);
            setQuizResponses(prev => ({ ...prev, [quiz.id]: [] }));
            setActiveSidePanelTab('quiz');
            setShowChat(true);
            toast(`🚀 Live Question: ${quiz.question}`, { icon: '❓', duration: 4000 });
        });

        socket.on('meeting:quiz-answer', (answer) => {
            setQuizResponses(prev => {
                const list = prev[answer.quizId] || [];
                if (list.some(r => r.userId === answer.userId)) return prev;
                return {
                    ...prev,
                    [answer.quizId]: [...list, answer]
                };
            });
        });

        socket.on('meeting:quiz-end', ({ quizId, summary }) => {
            setActiveQuiz(prev => (prev?.id === quizId ? { ...prev, isEnded: true } : prev));
            toast('Live question closed. Reviewing class leaderboard!', { icon: '🏆' });
        });

        // Meeting ended
        socket.on('meeting:session-ended', () => {
            toast.success('Meeting has ended');
            setActiveMeeting(null);
            cleanup();
            router.push('/meetings');
        });
    };

    // ===========================================
    // 5. HOST CONTROLS, WAITING ROOM & CHAT
    // ===========================================
    const handleAdmitUser = (targetSocketId) => {
        socketRef.current?.emit('meeting:admit-user', {
            roomId: activeRoomIdRef.current,
            targetSocketId
        });
        toast.success('Participant admitted to meeting');
    };

    const handleAdmitAll = () => {
        socketRef.current?.emit('meeting:admit-user', {
            roomId: activeRoomIdRef.current,
            targetSocketId: 'all'
        });
        toast.success('All waiting participants admitted');
    };

    const handleDenyUser = (targetSocketId) => {
        socketRef.current?.emit('meeting:deny-user', {
            roomId: activeRoomIdRef.current,
            targetSocketId
        });
        toast('Participant denied entry', { icon: '🚫' });
    };

    const handleHostMuteParticipant = (targetSocketId, currentMicState) => {
        socketRef.current?.emit('meeting:host-control', {
            roomId: activeRoomIdRef.current,
            targetSocketId,
            action: currentMicState ? 'mute-mic' : 'unmute-mic'
        });
        toast.success(currentMicState ? 'Mute signal sent' : 'Unmute request sent');
    };

    const handleHostVideoParticipant = (targetSocketId, currentVideoState) => {
        socketRef.current?.emit('meeting:host-control', {
            roomId: activeRoomIdRef.current,
            targetSocketId,
            action: currentVideoState ? 'stop-video' : 'start-video'
        });
        toast.success(currentVideoState ? 'Stop video signal sent' : 'Start video request sent');
    };

    const handleHostStopScreen = (targetSocketId) => {
        socketRef.current?.emit('meeting:host-control', {
            roomId: activeRoomIdRef.current,
            targetSocketId,
            action: 'stop-screen'
        });
        toast.success('Stop screen share signal sent');
    };

    const handleHostToggleDraw = (targetSocketId, currentDrawState) => {
        socketRef.current?.emit('meeting:host-control', {
            roomId: activeRoomIdRef.current,
            targetSocketId,
            action: 'toggle-draw',
            value: !currentDrawState
        });
        setRemoteParticipants(prev => {
            const next = new Map(prev);
            if (next.has(targetSocketId)) {
                const current = next.get(targetSocketId);
                next.set(targetSocketId, { ...current, canDraw: !currentDrawState });
            }
            return next;
        });
        toast.success(!currentDrawState ? 'Drawing permission enabled' : 'Drawing permission revoked');
    };

    const handleHostMuteAll = () => {
        socketRef.current?.emit('meeting:host-control', {
            roomId: activeRoomIdRef.current,
            targetSocketId: 'all',
            action: 'mute-mic'
        });
        toast.success('Muted all participants');
    };

    const handleOpenDirectChat = (participant) => {
        setChatRecipient({
            id: participant.socketId || participant.id || participant.userId,
            name: participant.name
        });
        setActiveSidePanelTab('chat');
        setShowChat(true);
        setUnreadChatCount(0);
    };

    const sendChatMessage = (e) => {
        e.preventDefault();
        if (!newMessage.trim()) return;

        const messageData = {
            id: `msg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            senderId: user?.id || socketRef.current?.id,
            senderSocketId: socketRef.current?.id,
            sender: user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username : 'User',
            senderRole: user?.role,
            text: newMessage.trim(),
            time: formatTime(new Date()),
            recipientId: chatRecipient.id,
            recipientName: chatRecipient.name
        };

        socketRef.current?.emit('meeting:chat-message', {
            roomId: activeRoomIdRef.current,
            message: messageData
        });

        setNewMessage('');
    };

    const handleShareInviteInChat = () => {
        const currentRoomCode = displayRoomCode || code || '';
        const roomFormatted = formatRoomCode(currentRoomCode);
        const pass = meetingPasscode || 'k8m2px9a';
        const inviteTxt = `📋 Meeting Invitation:\n• Room ID: ${roomFormatted}\n• Passcode: ${pass}\n• Join Link: ${typeof window !== 'undefined' ? window.location.origin : ''}/meeting/${currentRoomCode}`;
        
        const messageData = {
            id: Date.now().toString(),
            sender: user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username : 'Host',
            senderId: user?.id,
            senderSocketId: mySocketId,
            time: formatTime(new Date()),
            text: inviteTxt,
            recipientId: 'everyone',
            recipientName: 'Everyone (in Meeting)'
        };

        socketRef.current?.emit('meeting:chat-message', {
            roomId: activeRoomIdRef.current,
            message: messageData
        });
        setMessages(prev => [...prev, messageData]);
        toast.success('Meeting invitation shared in chat!', { icon: '📋' });
    };

    const searchGlobalTargets = async (query) => {
        if (!query || query.trim().length < 1) {
            setInviteResults({ students: [], classes: [], groups: [] });
            return;
        }
        setLoadingInvites(true);
        try {
            const res = await meetingAPI.searchTargets({ q: query.trim(), type: inviteFilter });
            setInviteResults(res.data.data || { students: [], classes: [], groups: [] });
        } catch (err) {
            console.error('Invite target search error:', err);
        } finally {
            setLoadingInvites(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            if (inviteSearchQuery) {
                searchGlobalTargets(inviteSearchQuery);
            }
        }, 300);
        return () => clearTimeout(timer);
    }, [inviteSearchQuery, inviteFilter]);

    const handleSendMeetingInvite = async (targetType, targetId, targetName) => {
        try {
            const meetingIdToUse = session?.id || code;
            await meetingAPI.sendInvite(meetingIdToUse, {
                targetType,
                targetId,
                message: `${user?.firstName || 'Host'} has invited you to join the live meeting "${session?.title || 'Online Meeting'}".`
            });
            setInvitedMap(prev => ({ ...prev, [targetId]: true }));
            toast.success(`Invite sent to ${targetName}!`, { icon: '🚀' });
        } catch (err) {
            console.error('Send invite error:', err);
            toast.error(err.response?.data?.message || 'Failed to send invite');
        }
    };

    const visibleMessages = messages.filter(m => {
        if (!m.recipientId || m.recipientId === 'everyone') return true;
        const myId = user?.id;
        const mySocket = socketRef.current?.id;
        return m.senderId === myId || m.senderSocketId === mySocket || m.recipientId === myId || m.recipientId === mySocket;
    });

    // =========================================================================
    // ROBUST MEETING RECORDING ENGINE (WebAudio Multi-Track & Presentation Capture)
    // =========================================================================
    const getMeetingRecordingFilename = (ext = 'webm') => {
        const rawTitle = session?.title || session?.questionsAsked?.sessionTitle || session?.submission?.assignment?.title || 'Meeting';
        const safeTitle = rawTitle.replace(/[^a-zA-Z0-9_\-\s]/g, '').trim().replace(/\s+/g, '_');
        const dateStr = new Date().toISOString().slice(0, 10);
        return `${safeTitle || 'Meeting'}_${dateStr}_${Date.now()}.${ext}`;
    };

    const createCompositeRecordStream = () => {
        const stream = new MediaStream();

        // =====================================================================
        // 1. ADVANCED NOISE-FREE MULTI-TRACK AUDIO MIXER VIA WEB AUDIO API
        // =====================================================================
        try {
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            if (AudioContextClass) {
                const audioCtx = new AudioContextClass();
                recordingAudioCtxRef.current = audioCtx;
                if (audioCtx.state === 'suspended') {
                    audioCtx.resume().catch(() => {});
                }
                const audioDest = audioCtx.createMediaStreamDestination();

                // Highpass Filter (85 Hz, Q=0.7) - removes low-end rumble & AC electrical 50/60Hz hum
                const highpass = audioCtx.createBiquadFilter();
                highpass.type = 'highpass';
                highpass.frequency.setValueAtTime(85, audioCtx.currentTime);
                highpass.Q.setValueAtTime(0.7, audioCtx.currentTime);

                // Lowpass Filter (7500 Hz, Q=0.7) - removes high-frequency hiss / static
                const lowpass = audioCtx.createBiquadFilter();
                lowpass.type = 'lowpass';
                lowpass.frequency.setValueAtTime(7500, audioCtx.currentTime);
                lowpass.Q.setValueAtTime(0.7, audioCtx.currentTime);

                // Dynamics Compressor - compresses dynamic range and squashes low level noise floor
                const compressor = audioCtx.createDynamicsCompressor();
                compressor.threshold.setValueAtTime(-45, audioCtx.currentTime);
                compressor.knee.setValueAtTime(30, audioCtx.currentTime);
                compressor.ratio.setValueAtTime(10, audioCtx.currentTime);
                compressor.attack.setValueAtTime(0.003, audioCtx.currentTime);
                compressor.release.setValueAtTime(0.25, audioCtx.currentTime);

                // Connect audio filter chain: highpass -> lowpass -> compressor -> audioDest
                highpass.connect(lowpass);
                lowpass.connect(compressor);
                compressor.connect(audioDest);

                // Mix local microphone audio
                if (localStreamRef.current && localStreamRef.current.getAudioTracks().length > 0) {
                    try {
                        const localAudioTrack = localStreamRef.current.getAudioTracks()[0];
                        if (localAudioTrack && localAudioTrack.readyState === 'live') {
                            const localSource = audioCtx.createMediaStreamSource(new MediaStream([localAudioTrack]));
                            const localGain = audioCtx.createGain();
                            localGain.gain.setValueAtTime(1.0, audioCtx.currentTime);
                            localSource.connect(localGain);
                            localGain.connect(highpass);
                        }
                    } catch (e) {
                        console.log('Error mixing local audio track:', e);
                    }
                }

                // Mix all remote participants' audio
                const remotes = remoteParticipantsRef.current || [];
                remotes.forEach((p) => {
                    if (p.stream && p.stream.getAudioTracks().length > 0) {
                        try {
                            const remoteAudioTrack = p.stream.getAudioTracks()[0];
                            if (remoteAudioTrack && remoteAudioTrack.readyState === 'live') {
                                const remoteSource = audioCtx.createMediaStreamSource(new MediaStream([remoteAudioTrack]));
                                const remoteGain = audioCtx.createGain();
                                remoteGain.gain.setValueAtTime(1.0, audioCtx.currentTime);
                                remoteSource.connect(remoteGain);
                                remoteGain.connect(highpass);
                            }
                        } catch (e) {
                            console.log('Error mixing remote audio track:', e);
                        }
                    }
                });

                const mixedAudioTrack = audioDest.stream.getAudioTracks()[0];
                if (mixedAudioTrack) {
                    stream.addTrack(mixedAudioTrack);
                }
            }
        } catch (audioErr) {
            console.error('AudioContext mixer fallback:', audioErr);
            if (localStreamRef.current && localStreamRef.current.getAudioTracks().length > 0) {
                stream.addTrack(localStreamRef.current.getAudioTracks()[0].clone());
            }
        }

        // =====================================================================
        // 2. REAL-TIME MULTI-SPACE COMPOSITE CANVAS ENGINE (1280x720 30FPS)
        // Captures Whiteboard, Screen Share, and All Video Feeds dynamically!
        // =====================================================================
        const canvas = document.createElement('canvas');
        canvas.width = 1280;
        canvas.height = 720;
        const ctx = canvas.getContext('2d', { alpha: false });

        let frame = 0;
        const title = session?.title || session?.questionsAsked?.sessionTitle || session?.submission?.assignment?.title || 'Meeting Session Recording';
        const roomCode = displayRoomCode || code;

        // Helper: Rounded rectangle drawer
        const drawRoundedRect = (c, x, y, width, height, radius) => {
            c.beginPath();
            c.moveTo(x + radius, y);
            c.lineTo(x + width - radius, y);
            c.quadraticCurveTo(x + width, y, x + width, y + radius);
            c.lineTo(x + width, y + height - radius);
            c.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
            c.lineTo(x + radius, y + height);
            c.quadraticCurveTo(x, y + height, x, y + height - radius);
            c.lineTo(x, y + radius);
            c.quadraticCurveTo(x, y, x + radius, y);
            c.closePath();
        };

        const draw = () => {
            frame++;
            const currentSpace = activeSpaceRef.current || 'vc_tiles';
            const currentMic = micLevelRef.current || 0;
            const currentRecTime = recordingTimeRef.current || 0;

            // 1. Base Background
            ctx.fillStyle = '#090d16';
            ctx.fillRect(0, 0, 1280, 720);

            // 2. Primary Content Rendering (Whiteboard vs Screen Share vs Video Gallery)
            if (currentSpace === 'whiteboard') {
                // =============================================================
                // SPACE A: WHITEBOARD ACTIVE
                // =============================================================
                // Crisp Whiteboard board canvas
                const wbX = 16, wbY = 56, wbW = 1248, wbH = 648;
                ctx.fillStyle = '#ffffff';
                drawRoundedRect(ctx, wbX, wbY, wbW, wbH, 16);
                ctx.fill();

                // Find active whiteboard canvas
                const wbCanvas = document.querySelector('#main-whiteboard-canvas') ||
                                 document.querySelector('canvas.whiteboard-canvas') ||
                                 document.querySelector('#whiteboard-container canvas') ||
                                 document.querySelector('canvas');

                if (wbCanvas && wbCanvas.width > 0 && wbCanvas.height > 0) {
                    try {
                        ctx.save();
                        drawRoundedRect(ctx, wbX, wbY, wbW, wbH, 16);
                        ctx.clip();
                        ctx.drawImage(wbCanvas, wbX, wbY, wbW, wbH);
                        ctx.restore();
                    } catch (wbErr) {}
                } else {
                    ctx.fillStyle = '#64748b';
                    ctx.font = 'bold 24px system-ui, sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillText('✏️ Interactive Whiteboard Active', 640, 360);
                }

                // Border around whiteboard
                ctx.strokeStyle = '#334155';
                ctx.lineWidth = 2;
                drawRoundedRect(ctx, wbX, wbY, wbW, wbH, 16);
                ctx.stroke();

                // Mini PiP Speaker Webcam in top right corner (220x130)
                const pipX = 1030, pipY = 66, pipW = 220, pipH = 130;
                ctx.fillStyle = '#0f172a';
                drawRoundedRect(ctx, pipX, pipY, pipW, pipH, 12);
                ctx.fill();

                // Check for live local or remote video element
                const activeVideoEl = document.querySelector('video[data-participant-video="true"]:not(.hidden)') ||
                                      document.querySelector('video:not(.hidden)');

                if (activeVideoEl && activeVideoEl.readyState >= 2 && !activeVideoEl.paused) {
                    try {
                        ctx.save();
                        drawRoundedRect(ctx, pipX, pipY, pipW, pipH, 12);
                        ctx.clip();
                        ctx.drawImage(activeVideoEl, pipX, pipY, pipW, pipH);
                        ctx.restore();
                    } catch (e) {}
                } else {
                    // Avatar in PiP
                    ctx.fillStyle = '#3b82f6';
                    ctx.beginPath();
                    ctx.arc(pipX + pipW / 2, pipY + pipH / 2 - 10, 24, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = '#ffffff';
                    ctx.font = 'bold 16px system-ui, sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillText(user?.firstName ? user.firstName[0].toUpperCase() : 'U', pipX + pipW / 2, pipY + pipH / 2 - 4);
                }

                // PiP border & label
                ctx.strokeStyle = isLocalSpeakingRef.current ? '#10b981' : '#475569';
                ctx.lineWidth = isLocalSpeakingRef.current ? 3 : 1.5;
                drawRoundedRect(ctx, pipX, pipY, pipW, pipH, 12);
                ctx.stroke();

                ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
                drawRoundedRect(ctx, pipX + 6, pipY + pipH - 24, pipW - 12, 18, 6);
                ctx.fill();
                ctx.fillStyle = '#ffffff';
                ctx.font = 'bold 10px system-ui, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(user?.firstName ? `${user.firstName} ${user.lastName || ''}` : 'Presenter', pipX + pipW / 2, pipY + pipH - 11);

            } else if (currentSpace === 'screen_share') {
                // =============================================================
                // SPACE B: SCREEN SHARE ACTIVE
                // =============================================================
                const ssX = 16, ssY = 56, ssW = 1248, ssH = 648;
                ctx.fillStyle = '#020617';
                drawRoundedRect(ctx, ssX, ssY, ssW, ssH, 16);
                ctx.fill();

                const screenVideoEl = document.querySelector('video[data-screen-share="true"]') ||
                                      document.querySelector('video.screen-share-video') ||
                                      document.querySelector('video');

                let drewScreen = false;
                if (screenVideoEl && screenVideoEl.readyState >= 2 && !screenVideoEl.paused) {
                    try {
                        ctx.save();
                        drawRoundedRect(ctx, ssX, ssY, ssW, ssH, 16);
                        ctx.clip();
                        ctx.drawImage(screenVideoEl, ssX, ssY, ssW, ssH);
                        ctx.restore();
                        drewScreen = true;
                    } catch (e) {}
                }

                if (!drewScreen) {
                    ctx.fillStyle = '#818cf8';
                    ctx.font = 'bold 28px system-ui, sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillText('🖥️ Live Screen Share Presentation', 640, 360);
                }

                ctx.strokeStyle = '#4f46e5';
                ctx.lineWidth = 2;
                drawRoundedRect(ctx, ssX, ssY, ssW, ssH, 16);
                ctx.stroke();

            } else {
                // =============================================================
                // SPACE C: MULTI-PARTICIPANT VIDEO GALLERY (Full Video & Audio)
                // =============================================================
                const localUser = {
                    id: user?.id || 'local',
                    name: user ? `${user.firstName} ${user.lastName || ''}`.trim() : 'You',
                    role: user?.role || 'host',
                    isLocal: true,
                    isCameraOn: isVideoEnabledRef.current,
                    isSpeaking: isLocalSpeakingRef.current
                };

                const remoteList = (remoteParticipantsRef.current || []).map(p => ({
                    id: p.id || p.userId,
                    name: p.name || 'Participant',
                    role: p.role || 'student',
                    isLocal: false,
                    isCameraOn: p.isCameraOn !== false,
                    isSpeaking: p.isSpeaking || false
                }));

                const allParticipants = [localUser, ...remoteList];
                const total = allParticipants.length;

                // Compute grid geometry (columns x rows)
                let cols = 1, rows = 1;
                if (total === 2) { cols = 2; rows = 1; }
                else if (total >= 3 && total <= 4) { cols = 2; rows = 2; }
                else if (total >= 5 && total <= 6) { cols = 3; rows = 2; }
                else if (total >= 7) { cols = 3; rows = 3; }

                const gridX = 16, gridY = 56, gridW = 1248, gridH = 648;
                const gap = 12;
                const cellW = (gridW - (cols - 1) * gap) / cols;
                const cellH = (gridH - (rows - 1) * gap) / rows;

                allParticipants.forEach((p, idx) => {
                    if (idx >= cols * rows) return;
                    const col = idx % cols;
                    const row = Math.floor(idx / cols);
                    const tx = gridX + col * (cellW + gap);
                    const ty = gridY + row * (cellH + gap);

                    // Tile card background
                    const grad = ctx.createLinearGradient(tx, ty, tx, ty + cellH);
                    grad.addColorStop(0, '#1e293b');
                    grad.addColorStop(1, '#0f172a');
                    ctx.fillStyle = grad;
                    drawRoundedRect(ctx, tx, ty, cellW, cellH, 16);
                    ctx.fill();

                    // Find participant video element
                    let videoEl = null;
                    if (p.isLocal) {
                        videoEl = document.querySelector('video[data-is-local="true"]:not(.hidden)') ||
                                  document.querySelector('video[data-participant-name*="You"]:not(.hidden)');
                    } else {
                        videoEl = document.querySelector(`video[data-participant-name="${p.name}"]:not(.hidden)`) ||
                                  document.querySelector(`video[data-participant-id="${p.id}"]:not(.hidden)`);
                    }

                    let drewVideo = false;
                    if (p.isCameraOn && videoEl && videoEl.readyState >= 2 && !videoEl.paused) {
                        try {
                            ctx.save();
                            drawRoundedRect(ctx, tx, ty, cellW, cellH, 16);
                            ctx.clip();
                            if (p.isLocal) {
                                // Mirror local camera
                                ctx.translate(tx + cellW, ty);
                                ctx.scale(-1, 1);
                                ctx.drawImage(videoEl, 0, 0, cellW, cellH);
                            } else {
                                ctx.drawImage(videoEl, tx, ty, cellW, cellH);
                            }
                            ctx.restore();
                            drewVideo = true;
                        } catch (e) {}
                    }

                    // Avatar fallback when camera is off or not rendering
                    if (!drewVideo) {
                        const avatarRadius = Math.min(cellW, cellH) * 0.18;
                        const centerX = tx + cellW / 2;
                        const centerY = ty + cellH / 2 - 12;

                        // Glowing speaking halo
                        if (p.isSpeaking) {
                            const pulse = Math.sin(frame * 0.1) * 8;
                            ctx.fillStyle = 'rgba(16, 185, 129, 0.35)';
                            ctx.beginPath();
                            ctx.arc(centerX, centerY, avatarRadius + 10 + pulse, 0, Math.PI * 2);
                            ctx.fill();
                        }

                        // Avatar Circle
                        const isHost = p.role === 'instructor' || p.role === 'admin' || p.role === 'host';
                        const avatarGrad = ctx.createLinearGradient(centerX - avatarRadius, centerY - avatarRadius, centerX + avatarRadius, centerY + avatarRadius);
                        if (isHost) {
                            avatarGrad.addColorStop(0, '#f59e0b');
                            avatarGrad.addColorStop(1, '#d97706');
                        } else {
                            avatarGrad.addColorStop(0, '#6366f1');
                            avatarGrad.addColorStop(1, '#3b82f6');
                        }
                        ctx.fillStyle = avatarGrad;
                        ctx.beginPath();
                        ctx.arc(centerX, centerY, avatarRadius, 0, Math.PI * 2);
                        ctx.fill();

                        // Initials
                        const initials = p.name ? p.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() : 'U';
                        ctx.fillStyle = '#ffffff';
                        ctx.font = `bold ${Math.round(avatarRadius * 0.8)}px system-ui, sans-serif`;
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.fillText(initials, centerX, centerY);
                        ctx.textBaseline = 'alphabetic';
                    }

                    // Active speaker border
                    ctx.strokeStyle = p.isSpeaking ? '#10b981' : '#334155';
                    ctx.lineWidth = p.isSpeaking ? 3.5 : 1.5;
                    drawRoundedRect(ctx, tx, ty, cellW, cellH, 16);
                    ctx.stroke();

                    // Name Tag Badge in bottom-left
                    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
                    drawRoundedRect(ctx, tx + 10, ty + cellH - 32, Math.min(cellW - 20, 220), 22, 8);
                    ctx.fill();

                    ctx.fillStyle = p.isSpeaking ? '#10b981' : '#ffffff';
                    ctx.font = 'bold 12px system-ui, sans-serif';
                    ctx.textAlign = 'left';
                    ctx.fillText(`${p.name} ${p.isLocal ? '(You)' : ''}`, tx + 18, ty + cellH - 17);
                });
            }

            // =================================================================
            // 3. TOP RECORDING HEADER OVERLAY
            // =================================================================
            ctx.fillStyle = 'rgba(9, 13, 22, 0.9)';
            ctx.fillRect(0, 0, 1280, 48);

            // Red REC pulsing dot
            const recPulse = Math.sin(frame * 0.08) > 0;
            ctx.fillStyle = recPulse ? '#ef4444' : '#991b1b';
            ctx.beginPath();
            ctx.arc(28, 24, 6, 0, Math.PI * 2);
            ctx.fill();

            // REC label & timer
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 14px system-ui, sans-serif';
            ctx.textAlign = 'left';
            const mins = String(Math.floor(currentRecTime / 60)).padStart(2, '0');
            const secs = String(currentRecTime % 60).padStart(2, '0');
            ctx.fillText(`REC  ${mins}:${secs}`, 42, 29);

            // Title
            ctx.fillStyle = '#cbd5e1';
            ctx.font = 'bold 15px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(title, 640, 29);

            // Room ID badge in top right
            ctx.fillStyle = '#94a3b8';
            ctx.font = '13px monospace';
            ctx.textAlign = 'right';
            ctx.fillText(`Room: ${roomCode}`, 1260, 29);

            // =================================================================
            // 4. BOTTOM AUDIO WAVEFORM VISUALIZER
            // =================================================================
            if (currentMic > 0) {
                ctx.strokeStyle = '#10b981';
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                for (let x = 440; x <= 840; x += 8) {
                    const wave = Math.sin(frame * 0.12 + x * 0.04) * (currentMic * 0.6);
                    const y = 712 + wave;
                    if (x === 440) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                }
                ctx.stroke();
            }
        };

        if (canvasIntervalRef.current) clearInterval(canvasIntervalRef.current);
        if (canvasAnimRef.current) cancelAnimationFrame(canvasAnimRef.current);
        canvasIntervalRef.current = setInterval(draw, 1000 / 30);
        draw();

        const canvasStream = canvas.captureStream(30);
        const canvasVideoTrack = canvasStream.getVideoTracks()[0];
        if (canvasVideoTrack) {
            stream.addTrack(canvasVideoTrack);
        }

        return stream;
    };

    const startRecording = () => {
        try {
            const recordStream = createCompositeRecordStream();
            recordedChunksRef.current = [];
            const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
                ? 'video/webm;codecs=vp8,opus'
                : MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
                ? 'video/webm;codecs=vp9,opus'
                : MediaRecorder.isTypeSupported('video/webm')
                ? 'video/webm'
                : '';

            const options = mimeType ? { mimeType } : undefined;
            const mediaRecorder = new MediaRecorder(recordStream, options);
            mediaRecorderRef.current = mediaRecorder;

            mediaRecorder.ondataavailable = (event) => {
                if (event.data && event.data.size > 0) {
                    recordedChunksRef.current.push(event.data);
                }
            };

            mediaRecorder.onstop = async () => {
                if (canvasAnimRef.current) cancelAnimationFrame(canvasAnimRef.current);
                if (canvasIntervalRef.current) clearInterval(canvasIntervalRef.current);
                if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);

                const rawBlob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
                const durationMs = Math.max((recordingTimeRef.current || 1) * 1000, 1000);

                const finalizeRecording = async (blobToSave) => {
                    setRecordedBlob(blobToSave);
                    setShowRecordingModal(true);
                    setIsRecording(false);

                    if (recordingAudioCtxRef.current && recordingAudioCtxRef.current.state !== 'closed') {
                        setTimeout(() => {
                            try { recordingAudioCtxRef.current?.close(); } catch (e) {}
                        }, 2000);
                    }

                    // Auto-upload immediately in background so recordings are never lost
                    const targetId = session?.id || activeRoomIdRef.current || code;
                    try {
                        const finalDuration = Math.max(Math.round(durationMs / 1000), 1);
                        const fileName = getMeetingRecordingFilename('webm');
                        const file = new File([blobToSave], fileName, { type: 'video/webm' });
                        await meetingAPI.uploadRecording(targetId, file, finalDuration);
                        toast.success('Recording saved to session records!', { icon: '💾' });
                    } catch (saveErr) {
                        console.log('Background upload on stop error:', saveErr);
                    }
                };

                let isFinalized = false;
                const safeFinalize = (blob) => {
                    if (isFinalized) return;
                    isFinalized = true;
                    finalizeRecording(blob);
                };

                const timeoutId = setTimeout(() => {
                    safeFinalize(rawBlob);
                }, 1500);

                if (typeof fixWebmDuration === 'function' && durationMs > 0) {
                    try {
                        fixWebmDuration(rawBlob, durationMs, (fixedBlob) => {
                            clearTimeout(timeoutId);
                            safeFinalize(fixedBlob);
                        });
                    } catch (e) {
                        clearTimeout(timeoutId);
                        console.warn('fixWebmDuration failed, using raw blob:', e);
                        safeFinalize(rawBlob);
                    }
                } else {
                    clearTimeout(timeoutId);
                    safeFinalize(rawBlob);
                }
            };

            mediaRecorder.start(1000);
            setIsRecording(true);
            setRecordingTime(0);
            recordingTimeRef.current = 0;

            if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
            recordingTimerRef.current = setInterval(() => {
                setRecordingTime(prev => {
                    const next = prev + 1;
                    recordingTimeRef.current = next;
                    return next;
                });
            }, 1000);

            toast.success('Meeting recording started', { icon: '🎙️' });
        } catch (err) {
            console.error('Start recording error:', err);
            toast.error('Failed to start recording');
        }
    };

    const stopRecording = () => {
        if (mediaRecorderRef.current && isRecording) {
            mediaRecorderRef.current.stop();
            toast('Processing and saving recording...', { icon: '⏳' });
        }
    };

    const downloadRecording = () => {
        if (!recordedBlob) return;
        const url = URL.createObjectURL(recordedBlob);
        const a = document.createElement('a');
        a.href = url;
        const ext = recordedBlob.type.includes('mp4') ? 'mp4' : 'webm';
        a.download = getMeetingRecordingFilename(ext);
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        toast.success('Recording downloaded');
    };

    const saveRecordingToDatabase = async () => {
        if (!recordedBlob) return;
        const targetId = session?.id || activeRoomIdRef.current || code;
        try {
            setIsUploadingRecording(true);
            setUploadProgress(20);

            const timer1 = setTimeout(() => setUploadProgress(50), 300);
            const timer2 = setTimeout(() => setUploadProgress(80), 700);

            const finalDuration = Math.max(recordingTime, 1);
            const ext = recordedBlob.type.includes('mp4') ? 'mp4' : 'webm';
            const fileName = getMeetingRecordingFilename(ext);
            const file = new File([recordedBlob], fileName, { type: recordedBlob.type || 'video/webm' });
            await meetingAPI.uploadRecording(targetId, file, finalDuration);

            clearTimeout(timer1);
            clearTimeout(timer2);
            setUploadProgress(100);

            setTimeout(() => {
                setIsUploadingRecording(false);
                setUploadProgress(0);
                toast.success('Recording saved to session records!');
                setShowRecordingModal(false);
                setRecordedBlob(null);
            }, 500);
        } catch (err) {
            setIsUploadingRecording(false);
            setUploadProgress(0);
            console.error('Failed to save recording:', err);
            toast.error('Failed to save recording');
        }
    };

    // =========================================================================
    // 6. LEAVE MEETING WITH 5-SECOND COUNTDOWN & CANCEL
    // =========================================================================

    const handleRejoin = () => {
        setJoinState('checking');
        setSessionStatus('connecting');
        loadSession();
    };

    const handleInitiateLeave = () => {
        setLeaveCountdown(5);
        setShowLeaveConfirmModal(true);
        if (leaveIntervalRef.current) clearInterval(leaveIntervalRef.current);
        leaveIntervalRef.current = setInterval(() => {
            setLeaveCountdown(prev => {
                if (prev <= 1) {
                    clearInterval(leaveIntervalRef.current);
                    executeLeaveMeeting();
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
    };

    const handleCancelLeave = () => {
        if (leaveIntervalRef.current) clearInterval(leaveIntervalRef.current);
        setShowLeaveConfirmModal(false);
        toast('Stayed in meeting', { icon: '🛡️', duration: 1500 });
    };

    const executeLeaveMeeting = async () => {
        if (leaveIntervalRef.current) clearInterval(leaveIntervalRef.current);
        setShowLeaveConfirmModal(false);

        if (isRecording && mediaRecorderRef.current) {
            try {
                mediaRecorderRef.current.stop();
            } catch (e) {
                console.log('Error stopping recorder on leave:', e);
            }
        }

        if (isInstructor) {
            if (transferHostTo) {
                // Transfer host instead of ending the meeting
                setIsTransferringHost(true);
                try {
                    socketRef.current?.emit('meeting:transfer-host', { roomId: activeRoomIdRef.current, newHostSocketId: transferHostTo });
                    toast.success('Host control transferred.');
                } catch (e) {
                    console.error('Transfer host error:', e);
                }
                setIsTransferringHost(false);
            } else {
                // End meeting for everyone
                try {
                    await meetingAPI.completeSession(activeRoomIdRef.current, {
                        marksObtained: 0,
                        maxMarks: 20,
                        examinerRemarks: 'Meeting completed'
                    }).catch(() => {});
                    socketRef.current?.emit('meeting:end-session', { roomId: activeRoomIdRef.current });
                } catch (e) {
                    console.error('End session error:', e);
                }
            }
        }

        cleanup();
        setActiveMeeting(null);
        toast.success('Left meeting room');
        router.push('/meetings');
    };

    // Terminate meeting if duration is exceeded
    useEffect(() => {
        const dur = session?.durationMinutes || session?.duration || 15;
        if (dur && elapsedTime > dur * 60) {
            toast.error(`Meeting duration (${dur} minutes) exceeded. Auto-ending meeting...`, { icon: '⏰', duration: 4000 });
            executeLeaveMeeting(true);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [elapsedTime, session?.durationMinutes, session?.duration, isInstructor]);

    // =========================================================================
    // 7. UI EVENT HANDLERS & HELPERS
    // 7. COPY INVITATION DETAILS
    // =========================================================================
    const getInviteUrl = () => {
        if (typeof window !== 'undefined') {
            return `${window.location.origin}/meeting/${code}`;
        }
        return `https://domain/meeting/${code}`;
    };

    const copyToClipboard = (text, fieldName) => {
        navigator.clipboard.writeText(text);
        setCopiedInfoField(fieldName);
        toast.success(`${fieldName} copied to clipboard!`, { icon: '📋' });
        setTimeout(() => setCopiedInfoField(''), 2000);
    };

    const copyFullInvitation = () => {
        const title = session?.submission?.assignment?.title || session?.title || 'Online Meeting Session';
        const hostName = session?.host ? `${session.host.firstName} ${session.host.lastName}` : 'Instructor';
        const inviteText = `Join Lab Record Manager Meeting
Topic: ${title}
Host: ${hostName}
Meeting ID: ${displayRoomCode}
Passcode: ${meetingPasscode}
Link: ${getInviteUrl()}`;

        navigator.clipboard.writeText(inviteText);
        setCopiedInfoField('full');
        toast.success('Full invitation copied to clipboard!', { icon: '🎉' });
        setTimeout(() => setCopiedInfoField(''), 2000);
    };

    const formatTimer = (seconds) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    if (loading) {
        if (!isFullScreen) return null; // Don't show full screen loading if navigated away
        return (
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950">
                <div className="text-center space-y-4">
                    <div className="animate-spin w-12 h-12 border-4 border-primary-500 border-t-transparent rounded-full mx-auto" />
                    <p className="text-white font-medium text-lg">Joining meeting room...</p>
                </div>
            </div>
        );
    }

    // =========================================================================
    // ZOOM-STYLE WAITING ROOM SCREEN FOR STUDENTS / WAITING PARTICIPANTS
    // =========================================================================
    if (isWaitingInRoom) {
        if (!isFullScreen) return null; // Don't show full screen waiting room if navigated away
        return (
            <div className="fixed inset-0 z-[100] bg-slate-950 flex flex-col items-center justify-center p-4 overflow-hidden text-white font-sans select-none">
                <div className="absolute w-96 h-96 bg-primary-600/20 rounded-full blur-3xl -top-20 -left-20 animate-pulse pointer-events-none" />
                <div className="absolute w-96 h-96 bg-indigo-600/20 rounded-full blur-3xl -bottom-20 -right-20 animate-pulse pointer-events-none" />

                <div className="max-w-md w-full bg-slate-900/90 backdrop-blur-2xl border border-slate-800 rounded-3xl p-8 shadow-2xl flex flex-col items-center text-center space-y-6 z-10 animate-in fade-in zoom-in-95">
                    <div className="relative flex items-center justify-center">
                        <span className="w-20 h-20 rounded-full bg-primary-500/20 animate-ping absolute" />
                        <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-primary-600 to-indigo-600 flex items-center justify-center shadow-xl border border-primary-400/40">
                            <Coffee className="w-8 h-8 text-white animate-bounce" />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <h2 className="text-xl font-bold text-white tracking-tight">
                            Please wait, the meeting host will let you in soon.
                        </h2>
                        <p className="text-xs text-slate-400">
                            You are in the waiting room. The instructor has been notified of your presence.
                        </p>
                    </div>

                    <div className="w-full bg-slate-800/60 rounded-2xl p-4 border border-slate-700/50 text-left space-y-2.5">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] text-slate-400 uppercase font-semibold">Session</span>
                            <span className="text-xs font-mono text-primary-400 font-bold">{displayRoomCode}</span>
                        </div>
                        <h4 className="text-sm font-semibold text-slate-200">
                            {session?.submission?.assignment?.title || session?.title || 'Live Meeting Session'}
                        </h4>
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                            <User className="w-3.5 h-3.5 text-primary-400" />
                            <span>Host: {session?.host ? `${session.host.firstName} ${session.host.lastName}` : 'Instructor'}</span>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-full border border-emerald-500/20">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        <span>Connected to waiting room</span>
                    </div>

                    <button
                        onClick={() => router.push('/meetings')}
                        className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-medium border border-slate-700 transition"
                    >
                        Leave Waiting Room
                    </button>
                </div>
            </div>
        );
    }

    const remoteList = Array.from(remoteParticipants.values());
    const totalParticipants = 1 + remoteList.length;

    // Find if someone is sharing screen
    const remoteSharingUser = remoteList.find(p => p.isScreenSharing);
    const hasActiveScreenShare = isScreenSharing || !!remoteSharingUser;
    const activeScreenStream = isScreenSharing ? localStream : remoteSharingUser?.stream;

    // Compute offline participants from targetClass or targetStudent
    const activeUserIds = new Set([
        user?.id,
        ...remoteList.map(p => p.userId || p.id),
        ...waitingParticipants.map(w => w.userId || w.id)
    ]);

    const allInvitedStudents = [];
    if (session?.targetStudent) {
        allInvitedStudents.push(session.targetStudent);
    }
    if (session?.targetClass?.enrollments) {
        session.targetClass.enrollments.forEach(e => {
            if (e.student) allInvitedStudents.push(e.student);
        });
    }

    const offlineList = allInvitedStudents.filter(s => !activeUserIds.has(s.id));

    // Filter participants for Participants tab search
    const filteredInMeetingList = remoteList.filter(p =>
        p.name.toLowerCase().includes(participantSearchQuery.toLowerCase()) ||
        p.role.toLowerCase().includes(participantSearchQuery.toLowerCase())
    );

    const filteredWaitingList = waitingParticipants.filter(w =>
        w.name.toLowerCase().includes(participantSearchQuery.toLowerCase())
    );

    const filteredOfflineList = offlineList.filter(o =>
        `${o.firstName} ${o.lastName}`.toLowerCase().includes(participantSearchQuery.toLowerCase()) ||
        (o.admissionNumber && o.admissionNumber.toLowerCase().includes(participantSearchQuery.toLowerCase()))
    );

    // Controls dock positioning classes
    const dockClasses = {
        bottom: 'bottom-4 left-1/2 -translate-x-1/2 flex-row',
        top: 'top-16 left-1/2 -translate-x-1/2 flex-row',
        left: 'left-4 top-1/2 -translate-y-1/2 flex-col',
        right: 'right-4 top-1/2 -translate-y-1/2 flex-col'
    }[controlsDock] || 'bottom-4 left-1/2 -translate-x-1/2 flex-row';


    // ==== DOCUMENT PiP (OS-LEVEL) ====
    const toggleOSPiP = async () => {
        if (!('documentPictureInPicture' in window)) {
            toast.error('OS-level PiP is not supported in this browser. Try Chrome 116+.');
            return;
        }
        
        if (pipWindowRef.current) {
            pipWindowRef.current.close();
            return;
        }

        try {
            const pipWindow = await window.documentPictureInPicture.requestWindow({
                width: 320,
                height: 240,
            });

            // Copy all styles to new window
            [...document.styleSheets].forEach((styleSheet) => {
                try {
                    const cssRules = [...styleSheet.cssRules].map((rule) => rule.cssText).join('');
                    const style = document.createElement('style');
                    style.textContent = cssRules;
                    pipWindow.document.head.appendChild(style);
                } catch (e) {
                    const link = document.createElement('link');
                    link.rel = 'stylesheet';
                    link.type = styleSheet.type;
                    link.media = styleSheet.media;
                    link.href = styleSheet.href;
                    pipWindow.document.head.appendChild(link);
                }
            });

            const script = document.createElement('script');
            script.src = "https://cdn.tailwindcss.com";
            pipWindow.document.head.appendChild(script);

            // Inherit global theme
            pipWindow.document.documentElement.className = document.documentElement.className;

            pipWindow.addEventListener('pagehide', () => {
                pipWindowRef.current = null;
                setIsOSPiPActive(false);
            });

            pipWindowRef.current = pipWindow;
            setIsOSPiPActive(true);
        } catch (err) {
            console.error(err);
            toast.error('Failed to open OS PiP');
        }
    };

    // ==== PiP RENDER MODE ====
    if (!isFullScreen && showPiP) {
        let pipStream = null;
        let pipTitle = "Meeting PiP";
        
        if (activeScreenStream) {
            pipStream = activeScreenStream;
            pipTitle = "Screen Share";
        } else if (pinnedSocketId) {
            if (pinnedSocketId === 'local') {
                pipStream = localStream;
                pipTitle = "You (Pinned)";
            } else {
                pipStream = remoteList.find(p => p.socketId === pinnedSocketId)?.stream;
                pipTitle = remoteList.find(p => p.socketId === pinnedSocketId)?.name + " (Pinned)";
            }
        } else {
            const firstRemote = remoteList[0];
            pipStream = firstRemote ? firstRemote.stream : localStream;
            pipTitle = firstRemote ? firstRemote.name : "You";
        }

        const pipContent = (
            <>
                {/* Header */}
                <div className="absolute top-0 left-0 right-0 p-2 bg-gradient-to-b from-black/80 to-transparent flex justify-between items-center z-20">
                    <div className="flex items-center gap-2">
                        <span className="text-[10px] font-semibold text-white bg-black/40 px-1.5 py-0.5 rounded truncate max-w-[120px]">
                            {pipTitle}
                        </span>
                        <span className="text-[10px] font-mono text-emerald-400 bg-black/40 px-1.5 py-0.5 rounded flex items-center gap-1 shadow-sm">
                            <Clock className="w-2.5 h-2.5" />
                            {formatTimer(elapsedTime)}
                        </span>
                    </div>
                    <div className="flex items-center gap-1">
                        {!isOSPiPActive && (
                            <button
                                onClick={toggleOSPiP}
                                className="p-1 hover:bg-slate-700/80 rounded bg-black/40 text-white transition mr-1"
                                title="Pop out to OS Window"
                            >
                                <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                        )}
                        <button
                            onClick={() => {
                                if (isOSPiPActive && pipWindowRef.current) pipWindowRef.current.close();
                                router.push(`/meeting/${code}`);
                            }}
                            className="p-1 hover:bg-slate-700/80 rounded bg-black/40 text-white transition"
                            title="Return to Full Screen"
                        >
                            <Maximize2 className="w-3.5 h-3.5" />
                        </button>
                    </div>
                </div>
                
                {/* Content View */}
                <div className="relative w-full h-full bg-slate-950 flex items-center justify-center overflow-hidden">
                    {activeSpace === 'whiteboard' ? (
                        <div className="flex flex-col items-center justify-center h-full w-full bg-white text-slate-800">
                            <PenTool className="w-6 h-6 mb-2 text-indigo-500" />
                            <span className="text-xs font-bold">Whiteboard Active</span>
                        </div>
                    ) : pipStream ? (
                        <VideoTile
                            stream={pipStream}
                            isLocal={pipStream === localStream}
                            name={pipTitle}
                            isMuted={true} 
                        />
                    ) : (
                         <div className="flex flex-col items-center justify-center p-4 text-center">
                            <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-emerald-600 to-emerald-400 flex items-center justify-center text-white font-bold text-lg shadow-lg mb-1">
                                {session?.title ? session.title[0].toUpperCase() : 'M'}
                            </div>
                            <p className="text-[11px] text-emerald-400 font-semibold">Live Session Active</p>
                        </div>
                    )}

                    {/* Overlaid Controls (Show on Hover) */}
                    <div className="absolute bottom-2 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity bg-black/75 backdrop-blur-sm rounded-full px-2.5 py-1 flex items-center gap-2 z-20 shadow-lg border border-white/10">
                        <button
                            onClick={toggleAudio}
                            className={`p-1.5 rounded-full text-xs font-semibold flex items-center justify-center transition relative overflow-hidden ${
                                isAudioEnabled ? 'text-emerald-400 hover:bg-emerald-500/20' : 'bg-red-500 text-white hover:bg-red-600'
                            }`}
                            title={isAudioEnabled ? `Mute Mic (Level: ${micLevel}%)` : 'Unmute Mic'}
                        >
                            {isAudioEnabled ? (
                                <span className="flex items-center gap-1">
                                    <Mic className={`w-3.5 h-3.5 ${micLevel > 20 ? 'text-emerald-300' : 'text-emerald-400'}`} />
                                    {/* Mini PiP Volume Bar */}
                                    <span className="w-1 h-3 bg-slate-700 rounded-full flex items-end overflow-hidden">
                                        <span
                                            className="w-full bg-emerald-400 transition-all duration-75 rounded-full"
                                            style={{ height: `${Math.max(2, Math.min(12, (micLevel / 100) * 12))}px` }}
                                        />
                                    </span>
                                </span>
                            ) : (
                                <MicOff className="w-3.5 h-3.5" />
                            )}
                        </button>

                        <button
                            onClick={toggleVideo}
                            className={`p-1.5 rounded-full text-xs font-semibold flex items-center justify-center transition ${
                                isVideoEnabled ? 'text-white hover:bg-white/20' : 'bg-red-500 text-white'
                            }`}
                            title={isVideoEnabled ? 'Turn Camera Off' : 'Turn Camera On'}
                        >
                            {isVideoEnabled ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
                        </button>
                        
                        <button
                            onClick={handleInitiateLeave}
                            className="p-1.5 bg-red-600 hover:bg-red-500 text-white rounded-full transition shadow"
                            title="Disconnect Meeting"
                        >
                            <Phone className="w-3 h-3 rotate-[135deg]" />
                        </button>
                    </div>

                    {/* In-PiP Leave Confirmation Countdown Overlay */}
                    {showLeaveConfirmModal && (
                        <div className="absolute inset-0 bg-slate-950/95 backdrop-blur-md z-40 flex flex-col items-center justify-center p-3 text-center space-y-1.5 animate-in fade-in">
                            <div className="w-7 h-7 rounded-full bg-red-600/30 border border-red-500/50 flex items-center justify-center text-red-400">
                                <AlertTriangle className="w-3.5 h-3.5" />
                            </div>
                            <p className="text-[11px] font-bold text-white leading-tight">
                                {isInstructor ? 'End for All?' : 'Leave Meeting?'}
                            </p>
                            <div className="w-7 h-7 rounded-full bg-slate-800 border-2 border-red-500 text-xs font-bold font-mono text-white flex items-center justify-center shadow-inner">
                                {leaveCountdown}s
                            </div>
                            <div className="flex items-center gap-1.5 w-full pt-0.5">
                                <button
                                    onClick={(e) => { e.stopPropagation(); handleCancelLeave(); }}
                                    className="flex-1 py-1 px-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-[10px] font-semibold border border-slate-700 transition"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={(e) => { e.stopPropagation(); executeLeaveMeeting(); }}
                                    className="flex-1 py-1 px-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg text-[10px] font-bold transition shadow"
                                >
                                    Leave
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </>
        );

        if (isOSPiPActive && pipWindowRef.current) {
            return createPortal(
                <div className="w-full h-full bg-slate-900 flex flex-col font-sans overflow-hidden group">
                    {pipContent}
                </div>,
                pipWindowRef.current.document.body
            );
        }

        return (
            <motion.div 
                drag
                dragMomentum={false}
                className={`fixed z-[100] ${isFloatingVideoMinimized ? 'w-48 h-28' : 'w-72 h-40'} bg-slate-900 rounded-xl overflow-hidden shadow-2xl border border-slate-700 flex flex-col group cursor-move`}
                style={{ bottom: 24, right: 24, resize: 'both', minWidth: '200px', minHeight: '150px', maxWidth: '35vw', maxHeight: '35vh' }}
            >
                {pipContent}
            </motion.div>
        );
    }
    // ==== END PiP RENDER MODE ====

    return (
        <div className="fixed inset-0 z-[100] bg-slate-950 text-white overflow-hidden select-none font-sans flex flex-col">
            {/* ========================================================================= */}
            {/* LAYER 0 (BASE LAYER): THE THREE PRESENTATION SPACES                       */}
            {/* SPACE 1: WHITEBOARD MAXIMIZED                                             */}
            {/* SPACE 2: SHARED SCREEN MAXIMIZED                                          */}
            {/* SPACE 3: VC GALLERY TILES MAXIMIZED                                       */}
            {/* ========================================================================= */}
            <div className="relative w-full h-full flex-1 overflow-hidden z-0">
                {/* 1. WHITEBOARD SPACE (Kept mounted to retain canvas drawing strokes & state) */}
                <div className={`absolute inset-0 w-full h-full bg-slate-900 ${activeSpace === 'whiteboard' ? 'z-10 block animate-in fade-in' : 'hidden'}`}>
                    <Whiteboard
                        width={typeof window !== 'undefined' ? window.innerWidth : 1280}
                        height={typeof window !== 'undefined' ? window.innerHeight : 800}
                        isFullscreen={isFullscreen}
                        onClose={() => switchActiveSpace('vc_tiles')}
                        onSave={() => toast.success('Whiteboard snapshot saved!')}
                        isMeetingMode={true}
                        showCameraControls={false}
                        isInstructor={isInstructor}
                        socket={socketRef.current}
                        sessionId={activeRoomIdRef.current || code}
                        isSharing={true}
                        whiteboardId={session?.id || code}
                        userName={user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username : 'User'}
                        userIdentifier={user?.studentId || user?.admissionNumber || user?.id?.slice(0, 8) || ''}
                        permissions={{
                            canDraw: isInstructor ? true : canDrawOnWhiteboard,
                            canShareAudio: isAudioEnabled,
                            canShareVideo: isVideoEnabled
                        }}
                        isStudent={!isInstructor}
                    />
                </div>

                {/* 2. SHARED SCREEN SPACE (Flicker-Free Presenter) */}
                {activeSpace === 'screen_share' && (
                    <div className="w-full h-full p-4 flex flex-col items-center justify-center bg-slate-950 animate-in fade-in">
                        <ScreenSharePresenter
                            stream={activeScreenStream}
                            isLocal={isScreenSharing}
                            presenterName={remoteSharingUser?.name}
                            onStartShare={toggleScreenShare}
                            onBackToGallery={() => switchActiveSpace('vc_tiles')}
                        />
                    </div>
                )}

                {/* FLOATING DRAGGABLE / MINIMIZABLE PIP VIDEO TILES (For Whiteboard & Screen Share) */}
                {(activeSpace === 'whiteboard' || activeSpace === 'screen_share') && (
                    <div
                        style={{
                            transform: `translate(${floatingVideoPos.x}px, ${floatingVideoPos.y}px)`,
                            cursor: isDraggingFloatingVideo ? 'grabbing' : 'default'
                        }}
                        className="fixed top-16 right-6 z-30 transition-shadow select-none shadow-2xl rounded-2xl border border-slate-700/80 bg-slate-900/95 backdrop-blur-md overflow-hidden max-w-[90vw]"
                    >
                        {/* Drag Handle & Minimize Header */}
                        <div
                            onMouseDown={handleFloatingDragStart}
                            className="flex items-center justify-between px-3 py-1.5 bg-slate-800/90 border-b border-slate-700/60 cursor-grab active:cursor-grabbing text-xs text-slate-300 gap-3"
                        >
                            <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                                <GripVertical className="w-3.5 h-3.5 text-slate-400" />
                                <span>Live Video Strip</span>
                            </div>
                            <button
                                onClick={() => setIsFloatingVideoMinimized(!isFloatingVideoMinimized)}
                                className="p-1 hover:bg-slate-700 text-slate-400 hover:text-white rounded-md transition"
                                title={isFloatingVideoMinimized ? 'Expand Video Feeds' : 'Minimize Video Feeds'}
                            >
                                {isFloatingVideoMinimized ? <Maximize2 className="w-3.5 h-3.5 text-primary-400" /> : <Minimize2 className="w-3.5 h-3.5" />}
                            </button>
                        </div>

                        {/* Video Tiles (Presenter / Host + Active Speakers) */}
                        {!isFloatingVideoMinimized ? (
                            <div className="p-2 flex gap-2 overflow-x-auto max-w-[460px] hide-scrollbar">
                                <div className="w-40 h-28 shrink-0 rounded-xl overflow-hidden shadow-md border border-slate-700">
                                    <VideoTile
                                        stream={localStream}
                                        isLocal={true}
                                        isCameraOn={isVideoEnabled}
                                        isMicOn={isAudioEnabled}
                                        isScreenSharing={isScreenSharing}
                                        name={user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username : 'You'}
                                        role={user?.role}
                                        isSpeaking={isLocalSpeaking}
                                        compact={true}
                                        className="w-full h-full"
                                    />
                                </div>
                                {remoteList.map((participant) => (
                                    <div key={participant.socketId} className="w-40 h-28 shrink-0 rounded-xl overflow-hidden shadow-md border border-slate-700">
                                        <VideoTile
                                            stream={participant.stream}
                                            isLocal={false}
                                            isCameraOn={participant.isCameraOn}
                                            isMicOn={participant.isMicOn}
                                            isScreenSharing={participant.isScreenSharing}
                                            name={participant.name}
                                            role={participant.role}
                                            isSpeaking={participant.isSpeaking}
                                            compact={true}
                                            className="w-full h-full"
                                        />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="px-3 py-1.5 text-[11px] text-slate-300 font-medium flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                                <span>{1 + remoteList.length} Active Video Feeds (Minimized)</span>
                            </div>
                        )}
                    </div>
                )}

                {/* 3. VC GALLERY TILES SPACE */}
                {activeSpace === 'vc_tiles' && (
                    <div className="w-full h-full p-4 flex items-center justify-center animate-in fade-in">
                        {totalParticipants === 1 ? (
                            <div className="w-full max-w-4xl h-[75vh]">
                                <VideoTile
                                    stream={localStream}
                                    isLocal={true}
                                    isCameraOn={isVideoEnabled}
                                    isMicOn={isAudioEnabled}
                                    isScreenSharing={isScreenSharing}
                                    name={user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username : 'You'}
                                    role={user?.role}
                                    isSpeaking={isLocalSpeaking}
                                    className="w-full h-full shadow-2xl"
                                />
                            </div>
                        ) : (
                            <div
                                className={`w-full h-full grid gap-4 place-items-center ${
                                    totalParticipants === 2
                                        ? 'grid-cols-1 md:grid-cols-2 max-w-6xl max-h-[80vh]'
                                        : totalParticipants <= 4
                                        ? 'grid-cols-2 max-w-6xl max-h-[85vh]'
                                        : totalParticipants <= 9
                                        ? 'grid-cols-2 md:grid-cols-3 max-w-7xl'
                                        : 'grid-cols-3 md:grid-cols-4 max-w-full'
                                }`}
                            >
                                <VideoTile
                                    stream={localStream}
                                    isLocal={true}
                                    isCameraOn={isVideoEnabled}
                                    isMicOn={isAudioEnabled}
                                    isScreenSharing={isScreenSharing}
                                    name={user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username : 'You'}
                                    role={user?.role}
                                    isSpeaking={isLocalSpeaking}
                                    isPinned={pinnedSocketId === 'local'}
                                    onTogglePin={() => setPinnedSocketId(pinnedSocketId === 'local' ? null : 'local')}
                                    className="w-full h-full min-h-[180px]"
                                />

                                {remoteList.map((participant) => (
                                    <div
                                        key={participant.socketId}
                                        onClick={() => handleOpenDirectChat(participant)}
                                        className="w-full h-full cursor-pointer group relative"
                                        title="Click to chat directly with participant"
                                    >
                                        <VideoTile
                                            stream={participant.stream}
                                            isLocal={false}
                                            isCameraOn={participant.isCameraOn}
                                            isMicOn={participant.isMicOn}
                                            isScreenSharing={participant.isScreenSharing}
                                            name={participant.name}
                                            role={participant.role}
                                            isSpeaking={participant.isSpeaking}
                                            isPinned={pinnedSocketId === participant.socketId}
                                            onTogglePin={() => setPinnedSocketId(pinnedSocketId === participant.socketId ? null : participant.socketId)}
                                            className="w-full h-full min-h-[180px]"
                                        />
                                        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition bg-slate-900/90 text-white text-[10px] px-2 py-1 rounded-lg border border-slate-700 pointer-events-none flex items-center gap-1 shadow-lg">
                                            <MessageSquare className="w-3 h-3 text-primary-400" />
                                            <span>Chat</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>


            {/* TOP BAR HEADER BADGE (Title + Clock + Info/Invite + Space Switcher) */}
            <div className="absolute top-4 left-4 z-20 flex items-center gap-2.5 pointer-events-auto">
                <button
                    onClick={() => router.push('/dashboard')}
                    className="bg-slate-900/90 backdrop-blur-md p-2 rounded-xl border border-slate-700/60 text-slate-400 hover:text-white transition shadow-lg"
                    title="Minimize to PiP"
                >
                    <Minimize2 className="w-5 h-5" />
                </button>

                <div className="bg-slate-900/90 backdrop-blur-md px-3.5 py-1.5 rounded-xl border border-slate-700/60 shadow-lg flex items-center gap-3">
                    <div>
                        <h2 className="text-white text-xs md:text-sm font-semibold leading-tight flex items-center gap-2">
                            <span>{session?.submission?.assignment?.title || session?.title || 'Live Meeting Session'}</span>
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        </h2>
                        <div className="flex items-center gap-2 text-[11px] text-slate-400">
                            <span>ID: <strong className="text-slate-200 font-mono">{displayRoomCode}</strong></span>
                        </div>
                    </div>

                    <div className="h-5 w-[1px] bg-slate-700" />

                    {/* Clock & Timer */}
                    <div className="flex flex-col md:flex-row items-center md:gap-3 text-slate-300">
                        <div className="flex items-center gap-1 text-[11px] md:text-xs font-medium" title="Current Time">
                            <span>{formatTime(currentTime)}</span>
                        </div>
                        <div className="hidden md:block h-3 w-[1px] bg-slate-700" />
                        <div className="flex items-center gap-1 font-mono text-[11px] md:text-xs" title="Meeting Duration">
                            <Clock className="w-3.5 h-3.5 text-primary-400" />
                            <span>{formatTimer(elapsedTime)}</span>
                        </div>
                    </div>

                    {/* Info / Invite Details Button */}
                    <button
                        onClick={() => setShowMeetingInfoModal(true)}
                        className="p-1.5 bg-slate-800 hover:bg-slate-700 text-primary-400 hover:text-white rounded-lg border border-slate-700 transition flex items-center gap-1 text-xs font-semibold shadow"
                        title="Meeting Details, Passcode & Invitation Link"
                    >
                        <Shield className="w-3.5 h-3.5" />
                        <span className="hidden md:inline">Details</span>
                    </button>

                    {/* Recording Badge */}
                    {isRecording && (
                        <div className="flex items-center gap-1.5 bg-red-500/20 text-red-400 border border-red-500/30 px-2 py-0.5 rounded-lg text-xs font-mono animate-pulse">
                            <span className="w-2 h-2 rounded-full bg-red-500" />
                            <span>REC {formatTimer(recordingTime)}</span>
                        </div>
                    )}
                </div>

                {/* 3 Presentation Spaces Quick Switcher */}
                <div className="hidden lg:flex items-center bg-slate-900/90 backdrop-blur-md p-1 rounded-xl border border-slate-700/60 shadow-lg gap-1">
                    <button
                        onClick={() => switchActiveSpace('vc_tiles')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition flex items-center gap-1.5 ${
                            activeSpace === 'vc_tiles' ? 'bg-primary-600 text-white shadow' : 'text-slate-400 hover:text-white'
                        }`}
                        title="Maximize Video Gallery"
                    >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Gallery</span>
                    </button>
                    <button
                        onClick={() => switchActiveSpace('whiteboard')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition flex items-center gap-1.5 ${
                            activeSpace === 'whiteboard' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'
                        }`}
                        title="Maximize Whiteboard"
                    >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Whiteboard</span>
                    </button>
                    <button
                        onClick={() => switchActiveSpace('screen_share')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition flex items-center gap-1.5 ${
                            activeSpace === 'screen_share' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                        }`}
                        title="Maximize Screen Share"
                    >
                        <MonitorUp className="w-3.5 h-3.5" />
                        <span>Screen</span>
                    </button>
                </div>
            </div>

            {/* Minimized Side Panel Pill */}
            {showChat && isSidePanelMinimized && (
                <div
                    style={{
                        position: 'fixed',
                        right: '1rem',
                        bottom: '5rem',
                        zIndex: 35
                    }}
                    className="bg-slate-900/95 backdrop-blur-xl rounded-2xl border border-slate-700/80 shadow-2xl p-1.5 flex items-center gap-2 animate-in fade-in select-none text-white text-xs"
                >
                    <div
                        onClick={() => setIsSidePanelMinimized(false)}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 rounded-xl cursor-pointer transition font-medium"
                        title="Click to restore Side Panel"
                    >
                        <MessageSquare className="w-3.5 h-3.5 text-primary-400" />
                        <span className="capitalize">{activeSidePanelTab} Panel</span>
                        {unreadChatCount > 0 && (
                            <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                        )}
                    </div>
                    <button
                        onClick={() => setIsSidePanelMinimized(false)}
                        className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition"
                        title="Restore Side Panel"
                    >
                        <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                        onClick={() => {
                            setShowChat(false);
                            setIsSidePanelMinimized(false);
                        }}
                        className="p-1.5 hover:bg-rose-500/80 text-slate-400 hover:text-white rounded-lg transition"
                        title="Close Side Panel"
                    >
                        <X className="w-3.5 h-3.5" />
                    </button>
                </div>
            )}

            {/* LAYER 2 (FLOATING OVERLAY): ZOOM-STYLE CHAT & PARTICIPANTS WINDOW */}
            {showChat && !isSidePanelMinimized && (
                <div
                    style={{
                        position: 'fixed',
                        left: chatPos.x !== null ? `${chatPos.x}px` : undefined,
                        right: chatPos.x === null ? '1rem' : undefined,
                        top: chatPos.y !== null ? `${chatPos.y}px` : undefined,
                        bottom: chatPos.y === null ? '5rem' : undefined,
                        zIndex: 35
                    }}
                    className="w-88 md:w-96 h-[540px] bg-slate-900/95 backdrop-blur-xl rounded-2xl border border-slate-700/80 shadow-2xl flex flex-col overflow-hidden pointer-events-auto animate-in fade-in select-none"
                >
                    {/* Draggable Header with Tab Switcher */}
                    <div className="border-b border-slate-800 bg-slate-800/80 flex items-center justify-between px-3 py-2">
                        <div
                            onPointerDown={handleChatPointerDown}
                            onPointerMove={handleChatPointerMove}
                            onPointerUp={handleChatPointerUp}
                            className="flex items-center gap-2 cursor-grab active:cursor-grabbing touch-none flex-1 py-1"
                        >
                            <GripVertical className="w-4 h-4 text-slate-400" />
                            <div className="flex items-center bg-slate-950/60 p-0.5 rounded-lg border border-slate-700/60 gap-1">
                                {/* Tab 1: Chat Icon */}
                                <button
                                    onPointerDown={(e) => e.stopPropagation()}
                                    onClick={() => {
                                        setActiveSidePanelTab('chat');
                                        setUnreadChatCount(0);
                                    }}
                                    className={`p-1.5 rounded-md transition relative flex items-center justify-center ${
                                        activeSidePanelTab === 'chat'
                                            ? 'bg-primary-600 text-white shadow'
                                            : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                                    }`}
                                    title="Chat"
                                >
                                    <MessageSquare className="w-4 h-4" />
                                    {unreadChatCount > 0 && activeSidePanelTab !== 'chat' && (
                                        <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[9px] w-3.5 h-3.5 rounded-full flex items-center justify-center font-bold">
                                            {unreadChatCount}
                                        </span>
                                    )}
                                </button>

                                {/* Tab 2: Participants Icon */}
                                <button
                                    onPointerDown={(e) => e.stopPropagation()}
                                    onClick={() => setActiveSidePanelTab('participants')}
                                    className={`p-1.5 rounded-md transition relative flex items-center justify-center ${
                                        activeSidePanelTab === 'participants'
                                            ? 'bg-primary-600 text-white shadow'
                                            : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                                    }`}
                                    title={`Participants (${totalParticipants})`}
                                >
                                    <Users className="w-4 h-4" />
                                    {waitingParticipants.length > 0 ? (
                                        <span className="absolute -top-1 -right-1 bg-amber-500 text-slate-950 text-[9px] w-3.5 h-3.5 rounded-full flex items-center justify-center font-bold animate-pulse">
                                            {waitingParticipants.length}
                                        </span>
                                    ) : (
                                        <span className="absolute -bottom-1 -right-1 bg-slate-800 text-slate-300 text-[8px] px-1 rounded-full border border-slate-700 font-mono">
                                            {totalParticipants}
                                        </span>
                                    )}
                                </button>

                                {/* Tab 3: Quiz Icon */}
                                <button
                                    onPointerDown={(e) => e.stopPropagation()}
                                    onClick={() => setActiveSidePanelTab('quiz')}
                                    className={`p-1.5 rounded-md transition relative flex items-center justify-center ${
                                        activeSidePanelTab === 'quiz'
                                            ? 'bg-primary-600 text-white shadow'
                                            : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                                    }`}
                                    title="Live Quiz & Questions Bank"
                                >
                                    <HelpCircle className="w-4 h-4 text-amber-400" />
                                    {activeQuiz && !activeQuiz.isEnded && (
                                        <span className="absolute -top-1 -right-1 bg-amber-400 w-2 h-2 rounded-full animate-ping" />
                                    )}
                                </button>

                                {/* Tab 4: Invite Icon */}
                                <button
                                    onPointerDown={(e) => e.stopPropagation()}
                                    onClick={() => setActiveSidePanelTab('invite')}
                                    className={`p-1.5 rounded-md transition relative flex items-center justify-center ${
                                        activeSidePanelTab === 'invite'
                                            ? 'bg-primary-600 text-white shadow'
                                            : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                                    }`}
                                    title="Invite Participants"
                                >
                                    <UserPlus className="w-4 h-4" />
                                </button>
                            </div>
                        </div>

                        {/* Minimize & Close Buttons */}
                        <div className="flex items-center gap-1">
                            <button
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setIsSidePanelMinimized(true);
                                }}
                                className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition flex items-center justify-center"
                                title="Minimize"
                            >
                                <Minus className="w-4 h-4" />
                            </button>
                            <button
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setShowChat(false);
                                    setIsSidePanelMinimized(false);
                                }}
                                className="text-slate-400 hover:text-rose-400 p-1.5 rounded-lg hover:bg-slate-800 transition flex items-center justify-center"
                                title="Close"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                    </div>

                    {/* TAB 1: CHAT */}
                    <div className={activeSidePanelTab === 'chat' ? 'flex-1 flex flex-col overflow-hidden' : 'hidden'}>
                        {/* In-Chat Quick Action Banner */}
                        <div className="px-3 py-1.5 bg-slate-800/60 border-b border-slate-700/60 flex items-center justify-between text-xs">
                            <button
                                onClick={() => setActiveSidePanelTab('invite')}
                                className="text-primary-400 hover:text-primary-300 font-semibold flex items-center gap-1 transition"
                            >
                                    <UserPlus className="w-3.5 h-3.5" />
                                    <span>+ Invite Participants</span>
                                </button>
                                <button
                                    onClick={handleShareInviteInChat}
                                    className="text-[10px] text-slate-300 hover:text-white bg-slate-700/60 hover:bg-slate-700 px-2 py-0.5 rounded-lg border border-slate-600/40 transition"
                                    title="Post meeting details in chat"
                                >
                                    Post Info in Chat
                                </button>
                            </div>

                            <div className="px-3 py-2 bg-slate-800/40 border-b border-slate-800 flex items-center justify-between text-xs">
                                <span className="text-slate-400 font-medium">To:</span>
                                <select
                                    value={chatRecipient.id}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        if (val === 'everyone') {
                                            setChatRecipient({ id: 'everyone', name: 'Everyone (in Meeting)' });
                                        } else {
                                            const p = remoteList.find(x => (x.socketId === val || x.id === val || x.userId === val));
                                            if (p) setChatRecipient({ id: val, name: p.name });
                                        }
                                    }}
                                    className="bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-primary-300 font-medium focus:outline-none focus:ring-1 focus:ring-primary-500"
                                >
                                    <option value="everyone">Everyone (in Meeting)</option>
                                    {remoteList.map(p => (
                                        <option key={p.socketId} value={p.socketId}>
                                            {p.name} (Direct Message)
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div ref={chatContainerRef} className="flex-1 overflow-y-auto p-3 space-y-3">
                                {visibleMessages.length === 0 ? (
                                    <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 p-4">
                                        <MessageSquare className="w-8 h-8 mb-2 opacity-40 text-slate-400" />
                                        <p className="text-xs">No messages yet.</p>
                                        <p className="text-[10px] text-slate-500">Send a public message or direct message a participant.</p>
                                    </div>
                                ) : (
                                    visibleMessages.map((msg) => {
                                        const isMe = msg.senderId === user?.id || msg.senderSocketId === mySocketId;
                                        const isDirect = msg.recipientId && msg.recipientId !== 'everyone';

                                        return (
                                            <div
                                                key={msg.id}
                                                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                                            >
                                                <div className="flex items-center gap-1.5 mb-0.5">
                                                    <span className="text-[11px] font-semibold text-slate-300">
                                                        {isMe ? 'You' : msg.sender}
                                                    </span>
                                                    {isDirect && (
                                                        <span className="bg-primary-500/20 text-primary-300 border border-primary-500/30 text-[9px] px-1.5 py-0.2 rounded font-semibold">
                                                            Direct
                                                        </span>
                                                    )}
                                                    <span className="text-[9px] text-slate-500">{msg.time}</span>
                                                </div>
                                                <div
                                                    className={`px-3 py-2 rounded-2xl text-xs max-w-[85%] break-words ${
                                                        isMe
                                                            ? 'bg-primary-600 text-white rounded-tr-none'
                                                            : isDirect
                                                            ? 'bg-indigo-950/80 text-indigo-100 border border-indigo-700/60 rounded-tl-none'
                                                            : 'bg-slate-800 text-slate-200 border border-slate-700 rounded-tl-none'
                                                    }`}
                                                >
                                                    {msg.text}
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>

                            <form onSubmit={sendChatMessage} className="p-2.5 border-t border-slate-800 bg-slate-800/30 flex gap-2">
                                <input
                                    type="text"
                                    value={newMessage}
                                    onChange={(e) => setNewMessage(e.target.value)}
                                    placeholder={chatRecipient.id === 'everyone' ? 'Message everyone...' : `Message ${chatRecipient.name} (Direct)...`}
                                    className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500"
                                />
                                <button
                                    type="submit"
                                    disabled={!newMessage.trim()}
                                    className="p-2 bg-primary-600 hover:bg-primary-500 disabled:opacity-40 text-white rounded-xl transition"
                                    title="Send Message"
                                >
                                    <Send className="w-3.5 h-3.5" />
                                </button>
                            </form>
                        </div>

                    {/* TAB 2: PARTICIPANTS (IN MEETING, WAITING ROOM, OFFLINE) */}
                    <div className={activeSidePanelTab === 'participants' ? 'flex-1 flex flex-col overflow-hidden' : 'hidden'}>
                        <div className="p-2.5 border-b border-slate-800 bg-slate-800/40">
                                <div className="relative">
                                    <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                                    <input
                                        type="text"
                                        value={participantSearchQuery}
                                        onChange={(e) => setParticipantSearchQuery(e.target.value)}
                                        placeholder="Find participant..."
                                        className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-8 pr-3 py-1 text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-primary-500"
                                    />
                                </div>
                            </div>

                            <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
                                {/* SECTION 1: WAITING ROOM */}
                                {waitingParticipants.length > 0 && (
                                    <div className="space-y-2 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-2.5">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-400">
                                                <Clock className="w-3.5 h-3.5" />
                                                <span>Waiting Room ({waitingParticipants.length})</span>
                                            </div>
                                            {isInstructor && (
                                                <button
                                                    onClick={handleAdmitAll}
                                                    className="px-2 py-0.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-md text-[10px] transition"
                                                >
                                                    Admit All
                                                </button>
                                            )}
                                        </div>

                                        <div className="space-y-1.5">
                                            {filteredWaitingList.map(w => (
                                                <div key={w.socketId} className="flex items-center justify-between p-1.5 rounded-xl bg-slate-900/60 border border-slate-800">
                                                    <div className="flex items-center gap-2">
                                                        <div className="w-6 h-6 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center text-[10px] font-bold">
                                                            {w.name.slice(0, 2).toUpperCase()}
                                                        </div>
                                                        <div>
                                                            <p className="text-xs font-medium text-white leading-tight">{w.name}</p>
                                                            <span className="text-[9px] text-amber-400 font-semibold uppercase">Waiting</span>
                                                        </div>
                                                    </div>
                                                    {isInstructor && (
                                                        <div className="flex items-center gap-1">
                                                            <button
                                                                onClick={() => handleAdmitUser(w.socketId)}
                                                                className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[10px] font-medium transition"
                                                                title="Admit to Meeting"
                                                            >
                                                                Admit
                                                            </button>
                                                            <button
                                                                onClick={() => handleDenyUser(w.socketId)}
                                                                className="px-1.5 py-1 bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-400 rounded-lg text-[10px] transition"
                                                                title="Deny / Remove"
                                                            >
                                                                ✕
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* SECTION 2: IN MEETING */}
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between text-xs font-bold text-slate-400 px-1">
                                        <div className="flex items-center gap-1.5">
                                            <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                            <span>In Meeting ({totalParticipants})</span>
                                        </div>
                                    </div>

                                    {/* Local User */}
                                    <div className="flex items-center justify-between p-2 rounded-xl bg-slate-800/60 border border-slate-700/50">
                                        <div className="flex items-center gap-2">
                                            <div className="w-7 h-7 rounded-full bg-primary-600 flex items-center justify-center text-[10px] font-bold text-white">
                                                You
                                            </div>
                                            <div>
                                                <p className="text-xs font-semibold text-white leading-tight">
                                                    {user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username : 'You'} (Me)
                                                </p>
                                                <span className="text-[10px] text-primary-400 uppercase font-semibold">
                                                    {user?.role} {isInstructor && '• Host'}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1">
                                            <button
                                                onClick={toggleAudio}
                                                className={`p-1.5 rounded-lg transition ${isAudioEnabled ? 'text-emerald-400 hover:bg-emerald-500/20' : 'text-red-400 hover:bg-red-500/20'}`}
                                                title={isAudioEnabled ? 'Mute my mic' : 'Unmute my mic'}
                                            >
                                                {isAudioEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                                            </button>
                                            <button
                                                onClick={toggleVideo}
                                                className={`p-1.5 rounded-lg transition ${isVideoEnabled ? 'text-emerald-400 hover:bg-emerald-500/20' : 'text-slate-500 hover:bg-slate-700'}`}
                                                title={isVideoEnabled ? 'Stop my video' : 'Start my video'}
                                            >
                                                {isVideoEnabled ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
                                            </button>
                                        </div>
                                    </div>

                                    {/* Remote Participants */}
                                    {filteredInMeetingList.map((p) => (
                                        <div
                                            key={p.socketId}
                                            className="flex items-center justify-between p-2 rounded-xl bg-slate-800/30 border border-slate-700/30 hover:border-slate-600 transition"
                                        >
                                            <div className="flex items-center gap-2">
                                                <div className="w-7 h-7 rounded-full bg-slate-700 flex items-center justify-center text-[10px] font-bold text-slate-200">
                                                    {p.name.slice(0, 2).toUpperCase()}
                                                </div>
                                                <div>
                                                    <p className="text-xs font-semibold text-white leading-tight">{p.name}</p>
                                                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                                                        <span className="uppercase">{p.role}</span>
                                                        {p.isScreenSharing && (
                                                            <span className="text-emerald-400 font-semibold">• Sharing</span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-0.5">
                                                <button
                                                    onClick={() => handleOpenDirectChat(p)}
                                                    className="p-1.5 text-slate-400 hover:text-primary-400 hover:bg-slate-800 rounded-lg transition"
                                                    title="Direct message"
                                                >
                                                    <MessageSquare className="w-3.5 h-3.5" />
                                                </button>

                                                {isInstructor && (
                                                    <>
                                                        <button
                                                            onClick={() => handleHostMuteParticipant(p.socketId, p.isMicOn)}
                                                            className={`p-1.5 rounded-lg transition ${p.isMicOn ? 'text-emerald-400 hover:bg-emerald-500/20' : 'text-red-400 hover:bg-red-500/20'}`}
                                                            title={p.isMicOn ? 'Mute participant' : 'Ask to unmute'}
                                                        >
                                                            {p.isMicOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                                                        </button>
                                                        <button
                                                            onClick={() => handleHostVideoParticipant(p.socketId, p.isCameraOn)}
                                                            className={`p-1.5 rounded-lg transition ${p.isCameraOn ? 'text-emerald-400 hover:bg-emerald-500/20' : 'text-slate-500 hover:bg-slate-700'}`}
                                                            title={p.isCameraOn ? 'Stop video' : 'Ask for video'}
                                                        >
                                                            {p.isCameraOn ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
                                                        </button>
                                                        <button
                                                            onClick={() => handleHostToggleDraw(p.socketId, p.canDraw !== false)}
                                                            className={`p-1.5 rounded-lg transition ${p.canDraw !== false ? 'text-primary-400 hover:bg-primary-500/20' : 'text-slate-500 hover:bg-slate-700'}`}
                                                            title={p.canDraw !== false ? 'Disable Whiteboard Drawing' : 'Allow Whiteboard Drawing'}
                                                        >
                                                            <Pencil className="w-3.5 h-3.5" />
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* SECTION 3: OFFLINE / INVITED */}
                                {filteredOfflineList.length > 0 && (
                                    <div className="space-y-2 pt-2 border-t border-slate-800/80">
                                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 px-1">
                                            <span className="w-2 h-2 rounded-full bg-slate-600" />
                                            <span>Invited / Offline ({filteredOfflineList.length})</span>
                                        </div>

                                        <div className="space-y-1.5">
                                            {filteredOfflineList.map(off => (
                                                <div key={off.id} className="flex items-center justify-between p-2 rounded-xl bg-slate-900/40 border border-slate-800/50 opacity-60 hover:opacity-100 transition">
                                                    <div className="flex items-center gap-2">
                                                        <div className="w-6 h-6 rounded-full bg-slate-800 text-slate-400 flex items-center justify-center text-[10px] font-bold">
                                                            {off.firstName?.slice(0, 1) || 'S'}
                                                        </div>
                                                        <div>
                                                            <p className="text-xs font-medium text-slate-300 leading-tight">
                                                                {off.firstName} {off.lastName}
                                                            </p>
                                                            <span className="text-[9px] text-slate-500">{off.admissionNumber || 'Student'}</span>
                                                        </div>
                                                    </div>
                                                    <span className="text-[10px] text-slate-500 bg-slate-800 px-2 py-0.5 rounded font-mono">
                                                        Offline
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Host Actions Footer */}
                            {isInstructor && (
                                <div className="p-2.5 border-t border-slate-800 bg-slate-800/40 flex items-center justify-between gap-2">
                                    <button
                                        onClick={handleHostMuteAll}
                                        className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-medium transition flex items-center justify-center gap-1.5"
                                    >
                                        <MicOff className="w-3 h-3 text-red-400" />
                                        Mute All
                                    </button>
                                </div>
                            )}
                    </div>

                    {/* TAB 3: GLOBAL SEARCH & INVITE PARTICIPANTS */}
                    <div className={activeSidePanelTab === 'invite' ? 'flex-1 flex flex-col overflow-hidden bg-slate-900' : 'hidden'}>
                        {/* Search Header */}
                        <div className="p-3 border-b border-slate-800 bg-slate-800/50 space-y-2">
                            <div className="relative">
                                <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                                <input
                                    type="text"
                                    value={inviteSearchQuery}
                                    onChange={(e) => setInviteSearchQuery(e.target.value)}
                                    placeholder="Search student, class, or group..."
                                    className="w-full bg-slate-800 border border-slate-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500"
                                />
                                    {inviteSearchQuery && (
                                        <button
                                            onClick={() => setInviteSearchQuery('')}
                                            className="absolute right-2.5 top-2 text-slate-400 hover:text-white"
                                        >
                                            <XCircle className="w-4 h-4" />
                                        </button>
                                    )}
                                </div>

                                {/* Filter Pills */}
                                <div className="flex gap-1 text-[10px]">
                                    {[
                                        { id: 'all', label: 'All' },
                                        { id: 'student', label: 'Students' },
                                        { id: 'class', label: 'Classes' },
                                        { id: 'group', label: 'Groups' }
                                    ].map(f => (
                                        <button
                                            key={f.id}
                                            onClick={() => setInviteFilter(f.id)}
                                            className={`px-2.5 py-1 rounded-lg font-medium transition ${
                                                inviteFilter === f.id
                                                    ? 'bg-primary-600 text-white'
                                                    : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                                            }`}
                                        >
                                            {f.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Search Results List */}
                            <div className="flex-1 overflow-y-auto p-3 space-y-3">
                                {loadingInvites && (
                                    <div className="flex items-center justify-center py-8 text-slate-400 text-xs gap-2">
                                        <Loader2 className="w-4 h-4 animate-spin text-primary-400" />
                                        Searching school directory...
                                    </div>
                                )}

                                {!loadingInvites && !inviteSearchQuery && (
                                    <div className="space-y-3">
                                        <div className="bg-slate-800/40 border border-slate-700/60 rounded-2xl p-3 text-center space-y-2">
                                            <UserPlus className="w-8 h-8 mx-auto text-primary-400 opacity-80" />
                                            <p className="text-xs font-semibold text-white">Invite Anyone in Real-Time</p>
                                            <p className="text-[11px] text-slate-400">
                                                Search students, class sections, or study groups to send live meeting invites directly during the call.
                                            </p>
                                        </div>

                                        {/* Meeting Quick Details Box */}
                                        <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3 space-y-2">
                                            <p className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Quick Meeting Details</p>
                                            <div className="flex items-center justify-between text-xs py-1 border-b border-slate-800/80">
                                                <span className="text-slate-400">Room ID</span>
                                                <span className="font-mono font-bold text-primary-400">{formatRoomCode(displayRoomCode || code)}</span>
                                            </div>
                                            <div className="flex items-center justify-between text-xs py-1 border-b border-slate-800/80">
                                                <span className="text-slate-400">Passcode</span>
                                                <span className="font-mono font-bold text-slate-200">{meetingPasscode}</span>
                                            </div>
                                            <button
                                                onClick={handleShareInviteInChat}
                                                className="w-full py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow"
                                            >
                                                <Share2 className="w-3.5 h-3.5" />
                                                Share Invitation in Chat
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {!loadingInvites && inviteSearchQuery && (
                                    <>
                                        {/* Students Section */}
                                        {inviteResults.students?.length > 0 && (
                                            <div className="space-y-1.5">
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1">
                                                    Students ({inviteResults.students.length})
                                                </p>
                                                {inviteResults.students.map(s => (
                                                    <div key={s.id} className="flex items-center justify-between p-2 rounded-xl bg-slate-800/60 border border-slate-700/60 hover:border-slate-600 transition">
                                                        <div className="flex items-center gap-2">
                                                            <div className="w-7 h-7 rounded-full bg-primary-900/60 text-primary-300 border border-primary-500/30 flex items-center justify-center text-[10px] font-bold">
                                                                {s.firstName?.[0]}{s.lastName?.[0]}
                                                            </div>
                                                            <div>
                                                                <p className="text-xs font-semibold text-white leading-tight">
                                                                    {s.firstName} {s.lastName}
                                                                </p>
                                                                <p className="text-[10px] text-slate-400">
                                                                    {s.admissionNumber || s.studentId || s.email}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <button
                                                            onClick={() => handleSendMeetingInvite('student', s.id, `${s.firstName} ${s.lastName}`)}
                                                            disabled={invitedMap[s.id]}
                                                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition ${
                                                                invitedMap[s.id]
                                                                    ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/30'
                                                                    : 'bg-primary-600 hover:bg-primary-500 text-white shadow'
                                                            }`}
                                                        >
                                                            {invitedMap[s.id] ? (
                                                                <>
                                                                    <Check className="w-3 h-3 text-emerald-400" />
                                                                    <span>Invited</span>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Send className="w-3 h-3" />
                                                                    <span>Invite</span>
                                                                </>
                                                            )}
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {/* Classes Section */}
                                        {inviteResults.classes?.length > 0 && (
                                            <div className="space-y-1.5">
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1">
                                                    Classes ({inviteResults.classes.length})
                                                </p>
                                                {inviteResults.classes.map(c => (
                                                    <div key={c.id} className="flex items-center justify-between p-2 rounded-xl bg-slate-800/60 border border-slate-700/60 hover:border-slate-600 transition">
                                                        <div className="flex items-center gap-2">
                                                            <div className="w-7 h-7 rounded-full bg-indigo-900/60 text-indigo-300 border border-indigo-500/30 flex items-center justify-center text-[10px] font-bold">
                                                                📚
                                                            </div>
                                                            <div>
                                                                <p className="text-xs font-semibold text-white leading-tight">
                                                                    Class: {c.name}
                                                                </p>
                                            <p className="text-[10px] text-slate-400">
                                                                    {c.section ? `Section: ${c.section}` : 'Entire Class'}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <button
                                                            onClick={() => handleSendMeetingInvite('class', c.id, `Class ${c.name}`)}
                                                            disabled={invitedMap[c.id]}
                                                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition ${
                                                                invitedMap[c.id]
                                                                    ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/30'
                                                                    : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow'
                                                            }`}
                                                        >
                                                            {invitedMap[c.id] ? (
                                                                <>
                                                                    <Check className="w-3 h-3 text-emerald-400" />
                                                                    <span>Invited</span>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Users className="w-3 h-3" />
                                                                    <span>Invite Class</span>
                                                                </>
                                                            )}
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {/* Groups Section */}
                                        {inviteResults.groups?.length > 0 && (
                                            <div className="space-y-1.5">
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1">
                                                    Groups ({inviteResults.groups.length})
                                                </p>
                                                {inviteResults.groups.map(g => (
                                                    <div key={g.id} className="flex items-center justify-between p-2 rounded-xl bg-slate-800/60 border border-slate-700/60 hover:border-slate-600 transition">
                                                        <div className="flex items-center gap-2">
                                                            <div className="w-7 h-7 rounded-full bg-purple-900/60 text-purple-300 border border-purple-500/30 flex items-center justify-center text-[10px] font-bold">
                                                                👥
                                                            </div>
                                                            <div>
                                                                <p className="text-xs font-semibold text-white leading-tight">
                                                                    {g.name}
                                                                </p>
                                                                <p className="text-[10px] text-slate-400">
                                                                    Study Group
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <button
                                                            onClick={() => handleSendMeetingInvite('group', g.id, g.name)}
                                                            disabled={invitedMap[g.id]}
                                                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition ${
                                                                invitedMap[g.id]
                                                                    ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/30'
                                                                    : 'bg-purple-600 hover:bg-purple-500 text-white shadow'
                                                            }`}
                                                        >
                                                            {invitedMap[g.id] ? (
                                                                <>
                                                                    <Check className="w-3 h-3 text-emerald-400" />
                                                                    <span>Invited</span>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Users className="w-3 h-3" />
                                                                    <span>Invite Group</span>
                                                                </>
                                                            )}
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {inviteResults.students?.length === 0 && inviteResults.classes?.length === 0 && inviteResults.groups?.length === 0 && (
                                            <div className="py-8 text-center text-slate-500 text-xs">
                                                No students, classes, or groups found matching "{inviteSearchQuery}"
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>

                    {/* TAB 4: LIVE QUIZ & FASTEST-FINGER QUESTIONS (PHYSICSWALLAH-STYLE) */}
                    <div className={activeSidePanelTab === 'quiz' ? 'flex-1 flex flex-col overflow-hidden bg-slate-900' : 'hidden'}>
                        <LiveMeetingQuiz
                            socket={socketRef.current}
                            roomId={activeRoomIdRef.current || code}
                            user={user}
                            isHost={isInstructor}
                            activeQuiz={activeQuiz}
                            setActiveQuiz={setActiveQuiz}
                            quizResponses={quizResponses}
                            setQuizResponses={setQuizResponses}
                            quizDrafts={quizDrafts}
                            setQuizDrafts={setQuizDrafts}
                        />
                    </div>
                </div>
            )}
            {/* ========================================================================= */}
            {/* LAYER 2 (FLOATING OVERLAY): MEETING DETAILS & INVITATION MODAL            */}
            {/* ========================================================================= */}
            {showMeetingInfoModal && (
                <div className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in">
                    <div className="bg-slate-900 border border-slate-700/80 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5">
                        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-primary-600/20 text-primary-400 flex items-center justify-center border border-primary-500/30">
                                    <Shield className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-white">Meeting Information</h3>
                                    <p className="text-[11px] text-slate-400">Share these credentials to invite participants</p>
                                </div>
                            </div>
                            <button onClick={() => setShowMeetingInfoModal(false)} className="text-slate-400 hover:text-white p-1 rounded-lg">
                                <XCircle className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Meeting Details List */}
                        <div className="space-y-3 bg-slate-800/50 p-4 rounded-2xl border border-slate-700/60">
                            {/* Topic */}
                            <div className="space-y-0.5">
                                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Topic</span>
                                <p className="text-xs font-medium text-white">{session?.submission?.assignment?.title || session?.title || 'Meeting Session'}</p>
                            </div>

                            {/* Meeting ID */}
                            <div className="flex items-center justify-between pt-2 border-t border-slate-700/50">
                                <div>
                                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Meeting ID</span>
                                    <p className="text-xs font-mono font-bold text-primary-300">{displayRoomCode}</p>
                                </div>
                                <button
                                    onClick={() => copyToClipboard(displayRoomCode, 'Meeting ID')}
                                    className="px-2.5 py-1 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-xs font-medium transition flex items-center gap-1"
                                >
                                    {copiedInfoField === 'Meeting ID' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                                    <span>Copy</span>
                                </button>
                            </div>

                            {/* Passcode */}
                            <div className="flex items-center justify-between pt-2 border-t border-slate-700/50">
                                <div>
                                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Passcode</span>
                                    <p className="text-xs font-mono font-bold text-emerald-400">{meetingPasscode}</p>
                                </div>
                                <button
                                    onClick={() => copyToClipboard(meetingPasscode, 'Passcode')}
                                    className="px-2.5 py-1 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-xs font-medium transition flex items-center gap-1"
                                >
                                    {copiedInfoField === 'Passcode' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                                    <span>Copy</span>
                                </button>
                            </div>

                            {/* Direct Invite Link */}
                            <div className="pt-2 border-t border-slate-700/50 space-y-1.5">
                                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Invite Link</span>
                                <div className="flex items-center gap-2 bg-slate-900 p-2 rounded-xl border border-slate-700">
                                    <p className="text-[11px] font-mono text-slate-300 truncate flex-1">{getInviteUrl()}</p>
                                    <button
                                        onClick={() => copyToClipboard(getInviteUrl(), 'Invite Link')}
                                        className="px-2.5 py-1 bg-primary-600 hover:bg-primary-500 text-white rounded-lg text-xs font-medium transition flex items-center gap-1"
                                    >
                                        {copiedInfoField === 'Invite Link' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                        <span>Copy Link</span>
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Copy Full Invitation Action */}
                        <div className="flex items-center gap-2">
                            <button
                                onClick={copyFullInvitation}
                                className="flex-1 py-2.5 bg-gradient-to-r from-primary-600 to-indigo-600 hover:from-primary-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-lg"
                            >
                                <Share2 className="w-4 h-4" />
                                {copiedInfoField === 'full' ? 'Invitation Copied!' : 'Copy Full Invitation'}
                            </button>
                            <button
                                onClick={() => setShowMeetingInfoModal(false)}
                                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold border border-slate-700 transition"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* LAYER 2 (FLOATING OVERLAY): LEAVE MEETING WITH 5S COUNTDOWN MODAL         */}
            {/* ========================================================================= */}
            {showLeaveConfirmModal && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in zoom-in-95">
                    <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-sm w-full p-6 shadow-2xl text-center space-y-5">
                        <div className="relative mx-auto w-16 h-16 flex items-center justify-center">
                            <span className="w-16 h-16 rounded-full bg-red-500/20 animate-ping absolute" />
                            <div className="w-16 h-16 rounded-full bg-red-600/30 border border-red-500/50 flex items-center justify-center">
                                <AlertTriangle className="w-8 h-8 text-red-400" />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <h3 className="text-base font-bold text-white">
                                {isInstructor ? 'End Meeting for All?' : 'Leave Meeting Session?'}
                            </h3>
                            <p className="text-xs text-slate-300">
                                You are about to leave this call. Exiting permanently in:
                            </p>
                        </div>

                        {/* Animated 5s Countdown Circle */}
                        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-slate-800 border-2 border-red-500 text-xl font-bold font-mono text-white shadow-inner">
                            {leaveCountdown}s
                        </div>

                        <p className="text-[11px] text-slate-400">
                            Click <strong className="text-slate-200">Cancel</strong> to stay in the meeting room or leave immediately.
                        </p>

                        <div className="flex flex-col gap-2 pt-2">
                            <button
                                onClick={handleCancelLeave}
                                className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold border border-slate-700 transition flex items-center justify-center gap-2 shadow"
                            >
                                <CheckCircle className="w-4 h-4 text-emerald-400" />
                                Cancel & Stay in Meeting
                            </button>

                            <button
                                onClick={executeLeaveMeeting}
                                className="w-full py-2 px-4 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-semibold transition flex items-center justify-center gap-2 shadow-lg shadow-red-600/30"
                            >
                                <Phone className="w-3.5 h-3.5 rotate-[135deg]" />
                                {isInstructor ? 'End Meeting' : 'Leave Now'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* LAYER 2 (FLOATING OVERLAY): DEVICE SETTINGS MODAL                         */}
            {/* ========================================================================= */}


            {/* ========================================================================= */}
            {/* RECORDING COMPLETION / UPLOAD PROGRESS MODAL                             */}
            {/* ========================================================================= */}
            {showRecordingModal && recordedBlob && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4">
                    <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                            <h3 className="text-base font-semibold text-white flex items-center gap-2">
                                <Video className="w-5 h-5 text-primary-400" />
                                Meeting Recording Ready
                            </h3>
                            <button onClick={() => setShowRecordingModal(false)} className="text-slate-400 hover:text-white">
                                <XCircle className="w-5 h-5" />
                            </button>
                        </div>

                        <p className="text-xs text-slate-300">
                            Your meeting recording is complete ({formatTimer(recordingTime)}). You can save it to the session record or download it directly.
                        </p>

                        {/* Upload Progress Bar */}
                        {isUploadingRecording && (
                            <div className="space-y-2 py-2 bg-slate-800/60 p-3 rounded-xl border border-slate-700/60">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="flex items-center gap-1.5 text-primary-300 font-medium">
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        Uploading recording to storage...
                                    </span>
                                    <span className="font-mono font-bold text-white">{uploadProgress}%</span>
                                </div>
                                <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-gradient-to-r from-primary-500 to-indigo-500 transition-all duration-300"
                                        style={{ width: `${uploadProgress}%` }}
                                    />
                                </div>
                            </div>
                        )}

                        <div className="flex flex-col gap-2 pt-2">
                            <button
                                onClick={saveRecordingToDatabase}
                                disabled={isUploadingRecording}
                                className="w-full py-2.5 px-4 bg-primary-600 hover:bg-primary-500 disabled:opacity-50 text-white rounded-xl text-sm font-medium transition flex items-center justify-center gap-2 shadow-lg"
                            >
                                <Save className="w-4 h-4" />
                                {isUploadingRecording ? 'Saving Recording...' : 'Save to Session Record'}
                            </button>
                            <button
                                onClick={downloadRecording}
                                disabled={isUploadingRecording}
                                className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-sm font-medium border border-slate-700 transition flex items-center justify-center gap-2"
                            >
                                <Download className="w-4 h-4" />
                                Download .webm File
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* LAYER 3 (FLOATING CONTROLS BAR): COMPACT SLEEK PILL WITH 4-EDGE DOCKING    */}
            {/* ========================================================================= */}
            <div className={`absolute ${dockClasses} z-30 pointer-events-auto flex items-center gap-1.5`}>
                {!isControlsHidden && (
                    <div className={`bg-slate-900/95 backdrop-blur-md px-2 py-1 rounded-full border border-slate-700/60 shadow-2xl flex items-center gap-1 ${
                        controlsDock === 'left' || controlsDock === 'right' ? 'flex-col' : 'flex-row'
                    }`}>
                        {/* Audio / Mic Toggle with Live Input Meter */}
                        <div className="relative group/mic flex items-center bg-slate-800 rounded-full transition-all hover:bg-slate-700">
                            <button
                                onClick={toggleAudio}
                                className={`p-1.5 rounded-l-full transition flex items-center justify-center relative overflow-hidden ${
                                    isAudioEnabled ? 'text-emerald-400' : 'text-red-400'
                                }`}
                                title={isAudioEnabled ? `Mute Mic (Input Level: ${micLevel}%)` : 'Unmute Mic'}
                            >
                                {/* Dynamic Voice Input Level Background Fill */}
                                {isAudioEnabled && micLevel > 0 && (
                                    <span
                                        className="absolute inset-y-0 left-0 bg-emerald-500/25 transition-all duration-75 pointer-events-none rounded-l-full"
                                        style={{ width: `${Math.min(100, micLevel * 1.2)}%` }}
                                    />
                                )}
                                <span className="relative z-10 flex items-center gap-1">
                                    {isAudioEnabled ? (
                                        <>
                                            <Mic className={`w-4 h-4 transition-transform ${micLevel > 20 ? 'scale-110 text-emerald-300' : 'text-emerald-400'}`} />
                                            {/* Visual Vertical Level Meter Bar */}
                                            <span className="flex items-end h-3 w-1 shrink-0 bg-slate-700/80 rounded-full overflow-hidden">
                                                <span
                                                    className={`w-full rounded-full transition-all duration-75 ${
                                                        micLevel > 60 ? 'bg-emerald-400' : (micLevel > 15 ? 'bg-emerald-400/80' : 'bg-slate-500')
                                                    }`}
                                                    style={{ height: `${Math.max(2, Math.min(12, (micLevel / 100) * 12))}px` }}
                                                />
                                            </span>
                                        </>
                                    ) : (
                                        <MicOff className="w-4 h-4" />
                                    )}
                                </span>
                            </button>
                            <button
                                onClick={() => { setShowMicSettings(!showMicSettings); setShowCamSettings(false); }}
                                className="p-1 rounded-r-full text-slate-400 hover:text-white border-l border-slate-600/50"
                                title="Mic Settings"
                            >
                                <ChevronUp className="w-3 h-3" />
                            </button>
                            {showMicSettings && (
                                <div className="absolute bottom-[110%] left-0 w-52 bg-slate-800 border border-slate-700 rounded-xl p-2 shadow-xl z-50">
                                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 px-1">Select Microphone</div>
                                    <div className="space-y-1 max-h-48 overflow-y-auto">
                                        {availableDevices.microphones.map((m, idx) => (
                                            <button
                                                key={m.deviceId || idx}
                                                onClick={() => { switchMicrophone(m.deviceId); setShowMicSettings(false); }}
                                                className={`w-full text-left px-2 py-1.5 text-xs rounded-lg transition truncate ${selectedMicrophone === m.deviceId ? 'bg-primary-600 text-white' : 'text-slate-300 hover:bg-slate-700'}`}
                                            >
                                                {m.label?.trim() || (m.deviceId && m.deviceId.length >= 4 ? `Mic (${m.deviceId.slice(0,5)})` : `Microphone ${idx + 1}`)}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Video / Camera Toggle */}
                        <div className="relative group/cam flex items-center bg-slate-800 rounded-full transition-all hover:bg-slate-700">
                            <button
                                onClick={toggleVideo}
                                className={`p-1.5 rounded-l-full transition flex items-center justify-center ${
                                    isVideoEnabled ? 'text-emerald-400' : 'text-red-400'
                                }`}
                                title={isVideoEnabled ? 'Stop Video' : 'Start Video'}
                            >
                                {isVideoEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                            </button>
                            <button
                                onClick={() => { setShowCamSettings(!showCamSettings); setShowMicSettings(false); }}
                                className="p-1 rounded-r-full text-slate-400 hover:text-white border-l border-slate-600/50"
                                title="Camera Settings"
                            >
                                <ChevronUp className="w-3 h-3" />
                            </button>
                            {showCamSettings && (
                                <div className="absolute bottom-[110%] left-0 w-52 bg-slate-800 border border-slate-700 rounded-xl p-2 shadow-xl z-50">
                                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 px-1">Select Camera</div>
                                    <div className="space-y-1 max-h-48 overflow-y-auto">
                                        {availableDevices.cameras.map((c, idx) => (
                                            <button
                                                key={c.deviceId || idx}
                                                onClick={() => { switchCamera(c.deviceId); setShowCamSettings(false); }}
                                                className={`w-full text-left px-2 py-1.5 text-xs rounded-lg transition truncate ${selectedCamera === c.deviceId ? 'bg-primary-600 text-white' : 'text-slate-300 hover:bg-slate-700'}`}
                                            >
                                                {c.label?.trim() || (c.deviceId && c.deviceId.length >= 4 ? `Camera (${c.deviceId.slice(0,5)})` : `Camera ${idx + 1}`)}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Screen Share Toggle */}
                        <button
                            onClick={toggleScreenShare}
                            className={`p-1.5 rounded-full transition flex items-center justify-center ${
                                isScreenSharing || activeSpace === 'screen_share'
                                    ? 'bg-indigo-600 text-white'
                                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                            }`}
                            title={isScreenSharing ? 'Stop Screen Share' : 'Share / Maximize Screen'}
                        >
                            <MonitorUp className="w-4 h-4" />
                        </button>

                        {/* Whiteboard Toggle / Space Switcher */}
                        <button
                            onClick={() => switchActiveSpace(activeSpace === 'whiteboard' ? 'vc_tiles' : 'whiteboard')}
                            className={`p-1.5 rounded-full transition flex items-center justify-center ${
                                activeSpace === 'whiteboard'
                                    ? 'bg-emerald-600 text-white'
                                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                            }`}
                            title={activeSpace === 'whiteboard' ? 'Restore Gallery Space' : 'Maximize Whiteboard Space'}
                        >
                            <Pencil className="w-4 h-4" />
                        </button>

                        {/* VC Gallery Toggle / Space Switcher */}
                        <button
                            onClick={() => switchActiveSpace('vc_tiles')}
                            className={`p-1.5 rounded-full transition flex items-center justify-center ${
                                activeSpace === 'vc_tiles'
                                    ? 'bg-primary-600 text-white'
                                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                            }`}
                            title="Maximize Video Gallery Space"
                        >
                            <LayoutGrid className="w-4 h-4" />
                        </button>

                        {/* In-Meeting Recording */}
                        <button
                            onClick={isRecording ? stopRecording : startRecording}
                            className={`p-1.5 rounded-full transition flex items-center justify-center ${
                                isRecording
                                    ? 'bg-red-600 text-white animate-pulse'
                                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                            }`}
                            title={isRecording ? 'Stop Recording' : 'Record Meeting'}
                        >
                            <Radio className="w-4 h-4" />
                        </button>

                        {/* Meeting Info & Passcode */}
                        <button
                            onClick={() => setShowMeetingInfoModal(true)}
                            className="p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white rounded-full transition flex items-center justify-center"
                            title="Meeting Info, Passcode & Link"
                        >
                            <Info className="w-4 h-4" />
                        </button>

                        {/* Side Panel: Participants & Chat */}
                        <button
                            onClick={() => {
                                setShowChat(!showChat);
                                setIsSidePanelMinimized(false);
                                setUnreadChatCount(0);
                            }}
                            className={`p-1.5 rounded-full transition flex items-center justify-center relative ${
                                showChat ? 'bg-primary-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                            }`}
                            title="Chat & Participants"
                        >
                            <MessageSquare className="w-4 h-4" />
                            {unreadChatCount > 0 && !showChat && (
                                <span className="absolute -top-1 -right-1 bg-primary-500 text-white text-[9px] w-3.5 h-3.5 rounded-full flex items-center justify-center font-bold animate-bounce">
                                    {unreadChatCount}
                                </span>
                            )}
                            {waitingParticipants.length > 0 && (
                                <span className="absolute -bottom-1 -right-1 bg-amber-500 text-slate-950 text-[9px] w-3.5 h-3.5 rounded-full flex items-center justify-center font-bold">
                                    {waitingParticipants.length}
                                </span>
                            )}
                        </button>

                        {/* Floating Emoji Reactions Trigger */}
                        <button
                            onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                            className={`p-1.5 rounded-full transition flex items-center justify-center relative ${
                                showEmojiPicker ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                            }`}
                            title="Floating Emoji Reactions (Clap, Heart, Fire, etc.)"
                        >
                            <Smile className="w-4 h-4" />
                        </button>

                        {/* Fullscreen Toggle Button */}
                        <button
                            onClick={toggleFullscreen}
                            className="p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white rounded-full transition flex items-center justify-center"
                            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                        >
                            {isFullscreen ? <Minimize2 className="w-4 h-4 text-primary-400" /> : <Maximize2 className="w-4 h-4" />}
                        </button>



                        <div className={`bg-slate-700 ${controlsDock === 'left' || controlsDock === 'right' ? 'w-4 h-[1px] my-0.5' : 'h-4 w-[1px] mx-0.5'}`} />

                        {/* Dock Alignment Cycle Button */}
                        <button
                            onClick={() => {
                                const next = { bottom: 'left', left: 'top', top: 'right', right: 'bottom' };
                                const newDock = next[controlsDock] || 'bottom';
                                setControlsDock(newDock);
                                toast(`Controls docked to ${newDock.toUpperCase()}`, { duration: 1500 });
                            }}
                            className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-full transition flex items-center justify-center"
                            title={`Controls Dock: ${controlsDock.toUpperCase()} (Click to cycle Top/Bottom/Left/Right)`}
                        >
                            <Move className="w-3.5 h-3.5 text-primary-400" />
                        </button>

                        {/* End / Leave Meeting (with 5-second countdown & cancel) */}
                        <button
                            onClick={handleInitiateLeave}
                            className="p-1.5 bg-red-600 hover:bg-red-500 text-white rounded-full transition flex items-center justify-center shadow-lg shadow-red-600/30"
                            title={isInstructor ? 'End Meeting for All' : 'Leave Meeting'}
                        >
                            <Phone className="w-4 h-4 rotate-[135deg]" />
                        </button>
                    </div>
                )}

                {/* Hide / Show Controls Toggle */}
                <button
                    onClick={() => setIsControlsHidden(!isControlsHidden)}
                    className="p-1 bg-slate-900/90 hover:bg-slate-800 text-slate-400 hover:text-white rounded-full border border-slate-700/60 shadow-lg transition"
                    title={isControlsHidden ? 'Show Controls' : 'Hide Controls'}
                >
                    {isControlsHidden ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
            </div>

            {/* Floating Animated Emoji Reactions Layer & Popup */}
            <FloatingEmojiReactions
                socket={socketRef.current}
                roomId={activeRoomIdRef.current || code}
                user={user}
                floatingReactions={floatingReactions}
                setFloatingReactions={setFloatingReactions}
                showPicker={showEmojiPicker}
                setShowPicker={setShowEmojiPicker}
            />
        </div>
    );
}
