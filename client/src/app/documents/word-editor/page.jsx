'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
    ArrowLeft,
    Download,
    FileText,
    Bold,
    Italic,
    Underline,
    Strikethrough,
    AlignLeft,
    AlignCenter,
    AlignRight,
    AlignJustify,
    List,
    ListOrdered,
    Table as TableIcon,
    Sigma,
    Image as ImageIcon,
    Undo2,
    Redo2,
    Heading1,
    Heading2,
    Heading3,
    Check,
    Cloud,
    CloudOff,
    RefreshCw,
    Clock,
    FileCode,
    Sparkles,
    Trash2,
    Plus,
    X,
    Maximize2,
    Minimize2,
    Printer,
    History,
    HardDrive,
    FileSpreadsheet,
    Presentation,
    Layers,
    Film,
    BookOpen,
    Columns,
    Split,
    MessageSquare,
    Scissors,
    ListTree,
    SlidersHorizontal,
    CornerDownLeft,
    FilePlus,
    Rows,
    LayoutGrid,
    ChevronDown,
    Wand2,
    Users,
    PenTool,
    Share2,
    Subscript,
    Superscript,
    RemoveFormatting,
    Highlighter,
    Link2,
    Search,
    LayoutTemplate,
    Moon,
    Sun,
    Keyboard,
    Upload,
    Indent,
    Outdent,
    Paintbrush,
    Mic,
    MicOff,
    Volume2,
    VolumeX,
    Droplets,
    Eye,
    ShieldCheck,
    Copy,
    Pencil
} from 'lucide-react';
import toast from 'react-hot-toast';
import DOMPurify from 'dompurify';
import api from '@/lib/api';
import katex from 'katex';
import 'katex/dist/katex.min.css';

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
import { SUPPORTED_LANGUAGES } from '@/lib/i18n';
import { formatTime } from '@/lib/dateUtils';
import { useThemeStore, useAuthStore, useLanguageStore } from '@/lib/store';
import {
    createDefaultPrintSettings,
    normalizeHeaderFooterConfig,
    resolvePageHeaderFooterBands,
    escapeRegExp
} from '@/lib/officePrintShareUtils';

const WORD_SAVE_AS_FORMATS = [
    { id: 'docx', label: 'Microsoft Word (.docx)' },
    { id: 'pdf', label: 'Portable Document (.pdf)' },
    { id: 'md', label: 'Markdown (.md)' },
    { id: 'html', label: 'Web Page (.html)' },
    { id: 'txt', label: 'Plain Text (.txt)' }
];

function sanitizeWordHtml(rawHtml = '') {
    if (typeof window === 'undefined') return String(rawHtml || '');
    return DOMPurify.sanitize(String(rawHtml || ''), {
        ADD_TAGS: ['math', 'annotation', 'semantics', 'mrow', 'mi', 'mo', 'mn', 'msup', 'msub', 'mfrac', 'mtext', 'figure', 'figcaption', 'ins', 'del'],
        ADD_ATTR: ['style', 'border', 'contenteditable', 'data-katex-tex', 'data-sug-id', 'class', 'xmlns', 'aria-hidden', 'target', 'rel']
    });
}

const WORD_SHORTCUT_CATALOG = [
    {
        category: 'File & Review',
        items: [
            ['Ctrl/Cmd + S', 'Sync immediately to Cloud & Offline storage'],
            ['Ctrl/Cmd + P', 'Open Print Preview & Settings'],
            ['Ctrl/Cmd + F / H', 'Open Find & Replace'],
            ['Ctrl/Cmd + K', 'Insert / Edit Hyperlink'],
            ['Ctrl/Cmd + Enter', 'Insert Page Break'],
            ['Shift + ? / Ctrl + /', 'Toggle Keyboard Shortcuts Guide']
        ]
    },
    {
        category: 'Formatting & Styles',
        items: [
            ['Ctrl/Cmd + B / I / U', 'Bold / Italic / Underline'],
            ['Ctrl/Cmd + =', 'Subscript (e.g. H₂O)'],
            ['Ctrl/Cmd + Shift + =', 'Superscript (e.g. x²)'],
            ['Ctrl/Cmd + Alt + 1 / 2 / 3', 'Heading 1 / 2 / 3'],
            ['Ctrl/Cmd + Space', 'Clear Inline Formatting'],
            ['Ctrl/Cmd + L / E / R / J', 'Align Left / Center / Right / Justify'],
            ['Ctrl/Cmd + Shift + L', 'Toggle Bulleted List'],
            ['Tab / Shift + Tab', 'Move Table Cell or Indent List']
        ]
    }
];

function renderKatexPlaceholders(htmlStr = '') {
    return String(htmlStr || '')
        .replace(/\[\[KATEX_BLOCK:([\s\S]*?)\]\]/g, (_, tex) => {
            try {
                const rendered = katex.renderToString(tex.trim(), { displayMode: true, throwOnError: false });
                return `<div contenteditable="false" data-katex-tex="${tex.trim().replace(/"/g, '&quot;')}" style="text-align: center; margin: 16px 0; padding: 12px; background-color: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0;">${rendered}</div>`;
            } catch {
                return `<pre>${tex}</pre>`;
            }
        })
        .replace(/\[\[KATEX_INLINE:([\s\S]*?)\]\]/g, (_, tex) => {
            try {
                const rendered = katex.renderToString(tex.trim(), { displayMode: false, throwOnError: false });
                return `<span contenteditable="false" data-katex-tex="${tex.trim().replace(/"/g, '&quot;')}" style="padding: 2px 6px; background-color: #f8fafc; border-radius: 4px;">${rendered}</span>`;
            } catch {
                return `<code>${tex}</code>`;
            }
        });
}

function escapeHtml(str = '') {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

const ACADEMIC_TEMPLATES = {
    'lab-report': {
        name: 'Lab Experiment Report',
        html: `
        <h1 style="color: #1e3a8a; border-bottom: 2px solid #2563eb; padding-bottom: 8px;">Laboratory Experiment Report</h1>
        <p><strong>Institution:</strong> {{School_Name}}<br/>
        <strong>Department:</strong> Department of Science & Engineering<br/>
        <strong>Experiment Title:</strong> Verification of Kirchhoff's Laws and Network Theorems<br/>
        <strong>Student Name:</strong> {{Student_Name}} &nbsp;|&nbsp; <strong>Roll No:</strong> {{Roll_Number}} &nbsp;|&nbsp; <strong>Class:</strong> {{Class_Name}}<br/>
        <strong>Date of Experiment:</strong> {{Date}} &nbsp;|&nbsp; <strong>Instructor:</strong> {{Instructor_Name}}</p>
        <hr/>
        <h3>1. Objective & Learning Scope</h3>
        <p>To experimentally analyze circuit mesh currents and node voltages across multi-loop resistive configurations, comparing theoretical matrix calculations with physical multimeter measurements.</p>
        <h3>2. Apparatus & Components</h3>
        <ul>
            <li>DC Regulated Power Supply (0–30V, 2A)</li>
            <li>Digital Multimeters (6½ digit precision)</li>
            <li>Precision Metal Film Resistors (100Ω, 220Ω, 470Ω ±1% tolerance)</li>
            <li>Breadboard and High-flex Connecting Leads</li>
        </ul>
        <h3>3. Theoretical Formulation</h3>
        <p>According to Kirchhoff's Voltage Law (KVL), the algebraic sum of all voltages around any closed loop must equal zero:</p>
        [[KATEX_BLOCK:\\sum_{k=1}^{n} V_k = 0 \\quad \\text{and} \\quad \\sum_{j=1}^{m} I_j = 0]]
        <h3>4. Experimental Observations & Data Table</h3>
        <table style="width: 100%; border-collapse: collapse; margin-top: 10px;" border="1">
            <thead>
                <tr style="background: #e2e8f0;"><th style="padding: 6px; border: 1px solid #cbd5e1;">Loop Branch</th><th style="padding: 6px; border: 1px solid #cbd5e1;">Resistance (Ω)</th><th style="padding: 6px; border: 1px solid #cbd5e1;">Theoretical Current (mA)</th><th style="padding: 6px; border: 1px solid #cbd5e1;">Measured Current (mA)</th><th style="padding: 6px; border: 1px solid #cbd5e1;">Error (%)</th></tr>
            </thead>
            <tbody>
                <tr><td style="padding: 6px; border: 1px solid #cbd5e1;">Branch A (R1)</td><td style="padding: 6px; border: 1px solid #cbd5e1;">100</td><td style="padding: 6px; border: 1px solid #cbd5e1;">50.0</td><td style="padding: 6px; border: 1px solid #cbd5e1;">49.6</td><td style="padding: 6px; border: 1px solid #cbd5e1;">0.8%</td></tr>
                <tr><td style="padding: 6px; border: 1px solid #cbd5e1;">Branch B (R2)</td><td style="padding: 6px; border: 1px solid #cbd5e1;">220</td><td style="padding: 6px; border: 1px solid #cbd5e1;">22.7</td><td style="padding: 6px; border: 1px solid #cbd5e1;">22.5</td><td style="padding: 6px; border: 1px solid #cbd5e1;">0.9%</td></tr>
                <tr><td style="padding: 6px; border: 1px solid #cbd5e1;">Branch C (R3)</td><td style="padding: 6px; border: 1px solid #cbd5e1;">470</td><td style="padding: 6px; border: 1px solid #cbd5e1;">10.6</td><td style="padding: 6px; border: 1px solid #cbd5e1;">10.5</td><td style="padding: 6px; border: 1px solid #cbd5e1;">0.9%</td></tr>
            </tbody>
        </table>
        <h3>5. Inferences & Conclusion</h3>
        <p>The percentage deviation across all loops remained under 1.0%, effectively verifying Kirchhoff's Laws within standard component tolerance limits.</p>
        `
    },
    'research-paper': {
        name: 'Academic Research Paper',
        html: `
        <h1 style="text-align: center; color: #0f172a; margin-bottom: 6px;">Low-Latency Edge Telemetry in School STEM Computing Laboratories</h1>
        <p style="text-align: center; color: #475569;"><strong>{{Instructor_Name}}, {{Student_Name}}</strong><br/>{{School_Name}} • {{Date}}</p>
        <hr/>
        <h2>Abstract</h2>
        <p>This paper presents an experimental study evaluating deterministic packet Scheduling and live instrumentation capture across classroom compute clusters. Measured mean round-trip latency dropped by 34.2% under burst classroom workloads.</p>
        <h2>1. Introduction</h2>
        <p>Interactive laboratory environments require synchronized state delivery between instructor whiteboards, workstations, and assessment engines.</p>
        <h2>2. Analytical Model</h2>
        <p>Total end-to-end queuing delay is bounded using M/M/1 service arrival rate [[KATEX_INLINE:\\lambda]] and service rate [[KATEX_INLINE:\\mu]]:</p>
        [[KATEX_BLOCK:W = \\frac{1}{\\mu - \\lambda}, \\quad \\rho = \\frac{\\lambda}{\\mu} < 1]]
        <h2>3. Benchmark Comparison</h2>
        <table style="width: 100%; border-collapse: collapse; margin-top: 8px;" border="1">
            <thead><tr style="background: #f1f5f9;"><th style="padding: 6px; border: 1px solid #cbd5e1;">Protocol</th><th style="padding: 6px; border: 1px solid #cbd5e1;">P50 Latency (ms)</th><th style="padding: 6px; border: 1px solid #cbd5e1;">P99 Latency (ms)</th><th style="padding: 6px; border: 1px solid #cbd5e1;">Reliability</th></tr></thead>
            <tbody>
                <tr><td style="padding: 6px; border: 1px solid #cbd5e1;">HTTP Polling</td><td style="padding: 6px; border: 1px solid #cbd5e1;">142</td><td style="padding: 6px; border: 1px solid #cbd5e1;">410</td><td style="padding: 6px; border: 1px solid #cbd5e1;">98.4%</td></tr>
                <tr><td style="padding: 6px; border: 1px solid #cbd5e1;">WebSocket Stream</td><td style="padding: 6px; border: 1px solid #cbd5e1;">11</td><td style="padding: 6px; border: 1px solid #cbd5e1;">29</td><td style="padding: 6px; border: 1px solid #cbd5e1;">99.9%</td></tr>
            </tbody>
        </table>
        <h2>4. Conclusion</h2>
        <p>WebSocket-backed classroom telemetry meets interactive whiteboard and coding lab SLA targets reliably.</p>
        `
    },
    'course-syllabus': {
        name: 'Course Syllabus & Teaching Plan',
        html: `
        <h1 style="color: #1e3a8a; border-bottom: 2px solid #2563eb; padding-bottom: 6px;">Course Syllabus & Teaching Plan</h1>
        <p><strong>Institution:</strong> {{School_Name}}<br/>
        <strong>Class / Section:</strong> {{Class_Name}} &nbsp;|&nbsp; <strong>Faculty Coordinator:</strong> {{Instructor_Name}}<br/>
        <strong>Effective Date:</strong> {{Date}}</p>
        <hr/>
        <h3>1. Course Objectives</h3>
        <ul>
            <li>Develop practical proficiency in laboratory experimentation, data validation, and scientific reporting.</li>
            <li>Apply theoretical laws to real-world hardware and software simulations in the school computing lab.</li>
        </ul>
        <h3>2. Weekly Teaching & Lab Schedule</h3>
        <table style="width: 100%; border-collapse: collapse; margin-top: 8px;" border="1">
            <thead><tr style="background: #e2e8f0;"><th style="padding: 6px; border: 1px solid #cbd5e1;">Weeks</th><th style="padding: 6px; border: 1px solid #cbd5e1;">Unit Topic</th><th style="padding: 6px; border: 1px solid #cbd5e1;">Lab Activity</th><th style="padding: 6px; border: 1px solid #cbd5e1;">Assessment</th></tr></thead>
            <tbody>
                <tr><td style="padding: 6px; border: 1px solid #cbd5e1;">Weeks 1–3</td><td style="padding: 6px; border: 1px solid #cbd5e1;">Foundations & Safety</td><td style="padding: 6px; border: 1px solid #cbd5e1;">Lab Orientation & Calibration</td><td style="padding: 6px; border: 1px solid #cbd5e1;">Lab Quiz 1 (10%)</td></tr>
                <tr><td style="padding: 6px; border: 1px solid #cbd5e1;">Weeks 4–7</td><td style="padding: 6px; border: 1px solid #cbd5e1;">Core Experiments</td><td style="padding: 6px; border: 1px solid #cbd5e1;">Circuit & Algorithmic Trials</td><td style="padding: 6px; border: 1px solid #cbd5e1;">Lab Record (25%)</td></tr>
                <tr><td style="padding: 6px; border: 1px solid #cbd5e1;">Weeks 8–12</td><td style="padding: 6px; border: 1px solid #cbd5e1;">Capstone Project</td><td style="padding: 6px; border: 1px solid #cbd5e1;">Team Defense & Viva</td><td style="padding: 6px; border: 1px solid #cbd5e1;">Final Practical (40%)</td></tr>
            </tbody>
        </table>
        <h3>3. Grading Policy</h3>
        <p>Attendance & Lab Preparedness: 15% &nbsp;|&nbsp; Continuous Practical Work: 45% &nbsp;|&nbsp; Term Examination: 40%</p>
        `
    },
    'department-notice': {
        name: 'Official School Notice / Circular',
        html: `
        <div style="text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 18px;">
            <h2 style="margin: 0;">{{School_Name}}</h2>
            <p style="margin: 4px 0 0 0; font-size: 13px;"><strong>OFFICE OF THE PRINCIPAL & ACADEMIC COORDINATOR</strong></p>
        </div>
        <p><strong>Circular Ref No:</strong> {{Reference_Number}} &nbsp;&nbsp;|&nbsp;&nbsp; <strong>Date:</strong> {{Date}}</p>
        <h3 style="text-align: center; text-decoration: underline;">NOTICE: PRACTICAL EXAMINATION & LAB RECORD SUBMISSION SCHEDULE</h3>
        <p>All students of <strong>{{Class_Name}}</strong> are hereby informed that the Term Practical Assessment and verified Laboratory Record submission will commence as per the approved timetable.</p>
        <ul>
            <li>Students must carry duly signed Lab Observation notebooks and valid School ID Cards.</li>
            <li>Batch allocations are published on the Laboratory Portal and class notice board.</li>
            <li>Attendance during the practical viva-voce examination is mandatory.</li>
        </ul>
        <p style="margin-top: 28px;"><strong>{{Instructor_Name}}</strong><br/>Lab Incharge / Authorized Signatory<br/>{{School_Name}}</p>
        `
    },
    exam_paper: {
        name: 'CBSE / University Exam Paper',
        html: `
        <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 20px;">
            <h2 style="margin: 0;">{{School_Name}}</h2>
            <h4 style="margin: 4px 0;">TERM PRACTICAL & THEORY EXAMINATION ({{Date}})</h4>
            <p style="margin: 0; font-size: 13px;"><strong>Class / Course:</strong> {{Class_Name}}<br>
            <strong>Time Allowed:</strong> 3 Hours &nbsp;&nbsp;|&nbsp;&nbsp; <strong>Maximum Marks:</strong> 70</p>
        </div>
        <p style="font-size: 12px; font-style: italic;"><strong>General Instructions:</strong><br/>
        1. All questions are compulsory. Section A contains objective questions of 1 mark each.<br/>
        2. Section B contains short-answer questions of 4 marks each. Section C contains descriptive questions of 10 marks each.<br/>
        3. Neat diagrams and step-by-step derivations carry full credit.</p>
        <hr/>
        <h4>SECTION A (10 Marks)</h4>
        <p><strong>Q1.</strong> Determine the 2's complement representation of binary number <code>10110010</code>. [1 Mark]</p>
        <p><strong>Q2.</strong> State De Morgan's First Theorem and draw its equivalent logic gate symbol. [1 Mark]</p>
        <p><strong>Q3.</strong> Evaluate [[KATEX_INLINE:\\lim_{x \\to 0} \\frac{\\sin(3x)}{x}]]. [1 Mark]</p>
        <h4>SECTION B (20 Marks)</h4>
        <p><strong>Q4.</strong> Design a 4-to-1 Multiplexer using minimum number of 2-input NAND gates only. Provide truth table and Boolean expression. [4 Marks]</p>
        <p><strong>Q5.</strong> Differentiate between synchronous and asynchronous counters in terms of clock skew and maximum operating frequency. [4 Marks]</p>
        `
    },
    recommendation_letter: {
        name: 'Academic Recommendation Letter',
        html: `
        <p style="text-align: right;"><strong>Date:</strong> {{Date}}<br/>
        <strong>Ref No:</strong> ULRMS/REC/2026/{{Reference_Number}}</p>
        <p><strong>TO WHOMSOEVER IT MAY CONCERN</strong></p>
        <p>It is my genuine pleasure to strongly recommend <strong>{{Student_Name}}</strong> (Roll No: <strong>{{Roll_Number}}</strong>, Class: <strong>{{Class_Name}}</strong> at <strong>{{School_Name}}</strong>) for academic honors and advanced placement.</p>
        <p>During my tenure as Instructor, {{Student_Name}} demonstrated exceptional analytical skills, exemplary laboratory discipline, and consistent academic excellence across practical and theoretical evaluations.</p>
        <p>I wholeheartedly endorse {{Student_Name}} and welcome any inquiries regarding their qualifications and performance.</p>
        <p>Sincerely,</p>
        <p style="margin-top: 28px;"><strong>{{Instructor_Name}}</strong><br/>
        Senior Faculty & Department Head<br/>
        {{School_Name}}</p>
        `
    }
};

const TEMPLATE_KEY_ALIASES = {
    lab_report: 'lab-report',
    'lab-report': 'lab-report',
    'research-paper': 'research-paper',
    'course-syllabus': 'course-syllabus',
    'department-notice': 'department-notice',
    'formal-notice': 'department-notice',
    exam_paper: 'exam_paper',
    recommendation_letter: 'recommendation_letter'
};

function resolveTemplateEntry(tmplKey) {
    const mappedKey = TEMPLATE_KEY_ALIASES[tmplKey] || tmplKey;
    return { key: mappedKey, entry: ACADEMIC_TEMPLATES[mappedKey] || ACADEMIC_TEMPLATES['lab-report'] };
}

export default function WordEditorPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { t } = useTranslation(['office', 'common']);
    const docIdParam = searchParams.get('id') || searchParams.get('docId');
    const driveFileIdParam = searchParams.get('driveFileId');
    const fileUrlParam = searchParams.get('fileUrl');
    const shareTokenParam = searchParams.get('shareToken');
    const titleParam = searchParams.get('title');
    const { user, isAuthenticated } = useAuthStore();
    const { language: appLanguage, paperSize: appPaperSize } = useLanguageStore();

    // Document state
    const [docId, setDocId] = useState(docIdParam || null);
    const [mediaDocId, setMediaDocId] = useState(null);
    const [title, setTitle] = useState(titleParam || 'Untitled Document');
    const [docLanguage, setDocLanguage] = useState(appLanguage || 'en');
    const [docDir, setDocDir] = useState(appLanguage === 'ur' ? 'rtl' : 'ltr');
    const [isDriveFile, setIsDriveFile] = useState(Boolean(driveFileIdParam));
    const [isDirty, setIsDirty] = useState(false);
    const [showSaveAsModal, setShowSaveAsModal] = useState(false);
    const [showCommandPalette, setShowCommandPalette] = useState(false);
    const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
    const [offlineSavedLocal, setOfflineSavedLocal] = useState(false);
    const [openRenameSignal, setOpenRenameSignal] = useState(0);
    const [ribbonMode, setRibbonMode] = useState(() => (
        typeof window !== 'undefined' && localStorage.getItem('labrec_word_ribbon_mode') === 'classic'
            ? 'classic'
            : 'simplified'
    ));
    const [showCommentsDrawer, setShowCommentsDrawer] = useState(false);
    const [unresolvedCommentCount, setUnresolvedCommentCount] = useState(0);
    const [commentAnchorDraft, setCommentAnchorDraft] = useState('');
    const [zoomLevel, setZoomLevel] = useState(100);
    const [isReadingView, setIsReadingView] = useState(false);
    const [isReadingAloud, setIsReadingAloud] = useState(false);
    const [isDictating, setIsDictating] = useState(false);
    const [formatPainterStyle, setFormatPainterStyle] = useState(null);
    const [selectionToolbar, setSelectionToolbar] = useState(null);
    const [pageColor, setPageColor] = useState('#ffffff');
    const [watermarkText, setWatermarkText] = useState('');
    const [showPageDesignModal, setShowPageDesignModal] = useState(false);
    const [showWelcomeHub, setShowWelcomeHub] = useState(!docIdParam && !driveFileIdParam && !fileUrlParam && !shareTokenParam);

    // Editor references (declared before tab handlers)
    const editorRef = useRef(null);
    const workspaceScrollRef = useRef(null);
    const autoSaveTimerRef = useRef(null);
    const mediaSyncTimerRef = useRef(null);
    const countsTimerRef = useRef(null);
    const savedSelectionRef = useRef(null);
    const recognitionRef = useRef(null);
    const createDocInFlightRef = useRef(null);
    const savingRef = useRef(false);
    const isDirtyRef = useRef(false);
    isDirtyRef.current = isDirty;

    const saveSelectionRange = useCallback(() => {
        if (typeof window === 'undefined' || !editorRef.current) return;
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
            const range = sel.getRangeAt(0);
            if (editorRef.current.contains(range.commonAncestorContainer)) {
                savedSelectionRef.current = range.cloneRange();
            }
        }
    }, []);

    const restoreSelectionRange = useCallback(() => {
        if (typeof window === 'undefined' || !editorRef.current) return;
        editorRef.current.focus();
        const sel = window.getSelection();
        if (savedSelectionRef.current && sel) {
            try {
                sel.removeAllRanges();
                sel.addRange(savedSelectionRef.current);
            } catch {
                // ignore stale range
            }
        }
    }, []);

    // Multi-document Tab state (stores per-tab formatting & H/F settings)
    const [tabs, setTabs] = useState(() => [
        { id: docIdParam || 'doc_initial', title: titleParam || 'Untitled Document', html: '', docId: docIdParam || null, mediaDocId: null, isDirty: false }
    ]);
    const [activeTabId, setActiveTabId] = useState(docIdParam || 'doc_initial');

    const [saveStatus, setSaveStatus] = useState('saved'); // 'saving', 'saved', 'offline'
    const [lastSavedTime, setLastSavedTime] = useState(null);
    const [wordCount, setWordCount] = useState(0);
    const [charCount, setCharCount] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [isInitialLoading, setIsInitialLoading] = useState(true);

    // Dialog modals
    const [showTableModal, setShowTableModal] = useState(false);
    const [tableRows, setTableRows] = useState(3);
    const [tableCols, setTableCols] = useState(3);

    const [showKatexModal, setShowKatexModal] = useState(false);
    const [katexInput, setKatexInput] = useState('\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}');
    const [katexIsBlock, setKatexIsBlock] = useState(true);

    const [showImageModal, setShowImageModal] = useState(false);
    const [imageUrl, setImageUrl] = useState('');
    const [imageCaption, setImageCaption] = useState('');
    const [imageAlign, setImageAlign] = useState('center');
    const [imageWidthPct, setImageWidthPct] = useState(80);

    const [showHistory, setShowHistory] = useState(false);

    // Header/Footer, Print Preview, Hyperlink, Find/Replace, Shortcuts & Paper Mode States
    const [headerFooter, setHeaderFooter] = useState(() => normalizeHeaderFooterConfig(null, titleParam || 'Untitled Document'));
    const [printSettings, setPrintSettings] = useState(() => createDefaultPrintSettings('word'));
    const [showHeaderFooterModal, setShowHeaderFooterModal] = useState(false);
    const [showPrintPreview, setShowPrintPreview] = useState(false);
    const [exportingPdf, setExportingPdf] = useState(false);
    const [showFindReplace, setShowFindReplace] = useState(false);
    const [findText, setFindText] = useState('');
    const [replaceText, setReplaceText] = useState('');
    const [showHyperlinkModal, setShowHyperlinkModal] = useState(false);
    const [linkUrl, setLinkUrl] = useState('https://');
    const [linkText, setLinkText] = useState('');
    const [showShortcutsModal, setShowShortcutsModal] = useState(false);
    const [darkPaper, setDarkPaper] = useState(false);
    const [textColor, setTextColor] = useState('#0f172a');
    const [highlightColor, setHighlightColor] = useState('#fef08a');

    // School & AI Automation state
    const [schoolContext, setSchoolContext] = useState(null);
    const [showCopilotModal, setShowCopilotModal] = useState(false);
    const [copilotMode, setCopilotMode] = useState('lesson_plan');
    const [copilotClassId, setCopilotClassId] = useState('');
    const [copilotPrompt, setCopilotPrompt] = useState('');
    const [copilotLoading, setCopilotLoading] = useState(false);
    const [copilotPreview, setCopilotPreview] = useState(null);

    const [showMailMergeModal, setShowMailMergeModal] = useState(false);
    const [mailMergeClassId, setMailMergeClassId] = useState('');
    const [mailMergeStudents, setMailMergeStudents] = useState([]);
    const [mailMergeLoading, setMailMergeLoading] = useState(false);

    const [showSignatureModal, setShowSignatureModal] = useState(false);
    const [savedSignatures, setSavedSignatures] = useState([]);
    const [signaturesLoading, setSignaturesLoading] = useState(false);

    const [showShareModal, setShowShareModal] = useState(false);

    // Document Outline & Multi-Column Layout state
    const [showOutline, setShowOutline] = useState(false);
    const [outlineHeadings, setOutlineHeadings] = useState([]);
    const [columnCount, setColumnCount] = useState(1);

    // Margins & Page Orientation
    const [margins, setMargins] = useState('normal'); // 'normal' (1in), 'narrow' (0.5in), 'wide' (1.5in)
    const [orientation, setOrientation] = useState('portrait'); // 'portrait' | 'landscape'

    // Line Spacing
    const [lineSpacing, setLineSpacing] = useState('1.15'); // '1.0', '1.15', '1.5', '2.0'

    // Running Header & Footer
    const [showHeaderFooter, setShowHeaderFooter] = useState(true);
    const [headerText, setHeaderText] = useState('Academic Institution • Official Laboratory Record');
    const [footerText, setFooterText] = useState('Academic Record • Prepared in LabDocs');

    // Symbol Palette & Math Palette Modal
    const [showSymbolModal, setShowSymbolModal] = useState(false);

    // Suggesting / Track Changes Mode
    const [editorMode, setEditorMode] = useState('editing'); // 'editing' | 'suggesting'
    const [suggestions, setSuggestions] = useState([]);
    const [showSuggestionsDrawer, setShowSuggestionsDrawer] = useState(false);
    const [newSuggestionText, setNewSuggestionText] = useState('');
    const [suggestionQuote, setSuggestionQuote] = useState('');

    // Table Tools Floating Context state
    const [showTableTools, setShowTableTools] = useState(false);

    // Template variables state
    const [showTemplateModal, setShowTemplateModal] = useState(false);
    const [pendingTemplateKey, setPendingTemplateKey] = useState(null);
    const [templateVariables, setTemplateVariables] = useState({});

    // Font and styling state
    const [fontFamily, setFontFamily] = useState('Inter');
    const [fontSize, setFontSize] = useState('11pt');
    const [activeMenu, setActiveMenu] = useState(null);
    const [showExportMenu, setShowExportMenu] = useState(false);

    // Visual Thumbnail Picture Preview Badge on Every Addition
    const [additionBadge, setAdditionBadge] = useState(null);

    const triggerAdditionBadge = (badgeTitle, subtitle, type = 'table', customThumbnail = null) => {
        setAdditionBadge({ title: badgeTitle, subtitle, type, thumbnail: customThumbnail, timestamp: Date.now() });
        setTimeout(() => {
            setAdditionBadge(prev => (prev?.title === badgeTitle ? null : prev));
        }, 3600);
    };

    const snapshotActiveTabMeta = useCallback(() => ({
        html: editorRef.current?.innerHTML || '',
        title,
        docId,
        mediaDocId,
        margins,
        orientation,
        columnCount,
        lineSpacing,
        fontSize,
        fontFamily,
        headerText,
        footerText,
        showHeaderFooter,
        headerFooter,
        printSettings,
        suggestions
    }), [title, docId, mediaDocId, margins, orientation, columnCount, lineSpacing, fontSize, fontFamily, headerText, footerText, showHeaderFooter, headerFooter, printSettings, suggestions]);

    const applyTabMetaState = useCallback((target) => {
        if (!target) return;
        setTitle(target.title || 'Untitled Document');
        setDocId(target.docId || (String(target.id || '').startsWith('doc_') ? null : target.id));
        setMediaDocId(target.mediaDocId || null);
        if (target.margins) setMargins(target.margins);
        if (target.orientation) setOrientation(target.orientation);
        if (target.columnCount) setColumnCount(target.columnCount);
        if (target.lineSpacing) setLineSpacing(target.lineSpacing);
        if (target.fontSize) setFontSize(target.fontSize);
        if (target.fontFamily) setFontFamily(target.fontFamily);
        if (target.headerText !== undefined) setHeaderText(target.headerText);
        if (target.footerText !== undefined) setFooterText(target.footerText);
        if (typeof target.showHeaderFooter === 'boolean') setShowHeaderFooter(target.showHeaderFooter);
        if (target.headerFooter) setHeaderFooter(normalizeHeaderFooterConfig(target.headerFooter, target.title));
        if (target.printSettings) setPrintSettings((prev) => ({ ...prev, ...target.printSettings }));
        setSuggestions(Array.isArray(target.suggestions) ? target.suggestions : []);
        if (editorRef.current) {
            editorRef.current.innerHTML = sanitizeWordHtml(target.html || '');
            const txt = editorRef.current.innerText || '';
            setWordCount(txt.trim().split(/\s+/).filter(Boolean).length);
            setCharCount(txt.length);
        }
    }, []);

    const handleSelectTab = (tabId) => {
        if (tabId === activeTabId) return;
        const snap = snapshotActiveTabMeta();
        setTabs(prev => prev.map(t => t.id === activeTabId ? { ...t, ...snap } : t));
        const target = tabs.find(t => t.id === tabId);
        if (target) {
            setActiveTabId(tabId);
            applyTabMetaState(target);
        }
    };

    const handleAddTab = () => {
        const snap = snapshotActiveTabMeta();
        const newId = `doc_${Date.now()}`;
        const newTitle = `Untitled Document ${tabs.length + 1}`;
        const newTab = {
            id: newId,
            title: newTitle,
            html: '',
            docId: null,
            mediaDocId: null,
            isDirty: false,
            margins: 'normal',
            orientation: 'portrait',
            columnCount: 1,
            lineSpacing: '1.15',
            fontSize: '11pt',
            fontFamily: 'Inter',
            headerText,
            footerText,
            showHeaderFooter: true,
            headerFooter: normalizeHeaderFooterConfig(null, newTitle),
            printSettings: createDefaultPrintSettings('word'),
            suggestions: []
        };
        setTabs(prev => [
            ...prev.map(t => t.id === activeTabId ? { ...t, ...snap } : t),
            newTab
        ]);
        setActiveTabId(newId);
        applyTabMetaState(newTab);
    };

    const handleCloseTab = (tabId, e) => {
        if (e) e.stopPropagation();
        if (tabs.length <= 1) return;
        const newTabs = tabs.filter(t => t.id !== tabId);
        setTabs(newTabs);
        if (activeTabId === tabId) {
            const nextTab = newTabs[newTabs.length - 1];
            setActiveTabId(nextTab.id);
            applyTabMetaState(nextTab);
        }
    };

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

    // Fetch live school context (school profile, classes, labs)
    useEffect(() => {
        api.get('/office/documents/school-context')
            .then((res) => {
                if (res.data?.success && res.data.data) {
                    const ctx = res.data.data;
                    setSchoolContext(ctx);
                    if (ctx.school?.name) {
                        setHeaderText(prev =>
                            prev === 'Academic Institution • Official Laboratory Record'
                                ? `${ctx.school.name} • Academic Record`
                                : prev
                        );
                    }
                    const firstClassId = ctx.classes?.[0]?.id || '';
                    if (firstClassId) {
                        setCopilotClassId(prev => prev || firstClassId);
                        setMailMergeClassId(prev => prev || firstClassId);
                    }
                }
            })
            .catch(() => {});
    }, []);

    // Compute live pagination from DOM height + manual page breaks
    const computePagination = useCallback(() => {
        if (!editorRef.current) return;
        const pageUnitPx = orientation === 'landscape' ? 720 : 980;
        const explicitBreaks = editorRef.current.querySelectorAll('.doc-page-break').length;
        const scrollH = editorRef.current.scrollHeight || 0;
        const computedTotal = Math.max(1, Math.max(explicitBreaks + 1, Math.ceil(scrollH / pageUnitPx)));
        setTotalPages(computedTotal);
        if (workspaceScrollRef.current) {
            const scrollTop = workspaceScrollRef.current.scrollTop || 0;
            const cur = Math.min(computedTotal, Math.max(1, Math.floor(scrollTop / pageUnitPx) + 1));
            setCurrentPage(cur);
        }
    }, [orientation]);

    // Document Outline generation
    const updateOutline = useCallback(() => {
        if (!editorRef.current) return;
        const headingElems = editorRef.current.querySelectorAll('h1, h2, h3');
        const list = Array.from(headingElems).map((el, idx) => {
            if (!el.id) el.id = `doc-heading-${idx}`;
            return {
                id: el.id,
                text: el.innerText || 'Untitled Heading',
                tag: el.tagName.toLowerCase()
            };
        });
        setOutlineHeadings(list);
    }, []);

    const scrollToHeading = (id) => {
        if (!editorRef.current) return;
        const el = editorRef.current.querySelector(`#${id}`);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    };

    const buildWordPayload = useCallback(() => {
        const html = sanitizeWordHtml(editorRef.current?.innerHTML || '');
        const plainText = editorRef.current?.innerText || '';
        const calcWords = plainText.trim().split(/\s+/).filter(Boolean).length;
        return {
            html,
            plainText,
            wordCount: calcWords,
            headerText,
            footerText,
            showHeaderFooter,
            margins,
            orientation,
            columnCount,
            lineSpacing,
            fontSize,
            fontFamily,
            docLanguage,
            docDir,
            pageColor,
            watermarkText,
            headerFooter,
            printSettings,
            suggestions
        };
    }, [headerText, footerText, showHeaderFooter, margins, orientation, columnCount, lineSpacing, fontSize, fontFamily, docLanguage, docDir, pageColor, watermarkText, headerFooter, printSettings, suggestions]);

    const applyLoadedContentState = useCallback((content = {}) => {
        if (!content || typeof content !== 'object') return;
        if (content.headerText !== undefined) setHeaderText(content.headerText);
        if (content.footerText !== undefined) setFooterText(content.footerText);
        if (content.showHeaderFooter !== undefined) setShowHeaderFooter(Boolean(content.showHeaderFooter));
        if (content.headerFooter) setHeaderFooter(normalizeHeaderFooterConfig(content.headerFooter));
        if (content.printSettings) setPrintSettings((prev) => ({ ...prev, ...content.printSettings }));
        if (content.margins) setMargins(content.margins);
        if (content.orientation) setOrientation(content.orientation);
        if (content.columnCount) setColumnCount(Number(content.columnCount) || 1);
        if (content.lineSpacing) setLineSpacing(String(content.lineSpacing));
        if (content.fontSize) setFontSize(String(content.fontSize));
        if (content.fontFamily) setFontFamily(String(content.fontFamily));
        if (content.docLanguage) setDocLanguage(String(content.docLanguage));
        if (content.docDir === 'rtl' || content.docDir === 'ltr') setDocDir(content.docDir);
        if (content.pageColor) setPageColor(String(content.pageColor));
        if (content.watermarkText !== undefined) setWatermarkText(String(content.watermarkText || ''));
        if (Array.isArray(content.suggestions)) setSuggestions(content.suggestions);

        if (editorRef.current) {
            const rawHtml = content.html || (content.plainText ? `<p>${escapeHtml(content.plainText).replace(/\n/g, '<br/>')}</p>` : '<p></p>');
            editorRef.current.innerHTML = sanitizeWordHtml(renderKatexPlaceholders(rawHtml));
            const txt = editorRef.current.innerText || '';
            setWordCount(txt.trim().split(/\s+/).filter(Boolean).length);
            setCharCount(txt.length);
            updateOutline();
            setTimeout(() => computePagination(), 50);
        }
    }, [updateOutline, computePagination]);

    const createFreshWordDoc = useCallback(async (nextTitle, rawHtml) => {
        const safeHtml = sanitizeWordHtml(renderKatexPlaceholders(rawHtml));
        setShowWelcomeHub(false);
        setTitle(nextTitle);
        setDocId(null);
        setMediaDocId(null);
        setSuggestions([]);
        if (editorRef.current) {
            editorRef.current.innerHTML = safeHtml;
            const txt = editorRef.current.innerText || '';
            setWordCount(txt.trim().split(/\s+/).filter(Boolean).length);
            setCharCount(txt.length);
            updateOutline();
            setTimeout(() => computePagination(), 50);
        }

        try {
            setSaveStatus('saving');
            const plainText = editorRef.current?.innerText || '';
            const calcWords = plainText.trim().split(/\s+/).filter(Boolean).length;
            const res = await api.post('/office/documents', {
                title: nextTitle,
                docType: 'word',
                content: {
                    html: safeHtml,
                    plainText,
                    wordCount: calcWords,
                    headerText,
                    footerText,
                    showHeaderFooter,
                    margins,
                    orientation,
                    columnCount,
                    lineSpacing,
                    fontSize,
                    fontFamily,
                    suggestions: []
                }
            });
            if (res.data?.success && res.data.data?.id) {
                const newDoc = res.data.data;
                setDocId(newDoc.id);
                setTabs(prev => prev.map(t => t.id === activeTabId ? { ...t, id: newDoc.id, docId: newDoc.id, mediaDocId: null, title: nextTitle, html: safeHtml } : t));
                setActiveTabId(newDoc.id);
                if (typeof window !== 'undefined') {
                    const url = new URL(window.location.href);
                    url.searchParams.set('id', newDoc.id);
                    url.searchParams.delete('docId');
                    window.history.replaceState(null, '', url.toString());
                }
                setSaveStatus('saved');
                setLastSavedTime(new Date());
                return newDoc.id;
            }
        } catch (err) {
            console.error('Failed to create fresh Word document:', err);
            setSaveStatus('offline');
        }
        return null;
    }, [activeTabId, columnCount, computePagination, fontFamily, fontSize, footerText, headerText, lineSpacing, margins, orientation, showHeaderFooter, updateOutline]);

    // Word and character count calculation
    const updateCounts = () => {
        if (!editorRef.current) return;
        const text = editorRef.current.innerText || '';
        const words = text.trim().split(/\s+/).filter(Boolean).length;
        setWordCount(words);
        setCharCount(text.length);
    };

    const ensureDocumentId = useCallback(async (overrideTitle, { saveToMediaFolder = false } = {}) => {
        if (docId) return docId;
        if (createDocInFlightRef.current) {
            return createDocInFlightRef.current;
        }
        const payload = buildWordPayload();
        const effectiveTitle = String(overrideTitle || title || 'Untitled Document').trim();
        const promise = (async () => {
            const res = await api.post('/office/documents', {
                title: effectiveTitle,
                docType: 'word',
                mediaDocId: mediaDocId || undefined,
                metadata: mediaDocId ? { documentId: mediaDocId } : undefined,
                content: payload
            });
            const newId = res.data?.data?.id || null;
            if (newId) {
                setDocId(newId);
                setTitle(effectiveTitle);
                setIsDirty(false);
                if (saveToMediaFolder || mediaDocId) {
                    try {
                        const mRes = await api.post('/office/documents/save-to-media-files', {
                            officeDocId: newId,
                            documentId: mediaDocId || undefined,
                            docType: 'word',
                            format: 'docx',
                            title: effectiveTitle,
                            content: payload
                        });
                        if (mRes.data?.data?.mediaDocId) {
                            setMediaDocId(mRes.data.data.mediaDocId);
                        }
                    } catch {}
                }
                if (typeof window !== 'undefined') {
                    const url = new URL(window.location.href);
                    url.searchParams.set('id', newId);
                    url.searchParams.delete('docId');
                    window.history.replaceState(null, '', url.toString());
                }
            }
            return newId;
        })();
        createDocInFlightRef.current = promise;
        try {
            return await promise;
        } finally {
            createDocInFlightRef.current = null;
        }
    }, [docId, mediaDocId, title, buildWordPayload]);

    // Always-on IndexedDB offline backup + debounced Cloud sync (Google Docs style)
    const triggerAutoSave = useCallback((overrideSuggestions = null, { immediate = false } = {}) => {
        if (isInitialLoading) return;
        setIsDirty(true);

        const draftKey = docId || mediaDocId || activeTabId || 'word_active';
        const localPayload = editorRef.current ? buildWordPayload() : null;
        if (localPayload && Array.isArray(overrideSuggestions)) {
            localPayload.suggestions = overrideSuggestions;
        }
        if (localPayload) {
            saveOfflineDraft('word', draftKey, {
                docId: docId || null,
                mediaDocId: mediaDocId || null,
                title: title || 'Untitled Document',
                content: localPayload,
                pendingSync: true,
                updatedAt: Date.now()
            }).then(() => setOfflineSavedLocal(true)).catch(() => {});
        }

        if ((typeof navigator !== 'undefined' && !navigator.onLine) || !isAuthenticated) {
            setSaveStatus('offline');
            return;
        }

        setSaveStatus('saving');
        if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);

        autoSaveTimerRef.current = setTimeout(async () => {
            savingRef.current = true;
            try {
                if (!editorRef.current) return;
                const payload = buildWordPayload();
                if (Array.isArray(overrideSuggestions)) {
                    payload.suggestions = overrideSuggestions;
                }

                let activeDocId = docId;
                if (!activeDocId) {
                    activeDocId = await ensureDocumentId(title);
                } else {
                    const putRes = await api.put(`/office/documents/${activeDocId}`, {
                        title,
                        mediaDocId: mediaDocId || undefined,
                        content: payload
                    });
                    if (putRes.data?.data?.id && putRes.data.data.id !== activeDocId) {
                        activeDocId = putRes.data.data.id;
                        setDocId(activeDocId);
                    }
                }

                // In-place auto-sync with media files on 4s idle debounce when linked
                if (mediaDocId && activeDocId) {
                    if (mediaSyncTimerRef.current) clearTimeout(mediaSyncTimerRef.current);
                    mediaSyncTimerRef.current = setTimeout(() => {
                        api.post('/office/documents/save-to-media-files', {
                            docType: 'word',
                            format: 'docx',
                            title,
                            content: payload,
                            documentId: mediaDocId,
                            officeDocId: activeDocId
                        }).catch(() => {});
                    }, 4000);
                }

                setSaveStatus('saved');
                setIsDirty(false);
                setOfflineSavedLocal(false);
                setLastSavedTime(new Date());
                await clearIndexedOfflineDraft('word', draftKey).catch(() => {});
                if (activeDocId && activeDocId !== draftKey) {
                    await clearIndexedOfflineDraft('word', activeDocId).catch(() => {});
                }
            } catch (err) {
                console.error('Auto-sync failed:', err);
                const isOffline = (typeof navigator !== 'undefined' && !navigator.onLine) || !err?.response;
                setSaveStatus(isOffline ? 'offline' : 'error');
            } finally {
                savingRef.current = false;
            }
        }, immediate ? 50 : 1000);
    }, [docId, mediaDocId, activeTabId, title, buildWordPayload, ensureDocumentId, isInitialLoading, isAuthenticated]);

    const handleForceSaveWord = useCallback(async ({ overrideTitle = null, saveToMediaFolder = false } = {}) => {
        if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
        const draftKey = docId || mediaDocId || activeTabId || 'word_active';
        savingRef.current = true;
        try {
            const payload = buildWordPayload();
            const effectiveTitle = String(overrideTitle || title || 'Untitled Document').trim();
            await saveOfflineDraft('word', draftKey, {
                docId: docId || null,
                mediaDocId: mediaDocId || null,
                title: effectiveTitle,
                content: payload,
                pendingSync: true,
                updatedAt: Date.now()
            });
            setOfflineSavedLocal(true);

            if ((typeof navigator !== 'undefined' && !navigator.onLine) || !isAuthenticated) {
                setSaveStatus('offline');
                toast('Offline — document saved locally on this device', { icon: '💾' });
                return docId || null;
            }

            setSaveStatus('saving');
            const activeId = await ensureDocumentId(effectiveTitle, { saveToMediaFolder });
            if (activeId) {
                const putRes = await api.put(`/office/documents/${activeId}`, {
                    title: effectiveTitle,
                    mediaDocId: mediaDocId || undefined,
                    content: payload
                });
                const finalId = putRes.data?.data?.id || activeId;
                if (finalId !== activeId) setDocId(finalId);
            }
            setTitle(effectiveTitle);
            setIsDirty(false);
            setOfflineSavedLocal(false);
            setSaveStatus('saved');
            setLastSavedTime(new Date());
            await clearIndexedOfflineDraft('word', draftKey).catch(() => {});
            toast.success('All changes synced to Cloud');
            return activeId;
        } catch (err) {
            console.error('Sync failed:', err);
            const isOffline = (typeof navigator !== 'undefined' && !navigator.onLine) || !err?.response;
            setSaveStatus(isOffline ? 'offline' : 'error');
            toast[isOffline ? 'success' : 'error'](isOffline ? 'Saved locally — will sync when online' : 'Could not sync to Cloud (saved locally)');
            return null;
        } finally {
            savingRef.current = false;
        }
    }, [docId, mediaDocId, activeTabId, title, isAuthenticated, buildWordPayload, ensureDocumentId]);

    const handleCommitRenameWord = useCallback(async (nextTitle) => {
        const cleanTitle = String(nextTitle || '').trim() || 'Untitled Document';
        const changed = cleanTitle !== title;
        setTitle(cleanTitle);
        setHeaderFooter((prev) => normalizeHeaderFooterConfig(prev, cleanTitle));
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
            console.error('Failed to rename Word document:', err);
            toast.error('Could not rename cloud document');
        }
    }, [docId, mediaDocId, title]);

    // Track online/offline connectivity and auto-flush pending IndexedDB edits on reconnect
    useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const onOnline = () => {
            setIsOnline(true);
            if (isDirtyRef.current || offlineSavedLocal) {
                triggerAutoSave(null, { immediate: true });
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

    const handleToggleRibbonModeWord = useCallback(() => {
        setRibbonMode((prev) => {
            const next = prev === 'classic' ? 'simplified' : 'classic';
            if (typeof window !== 'undefined') {
                try { localStorage.setItem('labrec_word_ribbon_mode', next); } catch {}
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

    const handleEnsureSavedWord = useCallback(async ({ saveToMedia = false } = {}) => {
        const activeId = await ensureDocumentId();
        let resolvedMediaId = mediaDocId;
        const payload = buildWordPayload();
        if (activeId) {
            await api.put(`/office/documents/${activeId}`, { title, content: payload });
        }
        if (saveToMedia && activeId) {
            const mRes = await api.post('/office/documents/save-to-media-files', {
                docType: 'word',
                format: 'docx',
                title,
                content: payload,
                documentId: resolvedMediaId,
                officeDocId: activeId
            });
            if (mRes.data?.success && mRes.data.data?.document?.id) {
                resolvedMediaId = mRes.data.data.document.id;
                setMediaDocId(resolvedMediaId);
            }
        }
        return { docId: activeId, mediaDocId: resolvedMediaId };
    }, [mediaDocId, title, buildWordPayload, ensureDocumentId]);

    const applyTemplateDirect = async (tmplKey, createNew = true) => {
        const { entry: tmpl } = resolveTemplateEntry(tmplKey);
        const defaultSchool = schoolContext?.school?.name || 'Academic Institution';
        const defaultClass = schoolContext?.classes?.[0]?.name || 'Class XII - Lab Batch';
        let storedInstructor = 'Faculty Coordinator';
        if (typeof window !== 'undefined') {
            try {
                const u = JSON.parse(localStorage.getItem('user') || '{}');
                storedInstructor = `${u.firstName || ''} ${u.lastName || ''}`.trim() || storedInstructor;
            } catch {}
        }
        const populatedHtml = tmpl.html
            .replace(/\{\{School_Name\}\}/g, escapeHtml(defaultSchool))
            .replace(/\{\{Class_Name\}\}/g, escapeHtml(defaultClass))
            .replace(/\{\{Date\}\}/g, new Date().toISOString().split('T')[0])
            .replace(/\{\{Instructor_Name\}\}/g, escapeHtml(storedInstructor))
            .replace(/\{\{Student_Name\}\}/g, 'Student Name')
            .replace(/\{\{Roll_Number\}\}/g, '01')
            .replace(/\{\{Reference_Number\}\}/g, `REF/${new Date().getFullYear()}/01`);

        if (createNew) {
            await createFreshWordDoc(tmpl.name, populatedHtml);
        } else if (editorRef.current) {
            editorRef.current.innerHTML = sanitizeWordHtml(renderKatexPlaceholders(populatedHtml));
            updateCounts();
            updateOutline();
            computePagination();
            triggerAutoSave();
        }
        toast.success(`Loaded "${tmpl.name}" template!`);
    };

    // Prepare template with placeholder variables
    const prepareTemplate = (tmplKey) => {
        const { key: resolvedKey, entry: tmpl } = resolveTemplateEntry(tmplKey);
        const matches = tmpl.html.match(/\{\{([a-zA-Z0-9_]+)\}\}/g);
        if (matches && matches.length > 0) {
            const uniqueKeys = Array.from(new Set(matches.map(m => m.replace(/[{}]/g, ''))));
            const initialValues = {};
            const defaultClassName = schoolContext?.classes?.[0]?.name || 'Class XII - Science';
            const defaultSchoolName = schoolContext?.school?.name || 'Academic Institution';
            let storedUserName = 'Faculty / Instructor';
            if (typeof window !== 'undefined') {
                try {
                    const u = JSON.parse(localStorage.getItem('user') || '{}');
                    storedUserName = `${u.firstName || ''} ${u.lastName || ''}`.trim() || storedUserName;
                } catch {}
            }
            uniqueKeys.forEach(k => {
                const lower = k.toLowerCase();
                if (lower.includes('date')) initialValues[k] = new Date().toISOString().split('T')[0];
                else if (lower.includes('school')) initialValues[k] = defaultSchoolName;
                else if (lower.includes('class')) initialValues[k] = defaultClassName;
                else if (lower.includes('instructor')) initialValues[k] = storedUserName;
                else if (lower.includes('reference')) initialValues[k] = `CIR/${new Date().getFullYear()}/01`;
                else if (lower.includes('student')) initialValues[k] = 'Student Name';
                else if (lower.includes('roll')) initialValues[k] = '01';
                else initialValues[k] = '';
            });
            setPendingTemplateKey(resolvedKey);
            setTemplateVariables(initialValues);
            setShowTemplateModal(true);
        } else {
            applyTemplateDirect(resolvedKey, true);
        }
    };

    const applyTemplateWithVariables = async () => {
        if (!pendingTemplateKey) return;
        const { entry: tmpl } = resolveTemplateEntry(pendingTemplateKey);
        let html = tmpl.html;
        Object.entries(templateVariables).forEach(([key, val]) => {
            const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
            html = html.replace(regex, escapeHtml(val || `[${key}]`));
        });

        setShowTemplateModal(false);
        await createFreshWordDoc(tmpl.name, html);
        toast.success(`Loaded "${tmpl.name}" with configured placeholders!`);
    };

    const applyTemplate = (tmplKey) => {
        prepareTemplate(tmplKey);
    };

    // Load or initialize document
    useEffect(() => {
        const loadDocument = async () => {
            if (driveFileIdParam) {
                try {
                    setSaveStatus('saving');
                    toast.loading('Loading document from Google Drive...', { id: 'gdrive-load' });
                    const res = await api.get(`/office/documents/drive/${driveFileIdParam}`);
                    if (res.data?.success && res.data.data) {
                        const d = res.data.data;
                        setTitle(d.title || 'Google Drive Document');
                        setIsDriveFile(true);
                        if (d.content) {
                            applyLoadedContentState(d.content);
                        }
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
            } else if (shareTokenParam || docIdParam) {
                try {
                    let d = null;
                    if (shareTokenParam) {
                        const sharedRes = await api.get(`/office/documents/shared/${shareTokenParam}`);
                        if (sharedRes.data?.success && sharedRes.data.data) {
                            const parsed = sharedRes.data.data;
                            d = {
                                id: parsed.officeDocId,
                                title: parsed.title || 'Shared Document',
                                metadata: parsed.mediaDocId ? { documentId: parsed.mediaDocId } : {},
                                current_content: parsed.content
                            };
                        }
                    } else {
                        let res = await api.get(`/office/documents/${docIdParam}`).catch(() => null);
                        const hasWordContent = Boolean(res?.data?.success && res.data?.data?.current_content);
                        if (!hasWordContent) {
                            const parsedRes = await api.get(`/office/documents/${docIdParam}/download-parsed`).catch(() => null);
                            if (parsedRes?.data?.success && parsedRes.data.data) {
                                const parsed = parsedRes.data.data;
                                d = {
                                    id: parsed.officeDocId || null,
                                    title: parsed.title || 'Document',
                                    metadata: { documentId: parsed.mediaDocId || (!parsed.officeDocId ? docIdParam : null) },
                                    current_content: parsed.content,
                                    updated_at: parsed.updated_at
                                };
                            }
                        } else {
                            d = res.data.data;
                        }
                    }
                    if (d) {
                        const resolvedMedia = d.metadata?.documentId || null;
                        const pendingOffline = await findPendingOfflineDraft('word', {
                            docId: d.id,
                            mediaDocId: resolvedMedia
                        });
                        const serverMs = d.updated_at ? new Date(d.updated_at).getTime() : 0;
                        const useOffline = shouldRestoreOfflineDraft(pendingOffline, serverMs);
                        setTitle((useOffline ? pendingOffline.title : d.title) || 'Untitled Document');
                        setDocId(d.id || null);
                        if (resolvedMedia) setMediaDocId(resolvedMedia);
                        if (useOffline) {
                            applyLoadedContentState(pendingOffline.content || {});
                            setIsDirty(true);
                            setOfflineSavedLocal(true);
                            toast('Restored unsynced offline edits — syncing...', { icon: '🔄' });
                        } else {
                            setIsDirty(false);
                            setSaveStatus('saved');
                            if (d.current_content) {
                                applyLoadedContentState(d.current_content);
                            }
                        }
                    } else {
                        const offlineFallback = await findPendingOfflineDraft('word', { docId: docIdParam, mediaDocId: docIdParam });
                        if (offlineFallback?.content) {
                            setTitle(offlineFallback.title || 'Offline Document');
                            setDocId(offlineFallback.docId || null);
                            if (offlineFallback.mediaDocId) setMediaDocId(offlineFallback.mediaDocId);
                            applyLoadedContentState(offlineFallback.content);
                            setIsDirty(true);
                            setOfflineSavedLocal(true);
                            setSaveStatus('offline');
                            toast('Opened offline cached document — changes will sync when online');
                        }
                    }
                } catch (err) {
                    console.error('Failed to load document:', err);
                    toast.error('Could not load document');
                } finally {
                    setIsInitialLoading(false);
                }
            } else {
                // Only create a DB record immediately if an external import draft is queued
                let importedDraft = null;
                try {
                    const draftRaw = sessionStorage.getItem('office_import_draft');
                    if (draftRaw) {
                        importedDraft = JSON.parse(draftRaw);
                        sessionStorage.removeItem('office_import_draft');
                    }
                } catch (e) {
                    console.error('Failed to parse imported draft:', e);
                }

                if (importedDraft) {
                    try {
                        const targetTitle = importedDraft.title || titleParam || 'Imported Document';
                        const safeHtml = sanitizeWordHtml(importedDraft.html || `<h1>${escapeHtml(targetTitle)}</h1>`);
                        const res = await api.post('/office/documents', {
                            title: targetTitle,
                            docType: 'word',
                            content: { html: safeHtml, plainText: targetTitle }
                        });
                        if (res.data?.success && res.data.data) {
                            const d = res.data.data;
                            setDocId(d.id);
                            setTitle(d.title);
                            setShowWelcomeHub(false);
                            if (typeof window !== 'undefined') {
                                const url = new URL(window.location.href);
                                url.searchParams.set('id', d.id);
                                window.history.replaceState(null, '', url.toString());
                            }
                            applyLoadedContentState({ html: safeHtml });
                        }
                    } catch (err) {
                        console.error('Failed to initialize imported document:', err);
                    }
                }
                setIsInitialLoading(false);
            }
        };

        loadDocument();
    }, [docIdParam, driveFileIdParam, shareTokenParam, titleParam, applyLoadedContentState]);

    const handleSaveToOfficeMediaFiles = async () => {
        try {
            setSaveStatus('saving');
            toast.loading('Saving to Office Media Files/Word Documents...', { id: 'word-media-save' });
            const activeId = await ensureDocumentId();
            const payload = buildWordPayload();
            const res = await api.post('/office/documents/save-to-media-files', {
                docType: 'word',
                format: 'docx',
                title,
                content: payload,
                documentId: mediaDocId,
                officeDocId: activeId
            });
            if (res.data?.success) {
                if (res.data.data?.document?.id) {
                    setMediaDocId(res.data.data.document.id);
                }
                setSaveStatus('saved');
                setLastSavedTime(new Date());
                toast.success('Successfully saved to Office Media Files > Word Documents!', { id: 'word-media-save' });
            } else {
                setSaveStatus('offline');
                toast.error('Failed to save to Office Media Files', { id: 'word-media-save' });
            }
        } catch (err) {
            console.error('Save to media error:', err);
            setSaveStatus('offline');
            toast.error('Could not save to Office Media Files', { id: 'word-media-save' });
        }
    };

    const handleNativeWordUpload = async (file) => {
        if (!file) return;
        const fileName = file.name || 'Imported Document';
        const baseTitle = fileName.replace(/\.[^/.]+$/, '');
        try {
            setIsInitialLoading(true);
            setShowWelcomeHub(false);
            toast.loading(`Importing "${fileName}"...`, { id: 'word-import' });

            if (/\.(docx|doc)$/i.test(fileName)) {
                const formData = new FormData();
                formData.append('file', file);
                const res = await api.post('/office/documents/parse-docx', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' }
                });
                const parsed = res.data?.data;
                if (parsed) {
                    await createFreshWordDoc(parsed.title || baseTitle, parsed.html || `<p>${escapeHtml(parsed.plainText || '')}</p>`);
                    toast.success(`Imported "${fileName}" cleanly!`, { id: 'word-import' });
                    return;
                }
            }

            const text = await file.text();
            const rawHtml = /\.html?$/i.test(fileName)
                ? text
                : `<pre style="white-space: pre-wrap; font-family: inherit;">${escapeHtml(text)}</pre>`;
            await createFreshWordDoc(baseTitle, rawHtml);
            toast.success(`Opened "${fileName}"!`, { id: 'word-import' });
        } catch (err) {
            console.error('Failed to import Word file:', err);
            toast.error(err.response?.data?.message || 'Could not parse imported document', { id: 'word-import' });
        } finally {
            setIsInitialLoading(false);
        }
    };

    const handleOpenOfficeDoc = async (fileItem) => {
        try {
            setIsInitialLoading(true);
            setShowWelcomeHub(false);
            toast.loading(`Opening "${fileItem.name}"...`, { id: 'word-open' });
            if (fileItem.id) {
                const res = await api.get(`/office/documents/${fileItem.id}`).catch(() => null);
                const d = res?.data?.data;
                if (d && d.current_content) {
                    const resolvedMedia = d.metadata?.documentId || null;
                    const pendingOffline = await findPendingOfflineDraft('word', { docId: d.id, mediaDocId: resolvedMedia });
                    const useOffline = shouldRestoreOfflineDraft(pendingOffline, d.updated_at ? new Date(d.updated_at).getTime() : 0);
                    setDocId(d.id);
                    setMediaDocId(resolvedMedia);
                    setTitle((useOffline ? pendingOffline.title : d.title) || fileItem.name);
                    applyLoadedContentState((useOffline ? pendingOffline.content : d.current_content) || {});
                    setIsDirty(Boolean(useOffline));
                    setOfflineSavedLocal(Boolean(useOffline));
                    toast.success(`Opened "${fileItem.name}"!`);
                    return;
                }
                const parsedRes = await api.get(`/office/documents/${fileItem.id}/download-parsed`).catch(() => null);
                const parsed = parsedRes?.data?.data;
                if (parsed) {
                    const officeId = parsed.officeDocId || null;
                    const mId = parsed.mediaDocId || fileItem.id;
                    const pendingOffline = await findPendingOfflineDraft('word', { docId: officeId, mediaDocId: mId });
                    const useOffline = shouldRestoreOfflineDraft(pendingOffline, parsed.updated_at ? new Date(parsed.updated_at).getTime() : 0);
                    setDocId(officeId);
                    setMediaDocId(mId);
                    setTitle((useOffline ? pendingOffline.title : parsed.title) || fileItem.name.replace(/\.[^/.]+$/, ''));
                    applyLoadedContentState((useOffline ? pendingOffline.content : parsed.content) || {});
                    setIsDirty(Boolean(useOffline));
                    setOfflineSavedLocal(Boolean(useOffline));
                    toast.success(`Opened "${fileItem.name}"!`);
                    return;
                }
            }
            if (fileItem.url) {
                const res = await api.get(fileItem.url, { responseType: 'blob' });
                const text = await res.data.text();
                const htmlVal = text.includes('<') ? text : `<p>${escapeHtml(text).replace(/\n/g, '<br/>')}</p>`;
                await createFreshWordDoc(fileItem.name.replace(/\.[^/.]+$/, ''), htmlVal);
                toast.success(`Opened "${fileItem.name}"!`, { id: 'word-open' });
            }
        } catch (err) {
            console.error('Failed to open doc:', err);
            toast.error('Could not open document', { id: 'word-open' });
        } finally {
            setIsInitialLoading(false);
        }
    };

    // Handle editor input (debounces heavy DOM scans & reflows off the active keystroke frame)
    const handleEditorInput = useCallback(() => {
        if (countsTimerRef.current) clearTimeout(countsTimerRef.current);
        countsTimerRef.current = setTimeout(() => {
            updateCounts();
            updateOutline();
            computePagination();
        }, 250);
        triggerAutoSave();
    }, [updateOutline, computePagination, triggerAutoSave]);

    // Execute rich text formatting command (supports selection-scoped CSS commands cleanly)
    const execCmd = useCallback((cmd, val = null) => {
        restoreSelectionRange();
        document.execCommand(cmd, false, val);
        if (editorRef.current) editorRef.current.focus();
        handleEditorInput();
    }, [restoreSelectionRange, handleEditorInput]);

    const applySelectionFontSize = useCallback((ptLabel) => {
        setFontSize(ptLabel);
        restoreSelectionRange();
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && !sel.isCollapsed && editorRef.current?.contains(sel.anchorNode)) {
            const range = sel.getRangeAt(0);
            const span = document.createElement('span');
            span.style.fontSize = ptLabel;
            try {
                span.appendChild(range.extractContents());
                range.insertNode(span);
                sel.removeAllRanges();
                const after = document.createRange();
                after.selectNodeContents(span);
                sel.addRange(after);
            } catch {
                // fallback to base editor font size
            }
        }
        handleEditorInput();
    }, [restoreSelectionRange, handleEditorInput]);

    // Find & Replace across document text nodes safely
    const handleFindNextWord = useCallback(() => {
        if (!findText || !editorRef.current) return;
        const found = typeof window !== 'undefined' && window.find ? window.find(findText, false, false, true, false, false, false) : false;
        if (!found) {
            toast.error(`No matches found for "${findText}"`);
        }
    }, [findText]);

    const handleReplaceAllWord = useCallback(() => {
        if (!findText || !editorRef.current) return;
        const regex = new RegExp(escapeRegExp(findText), 'gi');
        let replaced = 0;
        const walk = document.createTreeWalker(editorRef.current, NodeFilter.SHOW_TEXT, null);
        const nodes = [];
        let n = walk.nextNode();
        while (n) {
            nodes.push(n);
            n = walk.nextNode();
        }
        nodes.forEach((txtNode) => {
            if (regex.test(txtNode.nodeValue || '')) {
                txtNode.nodeValue = (txtNode.nodeValue || '').replace(regex, () => {
                    replaced++;
                    return replaceText;
                });
            }
        });
        if (replaced > 0) {
            handleEditorInput();
            toast.success(`Replaced ${replaced} occurrence(s)`);
        } else {
            toast.error(`No matches found for "${findText}"`);
        }
        setShowFindReplace(false);
    }, [findText, replaceText, handleEditorInput]);

    const handleInsertHyperlink = () => {
        if (!linkUrl.trim()) return;
        restoreSelectionRange();
        const selText = window.getSelection()?.toString()?.trim();
        const anchorText = escapeHtml(linkText.trim() || selText || linkUrl.trim());
        const safeHref = escapeHtml(linkUrl.trim());
        document.execCommand('insertHTML', false, `<a href="${safeHref}" target="_blank" rel="noopener noreferrer" style="color:#2563eb;text-decoration:underline;">${anchorText}</a>`);
        setShowHyperlinkModal(false);
        setLinkUrl('https://');
        setLinkText('');
        handleEditorInput();
        toast.success('Hyperlink inserted');
    };

    const handleUploadImageFile = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                setImageUrl(reader.result);
            }
        };
        reader.readAsDataURL(file);
        e.target.value = '';
    };

    // Insert Table
    const handleInsertTable = () => {
        if (!editorRef.current) return;
        restoreSelectionRange();
        let tableHtml = '<table style="width: 100%; border-collapse: collapse; margin: 16px 0; border: 1px solid #cbd5e1;">';
        for (let r = 0; r < tableRows; r++) {
            tableHtml += '<tr>';
            for (let c = 0; c < tableCols; c++) {
                if (r === 0) {
                    tableHtml += '<th style="border: 1px solid #cbd5e1; padding: 8px 12px; background-color: #f1f5f9; font-weight: bold; text-align: left;">Header</th>';
                } else {
                    tableHtml += '<td style="border: 1px solid #cbd5e1; padding: 8px 12px;">Cell</td>';
                }
            }
            tableHtml += '</tr>';
        }
        tableHtml += '</table><p><br></p>';

        document.execCommand('insertHTML', false, tableHtml);
        setShowTableModal(false);
        handleEditorInput();
        triggerAdditionBadge('Table Inserted', `${tableRows} × ${tableCols} Grid`, 'table');
    };

    // Insert KaTeX Equation
    const handleInsertKatex = () => {
        try {
            restoreSelectionRange();
            const rendered = katex.renderToString(katexInput, {
                displayMode: katexIsBlock,
                throwOnError: false
            });

            const equationWrapper = katexIsBlock
                ? `<div contenteditable="false" data-katex-tex="${katexInput.replace(/"/g, '&quot;')}" style="text-align: center; margin: 16px 0; padding: 12px; background-color: #f8fafc; color: #0f172a; border-radius: 8px; border: 1px solid #e2e8f0;">${rendered}</div><p><br></p>`
                : `<span contenteditable="false" data-katex-tex="${katexInput.replace(/"/g, '&quot;')}" style="padding: 2px 6px; background-color: #f8fafc; color: #0f172a; border-radius: 4px;">${rendered}</span> `;

            document.execCommand('insertHTML', false, equationWrapper);
            setShowKatexModal(false);
            handleEditorInput();
            triggerAdditionBadge('LaTeX Equation Added', 'Mathematical formula inserted', 'katex');
        } catch (err) {
            toast.error('Invalid LaTeX formula');
        }
    };

    // Insert Image (supports File Upload, Alignment, and Percentage Width)
    const handleInsertImage = () => {
        if (!imageUrl) return;
        restoreSelectionRange();
        const alignStyle = imageAlign === 'left' ? 'left' : imageAlign === 'right' ? 'right' : 'center';
        const imgHtml = `
            <figure contenteditable="false" style="text-align: ${alignStyle}; margin: 16px 0;">
                <img src="${imageUrl}" style="width: ${imageWidthPct}%; max-width: 100%; height: auto; border-radius: 8px; border: 1px solid #e2e8f0; display: inline-block;" />
                ${imageCaption ? `<figcaption style="font-size: 11px; color: #64748b; margin-top: 6px;">${escapeHtml(imageCaption)}</figcaption>` : ''}
            </figure><p><br></p>
        `;
        document.execCommand('insertHTML', false, imgHtml);
        setShowImageModal(false);
        setImageUrl('');
        setImageCaption('');
        handleEditorInput();
        triggerAdditionBadge('Image Inserted', imageCaption || 'Illustration embedded', 'image', imageUrl);
    };

    // Insert Page Break (Cmd/Ctrl + Enter)
    const handleInsertPageBreak = useCallback(() => {
        restoreSelectionRange();
        const breakHtml = `<div class="doc-page-break my-8 py-2 text-center text-[11px] text-slate-400 font-mono tracking-widest border-t-2 border-dashed border-slate-300 select-none" contenteditable="false">────── PAGE BREAK ──────</div><p><br></p>`;
        document.execCommand('insertHTML', false, breakHtml);
        handleEditorInput();
        triggerAdditionBadge('Page Break Inserted', 'Document split marker', 'table');
        toast.success('Page break inserted (Cmd/Ctrl+Enter)');
    }, [restoreSelectionRange, handleEditorInput]);

    // Format Painter (capture & apply inline styles)
    const handleToggleFormatPainter = useCallback((sticky = false) => {
        if (formatPainterStyle) {
            setFormatPainterStyle(null);
            return;
        }
        if (typeof window === 'undefined') return;
        const sel = window.getSelection();
        let node = sel?.anchorNode;
        if (node && node.nodeType === 3) node = node.parentElement;
        if (!node || !editorRef.current?.contains(node)) {
            toast('Place cursor inside styled text first, then click Format Painter');
            return;
        }
        const cs = window.getComputedStyle(node);
        setFormatPainterStyle({
            bold: Number(cs.fontWeight) >= 600 || cs.fontWeight === 'bold',
            italic: cs.fontStyle === 'italic',
            underline: String(cs.textDecorationLine || '').includes('underline'),
            strike: String(cs.textDecorationLine || '').includes('line-through'),
            color: cs.color,
            fontFamily: cs.fontFamily?.split(',')[0]?.replace(/['"]/g, '') || 'Inter',
            fontSize: cs.fontSize,
            sticky
        });
        toast.success(sticky ? 'Format Painter locked — drag/select text to paint' : 'Format Painter copied style — select text to apply');
    }, [formatPainterStyle]);

    // Voice Dictation (SpeechRecognition)
    const handleToggleDictation = useCallback(() => {
        if (typeof window === 'undefined') return;
        if (isDictating && recognitionRef.current) {
            try { recognitionRef.current.stop(); } catch {}
            recognitionRef.current = null;
            setIsDictating(false);
            toast('Dictation stopped');
            return;
        }
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRec) {
            toast.error('Voice dictation is not supported in this browser');
            return;
        }
        try {
            const rec = new SpeechRec();
            rec.continuous = true;
            rec.interimResults = false;
            rec.lang = docLanguage === 'hi' ? 'hi-IN' : docLanguage === 'ur' ? 'ur-PK' : `${docLanguage}-${docLanguage.toUpperCase()}`;
            rec.onresult = (event) => {
                let transcript = '';
                for (let i = event.resultIndex; i < event.results.length; i++) {
                    if (event.results[i].isFinal) {
                        transcript += `${event.results[i][0].transcript} `;
                    }
                }
                const clean = transcript.trim();
                if (clean && editorRef.current) {
                    editorRef.current.focus();
                    document.execCommand('insertText', false, `${clean} `);
                    handleEditorInput();
                }
            };
            rec.onerror = () => {
                setIsDictating(false);
                recognitionRef.current = null;
            };
            rec.onend = () => {
                setIsDictating(false);
                recognitionRef.current = null;
            };
            recognitionRef.current = rec;
            rec.start();
            setIsDictating(true);
            toast.success('Dictation active — speak now');
        } catch {
            toast.error('Could not start microphone dictation');
        }
    }, [isDictating, docLanguage, handleEditorInput]);

    // Read Aloud (SpeechSynthesis)
    const handleToggleReadAloud = useCallback(() => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
            toast.error('Read Aloud is not supported in this browser');
            return;
        }
        if (isReadingAloud) {
            window.speechSynthesis.cancel();
            setIsReadingAloud(false);
            return;
        }
        const selText = window.getSelection()?.toString()?.trim();
        const text = selText || editorRef.current?.innerText?.trim() || '';
        if (!text) {
            toast('Nothing to read aloud yet');
            return;
        }
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text.slice(0, 6000));
        utter.lang = docLanguage || 'en';
        utter.onend = () => setIsReadingAloud(false);
        utter.onerror = () => setIsReadingAloud(false);
        setIsReadingAloud(true);
        window.speechSynthesis.speak(utter);
    }, [isReadingAloud, docLanguage]);

    useEffect(() => () => {
        if (recognitionRef.current) {
            try { recognitionRef.current.stop(); } catch {}
        }
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            try { window.speechSynthesis.cancel(); } catch {}
        }
    }, []);

    // Selection Floating Mini-Toolbar + Format Painter applier
    const updateSelectionOverlay = useCallback(() => {
        if (typeof window === 'undefined' || !editorRef.current || isReadingView) {
            setSelectionToolbar(null);
            return;
        }
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
            setSelectionToolbar(null);
            return;
        }
        const range = sel.getRangeAt(0);
        if (!editorRef.current.contains(range.commonAncestorContainer)) {
            setSelectionToolbar(null);
            return;
        }
        const txt = sel.toString().trim();
        if (!txt) {
            setSelectionToolbar(null);
            return;
        }

        // If Format Painter is armed, paint style cleanly onto selection
        if (formatPainterStyle) {
            const safeSpan = document.createElement('span');
            safeSpan.style.fontFamily = formatPainterStyle.fontFamily || 'inherit';
            safeSpan.style.fontSize = formatPainterStyle.fontSize || 'inherit';
            safeSpan.style.color = formatPainterStyle.color || 'inherit';
            if (formatPainterStyle.bold) safeSpan.style.fontWeight = '700';
            if (formatPainterStyle.italic) safeSpan.style.fontStyle = 'italic';
            const dec = [];
            if (formatPainterStyle.underline) dec.push('underline');
            if (formatPainterStyle.strike) dec.push('line-through');
            if (dec.length) safeSpan.style.textDecoration = dec.join(' ');
            safeSpan.textContent = sel.toString();
            range.deleteContents();
            range.insertNode(safeSpan);
            handleEditorInput();
            if (!formatPainterStyle.sticky) setFormatPainterStyle(null);
            setSelectionToolbar(null);
            return;
        }

        const rect = range.getBoundingClientRect();
        if (rect && rect.width > 0) {
            setSelectionToolbar({
                x: Math.max(180, Math.min(window.innerWidth - 180, rect.left + rect.width / 2)),
                y: rect.top > 72 ? rect.top - 48 : rect.bottom + 8,
                text: txt
            });
        }
    }, [isReadingView, formatPainterStyle, handleEditorInput]);

    const handleRunProofingCheck = useCallback(() => {
        const text = editorRef.current?.innerText || '';
        const unresolvedVars = (text.match(/\{\{[^}]+\}\}/g) || []).length;
        const imgs = editorRef.current?.querySelectorAll('img') || [];
        const missingAlt = Array.from(imgs).filter((im) => !im.getAttribute('alt')).length;
        if (unresolvedVars === 0 && missingAlt === 0) {
            toast.success(`Proofing complete: ${wordCount} words checked, 0 issues found!`);
        } else {
            toast(`Proofing check: ${unresolvedVars} unfilled placeholder(s), ${missingAlt} image(s) missing alt text`, { icon: '⚠️' });
        }
    }, [wordCount]);

    // Comprehensive Word 2007 Keydown Handler (tables Tab navigation, formatting, dialogs)
    const handleEditorKeyDown = (e) => {
        const isMod = e.metaKey || e.ctrlKey;
        const lower = e.key.toLowerCase();

        if (e.altKey && !isMod && lower === 'q') {
            e.preventDefault();
            setShowCommandPalette((v) => !v);
            return;
        }
        if (isMod && e.shiftKey && lower === 's') {
            e.preventDefault();
            setShowSaveAsModal(true);
            return;
        }
        if (isMod && e.shiftKey && lower === 'd') {
            e.preventDefault();
            handleToggleDictation();
            return;
        }
        if (isMod && e.altKey && lower === 'm') {
            e.preventDefault();
            setShowCommentsDrawer(true);
            return;
        }
        if (isMod && e.key === 'Enter') {
            e.preventDefault();
            handleInsertPageBreak();
            return;
        }
        if (isMod && lower === 's') {
            e.preventDefault();
            handleForceSaveWord();
            return;
        }
        if (isMod && lower === 'p') {
            e.preventDefault();
            setShowPrintPreview(true);
            return;
        }
        if (isMod && (lower === 'f' || lower === 'h')) {
            e.preventDefault();
            setShowFindReplace(true);
            return;
        }
        if (isMod && lower === 'k') {
            e.preventDefault();
            saveSelectionRange();
            setLinkText(window.getSelection()?.toString() || '');
            setShowHyperlinkModal(true);
            return;
        }
        if (isMod && (e.key === '=' || e.key === '+')) {
            e.preventDefault();
            document.execCommand(e.shiftKey ? 'superscript' : 'subscript', false, null);
            handleEditorInput();
            return;
        }
        if (isMod && e.code === 'Space') {
            e.preventDefault();
            document.execCommand('removeFormat', false, null);
            handleEditorInput();
            return;
        }
        if (isMod && e.altKey && ['1', '2', '3'].includes(e.key)) {
            e.preventDefault();
            document.execCommand('formatBlock', false, `<h${e.key}>`);
            handleEditorInput();
            return;
        }
        if (isMod && e.shiftKey && lower === 'l') {
            e.preventDefault();
            document.execCommand('insertUnorderedList', false, null);
            handleEditorInput();
            return;
        }
        if (isMod && !e.shiftKey && !e.altKey) {
            if (lower === 'l') { e.preventDefault(); document.execCommand('justifyLeft', false, null); handleEditorInput(); return; }
            if (lower === 'e') { e.preventDefault(); document.execCommand('justifyCenter', false, null); handleEditorInput(); return; }
            if (lower === 'r') { e.preventDefault(); document.execCommand('justifyRight', false, null); handleEditorInput(); return; }
            if (lower === 'j') { e.preventDefault(); document.execCommand('justifyFull', false, null); handleEditorInput(); return; }
        }
        if (e.key === 'Tab') {
            const sel = window.getSelection();
            let node = sel?.anchorNode;
            while (node && node !== editorRef.current) {
                if (node.nodeName === 'TD' || node.nodeName === 'TH') {
                    e.preventDefault();
                    const table = node.closest('table');
                    if (table) {
                        const allCells = Array.from(table.querySelectorAll('td, th'));
                        const idx = allCells.indexOf(node);
                        const nextCell = allCells[idx + (e.shiftKey ? -1 : 1)];
                        if (nextCell) {
                            const range = document.createRange();
                            range.selectNodeContents(nextCell);
                            sel.removeAllRanges();
                            sel.addRange(range);
                        }
                    }
                    return;
                }
                node = node.parentNode;
            }
            e.preventDefault();
            document.execCommand(e.shiftKey ? 'outdent' : 'indent', false, null);
            handleEditorInput();
        }
    };

    // Global Window Shortcuts (Save, Print Preview, Find, Shortcuts Overlay) when focus is outside editable canvas
    const globalWordKeyRef = useRef(null);
    globalWordKeyRef.current = (e) => {
        const isMod = e.metaKey || e.ctrlKey;
        const lower = e.key.toLowerCase();
        const activeTag = document.activeElement?.tagName;
        const inForm = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';

        if (e.altKey && !isMod && lower === 'q') {
            e.preventDefault();
            setShowCommandPalette((v) => !v);
            return;
        }
        if (isMod && e.shiftKey && lower === 's') {
            e.preventDefault();
            setShowSaveAsModal(true);
            return;
        }
        if (isMod && e.shiftKey && lower === 'd') {
            e.preventDefault();
            handleToggleDictation();
            return;
        }
        if (isMod && e.altKey && lower === 'm') {
            e.preventDefault();
            setShowCommentsDrawer(true);
            return;
        }
        if (isMod && lower === 's') {
            e.preventDefault();
            handleForceSaveWord();
            return;
        }
        if (isMod && lower === 'p') {
            e.preventDefault();
            setShowPrintPreview(true);
            return;
        }
        if (isMod && (lower === 'f' || lower === 'h')) {
            e.preventDefault();
            setShowFindReplace(true);
            return;
        }
        if ((isMod && e.key === '/') || (e.key === '?' && !inForm && document.activeElement !== editorRef.current)) {
            e.preventDefault();
            setShowShortcutsModal((prev) => !prev);
            return;
        }
        if (e.key === 'Escape' && showShortcutsModal) {
            setShowShortcutsModal(false);
        }
    };
    useEffect(() => {
        const listener = (e) => globalWordKeyRef.current?.(e);
        window.addEventListener('keydown', listener);
        return () => window.removeEventListener('keydown', listener);
    }, []);

    // Insert Automated Table of Contents
    const handleInsertTOC = () => {
        if (!editorRef.current) return;
        restoreSelectionRange();
        const headings = editorRef.current.querySelectorAll('h1, h2, h3');
        if (!headings || headings.length === 0) {
            toast.error('Add H1, H2, or H3 headings first to generate Table of Contents');
            return;
        }
        let tocHtml = `<div class="doc-toc my-6 p-5 rounded-2xl border border-blue-200 bg-blue-50/90 shadow-xs" contenteditable="false">`;
        tocHtml += `<h3 style="margin-top:0; color:#1e40af; font-size:15px; font-weight:bold; border-bottom:1px solid #bfdbfe; padding-bottom:6px; margin-bottom:10px;">Table of Contents</h3>`;
        tocHtml += `<div style="display:flex; flex-direction:column; gap:6px;">`;
        headings.forEach((h, idx) => {
            if (!h.id) h.id = `doc-heading-${idx}`;
            const tag = h.tagName.toLowerCase();
            const indent = tag === 'h1' ? '0px' : tag === 'h2' ? '18px' : '36px';
            const weight = tag === 'h1' ? 'bold' : 'normal';
            const color = tag === 'h1' ? '#1e3a8a' : '#475569';
            tocHtml += `<div style="margin-left:${indent}; font-weight:${weight}; display:flex; justify-content:space-between; align-items:center; font-size:13px;"><a href="#${h.id}" style="color:${color}; text-decoration:none;">${h.innerText || 'Heading'}</a><span style="border-bottom:1px dotted #94a3b8; flex:1; margin:0 8px 3px 8px;"></span><span style="color:#64748b; font-family:monospace; font-size:11px;">#${idx + 1}</span></div>`;
        });
        tocHtml += `</div></div><p><br></p>`;
        document.execCommand('insertHTML', false, tocHtml);
        handleEditorInput();
        triggerAdditionBadge('Table of Contents', `${headings.length} headings indexed`, 'table');
        toast.success(`Inserted Table of Contents with ${headings.length} sections!`);
    };

    // Table Manipulation Tools (Row/Col insert/delete)
    const handleTableAction = (action) => {
        if (!editorRef.current) return;
        const sel = window.getSelection();
        if (!sel || !sel.anchorNode) {
            toast.error('Click inside a table cell first');
            return;
        }
        let cell = sel.anchorNode;
        while (cell && cell.nodeName !== 'TD' && cell.nodeName !== 'TH') {
            if (cell === editorRef.current) { cell = null; break; }
            cell = cell.parentNode;
        }
        if (!cell) {
            toast.error('Place your cursor inside a table cell to use table tools');
            return;
        }
        const row = cell.parentNode;
        const table = row.closest('table');
        if (!table) return;

        const colIdx = Array.from(row.children).indexOf(cell);
        const rowIdx = Array.from(table.rows).indexOf(row);

        if (action === 'insertRowAbove' || action === 'insertRowBelow') {
            const targetIdx = action === 'insertRowAbove' ? rowIdx : rowIdx + 1;
            const newRow = table.insertRow(targetIdx);
            const colsCount = row.children.length;
            for (let i = 0; i < colsCount; i++) {
                const newCell = newRow.insertCell(i);
                newCell.innerHTML = 'Cell';
                newCell.style.border = '1px solid #cbd5e1';
                newCell.style.padding = '8px 12px';
            }
            toast.success('Row inserted');
        } else if (action === 'insertColLeft' || action === 'insertColRight') {
            const targetCol = action === 'insertColLeft' ? colIdx : colIdx + 1;
            Array.from(table.rows).forEach((r, rIndex) => {
                const isHeader = rIndex === 0 && r.children[0]?.nodeName === 'TH';
                const newCell = document.createElement(isHeader ? 'th' : 'td');
                newCell.innerHTML = isHeader ? 'Header' : 'Cell';
                newCell.style.border = '1px solid #cbd5e1';
                newCell.style.padding = '8px 12px';
                if (isHeader) {
                    newCell.style.backgroundColor = '#f1f5f9';
                    newCell.style.fontWeight = 'bold';
                }
                if (targetCol >= r.children.length) {
                    r.appendChild(newCell);
                } else {
                    r.insertBefore(newCell, r.children[targetCol]);
                }
            });
            toast.success('Column inserted');
        } else if (action === 'deleteRow') {
            if (table.rows.length <= 1) {
                table.remove();
                toast.success('Table deleted');
            } else {
                row.remove();
                toast.success('Row deleted');
            }
        } else if (action === 'deleteCol') {
            if (row.children.length <= 1) {
                table.remove();
                toast.success('Table deleted');
            } else {
                Array.from(table.rows).forEach(r => {
                    if (r.children[colIdx]) r.children[colIdx].remove();
                });
                toast.success('Column deleted');
            }
        } else if (action === 'deleteTable') {
            table.remove();
            toast.success('Table deleted');
        }
        handleEditorInput();
    };

    // Insert Mathematical or Typographical Symbol
    const handleInsertSymbol = (symbol) => {
        document.execCommand('insertText', false, symbol);
        setShowSymbolModal(false);
        handleEditorInput();
        toast.success(`Inserted symbol "${symbol}"`);
    };

    // Suggesting / Track Changes Handlers (wraps inline <del>/<ins> anchors in DOM & accepts/rejects in place)
    const handleAddSuggestion = () => {
        if (!newSuggestionText.trim()) return;
        let authorName = 'Instructor';
        if (typeof window !== 'undefined') {
            try {
                const u = JSON.parse(localStorage.getItem('user') || '{}');
                authorName = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email || 'Reviewer';
            } catch {}
        }
        const selectedSnippet = typeof window !== 'undefined'
            ? (window.getSelection()?.toString()?.trim() || suggestionQuote.trim())
            : suggestionQuote.trim();
        const sugId = `sug_${Date.now()}`;

        if (editorRef.current) {
            restoreSelectionRange();
            const sel = window.getSelection();
            const markup = selectedSnippet
                ? `<del class="labdocs-del" data-sug-id="${sugId}">${escapeHtml(selectedSnippet)}</del> <ins class="labdocs-ins" data-sug-id="${sugId}">${escapeHtml(newSuggestionText.trim())}</ins>`
                : `<ins class="labdocs-ins" data-sug-id="${sugId}">${escapeHtml(newSuggestionText.trim())}</ins>`;
            if (sel && sel.rangeCount > 0 && editorRef.current.contains(sel.anchorNode)) {
                document.execCommand('insertHTML', false, markup);
            }
        }

        const newSug = {
            id: sugId,
            type: selectedSnippet ? 'replace' : 'insert',
            quote: selectedSnippet,
            text: newSuggestionText.trim(),
            author: authorName,
            time: formatTime(new Date()),
            status: 'pending'
        };
        const updated = [newSug, ...suggestions];
        setSuggestions(updated);
        setNewSuggestionText('');
        setSuggestionQuote('');
        updateCounts();
        updateOutline();
        computePagination();
        triggerAutoSave(updated);
        toast.success('Track-change suggestion anchored inline');
    };

    const handleAcceptSuggestion = (id) => {
        const sug = suggestions.find(s => s.id === id);
        if (sug && editorRef.current) {
            const dels = editorRef.current.querySelectorAll(`del[data-sug-id="${id}"]`);
            const inss = editorRef.current.querySelectorAll(`ins[data-sug-id="${id}"]`);
            if (dels.length > 0 || inss.length > 0) {
                dels.forEach((d) => d.remove());
                inss.forEach((insEl) => {
                    const txt = document.createTextNode(insEl.textContent || '');
                    insEl.replaceWith(txt);
                });
            } else {
                editorRef.current.focus();
                document.execCommand('insertText', false, ` ${sug.text} `);
            }
            const updated = suggestions.filter(s => s.id !== id);
            setSuggestions(updated);
            updateCounts();
            updateOutline();
            computePagination();
            triggerAutoSave(updated);
            toast.success('Suggestion accepted and committed in place');
        }
    };

    const handleRejectSuggestion = (id) => {
        if (editorRef.current) {
            const dels = editorRef.current.querySelectorAll(`del[data-sug-id="${id}"]`);
            const inss = editorRef.current.querySelectorAll(`ins[data-sug-id="${id}"]`);
            inss.forEach((insEl) => insEl.remove());
            dels.forEach((dEl) => {
                const txt = document.createTextNode(dEl.textContent || '');
                dEl.replaceWith(txt);
            });
        }
        const updated = suggestions.filter(s => s.id !== id);
        setSuggestions(updated);
        updateCounts();
        triggerAutoSave(updated);
        toast.success('Suggestion rejected cleanly');
    };

    // Export Document (flushes current editor content, printSettings, & headerFooter before exporting)
    const handleExport = useCallback(async (format, overridePrintSettings = null) => {
        try {
            if (format === 'pdf') setExportingPdf(true);
            toast.loading(`Generating ${format.toUpperCase()} export...`, { id: 'export-toast' });
            const activeId = await ensureDocumentId();
            if (!activeId) {
                toast.error('Please save or sign in before exporting', { id: 'export-toast' });
                return;
            }
            const payload = buildWordPayload();
            await api.put(`/office/documents/${activeId}`, {
                title,
                content: payload
            });

            const res = await api.post(`/office/documents/${activeId}/export`, {
                format,
                printSettings: overridePrintSettings || printSettings,
                headerFooter
            }, {
                responseType: 'blob'
            });

            const blob = new Blob([res.data]);
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${title.replace(/[^a-zA-Z0-9_.-]/g, '_')}.${format}`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);

            toast.success(`Exported as .${format}!`, { id: 'export-toast' });
        } catch (err) {
            console.error('Export error:', err);
            toast.error('Failed to export document', { id: 'export-toast' });
        } finally {
            setExportingPdf(false);
        }
    }, [ensureDocumentId, buildWordPayload, title, printSettings, headerFooter]);

    const wordPaletteCommands = useMemo(() => [
        { id: 'save', category: 'File', label: 'Sync Now (Cloud & Offline)', shortcut: 'Ctrl+S', keywords: 'save cloud sync offline', onRun: () => handleForceSaveWord() },
        { id: 'rename', category: 'File', label: 'Rename Document', keywords: 'rename title', onRun: () => setOpenRenameSignal((n) => n + 1) },
        { id: 'save-as', category: 'File', label: 'Save As / Save a Copy', shortcut: 'Ctrl+Shift+S', keywords: 'copy folder download', onRun: () => setShowSaveAsModal(true) },
        { id: 'export-pdf', category: 'File', label: 'Export to PDF (.pdf)', keywords: 'pdf download', onRun: () => handleExport('pdf') },
        { id: 'export-docx', category: 'File', label: 'Export to Word (.docx)', keywords: 'word download', onRun: () => handleExport('docx') },
        { id: 'print', category: 'File', label: 'Print Preview & Page Setup', shortcut: 'Ctrl+P', keywords: 'print margins header footer', onRun: () => setShowPrintPreview(true) },
        { id: 'find', category: 'Edit', label: 'Find & Replace', shortcut: 'Ctrl+F', keywords: 'search replace', onRun: () => setShowFindReplace(true) },
        { id: 'painter', category: 'Home', label: 'Toggle Format Painter', keywords: 'copy style brush', onRun: () => handleToggleFormatPainter(false) },
        { id: 'dictate', category: 'Home', label: isDictating ? 'Stop Voice Dictation' : 'Start Voice Dictation', shortcut: 'Ctrl+Shift+D', keywords: 'mic voice speech', onRun: () => handleToggleDictation() },
        { id: 'read-aloud', category: 'View', label: isReadingAloud ? 'Stop Read Aloud' : 'Read Aloud (Immersive Reader)', keywords: 'tts audio listen', onRun: () => handleToggleReadAloud() },
        { id: 'reading-mode', category: 'View', label: isReadingView ? 'Exit Focus / Reading View' : 'Enter Focus / Reading View', keywords: 'focus mode clean view', onRun: () => setIsReadingView((v) => !v) },
        { id: 'comments', category: 'Review', label: 'Toggle Comments Drawer', shortcut: 'Ctrl+Alt+M', keywords: 'comment discussion thread', onRun: () => setShowCommentsDrawer((v) => !v) },
        { id: 'watermark', category: 'Layout', label: 'Page Background Color & Watermark', keywords: 'color tint watermark background', onRun: () => setShowPageDesignModal(true) },
        { id: 'outline', category: 'View', label: 'Toggle Document Outline', keywords: 'toc headings navigation', onRun: () => { setShowOutline((v) => !v); updateOutline(); } },
        { id: 'ribbon', category: 'View', label: ribbonMode === 'classic' ? 'Switch to Simplified Ribbon' : 'Switch to Classic Ribbon', keywords: 'ribbon toolbar layout', onRun: () => handleToggleRibbonModeWord() },
        { id: 'history', category: 'Review', label: 'Open Version History', keywords: 'revisions restore', onRun: () => setShowHistory(true) }
    ], [
        handleForceSaveWord, handleExport, handleToggleFormatPainter, handleToggleDictation,
        isDictating, handleToggleReadAloud, isReadingAloud, isReadingView, updateOutline,
        ribbonMode, handleToggleRibbonModeWord
    ]);

    // AI Academic Copilot
    const handleGenerateCopilot = async () => {
        try {
            setCopilotLoading(true);
            setCopilotPreview(null);
            const clsObj = schoolContext?.classes?.find(c => c.id === copilotClassId);
            const res = await api.post('/ai/office-copilot', {
                docType: 'word',
                mode: copilotMode,
                prompt: copilotPrompt.trim() || `Prepare a comprehensive ${copilotMode.replace(/_/g, ' ')} for ${clsObj?.name || 'our school class'}`,
                context: {
                    classId: copilotClassId,
                    className: clsObj?.name || '',
                    title,
                    plainText: (editorRef.current?.innerText || '').slice(0, 1800)
                }
            });
            if (res.data?.success && res.data.data) {
                setCopilotPreview(res.data.data);
                toast.success('AI draft generated! Review and insert below.');
            } else {
                toast.error('AI Copilot did not return draft content');
            }
        } catch (err) {
            console.error('Copilot error:', err);
            toast.error(err.response?.data?.message || 'AI Copilot request failed');
        } finally {
            setCopilotLoading(false);
        }
    };

    const handleApplyCopilotDraft = async (replaceAll = false) => {
        if (!copilotPreview?.html) return;
        const safeHtml = sanitizeWordHtml(renderKatexPlaceholders(copilotPreview.html));
        if (replaceAll) {
            await createFreshWordDoc(copilotPreview.suggestedTitle || title || 'AI Academic Draft', safeHtml);
        } else if (editorRef.current) {
            editorRef.current.focus();
            document.execCommand('insertHTML', false, `${safeHtml}<p><br></p>`);
            handleEditorInput();
        }
        setShowCopilotModal(false);
        triggerAdditionBadge('AI Copilot Applied', copilotPreview.suggestedTitle || 'Academic Content', 'doc');
    };

    // Live Batch Mail-Merge
    const loadMailMergeRoster = async (clsId) => {
        try {
            setMailMergeLoading(true);
            const res = await api.get('/office/documents/school-dataset', {
                params: { type: 'students', classId: clsId || '' }
            });
            setMailMergeStudents(res.data?.data?.records || []);
        } catch (err) {
            console.error('Failed to load mail merge students:', err);
            toast.error('Could not load student roster');
        } finally {
            setMailMergeLoading(false);
        }
    };

    const handleOpenMailMerge = () => {
        setShowMailMergeModal(true);
        loadMailMergeRoster(mailMergeClassId);
    };

    const substituteStudentTokens = (rawHtml, student) => {
        const clsName = student.className || schoolContext?.classes?.find(c => c.id === mailMergeClassId)?.name || '';
        const schoolName = schoolContext?.school?.name || '';
        const today = new Date().toISOString().split('T')[0];
        return String(rawHtml || '')
            .replace(/\{\{Student_Name\}\}/gi, escapeHtml(student.studentName || 'Student'))
            .replace(/\{\{Roll_Number\}\}/gi, escapeHtml(student.rollNo || ''))
            .replace(/\{\{Admission_No\}\}/gi, escapeHtml(student.admissionNo || ''))
            .replace(/\{\{Class_Name\}\}/gi, escapeHtml(clsName))
            .replace(/\{\{School_Name\}\}/gi, escapeHtml(schoolName))
            .replace(/\{\{Email\}\}/gi, escapeHtml(student.email || ''))
            .replace(/\{\{Phone\}\}/gi, escapeHtml(student.phone || ''))
            .replace(/\{\{Date\}\}/gi, today);
    };

    const handleMergeSingleStudent = (student) => {
        if (!editorRef.current) return;
        const currentHtml = editorRef.current.innerHTML || '';
        const merged = substituteStudentTokens(currentHtml, student);
        editorRef.current.innerHTML = sanitizeWordHtml(merged);
        handleEditorInput();
        setShowMailMergeModal(false);
        toast.success(`Merged placeholders for ${student.studentName}!`);
    };

    const handleGenerateBatchMailMerge = async () => {
        if (!editorRef.current || mailMergeStudents.length === 0) return;
        const templateHtml = editorRef.current.innerHTML || `<p>Notice for {{Student_Name}} ({{Roll_Number}})</p>`;
        const pageBreakMarker = '<div class="doc-page-break my-8 py-2 text-center text-[11px] text-slate-400 font-mono tracking-widest border-t-2 border-dashed border-slate-300 select-none" contenteditable="false">────── PAGE BREAK ──────</div>';
        const batchHtml = mailMergeStudents.map(st => substituteStudentTokens(templateHtml, st)).join(pageBreakMarker);
        await createFreshWordDoc(`${title} (Mail Merge Batch - ${mailMergeStudents.length})`, batchHtml);
        setShowMailMergeModal(false);
        toast.success(`Generated ${mailMergeStudents.length} personalized documents! Use Export > PDF or DOCX.`);
    };

    // Saved Digital Signatures / School Stamps
    const handleOpenSignaturesModal = async () => {
        setShowSignatureModal(true);
        try {
            setSignaturesLoading(true);
            const res = await api.get('/office/documents/signatures');
            setSavedSignatures(res.data?.data || []);
        } catch (err) {
            console.error('Failed to load signatures:', err);
            toast.error('Could not load saved signatures');
        } finally {
            setSignaturesLoading(false);
        }
    };

    const handleInsertSignature = (sig) => {
        if (!editorRef.current || !sig) return;
        const src = sig.dataUrl || sig.url;
        if (!src) return;
        editorRef.current.focus();
        const sigHtml = `
            <div contenteditable="false" style="margin: 18px 0; display: inline-block; text-align: center;">
                <img src="${escapeHtml(src)}" alt="${escapeHtml(sig.name || 'Authorized Signature')}" style="max-height: 72px; width: auto; display: block; margin: 0 auto;" />
                <div style="font-size: 11px; color: #334155; border-top: 1px solid #94a3b8; margin-top: 4px; padding-top: 3px;">${escapeHtml(sig.name || 'Authorized Signatory')}</div>
            </div><p><br></p>
        `;
        document.execCommand('insertHTML', false, sigHtml);
        setShowSignatureModal(false);
        handleEditorInput();
        triggerAdditionBadge('Signature Stamp Inserted', sig.name || 'Official Signature', 'image', src);
    };

    // Send current document outline / content to Live Whiteboard
    const handleSendToWhiteboard = async () => {
        try {
            toast.loading('Preparing whiteboard session...', { id: 'wb-send' });
            const res = await api.post('/whiteboard/files', {
                title: `${title || 'Lesson Notes'} (Whiteboard)`,
                description: (editorRef.current?.innerText || '').slice(0, 500)
            });
            const wbFile = res.data?.data;
            if (wbFile?.id && typeof window !== 'undefined') {
                sessionStorage.setItem('active_whiteboard_file', wbFile.id);
                sessionStorage.setItem('office_import_draft', JSON.stringify({
                    title,
                    plainText: editorRef.current?.innerText || ''
                }));
                toast.success('Opened Whiteboard workspace!', { id: 'wb-send' });
                router.push(`/whiteboard?id=${wbFile.id}`);
            } else {
                toast.error('Could not create whiteboard workspace', { id: 'wb-send' });
            }
        } catch (err) {
            console.error('Whiteboard launch error:', err);
            toast.error(err.response?.data?.message || 'Failed to open Whiteboard', { id: 'wb-send' });
        }
    };

    // Close dropdowns on outer click
    useEffect(() => {
        const closeMenu = () => setActiveMenu(null);
        window.addEventListener('click', closeMenu);
        return () => window.removeEventListener('click', closeMenu);
    }, []);

    return (
        <div className={`min-h-screen flex flex-col font-sans ${isDark ? 'bg-slate-900 text-slate-100' : 'bg-slate-100 text-slate-900'}`}>
            {/* Top Command & Formatting Ribbon */}
            <header className={`print:hidden border-b sticky top-0 z-40 flex flex-col shadow-md pt-10 sm:pt-11 ${
                isDark ? 'border-slate-800 bg-slate-950/95 text-white' : 'border-slate-200 bg-white/95 text-slate-800'
            }`}>
                {/* Upper Meta Row */}
                <div className={`px-4 py-2 flex items-center justify-between gap-2 flex-wrap border-b ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                    <div className="flex items-center gap-2 sm:gap-3">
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
                                isDark ? 'text-blue-300 hover:text-white hover:bg-slate-800' : 'text-blue-600 hover:text-blue-800 hover:bg-blue-50'
                            }`}
                            title="Open Welcome Launchpad & Templates"
                        >
                            <Sparkles size={14} className="text-blue-500" />
                            <span className="hidden sm:inline">New / Templates</span>
                        </button>
                        <OfficeOpenImportMenu
                            currentApp="word"
                            accept=".docx,.doc,.txt,.md,.html"
                            onFileSelected={handleNativeWordUpload}
                            onOpenOfficeDoc={handleOpenOfficeDoc}
                        />
                        <div className={`h-4 w-px ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                        <div className="flex items-center gap-2 min-w-0">
                            <div className="w-7 h-7 rounded-lg bg-blue-500/20 text-blue-500 flex items-center justify-center font-bold text-xs shrink-0" title="LabDocs Word Processor">
                                <FileText size={15} />
                            </div>
                            <span className="text-xs font-bold px-2 py-0.5 rounded bg-blue-500/10 border border-blue-500/30 text-blue-600 dark:text-blue-300 hidden md:inline shrink-0">
                                LabDocs
                            </span>
                            <OfficeTitleBarControl
                                isDark={isDark}
                                title={title}
                                defaultTitle="Untitled Document"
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
                                onCommitRename={handleCommitRenameWord}
                                onRetrySync={() => handleForceSaveWord()}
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

                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                        {/* Tell Me Command Search */}
                        <button
                            type="button"
                            onClick={() => setShowCommandPalette(true)}
                            className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition ${
                                isDark ? 'bg-slate-900 border-slate-700 hover:bg-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-600'
                            }`}
                            title="Tell Me what you want to do (Alt+Q)"
                        >
                            <Search size={12} className="text-blue-500" />
                            <span className="hidden xl:inline">Tell Me</span>
                            <span className="text-[10px] font-mono opacity-60">Alt+Q</span>
                        </button>

                        {/* School Automation Buttons */}
                        <button
                            type="button"
                            onClick={() => setShowCopilotModal(true)}
                            className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition"
                            title="OfficeIntel AI Assistant (Draft lesson plans, question papers, circulars)"
                        >
                            <Wand2 size={13} />
                            <span className="hidden xl:inline">OfficeIntel</span>
                        </button>
                        <button
                            type="button"
                            onClick={handleOpenMailMerge}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                                isDark ? 'bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700' : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                            }`}
                            title="Mail Merge from Live School Class Roster"
                        >
                            <Users size={13} />
                            <span className="hidden xl:inline">Mail Merge</span>
                        </button>
                        <button
                            type="button"
                            onClick={handleOpenSignaturesModal}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                                isDark ? 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700' : 'bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200'
                            }`}
                            title="Insert Saved Official Signature / Stamp"
                        >
                            <PenTool size={13} />
                            <span className="hidden xl:inline">Signature</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowShareModal(true)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                                isDark ? 'bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700' : 'bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200'
                            }`}
                            title="Share with Class, Lab Groups, Teachers, Share Links & Cloud Drive"
                        >
                            <Share2 size={13} />
                            <span className="hidden xl:inline">Share</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowPrintPreview(true)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                                isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                            }`}
                            title="Print Preview & Page Setup (Ctrl+P)"
                        >
                            <Printer size={13} className="text-blue-500" />
                            <span className="hidden xl:inline">Print</span>
                        </button>

                        {/* Unified Collective Export Dropdown */}
                        <div className="relative export-menu-container">
                            <button
                                type="button"
                                onClick={() => setShowExportMenu(!showExportMenu)}
                                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition shadow-xs"
                                title="Export Document in Multiple Formats"
                            >
                                <Download size={13} />
                                <span>Export</span>
                                <ChevronDown size={12} className={`transition-transform duration-150 ${showExportMenu ? 'rotate-180' : ''}`} />
                            </button>

                            {showExportMenu && (
                                <div className={`absolute right-0 top-full mt-1.5 w-56 rounded-xl shadow-xl border z-50 p-1 flex flex-col gap-0.5 animate-in fade-in zoom-in-95 duration-100 ${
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
                                            <span className="text-[10px] text-slate-400 font-normal">CloudVault &gt; Word Documents</span>
                                        </div>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { handleSendToWhiteboard(); setShowExportMenu(false); }}
                                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-violet-500 hover:bg-violet-500/10 flex items-center gap-2 transition"
                                    >
                                        <Presentation size={14} className="shrink-0 text-violet-500" />
                                        <div className="flex flex-col">
                                            <span>Open in Live Whiteboard</span>
                                            <span className="text-[10px] text-slate-400 font-normal">Teach lesson notes live</span>
                                        </div>
                                    </button>
                                    <div className={`h-px my-0.5 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                    <button
                                        type="button"
                                        onClick={() => { handleExport('docx'); setShowExportMenu(false); }}
                                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium hover:bg-blue-500/10 flex items-center gap-2 transition"
                                    >
                                        <FileText size={14} className="text-blue-500 shrink-0" />
                                        <div className="flex flex-col">
                                            <span className="font-semibold">Word Document</span>
                                            <span className="text-[10px] text-slate-400">Word Document (.docx)</span>
                                        </div>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { handleExport('pdf'); setShowExportMenu(false); }}
                                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium hover:bg-rose-500/10 flex items-center gap-2 transition"
                                    >
                                        <FileCode size={14} className="text-rose-500 shrink-0" />
                                        <div className="flex flex-col">
                                            <span className="font-semibold">PDF Document</span>
                                            <span className="text-[10px] text-slate-400">Portable Document (.pdf)</span>
                                        </div>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { handleExport('md'); setShowExportMenu(false); }}
                                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium hover:bg-emerald-500/10 flex items-center gap-2 transition"
                                    >
                                        <FileCode size={14} className="text-emerald-500 shrink-0" />
                                        <div className="flex flex-col">
                                            <span className="font-semibold">Markdown</span>
                                            <span className="text-[10px] text-slate-400">Formatted Text (.md)</span>
                                        </div>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { handleExport('txt'); setShowExportMenu(false); }}
                                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium hover:bg-amber-500/10 flex items-center gap-2 transition"
                                    >
                                        <FileText size={14} className="text-amber-500 shrink-0" />
                                        <div className="flex flex-col">
                                            <span className="font-semibold">Plain Text</span>
                                            <span className="text-[10px] text-slate-400">Unformatted Text (.txt)</span>
                                        </div>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { handleExport('html'); setShowExportMenu(false); }}
                                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium hover:bg-indigo-500/10 flex items-center gap-2 transition"
                                    >
                                        <FileCode size={14} className="text-indigo-500 shrink-0" />
                                        <div className="flex flex-col">
                                            <span className="font-semibold">HTML Web Page</span>
                                            <span className="text-[10px] text-slate-400">Web Document (.html)</span>
                                        </div>
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Comments Drawer Button */}
                        <button
                            type="button"
                            onClick={() => setShowCommentsDrawer((v) => !v)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                                showCommentsDrawer
                                    ? 'bg-emerald-600 text-white'
                                    : isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                            }`}
                            title="Threaded Comments (Ctrl+Alt+M)"
                        >
                            <MessageSquare size={13} className={showCommentsDrawer ? 'text-white' : 'text-emerald-500'} />
                            <span className="hidden md:inline">Comments</span>
                            {unresolvedCommentCount > 0 && (
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-rose-500 text-white font-bold leading-none">
                                    {unresolvedCommentCount}
                                </span>
                            )}
                        </button>

                        {/* Version History Button */}
                        <button
                            type="button"
                            onClick={() => setShowHistory(true)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                                isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-300' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                            }`}
                            title="View Document Version History & Milestones"
                        >
                            <History size={13} className="text-blue-500" />
                            <span className="hidden md:inline">History</span>
                        </button>

                        {/* Mode Selector: Editing vs Suggesting */}
                        <button
                            type="button"
                            onClick={() => {
                                const nextMode = editorMode === 'editing' ? 'suggesting' : 'editing';
                                setEditorMode(nextMode);
                                if (nextMode === 'suggesting') setShowSuggestionsDrawer(true);
                                toast.success(`Switched to ${nextMode === 'editing' ? 'Editing' : 'Suggesting'} Mode`);
                            }}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                                editorMode === 'suggesting'
                                    ? 'bg-amber-500/20 text-amber-500 border border-amber-500/40 font-bold'
                                    : isDark ? 'bg-slate-800 text-slate-300 hover:bg-slate-700' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                            title="Switch between Editing and Suggesting / Track Changes"
                        >
                            <MessageSquare size={13} className={editorMode === 'suggesting' ? 'text-amber-500' : 'text-slate-400'} />
                            <span className="capitalize">{editorMode}</span>
                            {suggestions.length > 0 && (
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-500 text-black font-bold">
                                    {suggestions.length}
                                </span>
                            )}
                        </button>
                    </div>
                </div>

                {/* Lower Menu Bar (File, Edit, Insert, Layout, Templates) */}
                <div className={`px-4 py-1 flex items-center gap-2 text-xs border-b relative ${
                    isDark ? 'bg-slate-900 border-slate-800/80 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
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
                            <div className={`absolute left-0 top-full mt-1 w-56 rounded-xl shadow-2xl py-1 z-50 text-xs animate-in fade-in zoom-in-95 duration-100 border ${
                                isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800 shadow-slate-300/50'
                            }`}>
                                <button onClick={() => { createFreshWordDoc('Untitled Document', '<h1>Untitled Document</h1><p>Start writing here...</p>'); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Plus size={13} /> New Blank Document
                                </button>
                                <button onClick={() => { setOpenRenameSignal((n) => n + 1); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Pencil size={13} /> Rename Document...
                                </button>
                                <button onClick={() => { setShowSaveAsModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span className="flex items-center gap-2"><Copy size={13} className="text-emerald-500" /> Save As / Save a Copy...</span>
                                    <span className="text-[10px] text-slate-400 font-mono">Ctrl+Shift+S</span>
                                </button>
                                <button onClick={() => { handleSaveToOfficeMediaFiles(); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 text-rose-500 font-semibold ${isDark ? 'hover:bg-slate-800' : 'hover:bg-rose-50'}`}>
                                    <Cloud size={13} /> Export to Office Media Files
                                </button>
                                <button onClick={() => { handleOpenMailMerge(); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 text-emerald-500 font-semibold ${isDark ? 'hover:bg-slate-800' : 'hover:bg-emerald-50'}`}>
                                    <Users size={13} /> Batch Mail Merge (Roster)
                                </button>
                                <button onClick={() => { setShowShareModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 text-sky-500 font-semibold ${isDark ? 'hover:bg-slate-800' : 'hover:bg-sky-50'}`}>
                                    <Share2 size={13} /> Share &amp; Collaborate...
                                </button>
                                <div className={`h-px my-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                <button onClick={() => { handleExport('docx'); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Download size={13} /> Download .docx
                                </button>
                                <button onClick={() => { handleExport('pdf'); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Download size={13} /> Download .pdf
                                </button>
                                <button onClick={() => { handleExport('md'); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Download size={13} /> Download .md
                                </button>
                                <div className={`h-px my-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                <button onClick={() => { setShowHeaderFooterModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <LayoutTemplate size={13} className="text-blue-500" /> Headers &amp; Footers...
                                </button>
                                <button onClick={() => { setShowPrintPreview(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span className="flex items-center gap-2"><Printer size={13} /> Print Preview &amp; Setup...</span>
                                    <span className="text-[10px] text-slate-400 font-mono">Ctrl+P</span>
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
                            <div className={`absolute left-0 top-full mt-1 w-48 rounded-xl shadow-2xl py-1 z-50 text-xs animate-in fade-in zoom-in-95 duration-100 border ${
                                isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800 shadow-slate-300/50'
                            }`}>
                                <button onClick={() => execCmd('undo')} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Undo2 size={13} /> Undo (Ctrl+Z)
                                </button>
                                <button onClick={() => execCmd('redo')} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Redo2 size={13} /> Redo (Ctrl+Y)
                                </button>
                                <div className={`h-px my-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                <button onClick={() => { setShowFindReplace(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span className="flex items-center gap-2"><Search size={13} /> Find &amp; Replace</span>
                                    <span className="text-[10px] text-slate-400 font-mono">Ctrl+F</span>
                                </button>
                                <div className={`h-px my-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                <button onClick={() => execCmd('selectAll')} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    Select All (Ctrl+A)
                                </button>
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
                            {t('menu.insert', { ns: 'office', defaultValue: 'Insert' })}
                        </button>
                        {activeMenu === 'insert' && (
                            <div className={`absolute left-0 top-full mt-1 w-56 rounded-xl shadow-2xl py-1 z-50 text-xs animate-in fade-in zoom-in-95 duration-100 border ${
                                isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800 shadow-slate-300/50'
                            }`}>
                                <button onClick={() => { saveSelectionRange(); setShowKatexModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 text-purple-500 font-semibold ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Sigma size={13} /> Math Equation (KaTeX)
                                </button>
                                <button onClick={() => { saveSelectionRange(); setShowTableModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <TableIcon size={13} /> Data Table
                                </button>
                                <button onClick={() => { saveSelectionRange(); setShowImageModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <ImageIcon size={13} /> Image
                                </button>
                                <button onClick={() => { saveSelectionRange(); setLinkText(window.getSelection()?.toString() || ''); setShowHyperlinkModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Link2 size={13} className="text-blue-500" /> Hyperlink (Ctrl+K)
                                </button>
                                <button onClick={() => { saveSelectionRange(); handleOpenSignaturesModal(); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 text-amber-500 font-semibold ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <PenTool size={13} /> Saved Signature / Stamp
                                </button>
                                <div className={`h-px my-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                <button onClick={() => { saveSelectionRange(); setShowHeaderFooterModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <LayoutTemplate size={13} className="text-indigo-500" /> Header &amp; Footer Options...
                                </button>
                                <button onClick={() => { saveSelectionRange(); handleInsertPageBreak(); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Split size={13} className="text-blue-500" /> Page Break (Cmd+Enter)
                                </button>
                                <button onClick={() => { saveSelectionRange(); handleInsertTOC(); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <ListTree size={13} className="text-emerald-500" /> Table of Contents
                                </button>
                                <button onClick={() => { saveSelectionRange(); setShowSymbolModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Sigma size={13} className="text-amber-500" /> Symbols & Math Palette
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Layout Menu */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setActiveMenu(activeMenu === 'layout' ? null : 'layout'); }}
                            className={`px-2 py-0.5 rounded transition ${
                                activeMenu === 'layout'
                                    ? (isDark ? 'bg-slate-800 text-white font-bold' : 'bg-slate-200 text-slate-900 font-bold')
                                    : (isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200')
                            }`}
                        >
                            Layout
                        </button>
                        {activeMenu === 'layout' && (
                            <div className={`absolute left-0 top-full mt-1 w-56 rounded-xl shadow-2xl py-1 z-50 text-xs animate-in fade-in zoom-in-95 duration-100 border ${
                                isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800 shadow-slate-300/50'
                            }`}>
                                <div className="px-3 py-1 text-[10px] font-bold uppercase text-slate-400">Page Margins</div>
                                <button onClick={() => { setMargins('normal'); triggerAutoSave(); }} className={`w-full text-left px-3 py-1 flex items-center justify-between ${margins === 'normal' ? 'font-bold text-blue-500' : ''} ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span>Normal (1.0 in)</span>
                                    {margins === 'normal' && <Check size={12} />}
                                </button>
                                <button onClick={() => { setMargins('narrow'); triggerAutoSave(); }} className={`w-full text-left px-3 py-1 flex items-center justify-between ${margins === 'narrow' ? 'font-bold text-blue-500' : ''} ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span>Narrow (0.5 in)</span>
                                    {margins === 'narrow' && <Check size={12} />}
                                </button>
                                <button onClick={() => { setMargins('wide'); triggerAutoSave(); }} className={`w-full text-left px-3 py-1 flex items-center justify-between ${margins === 'wide' ? 'font-bold text-blue-500' : ''} ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span>Wide (1.5 in)</span>
                                    {margins === 'wide' && <Check size={12} />}
                                </button>
                                <div className={`h-px my-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                <div className="px-3 py-1 text-[10px] font-bold uppercase text-slate-400">Orientation</div>
                                <button onClick={() => { setOrientation('portrait'); setTimeout(() => computePagination(), 50); triggerAutoSave(); }} className={`w-full text-left px-3 py-1 flex items-center justify-between ${orientation === 'portrait' ? 'font-bold text-blue-500' : ''} ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span>Portrait</span>
                                    {orientation === 'portrait' && <Check size={12} />}
                                </button>
                                <button onClick={() => { setOrientation('landscape'); setTimeout(() => computePagination(), 50); triggerAutoSave(); }} className={`w-full text-left px-3 py-1 flex items-center justify-between ${orientation === 'landscape' ? 'font-bold text-blue-500' : ''} ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span>Landscape</span>
                                    {orientation === 'landscape' && <Check size={12} />}
                                </button>
                                <div className={`h-px my-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                <button onClick={() => { setShowHeaderFooter(!showHeaderFooter); triggerAutoSave(); }} className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span>Running Header & Footer</span>
                                    <span className="text-[10px] text-blue-500 font-semibold">{showHeaderFooter ? 'ON' : 'OFF'}</span>
                                </button>
                                <button onClick={() => { setShowHeaderFooterModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <LayoutTemplate size={12} className="text-blue-500" /> Header/Footer All Options...
                                </button>
                                <button onClick={() => { setShowPageDesignModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Droplets size={12} className="text-sky-500" /> Page Color &amp; Watermark...
                                </button>
                                <button onClick={() => { setIsReadingView((v) => !v); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span className="flex items-center gap-2"><Eye size={12} className="text-emerald-500" /> Focus / Reading View</span>
                                    <span className="text-[10px] text-blue-500 font-semibold">{isReadingView ? 'ON' : 'OFF'}</span>
                                </button>
                                <button onClick={() => { handleToggleRibbonModeWord(); setActiveMenu(null); }} className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span>Ribbon Style</span>
                                    <span className="text-[10px] text-blue-500 font-semibold uppercase">{ribbonMode}</span>
                                </button>
                                <div className={`h-px my-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                <div className="px-3 py-1 text-[10px] font-bold uppercase text-slate-400">
                                    {t('language.writingDirection', { ns: 'office', defaultValue: 'Writing Direction' })}
                                </div>
                                <button onClick={() => { setDocDir('ltr'); setTimeout(() => triggerAutoSave(), 0); }} className={`w-full text-left px-3 py-1 flex items-center justify-between ${docDir === 'ltr' ? 'font-bold text-blue-500' : ''} ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span>{t('language.ltr', { ns: 'office', defaultValue: 'Left to Right (LTR)' })}</span>
                                    {docDir === 'ltr' && <Check size={12} />}
                                </button>
                                <button onClick={() => { setDocDir('rtl'); setTimeout(() => triggerAutoSave(), 0); }} className={`w-full text-left px-3 py-1 flex items-center justify-between ${docDir === 'rtl' ? 'font-bold text-blue-500' : ''} ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span>{t('language.rtl', { ns: 'office', defaultValue: 'Right to Left (RTL)' })}</span>
                                    {docDir === 'rtl' && <Check size={12} />}
                                </button>
                                <div className="px-3 py-1.5">
                                    <select
                                        value={docLanguage}
                                        onChange={(e) => {
                                            const nextLang = e.target.value;
                                            setDocLanguage(nextLang);
                                            const meta = SUPPORTED_LANGUAGES.find(l => l.code === nextLang);
                                            setDocDir(meta?.dir === 'rtl' ? 'rtl' : 'ltr');
                                            setTimeout(() => triggerAutoSave(), 0);
                                        }}
                                        aria-label={t('language.docLanguage', { ns: 'office', defaultValue: 'Document Language' })}
                                        className={`w-full text-[11px] rounded px-2 py-1 border ${isDark ? 'bg-slate-950 border-slate-700 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-800'}`}
                                    >
                                        {SUPPORTED_LANGUAGES.map((l) => (
                                            <option key={l.code} value={l.code}>{l.nativeName} ({l.code})</option>
                                        ))}
                                    </select>
                                </div>
                                {isDark && (
                                    <button onClick={() => setDarkPaper((p) => !p)} className={`w-full text-left px-3 py-1.5 flex items-center justify-between ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                        <span>Eye-Comfort Dark Paper</span>
                                        <span className="text-[10px] text-amber-400 font-semibold">{darkPaper ? 'ON' : 'OFF'}</span>
                                    </button>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Academic Templates Menu */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setActiveMenu(activeMenu === 'templates' ? null : 'templates'); }}
                            className={`px-2 py-0.5 rounded transition flex items-center gap-1 font-semibold ${
                                activeMenu === 'templates'
                                    ? (isDark ? 'bg-slate-800 text-blue-400' : 'bg-blue-50 text-blue-600')
                                    : (isDark ? 'text-blue-400 hover:bg-slate-800' : 'text-blue-600 hover:bg-slate-200')
                            }`}
                        >
                            <Sparkles size={12} className="text-amber-400" />
                            <span>Templates</span>
                        </button>
                        {activeMenu === 'templates' && (
                            <div className={`absolute left-0 top-full mt-1 w-64 rounded-xl shadow-2xl py-1 z-50 text-xs animate-in fade-in zoom-in-95 duration-100 border ${
                                isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800 shadow-slate-300/50'
                            }`}>
                                <button onClick={() => { setShowCopilotModal(true); setActiveMenu(null); }} className={`w-full text-left px-3 py-2 flex flex-col border-b ${isDark ? 'border-slate-800 hover:bg-violet-950/40' : 'border-slate-100 hover:bg-violet-50'}`}>
                                    <span className="font-bold text-violet-500 flex items-center gap-1.5"><Wand2 size={12} /> Draft with AI Copilot</span>
                                    <span className="text-[10px] text-slate-400">Lesson plans, quizzes, circulars &amp; manuals</span>
                                </button>
                                <button onClick={() => { applyTemplate('lab-report'); setActiveMenu(null); }} className={`w-full text-left px-3 py-2 flex flex-col ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Lab Experiment Report</span>
                                    <span className="text-[10px] text-slate-400">KVL/KCL KaTeX math, apparatus, observation table</span>
                                </button>
                                <button onClick={() => { applyTemplate('research-paper'); setActiveMenu(null); }} className={`w-full text-left px-3 py-2 flex flex-col ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Academic Research Paper</span>
                                    <span className="text-[10px] text-slate-400">Abstract, KaTeX formulation, benchmark matrix</span>
                                </button>
                                <button onClick={() => { applyTemplate('course-syllabus'); setActiveMenu(null); }} className={`w-full text-left px-3 py-2 flex flex-col ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Course Syllabus &amp; Plan</span>
                                    <span className="text-[10px] text-slate-400">Weekly schedule, practical objectives, rubric</span>
                                </button>
                                <button onClick={() => { applyTemplate('department-notice'); setActiveMenu(null); }} className={`w-full text-left px-3 py-2 flex flex-col ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Official School Notice / Circular</span>
                                    <span className="text-[10px] text-slate-400">Letterhead, ref number, practical schedule</span>
                                </button>
                                <button onClick={() => { applyTemplate('exam_paper'); setActiveMenu(null); }} className={`w-full text-left px-3 py-2 flex flex-col ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>CBSE / Term Exam Paper</span>
                                    <span className="text-[10px] text-slate-400">Sections A, B with KaTeX math &amp; marks</span>
                                </button>
                                <button onClick={() => { applyTemplate('recommendation_letter'); setActiveMenu(null); }} className={`w-full text-left px-3 py-2 flex flex-col ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <span className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Recommendation Letter</span>
                                    <span className="text-[10px] text-slate-400">Formal mail-merge ready academic reference</span>
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {/* Lower Action Formatting Ribbon */}
                {!isReadingView && (
                <div className={`px-4 ${ribbonMode === 'classic' ? 'py-2.5' : 'py-1.5'} flex items-center gap-1 overflow-x-auto hide-scrollbar text-xs ${
                    isDark ? 'bg-slate-900/90 text-slate-300' : 'bg-slate-50/90 text-slate-700'
                }`}>
                    {/* Undo / Redo & Format Painter */}
                    <button
                        type="button"
                        onClick={() => execCmd('undo')}
                        className={`p-1.5 rounded transition ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Undo (Ctrl+Z)"
                    >
                        <Undo2 size={14} />
                    </button>
                    <button
                        type="button"
                        onClick={() => execCmd('redo')}
                        className={`p-1.5 rounded transition ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Redo (Ctrl+Y)"
                    >
                        <Redo2 size={14} />
                    </button>
                    <button
                        type="button"
                        onClick={() => handleToggleFormatPainter(false)}
                        onDoubleClick={() => handleToggleFormatPainter(true)}
                        className={`p-1.5 rounded transition ${
                            formatPainterStyle
                                ? 'bg-amber-500 text-slate-950 font-bold'
                                : isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'
                        }`}
                        title="Format Painter (Click once to copy style; double-click to lock)"
                    >
                        <Paintbrush size={14} />
                    </button>

                    <div className={`h-4 w-px mx-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

                    {/* Font Family Selector */}
                    <select
                        value={fontFamily}
                        onChange={(e) => {
                            setFontFamily(e.target.value);
                            execCmd('fontName', e.target.value);
                        }}
                        className={`border rounded px-2 py-1 text-xs focus:outline-none ${
                            isDark ? 'bg-slate-950 border-slate-700 text-slate-200' : 'bg-white border-slate-300 text-slate-800'
                        }`}
                        title="Document Font Family"
                    >
                        <option value="Inter">Inter</option>
                        <option value="Arial">Arial</option>
                        <option value="Times New Roman">Times New Roman</option>
                        <option value="Georgia">Georgia</option>
                        <option value="Courier New">Courier New</option>
                        <option value="JetBrains Mono">JetBrains Mono</option>
                    </select>

                    {/* Font Size Selector (Selection-scoped + Base Fallback) */}
                    <select
                        value={fontSize}
                        onChange={(e) => applySelectionFontSize(e.target.value)}
                        className={`border rounded px-2 py-1 text-xs focus:outline-none ${
                            isDark ? 'bg-slate-950 border-slate-700 text-slate-200' : 'bg-white border-slate-300 text-slate-800'
                        }`}
                        title="Font Size (Applies to Selection or Document Base)"
                    >
                        {['8pt', '9pt', '10pt', '11pt', '12pt', '14pt', '16pt', '18pt', '24pt', '36pt'].map((sz) => (
                            <option key={sz} value={sz}>{sz.replace('pt', ' pt')}</option>
                        ))}
                    </select>

                    {/* Line Spacing Selector */}
                    <select
                        value={lineSpacing}
                        onChange={(e) => {
                            setLineSpacing(e.target.value);
                            triggerAutoSave();
                        }}
                        className={`border rounded px-2 py-1 text-xs focus:outline-none ${
                            isDark ? 'bg-slate-950 border-slate-700 text-slate-200' : 'bg-white border-slate-300 text-slate-800'
                        }`}
                        title="Line Spacing (Single, 1.15, 1.5, Double)"
                    >
                        <option value="1.0">1.0 Single</option>
                        <option value="1.15">1.15 Line</option>
                        <option value="1.5">1.5 Line</option>
                        <option value="2.0">2.0 Double</option>
                    </select>

                    {/* Headings */}
                    <button
                        type="button"
                        onClick={() => execCmd('formatBlock', '<h1>')}
                        className={`p-1.5 rounded font-bold ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Heading 1 (Ctrl+Alt+1)"
                    >
                        H1
                    </button>
                    <button
                        type="button"
                        onClick={() => execCmd('formatBlock', '<h2>')}
                        className={`p-1.5 rounded font-semibold ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Heading 2 (Ctrl+Alt+2)"
                    >
                        H2
                    </button>
                    <button
                        type="button"
                        onClick={() => execCmd('formatBlock', '<h3>')}
                        className={`p-1.5 rounded font-semibold text-[11px] ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Heading 3 (Ctrl+Alt+3)"
                    >
                        H3
                    </button>

                    <div className={`h-4 w-px mx-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

                    {/* Inline Character Styles */}
                    <button
                        type="button"
                        onClick={() => execCmd('bold')}
                        className={`p-1.5 rounded font-bold ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Bold (Ctrl+B)"
                    >
                        <Bold size={14} />
                    </button>
                    <button
                        type="button"
                        onClick={() => execCmd('italic')}
                        className={`p-1.5 rounded italic ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Italic (Ctrl+I)"
                    >
                        <Italic size={14} />
                    </button>
                    <button
                        type="button"
                        onClick={() => execCmd('underline')}
                        className={`p-1.5 rounded underline ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Underline (Ctrl+U)"
                    >
                        <Underline size={14} />
                    </button>
                    <button
                        type="button"
                        onClick={() => execCmd('strikeThrough')}
                        className={`p-1.5 rounded line-through ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Strikethrough"
                    >
                        <Strikethrough size={14} />
                    </button>
                    <button
                        type="button"
                        onClick={() => execCmd('subscript')}
                        className={`p-1.5 rounded ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Subscript (Ctrl+=)"
                    >
                        <Subscript size={14} />
                    </button>
                    <button
                        type="button"
                        onClick={() => execCmd('superscript')}
                        className={`p-1.5 rounded ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Superscript (Ctrl+Shift+=)"
                    >
                        <Superscript size={14} />
                    </button>
                    <label className={`p-1 rounded flex items-center gap-0.5 cursor-pointer ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-200'}`} title="Text Color">
                        <span className="font-bold text-xs px-0.5" style={{ borderBottom: `2px solid ${textColor}` }}>A</span>
                        <input
                            type="color"
                            value={textColor}
                            onChange={(e) => {
                                setTextColor(e.target.value);
                                execCmd('foreColor', e.target.value);
                            }}
                            className="w-3.5 h-3.5 p-0 border-0 bg-transparent cursor-pointer"
                        />
                    </label>
                    <label className={`p-1 rounded flex items-center gap-0.5 cursor-pointer ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-200'}`} title="Highlight Text">
                        <Highlighter size={13} style={{ color: highlightColor === '#fef08a' ? '#eab308' : highlightColor }} />
                        <input
                            type="color"
                            value={highlightColor}
                            onChange={(e) => {
                                setHighlightColor(e.target.value);
                                execCmd('hiliteColor', e.target.value);
                            }}
                            className="w-3.5 h-3.5 p-0 border-0 bg-transparent cursor-pointer"
                        />
                    </label>
                    <button
                        type="button"
                        onClick={() => execCmd('removeFormat')}
                        className={`p-1.5 rounded ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Clear Formatting (Ctrl+Space)"
                    >
                        <RemoveFormatting size={14} />
                    </button>

                    <div className={`h-4 w-px mx-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

                    {/* Text Alignment */}
                    <button
                        type="button"
                        onClick={() => execCmd('justifyLeft')}
                        className={`p-1.5 rounded ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Align Left"
                    >
                        <AlignLeft size={14} />
                    </button>
                    <button
                        type="button"
                        onClick={() => execCmd('justifyCenter')}
                        className={`p-1.5 rounded ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Align Center"
                    >
                        <AlignCenter size={14} />
                    </button>
                    <button
                        type="button"
                        onClick={() => execCmd('justifyRight')}
                        className={`p-1.5 rounded ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Align Right"
                    >
                        <AlignRight size={14} />
                    </button>
                    <button
                        type="button"
                        onClick={() => execCmd('justifyFull')}
                        className={`p-1.5 rounded ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Justify"
                    >
                        <AlignJustify size={14} />
                    </button>

                    <div className={`h-4 w-px mx-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

                    {/* Lists */}
                    <button
                        type="button"
                        onClick={() => execCmd('insertUnorderedList')}
                        className={`p-1.5 rounded ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Bulleted List"
                    >
                        <List size={14} />
                    </button>
                    <button
                        type="button"
                        onClick={() => execCmd('insertOrderedList')}
                        className={`p-1.5 rounded ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Numbered List"
                    >
                        <ListOrdered size={14} />
                    </button>
                    <button
                        type="button"
                        onClick={() => execCmd('indent')}
                        className={`p-1.5 rounded ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Increase Indent"
                    >
                        <Indent size={14} />
                    </button>
                    <button
                        type="button"
                        onClick={() => execCmd('outdent')}
                        className={`p-1.5 rounded ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Decrease Indent"
                    >
                        <Outdent size={14} />
                    </button>

                    <div className={`h-4 w-px mx-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

                    {/* Hyperlink */}
                    <button
                        type="button"
                        onClick={() => { saveSelectionRange(); setLinkText(window.getSelection()?.toString() || ''); setShowHyperlinkModal(true); }}
                        className={`p-1.5 rounded ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Insert Hyperlink (Ctrl+K)"
                    >
                        <Link2 size={14} className="text-blue-500" />
                    </button>

                    {/* Find & Replace */}
                    <button
                        type="button"
                        onClick={() => setShowFindReplace(true)}
                        className={`p-1.5 rounded ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Find & Replace (Ctrl+F / H)"
                    >
                        <Search size={14} />
                    </button>

                    {/* Headers & Footers Quick Button */}
                    <button
                        type="button"
                        onClick={() => setShowHeaderFooterModal(true)}
                        className={`px-2 py-1 rounded flex items-center gap-1 font-medium ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Configure 3-Zone Headers, Footers & Page Numbers"
                    >
                        <LayoutTemplate size={14} className="text-indigo-500" />
                        <span className="hidden xl:inline">H&amp;F</span>
                    </button>

                    {isDark && (
                        <button
                            type="button"
                            onClick={() => setDarkPaper((p) => !p)}
                            className={`px-2 py-1 rounded flex items-center gap-1 font-medium ${
                                darkPaper ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'text-slate-300 hover:bg-slate-800'
                            }`}
                            title="Toggle Eye-Comfort Dark Paper vs Daylight White Paper"
                        >
                            {darkPaper ? <Moon size={13} /> : <Sun size={13} />}
                            <span className="hidden xl:inline">{darkPaper ? 'Dark Paper' : 'White Paper'}</span>
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => setShowShortcutsModal(true)}
                        className={`p-1.5 rounded ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Keyboard Shortcuts (Shift+? / Ctrl+/)"
                    >
                        <Keyboard size={14} className="text-blue-500" />
                    </button>

                    <div className={`h-4 w-px mx-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

                    {/* Page Break */}
                    <button
                        type="button"
                        onClick={handleInsertPageBreak}
                        className={`px-2 py-1 rounded flex items-center gap-1 font-medium ${isDark ? 'text-blue-400 hover:bg-slate-800' : 'text-blue-600 hover:bg-slate-200'}`}
                        title="Insert Page Break (Cmd+Enter)"
                    >
                        <Split size={14} />
                        <span className="hidden lg:inline">Break</span>
                    </button>

                    {/* Table Tools Dropdown */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => setShowTableTools(!showTableTools)}
                            className={`px-2 py-1 rounded flex items-center gap-1 font-medium ${
                                showTableTools
                                    ? 'bg-emerald-500/20 text-emerald-400 font-bold'
                                    : isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'
                            }`}
                            title="Table Editing & Row/Col Actions"
                        >
                            <TableIcon size={14} className="text-emerald-500" />
                            <span className="hidden md:inline">Table Tools</span>
                        </button>
                        {showTableTools && (
                            <div className={`absolute left-0 top-full mt-1 w-48 rounded-xl shadow-2xl py-1 z-50 text-xs border ${
                                isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800 shadow-slate-300/50'
                            }`}>
                                <button onClick={() => { setShowTableModal(true); setShowTableTools(false); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Plus size={13} className="text-emerald-500" /> New Table Grid
                                </button>
                                <div className={`h-px my-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                <button onClick={() => { handleTableAction('insertRowAbove'); setShowTableTools(false); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Rows size={13} /> Insert Row Above
                                </button>
                                <button onClick={() => { handleTableAction('insertRowBelow'); setShowTableTools(false); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Rows size={13} /> Insert Row Below
                                </button>
                                <button onClick={() => { handleTableAction('insertColLeft'); setShowTableTools(false); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Columns size={13} /> Insert Column Left
                                </button>
                                <button onClick={() => { handleTableAction('insertColRight'); setShowTableTools(false); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Columns size={13} /> Insert Column Right
                                </button>
                                <div className={`h-px my-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                <button onClick={() => { handleTableAction('deleteRow'); setShowTableTools(false); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 text-rose-400 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Trash2 size={13} /> Delete Row
                                </button>
                                <button onClick={() => { handleTableAction('deleteCol'); setShowTableTools(false); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 text-rose-400 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Trash2 size={13} /> Delete Column
                                </button>
                                <button onClick={() => { handleTableAction('deleteTable'); setShowTableTools(false); }} className={`w-full text-left px-3 py-1.5 flex items-center gap-2 text-rose-500 font-bold ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                    <Trash2 size={13} /> Delete Full Table
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Table of Contents */}
                    <button
                        type="button"
                        onClick={handleInsertTOC}
                        className={`px-2 py-1 rounded flex items-center gap-1 ${isDark ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Insert Automated Table of Contents"
                    >
                        <ListTree size={14} className="text-emerald-500" />
                        <span className="hidden md:inline">TOC</span>
                    </button>

                    {/* KaTeX Math Formula */}
                    <button
                        type="button"
                        onClick={() => { saveSelectionRange(); setShowKatexModal(true); }}
                        className={`px-2 py-1 rounded flex items-center gap-1 ${isDark ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Insert KaTeX Mathematical Formula"
                    >
                        <Sigma size={14} className="text-purple-500" />
                        <span className="hidden md:inline">Formula</span>
                    </button>

                    {/* Symbol Palette */}
                    <button
                        type="button"
                        onClick={() => { saveSelectionRange(); setShowSymbolModal(true); }}
                        className={`px-2 py-1 rounded flex items-center gap-1 ${isDark ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Symbol & Math Palette (±, ×, ÷, ∑, ∫, √, π, α, Ω)"
                    >
                        <span className="text-amber-500 font-bold font-serif">Ω</span>
                        <span className="hidden md:inline">Symbols</span>
                    </button>

                    {/* Image */}
                    <button
                        type="button"
                        onClick={() => { saveSelectionRange(); setShowImageModal(true); }}
                        className={`px-2 py-1 rounded flex items-center gap-1 ${isDark ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Insert Image"
                    >
                        <ImageIcon size={14} className="text-amber-500" />
                        <span className="hidden md:inline">Image</span>
                    </button>

                    <div className={`h-4 w-px mx-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

                    {/* Document Outline Toggle */}
                    <button
                        type="button"
                        onClick={() => {
                            setShowOutline(!showOutline);
                            updateOutline();
                        }}
                        className={`px-2.5 py-1 rounded text-xs flex items-center gap-1.5 transition ${
                            showOutline
                                ? 'bg-blue-600 text-white font-semibold'
                                : (isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200')
                        }`}
                        title="Toggle Document Outline / Table of Contents"
                    >
                        <BookOpen size={13} className={showOutline ? 'text-white' : 'text-blue-500'} />
                        <span className="hidden sm:inline">Outline</span>
                    </button>

                    <div className={`h-4 w-px mx-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

                    {/* Column Layout */}
                    <div className={`flex items-center border rounded p-0.5 text-[11px] ${
                        isDark ? 'bg-slate-900 border-slate-700/80' : 'bg-slate-100 border-slate-300'
                    }`}>
                        <button
                            type="button"
                            onClick={() => setColumnCount(1)}
                            className={`px-2 py-0.5 rounded transition ${columnCount === 1 ? 'bg-blue-600 text-white font-bold' : (isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900')}`}
                            title="Single Column Layout"
                        >
                            1 Col
                        </button>
                        <button
                            type="button"
                            onClick={() => setColumnCount(2)}
                            className={`px-2 py-0.5 rounded transition ${columnCount === 2 ? 'bg-blue-600 text-white font-bold' : (isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900')}`}
                            title="Two Column Layout (Research Paper / Exam Paper)"
                        >
                            2 Col
                        </button>
                        <button
                            type="button"
                            onClick={() => setColumnCount(3)}
                            className={`px-2 py-0.5 rounded transition ${columnCount === 3 ? 'bg-blue-600 text-white font-bold' : (isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900')}`}
                            title="Three Column Newsletter Layout"
                        >
                            3 Col
                        </button>
                    </div>

                    <div className={`h-4 w-px mx-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

                    {/* Voice Dictate, Read Aloud, Page Design & Ribbon Switcher */}
                    <button
                        type="button"
                        onClick={handleToggleDictation}
                        className={`px-2 py-1 rounded flex items-center gap-1 transition shrink-0 ${
                            isDictating
                                ? 'bg-rose-600 text-white font-semibold animate-pulse'
                                : isDark ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'
                        }`}
                        title="Voice Dictate (Ctrl+Shift+D)"
                    >
                        {isDictating ? <MicOff size={13} /> : <Mic size={13} className="text-rose-500" />}
                        <span className="hidden lg:inline">{isDictating ? 'Listening' : 'Dictate'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleToggleReadAloud}
                        className={`px-2 py-1 rounded flex items-center gap-1 transition shrink-0 ${
                            isReadingAloud
                                ? 'bg-indigo-600 text-white font-semibold'
                                : isDark ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'
                        }`}
                        title="Immersive Read Aloud"
                    >
                        {isReadingAloud ? <VolumeX size={13} /> : <Volume2 size={13} className="text-indigo-500" />}
                        <span className="hidden lg:inline">{isReadingAloud ? 'Stop' : 'Read Aloud'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowPageDesignModal(true)}
                        className={`px-2 py-1 rounded flex items-center gap-1 transition shrink-0 ${
                            watermarkText || pageColor !== '#ffffff'
                                ? 'text-sky-500 font-semibold'
                                : isDark ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'
                        }`}
                        title="Page Color & Watermark"
                    >
                        <Droplets size={13} className="text-sky-500" />
                        <span className="hidden xl:inline">Watermark</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setIsReadingView(true)}
                        className={`px-2 py-1 rounded flex items-center gap-1 transition shrink-0 ${isDark ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-200'}`}
                        title="Focus / Reading View"
                    >
                        <Eye size={13} className="text-emerald-500" />
                        <span className="hidden xl:inline">Focus</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleToggleRibbonModeWord}
                        title={ribbonMode === 'classic' ? 'Switch to Simplified Ribbon' : 'Switch to Classic Ribbon'}
                        className={`ml-auto px-2 py-1 rounded border text-[10px] font-semibold flex items-center gap-1 shrink-0 transition ${
                            ribbonMode === 'classic'
                                ? 'border-blue-500/40 bg-blue-500/10 text-blue-500'
                                : isDark ? 'border-slate-800 text-slate-400 hover:bg-slate-800' : 'border-slate-300 text-slate-600 hover:bg-slate-200'
                        }`}
                    >
                        <ChevronDown size={11} className={ribbonMode === 'classic' ? 'rotate-180 transition-transform' : 'transition-transform'} />
                        <span>{ribbonMode === 'classic' ? 'Classic' : 'Simplified'}</span>
                    </button>
                </div>
                )}
            </header>

            {/* Multi-Document Office Tab Bar */}
            <OfficeTabBar
                tabs={tabs}
                activeTabId={activeTabId}
                appType="word"
                onSelectTab={handleSelectTab}
                onAddTab={handleAddTab}
                onCloseTab={handleCloseTab}
                className="print:hidden"
            />

            {/* Main Document Workspace */}
            <div className="flex-1 flex overflow-hidden">
                {/* Collapsible Document Outline / Table of Contents */}
                {showOutline && (
                    <aside className={`print:hidden w-64 border-r flex flex-col shrink-0 z-20 text-xs shadow-lg animate-in slide-in-from-left duration-200 ${
                        isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-800'
                    }`}>
                        <div className={`p-3 border-b flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <h4 className={`font-bold flex items-center gap-1.5 uppercase tracking-wider text-[11px] ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                <BookOpen size={13} className="text-blue-500" />
                                Document Outline
                            </h4>
                            <button
                                type="button"
                                onClick={() => setShowOutline(false)}
                                className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}
                            >
                                <X size={14} />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-3 space-y-1">
                            {outlineHeadings.length === 0 ? (
                                <p className="text-slate-400 text-[11px] italic">No headings found in document. Add H1, H2, or H3 headings to populate table of contents.</p>
                            ) : (
                                outlineHeadings.map((h, i) => (
                                    <button
                                        key={i}
                                        type="button"
                                        onClick={() => scrollToHeading(h.id)}
                                        className={`w-full text-left truncate py-1.5 px-2 rounded transition block ${
                                            isDark ? 'hover:bg-slate-800 text-slate-300 hover:text-white' : 'hover:bg-slate-100 text-slate-700 hover:text-slate-900'
                                        } ${
                                            h.tag === 'h1' ? 'font-bold text-blue-500' : h.tag === 'h2' ? `pl-4 font-semibold ${isDark ? 'text-slate-200' : 'text-slate-700'}` : `pl-6 text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`
                                        }`}
                                        title={h.text}
                                    >
                                        {h.text}
                                    </button>
                                ))
                            )}
                        </div>
                    </aside>
                )}

                {/* Document Canvas Workspace */}
                <main
                    ref={workspaceScrollRef}
                    onScroll={() => {
                        computePagination();
                        setSelectionToolbar(null);
                    }}
                    className={`flex-1 overflow-y-auto p-4 sm:p-8 flex flex-col items-center relative ${
                        isDark ? 'bg-slate-950/90' : 'bg-slate-200/70'
                    }`}
                >
                    {isReadingView && (
                        <div className={`print:hidden sticky top-2 z-30 mb-4 px-4 py-1.5 rounded-full border shadow-xl flex items-center gap-3 text-xs backdrop-blur-md ${
                            isDark ? 'bg-slate-900/95 border-slate-700 text-slate-100' : 'bg-white/95 border-slate-300 text-slate-800'
                        }`}>
                            <span className="font-bold flex items-center gap-1.5 text-emerald-500">
                                <Eye size={13} /> Reading View
                            </span>
                            <button
                                type="button"
                                onClick={handleToggleReadAloud}
                                className="px-2 py-0.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-1"
                            >
                                {isReadingAloud ? <VolumeX size={12} /> : <Volume2 size={12} />}
                                {isReadingAloud ? 'Stop Reading' : 'Read Aloud'}
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsReadingView(false)}
                                className="px-2.5 py-0.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-semibold"
                            >
                                Exit Reading View
                            </button>
                        </div>
                    )}

                    {/* Floating Selection Mini-Toolbar */}
                    {selectionToolbar && (
                        <div
                            style={{ left: `${selectionToolbar.x}px`, top: `${selectionToolbar.y}px` }}
                            onMouseDown={(e) => e.preventDefault()}
                            className={`print:hidden fixed -translate-x-1/2 z-50 px-2 py-1 rounded-xl border shadow-2xl flex items-center gap-0.5 text-xs ${
                                isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
                            }`}
                        >
                            <button type="button" onClick={() => execCmd('bold')} title="Bold" className="p-1.5 rounded hover:bg-blue-500/15"><Bold size={13} /></button>
                            <button type="button" onClick={() => execCmd('italic')} title="Italic" className="p-1.5 rounded hover:bg-blue-500/15"><Italic size={13} /></button>
                            <button type="button" onClick={() => execCmd('underline')} title="Underline" className="p-1.5 rounded hover:bg-blue-500/15"><Underline size={13} /></button>
                            <button type="button" onClick={() => execCmd('hiliteColor', highlightColor)} title="Highlight" className="p-1.5 rounded hover:bg-amber-500/20"><Highlighter size={13} className="text-amber-500" /></button>
                            <button type="button" onClick={() => execCmd('formatBlock', '<h1>')} title="Heading 1" className="px-1.5 py-1 rounded font-bold hover:bg-blue-500/15">H1</button>
                            <button type="button" onClick={() => execCmd('formatBlock', '<h2>')} title="Heading 2" className="px-1.5 py-1 rounded font-bold hover:bg-blue-500/15">H2</button>
                            <button type="button" onClick={() => execCmd('insertUnorderedList')} title="Bullet List" className="p-1.5 rounded hover:bg-blue-500/15"><List size={13} /></button>
                            <button
                                type="button"
                                onClick={() => {
                                    saveSelectionRange();
                                    setLinkText(selectionToolbar.text || '');
                                    setSelectionToolbar(null);
                                    setShowHyperlinkModal(true);
                                }}
                                title="Insert Link"
                                className="p-1.5 rounded hover:bg-blue-500/15"
                            >
                                <Link2 size={13} className="text-blue-500" />
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setCommentAnchorDraft(selectionToolbar.text || '');
                                    setSelectionToolbar(null);
                                    setShowCommentsDrawer(true);
                                }}
                                title="New Comment on Selection"
                                className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1 ml-0.5"
                            >
                                <MessageSquare size={11} /> Comment
                            </button>
                        </div>
                    )}

                    {/* Realistic Paginated Document Container (explicit LTR/RTL document isolation) */}
                    <div
                        dir={docDir}
                        lang={docLanguage}
                        style={{
                            zoom: `${zoomLevel}%`,
                            ...(darkPaper && isDark ? {} : { backgroundColor: pageColor || '#ffffff' })
                        }}
                        className={`doc-paper-sheet relative ${docDir === 'ltr' ? 'office-ltr-isolate' : 'office-rtl-auto'} ${darkPaper && isDark ? 'doc-paper-dark' : ''} w-full bg-white text-slate-900 shadow-2xl rounded-sm flex flex-col focus-within:ring-2 focus-within:ring-blue-500/40 transition duration-200 ${
                        orientation === 'portrait' ? 'max-w-[850px] min-h-[1100px]' : 'max-w-[1150px] min-h-[800px]'
                    } ${
                        margins === 'narrow' ? 'p-6 sm:p-8' : margins === 'wide' ? 'p-16 sm:p-24' : 'p-12 sm:p-16'
                    }`}>
                        {watermarkText && (
                            <div
                                aria-hidden="true"
                                className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden z-0"
                            >
                                <span className="text-5xl sm:text-6xl font-black uppercase tracking-[0.25em] -rotate-30 text-slate-900/[0.06] whitespace-nowrap">
                                    {watermarkText}
                                </span>
                            </div>
                        )}
                        {/* Running Document Header (3-zone synchronized with Header/Footer Modal) */}
                        {showHeaderFooter && headerFooter.enabled && (() => {
                            const activeBands = resolvePageHeaderFooterBands(headerFooter, currentPage, totalPages, {
                                title,
                                sheetName: 'Document',
                                schoolName: schoolContext?.school?.code || schoolContext?.school?.name || 'LAB-DOC',
                                authorName: [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Instructor'
                            });
                            return (
                                <div
                                    onDoubleClick={() => setShowHeaderFooterModal(true)}
                                    className="border-b border-slate-200 pb-2 mb-6 flex items-center justify-between text-[11px] text-slate-500 font-medium select-none cursor-pointer gap-2"
                                    title="Double-click to configure all 3-zone Header & Footer options"
                                >
                                    <span className="flex-1 truncate text-left">{activeBands.header.left || headerText}</span>
                                    <span className="flex-1 truncate text-center font-semibold">{activeBands.header.center}</span>
                                    <span className="flex-1 truncate text-right font-mono text-[10px]">
                                        {activeBands.header.right || `${schoolContext?.school?.code || 'LAB-DOC'} • ${new Date().getFullYear()}`}
                                    </span>
                                </div>
                            );
                        })()}

                        {/* Editable Content Region */}
                        <div
                            ref={editorRef}
                            contentEditable={!isReadingView}
                            dir={docDir}
                            lang={docLanguage}
                            suppressContentEditableWarning
                            onInput={handleEditorInput}
                            onMouseUp={() => {
                                saveSelectionRange();
                                updateSelectionOverlay();
                            }}
                            onKeyUp={() => {
                                saveSelectionRange();
                                updateSelectionOverlay();
                            }}
                            onKeyDown={handleEditorKeyDown}
                            className={`labdocs-prose relative z-[1] flex-1 focus:outline-none font-sans max-w-none min-h-[900px] ${formatPainterStyle ? 'cursor-crosshair' : ''} ${darkPaper && isDark ? 'text-slate-100' : 'text-slate-900'}`}
                            style={{
                                fontFamily,
                                fontSize,
                                minHeight: '900px',
                                lineHeight: lineSpacing,
                                columnCount: columnCount,
                                columnGap: '2.5rem',
                                columnRule: columnCount > 1 ? '1px dashed #cbd5e1' : 'none'
                            }}
                        />

                        {/* Running Document Footer with 3-zone tokens & Real Live Page Numbers */}
                        {showHeaderFooter && headerFooter.enabled && (() => {
                            const activeBands = resolvePageHeaderFooterBands(headerFooter, currentPage, totalPages, {
                                title,
                                sheetName: 'Document',
                                schoolName: schoolContext?.school?.code || schoolContext?.school?.name || 'LAB-DOC',
                                authorName: [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Instructor'
                            });
                            return (
                                <div
                                    onDoubleClick={() => setShowHeaderFooterModal(true)}
                                    className="border-t border-slate-200 pt-3 mt-8 flex items-center justify-between text-[11px] text-slate-500 font-medium select-none cursor-pointer gap-2"
                                    title="Double-click to configure Footer options & page numbering"
                                >
                                    <span className="flex-1 truncate text-left">{activeBands.footer.left || footerText}</span>
                                    <span className="flex-1 truncate text-center">{activeBands.footer.center}</span>
                                    <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold border border-slate-200 shrink-0">
                                        {activeBands.footer.right || `Page ${currentPage} of ${totalPages}`}
                                    </span>
                                </div>
                            );
                        })()}
                    </div>
                </main>

                {/* Suggesting / Track Changes Side Drawer */}
                {showSuggestionsDrawer && (
                    <aside className={`w-80 border-l flex flex-col shrink-0 z-20 text-xs shadow-xl animate-in slide-in-from-right duration-200 ${
                        isDark ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-800'
                    }`}>
                        <div className={`p-3 border-b flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <div className="flex items-center gap-2">
                                <MessageSquare size={14} className="text-amber-500" />
                                <h4 className="font-bold text-xs uppercase tracking-wider">Review &amp; Suggestions</h4>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowSuggestionsDrawer(false)}
                                className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}
                            >
                                <X size={14} />
                            </button>
                        </div>

                        {/* Add Suggestion Input */}
                        <div className={`p-3 border-b space-y-2 ${isDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-slate-50'}`}>
                            <label className="text-[10px] uppercase font-bold text-slate-400">Anchored Phrase (Optional)</label>
                            <input
                                type="text"
                                value={suggestionQuote}
                                onChange={(e) => setSuggestionQuote(e.target.value)}
                                placeholder="Select text in doc or type target phrase..."
                                className={`w-full px-2 py-1.5 rounded-lg border text-xs focus:outline-none focus:border-amber-500 ${
                                    isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                                }`}
                            />
                            <label className="text-[10px] uppercase font-bold text-slate-400 block">Suggested Edit / Review Note</label>
                            <textarea
                                rows={2}
                                value={newSuggestionText}
                                onChange={(e) => setNewSuggestionText(e.target.value)}
                                placeholder="Type suggested wording change or revision..."
                                className={`w-full p-2 rounded-lg border text-xs focus:outline-none focus:border-amber-500 ${
                                    isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                                }`}
                            />
                            <button
                                type="button"
                                onClick={handleAddSuggestion}
                                className="w-full py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow"
                            >
                                Submit Suggestion
                            </button>
                        </div>

                        {/* Suggestions List */}
                        <div className="flex-1 overflow-y-auto p-3 space-y-3">
                            {suggestions.length === 0 ? (
                                <p className="text-slate-400 text-center py-6 italic text-[11px]">
                                    No pending suggestions. All edits are up to date.
                                </p>
                            ) : (
                                suggestions.map((sug) => (
                                    <div
                                        key={sug.id}
                                        className={`p-3 rounded-xl border text-xs space-y-2 ${
                                            isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between text-[10px]">
                                            <span className="font-bold text-amber-500">{sug.author}</span>
                                            <span className="text-slate-400">{sug.time}</span>
                                        </div>
                                        {sug.quote && (
                                            <div className={`px-2 py-1 rounded border-l-2 border-amber-500 text-[11px] italic ${isDark ? 'bg-amber-500/10 text-amber-300' : 'bg-amber-50 text-amber-900'}`}>
                                                &ldquo;{sug.quote}&rdquo;
                                            </div>
                                        )}
                                        <p className={`${isDark ? 'text-slate-200' : 'text-slate-700'} leading-snug font-sans`}>
                                            {sug.text}
                                        </p>
                                        <div className="flex items-center justify-end gap-1.5 pt-1">
                                            <button
                                                type="button"
                                                onClick={() => handleRejectSuggestion(sug.id)}
                                                className="px-2 py-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-[11px] font-bold flex items-center gap-1"
                                                title="Reject suggestion"
                                            >
                                                <X size={12} />
                                                <span>Reject</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleAcceptSuggestion(sug.id)}
                                                className="px-2 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-white text-[11px] font-bold flex items-center gap-1 shadow"
                                                title="Accept and apply to document"
                                            >
                                                <Check size={12} />
                                                <span>Accept</span>
                                            </button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </aside>
                )}
                <OfficeCommentsDrawer
                    isOpen={showCommentsDrawer}
                    isDark={isDark}
                    docId={docId}
                    canComment
                    contextLabel="Document"
                    defaultAnchorKey="EXCERPT"
                    initialAnchorDraft={commentAnchorDraft}
                    onEnsureSavedDoc={() => ensureDocumentId()}
                    onCountChange={setUnresolvedCommentCount}
                    onClose={() => setShowCommentsDrawer(false)}
                />
            </div>

            {/* MS 365 Online Word Status Bar */}
            <footer className={`print:hidden border-t px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                isDark ? 'border-slate-800 bg-slate-950 text-slate-400' : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}>
                <div className="flex items-center gap-3 flex-wrap">
                    <span className="font-semibold">Page {currentPage} of {totalPages}</span>
                    <span>•</span>
                    <span>{t('docs.wordCount', { ns: 'office', count: wordCount, defaultValue: `${wordCount} words` })}</span>
                    <span className="hidden sm:inline">•</span>
                    <span className="hidden sm:inline">{charCount} chars</span>
                    <button
                        type="button"
                        onClick={handleRunProofingCheck}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded hover:bg-emerald-500/10 text-emerald-500 font-semibold transition"
                        title="Check document proofing & placeholders"
                    >
                        <ShieldCheck size={12} />
                        <span className="hidden md:inline">Proofing Ready</span>
                    </button>
                    {columnCount > 1 && (
                        <span className="text-blue-500 font-semibold">{columnCount}-Col</span>
                    )}
                </div>
                <div className="flex items-center gap-3">
                    <span className="hidden lg:inline">{printSettings.pageSize || appPaperSize || 'A4'} • {docLanguage.toUpperCase()} ({docDir.toUpperCase()})</span>
                    <div className={`flex items-center rounded-md border p-0.5 text-[11px] ${isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-300 bg-white'}`}>
                        <button
                            type="button"
                            onClick={() => setIsReadingView(false)}
                            className={`px-2 py-0.5 rounded transition ${!isReadingView ? 'bg-blue-600 text-white font-semibold' : ''}`}
                        >
                            Edit
                        </button>
                        <button
                            type="button"
                            onClick={() => setIsReadingView(true)}
                            className={`px-2 py-0.5 rounded transition ${isReadingView ? 'bg-emerald-600 text-white font-semibold' : ''}`}
                        >
                            Read
                        </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setZoomLevel((z) => Math.max(50, z - 10))}
                            className="px-1 rounded hover:bg-slate-500/15 font-mono"
                            title="Zoom Out"
                        >
                            -
                        </button>
                        <input
                            type="range"
                            min={50}
                            max={200}
                            step={5}
                            value={zoomLevel}
                            onChange={(e) => setZoomLevel(Number(e.target.value))}
                            aria-label="Document zoom percentage"
                            className="w-20 accent-blue-600 cursor-pointer"
                        />
                        <button
                            type="button"
                            onClick={() => setZoomLevel((z) => Math.min(200, z + 10))}
                            className="px-1 rounded hover:bg-slate-500/15 font-mono"
                            title="Zoom In"
                        >
                            +
                        </button>
                        <button
                            type="button"
                            onClick={() => setZoomLevel(100)}
                            className="font-mono text-[11px] font-semibold w-10 text-right hover:underline"
                            title="Reset zoom to 100%"
                        >
                            {zoomLevel}%
                        </button>
                    </div>
                </div>
            </footer>

            {/* Table Inserter Modal */}
            {showTableModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className={`border rounded-2xl max-w-sm w-full p-5 shadow-2xl flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150 ${
                        isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}>
                        <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <h4 className="text-sm font-bold flex items-center gap-2">
                                <TableIcon size={16} className="text-emerald-500" />
                                Insert Table Grid
                            </h4>
                            <button onClick={() => setShowTableModal(false)} className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}>
                                <X size={16} />
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className={`text-xs block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Rows</label>
                                <input
                                    type="number"
                                    min="1"
                                    max="20"
                                    value={tableRows}
                                    onChange={(e) => setTableRows(parseInt(e.target.value, 10) || 1)}
                                    className={`w-full border rounded-lg p-2 text-xs ${
                                        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                                    }`}
                                />
                            </div>
                            <div>
                                <label className={`text-xs block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Columns</label>
                                <input
                                    type="number"
                                    min="1"
                                    max="10"
                                    value={tableCols}
                                    onChange={(e) => setTableCols(parseInt(e.target.value, 10) || 1)}
                                    className={`w-full border rounded-lg p-2 text-xs ${
                                        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                                    }`}
                                />
                            </div>
                        </div>

                        <div className={`flex justify-end gap-2 pt-2 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <button
                                type="button"
                                onClick={() => setShowTableModal(false)}
                                className={`px-3 py-1.5 text-xs ${isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'}`}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleInsertTable}
                                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold"
                            >
                                Insert Table
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* KaTeX Math Formula Inserter Modal */}
            {showKatexModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className={`border rounded-2xl max-w-lg w-full p-5 shadow-2xl flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150 ${
                        isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}>
                        <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <h4 className="text-sm font-bold flex items-center gap-2">
                                <Sigma size={16} className="text-purple-500" />
                                Insert Scientific Math Formula (KaTeX)
                            </h4>
                            <button onClick={() => setShowKatexModal(false)} className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}>
                                <X size={16} />
                            </button>
                        </div>

                        <div>
                            <label className={`text-xs block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>LaTeX Expression</label>
                            <textarea
                                rows={3}
                                value={katexInput}
                                onChange={(e) => setKatexInput(e.target.value)}
                                className={`w-full border rounded-xl p-2.5 text-xs font-mono focus:outline-none ${
                                    isDark ? 'bg-slate-950 border-slate-700 text-purple-300' : 'bg-slate-50 border-slate-300 text-purple-700'
                                }`}
                                placeholder="e.g. \int_0^\infty e^{-x} dx = 1"
                            />
                        </div>

                        {/* Live Render Preview */}
                        <div>
                            <label className={`text-xs block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Formula Preview</label>
                            <div
                                className="bg-white text-slate-900 p-4 rounded-xl flex items-center justify-center min-h-[60px] overflow-x-auto border border-slate-200"
                                dangerouslySetInnerHTML={{
                                    __html: (() => {
                                        try {
                                            return katex.renderToString(katexInput, { displayMode: true, throwOnError: false });
                                        } catch {
                                            return '<span style="color:red">Syntax Error</span>';
                                        }
                                    })()
                                }}
                            />
                        </div>

                        <div className="flex items-center gap-4">
                            <label className={`flex items-center gap-2 text-xs cursor-pointer ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                                <input
                                    type="checkbox"
                                    checked={katexIsBlock}
                                    onChange={(e) => setKatexIsBlock(e.target.checked)}
                                    className="rounded border-slate-400 text-purple-600"
                                />
                                <span>Centered Display Block</span>
                            </label>
                        </div>

                        <div className={`flex justify-end gap-2 pt-2 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <button
                                type="button"
                                onClick={() => setShowKatexModal(false)}
                                className={`px-3 py-1.5 text-xs ${isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'}`}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleInsertKatex}
                                className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-semibold"
                            >
                                Insert Equation
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Image Inserter Modal */}
            {showImageModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className={`border rounded-2xl max-w-md w-full p-5 shadow-2xl flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150 ${
                        isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}>
                        <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <h4 className="text-sm font-bold flex items-center gap-2">
                                <ImageIcon size={16} className="text-amber-500" />
                                Insert Diagram / Image
                            </h4>
                            <button onClick={() => setShowImageModal(false)} className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}>
                                <X size={16} />
                            </button>
                        </div>

                        <div className="flex flex-col gap-3">
                            <div>
                                <div className="flex items-center justify-between mb-1">
                                    <label className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Image URL or Upload File</label>
                                    <label className="text-[11px] font-semibold text-amber-500 hover:underline cursor-pointer flex items-center gap-1">
                                        <Upload size={11} /> Upload From Computer
                                        <input type="file" accept="image/*" onChange={handleUploadImageFile} className="hidden" />
                                    </label>
                                </div>
                                <input
                                    type="text"
                                    value={imageUrl}
                                    onChange={(e) => setImageUrl(e.target.value)}
                                    placeholder="https://example.com/diagram.png"
                                    className={`w-full border rounded-xl p-2.5 text-xs ${
                                        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                                    }`}
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className={`text-xs block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Alignment</label>
                                    <select value={imageAlign} onChange={(e) => setImageAlign(e.target.value)} className={`w-full border rounded-xl p-2 text-xs ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`}>
                                        <option value="left">Align Left</option>
                                        <option value="center">Align Center</option>
                                        <option value="right">Align Right</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={`text-xs block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Width ({imageWidthPct}%)</label>
                                    <input type="range" min={20} max={100} step={5} value={imageWidthPct} onChange={(e) => setImageWidthPct(Number(e.target.value))} className="w-full accent-amber-500 mt-1.5" />
                                </div>
                            </div>
                            <div>
                                <label className={`text-xs block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Caption (Optional)</label>
                                <input
                                    type="text"
                                    value={imageCaption}
                                    onChange={(e) => setImageCaption(e.target.value)}
                                    placeholder="Figure 1: Circuit diagram of Ohm's Law"
                                    className={`w-full border rounded-xl p-2.5 text-xs ${
                                        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                                    }`}
                                />
                            </div>
                        </div>

                        <div className={`flex justify-end gap-2 pt-2 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <button
                                type="button"
                                onClick={() => setShowImageModal(false)}
                                className={`px-3 py-1.5 text-xs ${isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'}`}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleInsertImage}
                                disabled={!imageUrl}
                                className="px-4 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold"
                            >
                                Insert Image
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Template Variables Customizer Modal */}
            {showTemplateModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className={`border rounded-2xl max-w-md w-full p-5 shadow-2xl flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150 ${
                        isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}>
                        <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <h4 className="text-sm font-bold flex items-center gap-2">
                                <Sparkles size={16} className="text-amber-500" />
                                Configure Academic Template
                            </h4>
                            <button onClick={() => setShowTemplateModal(false)} className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}>
                                <X size={16} />
                            </button>
                        </div>
                        <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                            Fill in the placeholders below to generate your personalized document formatted according to official standards.
                        </p>
                        <div className="max-h-60 overflow-y-auto space-y-3 pr-1">
                            {Object.keys(templateVariables).map((key) => (
                                <div key={key}>
                                    <label className={`text-xs block mb-1 font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                                        {key.replace(/_/g, ' ')}
                                    </label>
                                    <input
                                        type="text"
                                        value={templateVariables[key]}
                                        onChange={(e) => setTemplateVariables(prev => ({ ...prev, [key]: e.target.value }))}
                                        className={`w-full border rounded-xl p-2.5 text-xs focus:outline-none focus:border-blue-500 ${
                                            isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                                        }`}
                                    />
                                </div>
                            ))}
                        </div>
                        <div className={`flex justify-end gap-2 pt-3 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <button
                                type="button"
                                onClick={() => setShowTemplateModal(false)}
                                className={`px-3 py-1.5 text-xs ${isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'}`}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={applyTemplateWithVariables}
                                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5"
                            >
                                <Check size={14} />
                                Insert Document
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Visual Thumbnail Picture Preview Badge on Every Addition */}
            {additionBadge && (
                <div className={`fixed bottom-12 right-6 z-50 flex items-center gap-3 p-3 rounded-2xl border shadow-2xl animate-in slide-in-from-bottom duration-300 max-w-sm ${
                    isDark ? 'bg-slate-900 border-blue-500/50 text-white shadow-blue-950/40' : 'bg-white border-blue-400 text-slate-900 shadow-slate-300/80'
                }`}>
                    {/* Visual Graphic Thumbnail Preview */}
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 p-1 flex items-center justify-center shrink-0 shadow-sm text-white overflow-hidden border border-white/20">
                        {additionBadge.type === 'table' ? (
                            <TableIcon size={22} className="text-white" />
                        ) : additionBadge.type === 'image' && additionBadge.thumbnail ? (
                            <>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={additionBadge.thumbnail} alt="preview" className="w-full h-full object-cover rounded-lg" />
                            </>
                        ) : additionBadge.type === 'katex' ? (
                            <span className="font-serif italic font-bold text-base">∑x</span>
                        ) : (
                            <FileText size={22} className="text-white" />
                        )}
                    </div>

                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 leading-none">
                            <span className="text-[10px] font-bold text-blue-500 uppercase tracking-wider">New Addition</span>
                            <span className="text-[9px] text-slate-400">• Just now</span>
                        </div>
                        <h4 className="font-bold text-xs truncate mt-0.5">{additionBadge.title}</h4>
                        <p className="text-[11px] text-slate-400 truncate leading-tight mt-0.5">{additionBadge.subtitle}</p>
                    </div>

                    <button
                        type="button"
                        onClick={() => setAdditionBadge(null)}
                        className="p-1 rounded-lg hover:bg-slate-500/20 text-slate-400 hover:text-white shrink-0"
                    >
                        <X size={14} />
                    </button>
                </div>
            )}

            {/* Symbol & Math Operators Palette Modal */}
            {showSymbolModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className={`border rounded-2xl max-w-lg w-full p-5 shadow-2xl flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150 ${
                        isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}>
                        <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <h4 className="text-sm font-bold flex items-center gap-2">
                                <Sigma size={16} className="text-amber-500" />
                                <span>Symbol & Math Palette</span>
                            </h4>
                            <button onClick={() => setShowSymbolModal(false)} className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}>
                                <X size={16} />
                            </button>
                        </div>

                        <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                            Click any scientific or mathematical symbol below to insert it at your cursor.
                        </p>

                        <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                            <div>
                                <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1.5">Operators & Comparison</span>
                                <div className="grid grid-cols-8 gap-1.5">
                                    {['±', '×', '÷', '≠', '≈', '≤', '≥', '∞', '∑', '∏', '∫', '√', '∆', '∂', '‰', '·'].map((sym) => (
                                        <button
                                            key={sym}
                                            type="button"
                                            onClick={() => handleInsertSymbol(sym)}
                                            className={`h-9 rounded-lg border text-base font-serif flex items-center justify-center transition hover:scale-105 ${
                                                isDark ? 'bg-slate-950 border-slate-800 text-slate-200 hover:bg-slate-800 hover:border-amber-500' : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100 hover:border-amber-500'
                                            }`}
                                        >
                                            {sym}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1.5">Greek Alphabet & Physics Constants</span>
                                <div className="grid grid-cols-8 gap-1.5">
                                    {['π', 'α', 'β', 'γ', 'θ', 'λ', 'μ', 'σ', 'Ω', 'φ', 'ψ', 'ω', 'ρ', 'ε', 'ħ', '°', 'Å', 'Δ'].map((sym) => (
                                        <button
                                            key={sym}
                                            type="button"
                                            onClick={() => handleInsertSymbol(sym)}
                                            className={`h-9 rounded-lg border text-base font-serif flex items-center justify-center transition hover:scale-105 ${
                                                isDark ? 'bg-slate-950 border-slate-800 text-slate-200 hover:bg-slate-800 hover:border-amber-500' : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100 hover:border-amber-500'
                                            }`}
                                        >
                                            {sym}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1.5">Arrows & Sets</span>
                                <div className="grid grid-cols-8 gap-1.5">
                                    {['→', '←', '↔', '↑', '↓', '⇒', '⇔', '∈', '∉', '⊂', '⊆', '∪', '∩', '∀', '∃', '¬'].map((sym) => (
                                        <button
                                            key={sym}
                                            type="button"
                                            onClick={() => handleInsertSymbol(sym)}
                                            className={`h-9 rounded-lg border text-base font-serif flex items-center justify-center transition hover:scale-105 ${
                                                isDark ? 'bg-slate-950 border-slate-800 text-slate-200 hover:bg-slate-800 hover:border-amber-500' : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100 hover:border-amber-500'
                                            }`}
                                        >
                                            {sym}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className={`flex justify-end pt-2 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <button
                                type="button"
                                onClick={() => setShowSymbolModal(false)}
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

            {/* AI Academic Copilot Modal */}
            {showCopilotModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className={`border rounded-2xl max-w-xl w-full p-5 shadow-2xl flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150 ${
                        isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}>
                        <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <h4 className="text-sm font-bold flex items-center gap-2">
                                <Wand2 size={16} className="text-violet-500" />
                                OfficeIntel • Docs Copilot
                            </h4>
                            <button onClick={() => setShowCopilotModal(false)} className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}>
                                <X size={16} />
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className={`text-xs block mb-1 font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Document Format</label>
                                <select
                                    value={copilotMode}
                                    onChange={(e) => setCopilotMode(e.target.value)}
                                    className={`w-full border rounded-xl p-2 text-xs ${
                                        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                                    }`}
                                >
                                    <option value="lesson_plan">Lesson Plan &amp; Objectives</option>
                                    <option value="question_paper">Question Paper / Worksheet</option>
                                    <option value="lab_manual">Lab Manual / Practical Sheet</option>
                                    <option value="circular">Official Parent / School Circular</option>
                                    <option value="custom">Custom Rewrite / Improve</option>
                                </select>
                            </div>
                            <div>
                                <label className={`text-xs block mb-1 font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Target Class</label>
                                <select
                                    value={copilotClassId}
                                    onChange={(e) => setCopilotClassId(e.target.value)}
                                    className={`w-full border rounded-xl p-2 text-xs ${
                                        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                                    }`}
                                >
                                    <option value="">General School Class</option>
                                    {(schoolContext?.classes || []).map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}{c.gradeLevel ? ` (${c.gradeLevel})` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className={`text-xs block mb-1 font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Topic / Teaching Instructions</label>
                            <textarea
                                rows={3}
                                value={copilotPrompt}
                                onChange={(e) => setCopilotPrompt(e.target.value)}
                                placeholder="e.g., Create a 1-hour lesson plan and practical verification worksheet on Ohm's Law and Series/Parallel Circuits for Class 10..."
                                className={`w-full border rounded-xl p-2.5 text-xs focus:outline-none focus:border-violet-500 ${
                                    isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                                }`}
                            />
                        </div>

                        {copilotPreview?.html && (
                            <div className="border rounded-xl p-3 max-h-48 overflow-y-auto bg-white text-slate-900 text-xs">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-violet-600 mb-1">
                                    Preview: {copilotPreview.suggestedTitle || 'Generated Content'}
                                </div>
                                <div
                                    className="prose prose-xs max-w-none"
                                    dangerouslySetInnerHTML={{ __html: sanitizeWordHtml(renderKatexPlaceholders(copilotPreview.html)) }}
                                />
                            </div>
                        )}

                        <div className={`flex flex-wrap items-center justify-end gap-2 pt-3 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <button
                                type="button"
                                onClick={() => setShowCopilotModal(false)}
                                className={`px-3 py-1.5 text-xs ${isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'}`}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleGenerateCopilot}
                                disabled={copilotLoading}
                                className="px-4 py-2 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5"
                            >
                                {copilotLoading ? <RefreshCw size={13} className="animate-spin" /> : <Sparkles size={13} />}
                                {copilotLoading ? 'Generating...' : 'Generate Draft'}
                            </button>
                            {copilotPreview?.html && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => handleApplyCopilotDraft(false)}
                                        className="px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold"
                                    >
                                        Insert at Cursor
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleApplyCopilotDraft(true)}
                                        className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold"
                                    >
                                        Create New Doc
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Live Batch Mail Merge Modal */}
            {showMailMergeModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className={`border rounded-2xl max-w-2xl w-full p-5 shadow-2xl flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150 ${
                        isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}>
                        <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <h4 className="text-sm font-bold flex items-center gap-2">
                                <Users size={16} className="text-emerald-500" />
                                Live Batch Mail Merge (School Roster)
                            </h4>
                            <button onClick={() => setShowMailMergeModal(false)} className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}>
                                <X size={16} />
                            </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <select
                                value={mailMergeClassId}
                                onChange={(e) => {
                                    setMailMergeClassId(e.target.value);
                                    loadMailMergeRoster(e.target.value);
                                }}
                                className={`border rounded-xl px-3 py-2 text-xs min-w-[220px] ${
                                    isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                                }`}
                            >
                                <option value="">All Enrolled Students</option>
                                {(schoolContext?.classes || []).map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name} ({c._count?.enrollments ?? 0} students)
                                    </option>
                                ))}
                            </select>

                            <div className="flex flex-wrap gap-1.5 text-[10px]">
                                {['{{Student_Name}}', '{{Roll_Number}}', '{{Admission_No}}', '{{Class_Name}}', '{{School_Name}}', '{{Date}}'].map((tok) => (
                                    <button
                                        key={tok}
                                        type="button"
                                        onClick={() => {
                                            if (editorRef.current) {
                                                editorRef.current.focus();
                                                document.execCommand('insertText', false, ` ${tok} `);
                                                handleEditorInput();
                                                toast.success(`Inserted placeholder ${tok}`);
                                            }
                                        }}
                                        className="px-2 py-1 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-500 font-mono font-bold border border-emerald-500/30"
                                        title="Click to insert merge token into document"
                                    >
                                        + {tok}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className={`border rounded-xl max-h-64 overflow-y-auto ${isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'}`}>
                            {mailMergeLoading ? (
                                <div className="p-6 text-center text-xs text-slate-400">Loading enrolled students...</div>
                            ) : mailMergeStudents.length === 0 ? (
                                <div className="p-6 text-center text-xs text-slate-400">No students enrolled for the selected filter.</div>
                            ) : (
                                <table className="w-full text-xs text-left">
                                    <thead className={`text-[10px] uppercase sticky top-0 ${isDark ? 'bg-slate-900 text-slate-400' : 'bg-slate-100 text-slate-600'}`}>
                                        <tr>
                                            <th className="px-3 py-2">Roll No</th>
                                            <th className="px-3 py-2">Student Name</th>
                                            <th className="px-3 py-2">Class</th>
                                            <th className="px-3 py-2 text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-800/40">
                                        {mailMergeStudents.map((st, idx) => (
                                            <tr key={`${st.admissionNo || idx}`}>
                                                <td className="px-3 py-2 font-mono">{st.rollNo || st.admissionNo || '—'}</td>
                                                <td className="px-3 py-2 font-semibold">{st.studentName}</td>
                                                <td className="px-3 py-2 text-slate-400">{st.className || '—'}</td>
                                                <td className="px-3 py-2 text-right">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleMergeSingleStudent(st)}
                                                        className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold"
                                                    >
                                                        Merge Single
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>

                        <div className={`flex items-center justify-between pt-3 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <span className="text-[11px] text-slate-400">
                                {mailMergeStudents.length} student record{mailMergeStudents.length === 1 ? '' : 's'} ready
                            </span>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowMailMergeModal(false)}
                                    className={`px-3 py-1.5 text-xs ${isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'}`}
                                >
                                    Close
                                </button>
                                <button
                                    type="button"
                                    onClick={handleGenerateBatchMailMerge}
                                    disabled={mailMergeStudents.length === 0}
                                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5"
                                >
                                    <Check size={14} />
                                    Generate All ({mailMergeStudents.length}) Paginated Copies
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Saved Official Signatures Modal */}
            {showSignatureModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className={`border rounded-2xl max-w-lg w-full p-5 shadow-2xl flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-150 ${
                        isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'
                    }`}>
                        <div className={`flex items-center justify-between border-b pb-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <h4 className="text-sm font-bold flex items-center gap-2">
                                <PenTool size={16} className="text-amber-500" />
                                Saved Official Signatures &amp; Stamps
                            </h4>
                            <button onClick={() => setShowSignatureModal(false)} className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}>
                                <X size={16} />
                            </button>
                        </div>

                        {signaturesLoading ? (
                            <div className="p-8 text-center text-xs text-slate-400">Loading signatures...</div>
                        ) : savedSignatures.length === 0 ? (
                            <div className="p-6 text-center text-xs text-slate-400">
                                No saved signatures found yet. Upload official signatures in Admin / Procurement Settings to stamp documents in one click.
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 gap-3 max-h-64 overflow-y-auto pr-1">
                                {savedSignatures.map((sig) => (
                                    <button
                                        key={sig.id}
                                        type="button"
                                        onClick={() => handleInsertSignature(sig)}
                                        className={`p-3 rounded-xl border text-left flex flex-col gap-2 transition hover:border-amber-500 ${
                                            isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
                                        }`}
                                    >
                                        <div className="h-14 bg-white rounded-lg p-1.5 flex items-center justify-center overflow-hidden">
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img src={sig.dataUrl || sig.url} alt={sig.name} className="max-h-11 w-auto object-contain" />
                                        </div>
                                        <span className="text-xs font-semibold truncate">{sig.name}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Unified Share & Collaborate Modal */}
            <OfficeShareModal
                isOpen={showShareModal}
                onClose={() => setShowShareModal(false)}
                docType="word"
                docId={docId}
                mediaDocId={mediaDocId}
                title={title || 'Untitled Document'}
                onEnsureSaved={handleEnsureSavedWord}
                isDark={isDark}
                onOpenDriveImport={() => router.push('/documents?tab=drive')}
            />

            {/* Header & Footer Full Options Modal */}
            <OfficeHeaderFooterModal
                isOpen={showHeaderFooterModal}
                onClose={() => setShowHeaderFooterModal(false)}
                appType="word"
                value={headerFooter}
                onChange={(nextHf) => {
                    setHeaderFooter(nextHf);
                    setShowHeaderFooter(nextHf.enabled);
                    if (nextHf.header?.left) setHeaderText(nextHf.header.left);
                    if (nextHf.footer?.left) setFooterText(nextHf.footer.left);
                    triggerAutoSave();
                    toast.success('Word Headers & Footers updated');
                }}
                isDark={isDark}
                title={title || 'Untitled Document'}
                schoolName={schoolContext?.school?.name || schoolContext?.school?.code || 'LabSuite'}
                authorName={[user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Instructor'}
            />

            {/* Print Preview & Page Setup Dialog */}
            <OfficePrintPreviewDialog
                isOpen={showPrintPreview}
                onClose={() => setShowPrintPreview(false)}
                appType="word"
                title={title || 'Untitled Document'}
                printSettings={printSettings}
                onChangePrintSettings={(nextSettings) => {
                    setPrintSettings(nextSettings);
                    if (nextSettings.orientation) setOrientation(nextSettings.orientation);
                    if (nextSettings.margins) setMargins(nextSettings.margins);
                    triggerAutoSave();
                }}
                headerFooter={headerFooter}
                onOpenHeaderFooter={() => {
                    setShowPrintPreview(false);
                    setShowHeaderFooterModal(true);
                }}
                onPrintSystem={() => {
                    setShowPrintPreview(false);
                    setTimeout(() => window.print(), 120);
                }}
                onExportPdf={(resolvedSettings) => handleExport('pdf', resolvedSettings)}
                exportingPdf={exportingPdf}
                isDark={isDark}
                previewMeta={{
                    htmlContent: editorRef.current?.innerHTML || '',
                    schoolName: schoolContext?.school?.name || schoolContext?.school?.code || 'LabSuite',
                    authorName: [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Instructor'
                }}
            />

            {/* Find & Replace Modal */}
            {showFindReplace && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className={`border rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3 ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'}`}>
                        <div className={`flex items-center justify-between border-b pb-2.5 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <h4 className="text-sm font-bold flex items-center gap-2"><Search size={15} className="text-blue-500" /> Find &amp; Replace</h4>
                            <button type="button" onClick={() => setShowFindReplace(false)} className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}><X size={16} /></button>
                        </div>
                        <div className="space-y-2.5 text-xs">
                            <input
                                type="text"
                                value={findText}
                                onChange={(e) => setFindText(e.target.value)}
                                placeholder="Find text in document..."
                                className={`w-full px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`}
                                autoFocus
                            />
                            <input
                                type="text"
                                value={replaceText}
                                onChange={(e) => setReplaceText(e.target.value)}
                                placeholder="Replace with..."
                                className={`w-full px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`}
                            />
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setShowFindReplace(false)} className={`px-3 py-1.5 rounded-lg text-xs ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'}`}>Cancel</button>
                            <button type="button" onClick={handleFindNextWord} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${isDark ? 'bg-slate-800 hover:bg-slate-700 text-white' : 'bg-slate-200 hover:bg-slate-300 text-slate-900'}`}>Find Next</button>
                            <button type="button" onClick={handleReplaceAllWord} className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold">Replace All</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Hyperlink Inserter Modal */}
            {showHyperlinkModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className={`border rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3 ${isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'}`}>
                        <div className={`flex items-center justify-between border-b pb-2.5 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                            <h4 className="text-sm font-bold flex items-center gap-2"><Link2 size={15} className="text-blue-500" /> Insert Hyperlink</h4>
                            <button type="button" onClick={() => setShowHyperlinkModal(false)} className={isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}><X size={16} /></button>
                        </div>
                        <div className="space-y-2.5 text-xs">
                            <div>
                                <label className={`block mb-1 font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Display Text</label>
                                <input type="text" value={linkText} onChange={(e) => setLinkText(e.target.value)} placeholder="Reference link text" className={`w-full px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`} />
                            </div>
                            <div>
                                <label className={`block mb-1 font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>URL Address</label>
                                <input type="url" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://..." className={`w-full px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`} autoFocus />
                            </div>
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setShowHyperlinkModal(false)} className={`px-3 py-1.5 rounded-lg text-xs ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'}`}>Cancel</button>
                            <button type="button" onClick={handleInsertHyperlink} className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold">Insert Link</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Word Keyboard Shortcuts Reference Modal */}
            {showShortcutsModal && (
                <div className="fixed inset-0 z-[220] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setShowShortcutsModal(false)}>
                    <div className={`w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden ${isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'}`} onClick={(e) => e.stopPropagation()}>
                        <div className={`px-5 py-3.5 border-b flex items-center justify-between ${isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'}`}>
                            <div className="flex items-center gap-2.5">
                                <Keyboard size={18} className="text-blue-500" />
                                <h3 className="font-bold text-sm">LabDocs Keyboard Shortcuts</h3>
                            </div>
                            <button type="button" onClick={() => setShowShortcutsModal(false)} className="p-1.5 rounded-lg"><X size={16} /></button>
                        </div>
                        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                            {WORD_SHORTCUT_CATALOG.map((group) => (
                                <div key={group.category} className={`rounded-xl border p-3.5 ${isDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-slate-50/70'}`}>
                                    <h4 className="text-xs font-bold uppercase tracking-wider text-blue-500 mb-2.5">{group.category}</h4>
                                    <div className="space-y-1.5">
                                        {group.items.map(([combo, desc]) => (
                                            <div key={combo} className="flex items-start justify-between gap-2 text-xs py-0.5">
                                                <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{desc}</span>
                                                <kbd className={`shrink-0 px-1.5 py-0.5 rounded font-mono text-[10px] border ${isDark ? 'bg-slate-900 border-slate-700 text-blue-400' : 'bg-white border-slate-300 text-blue-700'}`}>{combo}</kbd>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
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
                    if (snapshot?.html && editorRef.current) {
                        editorRef.current.innerHTML = sanitizeWordHtml(snapshot.html);
                        updateCounts();
                        updateOutline();
                        computePagination();
                        triggerAutoSave();
                        toast.success('Document restored from history snapshot');
                    }
                }}
            />

            {/* Blur Breathing Loader on Initial Load */}
            {isInitialLoading && (
                <OfficeAppBlurLoader
                    appType="word"
                    message="Initializing LabDocs..."
                    subMessage="Loading paginated canvas, KaTeX equations, and revision history"
                />
            )}

            {/* Welcome Launchpad Screen */}
            <OfficeAppWelcomeHub
                isOpen={showWelcomeHub}
                onClose={() => setShowWelcomeHub(false)}
                appName="word"
                onSelectBlank={() => {
                    createFreshWordDoc('Untitled Document', '<p>Start typing your document...</p>');
                }}
                onSelectTemplate={(tmplId) => {
                    setShowWelcomeHub(false);
                    applyTemplateDirect(tmplId || 'lab-report', true);
                }}
                onOpenFile={() => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.accept = '.docx,.doc,.txt,.md,.html';
                    input.onchange = (e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                            handleNativeWordUpload(file);
                        }
                    };
                    input.click();
                }}
                onOpenOfficeMedia={() => {
                    setShowWelcomeHub(false);
                    router.push('/documents');
                }}
            />

            {/* Page Color & Watermark Modal */}
            {showPageDesignModal && (
                <div className="fixed inset-0 z-[130] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setShowPageDesignModal(false)}>
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className={`w-full max-w-md rounded-2xl border shadow-2xl p-5 space-y-4 text-xs ${
                            isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
                        }`}
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="font-bold text-sm flex items-center gap-2">
                                <Droplets size={15} className="text-sky-500" />
                                Page Color &amp; Watermark
                            </h3>
                            <button type="button" onClick={() => setShowPageDesignModal(false)}><X size={15} /></button>
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-bold uppercase tracking-wider opacity-70 block">Page Paper Color</label>
                            <div className="flex items-center gap-2 flex-wrap">
                                {[
                                    ['#ffffff', 'Classic White'],
                                    ['#fefce8', 'Warm Cream'],
                                    ['#eff6ff', 'Soft Ice'],
                                    ['#f0fdf4', 'Mint Paper'],
                                    ['#faf5ff', 'Soft Lavender']
                                ].map(([hex, label]) => (
                                    <button
                                        key={hex}
                                        type="button"
                                        onClick={() => { setPageColor(hex); triggerAutoSave(); }}
                                        className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5 font-semibold ${
                                            pageColor === hex ? 'border-blue-500 ring-2 ring-blue-500/30' : isDark ? 'border-slate-700' : 'border-slate-300'
                                        }`}
                                    >
                                        <span className="w-3.5 h-3.5 rounded-full border border-slate-400" style={{ backgroundColor: hex }} />
                                        <span>{label}</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-bold uppercase tracking-wider opacity-70 block">Watermark Text</label>
                            <input
                                type="text"
                                value={watermarkText}
                                onChange={(e) => { setWatermarkText(e.target.value); triggerAutoSave(); }}
                                placeholder="e.g. CONFIDENTIAL, DRAFT, LAB RECORD (leave blank to remove)"
                                className={`w-full px-3 py-2 rounded-lg border text-xs ${
                                    isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                                }`}
                            />
                            <div className="flex gap-1.5 pt-1 flex-wrap">
                                {['', 'DRAFT', 'CONFIDENTIAL', 'DO NOT COPY', 'SAMPLE RECORD'].map((preset) => (
                                    <button
                                        key={preset || 'none'}
                                        type="button"
                                        onClick={() => { setWatermarkText(preset); triggerAutoSave(); }}
                                        className={`px-2 py-0.5 rounded border text-[11px] ${
                                            watermarkText === preset
                                                ? 'bg-blue-600 text-white border-blue-600'
                                                : isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
                                        }`}
                                    >
                                        {preset || 'None'}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="flex justify-end pt-1">
                            <button
                                type="button"
                                onClick={() => setShowPageDesignModal(false)}
                                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold"
                            >
                                Done
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <OfficeSaveAsModal
                isOpen={showSaveAsModal}
                isDark={isDark}
                appType="word"
                currentTitle={title || 'Untitled Document'}
                hasDocId={Boolean(docId)}
                isAuthenticated={isAuthenticated}
                downloadFormats={WORD_SAVE_AS_FORMATS}
                onSaveCloudCopy={async ({ title: copyTitle }) => {
                    const payload = buildWordPayload();
                    const res = await api.post('/office/documents', {
                        title: copyTitle,
                        docType: 'word',
                        content: payload
                    });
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
                    const payload = buildWordPayload();
                    await api.post('/office/documents/save-to-media-files', {
                        docType: 'word',
                        format: 'docx',
                        title: copyTitle,
                        content: payload,
                        subfolderName,
                        folderId,
                        createCopy: true
                    });
                    toast.success(`Saved "${copyTitle}.docx" copy to "${subfolderName}"!`);
                }}
                onDownloadCopy={({ format }) => {
                    handleExport(format || 'docx');
                }}
                onClose={() => setShowSaveAsModal(false)}
            />

            <OfficeCommandPaletteModal
                isOpen={showCommandPalette}
                isDark={isDark}
                appTitle="LabDocs"
                commands={wordPaletteCommands}
                onClose={() => setShowCommandPalette(false)}
            />
        </div>
    );
}
