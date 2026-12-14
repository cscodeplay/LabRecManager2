'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
    ArrowLeft,
    Play,
    Plus,
    Trash2,
    Copy,
    Download,
    Cloud,
    RefreshCw,
    HardDrive,
    Layers,
    Layout,
    Type,
    Square,
    Circle,
    Star,
    ArrowRight,
    Table,
    Sigma,
    Palette,
    Maximize2,
    Minimize2,
    ChevronLeft,
    ChevronRight,
    X,
    FileText,
    FileSpreadsheet,
    Presentation,
    Printer,
    Sparkles,
    MoveUp,
    MoveDown,
    Film,
    Clock,
    RotateCcw,
    Shapes,
    MessageSquare,
    Monitor,
    Pause,
    ChevronDown,
    CloudOff,
    Image as ImageIcon,
    PenTool,
    Share2,
    Wand2,
    BarChart3,
    Triangle,
    Minus
} from 'lucide-react';
import toast from 'react-hot-toast';
import DOMPurify from 'dompurify';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import html2canvas from 'html2canvas';
import JSZip from 'jszip';
import {
    Undo2,
    Redo2,
    Keyboard,
    Bold,
    Italic,
    Underline,
    AlignLeft,
    AlignCenter,
    AlignRight,
    FileArchive,
    HelpCircle,
    Search,
    Pencil,
    LayoutGrid,
    Eye,
    EyeOff,
    Mic,
    MicOff,
    History,
    Subtitles,
    Check
} from 'lucide-react';
import api from '@/lib/api';

import OfficeTabBar from '@/components/OfficeTabBar';
import VersionHistoryDrawer from '@/components/VersionHistoryDrawer';
import OfficeAppBlurLoader from '@/components/OfficeAppBlurLoader';
import OfficeOpenImportMenu from '@/components/OfficeOpenImportMenu';
import OfficeAppWelcomeHub from '@/components/OfficeAppWelcomeHub';
import OfficeHeaderFooterModal from '@/components/OfficeHeaderFooterModal';
import OfficePrintPreviewDialog from '@/components/OfficePrintPreviewDialog';
import OfficeShareModal from '@/components/OfficeShareModal';
import OfficeTitleBarControl from '@/components/OfficeTitleBarControl';
import OfficeSaveAsModal from '@/components/OfficeSaveAsModal';
import OfficeCommandPaletteModal from '@/components/OfficeCommandPaletteModal';
import {
    saveOfflineDraft,
    findPendingOfflineDraft,
    clearOfflineDraft as clearIndexedOfflineDraft,
    shouldRestoreOfflineDraft
} from '@/lib/officeOfflineStore';
import OfficeCommentsDrawer from '@/components/OfficeCommentsDrawer';
import { useTranslation } from 'react-i18next';
import { useThemeStore, useAuthStore, useLanguageStore } from '@/lib/store';
import { formatDateLocale } from '@/lib/localeUtils';
import {
    createDefaultPrintSettings,
    isLightHexColor,
    normalizeHeaderFooterConfig,
    parsePageRange,
    resolveHeaderFooterToken
} from '@/lib/officePrintShareUtils';

const SLIDES_SAVE_AS_FORMATS = [
    { id: 'pptx', label: 'PowerPoint Presentation (.pptx)' },
    { id: 'pdf', label: 'Portable Document (.pdf)' },
    { id: 'png', label: 'Current Slide Image (.png)' },
    { id: 'png-zip', label: 'All Slides PNG Archive (.zip)' },
    { id: 'html', label: 'Standalone Web Deck (.html)' },
    { id: 'json', label: 'Raw JSON Deck (.json)' }
];

const DECK_THEME_MASTERS = [
    { id: 'midnight', name: 'Midnight Indigo', bg: '#0f172a', gradient: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)', text: '#f8fafc', font: 'Inter' },
    { id: 'clean-light', name: 'Crisp Executive', bg: '#ffffff', gradient: null, text: '#0f172a', font: 'Inter' },
    { id: 'emerald-lab', name: 'Lab Science Green', bg: '#022c22', gradient: 'linear-gradient(135deg, #022c22 0%, #064e3b 100%)', text: '#ecfdf5', font: 'Inter' },
    { id: 'warm-parchment', name: 'Classic Academic', bg: '#fefce8', gradient: null, text: '#1e293b', font: 'Georgia' }
];

function renderKatexSafe(tex = '', displayMode = true) {
    try {
        const html = katex.renderToString(String(tex || 'E = mc^2'), {
            displayMode,
            throwOnError: false
        });
        if (typeof window !== 'undefined') {
            return DOMPurify.sanitize(html, {
                ADD_TAGS: ['math', 'annotation', 'semantics', 'mrow', 'mi', 'mo', 'mn', 'msup', 'msub', 'mfrac', 'mtext'],
                ADD_ATTR: ['style', 'class', 'xmlns', 'aria-hidden']
            });
        }
        return html;
    } catch {
        return `<code>${String(tex || '')}</code>`;
    }
}

const SLIDES_SHORTCUT_CATALOG = [
    { group: 'Slideshow & Presenter', keys: 'F5', desc: 'Start Slideshow from beginning' },
    { group: 'Slideshow & Presenter', keys: 'Shift + F5', desc: 'Start Slideshow from current slide' },
    { group: 'Slideshow & Presenter', keys: 'Right / Space / Enter / PgDn', desc: 'Advance to next slide' },
    { group: 'Slideshow & Presenter', keys: 'Left / Backspace / PgUp', desc: 'Return to previous slide' },
    { group: 'Slideshow & Presenter', keys: 'Home / End', desc: 'Jump to first or last slide' },
    { group: 'Slideshow & Presenter', keys: 'Number + Enter', desc: 'Jump to slide number in slideshow' },
    { group: 'Slideshow & Presenter', keys: 'B or . / W or ,', desc: 'Blank screen Black / White toggle' },
    { group: 'Slideshow & Presenter', keys: 'L', desc: 'Toggle laser pointer during slideshow' },
    { group: 'Slideshow & Presenter', keys: 'Esc', desc: 'Exit slideshow / Presenter View' },
    { group: 'Slide Editing', keys: 'Ctrl/Cmd + S', desc: 'Sync presentation immediately to Cloud & Offline storage' },
    { group: 'Slide Editing', keys: 'Ctrl/Cmd + P', desc: 'Open Print Preview & Settings' },
    { group: 'Slide Editing', keys: 'Ctrl/Cmd + Z / Ctrl/Cmd + Y', desc: 'Undo / Redo slide edits' },
    { group: 'Slide Editing', keys: 'Ctrl/Cmd + M', desc: 'Insert new slide' },
    { group: 'Slide Editing', keys: 'Ctrl/Cmd + D', desc: 'Duplicate current slide (or selected element)' },
    { group: 'Slide Editing', keys: 'Ctrl/Cmd + C / X / V', desc: 'Copy / Cut / Paste selected element' },
    { group: 'Slide Editing', keys: 'Delete / Backspace', desc: 'Delete selected shape or element' },
    { group: 'Slide Editing', keys: 'Arrow / Shift+Arrow', desc: 'Nudge selected shape 1% / 5%' },
    { group: 'Help', keys: 'Shift + ?', desc: 'Open Keyboard Shortcuts dialog' }
];

function canonicalizeSlide(slide = {}, idx = 0) {
    const rawElements = Array.isArray(slide.elements) ? [...slide.elements] : [];
    if (rawElements.length === 0 && typeof slide.content === 'string' && slide.content.trim()) {
        slide.content.split('\n').filter(Boolean).forEach((line, lIdx) => {
            rawElements.push({
                id: `el_canon_${idx}_${lIdx}_${Date.now()}`,
                type: 'text',
                content: line
            });
        });
    }
    const layoutMap = { content: 'bullets' };
    const normalizedLayout = layoutMap[slide.layout] || slide.layout || (idx === 0 ? 'title' : 'bullets');
    return {
        id: slide.id || `slide_${Date.now()}_${idx}`,
        title: slide.title || `Slide ${idx + 1}`,
        subtitle: slide.subtitle || '',
        layout: normalizedLayout,
        bgColor: slide.bgColor || slide.bg || '#0f172a',
        textColor: slide.textColor || slide.text || '#f8fafc',
        bgGradient: slide.bgGradient || null,
        notes: slide.notes || '',
        hidden: Boolean(slide.hidden),
        elements: rawElements
    };
}

function renderShapeGraphic(el = {}) {
    const color = el.color || '#f59e0b';
    const labelColor = el.textColor || (isLightHexColor(color) ? '#0f172a' : '#ffffff');
    const textStyle = {
        color: labelColor,
        fontSize: el.fontSize ? `${el.fontSize}px` : undefined,
        fontWeight: el.bold ? 700 : undefined,
        fontStyle: el.italic ? 'italic' : undefined,
        textDecoration: el.underline ? 'underline' : undefined,
        textAlign: el.align || 'center'
    };
    const stroke = isLightHexColor(color) ? 'rgba(15,23,42,0.28)' : 'rgba(255,255,255,0.35)';
    switch (el.shape) {
        case 'circle':
            return (
                <div
                    className="w-full h-full rounded-full flex items-center justify-center p-2 text-center font-bold text-xs shadow-lg border"
                    style={{ backgroundColor: color, borderColor: stroke, ...textStyle }}
                >
                    {el.label || ''}
                </div>
            );
        case 'rounded_rect':
            return (
                <div
                    className="w-full h-full rounded-2xl flex items-center justify-center p-2 text-center font-bold text-xs shadow-lg border"
                    style={{ backgroundColor: color, borderColor: stroke, ...textStyle }}
                >
                    {el.label || ''}
                </div>
            );
        case 'triangle':
            return (
                <div className="relative w-full h-full flex items-center justify-center">
                    <svg viewBox="0 0 120 90" className="w-full h-full drop-shadow-md">
                        <polygon points="60,6 114,84 6,84" fill={color} stroke={stroke} strokeWidth="2" />
                    </svg>
                    {el.label && (
                        <span className="absolute bottom-[14%] px-1 text-[10px] font-bold truncate max-w-[75%]" style={textStyle}>
                            {el.label}
                        </span>
                    )}
                </div>
            );
        case 'star':
            return (
                <div className="relative w-full h-full flex items-center justify-center">
                    <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-md">
                        <polygon
                            points="50,5 63,36 96,38 70,59 79,92 50,73 21,92 30,59 4,38 37,36"
                            fill={color}
                            stroke={stroke}
                            strokeWidth="2"
                        />
                    </svg>
                    {el.label && (
                        <span className="absolute inset-0 flex items-center justify-center px-2 text-[10px] font-bold truncate" style={textStyle}>
                            {el.label}
                        </span>
                    )}
                </div>
            );
        case 'arrow':
            return (
                <div className="relative w-full h-full flex items-center justify-center">
                    <svg viewBox="0 0 160 70" className="w-full h-full drop-shadow-md">
                        <path
                            d="M 8 24 L 110 24 L 110 8 L 152 35 L 110 62 L 110 46 L 8 46 Z"
                            fill={color}
                            stroke={stroke}
                            strokeWidth="2"
                        />
                    </svg>
                    {el.label && (
                        <span className="absolute left-3 right-8 text-[10px] font-bold truncate" style={textStyle}>
                            {el.label}
                        </span>
                    )}
                </div>
            );
        case 'callout':
            return (
                <div
                    className="relative w-full h-full rounded-2xl p-2 flex items-center justify-center text-center font-semibold text-xs shadow-lg border"
                    style={{ backgroundColor: color, borderColor: stroke, ...textStyle }}
                >
                    <span>{el.label || 'Note'}</span>
                    <div
                        className="absolute -bottom-2 left-5 w-4 h-4 rotate-45 border-r border-b"
                        style={{ backgroundColor: color, borderColor: stroke }}
                    />
                </div>
            );
        case 'line':
            return (
                <div className="w-full h-full flex items-center">
                    <div className="w-full h-1.5 rounded-full shadow" style={{ backgroundColor: color }} />
                </div>
            );
        default:
            return (
                <div
                    className="w-full h-full rounded-md flex items-center justify-center p-2 text-center font-bold text-xs shadow-lg border"
                    style={{ backgroundColor: color, borderColor: stroke, ...textStyle }}
                >
                    {el.label || ''}
                </div>
            );
    }
}

const BG_PRESETS = [
    { name: 'Midnight Solid', style: { bg: '#0f172a', gradient: null, text: '#f8fafc' } },
    { name: 'Obsidian Pure', style: { bg: '#050505', gradient: null, text: '#f1f5f9' } },
    { name: 'Indigo Nebula', style: { bg: '#1e1b4b', gradient: 'linear-gradient(135deg, #1e1b4b 0%, #0f172a 100%)', text: '#f8fafc' } },
    { name: 'Emerald Gradient', style: { bg: '#064e3b', gradient: 'linear-gradient(135deg, #064e3b 0%, #022c22 100%)', text: '#f0fdf4' } },
    { name: 'Deep Crimson', style: { bg: '#4c0519', gradient: 'linear-gradient(135deg, #4c0519 0%, #0f172a 100%)', text: '#fff1f2' } },
    { name: 'Sunset Bronze', style: { bg: '#7c2d12', gradient: 'linear-gradient(135deg, #7c2d12 0%, #1e1b4b 100%)', text: '#fff7ed' } },
    { name: 'Clean White', style: { bg: '#ffffff', gradient: null, text: '#0f172a' } },
    { name: 'Soft Slate Light', style: { bg: '#f1f5f9', gradient: null, text: '#0f172a' } }
];

const DEFAULT_SLIDES = [
    {
        id: 'slide_1',
        title: 'Advanced Computer Networks & IoT Lab',
        subtitle: 'Department of Computer Science & Engineering | Academic Year 2026-27',
        layout: 'title',
        bgColor: '#0f172a',
        textColor: '#f8fafc',
        bgGradient: null,
        notes: 'Introduce the course framework, IoT lab setup, and hardware toolchains for the semester.',
        elements: [
            { id: 'el_1', type: 'text', content: 'Prepared for Classroom Instruction & Laboratory Review' }
        ]
    },
    {
        id: 'slide_2',
        title: 'Laboratory Objectives & Methodology',
        subtitle: 'Key experimental deliverables for Session 04',
        layout: 'bullets',
        bgColor: '#0f172a',
        textColor: '#f8fafc',
        bgGradient: null,
        notes: 'Emphasize network safety, 802.1Q tag frames, and wire isolation before packet transmission.',
        elements: [
            { id: 'el_2_1', type: 'text', content: '• Configure dual-homed VLAN subnets using IEEE 802.1Q tagging' },
            { id: 'el_2_2', type: 'text', content: '• Analyze TCP handshake and selective acknowledgment (SACK) latency' },
            { id: 'el_2_3', type: 'text', content: '• Capture Wireshark PCAP packets and compute throughput bounds' },
            { id: 'el_2_4', type: 'text', content: '• Tabulate packet drops against buffer queue saturation thresholds' }
        ]
    },
    {
        id: 'slide_3',
        title: 'Mathematical Formulation & Throughput Limit',
        subtitle: 'Shannon-Hartley channel capacity bound',
        layout: 'formula',
        bgColor: '#0b1329',
        textColor: '#f8fafc',
        bgGradient: null,
        notes: 'Explain log2 derivation and SNR logarithmic decibel conversion in wireless links.',
        elements: [
            { id: 'el_3_1', type: 'formula', formula: 'C = B \\log_2 \\left(1 + \\frac{S}{N}\\right)', label: 'Maximum Channel Capacity' },
            { id: 'el_3_2', type: 'text', content: 'Where C is channel capacity in bits/second, B is bandwidth in Hertz, and S/N is signal-to-noise ratio.' }
        ]
    },
    {
        id: 'slide_4',
        title: 'Comparative Benchmark Observations',
        subtitle: 'UDP Streaming vs TCP Reno Congestion Control',
        layout: 'two_col',
        bgColor: '#0f172a',
        textColor: '#f8fafc',
        bgGradient: null,
        notes: 'Ask students to observe TCP retransmit backoff vs UDP uninterrupted bitrate.',
        elements: [
            { id: 'el_4_1', type: 'column', header: 'TCP Reno (Loss-based)', content: '• Initial Window: 10 MSS\n• Backoff Factor: 0.5 upon packet loss\n• Average Jitter: 4.2ms\n• Stable Throughput: 94.2 Mbps' },
            { id: 'el_4_2', type: 'column', header: 'UDP Raw Stream', content: '• Zero handshaking overhead\n• Zero retransmission delays\n• Average Jitter: 0.8ms\n• Maximum Throughput: 98.7 Mbps' }
        ]
    }
];

const THEMES = [
    { name: 'Midnight Slate', bg: '#0f172a', text: '#f8fafc', accent: '#6366f1' },
    { name: 'Royal Indigo', bg: '#1e1b4b', text: '#f8fafc', accent: '#818cf8' },
    { name: 'Emerald Forest', bg: '#064e3b', text: '#f0fdf4', accent: '#34d399' },
    { name: 'Obsidian Black', bg: '#050505', text: '#f1f5f9', accent: '#38bdf8' },
    { name: 'Minimal Light', bg: '#ffffff', text: '#0f172a', accent: '#2563eb' }
];

function buildWelcomeTemplateDeck(tmplId, schoolName = 'Academic Institution') {
    const stamp = Date.now();
    if (tmplId === 'lecture-deck') {
        return {
            title: 'Classroom Lecture: Applied Physics Mechanics',
            slides: [
                {
                    id: `slide_${stamp}_1`,
                    layout: 'title',
                    title: 'Chapter 4: Advanced Physics Mechanics',
                    subtitle: `${schoolName} • Department of Applied Sciences`,
                    bgColor: '#0f172a',
                    textColor: '#f8fafc',
                    notes: 'Outline classical mechanics conservation theorems and laboratory verification plan.',
                    elements: [{ id: `el_${stamp}_1`, type: 'text', content: 'Prepared for Classroom Teaching & Problem Solving' }]
                },
                {
                    id: `slide_${stamp}_2`,
                    layout: 'bullets',
                    title: 'Learning Objectives & Syllabus Scope',
                    subtitle: 'Key deliverables and conceptual checkpoints',
                    bgColor: '#0f172a',
                    textColor: '#f8fafc',
                    notes: 'Walk through Newton laws in rotating and non-inertial reference frames.',
                    elements: [
                        { id: `el_${stamp}_2a`, type: 'text', content: '• Formulate angular momentum conservation equations across rigid bodies' },
                        { id: `el_${stamp}_2b`, type: 'text', content: '• Analyze damped harmonic oscillators and quality factors' },
                        { id: `el_${stamp}_2c`, type: 'text', content: '• Validate experimental pendulum data in the laboratory' }
                    ]
                },
                {
                    id: `slide_${stamp}_3`,
                    layout: 'formula',
                    title: 'Lagrangian Formulation',
                    subtitle: 'Euler-Lagrange Equations of Motion',
                    bgColor: '#0b1329',
                    textColor: '#f8fafc',
                    notes: 'Derive equations of motion for coupled oscillators using generalized coordinates.',
                    elements: [
                        { id: `el_${stamp}_3a`, type: 'formula', formula: '\\frac{d}{dt}\\left(\\frac{\\partial L}{\\partial \\dot{q}_i}\\right) - \\frac{\\partial L}{\\partial q_i} = 0', label: 'Euler-Lagrange Identity' },
                        { id: `el_${stamp}_3b`, type: 'text', content: 'Where L = T - V denotes the difference between kinetic and potential energies.' }
                    ]
                }
            ]
        };
    }
    if (tmplId === 'defense-deck') {
        return {
            title: 'Science Project Defense & Findings',
            slides: [
                {
                    id: `slide_${stamp}_1`,
                    layout: 'title',
                    title: 'Science Project Defense & Findings',
                    subtitle: `${schoolName} • Evaluation Committee Review`,
                    bgColor: '#1e1b4b',
                    textColor: '#f8fafc',
                    notes: 'Introduce team members, hypothesis, and prototype architecture.',
                    elements: [{ id: `el_${stamp}_1`, type: 'text', content: 'Empirical Benchmarks & Practical Validation' }]
                },
                {
                    id: `slide_${stamp}_2`,
                    layout: 'two_col',
                    title: 'Baseline vs Optimized System',
                    subtitle: 'Latency and resource comparison across 1,000 classroom trials',
                    bgColor: '#1e1b4b',
                    textColor: '#f8fafc',
                    notes: 'Compare memory efficiency and p99 latency under peak load.',
                    elements: [
                        { id: `el_${stamp}_2a`, type: 'column', header: 'Legacy Baseline', content: '• Mean Latency: 142 ms\n• Peak CPU: 68%\n• Manual CSV logging' },
                        { id: `el_${stamp}_2b`, type: 'column', header: 'Proposed Solution', content: '• Mean Latency: 18 ms\n• Peak CPU: 24%\n• Automated Cloud sync' }
                    ]
                }
            ]
        };
    }
    if (tmplId === 'seminar-keynote') {
        return {
            title: 'Academic Seminar & STEM Keynote',
            slides: [
                {
                    id: `slide_${stamp}_1`,
                    layout: 'title',
                    title: 'Annual STEM Innovation Keynote',
                    subtitle: `${schoolName} • Faculty & Student Colloquium`,
                    bgColor: '#4c0519',
                    textColor: '#fff1f2',
                    notes: 'Welcome attendees and summarize emerging school STEM research milestones.',
                    elements: [{ id: `el_${stamp}_1`, type: 'text', content: 'Translating Classroom Theory into Working Systems' }]
                },
                {
                    id: `slide_${stamp}_2`,
                    layout: 'bullets',
                    title: 'Key Pillars & Roadmap',
                    subtitle: 'Curriculum modernization highlights',
                    bgColor: '#0f172a',
                    textColor: '#f8fafc',
                    notes: 'Cover AI literacy, robotics integration, and student capstone showcases.',
                    elements: [
                        { id: `el_${stamp}_2a`, type: 'text', content: '• Hands-on instrumentation and live lab notebooks' },
                        { id: `el_${stamp}_2b`, type: 'text', content: '• Cross-disciplinary data science projects' },
                        { id: `el_${stamp}_2c`, type: 'text', content: '• Open exhibition & peer evaluation day' }
                    ]
                }
            ]
        };
    }
    return {
        title: 'Technical Workshop & Lab Demo',
        slides: [
            {
                id: `slide_${stamp}_1`,
                layout: 'title',
                title: 'Hands-On Technical Workshop',
                subtitle: `${schoolName} • Live Experiment & Walkthrough`,
                bgColor: '#064e3b',
                textColor: '#f0fdf4',
                notes: 'Verify student workstation software and network connectivity before step 1.',
                elements: [{ id: `el_${stamp}_1`, type: 'text', content: 'Step-by-step Hardware & Software Guided Practice' }]
            },
            {
                id: `slide_${stamp}_2`,
                layout: 'bullets',
                title: 'Workshop Architecture & Data Flow',
                subtitle: 'Live instrumentation pipeline',
                bgColor: '#064e3b',
                textColor: '#f0fdf4',
                notes: 'Walk through sensor calibration, stream capture, and summary export.',
                elements: [
                    { id: `el_${stamp}_2a`, type: 'text', content: '• Stage 1: Hardware calibration and zero-offset checks' },
                    { id: `el_${stamp}_2b`, type: 'text', content: '• Stage 2: Live telemetry stream capture & verification' },
                    { id: `el_${stamp}_2c`, type: 'text', content: '• Stage 3: Export report directly to LabSheets / LabDocs' }
                ]
            }
        ]
    };
}

export default function SlidesEditorPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { t } = useTranslation(['office', 'common']);
    const docIdParam = searchParams.get('id') || searchParams.get('docId');
    const driveFileIdParam = searchParams.get('driveFileId');
    const shareTokenParam = searchParams.get('shareToken') || searchParams.get('token');
    const titleParam = searchParams.get('title');

    const { user, isAuthenticated } = useAuthStore();
    const { language: appLanguage } = useLanguageStore();

    // Presentation state
    const [docId, setDocId] = useState(docIdParam || null);
    const [mediaDocId, setMediaDocId] = useState(null);
    const [title, setTitle] = useState(titleParam || 'Untitled Presentation');
    const [isDriveFile, setIsDriveFile] = useState(Boolean(driveFileIdParam));
    const [isDirty, setIsDirty] = useState(false);
    const [showSaveAsModal, setShowSaveAsModal] = useState(false);
    const [showCommandPalette, setShowCommandPalette] = useState(false);
    const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
    const [offlineSavedLocal, setOfflineSavedLocal] = useState(false);
    const [lastSavedTime, setLastSavedTime] = useState(null);
    const [openRenameSignal, setOpenRenameSignal] = useState(0);
    const [ribbonMode, setRibbonMode] = useState(() => (
        typeof window !== 'undefined' && localStorage.getItem('labrec_slides_ribbon_mode') === 'classic'
            ? 'classic'
            : 'simplified'
    ));
    const [viewMode, setViewMode] = useState('normal'); // 'normal' | 'sorter' | 'reading'
    const [sorterSelectedIndices, setSorterSelectedIndices] = useState([]);
    const [stageZoom, setStageZoom] = useState(100);
    const [showGridGuides, setShowGridGuides] = useState(false);
    const [showHistory, setShowHistory] = useState(false);
    const [showCommentsDrawer, setShowCommentsDrawer] = useState(false);
    const [unresolvedCommentCount, setUnresolvedCommentCount] = useState(0);
    const [showFindReplace, setShowFindReplace] = useState(false);
    const [deckFindQuery, setDeckFindQuery] = useState('');
    const [deckReplaceQuery, setDeckReplaceQuery] = useState('');
    const [isNotesDictating, setIsNotesDictating] = useState(false);
    const [captionsEnabled, setCaptionsEnabled] = useState(false);
    const [liveCaptionText, setLiveCaptionText] = useState('');
    const [saveStatus, setSaveStatus] = useState('saved'); // 'saving', 'saved', 'offline', 'error'
    const createDocInFlightRef = useRef(null);
    const savingRef = useRef(false);
    const notesRecRef = useRef(null);
    const captionsRecRef = useRef(null);
    const isDirtyRef = useRef(false);
    isDirtyRef.current = isDirty;
    const [showWelcomeHub, setShowWelcomeHub] = useState(!docIdParam && !driveFileIdParam && !shareTokenParam);
    const [isInitialLoading, setIsInitialLoading] = useState(true);
    const [slides, setSlides] = useState(DEFAULT_SLIDES);
    const [currentSlideIndex, setCurrentSlideIndex] = useState(0);

    // Aspect Ratio, Transitions, Writing Direction, Header/Footer & Print Setup
    const [aspectRatio, setAspectRatio] = useState('16:9'); // '16:9' | '4:3'
    const [slideTransition, setSlideTransition] = useState('fade'); // 'none' | 'fade' | 'slide' | 'zoom'
    const [deckDir, setDeckDir] = useState(appLanguage === 'ur' ? 'rtl' : 'ltr');
    const [headerFooter, setHeaderFooter] = useState(() => normalizeHeaderFooterConfig('slides'));
    const [printSettings, setPrintSettings] = useState(() => createDefaultPrintSettings('slides'));

    // Multi-presentation Document Tabs
    const [presentationTabs, setPresentationTabs] = useState(() => [
        {
            id: docIdParam || 'pres_initial',
            title: titleParam || 'Untitled Presentation',
            docId: docIdParam || null,
            mediaDocId: null,
            slides: DEFAULT_SLIDES,
            isDirty: false,
            currentSlideIndex: 0,
            aspectRatio: '16:9',
            slideTransition: 'fade',
            headerFooter: normalizeHeaderFooterConfig('slides'),
            printSettings: createDefaultPrintSettings('slides')
        }
    ]);
    const [activePresentationId, setActivePresentationId] = useState(docIdParam || 'pres_initial');

    // Selection, Undo/Redo, Drag Preview & Clipboard
    const [selectedElIdx, setSelectedElIdx] = useState(null);
    const [editingShapeIdx, setEditingShapeIdx] = useState(null);
    const [elementClipboard, setElementClipboard] = useState(null);
    const [undoStack, setUndoStack] = useState([]);
    const [redoStack, setRedoStack] = useState([]);
    const [dragOffset, setDragOffset] = useState(null); // { idx, dxPct, dyPct }
    const [resizePreview, setResizePreview] = useState(null); // { idx, dwPct, dhPct }
    const [draggedSlideIdx, setDraggedSlideIdx] = useState(null);
    const [isExportingImages, setIsExportingImages] = useState(false);

    // Presentation mode (F5 / Shift+F5)
    const [isPresenting, setIsPresenting] = useState(false);
    const [blankMode, setBlankMode] = useState(null); // null | 'black' | 'white'
    const [laserActive, setLaserActive] = useState(false);
    const [laserPos, setLaserPos] = useState({ x: -100, y: -100 });

    // Dialog & Layout States
    const [showBgModal, setShowBgModal] = useState(false);
    const [showShapeModal, setShowShapeModal] = useState(false);
    const [showImageModal, setShowImageModal] = useState(false);
    const [imageUrlInput, setImageUrlInput] = useState('');
    const [imageCaptionInput, setImageCaptionInput] = useState('');
    const [showTableModal, setShowTableModal] = useState(false);
    const [tableRowsInput, setTableRowsInput] = useState(3);
    const [tableColsInput, setTableColsInput] = useState(3);
    const [showChartModal, setShowChartModal] = useState(false);
    const [chartTitleInput, setChartTitleInput] = useState('Experiment Performance Summary');
    const [chartLabelsInput, setChartLabelsInput] = useState('Trial 1, Trial 2, Trial 3, Trial 4');
    const [chartValuesInput, setChartValuesInput] = useState('68, 79, 86, 94');
    const [showSignatureModal, setShowSignatureModal] = useState(false);
    const [savedSignatures, setSavedSignatures] = useState([]);
    const [signaturesLoading, setSignaturesLoading] = useState(false);
    const [showNotesDrawer, setShowNotesDrawer] = useState(false);
    const [showHeaderFooterModal, setShowHeaderFooterModal] = useState(false);
    const [showPrintPreview, setShowPrintPreview] = useState(false);
    const [showShortcutsModal, setShowShortcutsModal] = useState(false);
    const [exportingPdf, setExportingPdf] = useState(false);

    // School Context, AI Copilot & Unified Share Modal
    const [schoolContext, setSchoolContext] = useState(null);
    const [showCopilotModal, setShowCopilotModal] = useState(false);
    const [copilotMode, setCopilotMode] = useState('lecture_deck');
    const [copilotClassId, setCopilotClassId] = useState('');
    const [copilotPrompt, setCopilotPrompt] = useState('');
    const [copilotLoading, setCopilotLoading] = useState(false);
    const [copilotPreview, setCopilotPreview] = useState(null);
    const [showShareModal, setShowShareModal] = useState(false);

    // Shape Dragging / Resizing & Export Capture Refs
    const stageRef = useRef(null);
    const exportCaptureContainerRef = useRef(null);
    const draggingShapeRef = useRef(null);
    const resizingShapeRef = useRef(null);
    const pointerRafRef = useRef(null);
    const slideNumberBufferRef = useRef('');
    const slideNumberTimerRef = useRef(null);
    const autoSaveTimerRef = useRef(null);
    const mediaSyncTimerRef = useRef(null);
    const globalSlidesKeyRef = useRef(null);

    // Presenter View Runner State
    const [isPresenterMode, setIsPresenterMode] = useState(false);
    const [elapsedSeconds, setElapsedSeconds] = useState(0);
    const [timerRunning, setTimerRunning] = useState(true);

    // Presenter timer
    useEffect(() => {
        let interval = null;
        if (isPresenterMode && timerRunning) {
            interval = setInterval(() => {
                setElapsedSeconds(prev => prev + 1);
            }, 1000);
        }
        return () => {
            if (interval) clearInterval(interval);
        };
    }, [isPresenterMode, timerRunning]);

    const formatTime = (seconds) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    // Active dropdown menus
    const [activeMenu, setActiveMenu] = useState(null); // 'file', 'edit', 'view', 'insert', 'slide', 'help'
    const [showExportMenu, setShowExportMenu] = useState(false);

    // Visual Thumbnail Picture Preview Badge on Every Addition
    const [additionBadge, setAdditionBadge] = useState(null);

    const triggerAdditionBadge = useCallback((badgeTitle, subtitle, type = 'slide') => {
        setAdditionBadge({ title: badgeTitle, subtitle, type, timestamp: Date.now() });
        setTimeout(() => {
            setAdditionBadge(prev => (prev?.title === badgeTitle ? null : prev));
        }, 3600);
    }, []);

    // Global Theme State
    const { theme } = useThemeStore();
    const [isDark, setIsDark] = useState(true);

    useEffect(() => {
        const updateTheme = () => {
            if (theme === 'dark' || theme === 'contrast') {
                setIsDark(true);
            } else if (theme === 'light') {
                setIsDark(false);
            } else if (theme === 'system') {
                setIsDark(typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches);
            }
        };
        updateTheme();
        if (typeof window !== 'undefined') {
            const mq = window.matchMedia('(prefers-color-scheme: dark)');
            const listener = () => { if (theme === 'system') updateTheme(); };
            mq.addEventListener('change', listener);
            return () => mq.removeEventListener('change', listener);
        }
    }, [theme]);

    // Fetch live school context
    useEffect(() => {
        api.get('/office/documents/school-context')
            .then((res) => {
                if (res.data?.success && res.data.data) {
                    const ctx = res.data.data;
                    setSchoolContext(ctx);
                    const firstClassId = ctx.classes?.[0]?.id || '';
                    if (firstClassId) {
                        setCopilotClassId(prev => prev || firstClassId);
                    }
                }
            })
            .catch(() => {});
    }, []);

    const currentSlide = slides[currentSlideIndex] || slides[0];
    const isLightSlide = isLightHexColor(currentSlide?.bgColor);

    const getSlideFooterDisplay = useCallback((slideIdx, slideObj) => {
        const scfg = headerFooter?.slides || {};
        if (scfg.hideOnTitleSlide && (slideObj?.layout === 'title' || slideIdx === 0) && slideIdx === 0) {
            return null;
        }
        const today = formatDateLocale(new Date());
        const dateLabel = scfg.showDateTime
            ? (scfg.dateMode === 'fixed' ? (scfg.fixedDateText || today) : today)
            : '';
        const footerLabel = scfg.showFooter !== false
            ? (scfg.footerText || `${schoolContext?.school?.name || 'LabSlides'} • Interactive Office Suite`)
            : '';
        const slideNumLabel = scfg.showSlideNumber !== false
            ? `Slide ${slideIdx + 1} of ${slides.length}`
            : '';
        return { dateLabel, footerLabel, slideNumLabel };
    }, [headerFooter, schoolContext, slides.length]);

    const latestDeckRef = useRef({
        title,
        docId,
        mediaDocId,
        currentSlideIndex,
        slides,
        aspectRatio,
        slideTransition,
        headerFooter,
        printSettings
    });
    latestDeckRef.current = {
        title,
        docId,
        mediaDocId,
        currentSlideIndex,
        slides,
        aspectRatio,
        slideTransition,
        headerFooter,
        printSettings
    };

    const buildDeckPayload = useCallback((overrideSlides = null, overrideTitle = null) => {
        const snap = latestDeckRef.current;
        return {
            title: (overrideTitle ?? snap.title) || 'Untitled Presentation',
            docType: 'presentation',
            content: {
                activeSlide: snap.currentSlideIndex,
                slides: overrideSlides || snap.slides,
                aspectRatio: snap.aspectRatio,
                slideTransition: snap.slideTransition,
                headerFooter: snap.headerFooter,
                printSettings: snap.printSettings
            }
        };
    }, []);

    // Always-on IndexedDB offline backup + debounced Cloud sync (Google Slides style)
    const triggerAutoSave = useCallback((overrideSlides = null, overrideTitle = null, { immediate = false } = {}) => {
        setIsDirty(true);

        const localPayload = buildDeckPayload(overrideSlides, overrideTitle);
        const draftKey = latestDeckRef.current.docId || latestDeckRef.current.mediaDocId || activePresentationId || 'slides_active';
        saveOfflineDraft('slides', draftKey, {
            docId: latestDeckRef.current.docId || null,
            mediaDocId: latestDeckRef.current.mediaDocId || null,
            title: localPayload.title || 'Untitled Presentation',
            content: localPayload.content,
            pendingSync: true,
            updatedAt: Date.now()
        }).then(() => setOfflineSavedLocal(true)).catch(() => {});

        if ((typeof navigator !== 'undefined' && !navigator.onLine) || !isAuthenticated) {
            setSaveStatus('offline');
            return;
        }

        setSaveStatus('saving');
        if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);

        autoSaveTimerRef.current = setTimeout(async () => {
            savingRef.current = true;
            try {
                const payload = buildDeckPayload(overrideSlides, overrideTitle);
                let savedId = latestDeckRef.current.docId;

                if (savedId) {
                    const putRes = await api.put(`/office/documents/${savedId}`, {
                        ...payload,
                        mediaDocId: latestDeckRef.current.mediaDocId || undefined
                    });
                    if (putRes.data?.data?.id && putRes.data.data.id !== savedId) {
                        savedId = putRes.data.data.id;
                        setDocId(savedId);
                    }
                } else {
                    if (!createDocInFlightRef.current) {
                        createDocInFlightRef.current = api.post('/office/documents', {
                            ...payload,
                            mediaDocId: latestDeckRef.current.mediaDocId || undefined,
                            metadata: latestDeckRef.current.mediaDocId ? { documentId: latestDeckRef.current.mediaDocId } : undefined
                        });
                    }
                    const res = await createDocInFlightRef.current;
                    createDocInFlightRef.current = null;
                    if (res.data?.success && res.data.data?.id) {
                        savedId = res.data.data.id;
                        setDocId(savedId);
                        if (typeof window !== 'undefined') {
                            const url = new URL(window.location.href);
                            url.searchParams.set('id', savedId);
                            url.searchParams.delete('docId');
                            window.history.replaceState(null, '', url.toString());
                        }
                    }
                }

                if (latestDeckRef.current.mediaDocId && savedId) {
                    if (mediaSyncTimerRef.current) clearTimeout(mediaSyncTimerRef.current);
                    mediaSyncTimerRef.current = setTimeout(() => {
                        const latestPayload = buildDeckPayload();
                        api.post('/office/documents/save-to-media-files', {
                            docType: 'presentation',
                            format: 'pptx',
                            title: latestPayload.title,
                            content: latestPayload.content,
                            documentId: latestDeckRef.current.mediaDocId,
                            officeDocId: savedId
                        }).catch(() => {});
                    }, 4000);
                }

                setIsDirty(false);
                setOfflineSavedLocal(false);
                setSaveStatus('saved');
                setLastSavedTime(new Date());
                await clearIndexedOfflineDraft('slides', draftKey).catch(() => {});
                if (savedId && savedId !== draftKey) {
                    await clearIndexedOfflineDraft('slides', savedId).catch(() => {});
                }
            } catch (err) {
                createDocInFlightRef.current = null;
                console.error('Auto-sync error:', err);
                const isOffline = (typeof navigator !== 'undefined' && !navigator.onLine) || !err?.response;
                setSaveStatus(isOffline ? 'offline' : 'error');
            } finally {
                savingRef.current = false;
            }
        }, immediate ? 50 : 950);
    }, [buildDeckPayload, activePresentationId, isAuthenticated]);

    useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const onOnline = () => {
            setIsOnline(true);
            if (isDirtyRef.current || offlineSavedLocal) {
                triggerAutoSave(null, null, { immediate: true });
            }
        };
        const onOffline = () => {
            setIsOnline(false);
            setSaveStatus('offline');
        };
        window.addEventListener('online', onOnline);
        window.addEventListener('offline', onOffline);
        return () => {
            window.removeEventListener('online', onOnline);
            window.removeEventListener('offline', onOffline);
        };
    }, [offlineSavedLocal, triggerAutoSave]);

    useEffect(() => {
        return () => {
            if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
            if (mediaSyncTimerRef.current) clearTimeout(mediaSyncTimerRef.current);
            if (pointerRafRef.current) cancelAnimationFrame(pointerRafRef.current);
            if (slideNumberTimerRef.current) clearTimeout(slideNumberTimerRef.current);
        };
    }, []);

    const pushUndoSnapshot = useCallback((snapshotSlides) => {
        const copy = typeof structuredClone === 'function'
            ? structuredClone(snapshotSlides)
            : JSON.parse(JSON.stringify(snapshotSlides));
        setUndoStack(prev => [...prev.slice(-24), copy]);
        setRedoStack([]);
    }, []);

    const handleUndo = useCallback(() => {
        setUndoStack(prev => {
            if (prev.length === 0) return prev;
            const targetSlides = prev[prev.length - 1];
            const currentCopy = typeof structuredClone === 'function'
                ? structuredClone(latestDeckRef.current.slides)
                : JSON.parse(JSON.stringify(latestDeckRef.current.slides));
            setRedoStack(r => [...r.slice(-24), currentCopy]);
            setSlides(targetSlides);
            setSelectedElIdx(null);
            triggerAutoSave(targetSlides);
            toast.success('Undid slide action');
            return prev.slice(0, -1);
        });
    }, [triggerAutoSave]);

    const handleRedo = useCallback(() => {
        setRedoStack(prev => {
            if (prev.length === 0) return prev;
            const targetSlides = prev[prev.length - 1];
            const currentCopy = typeof structuredClone === 'function'
                ? structuredClone(latestDeckRef.current.slides)
                : JSON.parse(JSON.stringify(latestDeckRef.current.slides));
            setUndoStack(u => [...u.slice(-24), currentCopy]);
            setSlides(targetSlides);
            setSelectedElIdx(null);
            triggerAutoSave(targetSlides);
            toast.success('Redid slide action');
            return prev.slice(0, -1);
        });
    }, [triggerAutoSave]);

    const applyTabDeckState = useCallback((target) => {
        setTitle(target.title || 'Untitled Presentation');
        setDocId(target.docId || (target.id?.startsWith('pres_') ? null : target.id) || null);
        setMediaDocId(target.mediaDocId || null);
        setIsDirty(Boolean(target.isDirty));
        setSaveStatus(target.saveStatus || (isOnline ? 'saved' : 'offline'));
        if (target.slides) {
            setSlides(target.slides.map(canonicalizeSlide));
            setCurrentSlideIndex(target.currentSlideIndex || 0);
        }
        setAspectRatio(target.aspectRatio || '16:9');
        setSlideTransition(target.slideTransition || 'fade');
        setHeaderFooter(target.headerFooter ? normalizeHeaderFooterConfig('slides', target.headerFooter) : normalizeHeaderFooterConfig('slides'));
        setPrintSettings(target.printSettings ? { ...createDefaultPrintSettings('slides'), ...target.printSettings } : createDefaultPrintSettings('slides'));
        setSelectedElIdx(null);
        setUndoStack([]);
        setRedoStack([]);
    }, [isOnline]);

    const handleSelectPresentation = (presId) => {
        if (presId === activePresentationId) return;
        setPresentationTabs(prev => prev.map(p => (
            p.id === activePresentationId
                ? { ...p, slides, title, currentSlideIndex, docId, mediaDocId, aspectRatio, slideTransition, headerFooter, printSettings, isDirty, saveStatus }
                : p
        )));
        const target = presentationTabs.find(p => p.id === presId);
        if (target) {
            setActivePresentationId(presId);
            applyTabDeckState(target);
        }
    };

    const handleAddPresentation = () => {
        const newId = `pres_${Date.now()}`;
        const newTitle = `Untitled Presentation ${presentationTabs.length + 1}`;
        const freshSlides = DEFAULT_SLIDES.map((s, i) => ({
            ...(typeof structuredClone === 'function' ? structuredClone(s) : JSON.parse(JSON.stringify(s))),
            id: `slide_${Date.now()}_${i}`
        }));
        const newPres = {
            id: newId,
            title: newTitle,
            docId: null,
            mediaDocId: null,
            slides: freshSlides,
            isDirty: false,
            currentSlideIndex: 0,
            aspectRatio: '16:9',
            slideTransition: 'fade',
            headerFooter: normalizeHeaderFooterConfig('slides'),
            printSettings: createDefaultPrintSettings('slides')
        };
        setPresentationTabs(prev => [
            ...prev.map(p => (
                p.id === activePresentationId
                    ? { ...p, slides, title, currentSlideIndex, docId, mediaDocId, aspectRatio, slideTransition, headerFooter, printSettings, isDirty, saveStatus }
                    : p
            )),
            newPres
        ]);
        setActivePresentationId(newId);
        applyTabDeckState(newPres);
    };

    const handleClosePresentation = (presId, e) => {
        if (e) e.stopPropagation();
        if (presentationTabs.length <= 1) return;
        const newTabs = presentationTabs.filter(p => p.id !== presId);
        setPresentationTabs(newTabs);
        if (activePresentationId === presId) {
            const nextPres = newTabs[newTabs.length - 1];
            setActivePresentationId(nextPres.id);
            applyTabDeckState(nextPres);
        }
    };

    // Load or initialize presentation (supports Drive, Shared Token, and Office Doc ID)
    useEffect(() => {
        const loadPresentation = async () => {
            if (driveFileIdParam) {
                try {
                    setSaveStatus('saving');
                    toast.loading('Loading presentation from Google Drive...', { id: 'gdrive-load' });
                    const res = await api.get(`/office/documents/drive/${driveFileIdParam}`);
                    if (res.data?.success && res.data.data) {
                        const d = res.data.data;
                        setTitle(d.title || 'Google Drive Presentation');
                        setIsDriveFile(true);
                        if (d.content?.slides && Array.isArray(d.content.slides) && d.content.slides.length > 0) {
                            setSlides(d.content.slides.map(canonicalizeSlide));
                            setCurrentSlideIndex(0);
                        }
                        if (d.content?.aspectRatio) setAspectRatio(d.content.aspectRatio);
                        if (d.content?.slideTransition) setSlideTransition(d.content.slideTransition);
                        if (d.content?.headerFooter) setHeaderFooter(normalizeHeaderFooterConfig('slides', d.content.headerFooter));
                        if (d.content?.printSettings) setPrintSettings(prev => ({ ...prev, ...d.content.printSettings }));
                        toast.success(`Loaded "${d.title}" from Google Drive!`, { id: 'gdrive-load' });
                    }
                    setSaveStatus('saved');
                } catch (err) {
                    console.error('Failed to load Google Drive file:', err);
                    toast.error('Could not load Google Drive file', { id: 'gdrive-load' });
                    setSaveStatus('offline');
                } finally {
                    setIsInitialLoading(false);
                }
            } else if (shareTokenParam) {
                try {
                    const res = await api.get(`/office/documents/shared/${shareTokenParam}`);
                    const d = res.data?.data;
                    if (d) {
                        setTitle(d.title || 'Shared Presentation');
                        setDocId(d.id);
                        if (d.current_content?.slides && Array.isArray(d.current_content.slides) && d.current_content.slides.length > 0) {
                            setSlides(d.current_content.slides.map(canonicalizeSlide));
                            setCurrentSlideIndex(d.current_content.activeSlide || 0);
                        }
                        if (d.current_content?.aspectRatio) setAspectRatio(d.current_content.aspectRatio);
                        if (d.current_content?.slideTransition) setSlideTransition(d.current_content.slideTransition);
                        if (d.current_content?.headerFooter) setHeaderFooter(normalizeHeaderFooterConfig('slides', d.current_content.headerFooter));
                        if (d.current_content?.printSettings) setPrintSettings(prev => ({ ...prev, ...d.current_content.printSettings }));
                        toast.success(`Opened shared deck "${d.title}"`);
                    }
                } catch (err) {
                    console.error('Failed to load shared presentation:', err);
                    toast.error('Could not load shared presentation link');
                } finally {
                    setIsInitialLoading(false);
                }
            } else if (docIdParam) {
                try {
                    let d = null;
                    const res = await api.get(`/office/documents/${docIdParam}`).catch(() => null);
                    const hasDeckContent = Boolean(res?.data?.success && res.data?.data?.current_content?.slides);
                    if (hasDeckContent) {
                        d = res.data.data;
                    } else {
                        const parsedRes = await api.get(`/office/documents/${docIdParam}/download-parsed`).catch(() => null);
                        if (parsedRes?.data?.success && parsedRes.data.data) {
                            const parsed = parsedRes.data.data;
                            d = {
                                id: parsed.officeDocId || null,
                                title: parsed.title || 'Presentation',
                                metadata: { documentId: parsed.mediaDocId || (!parsed.officeDocId ? docIdParam : null) },
                                current_content: parsed.content,
                                updated_at: parsed.updated_at
                            };
                        }
                    }
                    if (d) {
                        const resolvedMedia = d.metadata?.documentId || null;
                        const pendingOffline = await findPendingOfflineDraft('slides', { docId: d.id, mediaDocId: resolvedMedia });
                        const useOffline = shouldRestoreOfflineDraft(pendingOffline, d.updated_at ? new Date(d.updated_at).getTime() : 0);
                        const activeContent = useOffline ? pendingOffline.content : d.current_content;
                        setTitle((useOffline ? pendingOffline.title : d.title) || 'Untitled Presentation');
                        setDocId(d.id || null);
                        setIsDirty(Boolean(useOffline));
                        setOfflineSavedLocal(Boolean(useOffline));
                        setSaveStatus(useOffline ? 'saving' : 'saved');
                        if (resolvedMedia) setMediaDocId(resolvedMedia);
                        if (activeContent?.slides && Array.isArray(activeContent.slides) && activeContent.slides.length > 0) {
                            setSlides(activeContent.slides.map(canonicalizeSlide));
                            setCurrentSlideIndex(activeContent.activeSlide || 0);
                        }
                        if (activeContent?.aspectRatio) setAspectRatio(activeContent.aspectRatio);
                        if (activeContent?.slideTransition) setSlideTransition(activeContent.slideTransition);
                        if (activeContent?.headerFooter) setHeaderFooter(normalizeHeaderFooterConfig('slides', activeContent.headerFooter));
                        if (activeContent?.printSettings) setPrintSettings(prev => ({ ...prev, ...activeContent.printSettings }));
                        if (useOffline) toast('Restored unsynced offline slides — syncing...', { icon: '🔄' });
                    } else {
                        const offlineFallback = await findPendingOfflineDraft('slides', { docId: docIdParam, mediaDocId: docIdParam });
                        if (offlineFallback?.content?.slides) {
                            setTitle(offlineFallback.title || 'Offline Presentation');
                            setDocId(offlineFallback.docId || null);
                            if (offlineFallback.mediaDocId) setMediaDocId(offlineFallback.mediaDocId);
                            setSlides(offlineFallback.content.slides.map(canonicalizeSlide));
                            setCurrentSlideIndex(offlineFallback.content.activeSlide || 0);
                            setIsDirty(true);
                            setOfflineSavedLocal(true);
                            setSaveStatus('offline');
                            toast('Opened offline cached presentation — changes will sync when online');
                        }
                    }
                } catch (err) {
                    console.error('Failed to load presentation:', err);
                    toast.error('Could not load presentation');
                } finally {
                    setIsInitialLoading(false);
                }
            } else {
                setIsInitialLoading(false);
            }
        };

        loadPresentation();
    }, [docIdParam, driveFileIdParam, shareTokenParam, titleParam]);

    // Attach stable keyboard listener delegating to globalSlidesKeyRef
    useEffect(() => {
        const onKeyDown = (e) => {
            if (typeof globalSlidesKeyRef.current === 'function') {
                globalSlidesKeyRef.current(e);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    const createFreshDeck = useCallback(async (nextTitle, rawSlides) => {
        const canonSlides = (Array.isArray(rawSlides) && rawSlides.length > 0 ? rawSlides : DEFAULT_SLIDES).map(canonicalizeSlide);
        setShowWelcomeHub(false);
        setTitle(nextTitle);
        setSlides(canonSlides);
        setCurrentSlideIndex(0);
        setDocId(null);
        setMediaDocId(null);
        setSelectedElIdx(null);
        setUndoStack([]);
        setRedoStack([]);

        try {
            setSaveStatus('saving');
            const res = await api.post('/office/documents', {
                title: nextTitle,
                docType: 'presentation',
                content: {
                    activeSlide: 0,
                    slides: canonSlides,
                    aspectRatio,
                    slideTransition,
                    headerFooter,
                    printSettings
                }
            });
            if (res.data?.success && res.data.data?.id) {
                const newId = res.data.data.id;
                setDocId(newId);
                setPresentationTabs(prev => prev.map(p => (
                    p.id === activePresentationId
                        ? { ...p, id: newId, docId: newId, mediaDocId: null, title: nextTitle, slides: canonSlides, currentSlideIndex: 0 }
                        : p
                )));
                setActivePresentationId(newId);
                if (typeof window !== 'undefined') {
                    const url = new URL(window.location.href);
                    url.searchParams.set('id', newId);
                    url.searchParams.delete('docId');
                    window.history.replaceState(null, '', url.toString());
                }
                setSaveStatus('saved');
                return newId;
            }
        } catch (err) {
            console.error('Failed to create new presentation:', err);
            setSaveStatus('offline');
        }
        return null;
    }, [activePresentationId, aspectRatio, slideTransition, headerFooter, printSettings]);

    const ensurePresentationDocId = useCallback(async () => {
        const payload = buildDeckPayload();
        let activeId = latestDeckRef.current.docId;
        if (activeId) {
            const putRes = await api.put(`/office/documents/${activeId}`, {
                ...payload,
                mediaDocId: latestDeckRef.current.mediaDocId || undefined
            });
            const finalId = putRes.data?.data?.id || activeId;
            if (finalId !== activeId) setDocId(finalId);
            return finalId;
        }
        if (!createDocInFlightRef.current) {
            createDocInFlightRef.current = api.post('/office/documents', {
                ...payload,
                metadata: latestDeckRef.current.mediaDocId ? { documentId: latestDeckRef.current.mediaDocId } : undefined
            });
        }
        const res = await createDocInFlightRef.current;
        createDocInFlightRef.current = null;
        const newId = res.data?.data?.id || null;
        if (newId) {
            setDocId(newId);
            if (typeof window !== 'undefined') {
                const url = new URL(window.location.href);
                url.searchParams.set('id', newId);
                url.searchParams.delete('docId');
                window.history.replaceState(null, '', url.toString());
            }
            activeId = newId;
        }
        return activeId;
    }, [buildDeckPayload]);

    const ensurePresentationSaved = useCallback(async ({ saveToMedia = false, overrideTitle = null } = {}) => {
        if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
        if (mediaSyncTimerRef.current) clearTimeout(mediaSyncTimerRef.current);
        const draftKey = latestDeckRef.current.docId || latestDeckRef.current.mediaDocId || activePresentationId || 'slides_active';
        const effectivePayload = buildDeckPayload(null, overrideTitle || latestDeckRef.current.title);
        await saveOfflineDraft('slides', draftKey, {
            docId: latestDeckRef.current.docId || null,
            mediaDocId: latestDeckRef.current.mediaDocId || null,
            title: effectivePayload.title,
            content: effectivePayload.content,
            pendingSync: true,
            updatedAt: Date.now()
        }).catch(() => {});
        setOfflineSavedLocal(true);

        if ((typeof navigator !== 'undefined' && !navigator.onLine) || !isAuthenticated) {
            setSaveStatus('offline');
            return { docId: latestDeckRef.current.docId || null, mediaDocId: latestDeckRef.current.mediaDocId || null };
        }

        savingRef.current = true;
        setSaveStatus('saving');
        try {
            if (overrideTitle) {
                setTitle(overrideTitle);
                latestDeckRef.current.title = overrideTitle;
            }
            const activeId = await ensurePresentationDocId();
            let currentMediaId = latestDeckRef.current.mediaDocId;
            if ((saveToMedia || currentMediaId) && activeId) {
                const payload = buildDeckPayload(null, overrideTitle || latestDeckRef.current.title);
                const res = await api.post('/office/documents/save-to-media-files', {
                    docType: 'presentation',
                    format: 'pptx',
                    title: payload.title,
                    content: payload.content,
                    documentId: currentMediaId,
                    officeDocId: activeId
                });
                const mId = res.data?.data?.mediaDocId || res.data?.data?.document?.id;
                if (mId) {
                    currentMediaId = mId;
                    setMediaDocId(mId);
                }
            }
            setIsDirty(false);
            setOfflineSavedLocal(false);
            setSaveStatus('saved');
            setLastSavedTime(new Date());
            await clearIndexedOfflineDraft('slides', draftKey).catch(() => {});
            if (activeId && activeId !== draftKey) {
                await clearIndexedOfflineDraft('slides', activeId).catch(() => {});
            }
            return { docId: activeId, mediaDocId: currentMediaId };
        } finally {
            savingRef.current = false;
        }
    }, [buildDeckPayload, ensurePresentationDocId, activePresentationId, isAuthenticated]);

    const handleForceSave = useCallback(async () => {
        try {
            await ensurePresentationSaved({ saveToMedia: Boolean(latestDeckRef.current.mediaDocId) });
            if (typeof navigator === 'undefined' || navigator.onLine) {
                toast.success('All slides synced to Cloud');
            } else {
                toast('Offline — slides saved locally on this device', { icon: '💾' });
            }
        } catch (err) {
            console.error('Sync error:', err);
            const isOffline = (typeof navigator !== 'undefined' && !navigator.onLine) || !err?.response;
            setSaveStatus(isOffline ? 'offline' : 'error');
            toast[isOffline ? 'success' : 'error'](isOffline ? 'Saved locally — will sync when online' : 'Could not sync presentation (saved locally)');
        }
    }, [ensurePresentationSaved]);

    const handleCommitRenameSlides = useCallback(async (nextTitle) => {
        const cleanTitle = String(nextTitle || '').trim() || 'Untitled Presentation';
        const changed = cleanTitle !== title;
        setTitle(cleanTitle);
        latestDeckRef.current.title = cleanTitle;
        if (!docId) {
            if (changed) setIsDirty(true);
            return;
        }
        try {
            const putRes = await api.put(`/office/documents/${docId}`, {
                title: cleanTitle,
                mediaDocId: mediaDocId || undefined
            });
            if (putRes.data?.data?.id && putRes.data.data.id !== docId) {
                setDocId(putRes.data.data.id);
            }
            setSaveStatus('saved');
            setLastSavedTime(new Date());
            if (changed) toast.success(`Renamed to "${cleanTitle}"`);
        } catch (err) {
            console.error('Failed to rename deck:', err);
            toast.error('Could not rename cloud presentation');
        }
    }, [docId, mediaDocId, title]);

    const handleToggleRibbonModeSlides = useCallback(() => {
        setRibbonMode((prev) => {
            const next = prev === 'classic' ? 'simplified' : 'classic';
            if (typeof window !== 'undefined') {
                try { localStorage.setItem('labrec_slides_ribbon_mode', next); } catch {}
            }
            return next;
        });
    }, []);

    useEffect(() => {
        const onBeforeUnload = (e) => {
            if (savingRef.current) {
                e.preventDefault();
                e.returnValue = '';
            }
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, []);

    const handleSaveToOfficeMediaFiles = async () => {
        try {
            toast.loading('Saving to Office Media Files/Presentations...', { id: 'slides-media-save' });
            const saved = await ensurePresentationSaved({ saveToMedia: true });
            if (saved?.mediaDocId) {
                toast.success('Successfully saved to Office Media Files > Presentations (Slides)!', { id: 'slides-media-save' });
            } else {
                toast.error('Failed to save to Office Media Files', { id: 'slides-media-save' });
            }
        } catch (err) {
            console.error('Save to media error:', err);
            setSaveStatus('offline');
            toast.error('Could not save to Office Media Files', { id: 'slides-media-save' });
        }
    };

    const handleNativePptxUpload = async (file) => {
        if (!file) return;
        const fileName = file.name || 'Imported Presentation';
        const baseTitle = fileName.replace(/\.[^/.]+$/, '');
        try {
            setIsInitialLoading(true);
            setShowWelcomeHub(false);
            toast.loading(`Importing "${fileName}"...`, { id: 'slides-import' });

            if (/\.json$/i.test(fileName)) {
                const jsonText = await file.text();
                const parsed = JSON.parse(jsonText);
                const deckSlides = Array.isArray(parsed) ? parsed : (parsed.slides || DEFAULT_SLIDES);
                await createFreshDeck(parsed.title || baseTitle, deckSlides);
                toast.success(`Imported "${fileName}"!`, { id: 'slides-import' });
                return;
            }

            const formData = new FormData();
            formData.append('file', file);
            const res = await api.post('/office/documents/parse-pptx', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            const parsed = res.data?.data;
            if (parsed && Array.isArray(parsed.slides) && parsed.slides.length > 0) {
                await createFreshDeck(parsed.title || baseTitle, parsed.slides);
                toast.success(`Parsed "${fileName}" (${parsed.slides.length} slides)!`, { id: 'slides-import' });
            } else {
                toast.error('Could not extract slides from presentation', { id: 'slides-import' });
            }
        } catch (err) {
            console.error('PPTX import failed:', err);
            toast.error(err.response?.data?.message || 'Failed to parse .pptx file', { id: 'slides-import' });
        } finally {
            setIsInitialLoading(false);
        }
    };

    const handleOpenOfficeDoc = async (fileItem) => {
        try {
            setIsInitialLoading(true);
            setShowWelcomeHub(false);
            toast.loading(`Opening "${fileItem.name}"...`, { id: 'slides-open' });
            if (fileItem.id) {
                const res = await api.get(`/office/documents/${fileItem.id}`).catch(() => null);
                const d = res?.data?.data;
                if (d && d.current_content?.slides) {
                    const resolvedMedia = d.metadata?.documentId || null;
                    const pendingOffline = await findPendingOfflineDraft('slides', { docId: d.id, mediaDocId: resolvedMedia });
                    const useOffline = shouldRestoreOfflineDraft(pendingOffline, d.updated_at ? new Date(d.updated_at).getTime() : 0);
                    const activeContent = useOffline ? pendingOffline.content : d.current_content;
                    setDocId(d.id);
                    setIsDirty(Boolean(useOffline));
                    setOfflineSavedLocal(Boolean(useOffline));
                    setMediaDocId(resolvedMedia);
                    setTitle((useOffline ? pendingOffline.title : d.title) || fileItem.name);
                    if (Array.isArray(activeContent.slides) && activeContent.slides.length > 0) {
                        setSlides(activeContent.slides.map(canonicalizeSlide));
                        setCurrentSlideIndex(0);
                    }
                    toast.success(`Opened "${fileItem.name}"!`);
                    return;
                }
                const parsedRes = await api.get(`/office/documents/${fileItem.id}/download-parsed`).catch(() => null);
                const parsed = parsedRes?.data?.data;
                if (parsed && parsed.content?.slides) {
                    const officeId = parsed.officeDocId || null;
                    const mId = parsed.mediaDocId || fileItem.id;
                    const pendingOffline = await findPendingOfflineDraft('slides', { docId: officeId, mediaDocId: mId });
                    const useOffline = shouldRestoreOfflineDraft(pendingOffline, parsed.updated_at ? new Date(parsed.updated_at).getTime() : 0);
                    const activeContent = useOffline ? pendingOffline.content : parsed.content;
                    setDocId(officeId);
                    setMediaDocId(mId);
                    setTitle((useOffline ? pendingOffline.title : parsed.title) || fileItem.name.replace(/\.[^/.]+$/, ''));
                    setSlides(activeContent.slides.map(canonicalizeSlide));
                    setCurrentSlideIndex(0);
                    setIsDirty(Boolean(useOffline));
                    setOfflineSavedLocal(Boolean(useOffline));
                    toast.success(`Opened "${fileItem.name}"!`);
                    return;
                }
            }
            if (fileItem.url) {
                router.push(`/documents/slides-editor?docId=${fileItem.id}`);
            }
        } catch (err) {
            console.error('Failed to open doc:', err);
            toast.error('Could not open presentation', { id: 'slides-open' });
        } finally {
            setIsInitialLoading(false);
        }
    };

    // Slide operations (all snapshot undo history)
    const addSlide = useCallback((layout = 'bullets') => {
        pushUndoSnapshot(slides);
        const elementsByLayout = {
            title: [{ id: `el_${Date.now()}_1`, type: 'text', content: 'Presenter Name & Department' }],
            two_col: [
                { id: `el_${Date.now()}_1`, type: 'column', header: 'Column A', content: '• Key Concept 1\n• Supporting Metric' },
                { id: `el_${Date.now()}_2`, type: 'column', header: 'Column B', content: '• Comparative Benchmark\n• Key Result' }
            ],
            formula: [
                { id: `el_${Date.now()}_1`, type: 'formula', formula: 'F = m \\cdot a', label: 'Key Equation' },
                { id: `el_${Date.now()}_2`, type: 'text', content: 'Explain each variable and unit clearly.' }
            ],
            bullets: [
                { id: `el_${Date.now()}_1`, type: 'text', content: '• Point 1: Enter your lab observation' },
                { id: `el_${Date.now()}_2`, type: 'text', content: '• Point 2: Specify parameters and conclusions' }
            ]
        };
        const newSlide = {
            id: `slide_${Date.now()}`,
            title: 'New Slide Title',
            subtitle: 'Click to edit subtitle or add bulleted points',
            layout,
            bgColor: currentSlide.bgColor || '#0f172a',
            textColor: currentSlide.textColor || '#f8fafc',
            bgGradient: currentSlide.bgGradient || null,
            notes: '',
            hidden: false,
            elements: elementsByLayout[layout] || elementsByLayout.bullets
        };
        const updated = [...slides];
        updated.splice(currentSlideIndex + 1, 0, newSlide);
        setSlides(updated);
        setCurrentSlideIndex(currentSlideIndex + 1);
        setSelectedElIdx(null);
        triggerAutoSave(updated);
        triggerAdditionBadge('Slide Added', `Slide #${currentSlideIndex + 2} (${layout})`, 'slide');
        toast.success('Added new slide');
    }, [pushUndoSnapshot, slides, currentSlide.bgColor, currentSlide.textColor, currentSlide.bgGradient, currentSlideIndex, triggerAutoSave, triggerAdditionBadge]);

    const duplicateSlide = useCallback(() => {
        pushUndoSnapshot(slides);
        const cloned = typeof structuredClone === 'function'
            ? structuredClone(currentSlide)
            : JSON.parse(JSON.stringify(currentSlide));
        cloned.id = `slide_${Date.now()}`;
        cloned.title = `${cloned.title} (Copy)`;
        cloned.elements = (cloned.elements || []).map((el, i) => ({
            ...el,
            id: `el_${Date.now()}_${i}`
        }));
        const updated = [...slides];
        updated.splice(currentSlideIndex + 1, 0, cloned);
        setSlides(updated);
        setCurrentSlideIndex(currentSlideIndex + 1);
        setSelectedElIdx(null);
        triggerAutoSave(updated);
        triggerAdditionBadge('Slide Duplicated', `Copy of slide #${currentSlideIndex + 1}`, 'slide');
        toast.success('Duplicated slide');
    }, [pushUndoSnapshot, slides, currentSlide, currentSlideIndex, triggerAutoSave, triggerAdditionBadge]);

    const deleteSlide = () => {
        if (slides.length <= 1) {
            toast.error('Presentation must contain at least one slide');
            return;
        }
        pushUndoSnapshot(slides);
        const updated = slides.filter((_, idx) => idx !== currentSlideIndex);
        setSlides(updated);
        setCurrentSlideIndex(prev => Math.min(prev, updated.length - 1));
        setSelectedElIdx(null);
        triggerAutoSave(updated);
        toast.success('Slide removed');
    };

    const moveSlide = (direction) => {
        const targetIndex = currentSlideIndex + direction;
        if (targetIndex < 0 || targetIndex >= slides.length) return;
        pushUndoSnapshot(slides);
        const updated = [...slides];
        const [moved] = updated.splice(currentSlideIndex, 1);
        updated.splice(targetIndex, 0, moved);
        setSlides(updated);
        setCurrentSlideIndex(targetIndex);
        setSelectedElIdx(null);
        triggerAutoSave(updated);
    };

    const reorderSlideByDrag = (fromIdx, toIdx) => {
        if (fromIdx === null || toIdx === null || fromIdx === toIdx) return;
        if (fromIdx < 0 || fromIdx >= slides.length || toIdx < 0 || toIdx >= slides.length) return;
        pushUndoSnapshot(slides);
        const updated = [...slides];
        const [moved] = updated.splice(fromIdx, 1);
        updated.splice(toIdx, 0, moved);
        setSlides(updated);
        setCurrentSlideIndex(toIdx);
        setSelectedElIdx(null);
        triggerAutoSave(updated);
    };

    const updateCurrentSlide = useCallback((fields, recordUndo = false) => {
        setSlides(prev => {
            if (recordUndo) pushUndoSnapshot(prev);
            const copy = [...prev];
            const prevSlide = copy[currentSlideIndex] || {};
            const nextSlide = { ...prevSlide, ...fields };
            // Non-destructive layout switch helper: ensure required slots exist without erasing shapes/images/charts
            if (fields.layout && fields.layout !== prevSlide.layout) {
                const els = [...(nextSlide.elements || [])];
                if (fields.layout === 'two_col') {
                    if (!els[0]) els[0] = { id: `el_${Date.now()}_a`, type: 'column', header: 'Column A', content: '• Key Point A' };
                    if (!els[1]) els[1] = { id: `el_${Date.now()}_b`, type: 'column', header: 'Column B', content: '• Key Point B' };
                } else if (fields.layout === 'formula') {
                    if (!els.some(e => e.type === 'formula')) {
                        els.unshift({ id: `el_${Date.now()}_eq`, type: 'formula', formula: 'E = m \\cdot c^2', label: 'Key Equation' });
                    }
                }
                nextSlide.elements = els;
            }
            copy[currentSlideIndex] = nextSlide;
            return copy;
        });
        triggerAutoSave();
    }, [pushUndoSnapshot, currentSlideIndex, triggerAutoSave]);

    const updateElementField = useCallback((elIndex, fields, recordUndo = false) => {
        setSlides(prev => {
            if (recordUndo) pushUndoSnapshot(prev);
            const copy = [...prev];
            const slide = { ...copy[currentSlideIndex] };
            const els = [...(slide.elements || [])];
            els[elIndex] = { ...(els[elIndex] || {}), ...fields };
            slide.elements = els;
            copy[currentSlideIndex] = slide;
            return copy;
        });
        triggerAutoSave();
    }, [pushUndoSnapshot, currentSlideIndex, triggerAutoSave]);

    const updateElementContent = (elIndex, newContent) => {
        updateElementField(elIndex, { content: newContent });
    };

    const handleRemoveElement = (elIndex) => {
        pushUndoSnapshot(slides);
        const updated = (currentSlide.elements || []).filter((_, i) => i !== elIndex);
        updateCurrentSlide({ elements: updated });
        setSelectedElIdx(null);
        toast.success('Removed element');
    };

    const handleDuplicateElement = (elIndex) => {
        const srcEl = currentSlide.elements?.[elIndex];
        if (!srcEl) return;
        pushUndoSnapshot(slides);
        const cloned = typeof structuredClone === 'function'
            ? structuredClone(srcEl)
            : JSON.parse(JSON.stringify(srcEl));
        cloned.id = `el_${Date.now()}_dup`;
        if (cloned.type === 'shape') {
            cloned.x = Math.min(78, (cloned.x ?? 55) + 4);
            cloned.y = Math.min(78, (cloned.y ?? 24) + 4);
        }
        const els = [...(currentSlide.elements || []), cloned];
        updateCurrentSlide({ elements: els });
        setSelectedElIdx(els.length - 1);
        toast.success('Duplicated element');
    };

    // Vector Shape Insertion (Positioned interactive shapes with drag & resize)
    const handleInsertShape = (shapeType) => {
        pushUndoSnapshot(slides);
        const shapeColors = {
            rectangle: '#3b82f6',
            rounded_rect: '#10b981',
            circle: '#8b5cf6',
            triangle: '#eab308',
            arrow: '#f59e0b',
            star: '#ec4899',
            callout: '#06b6d4',
            line: '#94a3b8'
        };
        const existingShapesCount = (currentSlide.elements || []).filter(e => e.type === 'shape').length;
        const newShape = {
            id: `el_shape_${Date.now()}`,
            type: 'shape',
            shape: shapeType,
            color: shapeColors[shapeType] || '#3b82f6',
            label: shapeType.replace('_', ' ').toUpperCase(),
            content: shapeType.replace('_', ' '),
            x: Math.min(72, 55 + (existingShapesCount * 5)),
            y: Math.min(70, 22 + (existingShapesCount * 10)),
            width: shapeType === 'line' ? 28 : 18,
            height: shapeType === 'line' ? 6 : 16,
            fontSize: 12,
            bold: true,
            italic: false,
            underline: false,
            align: 'center'
        };
        const nextEls = [...(currentSlide.elements || []), newShape];
        setSlides(prev => {
            const copy = [...prev];
            copy[currentSlideIndex] = { ...copy[currentSlideIndex], elements: nextEls };
            return copy;
        });
        setSelectedElIdx(nextEls.length - 1);
        setShowShapeModal(false);
        triggerAutoSave();
        triggerAdditionBadge('Vector Shape Added', `${shapeType.replace('_', ' ')} placed on canvas`, 'shape');
        toast.success(`Inserted ${shapeType.replace('_', ' ')} shape (drag to move)`);
    };

    const handleInsertImageElement = (srcVal = imageUrlInput, capVal = imageCaptionInput) => {
        if (!srcVal) return;
        pushUndoSnapshot(slides);
        const newEl = {
            id: `el_img_${Date.now()}`,
            type: 'image',
            src: srcVal,
            caption: capVal || ''
        };
        const updated = [...(currentSlide.elements || []), newEl];
        updateCurrentSlide({ elements: updated });
        setSelectedElIdx(updated.length - 1);
        setShowImageModal(false);
        setImageUrlInput('');
        setImageCaptionInput('');
        triggerAdditionBadge('Image Inserted', capVal || 'Visual added to slide', 'image');
    };

    const handleInsertTableElement = () => {
        pushUndoSnapshot(slides);
        const rowsCount = Math.max(1, Math.min(10, Number(tableRowsInput) || 3));
        const colsCount = Math.max(1, Math.min(8, Number(tableColsInput) || 3));
        const rows = Array.from({ length: rowsCount }, (_, rIdx) =>
            Array.from({ length: colsCount }, (__, cIdx) => (rIdx === 0 ? `Header ${cIdx + 1}` : `Cell ${rIdx}.${cIdx + 1}`))
        );
        const newEl = {
            id: `el_tbl_${Date.now()}`,
            type: 'table',
            rows
        };
        const updated = [...(currentSlide.elements || []), newEl];
        updateCurrentSlide({ elements: updated });
        setSelectedElIdx(updated.length - 1);
        setShowTableModal(false);
        triggerAdditionBadge('Table Inserted', `${rowsCount} × ${colsCount} Slide Table`, 'table');
    };

    const handleInsertChartElement = () => {
        const labels = chartLabelsInput.split(',').map(s => s.trim()).filter(Boolean);
        const values = chartValuesInput.split(',').map(s => parseFloat(s.trim()) || 0);
        if (labels.length === 0) return;
        pushUndoSnapshot(slides);
        const newEl = {
            id: `el_chart_${Date.now()}`,
            type: 'chart',
            title: chartTitleInput || 'Chart Summary',
            labels,
            values
        };
        const updated = [...(currentSlide.elements || []), newEl];
        updateCurrentSlide({ elements: updated });
        setSelectedElIdx(updated.length - 1);
        setShowChartModal(false);
        triggerAdditionBadge('Chart Added', chartTitleInput, 'chart');
    };

    const handleOpenSignaturesModal = async () => {
        setShowSignatureModal(true);
        try {
            setSignaturesLoading(true);
            const res = await api.get('/office/documents/signatures');
            setSavedSignatures(res.data?.data || []);
        } catch {
            toast.error('Could not load saved signatures');
        } finally {
            setSignaturesLoading(false);
        }
    };

    // Layer Arrangement (Bring to front / Send to back)
    const handleReorderElement = (elIndex, direction) => {
        pushUndoSnapshot(slides);
        setSlides(prev => {
            const copy = [...prev];
            const s = { ...copy[currentSlideIndex] };
            const els = [...(s.elements || [])];
            const targetIndex = elIndex + direction;
            if (targetIndex < 0 || targetIndex >= els.length) return prev;
            const [moved] = els.splice(elIndex, 1);
            els.splice(targetIndex, 0, moved);
            s.elements = els;
            copy[currentSlideIndex] = s;
            setSelectedElIdx(targetIndex);
            return copy;
        });
        triggerAutoSave();
        toast.success(direction < 0 ? 'Sent Backward (z-index down)' : 'Brought Forward (z-index up)');
    };

    // Slide Background Preset Application
    const handleApplyBackground = (preset, applyAll = false) => {
        pushUndoSnapshot(slides);
        setSlides(prev => {
            return prev.map((s, idx) => {
                if (applyAll || idx === currentSlideIndex) {
                    return {
                        ...s,
                        bgColor: preset.style.bg,
                        bgGradient: preset.style.gradient,
                        textColor: preset.style.text
                    };
                }
                return s;
            });
        });
        setShowBgModal(false);
        triggerAutoSave();
        toast.success(applyAll ? `Applied ${preset.name} to all slides` : `Applied ${preset.name} to current slide`);
    };

    const applyTheme = useCallback((themeObj) => {
        pushUndoSnapshot(slides);
        setSlides(prev => prev.map(s => ({
            ...s,
            bgColor: themeObj.bg,
            bgGradient: themeObj.gradient || null,
            textColor: themeObj.text,
            fontFamily: themeObj.font || s.fontFamily
        })));
        triggerAutoSave();
        toast.success(`Applied ${themeObj.name} Theme`);
    }, [pushUndoSnapshot, slides, triggerAutoSave]);

    const handleReorderElementExtreme = useCallback((elIndex, toFront = true) => {
        pushUndoSnapshot(slides);
        setSlides(prev => {
            const copy = [...prev];
            const s = { ...copy[currentSlideIndex] };
            const els = [...(s.elements || [])];
            if (elIndex < 0 || elIndex >= els.length) return prev;
            const [moved] = els.splice(elIndex, 1);
            if (toFront) {
                els.push(moved);
                setSelectedElIdx(els.length - 1);
            } else {
                els.unshift(moved);
                setSelectedElIdx(0);
            }
            s.elements = els;
            copy[currentSlideIndex] = s;
            return copy;
        });
        triggerAutoSave();
        toast.success(toFront ? 'Brought to Front' : 'Sent to Back');
    }, [pushUndoSnapshot, slides, currentSlideIndex, triggerAutoSave]);

    const handleAlignShapeElement = useCallback((elIndex, alignment) => {
        const el = currentSlide.elements?.[elIndex];
        if (!el || el.type !== 'shape') return;
        const w = el.width ?? 18;
        const h = el.height ?? 16;
        if (alignment === 'left') updateElementField(elIndex, { x: 5 }, true);
        else if (alignment === 'center') updateElementField(elIndex, { x: Math.max(0, Math.round((100 - w) / 2)) }, true);
        else if (alignment === 'right') updateElementField(elIndex, { x: Math.max(0, Math.round(95 - w)) }, true);
        else if (alignment === 'top') updateElementField(elIndex, { y: 8 }, true);
        else if (alignment === 'middle') updateElementField(elIndex, { y: Math.max(4, Math.round((100 - h) / 2)) }, true);
        else if (alignment === 'bottom') updateElementField(elIndex, { y: Math.max(4, Math.round(92 - h)) }, true);
    }, [currentSlide.elements, updateElementField]);

    const handleBatchSorterAction = useCallback((action) => {
        const targets = sorterSelectedIndices.length > 0 ? sorterSelectedIndices : [currentSlideIndex];
        pushUndoSnapshot(slides);
        if (action === 'duplicate') {
            const next = [];
            slides.forEach((s, i) => {
                next.push(s);
                if (targets.includes(i)) {
                    next.push({
                        ...JSON.parse(JSON.stringify(s)),
                        id: `slide_${Date.now()}_${i}`,
                        title: `${s.title || 'Slide'} (Copy)`
                    });
                }
            });
            setSlides(next);
            setSorterSelectedIndices([]);
            triggerAutoSave(next);
            toast.success(`Duplicated ${targets.length} slide(s)`);
        } else if (action === 'hide') {
            const next = slides.map((s, i) => (targets.includes(i) ? { ...s, hidden: !s.hidden } : s));
            setSlides(next);
            triggerAutoSave(next);
            toast.success(`Toggled visibility for ${targets.length} slide(s)`);
        } else if (action === 'delete') {
            const remaining = slides.filter((_, i) => !targets.includes(i));
            if (remaining.length === 0) {
                toast.error('At least one slide must remain in the deck');
                return;
            }
            setSlides(remaining);
            setCurrentSlideIndex((idx) => Math.min(idx, remaining.length - 1));
            setSorterSelectedIndices([]);
            triggerAutoSave(remaining);
            toast.success(`Deleted ${targets.length} slide(s)`);
        }
    }, [sorterSelectedIndices, currentSlideIndex, pushUndoSnapshot, slides, triggerAutoSave]);

    const handleDeckFindNext = useCallback(() => {
        const q = deckFindQuery.trim().toLowerCase();
        if (!q) return;
        for (let offset = 1; offset <= slides.length; offset++) {
            const idx = (currentSlideIndex + offset) % slides.length;
            const s = slides[idx];
            const hay = [
                s.title,
                s.subtitle,
                s.notes,
                ...(s.elements || []).map((el) => `${el.header || ''} ${el.content || ''} ${el.label || ''} ${el.title || ''}`)
            ].join('\n').toLowerCase();
            if (hay.includes(q)) {
                setCurrentSlideIndex(idx);
                toast.success(`Matched on Slide #${idx + 1}`);
                return;
            }
        }
        toast('No matching text found in deck');
    }, [deckFindQuery, slides, currentSlideIndex]);

    const handleDeckReplaceAll = useCallback(() => {
        const q = deckFindQuery.trim();
        if (!q) return;
        const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
        let hits = 0;
        pushUndoSnapshot(slides);
        const nextSlides = slides.map((s) => {
            const repStr = (val) => {
                if (typeof val !== 'string' || !val) return val;
                const matches = val.match(regex);
                if (matches) hits += matches.length;
                return val.replace(regex, deckReplaceQuery);
            };
            return {
                ...s,
                title: repStr(s.title),
                subtitle: repStr(s.subtitle),
                notes: repStr(s.notes),
                elements: (s.elements || []).map((el) => ({
                    ...el,
                    content: repStr(el.content),
                    label: repStr(el.label),
                    header: repStr(el.header),
                    title: repStr(el.title)
                }))
            };
        });
        if (hits === 0) {
            toast('No occurrences replaced');
            return;
        }
        setSlides(nextSlides);
        triggerAutoSave(nextSlides);
        toast.success(`Replaced ${hits} occurrence(s) across deck`);
    }, [deckFindQuery, deckReplaceQuery, pushUndoSnapshot, slides, triggerAutoSave]);

    const handleToggleNotesDictation = useCallback(() => {
        if (typeof window === 'undefined') return;
        if (isNotesDictating && notesRecRef.current) {
            try { notesRecRef.current.stop(); } catch {}
            notesRecRef.current = null;
            setIsNotesDictating(false);
            return;
        }
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRec) {
            toast.error('Speech dictation is not supported in this browser');
            return;
        }
        try {
            const rec = new SpeechRec();
            rec.continuous = true;
            rec.interimResults = false;
            rec.lang = appLanguage === 'hi' ? 'hi-IN' : appLanguage === 'ur' ? 'ur-PK' : `${appLanguage || 'en'}-${(appLanguage || 'en').toUpperCase()}`;
            rec.onresult = (event) => {
                let text = '';
                for (let i = event.resultIndex; i < event.results.length; i++) {
                    if (event.results[i].isFinal) text += `${event.results[i][0].transcript} `;
                }
                const clean = text.trim();
                if (clean) {
                    const existing = latestDeckRef.current.slides[latestDeckRef.current.currentSlideIndex]?.notes || '';
                    updateCurrentSlide({ notes: existing ? `${existing} ${clean}` : clean });
                }
            };
            rec.onerror = () => { setIsNotesDictating(false); notesRecRef.current = null; };
            rec.onend = () => { setIsNotesDictating(false); notesRecRef.current = null; };
            notesRecRef.current = rec;
            rec.start();
            setIsNotesDictating(true);
            toast.success('Dictating into Speaker Notes...');
        } catch {
            toast.error('Could not start notes dictation');
        }
    }, [isNotesDictating, appLanguage, updateCurrentSlide]);

    const handleToggleCaptions = useCallback(() => {
        if (typeof window === 'undefined') return;
        if (captionsEnabled && captionsRecRef.current) {
            try { captionsRecRef.current.stop(); } catch {}
            captionsRecRef.current = null;
            setCaptionsEnabled(false);
            setLiveCaptionText('');
            return;
        }
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRec) {
            toast.error('Live Captions requires browser SpeechRecognition support');
            return;
        }
        try {
            const rec = new SpeechRec();
            rec.continuous = true;
            rec.interimResults = true;
            rec.lang = appLanguage === 'hi' ? 'hi-IN' : appLanguage === 'ur' ? 'ur-PK' : `${appLanguage || 'en'}-${(appLanguage || 'en').toUpperCase()}`;
            rec.onresult = (event) => {
                let chunk = '';
                for (let i = Math.max(0, event.results.length - 2); i < event.results.length; i++) {
                    chunk += `${event.results[i][0].transcript} `;
                }
                setLiveCaptionText(chunk.trim());
            };
            rec.onerror = () => { setCaptionsEnabled(false); captionsRecRef.current = null; };
            rec.onend = () => { setCaptionsEnabled(false); captionsRecRef.current = null; };
            captionsRecRef.current = rec;
            rec.start();
            setCaptionsEnabled(true);
            toast.success('Live Closed Captions enabled');
        } catch {
            toast.error('Could not start live captions');
        }
    }, [captionsEnabled, appLanguage]);

    useEffect(() => () => {
        if (notesRecRef.current) { try { notesRecRef.current.stop(); } catch {} }
        if (captionsRecRef.current) { try { captionsRecRef.current.stop(); } catch {} }
    }, []);

    // Client-side PNG & PNG-ZIP slide exporter using html2canvas + JSZip
    const handleExportImagesPng = async (exportAllSlides = false) => {
        try {
            toast.loading(
                exportAllSlides ? 'Rendering all slides as PNG ZIP...' : 'Capturing slide as PNG...',
                { id: 'slide-export' }
            );
            if (!exportAllSlides && stageRef.current) {
                const canvas = await html2canvas(stageRef.current, {
                    scale: 2,
                    useCORS: true,
                    backgroundColor: currentSlide.bgColor || '#0f172a'
                });
                const url = canvas.toDataURL('image/png');
                const a = document.createElement('a');
                a.href = url;
                a.download = `${title.replace(/[^a-zA-Z0-9_.-]/g, '_')}_slide_${currentSlideIndex + 1}.png`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                toast.success('Exported slide as PNG!', { id: 'slide-export' });
                return;
            }

            setIsExportingImages(true);
            await new Promise((r) => setTimeout(r, 120));
            const container = exportCaptureContainerRef.current;
            if (!container) {
                throw new Error('Slide capture container not ready');
            }
            const nodes = Array.from(container.querySelectorAll('[data-export-slide-node="true"]'));
            const zip = new JSZip();
            for (let i = 0; i < nodes.length; i += 1) {
                const canvas = await html2canvas(nodes[i], {
                    scale: 2,
                    useCORS: true,
                    backgroundColor: slides[i]?.bgColor || '#0f172a'
                });
                const dataUrl = canvas.toDataURL('image/png');
                const base64 = dataUrl.split(',')[1];
                zip.file(`slide_${String(i + 1).padStart(2, '0')}.png`, base64, { base64: true });
            }
            const blob = await zip.generateAsync({ type: 'blob' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${title.replace(/[^a-zA-Z0-9_.-]/g, '_')}_slides_png.zip`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
            toast.success(`Exported ${nodes.length} PNG slides as ZIP!`, { id: 'slide-export' });
        } catch (err) {
            console.error('PNG export failed:', err);
            toast.error('Failed to render PNG slide images', { id: 'slide-export' });
        } finally {
            setIsExportingImages(false);
        }
    };

    // Export presentation (flushes latest slide state first)
    const handleExport = async (format, printOverrides = null) => {
        if (format === 'png') {
            await handleExportImagesPng(false);
            return;
        }
        if (format === 'png-zip') {
            await handleExportImagesPng(true);
            return;
        }
        try {
            if (format === 'pdf') setExportingPdf(true);
            toast.loading(`Exporting presentation as .${format}...`, { id: 'slide-export' });
            const saved = await ensurePresentationSaved();
            const exportDocId = saved?.docId;
            if (!exportDocId) {
                toast.error('Could not initialize document for export', { id: 'slide-export' });
                return;
            }

            const effectivePrint = printOverrides || printSettings;
            const res = await api.post(
                `/office/documents/${exportDocId}/export`,
                {
                    format,
                    aspectRatio,
                    printSettings: effectivePrint,
                    headerFooter
                },
                { responseType: 'blob' }
            );

            const blob = new Blob([res.data]);
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${title.replace(/[^a-zA-Z0-9_.-]/g, '_')}.${format}`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);

            toast.success(`Exported as .${format}!`, { id: 'slide-export' });
        } catch (err) {
            console.error('Export error:', err);
            toast.error('Failed to export presentation', { id: 'slide-export' });
        } finally {
            if (format === 'pdf') setExportingPdf(false);
        }
    };

    // AI Slide Deck Generator
    const handleGenerateCopilotDeck = async () => {
        try {
            setCopilotLoading(true);
            setCopilotPreview(null);
            const clsObj = schoolContext?.classes?.find(c => c.id === copilotClassId);
            const res = await api.post('/ai/office-copilot', {
                docType: 'presentation',
                mode: copilotMode,
                prompt: copilotPrompt.trim() || `Create an interactive classroom slide deck (${copilotMode.replace(/_/g, ' ')}) for ${clsObj?.name || 'students'}`,
                context: {
                    classId: copilotClassId,
                    className: clsObj?.name || '',
                    title,
                    slideTitle: currentSlide?.title || ''
                }
            });
            if (res.data?.success && res.data.data?.slides?.length > 0) {
                setCopilotPreview(res.data.data);
                toast.success(`Generated ${res.data.data.slides.length} slides!`);
            } else {
                toast.error('AI Copilot did not return slides');
            }
        } catch (err) {
            console.error('AI Slide Copilot failed:', err);
            toast.error(err.response?.data?.message || 'AI Slide Copilot request failed');
        } finally {
            setCopilotLoading(false);
        }
    };

    // Wire comprehensive PowerPoint 2007 keyboard shortcuts after handlers are initialized
    globalSlidesKeyRef.current = (e) => {
        const activeTag = document.activeElement?.tagName;
        const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
        const mod = e.ctrlKey || e.metaKey;

        if (e.key === 'F5') {
            e.preventDefault();
            if (!e.shiftKey) setCurrentSlideIndex(0);
            setBlankMode(null);
            setIsPresenting(true);
            return;
        }
        if (e.key === 'Escape') {
            if (showShortcutsModal) { setShowShortcutsModal(false); return; }
            if (showPrintPreview) { setShowPrintPreview(false); return; }
            if (showHeaderFooterModal) { setShowHeaderFooterModal(false); return; }
            if (isPresenting) {
                setIsPresenting(false);
                setLaserActive(false);
                setBlankMode(null);
                return;
            }
            if (isPresenterMode) {
                setIsPresenterMode(false);
                return;
            }
            if (selectedElIdx !== null) {
                setSelectedElIdx(null);
                setEditingShapeIdx(null);
            }
            return;
        }

        if ((isPresenting || isPresenterMode) && !isTyping) {
            if (isPresenting && (e.key === 'l' || e.key === 'L')) {
                e.preventDefault();
                setLaserActive(prev => !prev);
                return;
            }
            if (isPresenting && (e.key === 'b' || e.key === 'B' || e.key === '.')) {
                e.preventDefault();
                setBlankMode(prev => (prev === 'black' ? null : 'black'));
                return;
            }
            if (isPresenting && (e.key === 'w' || e.key === 'W' || e.key === ',')) {
                e.preventDefault();
                setBlankMode(prev => (prev === 'white' ? null : 'white'));
                return;
            }
            if (isPresenting && (e.key === 'c' || e.key === 'C')) {
                e.preventDefault();
                handleToggleCaptions();
                return;
            }
            if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
                e.preventDefault();
                setBlankMode(null);
                setCurrentSlideIndex(prev => Math.min(slides.length - 1, prev + 1));
                return;
            }
            if (e.key === 'ArrowLeft' || e.key === 'Backspace' || e.key === 'PageUp') {
                e.preventDefault();
                setBlankMode(null);
                setCurrentSlideIndex(prev => Math.max(0, prev - 1));
                return;
            }
            if (e.key === 'Home') {
                e.preventDefault();
                setBlankMode(null);
                setCurrentSlideIndex(0);
                return;
            }
            if (e.key === 'End') {
                e.preventDefault();
                setBlankMode(null);
                setCurrentSlideIndex(slides.length - 1);
                return;
            }
            if (/^[0-9]$/.test(e.key)) {
                slideNumberBufferRef.current = `${slideNumberBufferRef.current}${e.key}`.slice(-3);
                if (slideNumberTimerRef.current) clearTimeout(slideNumberTimerRef.current);
                slideNumberTimerRef.current = setTimeout(() => { slideNumberBufferRef.current = ''; }, 1800);
                return;
            }
            if (e.key === 'Enter') {
                e.preventDefault();
                if (slideNumberBufferRef.current) {
                    const num = parseInt(slideNumberBufferRef.current, 10);
                    slideNumberBufferRef.current = '';
                    if (num >= 1 && num <= slides.length) {
                        setBlankMode(null);
                        setCurrentSlideIndex(num - 1);
                        return;
                    }
                }
                setBlankMode(null);
                setCurrentSlideIndex(prev => Math.min(slides.length - 1, prev + 1));
                return;
            }
            return;
        }

        if (e.altKey && !mod && e.key.toLowerCase() === 'q') {
            e.preventDefault();
            setShowCommandPalette((v) => !v);
            return;
        }

        // Editor Shortcuts
        if (mod) {
            const k = e.key.toLowerCase();
            if (e.shiftKey && k === 's') {
                e.preventDefault();
                setShowSaveAsModal(true);
                return;
            }
            if (e.altKey && k === 'm') {
                e.preventDefault();
                setShowCommentsDrawer((v) => !v);
                return;
            }
            if (k === 'f' || k === 'h') {
                e.preventDefault();
                setShowFindReplace(true);
                return;
            }
            if (k === 's') {
                e.preventDefault();
                handleForceSave();
                return;
            }
            if (k === 'p') {
                e.preventDefault();
                setShowPrintPreview(true);
                return;
            }
            if (k === 'z' && !isTyping) {
                e.preventDefault();
                if (e.shiftKey) handleRedo();
                else handleUndo();
                return;
            }
            if (k === 'y' && !isTyping) {
                e.preventDefault();
                handleRedo();
                return;
            }
            if (k === 'm') {
                e.preventDefault();
                addSlide('bullets');
                return;
            }
            if (k === 'd' && !isTyping) {
                e.preventDefault();
                if (selectedElIdx !== null) handleDuplicateElement(selectedElIdx);
                else duplicateSlide();
                return;
            }
            if (!isTyping && selectedElIdx !== null) {
                const selEl = currentSlide.elements?.[selectedElIdx];
                if (k === 'c' && selEl) {
                    e.preventDefault();
                    setElementClipboard(typeof structuredClone === 'function' ? structuredClone(selEl) : JSON.parse(JSON.stringify(selEl)));
                    toast.success('Copied element');
                    return;
                }
                if (k === 'x' && selEl) {
                    e.preventDefault();
                    setElementClipboard(typeof structuredClone === 'function' ? structuredClone(selEl) : JSON.parse(JSON.stringify(selEl)));
                    handleRemoveElement(selectedElIdx);
                    return;
                }
            }
            if (!isTyping && k === 'v' && elementClipboard) {
                e.preventDefault();
                pushUndoSnapshot(slides);
                const pasted = typeof structuredClone === 'function'
                    ? structuredClone(elementClipboard)
                    : JSON.parse(JSON.stringify(elementClipboard));
                pasted.id = `el_${Date.now()}_paste`;
                if (pasted.type === 'shape') {
                    pasted.x = Math.min(78, (pasted.x ?? 50) + 4);
                    pasted.y = Math.min(78, (pasted.y ?? 25) + 4);
                }
                const nextEls = [...(currentSlide.elements || []), pasted];
                updateCurrentSlide({ elements: nextEls });
                setSelectedElIdx(nextEls.length - 1);
                toast.success('Pasted element');
                return;
            }
        }

        if (!isTyping) {
            if (e.key === '?' && e.shiftKey) {
                e.preventDefault();
                setShowShortcutsModal(true);
                return;
            }
            if (selectedElIdx !== null && (e.key === 'Delete' || e.key === 'Backspace')) {
                e.preventDefault();
                handleRemoveElement(selectedElIdx);
                return;
            }
            if (selectedElIdx !== null && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
                const el = currentSlide.elements?.[selectedElIdx];
                if (el?.type === 'shape') {
                    e.preventDefault();
                    const step = e.shiftKey ? 5 : 1;
                    const nextX = e.key === 'ArrowLeft' ? Math.max(0, (el.x ?? 62) - step)
                        : e.key === 'ArrowRight' ? Math.min(88, (el.x ?? 62) + step)
                            : (el.x ?? 62);
                    const nextY = e.key === 'ArrowUp' ? Math.max(4, (el.y ?? 24) - step)
                        : e.key === 'ArrowDown' ? Math.min(88, (el.y ?? 24) + step)
                            : (el.y ?? 24);
                    updateElementField(selectedElIdx, { x: nextX, y: nextY });
                }
            }
        }
    };

    const handleSendToWhiteboard = async () => {
        try {
            toast.loading('Launching Whiteboard...', { id: 'slides-wb' });
            const res = await api.post('/whiteboard/files', {
                title: `${title || 'Slide Deck'} (Whiteboard)`,
                description: `${slides.length} slides from LabSlides`
            });
            const wbFile = res.data?.data;
            if (wbFile?.id && typeof window !== 'undefined') {
                sessionStorage.setItem('active_whiteboard_file', wbFile.id);
                toast.success('Opened Whiteboard workspace!', { id: 'slides-wb' });
                router.push(`/whiteboard?id=${wbFile.id}`);
            } else {
                toast.error('Could not launch Whiteboard', { id: 'slides-wb' });
            }
        } catch (err) {
            console.error('Whiteboard launch error:', err);
            toast.error(err.response?.data?.message || 'Failed to launch Whiteboard', { id: 'slides-wb' });
        }
    };

    // Close menus when clicking outside
    useEffect(() => {
        const closeMenu = (e) => {
            setActiveMenu(null);
            if (!e.target.closest?.('.export-menu-container')) {
                setShowExportMenu(false);
            }
        };
        window.addEventListener('click', closeMenu);
        return () => window.removeEventListener('click', closeMenu);
    }, []);

    const handleExportRef = useRef(null);
    handleExportRef.current = handleExport;

    const slidesPaletteCommands = useMemo(() => [
        { id: 'save', category: 'File', label: 'Sync Now (Cloud & Offline)', shortcut: 'Ctrl+S', keywords: 'save cloud sync offline', onRun: () => handleForceSave() },
        { id: 'rename', category: 'File', label: 'Rename Presentation', keywords: 'rename title', onRun: () => setOpenRenameSignal((n) => n + 1) },
        { id: 'save-as', category: 'File', label: 'Save As / Save a Copy', shortcut: 'Ctrl+Shift+S', keywords: 'copy folder download', onRun: () => setShowSaveAsModal(true) },
        { id: 'export-pptx', category: 'File', label: 'Download PowerPoint (.pptx)', keywords: 'export pptx', onRun: () => handleExportRef.current?.('pptx') },
        { id: 'export-pdf', category: 'File', label: 'Download PDF Handout (.pdf)', keywords: 'export pdf', onRun: () => handleExportRef.current?.('pdf') },
        { id: 'new-slide', category: 'Slide', label: 'Insert New Slide', shortcut: 'Ctrl+M', keywords: 'add slide', onRun: () => addSlide('bullets') },
        { id: 'dup-slide', category: 'Slide', label: 'Duplicate Current Slide', shortcut: 'Ctrl+D', keywords: 'copy slide', onRun: () => duplicateSlide() },
        { id: 'find', category: 'Edit', label: 'Find & Replace Across Deck', shortcut: 'Ctrl+F', keywords: 'search replace', onRun: () => setShowFindReplace(true) },
        { id: 'sorter', category: 'View', label: 'Switch to Slide Sorter Grid View', keywords: 'grid sorter reorder', onRun: () => setViewMode('sorter') },
        { id: 'normal', category: 'View', label: 'Switch to Normal Slide View', keywords: 'edit view normal', onRun: () => setViewMode('normal') },
        { id: 'reading', category: 'View', label: 'Switch to Reading View', keywords: 'focus reading preview', onRun: () => setViewMode('reading') },
        { id: 'present', category: 'Slideshow', label: 'Start Slideshow from Beginning', shortcut: 'F5', keywords: 'present fullscreen', onRun: () => { setCurrentSlideIndex(0); setBlankMode(null); setIsPresenting(true); } },
        { id: 'presenter', category: 'Slideshow', label: 'Open Presenter View (Timer & Notes)', keywords: 'presenter notes', onRun: () => setIsPresenterMode(true) },
        { id: 'captions', category: 'Slideshow', label: captionsEnabled ? 'Turn Off Live Captions' : 'Turn On Live Captions', keywords: 'subtitles accessibility mic', onRun: () => handleToggleCaptions() },
        { id: 'comments', category: 'Review', label: 'Toggle Slide Comments Drawer', shortcut: 'Ctrl+Alt+M', keywords: 'comment discussion', onRun: () => setShowCommentsDrawer((v) => !v) },
        { id: 'history', category: 'Review', label: 'Open Version History', keywords: 'revisions restore', onRun: () => setShowHistory(true) },
        { id: 'guides', category: 'Arrange', label: showGridGuides ? 'Hide Snap Alignment Guides' : 'Show Snap Alignment Guides', keywords: 'grid guides align', onRun: () => setShowGridGuides((v) => !v) },
        { id: 'ribbon', category: 'View', label: ribbonMode === 'classic' ? 'Switch to Simplified Ribbon' : 'Switch to Classic Ribbon', keywords: 'ribbon toolbar', onRun: () => handleToggleRibbonModeSlides() }
    ], [handleForceSave, captionsEnabled, handleToggleCaptions, showGridGuides, ribbonMode, handleToggleRibbonModeSlides, addSlide, duplicateSlide]);

    return (
        <div className={`min-h-screen flex flex-col font-sans select-none ${isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900'}`}>
            {/* Top Navigation & App Bar */}
            <header className={`print:hidden border-b sticky top-0 z-40 flex flex-col shadow-md pt-10 sm:pt-11 ${
                isDark ? 'border-slate-800 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-800'
            }`}>
                {/* Upper Meta Row */}
                <div className={`px-3 py-2 flex items-center justify-between gap-2 flex-wrap border-b ${
                    isDark ? 'border-slate-800/80' : 'border-slate-200'
                }`}>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => router.push('/documents')}
                            className={`p-1.5 rounded-lg transition flex items-center gap-1 text-xs font-semibold ${
                                isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                            }`}
                            title="Back to Documents"
                        >
                            <ArrowLeft size={16} />
                            <span className="hidden sm:inline">Documents</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowWelcomeHub(true)}
                            className={`p-1.5 rounded-lg transition flex items-center gap-1 text-xs font-semibold ${
                                isDark ? 'text-orange-300 hover:text-white hover:bg-slate-800' : 'text-orange-600 hover:text-orange-800 hover:bg-orange-50'
                            }`}
                            title="Open Welcome Launchpad & Templates"
                        >
                            <Sparkles size={14} className="text-orange-500" />
                            <span className="hidden sm:inline">New / Templates</span>
                        </button>
                        <OfficeOpenImportMenu
                            currentApp="presentation"
                            accept=".pptx,.ppt,.json"
                            onFileSelected={handleNativePptxUpload}
                            onOpenOfficeDoc={handleOpenOfficeDoc}
                        />
                        <div className={`h-4 w-px ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

                        {/* App Badge, Document Title Popover & AutoSave Switch */}
                        <div className="flex items-center gap-2 min-w-0">
                            <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-500 flex items-center justify-center font-bold text-xs shrink-0" title="LabSlides Presentation">
                                <Presentation size={15} />
                            </div>
                            <span className="text-xs font-bold px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-300 hidden md:inline shrink-0">
                                LabSlides
                            </span>
                            <OfficeTitleBarControl
                                isDark={isDark}
                                title={title}
                                defaultTitle="Untitled Presentation"
                                canEdit
                                hasDocId={Boolean(docId)}
                                isDriveFile={isDriveFile}
                                mediaDocId={mediaDocId}
                                isDirty={isDirty}
                                saving={saveStatus === 'saving'}
                                syncStatus={saveStatus}
                                isOnline={isOnline}
                                canCloudSync={isAuthenticated || Boolean(shareTokenParam)}
                                offlineSavedLocal={offlineSavedLocal}
                                lastSavedAt={lastSavedTime}
                                openRenameSignal={openRenameSignal}
                                onTitleDraftChange={(val) => setTitle(val)}
                                onCommitRename={handleCommitRenameSlides}
                                onRetrySync={() => handleForceSave()}
                                onOpenSaveAs={() => setShowSaveAsModal(true)}
                                onOpenVersionHistory={() => setShowHistory(true)}
                            />
                            {isDriveFile && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300 text-[10px] font-semibold whitespace-nowrap">
                                    <HardDrive size={11} className="text-emerald-500" />
                                    Google Drive
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Action Controls */}
                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                        {/* Undo / Redo Quick Controls */}
                        <div className="hidden lg:flex items-center gap-0.5 mr-1">
                            <button
                                type="button"
                                onClick={handleUndo}
                                disabled={undoStack.length === 0}
                                className={`p-1.5 rounded-lg transition disabled:opacity-35 ${isDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-100 text-slate-700'}`}
                                title="Undo (Ctrl+Z)"
                            >
                                <Undo2 size={14} />
                            </button>
                            <button
                                type="button"
                                onClick={handleRedo}
                                disabled={redoStack.length === 0}
                                className={`p-1.5 rounded-lg transition disabled:opacity-35 ${isDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-100 text-slate-700'}`}
                                title="Redo (Ctrl+Y)"
                            >
                                <Redo2 size={14} />
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={() => setShowCommandPalette(true)}
                            className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition ${
                                isDark ? 'bg-slate-900 border-slate-700 hover:bg-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-600'
                            }`}
                            title="Tell Me what you want to do (Alt+Q)"
                        >
                            <Search size={12} className="text-amber-500" />
                            <span className="hidden xl:inline">Tell Me</span>
                            <span className="text-[10px] font-mono opacity-60">Alt+Q</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setShowCommentsDrawer((v) => !v)}
                            className={`px-2 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 transition ${
                                showCommentsDrawer
                                    ? 'bg-emerald-600 text-white border-emerald-500'
                                    : isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                            }`}
                            title="Slide Comments (Ctrl+Alt+M)"
                        >
                            <MessageSquare size={13} className={showCommentsDrawer ? 'text-white' : 'text-emerald-500'} />
                            {unresolvedCommentCount > 0 && (
                                <span className="px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold">{unresolvedCommentCount}</span>
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={() => setShowHistory(true)}
                            className={`p-1.5 rounded-lg border text-xs transition ${
                                isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                            }`}
                            title="Version History & Milestones"
                        >
                            <History size={14} className="text-amber-500" />
                        </button>

                        {/* School AI Copilot, Share & Print */}
                        <button
                            type="button"
                            onClick={() => setShowCopilotModal(true)}
                            className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition"
                            title="OfficeIntel AI Slide Deck & Classroom Quiz Generator"
                        >
                            <Wand2 size={13} />
                            <span className="hidden xl:inline">OfficeIntel</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowShareModal(true)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                                isDark ? 'bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700' : 'bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200'
                            }`}
                            title="Share with Class, Staff, Students & Links"
                        >
                            <Share2 size={13} />
                            <span className="hidden xl:inline">{t('actions.share', { ns: 'office', defaultValue: 'Share' })}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowPrintPreview(true)}
                            className={`p-1.5 rounded-lg transition ${
                                isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                            }`}
                            title="Print Preview & Handout Settings (Ctrl+P)"
                        >
                            <Printer size={14} />
                        </button>

                        {/* Presentation Mode Button */}
                        <button
                            type="button"
                            onClick={() => { setCurrentSlideIndex(0); setBlankMode(null); setIsPresenting(true); }}
                            className="px-3 py-1.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-md transition"
                            title="Start Fullscreen Slideshow from Beginning (F5) • Shift+F5 from current"
                        >
                            <Play size={13} fill="currentColor" />
                            <span>Present (F5)</span>
                        </button>

                        {/* Presenter View Runner Button */}
                        <button
                            type="button"
                            onClick={() => setIsPresenterMode(true)}
                            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-md transition"
                            title="Open Presenter View (Dual-screen with live timer, next slide preview & speaker notes)"
                        >
                            <Monitor size={13} />
                            <span className="hidden sm:inline">Presenter View</span>
                        </button>

                        {/* Unified Collective Export Dropdown */}
                        <div className="relative export-menu-container">
                            <button
                                type="button"
                                onClick={() => setShowExportMenu(!showExportMenu)}
                                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition shadow-xs"
                                title="Export Presentation in Multiple Formats"
                            >
                                <Download size={13} />
                                <span>{t('actions.export', { ns: 'office', defaultValue: 'Export' })}</span>
                                <ChevronDown size={12} className={`transition-transform duration-150 ${showExportMenu ? 'rotate-180' : ''}`} />
                            </button>

                            {showExportMenu && (
                                <div className={`absolute right-0 top-full mt-1.5 w-64 rounded-xl shadow-xl border z-50 p-1 flex flex-col gap-0.5 animate-in fade-in zoom-in-95 duration-100 ${
                                    isDark ? 'bg-slate-900 border-slate-700/80 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                                }`}>
                                    <button
                                        type="button"
                                        onClick={() => { handleSaveToOfficeMediaFiles(); setShowExportMenu(false); }}
                                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-rose-500 hover:bg-rose-500/10 flex items-center gap-2 transition"
                                    >
                                        <Cloud size={14} className="shrink-0 text-rose-500" />
                                        <div className="flex flex-col">
                                            <span>Export to Office Media Files</span>
                                            <span className={`text-[10px] font-normal ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>CloudVault &gt; Presentations</span>
                                        </div>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { handleSendToWhiteboard(); setShowExportMenu(false); }}
                                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-violet-500 hover:bg-violet-500/10 flex items-center gap-2 transition"
                                    >
                                        <Presentation size={14} className="shrink-0 text-violet-500" />
                                        <div className="flex flex-col">
                                            <span>Launch Live Whiteboard</span>
                                            <span className={`text-[10px] font-normal ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Teach lesson interactively</span>
                                        </div>
                                    </button>
                                    <div className={`h-px my-0.5 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                    <button
                                        type="button"
                                        onClick={() => { handleExport('pptx'); setShowExportMenu(false); }}
                                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium hover:bg-orange-500/10 flex items-center gap-2 transition"
                                    >
                                        <Presentation size={14} className="text-orange-500 shrink-0" />
                                        <div className="flex flex-col">
                                            <span className="font-semibold">PowerPoint Deck (.pptx)</span>
                                            <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Standard OpenXML Slide Deck</span>
                                        </div>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { handleExport('pdf'); setShowExportMenu(false); }}
                                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium hover:bg-rose-500/10 flex items-center gap-2 transition"
                                    >
                                        <FileText size={14} className="text-rose-500 shrink-0" />
                                        <div className="flex flex-col">
                                            <span className="font-semibold">PDF / Handouts (.pdf)</span>
                                            <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Printable Deck or Handouts</span>
                                        </div>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { handleExport('png'); setShowExportMenu(false); }}
                                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium hover:bg-sky-500/10 flex items-center gap-2 transition"
                                    >
                                        <ImageIcon size={14} className="text-sky-500 shrink-0" />
                                        <div className="flex flex-col">
                                            <span className="font-semibold">Current Slide Image (.png)</span>
                                            <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>High-DPI Visual Slide Capture</span>
                                        </div>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { handleExport('png-zip'); setShowExportMenu(false); }}
                                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium hover:bg-emerald-500/10 flex items-center gap-2 transition"
                                    >
                                        <FileArchive size={14} className="text-emerald-500 shrink-0" />
                                        <div className="flex flex-col">
                                            <span className="font-semibold">All Slides PNG Archive (.zip)</span>
                                            <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>ZIP of All High-Res Slide PNGs</span>
                                        </div>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { handleExport('html'); setShowExportMenu(false); }}
                                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium hover:bg-indigo-500/10 flex items-center gap-2 transition"
                                    >
                                        <Sparkles size={14} className="text-indigo-500 shrink-0" />
                                        <div className="flex flex-col">
                                            <span className="font-semibold">HTML Deck</span>
                                            <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Standalone Web Presentation (.html)</span>
                                        </div>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { handleExport('json'); setShowExportMenu(false); }}
                                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium hover:bg-amber-500/10 flex items-center gap-2 transition"
                                    >
                                        <FileSpreadsheet size={14} className="text-amber-500 shrink-0" />
                                        <div className="flex flex-col">
                                            <span className="font-semibold">JSON Presentation</span>
                                            <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Raw Deck Structure (.json)</span>
                                        </div>
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Lower Menu Bar (File, Edit, View, Insert, Slide, Help & Theme Quick Switcher) */}
                <div className={`px-4 py-1 flex items-center gap-2 text-xs border-b relative flex-wrap ${
                    isDark ? 'bg-slate-900/95 border-slate-800/60 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}>
                    {/* File Menu */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setActiveMenu(activeMenu === 'file' ? null : 'file'); }}
                            className={`px-2 py-0.5 rounded transition ${
                                activeMenu === 'file'
                                    ? (isDark ? 'bg-slate-800 text-white font-bold' : 'bg-slate-200 text-slate-900 font-bold')
                                    : (isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200')
                            }`}
                        >
                            {t('menu.file', { ns: 'office', defaultValue: 'File' })}
                        </button>
                        {activeMenu === 'file' && (
                            <div className={`absolute left-0 top-full mt-1 w-60 rounded-xl shadow-2xl py-1 z-50 text-xs animate-in fade-in zoom-in-95 duration-100 border ${
                                isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800 shadow-slate-300/50'
                            }`}>
                                <button onClick={() => { addSlide('bullets'); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Plus size={13} /> New Slide (Ctrl+M)
                                </button>
                                <button onClick={() => { duplicateSlide(); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Copy size={13} /> Duplicate Slide (Ctrl+D)
                                </button>
                                <button onClick={() => { setOpenRenameSignal((n) => n + 1); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Pencil size={13} /> Rename Presentation...
                                </button>
                                <button onClick={() => { setShowSaveAsModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span className="flex items-center gap-2"><Copy size={13} className="text-emerald-500" /> Save As / Save a Copy...</span>
                                    <span className="text-[10px] text-slate-400 font-mono">Ctrl+Shift+S</span>
                                </button>
                                <button onClick={() => { setShowHistory(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <History size={13} className="text-amber-500" /> Version History...
                                </button>
                                <button onClick={() => { setShowShareModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 text-sky-500 font-semibold ${isDark ? 'hover:bg-slate-800' : 'hover:bg-sky-50'}`}>
                                    <Share2 size={13} /> Share &amp; Permissions...
                                </button>
                                <div className={`h-px my-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                <button onClick={() => { setShowHeaderFooterModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <FileText size={13} className="text-amber-500" /> Headers &amp; Footers...
                                </button>
                                <button onClick={() => { setShowPrintPreview(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Printer size={13} /> Print Preview &amp; Handouts (Ctrl+P)
                                </button>
                                <div className={`h-px my-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                <button onClick={() => { handleExport('pptx'); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 font-semibold text-orange-400 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Download size={13} /> Download PowerPoint (.pptx)
                                </button>
                                <button onClick={() => { handleExport('pdf'); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Download size={13} /> Download PDF (.pdf)
                                </button>
                                <button onClick={() => { handleExport('png'); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <ImageIcon size={13} /> Download Slide PNG (.png)
                                </button>
                                <button onClick={() => { handleExport('png-zip'); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <FileArchive size={13} /> Download All Slides (.zip)
                                </button>
                                <button onClick={() => { handleExport('html'); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Download size={13} /> Download Web Bundle (.html)
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Edit Menu */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setActiveMenu(activeMenu === 'edit' ? null : 'edit'); }}
                            className={`px-2 py-0.5 rounded transition ${
                                activeMenu === 'edit'
                                    ? (isDark ? 'bg-slate-800 text-white font-bold' : 'bg-slate-200 text-slate-900 font-bold')
                                    : (isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200')
                            }`}
                        >
                            {t('menu.edit', { ns: 'office', defaultValue: 'Edit' })}
                        </button>
                        {activeMenu === 'edit' && (
                            <div className={`absolute left-0 top-full mt-1 w-52 rounded-xl shadow-2xl py-1 z-50 text-xs animate-in fade-in zoom-in-95 duration-100 border ${
                                isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800 shadow-slate-300/50'
                            }`}>
                                <button onClick={() => { handleUndo(); setActiveMenu(null); }} disabled={undoStack.length === 0} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 disabled:opacity-40 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Undo2 size={13} /> Undo (Ctrl+Z)
                                </button>
                                <button onClick={() => { handleRedo(); setActiveMenu(null); }} disabled={redoStack.length === 0} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 disabled:opacity-40 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Redo2 size={13} /> Redo (Ctrl+Y)
                                </button>
                                <div className={`h-px my-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                <button onClick={() => { duplicateSlide(); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Copy size={13} /> Duplicate Slide
                                </button>
                                <button onClick={() => { setShowFindReplace(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span className="flex items-center gap-2"><Search size={13} /> Find &amp; Replace Across Deck</span>
                                    <span className="text-[10px] text-slate-400 font-mono">Ctrl+F</span>
                                </button>
                                {selectedElIdx !== null && (
                                    <button onClick={() => { handleDuplicateElement(selectedElIdx); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                        <Copy size={13} /> Duplicate Selected Element
                                    </button>
                                )}
                                <button onClick={() => { deleteSlide(); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 text-rose-500 ${isDark ? 'hover:bg-rose-950/40' : 'hover:bg-rose-100'}`}>
                                    <Trash2 size={13} /> Delete Slide
                                </button>
                            </div>
                        )}
                    </div>

                    {/* View Menu */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setActiveMenu(activeMenu === 'view' ? null : 'view'); }}
                            className={`px-2 py-0.5 rounded transition ${
                                activeMenu === 'view'
                                    ? (isDark ? 'bg-slate-800 text-white font-bold' : 'bg-slate-200 text-slate-900 font-bold')
                                    : (isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200')
                            }`}
                        >
                            {t('menu.view', { ns: 'office', defaultValue: 'View' })}
                        </button>
                        {activeMenu === 'view' && (
                            <div className={`absolute left-0 top-full mt-1 w-60 rounded-xl shadow-2xl py-1 z-50 text-xs animate-in fade-in zoom-in-95 duration-100 border ${
                                isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800 shadow-slate-300/50'
                            }`}>
                                <button onClick={() => { setCurrentSlideIndex(0); setBlankMode(null); setIsPresenting(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 font-semibold text-amber-500 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Play size={13} /> Start From Beginning (F5)
                                </button>
                                <button onClick={() => { setBlankMode(null); setIsPresenting(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 font-semibold text-orange-400 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Play size={13} /> From Current Slide (Shift+F5)
                                </button>
                                <button onClick={() => { setIsPresenterMode(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 font-semibold text-indigo-400 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Monitor size={13} /> Presenter View (Timer &amp; Notes)
                                </button>
                                <div className={`h-px my-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                <div className="px-3 py-1 flex items-center justify-between gap-2">
                                    <span className="flex items-center gap-1.5"><Film size={12} /> Transition</span>
                                    <select
                                        value={slideTransition}
                                        onChange={(e) => { setSlideTransition(e.target.value); triggerAutoSave(); }}
                                        className={`rounded border px-1.5 py-0.5 text-[11px] ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`}
                                    >
                                        <option value="none">None</option>
                                        <option value="fade">Fade</option>
                                        <option value="slide">Slide</option>
                                        <option value="zoom">Zoom</option>
                                    </select>
                                </div>
                                <button onClick={() => { setShowNotesDrawer(!showNotesDrawer); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <MessageSquare size={13} /> Toggle Speaker Notes Drawer
                                </button>
                                <button onClick={() => { setViewMode('normal'); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${viewMode === 'normal' ? 'font-bold text-amber-500' : ''} ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span className="flex items-center gap-2"><Layout size={13} /> Normal Slide View</span>
                                    {viewMode === 'normal' && <Check size={12} />}
                                </button>
                                <button onClick={() => { setViewMode('sorter'); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${viewMode === 'sorter' ? 'font-bold text-amber-500' : ''} ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span className="flex items-center gap-2"><LayoutGrid size={13} /> Slide Sorter Grid View</span>
                                    {viewMode === 'sorter' && <Check size={12} />}
                                </button>
                                <button onClick={() => { setViewMode('reading'); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${viewMode === 'reading' ? 'font-bold text-amber-500' : ''} ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span className="flex items-center gap-2"><Eye size={13} /> Reading View</span>
                                    {viewMode === 'reading' && <Check size={12} />}
                                </button>
                                <button onClick={() => { setShowGridGuides((v) => !v); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span>Snap Alignment Guides</span>
                                    <span className="text-[10px] text-amber-500 font-semibold">{showGridGuides ? 'ON' : 'OFF'}</span>
                                </button>
                                <button onClick={() => { handleToggleRibbonModeSlides(); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span>Ribbon Style</span>
                                    <span className="text-[10px] text-amber-500 font-semibold uppercase">{ribbonMode}</span>
                                </button>
                                <button onClick={() => { setShowPrintPreview(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Printer size={13} /> Print Preview &amp; Handouts
                                </button>
                                <div className={`h-px my-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                <div className="px-3 py-1 flex items-center justify-between gap-2">
                                    <span>{t('language.writingDirection', { ns: 'office', defaultValue: 'Direction' })}</span>
                                    <select
                                        value={deckDir}
                                        onChange={(e) => setDeckDir(e.target.value)}
                                        className={`rounded border px-1.5 py-0.5 text-[11px] ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`}
                                    >
                                        <option value="ltr">LTR</option>
                                        <option value="rtl">RTL</option>
                                    </select>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Insert Menu */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setActiveMenu(activeMenu === 'insert' ? null : 'insert'); }}
                            className={`px-2 py-0.5 rounded transition ${
                                activeMenu === 'insert'
                                    ? (isDark ? 'bg-slate-800 text-white font-bold' : 'bg-slate-200 text-slate-900 font-bold')
                                    : (isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200')
                            }`}
                        >
                            Insert
                        </button>
                        {activeMenu === 'insert' && (
                            <div className={`absolute left-0 top-full mt-1 w-56 rounded-xl shadow-2xl py-1 z-50 text-xs animate-in fade-in zoom-in-95 duration-100 border ${
                                isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800 shadow-slate-300/50'
                            }`}>
                                <button onClick={() => { setShowCopilotModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 text-violet-400 font-semibold ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Wand2 size={13} /> Generate Slides with AI...
                                </button>
                                <button onClick={() => { setShowShapeModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 text-amber-500 font-semibold ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Shapes size={13} /> Vector Shape...
                                </button>
                                <button onClick={() => { setShowImageModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <ImageIcon size={13} className="text-sky-500" /> Image / Diagram...
                                </button>
                                <button onClick={() => { setShowTableModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Table size={13} className="text-emerald-500" /> Data Table...
                                </button>
                                <button onClick={() => { setShowChartModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <BarChart3 size={13} className="text-indigo-400" /> Bar Chart...
                                </button>
                                <button onClick={() => { handleOpenSignaturesModal(); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 text-amber-400 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <PenTool size={13} /> Official Signature / Stamp...
                                </button>
                                <button onClick={() => { setShowHeaderFooterModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <FileText size={13} className="text-amber-500" /> Header, Footer &amp; Slide #...
                                </button>
                                <div className={`h-px my-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                <button onClick={() => { addSlide('title'); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Type size={13} /> Title Slide
                                </button>
                                <button onClick={() => { addSlide('bullets'); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Layout size={13} /> Bulleted Points Slide
                                </button>
                                <button onClick={() => { addSlide('two_col'); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Layers size={13} /> Two Column Comparison
                                </button>
                                <button onClick={() => { addSlide('formula'); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Sigma size={13} /> Math Formula Slide
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Slide Menu */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setActiveMenu(activeMenu === 'slide' ? null : 'slide'); }}
                            className={`px-2 py-0.5 rounded transition ${
                                activeMenu === 'slide'
                                    ? (isDark ? 'bg-slate-800 text-white font-bold' : 'bg-slate-200 text-slate-900 font-bold')
                                    : (isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200')
                            }`}
                        >
                            Slide
                        </button>
                        {activeMenu === 'slide' && (
                            <div className={`absolute left-0 top-full mt-1 w-56 rounded-xl shadow-2xl py-1 z-50 text-xs animate-in fade-in zoom-in-95 duration-100 border ${
                                isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800 shadow-slate-300/50'
                            }`}>
                                <button onClick={() => { setShowBgModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 text-amber-500 font-semibold ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Palette size={13} /> Background &amp; Gradients...
                                </button>
                                <button onClick={() => { const next = aspectRatio === '16:9' ? '4:3' : '16:9'; setAspectRatio(next); triggerAutoSave(); }} className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span>Aspect Ratio</span>
                                    <span className="font-bold text-amber-500">{aspectRatio}</span>
                                </button>
                                <button onClick={() => { updateCurrentSlide({ hidden: !currentSlide.hidden }, true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span>Hide Slide in Prints</span>
                                    <span className="text-[10px] text-amber-500 font-bold">{currentSlide.hidden ? 'HIDDEN' : 'VISIBLE'}</span>
                                </button>
                                <button onClick={() => { setShowNotesDrawer(!showNotesDrawer); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span>Speaker Notes</span>
                                    <span className="text-[10px] text-amber-500 font-bold">{showNotesDrawer ? 'OPEN' : 'CLOSED'}</span>
                                </button>
                                <div className={`h-px my-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                <button onClick={() => { moveSlide(-1); setActiveMenu(null); }} disabled={currentSlideIndex === 0} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 disabled:opacity-40 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <MoveUp size={13} /> Move Slide Up
                                </button>
                                <button onClick={() => { moveSlide(1); setActiveMenu(null); }} disabled={currentSlideIndex === slides.length - 1} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 disabled:opacity-40 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <MoveDown size={13} /> Move Slide Down
                                </button>
                                <div className={`h-px my-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                <button onClick={() => { deleteSlide(); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 text-rose-500 ${isDark ? 'hover:bg-rose-950/40' : 'hover:bg-rose-100'}`}>
                                    <Trash2 size={13} /> Delete Slide
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Help / Shortcuts */}
                    <button
                        type="button"
                        onClick={() => setShowShortcutsModal(true)}
                        className={`px-2 py-0.5 rounded transition flex items-center gap-1 ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Keyboard Shortcuts (Shift+?)"
                    >
                        <HelpCircle size={12} />
                        <span>Shortcuts</span>
                    </button>

                    <div className={`h-4 w-px mx-2 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

                    {/* Theme Master Presets + Ribbon Switcher */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`text-[11px] mr-1 flex items-center gap-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            <Palette size={12} /> Theme Masters:
                        </span>
                        {THEMES.map((th) => (
                            <button
                                key={th.name}
                                type="button"
                                onClick={() => applyTheme(th)}
                                className="w-4 h-4 rounded-full border border-slate-500 transition hover:scale-110 shadow-xs"
                                style={{ backgroundColor: th.bg }}
                                title={th.name}
                            />
                        ))}
                        {ribbonMode === 'classic' && DECK_THEME_MASTERS.map((tm) => (
                            <button
                                key={tm.id}
                                type="button"
                                onClick={() => applyTheme(tm)}
                                className={`px-2 py-0.5 rounded border text-[10px] font-semibold transition ${
                                    isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
                                }`}
                            >
                                {tm.name}
                            </button>
                        ))}
                    </div>
                    <button
                        type="button"
                        onClick={handleToggleRibbonModeSlides}
                        title={ribbonMode === 'classic' ? 'Switch to Simplified Ribbon' : 'Switch to Classic Ribbon'}
                        className={`ml-auto px-2 py-0.5 rounded border text-[10px] font-semibold flex items-center gap-1 transition ${
                            ribbonMode === 'classic'
                                ? 'border-amber-500/40 bg-amber-500/10 text-amber-500'
                                : isDark ? 'border-slate-800 text-slate-400 hover:bg-slate-800' : 'border-slate-300 text-slate-600 hover:bg-slate-200'
                        }`}
                    >
                        <ChevronDown size={10} className={ribbonMode === 'classic' ? 'rotate-180 transition-transform' : 'transition-transform'} />
                        <span>{ribbonMode === 'classic' ? 'Classic' : 'Simplified'}</span>
                    </button>
                </div>
            </header>

            {/* Multi-Presentation Office Tab Bar */}
            <div className="print:hidden">
                <OfficeTabBar
                    tabs={presentationTabs}
                    activeTabId={activePresentationId}
                    appType="slides"
                    onSelectTab={handleSelectPresentation}
                    onAddTab={handleAddPresentation}
                    onCloseTab={handleClosePresentation}
                />
            </div>

            {/* Main Application Body: Normal View, Slide Sorter Grid View, or Reading View */}
            <div className="print:hidden flex-1 flex overflow-hidden">
                {viewMode === 'sorter' ? (
                    <div className={`flex-1 overflow-y-auto p-6 space-y-4 ${isDark ? 'bg-slate-950' : 'bg-slate-100'}`}>
                        <div className={`px-4 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                            isDark ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-800 shadow-xs'
                        }`}>
                            <div className="flex items-center gap-2 font-bold">
                                <LayoutGrid size={15} className="text-amber-500" />
                                <span>Slide Sorter ({slides.length} slides)</span>
                                <span className="text-[11px] font-normal opacity-70">
                                    • Drag cards to reorder • Click to select multiple • Double-click to edit
                                </span>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                    type="button"
                                    onClick={() => handleBatchSorterAction('duplicate')}
                                    className={`px-2.5 py-1 rounded-lg border font-semibold flex items-center gap-1 ${isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'}`}
                                >
                                    <Copy size={12} /> Duplicate ({sorterSelectedIndices.length || 1})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleBatchSorterAction('hide')}
                                    className={`px-2.5 py-1 rounded-lg border font-semibold flex items-center gap-1 ${isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'}`}
                                >
                                    <EyeOff size={12} /> Hide / Unhide
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleBatchSorterAction('delete')}
                                    className="px-2.5 py-1 rounded-lg bg-rose-600/15 hover:bg-rose-600/25 text-rose-500 font-semibold flex items-center gap-1"
                                >
                                    <Trash2 size={12} /> Delete
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setViewMode('normal')}
                                    className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold"
                                >
                                    Done Sorting
                                </button>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                            {slides.map((slide, idx) => {
                                const isChecked = sorterSelectedIndices.includes(idx);
                                return (
                                    <div
                                        key={slide.id || idx}
                                        draggable
                                        onDragStart={() => setDraggedSlideIdx(idx)}
                                        onDragOver={(e) => e.preventDefault()}
                                        onDrop={(e) => {
                                            e.preventDefault();
                                            reorderSlideByDrag(draggedSlideIdx, idx);
                                            setDraggedSlideIdx(null);
                                        }}
                                        onClick={(e) => {
                                            setCurrentSlideIndex(idx);
                                            if (e.ctrlKey || e.metaKey || e.shiftKey) {
                                                setSorterSelectedIndices((prev) =>
                                                    prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
                                                );
                                            } else {
                                                setSorterSelectedIndices([idx]);
                                            }
                                        }}
                                        onDoubleClick={() => {
                                            setCurrentSlideIndex(idx);
                                            setViewMode('normal');
                                        }}
                                        className={`rounded-2xl border p-3 cursor-pointer transition space-y-2 ${
                                            isChecked || currentSlideIndex === idx
                                                ? 'border-amber-500 ring-2 ring-amber-500/35 shadow-lg'
                                                : isDark ? 'bg-slate-900 border-slate-800 hover:border-slate-700' : 'bg-white border-slate-200 hover:border-slate-300'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between text-[11px] font-bold">
                                            <span>Slide #{idx + 1}</span>
                                            <div className="flex items-center gap-1.5">
                                                {slide.hidden && <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-500 text-[9px]">HIDDEN</span>}
                                                <span className="uppercase opacity-60 text-[10px]">{slide.layout}</span>
                                            </div>
                                        </div>
                                        <div
                                            className="aspect-video rounded-xl p-3 flex flex-col justify-between overflow-hidden border border-white/10 shadow-inner"
                                            style={{
                                                backgroundColor: slide.bgColor || '#0f172a',
                                                backgroundImage: slide.bgGradient || 'none',
                                                color: slide.textColor || '#ffffff'
                                            }}
                                        >
                                            <div>
                                                <div className="text-xs font-extrabold line-clamp-1">{slide.title || 'Untitled Slide'}</div>
                                                {slide.subtitle && <div className="text-[10px] opacity-80 line-clamp-1">{slide.subtitle}</div>}
                                            </div>
                                            <div className="text-[9px] opacity-75 line-clamp-2">
                                                {slide.elements?.[0]?.content || slide.elements?.[0]?.label || ''}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ) : viewMode === 'reading' ? (
                    <div
                        className="flex-1 flex flex-col items-center justify-center p-6 sm:p-10 relative overflow-hidden"
                        style={{
                            backgroundColor: currentSlide.bgColor || '#0f172a',
                            backgroundImage: currentSlide.bgGradient || 'none',
                            color: currentSlide.textColor || '#f8fafc'
                        }}
                    >
                        <div className="w-full max-w-5xl space-y-6">
                            <h1 className="text-4xl font-extrabold">{currentSlide.title}</h1>
                            {currentSlide.subtitle && <h3 className="text-xl opacity-85">{currentSlide.subtitle}</h3>}
                            <div className="space-y-3 text-lg opacity-95">
                                {(currentSlide.elements || []).map((el, i) => (
                                    el.content ? <p key={el.id || i} className="whitespace-pre-wrap">{el.content}</p> : null
                                ))}
                            </div>
                        </div>
                        <div className="mt-8 flex items-center gap-3 px-4 py-2 rounded-full bg-slate-900/80 text-white text-xs">
                            <button type="button" onClick={() => setCurrentSlideIndex((i) => Math.max(0, i - 1))} disabled={currentSlideIndex === 0} className="disabled:opacity-35">Prev</button>
                            <span className="font-mono font-bold">{currentSlideIndex + 1} / {slides.length}</span>
                            <button type="button" onClick={() => setCurrentSlideIndex((i) => Math.min(slides.length - 1, i + 1))} disabled={currentSlideIndex === slides.length - 1} className="disabled:opacity-35">Next</button>
                            <button type="button" onClick={() => setViewMode('normal')} className="ml-2 px-2.5 py-0.5 rounded-full bg-amber-600 hover:bg-amber-500 font-semibold">Edit Slides</button>
                        </div>
                    </div>
                ) : (
                    <>
                {/* 1. Slide Thumbnails Sidebar */}
                <aside className={`w-56 border-r flex flex-col shrink-0 ${
                    isDark ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-white border-slate-200 text-slate-700'
                }`}>
                    <div className={`p-3 border-b flex items-center justify-between ${
                        isDark ? 'border-slate-800' : 'border-slate-200'
                    }`}>
                        <span className="text-xs font-bold flex items-center gap-1.5">
                            <Layers size={13} className="text-amber-500" />
                            Slides ({slides.length})
                        </span>
                        <button
                            type="button"
                            onClick={() => addSlide('bullets')}
                            className="p-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-500 transition"
                            title="Add New Slide (Ctrl+M)"
                        >
                            <Plus size={14} />
                        </button>
                    </div>

                    {/* Scrollable Drag-Reorderable Thumbnails List */}
                    <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                        {slides.map((slide, idx) => {
                            const isSelected = currentSlideIndex === idx;
                            return (
                                <div
                                    key={slide.id || idx}
                                    draggable
                                    onDragStart={() => setDraggedSlideIdx(idx)}
                                    onDragOver={(e) => e.preventDefault()}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        reorderSlideByDrag(draggedSlideIdx, idx);
                                        setDraggedSlideIdx(null);
                                    }}
                                    onDragEnd={() => setDraggedSlideIdx(null)}
                                    onClick={() => {
                                        setCurrentSlideIndex(idx);
                                        setSelectedElIdx(null);
                                        setEditingShapeIdx(null);
                                    }}
                                    className={`group relative rounded-xl border p-2 cursor-pointer transition flex flex-col gap-1.5 ${
                                        draggedSlideIdx === idx ? 'opacity-50 scale-95' : ''
                                    } ${
                                        isSelected
                                            ? 'bg-amber-500/10 border-amber-500 ring-2 ring-amber-500/30 shadow-md'
                                            : (isDark ? 'bg-slate-950/60 border-slate-800 hover:border-slate-700' : 'bg-slate-50 border-slate-200 hover:border-slate-300')
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-1">
                                        <span className={`font-mono text-[10px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                            #{idx + 1}
                                        </span>
                                        <div className="flex items-center gap-1">
                                            {slide.hidden && (
                                                <span className="text-[9px] px-1 py-0.2 rounded bg-rose-500/20 text-rose-500 font-bold">
                                                    HIDDEN
                                                </span>
                                            )}
                                            <span className={`text-[10px] uppercase tracking-wider font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                                {slide.layout}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Mini Preview Box */}
                                    <div
                                        className="h-20 rounded-lg p-2 flex flex-col justify-between overflow-hidden shadow-inner border border-slate-400/20"
                                        style={{
                                            backgroundColor: slide.bgColor || '#0f172a',
                                            backgroundImage: slide.bgGradient || 'none'
                                        }}
                                    >
                                        <p className="text-[10px] font-bold line-clamp-1" style={{ color: slide.textColor || '#ffffff' }}>
                                            {slide.title || 'Untitled'}
                                        </p>
                                        <p className="text-[8px] opacity-75 line-clamp-2" style={{ color: slide.textColor || '#ffffff' }}>
                                            {slide.subtitle || (slide.elements?.[0]?.content) || ''}
                                        </p>
                                        <div className="w-full h-1 bg-amber-500/40 rounded-full" />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </aside>

                {/* 3. Presentation Slide Canvas (Widescreen 16:9 or Standard 4:3) */}
                <main className={`flex-1 overflow-auto flex flex-col items-center justify-center p-6 relative ${
                    isDark ? 'bg-slate-950' : 'bg-slate-200/70'
                }`}>
                    {/* Selected Element Contextual Formatting Ribbon */}
                    {selectedElIdx !== null && currentSlide.elements?.[selectedElIdx] && (() => {
                        const sel = currentSlide.elements[selectedElIdx];
                        return (
                            <div className={`w-full ${aspectRatio === '16:9' ? 'max-w-4xl' : 'max-w-3xl'} mb-2.5 px-3 py-1.5 rounded-xl border shadow-md flex flex-wrap items-center gap-2 text-xs ${
                                isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-300 text-slate-800'
                            }`}>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-500">
                                    Selected {sel.type} #{selectedElIdx + 1}
                                </span>
                                {sel.type === 'shape' && (
                                    <>
                                        <input
                                            type="text"
                                            value={sel.label || ''}
                                            onChange={(e) => updateElementField(selectedElIdx, { label: e.target.value, content: e.target.value })}
                                            placeholder="Shape label..."
                                            className={`px-2 py-0.5 rounded border text-xs w-28 focus:outline-none ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`}
                                        />
                                        <div className="flex items-center gap-1">
                                            {['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ef4444', '#06b6d4', '#0f172a', '#ffffff'].map((sw) => (
                                                <button
                                                    key={sw}
                                                    type="button"
                                                    onClick={() => updateElementField(selectedElIdx, { color: sw }, true)}
                                                    className={`w-4 h-4 rounded-full border ${sel.color === sw ? 'ring-2 ring-amber-400 scale-110' : 'border-slate-500'}`}
                                                    style={{ backgroundColor: sw }}
                                                    title={`Fill ${sw}`}
                                                />
                                            ))}
                                        </div>
                                        <div className="flex items-center gap-0.5">
                                            <button type="button" onClick={() => updateElementField(selectedElIdx, { bold: !sel.bold }, true)} className={`p-1 rounded ${sel.bold ? 'bg-amber-500/20 text-amber-500' : ''}`} title="Bold"><Bold size={12} /></button>
                                            <button type="button" onClick={() => updateElementField(selectedElIdx, { italic: !sel.italic }, true)} className={`p-1 rounded ${sel.italic ? 'bg-amber-500/20 text-amber-500' : ''}`} title="Italic"><Italic size={12} /></button>
                                            <button type="button" onClick={() => updateElementField(selectedElIdx, { underline: !sel.underline }, true)} className={`p-1 rounded ${sel.underline ? 'bg-amber-500/20 text-amber-500' : ''}`} title="Underline"><Underline size={12} /></button>
                                            <button type="button" onClick={() => updateElementField(selectedElIdx, { align: 'left' }, true)} className={`p-1 rounded ${sel.align === 'left' ? 'bg-amber-500/20 text-amber-500' : ''}`} title="Align Left"><AlignLeft size={12} /></button>
                                            <button type="button" onClick={() => updateElementField(selectedElIdx, { align: 'center' }, true)} className={`p-1 rounded ${(!sel.align || sel.align === 'center') ? 'bg-amber-500/20 text-amber-500' : ''}`} title="Align Center"><AlignCenter size={12} /></button>
                                            <button type="button" onClick={() => updateElementField(selectedElIdx, { align: 'right' }, true)} className={`p-1 rounded ${sel.align === 'right' ? 'bg-amber-500/20 text-amber-500' : ''}`} title="Align Right"><AlignRight size={12} /></button>
                                        </div>
                                        <div className="flex items-center gap-1">
                                            <button type="button" onClick={() => updateElementField(selectedElIdx, { fontSize: Math.max(9, (sel.fontSize || 12) - 1) }, true)} className="px-1.5 py-0.5 rounded border border-slate-600/40 text-[10px] font-bold">A-</button>
                                            <span className="font-mono text-[10px]">{sel.fontSize || 12}px</span>
                                            <button type="button" onClick={() => updateElementField(selectedElIdx, { fontSize: Math.min(28, (sel.fontSize || 12) + 1) }, true)} className="px-1.5 py-0.5 rounded border border-slate-600/40 text-[10px] font-bold">A+</button>
                                        </div>
                                    </>
                                )}
                                <div className="ml-auto flex items-center gap-1 flex-wrap">
                                    {sel.type === 'shape' && (
                                        <div className="flex items-center gap-0.5 border-r border-slate-500/20 pr-1.5 mr-0.5 text-[10px]">
                                            <button type="button" onClick={() => handleAlignShapeElement(selectedElIdx, 'left')} className="px-1 py-0.5 rounded hover:bg-amber-500/20" title="Align Left">L</button>
                                            <button type="button" onClick={() => handleAlignShapeElement(selectedElIdx, 'center')} className="px-1 py-0.5 rounded hover:bg-amber-500/20" title="Align Center">C</button>
                                            <button type="button" onClick={() => handleAlignShapeElement(selectedElIdx, 'right')} className="px-1 py-0.5 rounded hover:bg-amber-500/20" title="Align Right">R</button>
                                            <button type="button" onClick={() => handleAlignShapeElement(selectedElIdx, 'middle')} className="px-1 py-0.5 rounded hover:bg-amber-500/20" title="Center Vertically">M</button>
                                        </div>
                                    )}
                                    <select
                                        value={sel.animation || 'none'}
                                        onChange={(e) => updateElementField(selectedElIdx, { animation: e.target.value }, true)}
                                        title="Entrance animation during F5 Slideshow"
                                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${isDark ? 'bg-slate-950 border-slate-700 text-amber-300' : 'bg-slate-50 border-slate-300 text-amber-700'}`}
                                    >
                                        <option value="none">Anim: None</option>
                                        <option value="fade">Anim: Fade In</option>
                                        <option value="fly-up">Anim: Fly Up</option>
                                        <option value="zoom">Anim: Zoom In</option>
                                    </select>
                                    <button type="button" onClick={() => handleReorderElementExtreme(selectedElIdx, false)} className="px-1.5 py-0.5 rounded text-[10px] hover:bg-amber-500/20" title="Send to Back">Back</button>
                                    <button type="button" onClick={() => handleReorderElement(selectedElIdx, -1)} className="p-1 rounded hover:bg-amber-500/20" title="Send Backward"><MoveDown size={12} /></button>
                                    <button type="button" onClick={() => handleReorderElement(selectedElIdx, 1)} className="p-1 rounded hover:bg-amber-500/20" title="Bring Forward"><MoveUp size={12} /></button>
                                    <button type="button" onClick={() => handleReorderElementExtreme(selectedElIdx, true)} className="px-1.5 py-0.5 rounded text-[10px] hover:bg-amber-500/20" title="Bring to Front">Front</button>
                                    <button type="button" onClick={() => handleDuplicateElement(selectedElIdx)} className="p-1 rounded hover:bg-amber-500/20" title="Duplicate (Ctrl+D)"><Copy size={12} /></button>
                                    <button type="button" onClick={() => handleRemoveElement(selectedElIdx)} className="p-1 rounded text-rose-500 hover:bg-rose-500/15" title="Delete (Del)"><Trash2 size={12} /></button>
                                </div>
                            </div>
                        );
                    })()}

                    {/* Slide Surface Container */}
                    <div
                        ref={stageRef}
                        dir={deckDir}
                        onClick={(e) => {
                            if (e.target === stageRef.current) {
                                setSelectedElIdx(null);
                                setEditingShapeIdx(null);
                            }
                        }}
                        onPointerMove={(e) => {
                            if (!stageRef.current) return;
                            if (draggingShapeRef.current) {
                                const { elIndex, startPtrX, startPtrY, origX, origY } = draggingShapeRef.current;
                                const rect = stageRef.current.getBoundingClientRect();
                                const curPtrX = ((e.clientX - rect.left) / rect.width) * 100;
                                const curPtrY = ((e.clientY - rect.top) / rect.height) * 100;
                                const clampedX = Math.max(0, Math.min(86, origX + (curPtrX - startPtrX)));
                                const clampedY = Math.max(4, Math.min(86, origY + (curPtrY - startPtrY)));
                                const dxPct = clampedX - origX;
                                const dyPct = clampedY - origY;
                                draggingShapeRef.current.nextX = Number(clampedX.toFixed(1));
                                draggingShapeRef.current.nextY = Number(clampedY.toFixed(1));
                                if (pointerRafRef.current) cancelAnimationFrame(pointerRafRef.current);
                                pointerRafRef.current = requestAnimationFrame(() => {
                                    setDragOffset({ idx: elIndex, dxPct, dyPct });
                                });
                            } else if (resizingShapeRef.current) {
                                const { elIndex, startPtrX, startPtrY, origW, origH } = resizingShapeRef.current;
                                const rect = stageRef.current.getBoundingClientRect();
                                const curPtrX = ((e.clientX - rect.left) / rect.width) * 100;
                                const curPtrY = ((e.clientY - rect.top) / rect.height) * 100;
                                const nextW = Math.max(6, Math.min(85, origW + (curPtrX - startPtrX)));
                                const nextH = Math.max(4, Math.min(85, origH + (curPtrY - startPtrY)));
                                resizingShapeRef.current.nextW = Number(nextW.toFixed(1));
                                resizingShapeRef.current.nextH = Number(nextH.toFixed(1));
                                if (pointerRafRef.current) cancelAnimationFrame(pointerRafRef.current);
                                pointerRafRef.current = requestAnimationFrame(() => {
                                    setResizePreview({ idx: elIndex, w: nextW, h: nextH });
                                });
                            }
                        }}
                        onPointerUp={() => {
                            if (draggingShapeRef.current) {
                                const { elIndex, nextX, nextY } = draggingShapeRef.current;
                                draggingShapeRef.current = null;
                                setDragOffset(null);
                                if (typeof nextX === 'number' && typeof nextY === 'number') {
                                    updateElementField(elIndex, { x: nextX, y: nextY }, true);
                                }
                            }
                            if (resizingShapeRef.current) {
                                const { elIndex, nextW, nextH } = resizingShapeRef.current;
                                resizingShapeRef.current = null;
                                setResizePreview(null);
                                if (typeof nextW === 'number' && typeof nextH === 'number') {
                                    updateElementField(elIndex, { width: nextW, height: nextH }, true);
                                }
                            }
                        }}
                        onPointerLeave={() => {
                            if (draggingShapeRef.current) {
                                const { elIndex, nextX, nextY } = draggingShapeRef.current;
                                draggingShapeRef.current = null;
                                setDragOffset(null);
                                if (typeof nextX === 'number' && typeof nextY === 'number') {
                                    updateElementField(elIndex, { x: nextX, y: nextY }, true);
                                }
                            }
                            if (resizingShapeRef.current) {
                                const { elIndex, nextW, nextH } = resizingShapeRef.current;
                                resizingShapeRef.current = null;
                                setResizePreview(null);
                                if (typeof nextW === 'number' && typeof nextH === 'number') {
                                    updateElementField(elIndex, { width: nextW, height: nextH }, true);
                                }
                            }
                        }}
                        className={`w-full rounded-2xl border shadow-2xl p-8 sm:p-12 flex flex-col justify-between transition-all relative overflow-hidden ${
                            isLightSlide ? 'border-slate-300' : 'border-slate-400/30'
                        } ${
                            aspectRatio === '16:9' ? 'max-w-4xl aspect-video' : 'max-w-3xl aspect-[4/3]'
                        }`}
                        style={{
                            zoom: `${stageZoom}%`,
                            backgroundColor: currentSlide.bgColor || '#0f172a',
                            backgroundImage: currentSlide.bgGradient || 'none',
                            color: currentSlide.textColor || '#f8fafc'
                        }}
                    >
                        {showGridGuides && (
                            <div
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 z-[5] opacity-25"
                                style={{
                                    backgroundImage: 'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
                                    backgroundSize: '40px 40px'
                                }}
                            />
                        )}
                        {/* Decorative Top Accent Bar */}
                        <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600" />

                        {/* Positioned Interactive Vector Shape Overlay Layer */}
                        {(currentSlide.elements || []).map((el, elIdx) => {
                            if (el.type !== 'shape') return null;
                            const posX = el.x ?? 62;
                            const posY = el.y ?? 24 + (elIdx * 8);
                            const baseW = el.width ?? (el.shape === 'line' ? 28 : 18);
                            const baseH = el.height ?? (el.shape === 'line' ? 6 : 16);
                            const widthPct = resizePreview?.idx === elIdx ? resizePreview.w : baseW;
                            const heightPct = resizePreview?.idx === elIdx ? resizePreview.h : baseH;
                            const liveDX = dragOffset?.idx === elIdx ? dragOffset.dxPct : 0;
                            const liveDY = dragOffset?.idx === elIdx ? dragOffset.dyPct : 0;
                            const isElSelected = selectedElIdx === elIdx;
                            return (
                                <div
                                    key={el.id || elIdx}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedElIdx(elIdx);
                                    }}
                                    onDoubleClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedElIdx(elIdx);
                                        setEditingShapeIdx(elIdx);
                                    }}
                                    onPointerDown={(e) => {
                                        if (e.target.closest('button') || e.target.closest('input') || e.target.dataset.resizeHandle) return;
                                        e.stopPropagation();
                                        setSelectedElIdx(elIdx);
                                        if (!stageRef.current) return;
                                        const rect = stageRef.current.getBoundingClientRect();
                                        const startPtrX = ((e.clientX - rect.left) / rect.width) * 100;
                                        const startPtrY = ((e.clientY - rect.top) / rect.height) * 100;
                                        draggingShapeRef.current = { elIndex: elIdx, startPtrX, startPtrY, origX: posX, origY: posY };
                                    }}
                                    className={`group/shape absolute z-20 cursor-move select-none ${
                                        isElSelected ? 'ring-2 ring-amber-400 ring-offset-1 rounded-md' : ''
                                    }`}
                                    style={{
                                        left: `${posX + liveDX}%`,
                                        top: `${posY + liveDY}%`,
                                        width: `${widthPct}%`,
                                        height: `${heightPct}%`
                                    }}
                                    title="Drag to move • Double-click to edit shape text"
                                >
                                    {editingShapeIdx === elIdx ? (
                                        <input
                                            autoFocus
                                            type="text"
                                            value={el.label || ''}
                                            onChange={(e) => updateElementField(elIdx, { label: e.target.value, content: e.target.value })}
                                            onBlur={() => setEditingShapeIdx(null)}
                                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') setEditingShapeIdx(null); }}
                                            className="w-full h-full bg-slate-900/85 text-white text-center text-xs font-bold rounded border border-amber-400 px-1 focus:outline-none"
                                        />
                                    ) : (
                                        renderShapeGraphic(el)
                                    )}
                                    <div className="opacity-0 group-hover/shape:opacity-100 transition-opacity absolute -top-6 right-0 flex items-center gap-1 bg-slate-900/90 text-white px-1.5 py-0.5 rounded-md border border-slate-700 text-[10px]">
                                        <button
                                            type="button"
                                            onClick={() => handleReorderElement(elIdx, -1)}
                                            className="hover:text-amber-400"
                                            title="Layer Down"
                                        >
                                            <MoveDown size={11} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleReorderElement(elIdx, 1)}
                                            className="hover:text-amber-400"
                                            title="Layer Up"
                                        >
                                            <MoveUp size={11} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveElement(elIdx)}
                                            className="text-rose-400 hover:text-rose-300"
                                            title="Remove Shape"
                                        >
                                            <X size={11} />
                                        </button>
                                    </div>
                                    {/* Bottom-Right Resize Handle */}
                                    <div
                                        data-resize-handle="true"
                                        onPointerDown={(e) => {
                                            e.stopPropagation();
                                            setSelectedElIdx(elIdx);
                                            if (!stageRef.current) return;
                                            const rect = stageRef.current.getBoundingClientRect();
                                            const startPtrX = ((e.clientX - rect.left) / rect.width) * 100;
                                            const startPtrY = ((e.clientY - rect.top) / rect.height) * 100;
                                            resizingShapeRef.current = { elIndex: elIdx, startPtrX, startPtrY, origW: baseW, origH: baseH };
                                        }}
                                        className="opacity-0 group-hover/shape:opacity-100 absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-amber-500 border-2 border-white shadow cursor-nwse-resize"
                                        title="Drag to resize shape"
                                    />
                                </div>
                            );
                        })}

                        {/* Slide Content Header */}
                        <div className="flex flex-col gap-2 relative z-10">
                            <input
                                type="text"
                                value={currentSlide.title || ''}
                                onChange={(e) => updateCurrentSlide({ title: e.target.value })}
                                placeholder="Enter Slide Title..."
                                className="bg-transparent border-b border-transparent hover:border-slate-500/40 focus:border-amber-500 text-2xl sm:text-3xl font-extrabold focus:outline-none transition pb-1"
                                style={{ color: currentSlide.textColor || '#ffffff' }}
                            />
                            <input
                                type="text"
                                value={currentSlide.subtitle || ''}
                                onChange={(e) => updateCurrentSlide({ subtitle: e.target.value })}
                                placeholder="Enter Slide Subtitle or Learning Scope..."
                                className="bg-transparent border-b border-transparent hover:border-slate-500/40 focus:border-amber-500 text-sm sm:text-base opacity-75 focus:outline-none transition pb-0.5"
                                style={{ color: currentSlide.textColor || '#ffffff' }}
                            />
                        </div>

                        {/* Slide Body based on Layout and Custom Elements */}
                        <div className="flex-1 my-5 overflow-y-auto pr-2 relative z-10">
                            {currentSlide.layout === 'two_col' ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 h-full">
                                    <div className={`rounded-xl p-4 border flex flex-col gap-1.5 ${isLightSlide ? 'bg-slate-900/5 border-slate-300/80' : 'bg-black/20 border-white/10'}`}>
                                        <input
                                            type="text"
                                            value={currentSlide.elements?.[0]?.header ?? 'Column A'}
                                            onChange={(e) => updateElementField(0, { type: 'column', header: e.target.value })}
                                            className={`bg-transparent text-xs font-bold uppercase tracking-wider focus:outline-none border-b border-transparent focus:border-amber-400/50 pb-0.5 ${isLightSlide ? 'text-amber-700' : 'text-amber-400'}`}
                                            placeholder="Column A Heading"
                                        />
                                        <textarea
                                            value={currentSlide.elements?.[0]?.content || ''}
                                            onChange={(e) => updateElementContent(0, e.target.value)}
                                            rows={6}
                                            className="w-full bg-transparent text-xs sm:text-sm focus:outline-none resize-none leading-relaxed"
                                            style={{ color: currentSlide.textColor || '#f8fafc' }}
                                            placeholder="Enter text or bullet observations..."
                                        />
                                    </div>
                                    <div className={`rounded-xl p-4 border flex flex-col gap-1.5 ${isLightSlide ? 'bg-slate-900/5 border-slate-300/80' : 'bg-black/20 border-white/10'}`}>
                                        <input
                                            type="text"
                                            value={currentSlide.elements?.[1]?.header ?? 'Column B'}
                                            onChange={(e) => updateElementField(1, { type: 'column', header: e.target.value })}
                                            className={`bg-transparent text-xs font-bold uppercase tracking-wider focus:outline-none border-b border-transparent focus:border-orange-400/50 pb-0.5 ${isLightSlide ? 'text-orange-700' : 'text-orange-400'}`}
                                            placeholder="Column B Heading"
                                        />
                                        <textarea
                                            value={currentSlide.elements?.[1]?.content || ''}
                                            onChange={(e) => updateElementContent(1, e.target.value)}
                                            rows={6}
                                            className="w-full bg-transparent text-xs sm:text-sm focus:outline-none resize-none leading-relaxed"
                                            style={{ color: currentSlide.textColor || '#f8fafc' }}
                                            placeholder="Enter text or benchmark parameters..."
                                        />
                                    </div>
                                </div>
                            ) : currentSlide.layout === 'formula' ? (
                                <div className={`flex flex-col items-center justify-center h-full gap-3 p-4 rounded-2xl border text-center ${
                                    isLightSlide ? 'bg-slate-900/5 border-slate-300/80' : 'bg-black/20 border-white/10'
                                }`}>
                                    <input
                                        type="text"
                                        value={currentSlide.elements?.[0]?.formula || ''}
                                        onChange={(e) => updateElementField(0, { type: 'formula', formula: e.target.value })}
                                        placeholder="Enter LaTeX formula (e.g. C = B \log_2(1 + S/N))"
                                        className={`w-full max-w-lg px-3 py-1.5 rounded-lg border font-mono text-xs text-center focus:outline-none focus:border-amber-400 ${
                                            isLightSlide ? 'bg-white border-amber-400 text-amber-800' : 'bg-black/40 border-amber-500/30 text-amber-300'
                                        }`}
                                    />
                                    <div
                                        className={`px-6 py-4 rounded-xl border text-xl sm:text-2xl shadow-lg max-w-full overflow-x-auto ${
                                            isLightSlide ? 'bg-amber-50/90 border-amber-300 text-slate-900' : 'bg-black/40 border-amber-500/30 text-amber-200'
                                        }`}
                                        dangerouslySetInnerHTML={{
                                            __html: renderKatexSafe(currentSlide.elements?.[0]?.formula || 'E = mc^2', true)
                                        }}
                                    />
                                    <textarea
                                        value={currentSlide.elements?.[1]?.content || ''}
                                        onChange={(e) => updateElementContent(1, e.target.value)}
                                        rows={2}
                                        className="w-full max-w-lg bg-transparent text-xs sm:text-sm text-center focus:outline-none resize-none"
                                        style={{ color: currentSlide.textColor || '#f8fafc' }}
                                        placeholder="Add mathematical explanation or variable definitions..."
                                    />
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {(currentSlide.elements || []).map((el, elIdx) => {
                                        if (el.type === 'shape') return null;

                                        if (el.type === 'formula') {
                                            return (
                                                <div
                                                    key={el.id || elIdx}
                                                    onClick={(e) => { e.stopPropagation(); setSelectedElIdx(elIdx); }}
                                                    className={`p-3 rounded-xl border space-y-2 ${
                                                        selectedElIdx === elIdx ? 'ring-2 ring-amber-400 ' : ''
                                                    }${isLightSlide ? 'bg-amber-50/80 border-amber-300' : 'bg-black/25 border-amber-500/30'}`}
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <input
                                                            type="text"
                                                            value={el.formula || ''}
                                                            onChange={(e) => updateElementField(elIdx, { formula: e.target.value })}
                                                            className={`flex-1 border rounded px-2 py-1 text-xs font-mono focus:outline-none ${
                                                                isLightSlide ? 'bg-white border-amber-300 text-amber-800' : 'bg-black/30 border-white/10 text-amber-300'
                                                            }`}
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRemoveElement(elIdx)}
                                                            className="p-1 text-rose-500 hover:text-rose-400"
                                                        >
                                                            <Trash2 size={12} />
                                                        </button>
                                                    </div>
                                                    <div
                                                        className={`text-center py-1 ${isLightSlide ? 'text-slate-900' : 'text-amber-200'}`}
                                                        dangerouslySetInnerHTML={{ __html: renderKatexSafe(el.formula || 'x^2', true) }}
                                                    />
                                                </div>
                                            );
                                        }

                                        if (el.type === 'image' && el.src) {
                                            return (
                                                <div
                                                    key={el.id || elIdx}
                                                    onClick={(e) => { e.stopPropagation(); setSelectedElIdx(elIdx); }}
                                                    className={`p-3 rounded-xl border flex flex-col items-center gap-2 relative group/img ${
                                                        selectedElIdx === elIdx ? 'ring-2 ring-amber-400 ' : ''
                                                    }${isLightSlide ? 'bg-slate-900/5 border-slate-300' : 'bg-black/20 border-white/15'}`}
                                                >
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveElement(elIdx)}
                                                        className="opacity-0 group-hover/img:opacity-100 transition absolute top-2 right-2 p-1 rounded bg-rose-500/80 text-white"
                                                        title="Remove image"
                                                    >
                                                        <X size={12} />
                                                    </button>
                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                    <img src={el.src} alt={el.caption || 'Slide diagram'} className="max-h-40 rounded-lg object-contain bg-white/95 p-1" />
                                                    {el.caption && <span className="text-[11px] opacity-80">{el.caption}</span>}
                                                </div>
                                            );
                                        }

                                        if (el.type === 'table' && Array.isArray(el.rows)) {
                                            return (
                                                <div
                                                    key={el.id || elIdx}
                                                    onClick={(e) => { e.stopPropagation(); setSelectedElIdx(elIdx); }}
                                                    className={`p-2 rounded-xl border overflow-x-auto relative group/tbl ${
                                                        selectedElIdx === elIdx ? 'ring-2 ring-amber-400 ' : ''
                                                    }${isLightSlide ? 'bg-slate-900/5 border-slate-300' : 'bg-black/25 border-white/15'}`}
                                                >
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveElement(elIdx)}
                                                        className="opacity-0 group-hover/tbl:opacity-100 transition absolute top-1.5 right-1.5 p-1 rounded bg-rose-500/80 text-white"
                                                        title="Delete table"
                                                    >
                                                        <X size={11} />
                                                    </button>
                                                    <table className="w-full text-xs border-collapse">
                                                        <tbody>
                                                            {el.rows.map((rowArr, rIdx) => (
                                                                <tr key={rIdx} className={rIdx === 0 ? (isLightSlide ? 'bg-slate-900/10 font-bold' : 'bg-white/10 font-bold') : ''}>
                                                                    {rowArr.map((cellText, cIdx) => (
                                                                        <td key={cIdx} className={`border p-1 ${isLightSlide ? 'border-slate-300' : 'border-white/20'}`}>
                                                                            <input
                                                                                type="text"
                                                                                value={cellText}
                                                                                onChange={(e) => {
                                                                                    const nextRows = el.rows.map((r, ri) =>
                                                                                        ri === rIdx ? r.map((c, ci) => (ci === cIdx ? e.target.value : c)) : r
                                                                                    );
                                                                                    updateElementField(elIdx, { rows: nextRows });
                                                                                }}
                                                                                className="w-full bg-transparent focus:outline-none px-1"
                                                                                style={{ color: currentSlide.textColor || '#f8fafc' }}
                                                                            />
                                                                        </td>
                                                                    ))}
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            );
                                        }

                                        if (el.type === 'chart' && Array.isArray(el.labels)) {
                                            const maxVal = Math.max(1, ...(el.values || [1]).map(v => Number(v) || 0));
                                            return (
                                                <div
                                                    key={el.id || elIdx}
                                                    onClick={(e) => { e.stopPropagation(); setSelectedElIdx(elIdx); }}
                                                    className={`p-3 rounded-xl border relative group/cht ${
                                                        selectedElIdx === elIdx ? 'ring-2 ring-amber-400 ' : ''
                                                    }${isLightSlide ? 'bg-slate-900/5 border-slate-300' : 'bg-black/25 border-white/15'}`}
                                                >
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveElement(elIdx)}
                                                        className="opacity-0 group-hover/cht:opacity-100 transition absolute top-2 right-2 p-1 rounded bg-rose-500/80 text-white"
                                                    >
                                                        <X size={11} />
                                                    </button>
                                                    <div className={`text-xs font-bold mb-2 ${isLightSlide ? 'text-amber-700' : 'text-amber-300'}`}>{el.title || 'Chart'}</div>
                                                    <div className={`flex items-end gap-3 h-28 pt-3 px-2 border-b ${isLightSlide ? 'border-slate-300' : 'border-white/20'}`}>
                                                        {el.labels.map((lbl, bi) => {
                                                            const v = Number(el.values?.[bi]) || 0;
                                                            const pct = Math.max(6, Math.round((v / maxVal) * 100));
                                                            return (
                                                                <div key={bi} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                                                                    <span className="text-[10px] font-mono opacity-80">{v}</span>
                                                                    <div
                                                                        className="w-full max-w-[40px] rounded-t-md bg-gradient-to-t from-amber-500 to-orange-400"
                                                                        style={{ height: `${pct}%` }}
                                                                    />
                                                                    <span className="text-[10px] truncate max-w-full opacity-75">{lbl}</span>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            );
                                        }

                                        return (
                                            <div
                                                key={el.id || elIdx}
                                                onClick={(e) => { e.stopPropagation(); setSelectedElIdx(elIdx); }}
                                                className="flex items-start gap-2 group/txt"
                                            >
                                                <textarea
                                                    value={el.content || ''}
                                                    onChange={(e) => updateElementContent(elIdx, e.target.value)}
                                                    rows={2}
                                                    className={`flex-1 bg-transparent border border-transparent rounded-lg p-2 text-sm sm:text-base focus:outline-none resize-none leading-relaxed transition ${
                                                        isLightSlide ? 'hover:bg-slate-900/5 focus:bg-slate-900/10 focus:border-slate-400' : 'hover:bg-black/10 focus:bg-black/20 focus:border-white/20'
                                                    }`}
                                                    style={{ color: currentSlide.textColor || '#f8fafc' }}
                                                    placeholder="Enter bullet point or lecture note..."
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveElement(elIdx)}
                                                    className="opacity-0 group-hover/txt:opacity-100 p-1 text-rose-500 hover:text-rose-400 mt-2"
                                                    title="Remove block"
                                                >
                                                    <X size={12} />
                                                </button>
                                            </div>
                                        );
                                    })}
                                    <div className="flex flex-wrap items-center gap-3 pt-1">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                pushUndoSnapshot(slides);
                                                const updated = [...(currentSlide.elements || [])];
                                                updated.push({ id: `el_${Date.now()}`, type: 'text', content: '• New observation parameter' });
                                                updateCurrentSlide({ elements: updated });
                                            }}
                                            className={`text-xs flex items-center gap-1 font-semibold ${isLightSlide ? 'text-amber-700 hover:text-amber-900' : 'text-amber-400 hover:text-amber-300'}`}
                                        >
                                            <Plus size={13} /> Add Point
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                pushUndoSnapshot(slides);
                                                const updated = [...(currentSlide.elements || [])];
                                                updated.push({ id: `el_eq_${Date.now()}`, type: 'formula', formula: 'V = I \\cdot R' });
                                                updateCurrentSlide({ elements: updated });
                                            }}
                                            className={`text-xs flex items-center gap-1 font-semibold ${isLightSlide ? 'text-purple-700 hover:text-purple-900' : 'text-purple-400 hover:text-purple-300'}`}
                                        >
                                            <Sigma size={13} /> Add Formula
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Slide Footer (controlled by Header/Footer Slides tab) */}
                        {(() => {
                            const fdisp = getSlideFooterDisplay(currentSlideIndex, currentSlide);
                            if (!fdisp) return null;
                            return (
                                <div className={`flex items-center justify-between text-[11px] border-t pt-3 relative z-10 ${
                                    isLightSlide ? 'border-slate-300/70 text-slate-600' : 'border-white/10 opacity-75'
                                }`}>
                                    <span>{[fdisp.dateLabel, fdisp.footerLabel].filter(Boolean).join(' • ')}</span>
                                    <span className="font-mono font-bold">
                                        {fdisp.slideNumLabel ? `${fdisp.slideNumLabel} (${aspectRatio})` : aspectRatio}
                                    </span>
                                </div>
                            );
                        })()}
                    </div>

                    {/* Expandable Speaker Notes Drawer */}
                    {showNotesDrawer && (
                        <div className={`w-full max-w-4xl mt-3 p-3 rounded-xl border shadow-lg text-xs animate-in slide-in-from-bottom duration-150 ${
                            isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-800'
                        }`}>
                            <div className={`flex items-center justify-between mb-1.5 pb-1 border-b ${isDark ? 'border-slate-800/60' : 'border-slate-200'}`}>
                                <span className="font-bold flex items-center gap-1.5 text-[11px] text-amber-500 uppercase tracking-wider">
                                    <MessageSquare size={13} />
                                    Speaker Notes for Slide #{currentSlideIndex + 1}
                                </span>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={handleToggleNotesDictation}
                                        className={`px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 transition ${
                                            isNotesDictating ? 'bg-rose-600 text-white animate-pulse' : isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-200' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                        }`}
                                        title="Dictate Speaker Notes via Microphone"
                                    >
                                        {isNotesDictating ? <MicOff size={11} /> : <Mic size={11} className="text-rose-500" />}
                                        <span>{isNotesDictating ? 'Stop Mic' : 'Dictate Notes'}</span>
                                    </button>
                                    <span className={`text-[10px] hidden sm:inline ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Visible only to you during Presenter View</span>
                                </div>
                            </div>
                            <textarea
                                rows={3}
                                value={currentSlide.notes || ''}
                                onChange={(e) => updateCurrentSlide({ notes: e.target.value })}
                                placeholder="Add talking points, lecture questions, or reminders for this slide..."
                                className={`w-full p-2 rounded-lg border text-xs focus:outline-none focus:border-amber-500 leading-relaxed ${
                                    isDark ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-800'
                                }`}
                            />
                        </div>
                    )}

                    {/* Bottom Floating Slide Controller */}
                    <div className={`mt-4 flex flex-wrap items-center gap-2 backdrop-blur-md border rounded-full px-4 py-2 shadow-xl ${
                        isDark ? 'bg-slate-900/90 border-slate-800 text-slate-300' : 'bg-white/95 border-slate-300 text-slate-700 shadow-slate-400/40'
                    }`}>
                        <button
                            type="button"
                            onClick={() => { setCurrentSlideIndex(prev => Math.max(0, prev - 1)); setSelectedElIdx(null); }}
                            disabled={currentSlideIndex === 0}
                            className={`p-1 rounded transition disabled:opacity-30 ${isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-950'}`}
                            title="Previous Slide"
                        >
                            <ChevronLeft size={16} />
                        </button>
                        <span className="font-mono text-xs font-bold">
                            {currentSlideIndex + 1} / {slides.length}
                        </span>
                        <button
                            type="button"
                            onClick={() => { setCurrentSlideIndex(prev => Math.min(slides.length - 1, prev + 1)); setSelectedElIdx(null); }}
                            disabled={currentSlideIndex === slides.length - 1}
                            className={`p-1 rounded transition disabled:opacity-30 ${isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-950'}`}
                            title="Next Slide"
                        >
                            <ChevronRight size={16} />
                        </button>

                        <div className={`h-4 w-px mx-1 ${isDark ? 'bg-slate-800' : 'bg-slate-300'}`} />

                        {/* Layout Switcher */}
                        <select
                            value={currentSlide.layout || 'bullets'}
                            onChange={(e) => updateCurrentSlide({ layout: e.target.value }, true)}
                            className={`border rounded px-2 py-0.5 text-xs focus:outline-none ${
                                isDark ? 'bg-slate-950 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-300 text-slate-800'
                            }`}
                        >
                            <option value="title">Title Layout</option>
                            <option value="bullets">Bullets Layout</option>
                            <option value="two_col">Two Column Comparison</option>
                            <option value="formula">Math Formula Layout</option>
                        </select>

                        <div className={`h-4 w-px mx-1 ${isDark ? 'bg-slate-800' : 'bg-slate-300'}`} />

                        {/* Aspect Ratio Toggle (16:9 vs 4:3) */}
                        <button
                            type="button"
                            onClick={() => {
                                const next = aspectRatio === '16:9' ? '4:3' : '16:9';
                                setAspectRatio(next);
                                triggerAutoSave();
                                toast.success(`Aspect Ratio set to ${next}`);
                            }}
                            className={`px-2 py-1 rounded text-xs font-bold border transition ${
                                isDark ? 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white' : 'border-slate-300 bg-slate-100 text-slate-700 hover:text-slate-900'
                            }`}
                            title="Toggle between 16:9 Widescreen and 4:3 Standard"
                        >
                            {aspectRatio}
                        </button>

                        {/* Shapes / Image / Table / Chart Quick Buttons */}
                        <button
                            type="button"
                            onClick={() => setShowShapeModal(true)}
                            className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 transition ${
                                isDark ? 'text-amber-400 hover:bg-slate-800' : 'text-amber-600 hover:bg-slate-100'
                            }`}
                            title="Insert Vector Shape"
                        >
                            <Shapes size={14} />
                            <span className="hidden md:inline">Shape</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowImageModal(true)}
                            className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 transition ${
                                isDark ? 'text-sky-400 hover:bg-slate-800' : 'text-sky-600 hover:bg-slate-100'
                            }`}
                            title="Insert Image or Diagram"
                        >
                            <ImageIcon size={14} />
                            <span className="hidden md:inline">Image</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowTableModal(true)}
                            className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 transition ${
                                isDark ? 'text-emerald-400 hover:bg-slate-800' : 'text-emerald-600 hover:bg-slate-100'
                            }`}
                            title="Insert Slide Data Table"
                        >
                            <Table size={14} />
                            <span className="hidden md:inline">Table</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowChartModal(true)}
                            className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 transition ${
                                isDark ? 'text-indigo-400 hover:bg-slate-800' : 'text-indigo-600 hover:bg-slate-100'
                            }`}
                            title="Insert Bar Chart"
                        >
                            <BarChart3 size={14} />
                            <span className="hidden md:inline">Chart</span>
                        </button>
                        <button
                            type="button"
                            onClick={handleOpenSignaturesModal}
                            className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 transition ${
                                isDark ? 'text-amber-300 hover:bg-slate-800' : 'text-amber-700 hover:bg-slate-100'
                            }`}
                            title="Insert Official Signature Stamp"
                        >
                            <PenTool size={14} />
                        </button>

                        {/* Background Presets Button */}
                        <button
                            type="button"
                            onClick={() => setShowBgModal(true)}
                            className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 transition ${
                                isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-100'
                            }`}
                            title="Slide Background Presets & Custom Gradient"
                        >
                            <Palette size={14} />
                            <span className="hidden md:inline">Background</span>
                        </button>

                        {/* Header / Footer Button */}
                        <button
                            type="button"
                            onClick={() => setShowHeaderFooterModal(true)}
                            className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 transition ${
                                isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-100'
                            }`}
                            title="Configure Slide Date, Footer, Slide Numbers & Handouts"
                        >
                            <FileText size={14} />
                            <span className="hidden xl:inline">H/F</span>
                        </button>

                        {/* Speaker Notes Toggle Button */}
                        <button
                            type="button"
                            onClick={() => setShowNotesDrawer(!showNotesDrawer)}
                            className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 transition ${
                                showNotesDrawer
                                    ? 'bg-amber-500/20 text-amber-500 font-bold'
                                    : isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-100'
                            }`}
                            title="Toggle Speaker Notes Drawer"
                        >
                            <MessageSquare size={14} />
                            <span className="hidden md:inline">Notes</span>
                            {currentSlide.notes && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 inline-block" />}
                        </button>

                        {/* Presenter View Runner Button */}
                        <button
                            type="button"
                            onClick={() => setIsPresenterMode(true)}
                            className="px-2.5 py-1 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1 shadow"
                            title="Launch Presenter View"
                        >
                            <Monitor size={13} />
                            <span className="hidden md:inline">Presenter</span>
                        </button>
                    </div>
                </main>
                    </>
                )}

                <OfficeCommentsDrawer
                    isOpen={showCommentsDrawer}
                    isDark={isDark}
                    docId={docId}
                    canComment
                    contextLabel={`Slide #${currentSlideIndex + 1}`}
                    defaultAnchorKey={`SLIDE-${currentSlideIndex + 1}`}
                    onEnsureSavedDoc={() => ensurePresentationDocId()}
                    onJumpToAnchor={(c) => {
                        const match = String(c.cell_key || '').match(/SLIDE-(\d+)/i);
                        if (match) {
                            const idx = Math.max(0, Math.min(slides.length - 1, Number(match[1]) - 1));
                            setCurrentSlideIndex(idx);
                            setViewMode('normal');
                        }
                    }}
                    onCountChange={setUnresolvedCommentCount}
                    onClose={() => setShowCommentsDrawer(false)}
                />
            </div>

            {/* MS 365 PowerPoint Online Status Bar */}
            <footer className={`print:hidden border-t px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                isDark ? 'border-slate-800 bg-slate-950 text-slate-400' : 'border-slate-200 bg-white text-slate-600'
            }`}>
                <div className="flex items-center gap-3">
                    <span className="font-semibold">Slide {currentSlideIndex + 1} of {slides.length}</span>
                    <button
                        type="button"
                        onClick={() => setShowNotesDrawer((v) => !v)}
                        className={`px-2 py-0.5 rounded font-semibold transition ${showNotesDrawer ? 'bg-amber-500/20 text-amber-500' : 'hover:bg-slate-500/10'}`}
                    >
                        Notes
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowCommentsDrawer((v) => !v)}
                        className={`px-2 py-0.5 rounded font-semibold transition ${showCommentsDrawer ? 'bg-emerald-500/20 text-emerald-500' : 'hover:bg-slate-500/10'}`}
                    >
                        Comments {unresolvedCommentCount > 0 ? `(${unresolvedCommentCount})` : ''}
                    </button>
                </div>
                <div className="flex items-center gap-3">
                    <div className={`flex items-center rounded-md border p-0.5 text-[11px] ${isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-300 bg-slate-50'}`}>
                        <button type="button" onClick={() => setViewMode('normal')} className={`px-2 py-0.5 rounded ${viewMode === 'normal' ? 'bg-amber-600 text-white font-semibold' : ''}`}>Normal</button>
                        <button type="button" onClick={() => setViewMode('sorter')} className={`px-2 py-0.5 rounded ${viewMode === 'sorter' ? 'bg-amber-600 text-white font-semibold' : ''}`}>Slide Sorter</button>
                        <button type="button" onClick={() => setViewMode('reading')} className={`px-2 py-0.5 rounded ${viewMode === 'reading' ? 'bg-amber-600 text-white font-semibold' : ''}`}>Reading</button>
                        <button type="button" onClick={() => { setBlankMode(null); setIsPresenting(true); }} className="px-2 py-0.5 rounded hover:text-amber-500 font-semibold">Slideshow</button>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => setStageZoom((z) => Math.max(50, z - 10))} className="px-1 rounded hover:bg-slate-500/15 font-mono">-</button>
                        <input
                            type="range"
                            min={50}
                            max={150}
                            step={5}
                            value={stageZoom}
                            onChange={(e) => setStageZoom(Number(e.target.value))}
                            aria-label="Slide stage zoom"
                            className="w-20 accent-amber-500 cursor-pointer"
                        />
                        <button type="button" onClick={() => setStageZoom((z) => Math.min(150, z + 10))} className="px-1 rounded hover:bg-slate-500/15 font-mono">+</button>
                        <button type="button" onClick={() => setStageZoom(100)} className="font-mono text-[11px] font-semibold w-10 text-right hover:underline">{stageZoom}%</button>
                    </div>
                </div>
            </footer>

            {/* 4. Fullscreen Simple Slideshow Mode (F5) */}
            {isPresenting && (
                <div
                    className={`print:hidden fixed inset-0 z-50 flex flex-col justify-between p-8 sm:p-10 select-none overflow-hidden ${
                        laserActive ? 'cursor-none' : 'cursor-default'
                    }`}
                    style={{
                        backgroundColor: blankMode === 'black' ? '#000000' : blankMode === 'white' ? '#ffffff' : (currentSlide.bgColor || '#050505'),
                        backgroundImage: blankMode ? 'none' : (currentSlide.bgGradient || 'none'),
                        color: blankMode === 'white' ? '#0f172a' : blankMode === 'black' ? '#e2e8f0' : (currentSlide.textColor || '#ffffff')
                    }}
                    onMouseMove={(e) => {
                        setLaserPos({ x: e.clientX, y: e.clientY });
                    }}
                >
                    {blankMode ? (
                        <div className="m-auto text-center space-y-2 opacity-60">
                            <p className="text-sm font-semibold">
                                {blankMode === 'black' ? 'Black Screen Active (Press B, ., or arrow to resume)' : 'White Screen Active (Press W, ,, or arrow to resume)'}
                            </p>
                        </div>
                    ) : (
                        <>
                            {/* Laser Pointer */}
                            {laserActive && (
                                <div
                                    className="fixed w-4 h-4 rounded-full bg-rose-500 shadow-[0_0_15px_#f43f5e] pointer-events-none transform -translate-x-1/2 -translate-y-1/2 z-50 animate-pulse"
                                    style={{ left: `${laserPos.x}px`, top: `${laserPos.y}px` }}
                                />
                            )}

                            {/* Top Floating Controls */}
                            <div className="flex items-center justify-between text-xs opacity-80 relative z-20">
                                <span className="font-semibold uppercase tracking-widest text-[11px]">
                                    {title} ({aspectRatio})
                                </span>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={handleToggleCaptions}
                                        className={`px-2 py-1 rounded text-xs font-semibold cursor-pointer flex items-center gap-1 ${captionsEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-800/80 hover:bg-slate-700 text-slate-200'}`}
                                    >
                                        <Subtitles size={13} /> Captions (C)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setBlankMode(prev => (prev === 'black' ? null : 'black'))}
                                        className="px-2 py-1 rounded text-xs font-semibold cursor-pointer bg-slate-800/80 hover:bg-slate-700 text-white"
                                    >
                                        Blank (B)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setLaserActive(!laserActive)}
                                        className={`px-2 py-1 rounded text-xs font-semibold cursor-pointer ${laserActive ? 'bg-rose-600 text-white' : 'bg-slate-800/80 text-slate-200'}`}
                                    >
                                        Laser Pointer (L)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { setIsPresenting(false); setLaserActive(false); setBlankMode(null); }}
                                        className="px-2.5 py-1 bg-slate-800/80 hover:bg-slate-700 text-white rounded text-xs font-semibold cursor-pointer"
                                    >
                                        Exit (Esc)
                                    </button>
                                </div>
                            </div>

                            {/* Aspect-ratio Stage Container with Transition */}
                            <div
                                key={`${currentSlide.id}_${currentSlideIndex}`}
                                className={`mx-auto w-full my-auto flex flex-col justify-center relative overflow-hidden p-8 ${
                                    aspectRatio === '4:3' ? 'max-w-4xl aspect-[4/3]' : 'max-w-6xl aspect-video'
                                } ${
                                    slideTransition === 'fade' ? 'animate-in fade-in duration-300' :
                                        slideTransition === 'slide' ? 'animate-in slide-in-from-right-8 duration-300' :
                                            slideTransition === 'zoom' ? 'animate-in zoom-in-95 duration-300' : ''
                                }`}
                            >
                                {/* Positioned Vector Shape Overlay */}
                                {(currentSlide.elements || []).map((el, i) => {
                                    if (el.type !== 'shape') return null;
                                    const animCls = el.animation === 'fade' ? 'animate-in fade-in duration-500'
                                        : el.animation === 'fly-up' ? 'animate-in slide-in-from-bottom-8 fade-in duration-500'
                                            : el.animation === 'zoom' ? 'animate-in zoom-in-95 fade-in duration-500' : '';
                                    return (
                                        <div
                                            key={el.id || i}
                                            className={`absolute pointer-events-none z-10 ${animCls}`}
                                            style={{
                                                left: `${el.x ?? 62}%`,
                                                top: `${el.y ?? 24 + i * 8}%`,
                                                width: `${el.width ?? 18}%`,
                                                height: `${el.height ?? 16}%`,
                                                animationDelay: `${i * 90}ms`
                                            }}
                                        >
                                            {renderShapeGraphic(el)}
                                        </div>
                                    );
                                })}

                                <div className="flex flex-col justify-center gap-6 relative z-20">
                                    <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight">
                                        {currentSlide.title}
                                    </h1>
                                    {currentSlide.subtitle && (
                                        <h3 className={`text-xl sm:text-2xl font-medium ${isLightSlide ? 'text-amber-700' : 'text-amber-400'}`}>
                                            {currentSlide.subtitle}
                                        </h3>
                                    )}

                                    <div className="mt-4 space-y-4">
                                        {currentSlide.layout === 'two_col' ? (
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                {[0, 1].map((colIdx) => (
                                                    <div key={colIdx} className={`p-6 rounded-2xl border space-y-3 ${isLightSlide ? 'bg-slate-900/5 border-slate-300' : 'bg-black/25 border-white/15'}`}>
                                                        <h4 className={`text-base font-bold uppercase tracking-wider ${isLightSlide ? 'text-amber-700' : 'text-amber-400'}`}>
                                                            {currentSlide.elements?.[colIdx]?.header || (colIdx === 0 ? 'Column A' : 'Column B')}
                                                        </h4>
                                                        <p className="text-xl whitespace-pre-wrap leading-relaxed opacity-95">
                                                            {currentSlide.elements?.[colIdx]?.content || ''}
                                                        </p>
                                                    </div>
                                                ))}
                                            </div>
                                        ) : currentSlide.layout === 'formula' ? (
                                            <div className="space-y-4 text-center">
                                                <div
                                                    className={`p-8 rounded-2xl border text-3xl overflow-x-auto ${
                                                        isLightSlide ? 'bg-amber-50/90 border-amber-300 text-slate-900' : 'bg-black/30 border-amber-500/40 text-amber-200'
                                                    }`}
                                                    dangerouslySetInnerHTML={{
                                                        __html: renderKatexSafe(currentSlide.elements?.[0]?.formula || 'E = mc^2', true)
                                                    }}
                                                />
                                                {currentSlide.elements?.[1]?.content && (
                                                    <p className="text-xl opacity-90">{currentSlide.elements[1].content}</p>
                                                )}
                                            </div>
                                        ) : (
                                            (currentSlide.elements || []).map((el, i) => {
                                                if (el.type === 'shape') return null;
                                                if (el.type === 'formula') {
                                                    return (
                                                        <div
                                                            key={el.id || i}
                                                            className={`p-6 rounded-2xl border text-2xl text-center ${
                                                                isLightSlide ? 'bg-amber-50/90 border-amber-300 text-slate-900' : 'bg-black/30 border-amber-500/40 text-amber-200'
                                                            }`}
                                                            dangerouslySetInnerHTML={{ __html: renderKatexSafe(el.formula, true) }}
                                                        />
                                                    );
                                                }
                                                if (el.type === 'image' && el.src) {
                                                    return (
                                                        <div key={el.id || i} className="flex flex-col items-center gap-2">
                                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                                            <img src={el.src} alt={el.caption || 'Slide diagram'} className="max-h-72 rounded-xl object-contain bg-white/95 p-2 shadow-xl" />
                                                            {el.caption && <span className="text-sm opacity-75">{el.caption}</span>}
                                                        </div>
                                                    );
                                                }
                                                if (el.type === 'table' && Array.isArray(el.rows)) {
                                                    return (
                                                        <table key={el.id || i} className={`w-full text-lg border-collapse rounded-xl overflow-hidden ${isLightSlide ? 'bg-slate-900/5' : 'bg-black/25'}`}>
                                                            <tbody>
                                                                {el.rows.map((rowArr, rIdx) => (
                                                                    <tr key={rIdx} className={rIdx === 0 ? (isLightSlide ? 'bg-slate-900/10 font-bold' : 'bg-white/15 font-bold') : ''}>
                                                                        {rowArr.map((cell, cIdx) => (
                                                                            <td key={cIdx} className={`border px-4 py-2 ${isLightSlide ? 'border-slate-300' : 'border-white/20'}`}>{cell}</td>
                                                                        ))}
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                    );
                                                }
                                                if (el.type === 'chart' && Array.isArray(el.labels)) {
                                                    const maxVal = Math.max(1, ...(el.values || [1]).map(v => Number(v) || 0));
                                                    return (
                                                        <div key={el.id || i} className={`p-6 rounded-2xl border ${isLightSlide ? 'bg-slate-900/5 border-slate-300' : 'bg-black/25 border-white/15'}`}>
                                                            <div className={`text-lg font-bold mb-4 ${isLightSlide ? 'text-amber-700' : 'text-amber-300'}`}>{el.title}</div>
                                                            <div className={`flex items-end gap-5 h-44 border-b px-4 ${isLightSlide ? 'border-slate-300' : 'border-white/20'}`}>
                                                                {el.labels.map((lbl, bi) => {
                                                                    const v = Number(el.values?.[bi]) || 0;
                                                                    return (
                                                                        <div key={bi} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                                                                            <span className="text-sm font-mono font-bold">{v}</span>
                                                                            <div className="w-full max-w-[64px] rounded-t-lg bg-gradient-to-t from-amber-500 to-orange-400" style={{ height: `${Math.max(8, Math.round((v / maxVal) * 100))}%` }} />
                                                                            <span className="text-sm">{lbl}</span>
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>
                                                        </div>
                                                    );
                                                }
                                                const animCls = el.animation === 'fade' ? 'animate-in fade-in duration-500'
                                                    : el.animation === 'fly-up' ? 'animate-in slide-in-from-bottom-8 fade-in duration-500'
                                                        : el.animation === 'zoom' ? 'animate-in zoom-in-95 fade-in duration-500' : '';
                                                return (
                                                    <p key={el.id || i} style={{ animationDelay: `${i * 90}ms` }} className={`text-xl sm:text-2xl leading-relaxed opacity-95 whitespace-pre-wrap ${animCls}`}>
                                                        {el.content}
                                                    </p>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            </div>

                            {captionsEnabled && (
                                <div className="mx-auto mb-2 px-4 py-2 rounded-xl bg-black/75 border border-white/15 text-white text-sm text-center max-w-3xl shadow-lg">
                                    {liveCaptionText || 'Listening for live closed captions...'}
                                </div>
                            )}

                            {/* Bottom Status & Slide Navigation */}
                            <div className="flex items-center justify-between text-xs opacity-80 relative z-20">
                                <span className="text-[11px]">
                                    Arrows/Space: Next • L: Laser • C: Captions • B/. Black • W/, White • Esc: Exit
                                </span>
                                <span className={`font-mono font-bold ${isLightSlide ? 'text-amber-700' : 'text-amber-400'}`}>
                                    {(() => {
                                        const fdisp = getSlideFooterDisplay(currentSlideIndex, currentSlide);
                                        if (!fdisp) return `${currentSlideIndex + 1} / ${slides.length}`;
                                        return [fdisp.dateLabel, fdisp.footerLabel, `${currentSlideIndex + 1} / ${slides.length}`].filter(Boolean).join(' • ');
                                    })()}
                                </span>
                            </div>
                        </>
                    )}
                </div>
            )}

            {/* 5. Full-Featured Dual-Screen Presenter View Runner */}
            {isPresenterMode && (
                <div className="print:hidden fixed inset-0 z-50 bg-slate-950 text-white flex flex-col p-6 select-none animate-in fade-in duration-200">
                    {/* Top Control Bar */}
                    <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                        <div className="flex items-center gap-3">
                            <span className="font-bold text-xs tracking-wider text-amber-400 uppercase bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded">
                                Presenter View
                            </span>
                            <span className="text-xs text-slate-400 truncate max-w-sm">{title}</span>
                        </div>

                        {/* Live Stopwatch & Controls */}
                        <div className="flex items-center gap-3">
                            <div className="flex items-center gap-2 px-3 py-1 rounded-lg bg-slate-900 border border-slate-800 font-mono text-xs">
                                <Clock size={13} className="text-amber-500" />
                                <span>Elapsed: {formatTime(elapsedSeconds)}</span>
                                <button
                                    type="button"
                                    onClick={() => setTimerRunning(!timerRunning)}
                                    className="ml-2 text-slate-400 hover:text-white"
                                    title={timerRunning ? 'Pause timer' : 'Resume timer'}
                                >
                                    {timerRunning ? <Pause size={12} /> : <Play size={12} />}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setElapsedSeconds(0)}
                                    className="text-slate-400 hover:text-white"
                                    title="Reset timer"
                                >
                                    <RotateCcw size={12} />
                                </button>
                            </div>

                            <button
                                type="button"
                                onClick={() => setIsPresenterMode(false)}
                                className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-white rounded text-xs font-semibold cursor-pointer"
                            >
                                Exit Presenter View (Esc)
                            </button>
                        </div>
                    </div>

                    {/* Dual Screen Workspace */}
                    <div className="flex-1 grid grid-cols-12 gap-6 my-4 overflow-hidden">
                        {/* Left 7 cols: Current Slide Live Preview */}
                        <div className="col-span-7 flex flex-col justify-center">
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                                Current Slide ({currentSlideIndex + 1} of {slides.length}) • {aspectRatio}
                            </span>
                            <div
                                className={`w-full rounded-2xl border border-slate-700 shadow-2xl p-8 flex flex-col justify-between overflow-hidden relative ${
                                    aspectRatio === '4:3' ? 'aspect-[4/3] max-w-xl mx-auto' : 'aspect-video'
                                }`}
                                style={{
                                    backgroundColor: currentSlide.bgColor || '#0f172a',
                                    backgroundImage: currentSlide.bgGradient || 'none',
                                    color: currentSlide.textColor || '#ffffff'
                                }}
                            >
                                {(currentSlide.elements || []).map((el, idx) =>
                                    el.type === 'shape' ? (
                                        <div
                                            key={el.id || idx}
                                            className="absolute pointer-events-none z-10"
                                            style={{
                                                left: `${el.x ?? 62}%`,
                                                top: `${el.y ?? 24 + idx * 8}%`,
                                                width: `${el.width ?? 18}%`,
                                                height: `${el.height ?? 16}%`
                                            }}
                                        >
                                            {renderShapeGraphic(el)}
                                        </div>
                                    ) : null
                                )}
                                <div className="relative z-20">
                                    <h2 className="text-2xl font-bold">{currentSlide.title}</h2>
                                    {currentSlide.subtitle && (
                                        <p className="text-sm opacity-80 mt-1">{currentSlide.subtitle}</p>
                                    )}
                                </div>
                                <div className="my-auto space-y-2 relative z-20">
                                    {currentSlide.layout === 'two_col' ? (
                                        <div className="grid grid-cols-2 gap-4">
                                            {[0, 1].map((ci) => (
                                                <div key={ci} className={`p-3 rounded-lg border ${isLightSlide ? 'bg-slate-900/5 border-slate-300' : 'bg-black/25 border-white/10'}`}>
                                                    <div className={`text-[11px] font-bold uppercase mb-1 ${isLightSlide ? 'text-amber-700' : 'text-amber-400'}`}>
                                                        {currentSlide.elements?.[ci]?.header || (ci === 0 ? 'Column A' : 'Column B')}
                                                    </div>
                                                    <p className="text-xs whitespace-pre-wrap opacity-90">{currentSlide.elements?.[ci]?.content || ''}</p>
                                                </div>
                                            ))}
                                        </div>
                                    ) : currentSlide.layout === 'formula' ? (
                                        <div className="space-y-2 text-center">
                                            <div
                                                className={`p-4 rounded-xl border text-lg ${
                                                    isLightSlide ? 'bg-amber-50/90 border-amber-300 text-slate-900' : 'bg-black/30 border-amber-500/30 text-amber-200'
                                                }`}
                                                dangerouslySetInnerHTML={{ __html: renderKatexSafe(currentSlide.elements?.[0]?.formula || 'E = mc^2', true) }}
                                            />
                                            {currentSlide.elements?.[1]?.content && (
                                                <p className="text-xs opacity-85">{currentSlide.elements[1].content}</p>
                                            )}
                                        </div>
                                    ) : (
                                        (currentSlide.elements || []).map((el, idx) => {
                                            if (el.type === 'shape') return null;
                                            if (el.type === 'formula') {
                                                return (
                                                    <div
                                                        key={idx}
                                                        className={`p-2 rounded text-sm text-center ${isLightSlide ? 'bg-amber-50/90 text-slate-900' : 'bg-black/30 text-amber-200'}`}
                                                        dangerouslySetInnerHTML={{ __html: renderKatexSafe(el.formula, true) }}
                                                    />
                                                );
                                            }
                                            if (el.type === 'image' && el.src) {
                                                return (
                                                    <div key={idx} className="flex justify-center">
                                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                                        <img src={el.src} alt={el.caption || ''} className="max-h-24 rounded object-contain bg-white/95 p-1" />
                                                    </div>
                                                );
                                            }
                                            if (el.type === 'table' && Array.isArray(el.rows)) {
                                                return (
                                                    <table key={idx} className="w-full text-[11px] border-collapse">
                                                        <tbody>
                                                            {el.rows.map((r, ri) => (
                                                                <tr key={ri} className={ri === 0 ? (isLightSlide ? 'bg-slate-900/10 font-bold' : 'bg-white/15 font-bold') : ''}>
                                                                    {r.map((c, ci) => (
                                                                        <td key={ci} className={`border px-2 py-1 ${isLightSlide ? 'border-slate-300' : 'border-white/20'}`}>{c}</td>
                                                                    ))}
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                );
                                            }
                                            if (el.type === 'chart' && Array.isArray(el.labels)) {
                                                const maxVal = Math.max(1, ...(el.values || [1]).map(v => Number(v) || 0));
                                                return (
                                                    <div key={idx} className={`p-3 rounded-xl border ${isLightSlide ? 'bg-slate-900/5 border-slate-300' : 'bg-black/25 border-white/15'}`}>
                                                        <div className={`text-[11px] font-bold mb-2 ${isLightSlide ? 'text-amber-700' : 'text-amber-300'}`}>{el.title}</div>
                                                        <div className={`flex items-end gap-3 h-24 border-b px-2 ${isLightSlide ? 'border-slate-300' : 'border-white/20'}`}>
                                                            {el.labels.map((lbl, bi) => {
                                                                const v = Number(el.values?.[bi]) || 0;
                                                                return (
                                                                    <div key={bi} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                                                                        <span className="text-[10px] font-mono">{v}</span>
                                                                        <div className="w-full max-w-[36px] rounded-t bg-gradient-to-t from-amber-500 to-orange-400" style={{ height: `${Math.max(8, Math.round((v / maxVal) * 100))}%` }} />
                                                                        <span className="text-[10px] truncate max-w-full">{lbl}</span>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                );
                                            }
                                            return <p key={idx} className="text-sm opacity-90 leading-relaxed whitespace-pre-wrap">{el.content}</p>;
                                        })
                                    )}
                                </div>
                                <div className="text-[10px] opacity-60 relative z-20">Slide {currentSlideIndex + 1}</div>
                            </div>
                        </div>

                        {/* Right 5 cols: Next Slide Preview + Speaker Notes */}
                        <div className="col-span-5 flex flex-col gap-4 overflow-hidden">
                            {/* Next Slide Preview */}
                            <div className="flex flex-col">
                                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                                    Next Slide Preview
                                </span>
                                {currentSlideIndex < slides.length - 1 ? (
                                    <div
                                        className="w-full h-32 rounded-xl border border-slate-800 p-3 flex flex-col justify-between overflow-hidden shadow-inner"
                                        style={{
                                            backgroundColor: slides[currentSlideIndex + 1].bgColor || '#0f172a',
                                            backgroundImage: slides[currentSlideIndex + 1].bgGradient || 'none',
                                            color: slides[currentSlideIndex + 1].textColor || '#ffffff'
                                        }}
                                    >
                                        <h4 className="text-xs font-bold truncate">{slides[currentSlideIndex + 1].title}</h4>
                                        <p className="text-[11px] opacity-75 truncate">{slides[currentSlideIndex + 1].subtitle}</p>
                                        <span className="text-[9px] opacity-60 font-mono">Slide {currentSlideIndex + 2}</span>
                                    </div>
                                ) : (
                                    <div className="w-full h-32 rounded-xl border border-slate-800 bg-slate-900/60 flex items-center justify-center text-slate-500 text-xs italic">
                                        End of Presentation
                                    </div>
                                )}
                            </div>

                            {/* Speaker Notes */}
                            <div className="flex-1 flex flex-col rounded-xl border border-slate-800 bg-slate-900/70 p-4 overflow-hidden">
                                <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                                    <MessageSquare size={13} /> Speaker Notes
                                </span>
                                <div className="flex-1 overflow-y-auto text-sm leading-relaxed text-slate-200 font-sans">
                                    {currentSlide.notes ? (
                                        <p className="whitespace-pre-wrap">{currentSlide.notes}</p>
                                    ) : (
                                        <p className="text-slate-500 italic text-xs">No speaker notes written for this slide.</p>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Bottom Navigation Ribbon */}
                    <div className="flex items-center justify-between pt-3 border-t border-slate-800 text-xs">
                        <span className="text-slate-500">Press Left / Right Arrow, Home/End, or click below to advance (Esc exits)</span>
                        <div className="flex items-center gap-3">
                            <button
                                type="button"
                                onClick={() => setCurrentSlideIndex(prev => Math.max(0, prev - 1))}
                                disabled={currentSlideIndex === 0}
                                className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-white font-medium"
                            >
                                Previous Slide
                            </button>
                            <span className="font-mono font-bold text-amber-400">
                                {currentSlideIndex + 1} / {slides.length}
                            </span>
                            <button
                                type="button"
                                onClick={() => setCurrentSlideIndex(prev => Math.min(slides.length - 1, prev + 1))}
                                disabled={currentSlideIndex === slides.length - 1}
                                className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-30 text-white font-bold"
                            >
                                Next Slide
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Vector Shapes Library Modal */}
            {showShapeModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className={`border rounded-2xl max-w-md w-full p-5 shadow-2xl flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150 ${
                        isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}>
                        <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <h4 className="text-sm font-bold flex items-center gap-2">
                                <Shapes size={16} className="text-amber-500" />
                                <span>Vector Shapes Library</span>
                            </h4>
                            <button onClick={() => setShowShapeModal(false)} className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}>
                                <X size={16} />
                            </button>
                        </div>

                        <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                            Select a vector shape to place onto the slide canvas. Hover any shape on the slide to drag or reorder layers.
                        </p>

                        <div className="grid grid-cols-4 gap-2.5">
                            {[
                                { type: 'rectangle', label: 'Rectangle', icon: <Square size={20} /> },
                                { type: 'rounded_rect', label: 'Rounded', icon: <Square size={20} className="rounded-md" /> },
                                { type: 'circle', label: 'Circle', icon: <Circle size={20} /> },
                                { type: 'triangle', label: 'Triangle', icon: <Triangle size={20} /> },
                                { type: 'arrow', label: 'Arrow', icon: <ArrowRight size={20} /> },
                                { type: 'star', label: 'Star', icon: <Star size={20} /> },
                                { type: 'callout', label: 'Callout', icon: <MessageSquare size={20} /> },
                                { type: 'line', label: 'Divider', icon: <Minus size={20} /> }
                            ].map((sh) => (
                                <button
                                    key={sh.type}
                                    type="button"
                                    onClick={() => handleInsertShape(sh.type)}
                                    className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition hover:scale-105 ${
                                        isDark ? 'bg-slate-950 border-slate-800 hover:border-amber-500 text-slate-200' : 'bg-slate-50 border-slate-200 hover:border-amber-500 text-slate-800'
                                    }`}
                                >
                                    <div className="text-amber-500">{sh.icon}</div>
                                    <span className="text-[11px] font-semibold">{sh.label}</span>
                                </button>
                            ))}
                        </div>

                        <div className={`flex justify-end pt-2 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <button
                                type="button"
                                onClick={() => setShowShapeModal(false)}
                                className={`px-4 py-1.5 rounded-lg border text-xs font-semibold ${
                                    isDark ? 'border-slate-700 hover:bg-slate-800 text-slate-300' : 'border-slate-300 hover:bg-slate-100 text-slate-700'
                                }`}
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Image Inserter Modal */}
            {showImageModal && (
                <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className={`border rounded-2xl max-w-md w-full p-5 shadow-2xl flex flex-col gap-4 ${
                        isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}>
                        <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <h4 className="text-sm font-bold flex items-center gap-2">
                                <ImageIcon size={16} className="text-sky-500" />
                                Insert Image / Diagram
                            </h4>
                            <button onClick={() => setShowImageModal(false)} className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}><X size={16} /></button>
                        </div>
                        <div className="space-y-3">
                            <div>
                                <label className={`text-xs block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Upload Image File (PNG/JPG)</label>
                                <input
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (!f) return;
                                        const reader = new FileReader();
                                        reader.onload = (ev) => {
                                            if (ev.target?.result) setImageUrlInput(String(ev.target.result));
                                        };
                                        reader.readAsDataURL(f);
                                    }}
                                    className="w-full text-xs"
                                />
                            </div>
                            <div>
                                <label className={`text-xs block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Or Image URL / Data URI</label>
                                <input
                                    type="text"
                                    value={imageUrlInput}
                                    onChange={(e) => setImageUrlInput(e.target.value)}
                                    placeholder="https://... or data:image/..."
                                    className={`w-full border rounded-xl p-2 text-xs ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`}
                                />
                            </div>
                            <div>
                                <label className={`text-xs block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Caption (Optional)</label>
                                <input
                                    type="text"
                                    value={imageCaptionInput}
                                    onChange={(e) => setImageCaptionInput(e.target.value)}
                                    placeholder="Figure 1: Circuit Schematic"
                                    className={`w-full border rounded-xl p-2 text-xs ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`}
                                />
                            </div>
                        </div>
                        <div className={`flex justify-end gap-2 pt-2 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <button type="button" onClick={() => setShowImageModal(false)} className={`px-3 py-1.5 text-xs ${isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900'}`}>Cancel</button>
                            <button type="button" onClick={() => handleInsertImageElement()} disabled={!imageUrlInput} className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold">Insert Image</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Table Inserter Modal */}
            {showTableModal && (
                <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className={`border rounded-2xl max-w-sm w-full p-5 shadow-2xl flex flex-col gap-4 ${
                        isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}>
                        <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <h4 className="text-sm font-bold flex items-center gap-2"><Table size={16} className="text-emerald-500" /> Insert Slide Table</h4>
                            <button onClick={() => setShowTableModal(false)} className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}><X size={16} /></button>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className={`text-xs block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Rows</label>
                                <input type="number" min="1" max="10" value={tableRowsInput} onChange={(e) => setTableRowsInput(e.target.value)} className={`w-full border rounded-lg p-2 text-xs ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`} />
                            </div>
                            <div>
                                <label className={`text-xs block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Columns</label>
                                <input type="number" min="1" max="8" value={tableColsInput} onChange={(e) => setTableColsInput(e.target.value)} className={`w-full border rounded-lg p-2 text-xs ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`} />
                            </div>
                        </div>
                        <div className={`flex justify-end gap-2 pt-2 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <button type="button" onClick={() => setShowTableModal(false)} className={`px-3 py-1.5 text-xs ${isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900'}`}>Cancel</button>
                            <button type="button" onClick={handleInsertTableElement} className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold">Insert Table</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Chart Inserter Modal */}
            {showChartModal && (
                <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className={`border rounded-2xl max-w-md w-full p-5 shadow-2xl flex flex-col gap-4 ${
                        isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}>
                        <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <h4 className="text-sm font-bold flex items-center gap-2"><BarChart3 size={16} className="text-indigo-400" /> Insert Data Chart</h4>
                            <button onClick={() => setShowChartModal(false)} className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}><X size={16} /></button>
                        </div>
                        <div className="space-y-3">
                            <div>
                                <label className={`text-xs block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Chart Title</label>
                                <input type="text" value={chartTitleInput} onChange={(e) => setChartTitleInput(e.target.value)} className={`w-full border rounded-xl p-2 text-xs ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`} />
                            </div>
                            <div>
                                <label className={`text-xs block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Category Labels (comma-separated)</label>
                                <input type="text" value={chartLabelsInput} onChange={(e) => setChartLabelsInput(e.target.value)} className={`w-full border rounded-xl p-2 text-xs ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`} />
                            </div>
                            <div>
                                <label className={`text-xs block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Values (comma-separated numbers)</label>
                                <input type="text" value={chartValuesInput} onChange={(e) => setChartValuesInput(e.target.value)} className={`w-full border rounded-xl p-2 text-xs ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`} />
                            </div>
                        </div>
                        <div className={`flex justify-end gap-2 pt-2 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <button type="button" onClick={() => setShowChartModal(false)} className={`px-3 py-1.5 text-xs ${isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900'}`}>Cancel</button>
                            <button type="button" onClick={handleInsertChartElement} className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold">Insert Chart</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Saved Signatures Modal */}
            {showSignatureModal && (
                <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className={`border rounded-2xl max-w-lg w-full p-5 shadow-2xl flex flex-col gap-4 ${
                        isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}>
                        <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <h4 className="text-sm font-bold flex items-center gap-2"><PenTool size={16} className="text-amber-500" /> Official Signature Stamps</h4>
                            <button onClick={() => setShowSignatureModal(false)} className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}><X size={16} /></button>
                        </div>
                        {signaturesLoading ? (
                            <div className={`p-6 text-center text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Loading signatures...</div>
                        ) : savedSignatures.length === 0 ? (
                            <div className={`p-6 text-center text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>No saved signatures found.</div>
                        ) : (
                            <div className="grid grid-cols-2 gap-3 max-h-60 overflow-y-auto">
                                {savedSignatures.map((sig) => (
                                    <button
                                        key={sig.id}
                                        type="button"
                                        onClick={() => {
                                            handleInsertImageElement(sig.dataUrl || sig.url, sig.name);
                                            setShowSignatureModal(false);
                                        }}
                                        className={`p-3 rounded-xl border text-left flex flex-col gap-2 hover:border-amber-500 ${isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'}`}
                                    >
                                        <div className="h-14 bg-white rounded-lg p-1.5 flex items-center justify-center overflow-hidden">
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img src={sig.dataUrl || sig.url} alt={sig.name} className="max-h-11 object-contain" />
                                        </div>
                                        <span className="text-xs font-semibold truncate">{sig.name}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* AI Slide Deck Generator Modal */}
            {showCopilotModal && (
                <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className={`border rounded-2xl max-w-xl w-full p-5 shadow-2xl flex flex-col gap-4 ${
                        isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}>
                        <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <h4 className="text-sm font-bold flex items-center gap-2"><Wand2 size={16} className="text-violet-500" /> OfficeIntel • Slide Deck &amp; Quiz Generator</h4>
                            <button onClick={() => setShowCopilotModal(false)} className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}><X size={16} /></button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className={`text-xs block mb-1 font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Deck Style</label>
                                <select value={copilotMode} onChange={(e) => setCopilotMode(e.target.value)} className={`w-full border rounded-xl p-2 text-xs ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`}>
                                    <option value="lecture_deck">Teaching Lecture Deck</option>
                                    <option value="quiz_slides">Classroom MCQ Quiz Slides</option>
                                    <option value="project_defense">Project / Lab Defense Deck</option>
                                    <option value="improve_slide">Generate Concept Breakdown</option>
                                </select>
                            </div>
                            <div>
                                <label className={`text-xs block mb-1 font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Target Class</label>
                                <select value={copilotClassId} onChange={(e) => setCopilotClassId(e.target.value)} className={`w-full border rounded-xl p-2 text-xs ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`}>
                                    <option value="">General Class</option>
                                    {(schoolContext?.classes || []).map((c) => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                </select>
                            </div>
                        </div>
                        <div>
                            <label className={`text-xs block mb-1 font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Topic / Instructions</label>
                            <textarea
                                rows={3}
                                value={copilotPrompt}
                                onChange={(e) => setCopilotPrompt(e.target.value)}
                                placeholder="e.g., Create a 5-slide lecture deck with a KaTeX formula slide and 2 quiz questions on Electromagnetic Induction..."
                                className={`w-full border rounded-xl p-2.5 text-xs ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`}
                            />
                        </div>
                        {copilotPreview?.slides && (
                            <div className={`p-3 rounded-xl border text-xs space-y-1 max-h-40 overflow-y-auto ${
                                isDark ? 'border-violet-500/30 bg-violet-950/20 text-slate-300' : 'border-violet-200 bg-violet-50 text-slate-800'
                            }`}>
                                <div className={`font-bold ${isDark ? 'text-violet-300' : 'text-violet-700'}`}>{copilotPreview.title} ({copilotPreview.slides.length} slides)</div>
                                {copilotPreview.slides.map((sl, si) => (
                                    <div key={si} className="text-[11px]">• Slide {si + 1}: {sl.title} ({sl.layout})</div>
                                ))}
                            </div>
                        )}
                        <div className={`flex flex-wrap justify-end gap-2 pt-3 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <button type="button" onClick={() => setShowCopilotModal(false)} className={`px-3 py-1.5 text-xs ${isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900'}`}>Cancel</button>
                            <button type="button" onClick={handleGenerateCopilotDeck} disabled={copilotLoading} className="px-4 py-2 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5">
                                {copilotLoading ? <RefreshCw size={13} className="animate-spin" /> : <Sparkles size={13} />}
                                {copilotLoading ? 'Generating...' : 'Generate Deck'}
                            </button>
                            {copilotPreview?.slides?.length > 0 && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            pushUndoSnapshot(slides);
                                            const appended = [...slides, ...copilotPreview.slides.map(canonicalizeSlide)];
                                            setSlides(appended);
                                            setShowCopilotModal(false);
                                            triggerAutoSave(appended);
                                            toast.success(`Appended ${copilotPreview.slides.length} AI slides!`);
                                        }}
                                        className="px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold"
                                    >
                                        Append Slides
                                    </button>
                                    <button
                                        type="button"
                                        onClick={async () => {
                                            await createFreshDeck(copilotPreview.title || 'AI Lecture Deck', copilotPreview.slides);
                                            setShowCopilotModal(false);
                                            toast.success('Created new AI presentation!');
                                        }}
                                        className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold"
                                    >
                                        Replace Deck
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Unified Office Share & Permissions Modal */}
            <OfficeShareModal
                isOpen={showShareModal}
                onClose={() => setShowShareModal(false)}
                appType="slides"
                title={title}
                isDark={isDark}
                schoolContext={schoolContext}
                docId={docId}
                mediaDocId={mediaDocId}
                ensureSaved={() => ensurePresentationSaved({ saveToMedia: false })}
                getShareContent={() => buildDeckPayload().content}
                onSaveToCloudVault={handleSaveToOfficeMediaFiles}
            />

            {/* PowerPoint Headers & Footers Modal */}
            <OfficeHeaderFooterModal
                isOpen={showHeaderFooterModal}
                onClose={() => setShowHeaderFooterModal(false)}
                mode="slides"
                value={headerFooter}
                onChange={(next) => setHeaderFooter(normalizeHeaderFooterConfig('slides', next))}
                onApply={({ applyScope, value }) => {
                    const norm = normalizeHeaderFooterConfig('slides', value);
                    setHeaderFooter(norm);
                    if (applyScope === 'slide') {
                        updateCurrentSlide({
                            hidden: false,
                            slideFooterOverride: norm.slides
                        }, true);
                    } else {
                        triggerAutoSave();
                    }
                    setShowHeaderFooterModal(false);
                    toast.success('Updated slide header & footer settings');
                }}
                isDark={isDark}
                schoolName={schoolContext?.school?.name || ''}
                docTitle={title}
                authorName={user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : ''}
            />

            {/* Print Preview & Handout Settings Dialog */}
            <OfficePrintPreviewDialog
                isOpen={showPrintPreview}
                onClose={() => setShowPrintPreview(false)}
                appType="slides"
                title={title}
                isDark={isDark}
                printSettings={printSettings}
                onChangePrintSettings={setPrintSettings}
                headerFooter={headerFooter}
                onOpenHeaderFooter={() => { setShowPrintPreview(false); setShowHeaderFooterModal(true); }}
                onPrint={() => {
                    setShowPrintPreview(false);
                    setTimeout(() => window.print(), 120);
                }}
                onExportPdf={(effectiveSettings) => handleExport('pdf', effectiveSettings)}
                exportingPdf={exportingPdf}
                schoolName={schoolContext?.school?.name || ''}
                authorName={user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : ''}
                slides={slides}
                activeSlideIndex={currentSlideIndex}
                aspectRatio={aspectRatio}
            />

            {/* Keyboard Shortcuts Reference Modal */}
            {showShortcutsModal && (
                <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className={`border rounded-2xl max-w-lg w-full p-5 shadow-2xl flex flex-col gap-3 ${
                        isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}>
                        <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <h4 className="text-sm font-bold flex items-center gap-2">
                                <Keyboard size={16} className="text-amber-500" />
                                LabSlides Keyboard Shortcuts
                            </h4>
                            <button onClick={() => setShowShortcutsModal(false)} className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}>
                                <X size={16} />
                            </button>
                        </div>
                        <div className="max-h-80 overflow-y-auto divide-y divide-slate-500/15 text-xs">
                            {SLIDES_SHORTCUT_CATALOG.map((item) => (
                                <div key={`${item.group}_${item.keys}`} className="py-2 flex items-center justify-between gap-3">
                                    <div>
                                        <span className={`text-[10px] font-bold uppercase mr-2 ${isDark ? 'text-amber-400' : 'text-amber-600'}`}>{item.group}</span>
                                        <span>{item.desc}</span>
                                    </div>
                                    <kbd className={`px-2 py-0.5 rounded border font-mono text-[11px] shrink-0 ${
                                        isDark ? 'bg-slate-950 border-slate-700 text-slate-200' : 'bg-slate-100 border-slate-300 text-slate-800'
                                    }`}>
                                        {item.keys}
                                    </kbd>
                                </div>
                            ))}
                        </div>
                        <div className="flex justify-end pt-2 border-t border-slate-500/20">
                            <button
                                type="button"
                                onClick={() => setShowShortcutsModal(false)}
                                className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Slide Background & Gradients Modal */}
            {showBgModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className={`border rounded-2xl max-w-md w-full p-5 shadow-2xl flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150 ${
                        isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}>
                        <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <h4 className="text-sm font-bold flex items-center gap-2">
                                <Palette size={16} className="text-amber-500" />
                                <span>Slide Background &amp; Gradients</span>
                            </h4>
                            <button onClick={() => setShowBgModal(false)} className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}>
                                <X size={16} />
                            </button>
                        </div>

                        <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                            Select a rich background gradient or solid tone for your presentation slides.
                        </p>

                        <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                            {BG_PRESETS.map((preset) => (
                                <button
                                    key={preset.name}
                                    type="button"
                                    onClick={() => handleApplyBackground(preset, false)}
                                    className="p-3 rounded-xl border border-slate-700/60 flex items-center gap-3 transition hover:scale-[1.02] text-left"
                                    style={{
                                        backgroundColor: preset.style.bg,
                                        backgroundImage: preset.style.gradient || 'none'
                                    }}
                                >
                                    <div className="w-6 h-6 rounded-full border border-white/40 shadow-xs" style={{ backgroundColor: preset.style.bg }} />
                                    <span className="text-xs font-bold" style={{ color: preset.style.text }}>
                                        {preset.name}
                                    </span>
                                </button>
                            ))}
                        </div>

                        <div className={`flex items-center justify-between pt-2 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <button
                                type="button"
                                onClick={() => handleApplyBackground(BG_PRESETS[0], true)}
                                className="text-[11px] text-amber-500 hover:underline"
                            >
                                Apply Default to All Slides
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowBgModal(false)}
                                className={`px-4 py-1.5 rounded-lg border text-xs font-semibold ${
                                    isDark ? 'border-slate-700 hover:bg-slate-800 text-slate-300' : 'border-slate-300 hover:bg-slate-100 text-slate-700'
                                }`}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* Visual Thumbnail Picture Preview Badge on Every Addition */}
            {additionBadge && (
                <div className={`print:hidden fixed bottom-12 right-6 z-50 flex items-center gap-3 p-3 rounded-2xl border shadow-2xl animate-in slide-in-from-bottom duration-300 max-w-sm ${
                    isDark ? 'bg-slate-900 border-amber-500/50 text-white shadow-amber-950/40' : 'bg-white border-amber-400 text-slate-900 shadow-slate-300/80'
                }`}>
                    {/* Visual 16:9 Graphic Thumbnail Preview */}
                    <div className="w-14 h-9 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 p-1 flex items-center justify-center shrink-0 shadow-sm text-white overflow-hidden border border-white/20">
                        <div className="flex flex-col gap-0.5 w-full h-full justify-center px-1">
                            <div className="w-6 h-1 bg-white rounded-full" />
                            <div className="w-8 h-0.5 bg-white/70 rounded-full" />
                            <div className="w-4 h-0.5 bg-white/50 rounded-full" />
                        </div>
                    </div>

                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 leading-none">
                            <span className="text-[10px] font-bold text-amber-500 uppercase tracking-wider">New Addition</span>
                            <span className="text-[9px] text-slate-400">• Just now</span>
                        </div>
                        <h4 className="font-bold text-xs truncate mt-0.5">{additionBadge.title}</h4>
                        <p className={`text-[11px] truncate leading-tight mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>{additionBadge.subtitle}</p>
                    </div>

                    <button
                        type="button"
                        onClick={() => setAdditionBadge(null)}
                        className={`p-1 rounded-lg hover:bg-slate-500/20 shrink-0 ${isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}`}
                    >
                        <X size={14} />
                    </button>
                </div>
            )}

            {/* Offscreen Container for Multi-Slide PNG ZIP Capture via html2canvas */}
            {isExportingImages && (
                <div
                    ref={exportCaptureContainerRef}
                    className="fixed -left-[25000px] top-0 pointer-events-none flex flex-col gap-4"
                    style={{ width: aspectRatio === '4:3' ? '960px' : '1280px' }}
                >
                    {slides.map((sl, sIdx) => {
                        const lightSl = isLightHexColor(sl.bgColor);
                        return (
                            <div
                                key={sl.id || sIdx}
                                data-export-slide-node="true"
                                style={{
                                    width: aspectRatio === '4:3' ? '960px' : '1280px',
                                    height: '720px',
                                    backgroundColor: sl.bgColor || '#0f172a',
                                    backgroundImage: sl.bgGradient || 'none',
                                    color: sl.textColor || '#ffffff'
                                }}
                                className="relative p-14 flex flex-col justify-between overflow-hidden"
                            >
                                <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600" />
                                {(sl.elements || []).map((el, i) => el.type === 'shape' ? (
                                    <div
                                        key={el.id || i}
                                        className="absolute"
                                        style={{ left: `${el.x ?? 62}%`, top: `${el.y ?? 24 + i * 8}%`, width: `${el.width ?? 18}%`, height: `${el.height ?? 16}%` }}
                                    >
                                        {renderShapeGraphic(el)}
                                    </div>
                                ) : null)}
                                <div className="relative z-10">
                                    <h1 className="text-4xl font-extrabold">{sl.title}</h1>
                                    {sl.subtitle && <p className={`text-xl mt-2 ${lightSl ? 'text-amber-700' : 'text-amber-300'}`}>{sl.subtitle}</p>}
                                </div>
                                <div className="my-auto space-y-3 relative z-10">
                                    {(sl.elements || []).filter(e => e.type !== 'shape').map((el, idx) => {
                                        if (el.type === 'column') {
                                            return (
                                                <div key={idx} className={`p-4 rounded-xl border ${lightSl ? 'bg-slate-900/5 border-slate-300' : 'bg-black/25 border-white/15'}`}>
                                                    <div className="text-sm font-bold mb-1">{el.header}</div>
                                                    <div className="text-base whitespace-pre-wrap">{el.content}</div>
                                                </div>
                                            );
                                        }
                                        if (el.type === 'formula') {
                                            return (
                                                <div
                                                    key={idx}
                                                    className={`p-4 rounded-xl text-2xl text-center border ${lightSl ? 'bg-amber-50 border-amber-300 text-slate-900' : 'bg-black/30 border-amber-500/30 text-amber-200'}`}
                                                    dangerouslySetInnerHTML={{ __html: renderKatexSafe(el.formula, true) }}
                                                />
                                            );
                                        }
                                        if (el.type === 'image' && el.src) {
                                            // eslint-disable-next-line @next/next/no-img-element
                                            return <img key={idx} src={el.src} alt={el.caption || ''} className="max-h-64 mx-auto rounded-lg object-contain bg-white p-1" />;
                                        }
                                        return <p key={idx} className="text-xl whitespace-pre-wrap">{el.content}</p>;
                                    })}
                                </div>
                                <div className="text-xs opacity-75 flex justify-between relative z-10 border-t border-white/15 pt-2">
                                    <span>{headerFooter?.slides?.footerText || title}</span>
                                    <span>Slide {sIdx + 1} / {slides.length}</span>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Printable Slides / Handouts (2, 4, 6-up) / Notes Pages Layer */}
            {(() => {
                const rawIndices = printSettings.scope === 'current'
                    ? [currentSlideIndex]
                    : printSettings.scope === 'custom'
                        ? parsePageRange(printSettings.customRange, slides.length).map(n => n - 1)
                        : slides.map((_, idx) => idx);
                const printableSlides = rawIndices
                    .map(idx => ({ slide: slides[idx], idx }))
                    .filter(item => item.slide && (printSettings.includeHiddenSlides || !item.slide.hidden));
                const layoutMode = printSettings.slidesLayout || 'full';
                const handCfg = headerFooter?.notesAndHandouts || {};
                const ctxMeta = {
                    title,
                    schoolName: schoolContext?.school?.name || 'School',
                    authorName: user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : 'Educator'
                };
                const handHeader = resolveHeaderFooterToken(handCfg.headerText || title, ctxMeta);
                const handFooter = resolveHeaderFooterToken(handCfg.footerText || '', ctxMeta);
                const perPage = layoutMode === 'handouts-2' ? 2 : layoutMode === 'handouts-4' ? 4 : layoutMode === 'handouts-6' ? 6 : 1;

                if (layoutMode === 'full' || layoutMode === 'notes') {
                    return (
                        <div className="hidden print:block office-slides-print-root">
                            {printableSlides.map(({ slide: sl, idx }, pIdx) => {
                                const lightSl = printSettings.pureBlackWhite || isLightHexColor(sl.bgColor);
                                return (
                                    <div
                                        key={sl.id || idx}
                                        className="office-print-slide-page p-6 flex flex-col justify-between bg-white text-slate-900"
                                        style={{ breakAfter: pIdx < printableSlides.length - 1 ? 'page' : 'auto' }}
                                    >
                                        {handCfg.showHeader && handHeader && (
                                            <div className="text-[10px] text-slate-500 flex justify-between border-b border-slate-200 pb-1 mb-2">
                                                <span>{handHeader}</span>
                                                <span>{handCfg.showDateTime ? (handCfg.dateText || formatDateLocale(new Date())) : ''}</span>
                                            </div>
                                        )}
                                        <div
                                            className={`flex-1 rounded-xl p-8 flex flex-col justify-between relative overflow-hidden ${
                                                printSettings.frameSlides !== false ? 'border border-slate-400' : ''
                                            }`}
                                            style={{
                                                backgroundColor: printSettings.pureBlackWhite ? '#ffffff' : (sl.bgColor || '#0f172a'),
                                                backgroundImage: printSettings.pureBlackWhite ? 'none' : (sl.bgGradient || 'none'),
                                                color: printSettings.pureBlackWhite ? '#0f172a' : (sl.textColor || '#ffffff')
                                            }}
                                        >
                                            <div>
                                                <h1 className="text-2xl font-bold">{sl.title}</h1>
                                                {sl.subtitle && <p className={`text-sm mt-1 ${lightSl ? 'text-slate-600' : 'text-amber-300'}`}>{sl.subtitle}</p>}
                                            </div>
                                            <div className="my-4 space-y-2">
                                                {(sl.elements || []).map((el, ei) => {
                                                    if (el.type === 'shape') return null;
                                                    if (el.type === 'column') {
                                                        return <div key={ei} className="text-xs"><strong>{el.header}:</strong> {el.content}</div>;
                                                    }
                                                    if (el.type === 'formula') {
                                                        return <div key={ei} className="p-2 rounded border border-slate-300 font-mono text-sm text-center">{el.formula}</div>;
                                                    }
                                                    if (el.type === 'image' && el.src) {
                                                        // eslint-disable-next-line @next/next/no-img-element
                                                        return <img key={ei} src={el.src} alt={el.caption || ''} className="max-h-40 object-contain mx-auto" />;
                                                    }
                                                    if (el.type === 'table' && Array.isArray(el.rows)) {
                                                        return (
                                                            <table key={ei} className="w-full text-xs border-collapse border border-slate-400">
                                                                <tbody>
                                                                    {el.rows.map((r, ri) => (
                                                                        <tr key={ri}>
                                                                            {r.map((c, ci) => <td key={ci} className="border border-slate-400 px-2 py-1">{c}</td>)}
                                                                        </tr>
                                                                    ))}
                                                                </tbody>
                                                            </table>
                                                        );
                                                    }
                                                    return <p key={ei} className="text-sm whitespace-pre-wrap">{el.content}</p>;
                                                })}
                                            </div>
                                            <div className="text-[10px] opacity-75 flex justify-between border-t border-current/20 pt-2">
                                                <span>{headerFooter?.slides?.footerText || title}</span>
                                                <span>Slide {idx + 1}</span>
                                            </div>
                                        </div>
                                        {layoutMode === 'notes' && (
                                            <div className="mt-4 p-3 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 text-xs min-h-[120px]">
                                                <div className="font-bold uppercase tracking-wider text-[10px] text-slate-500 mb-1">Speaker Notes — Slide {idx + 1}</div>
                                                <p className="whitespace-pre-wrap">{sl.notes || 'No notes.'}</p>
                                            </div>
                                        )}
                                        {handCfg.showFooter && (
                                            <div className="text-[10px] text-slate-500 flex justify-between border-t border-slate-200 pt-1 mt-2">
                                                <span>{handFooter}</span>
                                                <span>{handCfg.showPageNumber !== false ? `Page ${pIdx + 1}` : ''}</span>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    );
                }

                // Handouts chunking (2, 4, or 6 slides per sheet)
                const pages = [];
                for (let i = 0; i < printableSlides.length; i += perPage) {
                    pages.push(printableSlides.slice(i, i + perPage));
                }
                return (
                    <div className="hidden print:block office-slides-print-root">
                        {pages.map((chunk, pIdx) => (
                            <div
                                key={pIdx}
                                className="office-print-slide-page p-6 flex flex-col justify-between bg-white text-slate-900"
                                style={{ breakAfter: pIdx < pages.length - 1 ? 'page' : 'auto' }}
                            >
                                {handCfg.showHeader && (
                                    <div className="text-[10px] text-slate-500 flex justify-between border-b border-slate-300 pb-1 mb-3">
                                        <span>{handHeader}</span>
                                        <span>{handCfg.showDateTime ? (handCfg.dateText || formatDateLocale(new Date())) : ''}</span>
                                    </div>
                                )}
                                <div className={`grid gap-4 flex-1 ${perPage === 2 ? 'grid-cols-1' : 'grid-cols-2'}`}>
                                    {chunk.map(({ slide: sl, idx }) => (
                                        <div
                                            key={sl.id || idx}
                                            className={`rounded-lg p-4 flex flex-col justify-between overflow-hidden ${
                                                printSettings.frameSlides !== false ? 'border border-slate-400' : ''
                                            }`}
                                            style={{
                                                backgroundColor: printSettings.pureBlackWhite ? '#ffffff' : (sl.bgColor || '#0f172a'),
                                                backgroundImage: printSettings.pureBlackWhite ? 'none' : (sl.bgGradient || 'none'),
                                                color: printSettings.pureBlackWhite ? '#0f172a' : (sl.textColor || '#ffffff')
                                            }}
                                        >
                                            <div>
                                                <div className="text-sm font-bold truncate">{sl.title}</div>
                                                {sl.subtitle && <div className="text-[11px] opacity-80 truncate">{sl.subtitle}</div>}
                                            </div>
                                            <div className="space-y-1 my-2 text-[10px] overflow-hidden">
                                                {(sl.elements || []).filter(e => e.type === 'text' || e.type === 'column').slice(0, 4).map((el, ei) => (
                                                    <div key={ei} className="line-clamp-2">{el.header ? `${el.header}: ${el.content}` : el.content}</div>
                                                ))}
                                            </div>
                                            <div className="text-[9px] opacity-70 flex justify-between">
                                                <span>{sl.layout}</span>
                                                <span>Slide {idx + 1}</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                {handCfg.showFooter && (
                                    <div className="text-[10px] text-slate-500 flex justify-between border-t border-slate-300 pt-1 mt-3">
                                        <span>{handFooter}</span>
                                        <span>{handCfg.showPageNumber !== false ? `Page ${pIdx + 1} of ${pages.length}` : ''}</span>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                );
            })()}

            {/* Blur Breathing Loader on Initial Load */}
            {isInitialLoading && (
                <OfficeAppBlurLoader
                    appType="slides"
                    message="Initializing LabSlides..."
                    subMessage="Loading widescreen 16:9 stage, presentation layouts, and KaTeX rendering"
                />
            )}

            {/* Welcome Launchpad Screen */}
            <OfficeAppWelcomeHub
                isOpen={showWelcomeHub}
                onClose={() => setShowWelcomeHub(false)}
                appName="slides"
                onSelectBlank={() => {
                    createFreshDeck('Untitled Presentation', [
                        {
                            id: `slide_${Date.now()}`,
                            layout: 'title',
                            title: 'Untitled Presentation',
                            subtitle: 'Click to add presenter name or subtitle',
                            bgColor: '#0f172a',
                            textColor: '#f8fafc',
                            notes: '',
                            elements: [{ id: `el_${Date.now()}`, type: 'text', content: 'Slide notes or key message' }]
                        }
                    ]);
                }}
                onSelectTemplate={(tmplId) => {
                    const built = buildWelcomeTemplateDeck(tmplId, schoolContext?.school?.name || 'Academic Institution');
                    createFreshDeck(built.title, built.slides);
                }}
                onOpenFile={() => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.accept = '.pptx,.ppt,.json';
                    input.onchange = (e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                            handleNativePptxUpload(file);
                        }
                    };
                    input.click();
                }}
                onOpenOfficeMedia={() => {
                    setShowWelcomeHub(false);
                    router.push('/documents');
                }}
            />

            {/* Deck-Wide Find & Replace Modal */}
            {showFindReplace && (
                <div className="fixed inset-0 z-[130] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setShowFindReplace(false)}>
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className={`w-full max-w-md rounded-2xl border shadow-2xl p-5 space-y-3.5 text-xs ${
                            isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
                        }`}
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="font-bold text-sm flex items-center gap-2">
                                <Search size={15} className="text-amber-500" />
                                Find &amp; Replace Across All Slides
                            </h3>
                            <button type="button" onClick={() => setShowFindReplace(false)}><X size={15} /></button>
                        </div>
                        <input
                            type="text"
                            autoFocus
                            value={deckFindQuery}
                            onChange={(e) => setDeckFindQuery(e.target.value)}
                            placeholder="Find text in titles, notes, or slide elements..."
                            className={`w-full px-3 py-2 rounded-lg border text-xs ${
                                isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                            }`}
                        />
                        <input
                            type="text"
                            value={deckReplaceQuery}
                            onChange={(e) => setDeckReplaceQuery(e.target.value)}
                            placeholder="Replace with..."
                            className={`w-full px-3 py-2 rounded-lg border text-xs ${
                                isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                            }`}
                        />
                        <div className="flex justify-end gap-2 pt-1">
                            <button
                                type="button"
                                onClick={handleDeckFindNext}
                                className={`px-3 py-1.5 rounded-lg font-semibold ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-200 hover:bg-slate-300'}`}
                            >
                                Find Next
                            </button>
                            <button
                                type="button"
                                onClick={handleDeckReplaceAll}
                                className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold"
                            >
                                Replace All Across Deck
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Version History Drawer */}
            <VersionHistoryDrawer
                isOpen={showHistory}
                onClose={() => setShowHistory(false)}
                docId={docId}
                docTitle={title}
                onRestore={(snapshot) => {
                    if (Array.isArray(snapshot?.slides) && snapshot.slides.length > 0) {
                        pushUndoSnapshot(slides);
                        setSlides(snapshot.slides.map(canonicalizeSlide));
                        setCurrentSlideIndex(0);
                        triggerAutoSave(snapshot.slides);
                        toast.success('Presentation restored from revision');
                    }
                }}
            />

            <OfficeSaveAsModal
                isOpen={showSaveAsModal}
                isDark={isDark}
                appType="slides"
                currentTitle={title || 'Untitled Presentation'}
                hasDocId={Boolean(docId)}
                isAuthenticated={isAuthenticated}
                downloadFormats={SLIDES_SAVE_AS_FORMATS}
                onSaveCloudCopy={async ({ title: copyTitle }) => {
                    const payload = buildDeckPayload(slides, copyTitle);
                    const res = await api.post('/office/documents', payload);
                    if (res.data?.success && res.data.data?.id) {
                        const saved = res.data.data;
                        setDocId(saved.id);
                        setMediaDocId(null);
                        setTitle(saved.title || copyTitle);
                        setIsDirty(false);
                        setSaveStatus('saved');
                        setLastSavedTime(new Date());
                        if (typeof window !== 'undefined') {
                            const url = new URL(window.location.href);
                            url.searchParams.set('id', saved.id);
                            window.history.replaceState(null, '', url.toString());
                        }
                        toast.success(`Saved copy "${copyTitle}" to Cloud!`);
                    }
                }}
                onSaveToFolder={async ({ title: copyTitle, subfolderName, folderId }) => {
                    const payload = buildDeckPayload(slides, copyTitle);
                    await api.post('/office/documents/save-to-media-files', {
                        docType: 'presentation',
                        format: 'pptx',
                        title: copyTitle,
                        content: payload.content,
                        subfolderName,
                        folderId,
                        createCopy: true
                    });
                    toast.success(`Saved "${copyTitle}.pptx" copy to "${subfolderName}"!`);
                }}
                onDownloadCopy={({ format }) => {
                    handleExport(format || 'pptx');
                }}
                onClose={() => setShowSaveAsModal(false)}
            />

            <OfficeCommandPaletteModal
                isOpen={showCommandPalette}
                isDark={isDark}
                appTitle="LabSlides"
                commands={slidesPaletteCommands}
                onClose={() => setShowCommandPalette(false)}
            />
        </div>
    );
}
