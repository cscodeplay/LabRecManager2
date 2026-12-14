'use client';

import React, {
    Suspense,
    useState,
    useEffect,
    useRef,
    useCallback,
    useMemo
} from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import html2canvas from 'html2canvas';
import toast from 'react-hot-toast';
import { LayoutGrid, Lock, LogIn } from 'lucide-react';
import api from '@/lib/api';
import { useAuthStore, useThemeStore } from '@/lib/store';
import {
    createDefaultPrintSettings,
    getEffectiveSheetHeaderFooter,
    computeSheetPrintPages,
    resolvePageHeaderFooterBands
} from '@/lib/officePrintShareUtils';
import {
    evaluateCellFormula,
    SheetDependencyGraph
} from '@/lib/excelFormulaEngine';
import OfficeTabBar from '@/components/OfficeTabBar';
import OfficeOpenImportMenu from '@/components/OfficeOpenImportMenu';
import OfficeAppWelcomeHub from '@/components/OfficeAppWelcomeHub';
import OfficeShareModal from '@/components/OfficeShareModal';
import OfficeSaveAsModal from '@/components/OfficeSaveAsModal';
import OfficeCommandPaletteModal from '@/components/OfficeCommandPaletteModal';
import OfficeHeaderFooterModal from '@/components/OfficeHeaderFooterModal';
import OfficePrintPreviewDialog from '@/components/OfficePrintPreviewDialog';
import {
    saveOfflineDraft,
    findPendingOfflineDraft,
    clearOfflineDraft as clearIndexedOfflineDraft,
    saveWorkspaceSnapshot,
    loadWorkspaceSnapshot,
    shouldRestoreOfflineDraft,
    sanitizeCachedWorkbookTab
} from '@/lib/officeOfflineStore';
import OfficeVersionHistorySidebar, {
    OfficeVersionPreviewCanvas,
    useOfficeVersionHistory
} from '@/components/OfficeVersionHistoryModal';
import OfficeIntelSidebar from './components/OfficeIntelSidebar';

import { useSpreadsheetCollab } from './hooks/useSpreadsheetCollab';
import WorkbookHeaderBar from './components/WorkbookHeaderBar';
import EditorMenuBar from './components/EditorMenuBar';
import MinimalIconRibbon from './components/MinimalIconRibbon';
import FormulaBar from './components/FormulaBar';
import SpreadsheetGrid from './components/SpreadsheetGrid';
import EmbeddedChartLayer from './components/EmbeddedChartLayer';
import SheetPageLayoutView from './components/SheetPageLayoutView';
import SheetPageBreakView from './components/SheetPageBreakView';
import SheetTabsFooter from './components/SheetTabsFooter';
import CommentsDrawer from './components/CommentsDrawer';
import ChartInspectorDrawer from './components/ChartInspectorDrawer';
import SheetModals from './components/SheetModals';
import FloatingCellToolbar from './components/FloatingCellToolbar';

import {
    colToLetter,
    letterToCol,
    parseCellCoord,
    extractFormulaReferences,
    adjustFormulaReferences,
    shiftFormulaForStructuralEdit,
    resolveMergeAnchor,
    applyStructuralRowEdit,
    applyStructuralColEdit,
    normalizeHiddenIndices,
    cloneSheetsShallow,
    cycleFormulaAbsoluteRef,
    cellHasContent,
    findEdgeCoord,
    parseXlsxFileToWorkbook,
    INITIAL_SAMPLE_SHEETS,
    createWorkbookTabRecord,
    getMatchingFormulaSuggestions,
    isExpectingFormulaRef,
    getFormulaPointTokenAtCursor,
    formatSheetQualifiedRef,
    upsertFormulaRefAtCursor,
    buildAutoFillEntries,
    buildRangeBordersPatch,
    parseTypedCellInput,
    buildXlsxWorkbookFromSheets,
    analyzeSheetStructure,
    buildOfficeIntelSheetPatch,
    buildChartDataFromCells,
    extractCellFormat,
    formatCellDisplayValue
} from './utils/sheetHelpers';
import { executeOfficeIntelPlan } from './utils/officeIntelExecutor';

const TAB_STORAGE_KEY = 'labsheets_open_workbooks_v2';
const EXCEL_SAVE_AS_FORMATS = [
    { id: 'xlsx', label: 'Microsoft Excel (.xlsx)' },
    { id: 'csv', label: 'Comma-Separated Values (.csv)' }
];

function buildTemplateSheets(templateId) {
    if (templateId === 'budget' || templateId === 'lab-budget') {
        return [{
            name: 'Equipment Budget',
            colWidths: { A: 210, B: 110, C: 100, D: 120, E: 120 },
            cells: {
                A1: { val: 'Reagent / Apparatus', bold: true, bg: '#0f172a', color: '#ffffff' },
                B1: { val: 'Unit Cost', bold: true, bg: '#0f172a', color: '#ffffff' },
                C1: { val: 'Qty', bold: true, bg: '#0f172a', color: '#ffffff' },
                D1: { val: 'Subtotal', bold: true, bg: '#0f172a', color: '#ffffff' },
                E1: { val: 'Status', bold: true, bg: '#0f172a', color: '#ffffff' },
                A2: { val: 'Oscilloscope Probe Set' },
                B2: { val: 2450, numFormat: 'currency_inr' },
                C2: { val: 4 },
                D2: { formula: '=B2*C2', val: 9800, numFormat: 'currency_inr' },
                E2: { val: 'Approved' },
                A3: { val: 'Spectrometer Cuvettes (Box)' },
                B3: { val: 1200, numFormat: 'currency_inr' },
                C3: { val: 6 },
                D3: { formula: '=B3*C3', val: 7200, numFormat: 'currency_inr' },
                E3: { val: 'Ordered' },
                A4: { val: 'Total Allocation', bold: true, bg: '#dcfce7' },
                D4: { formula: '=SUM(D2:D3)', val: 17000, bold: true, bg: '#dcfce7', numFormat: 'currency_inr' }
            }
        }];
    }
    if (templateId === 'titration' || templateId === 'science-lab') {
        return [{
            name: 'Titration Trials',
            colWidths: { A: 140, B: 130, C: 130, D: 130, E: 130 },
            cells: {
                A1: { val: 'Trial #', bold: true, bg: '#e0f2fe' },
                B1: { val: 'Initial Vol (mL)', bold: true, bg: '#e0f2fe' },
                C1: { val: 'Final Vol (mL)', bold: true, bg: '#e0f2fe' },
                D1: { val: 'Titre Vol (mL)', bold: true, bg: '#e0f2fe' },
                E1: { val: 'Molarity (M)', bold: true, bg: '#e0f2fe' },
                A2: { val: 'Trial 1' }, B2: { val: 0.2 }, C2: { val: 24.4 }, D2: { formula: '=C2-B2', val: 24.2 }, E2: { formula: '=ROUND(D2*0.1/25, 4)', val: 0.0968 },
                A3: { val: 'Trial 2' }, B3: { val: 0.4 }, C3: { val: 24.5 }, D3: { formula: '=C3-B3', val: 24.1 }, E3: { formula: '=ROUND(D3*0.1/25, 4)', val: 0.0964 },
                A4: { val: 'Mean', bold: true, bg: '#f1f5f9' },
                D4: { formula: '=AVERAGE(D2:D3)', val: 24.15, bold: true, bg: '#f1f5f9' },
                E4: { formula: '=AVERAGE(E2:E3)', val: 0.0966, bold: true, bg: '#f1f5f9' }
            }
        }];
    }
    return cloneSheetsShallow(INITIAL_SAMPLE_SHEETS);
}

function LabSheetsWorkspaceInner() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { user, isAuthenticated, accessToken } = useAuthStore();
    const { theme, setTheme } = useThemeStore();

    const isDark = theme === 'dark' || theme === 'contrast';

    // =========================================================================
    // MULTI-WORKBOOK TABS STATE
    // =========================================================================
    const [tabs, setTabs] = useState(() => {
        if (typeof window !== 'undefined') {
            try {
                const savedRaw = sessionStorage.getItem(TAB_STORAGE_KEY) || localStorage.getItem(TAB_STORAGE_KEY);
                if (savedRaw) {
                    const parsed = JSON.parse(savedRaw);
                    if (Array.isArray(parsed?.tabs) && parsed.tabs.length > 0) {
                        return parsed.tabs.map((t) => createWorkbookTabRecord(sanitizeCachedWorkbookTab(t)));
                    }
                }
            } catch {}
        }
        return [createWorkbookTabRecord({
            title: 'LabGrades Workbook',
            sheets: cloneSheetsShallow(INITIAL_SAMPLE_SHEETS),
            isPristineStarter: true
        })];
    });

    const [activeTabId, setActiveTabId] = useState(() => {
        if (typeof window !== 'undefined') {
            try {
                const parsed = JSON.parse(sessionStorage.getItem(TAB_STORAGE_KEY) || localStorage.getItem(TAB_STORAGE_KEY) || '{}');
                if (parsed?.activeTabId && parsed.tabs?.some((t) => t.id === parsed.activeTabId)) {
                    return parsed.activeTabId;
                }
            } catch {}
        }
        return tabs[0]?.id;
    });

    const tabsRef = useRef(tabs);
    tabsRef.current = tabs;
    const activeTabIdRef = useRef(activeTabId);
    activeTabIdRef.current = activeTabId;

    const activeTab = useMemo(() => {
        return tabs.find((t) => t.id === activeTabId) || tabs[0];
    }, [tabs, activeTabId]);

    const sheets = useMemo(
        () => (Array.isArray(activeTab?.sheets) && activeTab.sheets.length > 0 ? activeTab.sheets : [{ name: 'Sheet1', cells: {} }]),
        [activeTab?.sheets]
    );
    const activeSheetIndex = Math.min(activeTab?.activeSheetIndex || 0, sheets.length - 1);
    const activeSheet = sheets[activeSheetIndex] || sheets[0];
    const rowCount = activeTab?.rowCount || 1000;
    const colCount = activeTab?.colCount || 26;
    const freezeRows = Number(activeSheet?.freezeRows ?? activeTab?.freezeRows ?? (activeTab?.freezeHeader ? 1 : 0));
    const freezeCols = Number(activeSheet?.freezeCols ?? activeTab?.freezeCols ?? (activeTab?.freezeCol ? 1 : 0));
    const canEdit = activeTab?.permission === 'edit';
    const canDownload = activeTab?.permission === 'edit' || activeTab?.permission === 'download';

    // Persist tabs safely to IndexedDB (unlimited quota) + compact localStorage/sessionStorage fallback
    const workspaceHydratedRef = useRef(false);
    useEffect(() => {
        if (typeof window === 'undefined' || workspaceHydratedRef.current) return;
        workspaceHydratedRef.current = true;
        const hasQueryTarget = Boolean(searchParams?.get('docId') || searchParams?.get('id') || searchParams?.get('shareToken') || searchParams?.get('fileUrl') || searchParams?.get('driveFileId'));
        if (hasQueryTarget) return;
        loadWorkspaceSnapshot(TAB_STORAGE_KEY).then((snap) => {
            if (!snap || !Array.isArray(snap.tabs) || snap.tabs.length === 0) return;
            setTabs((prev) => {
                // Only hydrate from IndexedDB if current state is untouched starter (meaning localStorage was empty/truncated)
                if (prev.length === 1 && prev[0]?.isPristineStarter && !prev[0]?.isDirty) {
                    if (snap.activeTabId && snap.tabs.some((t) => t.id === snap.activeTabId)) {
                        setActiveTabId(snap.activeTabId);
                    }
                    return snap.tabs.map((t) => createWorkbookTabRecord(sanitizeCachedWorkbookTab(t)));
                }
                return prev;
            });
        }).catch(() => {});
    }, [searchParams]);

    useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const timer = setTimeout(() => {
            const serializable = tabs.slice(0, 12).map((t) => ({
                ...t,
                undoStack: [],
                redoStack: []
            }));
            const snap = { activeTabId, tabs: serializable };
            saveWorkspaceSnapshot(TAB_STORAGE_KEY, snap).catch(() => {});
            try {
                const payload = JSON.stringify(snap);
                if (payload.length < 3_500_000) {
                    sessionStorage.setItem(TAB_STORAGE_KEY, payload);
                    localStorage.setItem(TAB_STORAGE_KEY, payload);
                }
            } catch {}
        }, 250);
        return () => clearTimeout(timer);
    }, [tabs, activeTabId]);

    const latestSheetsByTabRef = useRef(new Map());

    // Helper to update the currently active tab (or target tabId) immutably
    const updateTab = useCallback((updater, targetId = activeTabIdRef.current) => {
        if (typeof updater === 'object' && updater?.sheets) {
            latestSheetsByTabRef.current.set(targetId, updater.sheets);
        } else {
            latestSheetsByTabRef.current.delete(targetId);
        }
        setTabs((prev) => prev.map((t) => {
            if (t.id !== targetId) return t;
            const patch = typeof updater === 'function' ? updater(t) : updater;
            return { ...t, ...patch };
        }));
    }, []);

    // =========================================================================
    // UI & EDITOR STATE
    // =========================================================================
    const [selectedCell, setSelectedCell] = useState(activeTab?.selectedCell || 'A1');
    const [selectionRange, setSelectionRange] = useState({ start: 'A1', end: 'A1' });
    const selectionAnchorRef = useRef(activeTab?.selectedCell || 'A1');
    const [editingCell, setEditingCell] = useState(null);
    const [editingSheetIndex, setEditingSheetIndex] = useState(0);
    const [liveEditValue, setLiveEditValue] = useState('');
    const [editCaretPos, setEditCaretPos] = useState(0);
    const [isFormulaBarFocused, setIsFormulaBarFocused] = useState(false);
    const [inlineSugIdx, setInlineSugIdx] = useState(0);
    const [formulaPointSheetNotice, setFormulaPointSheetNotice] = useState(null);
    const [formulaInput, setFormulaInput] = useState('');
    const [saving, setSaving] = useState(false);
    const [lastSavedAt, setLastSavedAt] = useState(null);
    const [offlineSavedLocal, setOfflineSavedLocal] = useState(false);
    const savingRef = useRef(false);
    const mediaSyncTimerRef = useRef(null);
    const createDocInFlightRef = useRef(new Map());
    const lastFailedSaveSigRef = useRef('');

    const [fillPreviewRange, setFillPreviewRange] = useState(null);
    const [fillPreviewMap, setFillPreviewMap] = useState({});
    const [fillDragLastVal, setFillDragLastVal] = useState('');
    const [editingChartId, setEditingChartId] = useState(null);
    const [isNewChartDraft, setIsNewChartDraft] = useState(false);

    const [showGridlines, setShowGridlines] = useState(true);
    const [showFormulaBar, setShowFormulaBar] = useState(true);
    const [showHeaderFooterGuides, setShowHeaderFooterGuides] = useState(false);
    const [highlightFormulas, setHighlightFormulas] = useState(false);
    const [autoFilterActive, setAutoFilterActive] = useState(false);
    const [colFilters, setColFilters] = useState({});
    const [densityMode, setDensityMode] = useState('comfortable');
    const [isFullscreen, setIsFullscreen] = useState(false);

    // Format Painter & Clipboard
    const [formatPainterStyle, setFormatPainterStyle] = useState(null);
    const [screenshotBusy, setScreenshotBusy] = useState(false);
    const formatPainterRef = useRef(null);
    const formatPainterPendingApplyRef = useRef(false);
    const selectionRangeRef = useRef(selectionRange);
    useEffect(() => {
        formatPainterRef.current = formatPainterStyle;
        if (!formatPainterStyle) formatPainterPendingApplyRef.current = false;
    }, [formatPainterStyle]);
    useEffect(() => {
        selectionRangeRef.current = selectionRange;
    }, [selectionRange]);
    const [internalClipboard, setInternalClipboard] = useState(null); // { cellsMatrix, coords, isCut }

    // Drawers & Modals
    const [showWelcomeHub, setShowWelcomeHub] = useState(false);
    const [showCloudOpenModal, setShowCloudOpenModal] = useState(false);
    const [showShareModal, setShowShareModal] = useState(false);
    const [showCommentsDrawer, setShowCommentsDrawer] = useState(false);
    const [showChartBuilder, setShowChartBuilder] = useState(false);
    const [showOfficeIntel, setShowOfficeIntel] = useState(false);
    const [officeIntelMode, setOfficeIntelMode] = useState('chat');
    const [showFindReplace, setShowFindReplace] = useState(false);
    const [showCondFormat, setShowCondFormat] = useState(false);
    const [showValidationModal, setShowValidationModal] = useState(false);
    const [showNamedRanges, setShowNamedRanges] = useState(false);
    const [showRemoveDuplicates, setShowRemoveDuplicates] = useState(false);
    const [showSplitText, setShowSplitText] = useState(false);
    const [showDataEntryForm, setShowDataEntryForm] = useState(false);
    const [showSchoolData, setShowSchoolData] = useState(false);
    const [schoolDataLoading, setSchoolDataLoading] = useState(false);
    const [showRevisions, setShowRevisions] = useState(false);
    const [revisionsInitialCreateNamed, setRevisionsInitialCreateNamed] = useState(false);
    const [revisionRefreshTick, setRevisionRefreshTick] = useState(0);
    const [showShortcuts, setShowShortcuts] = useState(false);
    const [showPrintPreview, setShowPrintPreview] = useState(false);
    const [printPreviewMarginsMode, setPrintPreviewMarginsMode] = useState(false);
    const [showHeaderFooterModal, setShowHeaderFooterModal] = useState(false);
    const [showNormalPageBreaks, setShowNormalPageBreaks] = useState(false);
    const [exportingPdf, setExportingPdf] = useState(false);
    const [schoolContext, setSchoolContext] = useState(null);
    const [renameModal, setRenameModal] = useState(null);
    const [hyperlinkModal, setHyperlinkModal] = useState(null);
    const [imageModal, setImageModal] = useState(null);
    const [contextMenu, setContextMenu] = useState(null);
    const [validationDropdown, setValidationDropdown] = useState(null);
    const [validationTarget, setValidationTarget] = useState('A1');
    const [authRequiredPrompt, setAuthRequiredPrompt] = useState(false);
    const [showSaveAsModal, setShowSaveAsModal] = useState(false);
    const [showCommandPalette, setShowCommandPalette] = useState(false);
    const [openRenameSignal, setOpenRenameSignal] = useState(0);
    const [ribbonMode, setRibbonMode] = useState(() => (
        typeof window !== 'undefined' && localStorage.getItem('labrec_excel_ribbon_mode') === 'classic'
            ? 'classic'
            : 'simplified'
    ));

    // Find & Replace
    const [findQuery, setFindQuery] = useState('');
    const [replaceQuery, setReplaceQuery] = useState('');
    const [matchCase, setMatchCase] = useState(false);
    const [activeMatchIdx, setActiveMatchIdx] = useState(0);

    // Chart config (Excel-parity + 3D/dark-mode + inline style fields)
    const buildNormalizedChartConfig = useCallback((chart = {}) => ({
        title: chart.title || 'Lab Metrics Comparison',
        titleAlign: chart.titleAlign || 'left',
        range: chart.range || 'A1:D5',
        type: chart.type || 'bar',
        barLayout: chart.barLayout || 'vertical',
        stacking: chart.stacking || 'clustered',
        lineCurve: chart.lineCurve || 'monotone',
        showMarkers: chart.showMarkers !== undefined ? Boolean(chart.showMarkers) : true,
        palette: chart.palette || 'emerald',
        chartTheme: chart.chartTheme || 'auto',
        seriesCols: Array.isArray(chart.seriesCols) ? chart.seriesCols : [],
        legendPosition: chart.legendPosition || (chart.showLegend === false ? 'none' : 'bottom'),
        showLegend: chart.showLegend !== undefined ? Boolean(chart.showLegend) : (chart.legendPosition !== 'none'),
        showHorizontalGrid: chart.showHorizontalGrid !== undefined ? Boolean(chart.showHorizontalGrid) : true,
        showVerticalGrid: Boolean(chart.showVerticalGrid),
        showDataLabels: Boolean(chart.showDataLabels),
        xAxisTitle: chart.xAxisTitle || '',
        yAxisTitle: chart.yAxisTitle || '',
        yAxisMin: chart.yAxisMin ?? '',
        yAxisMax: chart.yAxisMax ?? '',
        yAxisFormat: chart.yAxisFormat || 'auto',
        switchRowCol: Boolean(chart.switchRowCol),
        useFirstRowAsHeaders: chart.useFirstRowAsHeaders !== undefined ? chart.useFirstRowAsHeaders : 'auto',
        useFirstColAsLabels: chart.useFirstColAsLabels !== undefined ? chart.useFirstColAsLabels : 'auto',
        titleStyle: chart.titleStyle && typeof chart.titleStyle === 'object' ? chart.titleStyle : {},
        xAxisTitleStyle: chart.xAxisTitleStyle && typeof chart.xAxisTitleStyle === 'object' ? chart.xAxisTitleStyle : {},
        yAxisTitleStyle: chart.yAxisTitleStyle && typeof chart.yAxisTitleStyle === 'object' ? chart.yAxisTitleStyle : {}
    }), []);

    const [chartConfig, setChartConfig] = useState(() => buildNormalizedChartConfig());

    // Synchronous edit buffer ref to completely eliminate cell click-away text loss
    const liveEditRef = useRef({
        coord: null,
        sheetIndex: 0,
        value: '',
        isEditing: false,
        initialValue: ''
    });

    const isSelectingRef = useRef(false);
    const fillDragRef = useRef(null);
    const headerDragRef = useRef(null);
    const gridContainerRef = useRef(null);
    const cellInputRef = useRef(null);
    const nameBoxInputRef = useRef(null);
    const formulaInputRef = useRef(null);
    const localFileInputRef = useRef(null);
    const editModeKindRef = useRef('type'); // 'type' (typing directly on cell) | 'f2' (caret edits inside value)
    const focusSourceRef = useRef('grid'); // 'cell' | 'formulabar' | 'grid'
    const editCaretPosRef = useRef(0);
    const formulaPointOriginRef = useRef(null);
    const formulaPointSpanRef = useRef(null);
    const formulaDragAnchorRef = useRef(null);
    const formulaPointEndRef = useRef(null);
    const formulaArrowPointEnabledRef = useRef(false);

    const focusGridContainer = useCallback(() => {
        requestAnimationFrame(() => {
            gridContainerRef.current?.focus({ preventScroll: true });
        });
    }, []);

    // Cross-sheet Dependency Graph
    const depGraphRef = useRef(new SheetDependencyGraph());
    useEffect(() => {
        depGraphRef.current.rebuildWorkbook(sheets);
    }, [activeTabId, sheets]);

    // Sync formulaInput when selected cell changes (and not currently editing!)
    useEffect(() => {
        if (!liveEditRef.current.isEditing) {
            const c = activeSheet?.cells?.[selectedCell];
            if (c?.formula) {
                const fStr = String(c.formula);
                setFormulaInput(fStr.startsWith('=') ? fStr : `=${fStr}`);
            } else {
                setFormulaInput(c?.val !== undefined && c?.val !== null ? String(c.val) : '');
            }
        }
    }, [selectedCell, activeSheet, activeSheet?.cells]);

    // Highlight referenced formula ranges while editing formula
    const highlightedRefs = useMemo(() => {
        const str = editingCell ? liveEditValue : formulaInput;
        if (!str || !String(str).startsWith('=')) return [];
        const originSheetName = editingCell
            ? (sheets[editingSheetIndex]?.name || 'Sheet1')
            : (activeSheet?.name || 'Sheet1');
        return extractFormulaReferences(str).map((r) => ({
            ...r,
            sheetName: r.sheetName || originSheetName
        }));
    }, [editingCell, liveEditValue, formulaInput, sheets, editingSheetIndex, activeSheet?.name]);

    // =========================================================================
    // NON-DESTRUCTIVE MULTI-WORKBOOK OPENER & URL INITIALIZATION
    // =========================================================================
    const openWorkbookInTab = useCallback((recordInput, { replaceCurrentIfStarter = true } = {}) => {
        const sanitized = sanitizeCachedWorkbookTab(recordInput);
        const nextRecord = createWorkbookTabRecord({
            ...sanitized,
            isPristineStarter: false
        });

        setTabs((prev) => {
            const matchExisting = prev.find((t) =>
                (nextRecord.docId && t.docId === nextRecord.docId) ||
                (nextRecord.mediaDocId && t.mediaDocId === nextRecord.mediaDocId)
            );
            if (matchExisting) {
                setActiveTabId(matchExisting.id);
                return prev.map((t) => (
                    t.id === matchExisting.id
                        ? {
                            ...t,
                            docId: nextRecord.docId || t.docId,
                            mediaDocId: nextRecord.mediaDocId || t.mediaDocId,
                            title: nextRecord.title,
                            sheets: nextRecord.sheets,
                            activeSheetIndex: nextRecord.activeSheetIndex ?? t.activeSheetIndex,
                            condRules: nextRecord.condRules ?? t.condRules,
                            namedRanges: nextRecord.namedRanges ?? t.namedRanges,
                            freezeRows: nextRecord.freezeRows ?? t.freezeRows,
                            freezeCols: nextRecord.freezeCols ?? t.freezeCols,
                            headerFooter: nextRecord.headerFooter ?? t.headerFooter,
                            printSettings: nextRecord.printSettings ?? t.printSettings,
                            version: nextRecord.version,
                            permission: nextRecord.permission,
                            shareToken: nextRecord.shareToken || t.shareToken,
                            isDirty: Boolean(nextRecord.isDirty)
                        }
                        : t
                ));
            }

            const curActive = prev.find((t) => t.id === activeTabIdRef.current);
            if (replaceCurrentIfStarter && curActive && curActive.isPristineStarter && !curActive.isDirty && !curActive.docId) {
                const updated = { ...nextRecord, id: curActive.id };
                setActiveTabId(curActive.id);
                return prev.map((t) => (t.id === curActive.id ? updated : t));
            }

            setActiveTabId(nextRecord.id);
            return [...prev, nextRecord];
        });

        setSelectedCell(nextRecord.selectedCell || 'A1');
        setSelectionRange({ start: nextRecord.selectedCell || 'A1', end: nextRecord.selectedCell || 'A1' });
        setEditingCell(null);
        liveEditRef.current.isEditing = false;
    }, []);

    // Helper: Resolve activeSheet whether backend stored index number or sheet name string
    const resolveLoadedActiveSheetIndex = useCallback((content, loadedSheets) => {
        if (typeof content?.activeSheet === 'number' && content.activeSheet >= 0 && content.activeSheet < loadedSheets.length) {
            return content.activeSheet;
        }
        if (typeof content?.activeSheet === 'string') {
            const idx = loadedSheets.findIndex((s) => s.name === content.activeSheet);
            if (idx >= 0) return idx;
        }
        return 0;
    }, []);

    // Helper: Merge IndexedDB offline draft if user edited offline and later reloaded
    const mergePendingOfflineDraftIfNewer = useCallback(async ({ docId, mediaDocId, updatedAt, content, title }) => {
        try {
            const pending = await findPendingOfflineDraft('excel', { docId, mediaDocId });
            const serverMs = updatedAt ? new Date(updatedAt).getTime() : 0;
            if (shouldRestoreOfflineDraft(pending, serverMs) && Array.isArray(pending.content?.sheets)) {
                toast('Restored unsynced offline changes — syncing...', { icon: '🔄' });
                return {
                    title: pending.title || title,
                    content: pending.content,
                    isDirty: true
                };
            }
        } catch {}
        return { title, content, isDirty: false };
    }, []);

    // Load document from URL query params (?docId, ?id, ?shareToken, ?driveFileId, ?fileUrl)
    const loadedQueryRef = useRef('');
    useEffect(() => {
        const qDocId = searchParams?.get('docId') || searchParams?.get('id');
        const qShare = searchParams?.get('shareToken');
        const qFileUrl = searchParams?.get('fileUrl');
        const qDriveId = searchParams?.get('driveFileId');
        const qTitle = searchParams?.get('title');
        const sig = `${qDocId || ''}|${qShare || ''}|${qDriveId || ''}|${qFileUrl || ''}`;
        if (!sig.replace(/\|/g, '') || loadedQueryRef.current === sig) return;
        loadedQueryRef.current = sig;

        const hydrateFromQuery = async () => {
            try {
                if (qShare) {
                    const base = process.env.NEXT_PUBLIC_API_URL || '/api';
                    const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
                    const resp = await fetch(`${base.replace(/\/$/, '')}/office/documents/shared/${encodeURIComponent(qShare)}`, {
                        headers
                    });
                    const payload = await resp.json();
                    if (resp.status === 401) {
                        setAuthRequiredPrompt(true);
                        return;
                    }
                    if (!resp.ok || !payload?.success) {
                        toast.error(payload?.message || 'Unable to open shared workbook');
                        return;
                    }
                    const d = payload.data;
                    const content = typeof d.current_content === 'string'
                        ? JSON.parse(d.current_content || '{}')
                        : (d.current_content || {});
                    const loadedSheets = Array.isArray(content.sheets) && content.sheets.length ? content.sheets : [{ name: 'Sheet1', cells: {} }];
                    openWorkbookInTab({
                        docId: d.id,
                        shareToken: qShare,
                        permission: d.permission || 'view',
                        version: Number(d.version) || 1,
                        title: d.title || 'Shared Workbook',
                        sheets: loadedSheets,
                        activeSheetIndex: resolveLoadedActiveSheetIndex(content, loadedSheets),
                        condRules: content.condRules || [],
                        namedRanges: content.namedRanges || {},
                        freezeRows: Number(content.freezeRows ?? (content.freezeHeader ? 1 : 0)),
                        freezeCols: Number(content.freezeCols ?? (content.freezeCol ? 1 : 0)),
                        headerFooter: content.headerFooter || null,
                        printSettings: content.printSettings || createDefaultPrintSettings('excel')
                    });
                    return;
                }

                if (qDriveId) {
                    const res = await api.get(`/office/documents/drive/${encodeURIComponent(qDriveId)}`);
                    if (res?.data?.success && res.data.data) {
                        const d = res.data.data;
                        const content = d.current_content || d.content || {};
                        const loadedSheets = Array.isArray(content.sheets) && content.sheets.length ? content.sheets : [{ name: 'Sheet1', cells: {} }];
                        openWorkbookInTab({
                            docId: d.id || null,
                            isDriveFile: true,
                            version: Number(d.version) || 1,
                            permission: 'edit',
                            title: d.title || qTitle || 'Drive Workbook',
                            sheets: loadedSheets,
                            activeSheetIndex: resolveLoadedActiveSheetIndex(content, loadedSheets),
                            condRules: content.condRules || [],
                            namedRanges: content.namedRanges || {},
                            freezeRows: Number(content.freezeRows ?? (content.freezeHeader ? 1 : 0)),
                            freezeCols: Number(content.freezeCols ?? (content.freezeCol ? 1 : 0)),
                            headerFooter: content.headerFooter || null,
                            printSettings: content.printSettings || createDefaultPrintSettings('excel')
                        }, { replaceCurrentIfStarter: true });
                    }
                    return;
                }

                if (qDocId) {
                    let res = await api.get(`/office/documents/${qDocId}`).catch(() => null);
                    const hasOfficeSheets = Boolean(
                        res?.data?.success &&
                        (res.data?.data?.current_content?.sheets?.length ||
                            (typeof res.data?.data?.current_content === 'string' && res.data.data.current_content.includes('"sheets"')))
                    );
                    if (!hasOfficeSheets) {
                        res = await api.get(`/office/documents/${qDocId}/download-parsed`).catch(() => res);
                    }
                    if (res?.data?.success && res.data.data) {
                        const d = res.data.data;
                        const rawContent = d.current_content ?? d.content ?? d;
                        const parsedContent = typeof rawContent === 'string'
                            ? JSON.parse(rawContent || '{}')
                            : (rawContent || {});
                        // Never assign a CloudVault Document.id into docId when officeDocId is null
                        const resolvedOfficeDocId = d.officeDocId !== undefined ? d.officeDocId : (d.current_content ? d.id : null);
                        const resolvedMediaDocId = d.mediaDocId || d.metadata?.documentId || (!resolvedOfficeDocId ? qDocId : null);
                        const merged = await mergePendingOfflineDraftIfNewer({
                            docId: resolvedOfficeDocId,
                            mediaDocId: resolvedMediaDocId,
                            updatedAt: d.updated_at,
                            content: parsedContent,
                            title: d.title || qTitle || 'Workbook'
                        });
                        const content = merged.content || parsedContent;
                        const loadedSheets = Array.isArray(content.sheets) && content.sheets.length ? content.sheets : [{ name: 'Sheet1', cells: {} }];
                        openWorkbookInTab({
                            docId: resolvedOfficeDocId || null,
                            mediaDocId: resolvedMediaDocId,
                            title: merged.title || d.title || qTitle || 'Workbook',
                            version: Number(d.version) || 1,
                            permission: d.permission || 'edit',
                            sheets: loadedSheets,
                            activeSheetIndex: resolveLoadedActiveSheetIndex(content, loadedSheets),
                            condRules: content.condRules || [],
                            namedRanges: content.namedRanges || {},
                            freezeRows: Number(content.freezeRows ?? (content.freezeHeader ? 1 : 0)),
                            freezeCols: Number(content.freezeCols ?? (content.freezeCol ? 1 : 0)),
                            headerFooter: content.headerFooter || null,
                            printSettings: content.printSettings || createDefaultPrintSettings('excel'),
                            isDirty: merged.isDirty
                        }, { replaceCurrentIfStarter: true });
                        return;
                    }

                    // Offline fallback: if API failed because we're offline, recover from IndexedDB!
                    const offlinePending = await findPendingOfflineDraft('excel', { docId: qDocId, mediaDocId: qDocId });
                    if (offlinePending?.content?.sheets) {
                        const loadedSheets = offlinePending.content.sheets;
                        openWorkbookInTab({
                            docId: offlinePending.docId || null,
                            mediaDocId: offlinePending.mediaDocId || qDocId,
                            title: offlinePending.title || qTitle || 'Offline Workbook',
                            sheets: loadedSheets,
                            activeSheetIndex: resolveLoadedActiveSheetIndex(offlinePending.content, loadedSheets),
                            condRules: offlinePending.content.condRules || [],
                            namedRanges: offlinePending.content.namedRanges || {},
                            freezeRows: Number(offlinePending.content.freezeRows ?? 0),
                            freezeCols: Number(offlinePending.content.freezeCols ?? 0),
                            headerFooter: offlinePending.content.headerFooter || null,
                            printSettings: offlinePending.content.printSettings || createDefaultPrintSettings('excel'),
                            isDirty: true
                        }, { replaceCurrentIfStarter: true });
                        setOfflineSavedLocal(true);
                        toast('Opened offline cached workbook — changes will sync when online');
                    }
                    return;
                }

                if (qFileUrl) {
                    const resp = await fetch(qFileUrl);
                    const buf = await resp.arrayBuffer();
                    const parsed = await parseXlsxFileToWorkbook(buf, qTitle || 'RemoteWorkbook.xlsx');
                    openWorkbookInTab({
                        docId: null,
                        permission: 'edit',
                        ...parsed
                    });
                }
            } catch (err) {
                console.error('[LabSheets] Failed to hydrate URL workbook:', err);
                toast.error('Could not load requested workbook');
            }
        };

        hydrateFromQuery();
    }, [searchParams, accessToken, openWorkbookInTab, mergePendingOfflineDraftIfNewer, resolveLoadedActiveSheetIndex]);

    // Fetch live school profile context (school name, logo crest) for Headers, Footers & Page Layout
    useEffect(() => {
        if (!isAuthenticated) return undefined;
        let cancelled = false;
        api.get('/office/documents/school-context')
            .then((res) => {
                if (!cancelled && res.data?.success && res.data.data) {
                    setSchoolContext(res.data.data);
                }
            })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [isAuthenticated]);

    // =========================================================================
    // REAL-TIME COLLABORATION & DELTA PATCH HOOK
    // =========================================================================
    const applyRemoteOpsToTab = useCallback((ops = []) => {
        if (!Array.isArray(ops) || ops.length === 0) return;
        updateTab((tab) => {
            const nextSheets = cloneSheetsShallow(tab.sheets);
            let nextCondRules = tab.condRules;
            let nextNamedRanges = tab.namedRanges;
            let nextFreezeR = tab.freezeRows;
            let nextFreezeC = tab.freezeCols;

            for (const op of ops) {
                if (!op || typeof op !== 'object') continue;
                const sIdx = typeof op.sheetName === 'string'
                    ? nextSheets.findIndex((s) => s.name?.toLowerCase() === op.sheetName.toLowerCase())
                    : (typeof op.sheetIndex === 'number' ? op.sheetIndex : 0);

                if (op.type === 'cell_set' && sIdx >= 0 && nextSheets[sIdx] && op.cellKey) {
                    const k = String(op.cellKey).toUpperCase();
                    if (op.cell === null) delete nextSheets[sIdx].cells[k];
                    else nextSheets[sIdx].cells[k] = { ...op.cell };
                } else if (op.type === 'cell_batch' && sIdx >= 0 && nextSheets[sIdx] && op.updates) {
                    Object.entries(op.updates).forEach(([rawK, val]) => {
                        const k = String(rawK).toUpperCase();
                        if (val === null) delete nextSheets[sIdx].cells[k];
                        else nextSheets[sIdx].cells[k] = { ...val };
                    });
                } else if (op.type === 'sheet_meta' && sIdx >= 0 && nextSheets[sIdx] && op.patch) {
                    nextSheets[sIdx] = { ...nextSheets[sIdx], ...op.patch };
                } else if (op.type === 'sheet_add' && op.sheet) {
                    if (!nextSheets.some((s) => s.name === op.sheet.name)) {
                        nextSheets.push({ cells: {}, ...op.sheet });
                    }
                } else if (op.type === 'sheet_delete' && sIdx >= 0 && nextSheets.length > 1) {
                    nextSheets.splice(sIdx, 1);
                } else if (op.type === 'workbook_meta' && op.patch) {
                    if (op.patch.condRules !== undefined) nextCondRules = op.patch.condRules;
                    if (op.patch.namedRanges !== undefined) nextNamedRanges = op.patch.namedRanges;
                    if (op.patch.freezeRows !== undefined) nextFreezeR = op.patch.freezeRows;
                    if (op.patch.freezeCols !== undefined) nextFreezeC = op.patch.freezeCols;
                }
            }

            return {
                sheets: nextSheets,
                condRules: nextCondRules,
                namedRanges: nextNamedRanges,
                freezeRows: nextFreezeR,
                freezeCols: nextFreezeC
            };
        });
    }, [updateTab]);

    const applyRemoteFullSync = useCallback(({ docId: syncedId, version: v, current_content, title: t }) => {
        if (!current_content) return;
        const parsed = typeof current_content === 'string' ? JSON.parse(current_content) : current_content;
        setTabs((prev) => prev.map((tab) => {
            if (tab.docId !== syncedId) return tab;
            return {
                ...tab,
                title: t || tab.title,
                version: v || tab.version,
                sheets: Array.isArray(parsed.sheets) && parsed.sheets.length ? parsed.sheets : tab.sheets,
                condRules: parsed.condRules || tab.condRules,
                namedRanges: parsed.namedRanges || tab.namedRanges
            };
        }));
    }, []);

    const navigateToSheetAndCell = useCallback((sheetName, cellKey) => {
        const idx = tabsRef.current
            .find((t) => t.id === activeTabIdRef.current)
            ?.sheets.findIndex((s) => s.name?.toLowerCase() === String(sheetName).toLowerCase());
        if (idx >= 0) {
            updateTab({ activeSheetIndex: idx });
        }
        if (cellKey) {
            setSelectedCell(cellKey);
            setSelectionRange({ start: cellKey, end: cellKey });
        }
    }, [updateTab]);

    const scheduleMediaBinarySync = useCallback((tabSnapshot, titleOverride = null, contentOverride = null) => {
        if (!tabSnapshot?.mediaDocId || !isAuthenticated || !navigator.onLine) return;
        if (mediaSyncTimerRef.current) clearTimeout(mediaSyncTimerRef.current);
        mediaSyncTimerRef.current = setTimeout(async () => {
            const latest = tabsRef.current.find((t) => t.id === tabSnapshot.id) || tabSnapshot;
            if (!latest?.mediaDocId || !latest?.docId) return;
            const sh = latestSheetsByTabRef.current.get(latest.id) || latest.sheets;
            const fRows = Number(sh[latest.activeSheetIndex || 0]?.freezeRows ?? latest.freezeRows ?? 0);
            const fCols = Number(sh[latest.activeSheetIndex || 0]?.freezeCols ?? latest.freezeCols ?? 0);
            const payloadContent = contentOverride || {
                sheets: sh,
                activeSheet: latest.activeSheetIndex || 0,
                freezeHeader: fRows > 0,
                freezeCol: fCols > 0,
                freezeRows: fRows,
                freezeCols: fCols,
                condRules: latest.condRules || [],
                namedRanges: latest.namedRanges || {},
                headerFooter: latest.headerFooter,
                printSettings: latest.printSettings
            };
            try {
                await api.post('/office/documents/save-to-media-files', {
                    officeDocId: latest.docId,
                    documentId: latest.mediaDocId,
                    docType: 'excel',
                    format: 'xlsx',
                    title: String(titleOverride || latest.title || 'Untitled Spreadsheet').trim(),
                    content: payloadContent
                });
            } catch (err) {
                console.warn('[LabSheets] Background CloudVault .xlsx sync warning:', err?.response?.data?.message || err?.message);
            }
        }, 3500);
    }, [isAuthenticated]);

    useEffect(() => {
        return () => {
            if (mediaSyncTimerRef.current) clearTimeout(mediaSyncTimerRef.current);
        };
    }, []);

    const collab = useSpreadsheetCollab({
        docId: activeTab?.docId || null,
        shareToken: activeTab?.shareToken || null,
        permission: activeTab?.permission || 'edit',
        version: activeTab?.version || 1,
        activeSheetName: activeSheet?.name || 'Sheet1',
        selectedCell,
        title: activeTab?.title || 'Untitled Spreadsheet',
        onDocIdResolved: ({ oldDocId, docId: resolvedId, mediaDocId: resolvedMediaId, version: nextVer }) => {
            setTabs((prev) => prev.map((t) => (
                t.docId === oldDocId || (resolvedMediaId && t.mediaDocId === resolvedMediaId)
                    ? { ...t, docId: resolvedId, mediaDocId: resolvedMediaId || t.mediaDocId, version: nextVer }
                    : t
            )));
        },
        onVersionUpdate: (nextVer, targetDocId) => {
            setLastSavedAt(new Date());
            setOfflineSavedLocal(false);
            lastFailedSaveSigRef.current = '';
            const matchedTab = tabsRef.current.find((t) => t.docId === targetDocId || (t.mediaDocId && t.docId === targetDocId));
            setTabs((prev) => prev.map((t) => (t.docId === targetDocId ? { ...t, version: nextVer, isDirty: false } : t)));
            if (matchedTab) {
                clearIndexedOfflineDraft('excel', targetDocId || matchedTab.id).catch(() => {});
                if (matchedTab.mediaDocId) {
                    scheduleMediaBinarySync({ ...matchedTab, docId: targetDocId });
                }
            }
        },
        onRemoteOps: applyRemoteOpsToTab,
        onRemoteSync: applyRemoteFullSync,
        onNavigateToTarget: navigateToSheetAndCell,
        onRevisionCreated: () => setRevisionRefreshTick((n) => n + 1)
    });

    // =========================================================================
    // CROSS-SHEET RECALCULATION & MUTATION PIPELINE
    // =========================================================================
    const commitCellChanges = useCallback((patchMap, { sheetIdx = activeSheetIndex, pushUndo = true } = {}) => {
        const tab = tabsRef.current.find((t) => t.id === activeTabIdRef.current);
        if (!tab || tab.permission !== 'edit') {
            if (tab?.permission !== 'edit') {
                toast.error('View-only workbook. Click "Make a Copy" to edit.');
            }
            return;
        }

        const nextSheets = cloneSheetsShallow(tab.sheets);
        const targetSheet = nextSheets[sheetIdx];
        if (!targetSheet) return;

        const undoSnapshot = pushUndo ? cloneSheetsShallow(tab.sheets) : null;
        const deltaUpdatesBySheet = { [targetSheet.name]: {} };
        const graph = depGraphRef.current;

        // 1. Apply primary edits
        Object.entries(patchMap || {}).forEach(([rawKey, valSpec]) => {
            const coord = String(rawKey).toUpperCase().replace(/\$/g, '');
            if (!coord) return;

            if (valSpec === null) {
                delete targetSheet.cells[coord];
                graph.updateWorkbookCellFormula(targetSheet.name, coord, '');
                deltaUpdatesBySheet[targetSheet.name][coord] = null;
            } else {
                const entry = { ...(targetSheet.cells[coord] || {}), ...valSpec };
                if (typeof entry.formula === 'string' && entry.formula.startsWith('=')) {
                    entry.val = evaluateCellFormula(entry.formula, targetSheet.cells, new Set([`${targetSheet.name}!${coord}`]), nextSheets, tab.namedRanges);
                    graph.updateWorkbookCellFormula(targetSheet.name, coord, entry.formula);
                } else {
                    delete entry.formula;
                    graph.updateWorkbookCellFormula(targetSheet.name, coord, '');
                }
                targetSheet.cells[coord] = entry;
                deltaUpdatesBySheet[targetSheet.name][coord] = entry;
            }
        });

        // 2. Cascade dependent formulas across all sheets via DAG
        const allAffectedNodes = new Map();
        Object.keys(patchMap || {}).forEach((coord) => {
            const dependents = graph.getWorkbookRecalculationOrder(targetSheet.name, coord) || [];
            dependents.forEach((node) => {
                allAffectedNodes.set(`${node.sheetNameLower}::${node.cellKey}`, node);
            });
        });

        allAffectedNodes.forEach((node) => {
            const depSheet = nextSheets.find((s) => s.name?.toLowerCase() === node.sheetNameLower);
            if (!depSheet) return;
            const depCell = depSheet.cells?.[node.cellKey];
            if (depCell?.formula) {
                const evaluated = evaluateCellFormula(
                    depCell.formula,
                    depSheet.cells,
                    new Set([`${depSheet.name}!${node.cellKey}`]),
                    nextSheets,
                    tab.namedRanges
                );
                depSheet.cells[node.cellKey] = { ...depCell, val: evaluated };
                if (!deltaUpdatesBySheet[depSheet.name]) deltaUpdatesBySheet[depSheet.name] = {};
                deltaUpdatesBySheet[depSheet.name][node.cellKey] = depSheet.cells[node.cellKey];
            }
        });

        const nextUndoStack = pushUndo
            ? [...(tab.undoStack || []).slice(-39), undoSnapshot]
            : tab.undoStack;

        latestSheetsByTabRef.current.set(tab.id, nextSheets);
        lastFailedSaveSigRef.current = '';

        updateTab({
            sheets: nextSheets,
            undoStack: nextUndoStack,
            redoStack: pushUndo ? [] : tab.redoStack,
            isDirty: true,
            isPristineStarter: false
        }, tab.id);

        if (tab.docId) {
            const ops = Object.entries(deltaUpdatesBySheet)
                .filter(([, updates]) => Object.keys(updates).length > 0)
                .map(([sheetName, updates]) => ({ type: 'cell_batch', sheetName, updates }));
            if (ops.length > 0) collab.queueOps(tab.docId, ops);
        }
        return nextSheets;
    }, [activeSheetIndex, collab, updateTab]);

    // Synchronous commit for any active cell edit (CRITICAL click-away fix!)
    const commitPendingEditIfAny = useCallback(() => {
        const pending = liveEditRef.current;
        if (!pending.isEditing || !pending.coord) return false;

        const { coord, sheetIndex, value } = pending;
        const origin = formulaPointOriginRef.current;
        formulaPointOriginRef.current = null;
        formulaPointSpanRef.current = null;
        formulaDragAnchorRef.current = null;
        formulaPointEndRef.current = null;
        formulaArrowPointEnabledRef.current = false;
        setFormulaPointSheetNotice(null);

        liveEditRef.current = {
            coord: null,
            sheetIndex: 0,
            value: '',
            isEditing: false,
            initialValue: ''
        };
        setEditingCell(null);
        setInlineSugIdx(0);
        focusSourceRef.current = 'grid';
        collab.emitCellEditing(sheets[sheetIndex]?.name || 'Sheet1', coord, false);

        const tab = tabsRef.current.find((t) => t.id === activeTabIdRef.current);
        if (!tab || tab.permission !== 'edit') return false;

        const targetSheet = tab.sheets[sheetIndex];
        const validationRule = targetSheet?.validation?.[coord];
        const trimmed = String(value ?? '');

        let ok = true;
        if (validationRule && trimmed !== '') {
            if (validationRule.type === 'list' && Array.isArray(validationRule.items)) {
                if (!validationRule.items.includes(trimmed)) {
                    toast.error(`Invalid value for ${coord}. Allowed: ${validationRule.items.join(', ')}`);
                    ok = false;
                }
            } else if (validationRule.type === 'number_range') {
                const n = Number(trimmed);
                if (isNaN(n) || n < Number(validationRule.min) || n > Number(validationRule.max)) {
                    toast.error(`Value in ${coord} must be between ${validationRule.min} and ${validationRule.max}`);
                    ok = false;
                }
            }
        }

        if (ok && !(trimmed === '' && !targetSheet?.cells?.[coord])) {
            const parsed = parseTypedCellInput(trimmed, targetSheet?.cells?.[coord]);
            if (parsed.cleared) {
                const existing = targetSheet?.cells?.[coord];
                if (existing) {
                    const cleared = { ...existing, val: '', textPrefixQuote: false };
                    delete cleared.formula;
                    commitCellChanges({ [coord]: cleared }, { sheetIdx: sheetIndex });
                }
            } else if (parsed.formula) {
                commitCellChanges({ [coord]: { formula: parsed.formula, textPrefixQuote: false } }, { sheetIdx: sheetIndex });
            } else {
                commitCellChanges({ [coord]: parsed }, { sheetIdx: sheetIndex });
            }
        }

        if (origin && origin.sheetIndex !== activeSheetIndex) {
            updateTab({ activeSheetIndex: origin.sheetIndex });
            setSelectedCell(origin.coord);
            setSelectionRange({ start: origin.coord, end: origin.coord });
        }

        return ok;
    }, [collab, commitCellChanges, sheets, activeSheetIndex, updateTab]);

    const getSelectionBounds = useCallback(() => {
        const a = parseCellCoord(selectionRange?.start || selectedCell);
        const b = parseCellCoord(selectionRange?.end || selectedCell);
        if (!a || !b) return null;
        return {
            minC: Math.min(a.col, b.col),
            maxC: Math.max(a.col, b.col),
            minR: Math.min(a.row, b.row),
            maxR: Math.max(a.row, b.row)
        };
    }, [selectionRange, selectedCell]);

    const startEditingCell = useCallback((rawCoord, seedValue = null, modeOverride = null) => {
        if (!canEdit) {
            toast('View-only mode. Click "Make a Copy" to edit.', { icon: '🔒' });
            return;
        }
        const coord = resolveMergeAnchor(activeSheet?.cells || {}, rawCoord);
        const sheetName = activeSheet?.name || 'Sheet1';
        const lock = collab.editingLocks[`${sheetName}::${coord}`];
        if (lock) {
            toast.error(`${lock.name} is currently editing ${coord}`);
            return;
        }

        const existing = activeSheet?.cells?.[coord];
        const existingExpr = existing?.formula
            ? String(existing.formula)
            : (existing?.val !== undefined && existing?.val !== null
                ? `${existing?.textPrefixQuote ? "'" : ''}${existing.val}`
                : '');
        const initialVal = seedValue !== null ? String(seedValue) : existingExpr;

        editModeKindRef.current = modeOverride || (seedValue !== null ? 'type' : 'f2');
        focusSourceRef.current = 'cell';
        formulaPointSpanRef.current = null;
        formulaDragAnchorRef.current = null;
        formulaPointEndRef.current = null;
        formulaArrowPointEnabledRef.current = isExpectingFormulaRef(initialVal, initialVal.length);
        formulaPointOriginRef.current = null;
        setFormulaPointSheetNotice(null);

        liveEditRef.current = {
            coord,
            sheetIndex: activeSheetIndex,
            value: initialVal,
            isEditing: true,
            initialValue: existingExpr
        };
        editCaretPosRef.current = initialVal.length;
        setEditCaretPos(initialVal.length);
        setInlineSugIdx(0);
        setSelectedCell(coord);
        // Preserve multi-cell selection if Ctrl+Enter / range editing starts from existing active anchor inside selection
        setSelectionRange((prev) => {
            const a = parseCellCoord(prev?.start);
            const b = parseCellCoord(prev?.end);
            const curP = parseCellCoord(coord);
            if (a && b && curP && (a.col !== b.col || a.row !== b.row)) {
                const inside = curP.col >= Math.min(a.col, b.col) && curP.col <= Math.max(a.col, b.col)
                    && curP.row >= Math.min(a.row, b.row) && curP.row <= Math.max(a.row, b.row);
                if (inside) return prev;
            }
            return { start: coord, end: coord };
        });
        setEditingSheetIndex(activeSheetIndex);
        setEditingCell(coord);
        setLiveEditValue(initialVal);
        setFormulaInput(initialVal);
        collab.emitCellEditing(sheetName, coord, true);
    }, [canEdit, activeSheet, activeSheetIndex, collab]);

    const handleEditDraftChange = useCallback((val, caretPos = null) => {
        liveEditRef.current.value = val;
        formulaPointSpanRef.current = null;
        formulaDragAnchorRef.current = null;
        formulaPointEndRef.current = null;
        const nextPos = typeof caretPos === 'number' ? caretPos : String(val || '').length;
        editCaretPosRef.current = nextPos;
        formulaArrowPointEnabledRef.current = isExpectingFormulaRef(val, nextPos);
        setEditCaretPos(nextPos);
        setInlineSugIdx(0);
        setLiveEditValue(val);
        setFormulaInput(val);
    }, []);

    const handleEditCaretChange = useCallback((caretPos) => {
        if (typeof caretPos !== 'number') return;
        editCaretPosRef.current = caretPos;
        setEditCaretPos(caretPos);
        const span = formulaPointSpanRef.current;
        if (span && caretPos >= span.start && caretPos <= span.end) {
            return;
        }
        formulaArrowPointEnabledRef.current = isExpectingFormulaRef(liveEditRef.current.value, caretPos);
    }, []);

    const insertOrUpdatePointRef = useCallback((rawCoordOrRange, { replaceSpan = null, appendComma = false } = {}) => {
        const curFormula = String(liveEditRef.current.value || '');
        const curCaret = Math.max(0, Math.min(curFormula.length, editCaretPosRef.current ?? curFormula.length));
        const originSheetIdx = liveEditRef.current.sheetIndex ?? activeSheetIndex;
        const originSheetName = sheets[originSheetIdx]?.name || 'Sheet1';
        const targetSheetName = activeSheet?.name || 'Sheet1';

        const prevSpan = replaceSpan || formulaPointSpanRef.current;
        const canReplacePrevSpan = Boolean(
            !appendComma &&
            prevSpan &&
            curCaret >= prevSpan.start &&
            curCaret <= prevSpan.end
        );

        const refText = formatSheetQualifiedRef(rawCoordOrRange, targetSheetName, originSheetName);
        const { nextFormula, nextCaretPos, tokenSpan } = upsertFormulaRefAtCursor(
            curFormula,
            curCaret,
            refText,
            canReplacePrevSpan ? prevSpan : null,
            { appendComma }
        );

        liveEditRef.current.value = nextFormula;
        editCaretPosRef.current = nextCaretPos;
        formulaPointSpanRef.current = tokenSpan;
        formulaArrowPointEnabledRef.current = true;
        setEditCaretPos(nextCaretPos);
        setLiveEditValue(nextFormula);
        setFormulaInput(nextFormula);
        setInlineSugIdx(0);

        requestAnimationFrame(() => {
            const targetEl = focusSourceRef.current === 'formulabar' ? formulaInputRef.current : cellInputRef.current;
            if (targetEl) {
                targetEl.focus({ preventScroll: true });
                try { targetEl.setSelectionRange(nextCaretPos, nextCaretPos); } catch {}
            }
        });
    }, [activeSheetIndex, sheets, activeSheet?.name]);

    const handleFormulaPointArrowKey = useCallback((e) => {
        if (!liveEditRef.current.isEditing) return false;
        const curVal = String(liveEditRef.current.value || '');
        if (!curVal.startsWith('=')) return false;
        const curCaret = Math.max(0, Math.min(curVal.length, editCaretPosRef.current ?? curVal.length));

        if (e.key === 'F4') {
            e.preventDefault();
            e.stopPropagation();
            const res = cycleFormulaAbsoluteRef(curVal, curCaret);
            const nextFormula = typeof res === 'object' ? res.formula : res;
            const nextCaret = typeof res === 'object' ? res.caretPos : String(nextFormula).length;
            liveEditRef.current.value = nextFormula;
            editCaretPosRef.current = nextCaret;
            setEditCaretPos(nextCaret);
            setLiveEditValue(nextFormula);
            setFormulaInput(nextFormula);
            requestAnimationFrame(() => {
                const targetEl = focusSourceRef.current === 'formulabar' ? formulaInputRef.current : cellInputRef.current;
                try { targetEl?.setSelectionRange(nextCaret, nextCaret); } catch {}
            });
            return true;
        }

        if (e.key === 'F2') {
            e.preventDefault();
            e.stopPropagation();
            formulaArrowPointEnabledRef.current = !formulaArrowPointEnabledRef.current;
            editModeKindRef.current = formulaArrowPointEnabledRef.current ? 'type' : 'f2';
            return true;
        }

        const dirMap = { ArrowDown: [0, 1], ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowLeft: [-1, 0] };
        if (!dirMap[e.key]) return false;

        const tokAtCaret = getFormulaPointTokenAtCursor(curVal, curCaret, formulaPointSpanRef.current);
        const expectingNew = isExpectingFormulaRef(curVal, curCaret);
        const canPoint = Boolean(
            formulaArrowPointEnabledRef.current ||
            expectingNew ||
            (e.shiftKey && (formulaDragAnchorRef.current || tokAtCaret))
        );
        if (!canPoint) return false;

        e.preventDefault();
        e.stopPropagation();

        if (!formulaPointOriginRef.current) {
            formulaPointOriginRef.current = {
                sheetIndex: liveEditRef.current.sheetIndex ?? activeSheetIndex,
                sheetName: sheets[liveEditRef.current.sheetIndex ?? activeSheetIndex]?.name || 'Sheet1',
                coord: liveEditRef.current.coord || selectedCell
            };
        }

        const [dCol, dRow] = dirMap[e.key];
        const mod = Boolean(e.ctrlKey || e.metaKey);

        if (e.shiftKey) {
            const anchorRaw = formulaDragAnchorRef.current?.coord
                || (tokAtCaret?.startToken && parseCellCoord(tokAtCaret.startToken) ? tokAtCaret.startToken : null)
                || (liveEditRef.current.coord || selectedCell);
            const endRaw = formulaPointEndRef.current?.coord
                || (tokAtCaret?.endToken && parseCellCoord(tokAtCaret.endToken) ? tokAtCaret.endToken : null)
                || anchorRaw;

            const anchorP = parseCellCoord(anchorRaw);
            const movingP = parseCellCoord(endRaw);
            if (!anchorP || !movingP) return false;

            let nextEndCol = movingP.col;
            let nextEndRow = movingP.row;
            if (mod) {
                const edge = findEdgeCoord(activeSheet?.cells || {}, movingP.col, movingP.row, dCol, dRow, colCount, rowCount);
                nextEndCol = edge.col;
                nextEndRow = edge.row;
            } else {
                nextEndCol = Math.max(0, Math.min(colCount - 1, movingP.col + dCol));
                nextEndRow = Math.max(1, Math.min(rowCount, movingP.row + dRow));
            }
            const nextEndCoord = resolveMergeAnchor(activeSheet?.cells || {}, `${colToLetter(nextEndCol)}${nextEndRow}`);
            const p2 = parseCellCoord(nextEndCoord) || { col: nextEndCol, row: nextEndRow };

            if (!formulaDragAnchorRef.current) {
                formulaDragAnchorRef.current = { coord: anchorRaw, sheetName: activeSheet?.name || 'Sheet1' };
            }
            formulaPointEndRef.current = { coord: nextEndCoord, sheetName: activeSheet?.name || 'Sheet1' };

            const normRange = (anchorP.col === p2.col && anchorP.row === p2.row)
                ? anchorRaw
                : `${colToLetter(Math.min(anchorP.col, p2.col))}${Math.min(anchorP.row, p2.row)}:${colToLetter(Math.max(anchorP.col, p2.col))}${Math.max(anchorP.row, p2.row)}`;
            insertOrUpdatePointRef(normRange, { replaceSpan: tokAtCaret });
            return true;
        }

        // Plain arrow inside formula point mode moves single-cell target
        const baseCoord = formulaPointEndRef.current?.coord
            || (tokAtCaret?.endToken && parseCellCoord(tokAtCaret.endToken) ? tokAtCaret.endToken : null)
            || liveEditRef.current.coord
            || selectedCell;
        const baseP = parseCellCoord(baseCoord);
        if (!baseP) return false;

        let nextCol = baseP.col;
        let nextRow = baseP.row;
        if (mod) {
            const edge = findEdgeCoord(activeSheet?.cells || {}, baseP.col, baseP.row, dCol, dRow, colCount, rowCount);
            nextCol = edge.col;
            nextRow = edge.row;
        } else {
            nextCol = Math.max(0, Math.min(colCount - 1, baseP.col + dCol));
            nextRow = Math.max(1, Math.min(rowCount, baseP.row + dRow));
        }
        const nextCoord = resolveMergeAnchor(activeSheet?.cells || {}, `${colToLetter(nextCol)}${nextRow}`);
        const sheetLabel = activeSheet?.name || 'Sheet1';
        formulaDragAnchorRef.current = { coord: nextCoord, sheetName: sheetLabel };
        formulaPointEndRef.current = { coord: nextCoord, sheetName: sheetLabel };
        insertOrUpdatePointRef(nextCoord, { replaceSpan: tokAtCaret });
        return true;
    }, [activeSheet?.cells, activeSheet?.name, activeSheetIndex, colCount, rowCount, selectedCell, sheets, insertOrUpdatePointRef]);

    const handleSelectInlineSuggestion = useCallback((funcMeta) => {
        if (!funcMeta?.name) return;
        const curVal = String(liveEditRef.current.value || '');
        const curPos = Math.max(0, Math.min(curVal.length, editCaretPosRef.current ?? curVal.length));
        const before = curVal.slice(0, curPos);
        const after = curVal.slice(curPos);
        const m = before.match(/([A-Za-z][A-Za-z0-9_.]*)$/);
        const prefix = m ? before.slice(0, before.length - m[1].length) : before;
        const inserted = `${funcMeta.name}(`;
        const nextVal = `${prefix}${inserted}${after}`;
        const nextCaret = prefix.length + inserted.length;
        handleEditDraftChange(nextVal, nextCaret);
        requestAnimationFrame(() => {
            if (cellInputRef.current) {
                cellInputRef.current.focus({ preventScroll: true });
                try { cellInputRef.current.setSelectionRange(nextCaret, nextCaret); } catch {}
            }
        });
    }, [handleEditDraftChange]);

    const moveSelection = useCallback((direction, baseCoordOverride = null, { preserveSelectionRange = false } = {}) => {
        const parsed = parseCellCoord(baseCoordOverride || selectedCell) || { col: 0, row: 1 };
        const a = parseCellCoord(selectionRange?.start);
        const b = parseCellCoord(selectionRange?.end);
        const hasMulti = preserveSelectionRange && a && b && (a.col !== b.col || a.row !== b.row);

        let nextCol = parsed.col;
        let nextRow = parsed.row;

        if (hasMulti) {
            const minC = Math.min(a.col, b.col);
            const maxC = Math.max(a.col, b.col);
            const minR = Math.min(a.row, b.row);
            const maxR = Math.max(a.row, b.row);
            const area = (maxC - minC + 1) * (maxR - minR + 1);
            // If small/medium multi-cell range is selected, wrap Tab/Enter cleanly inside selection like Excel
            if (area <= 2500) {
                if (direction === 'down') {
                    if (nextRow < maxR) nextRow++;
                    else { nextRow = minR; nextCol = nextCol < maxC ? nextCol + 1 : minC; }
                } else if (direction === 'up') {
                    if (nextRow > minR) nextRow--;
                    else { nextRow = maxR; nextCol = nextCol > minC ? nextCol - 1 : maxC; }
                } else if (direction === 'right') {
                    if (nextCol < maxC) nextCol++;
                    else { nextCol = minC; nextRow = nextRow < maxR ? nextRow + 1 : minR; }
                } else if (direction === 'left') {
                    if (nextCol > minC) nextCol--;
                    else { nextCol = maxC; nextRow = nextRow > minR ? nextRow - 1 : maxR; }
                }
                const nextCoord = resolveMergeAnchor(activeSheet?.cells || {}, `${colToLetter(nextCol)}${nextRow}`);
                setSelectedCell(nextCoord);
                collab.emitCursorMove(activeSheet?.name || 'Sheet1', nextCoord, null);
                return;
            }
        }

        if (direction === 'down') nextRow = Math.min(rowCount, parsed.row + 1);
        else if (direction === 'up') nextRow = Math.max(1, parsed.row - 1);
        else if (direction === 'right') nextCol = Math.min(colCount - 1, parsed.col + 1);
        else if (direction === 'left') nextCol = Math.max(0, parsed.col - 1);
        const nextCoord = resolveMergeAnchor(activeSheet?.cells || {}, `${colToLetter(nextCol)}${nextRow}`);
        setSelectedCell(nextCoord);
        setSelectionRange({ start: nextCoord, end: nextCoord });
        collab.emitCursorMove(activeSheet?.name || 'Sheet1', nextCoord, null);
    }, [selectedCell, selectionRange?.start, selectionRange?.end, rowCount, colCount, collab, activeSheet?.name, activeSheet?.cells]);

    const handleCommitInlineEdit = useCallback((moveDir = null, { preserveSelectionRange = false } = {}) => {
        const originCoord = formulaPointOriginRef.current?.coord || liveEditRef.current.coord;
        commitPendingEditIfAny();
        if (moveDir) moveSelection(moveDir, originCoord, { preserveSelectionRange });
        focusGridContainer();
    }, [commitPendingEditIfAny, moveSelection, focusGridContainer]);

    const handleCancelInlineEdit = useCallback(() => {
        const coord = liveEditRef.current.coord;
        const origSheetIdx = liveEditRef.current.sheetIndex;
        const origin = formulaPointOriginRef.current;
        const orig = liveEditRef.current.initialValue || '';
        formulaPointOriginRef.current = null;
        formulaPointSpanRef.current = null;
        formulaDragAnchorRef.current = null;
        formulaPointEndRef.current = null;
        formulaArrowPointEnabledRef.current = false;
        setFormulaPointSheetNotice(null);
        liveEditRef.current.isEditing = false;
        liveEditRef.current.coord = null;
        setEditingCell(null);
        setLiveEditValue('');
        setFormulaInput(orig);
        setInlineSugIdx(0);
        focusSourceRef.current = 'grid';
        if (coord) collab.emitCellEditing(sheets[origSheetIdx]?.name || 'Sheet1', coord, false);
        if (origin && origin.sheetIndex !== activeSheetIndex) {
            updateTab({ activeSheetIndex: origin.sheetIndex });
            setSelectedCell(origin.coord);
            setSelectionRange({ start: origin.coord, end: origin.coord });
        }
        focusGridContainer();
    }, [collab, sheets, activeSheetIndex, updateTab, focusGridContainer]);

    const handleFillSelectionWithCurrentDraft = useCallback(() => {
        if (!canEdit) return;
        const originCoord = liveEditRef.current?.coord || selectedCell;
        const rawDraft = liveEditRef.current?.isEditing ? liveEditRef.current.value : formulaInput;
        const sIdx = liveEditRef.current?.sheetIndex ?? activeSheetIndex;
        // Cancel edit mode cleanly before applying bulk fill
        if (liveEditRef.current?.isEditing) {
            liveEditRef.current.isEditing = false;
            liveEditRef.current.coord = null;
            setEditingCell(null);
            setInlineSugIdx(0);
            focusSourceRef.current = 'grid';
            collab.emitCellEditing(sheets[sIdx]?.name || 'Sheet1', originCoord, false);
        }
        const bounds = getSelectionBounds();
        const originP = parseCellCoord(originCoord);
        if (!originP) return;
        const targetBounds = bounds || { minC: originP.col, maxC: originP.col, minR: originP.row, maxR: originP.row };
        const area = (targetBounds.maxC - targetBounds.minC + 1) * (targetBounds.maxR - targetBounds.minR + 1);
        if (area > 5000) {
            toast.error('Select 5,000 or fewer cells for bulk Ctrl+Enter fill');
            return;
        }
        const cells = tabsRef.current.find((t) => t.id === activeTabIdRef.current)?.sheets?.[sIdx]?.cells || {};
        const patch = {};
        for (let r = targetBounds.minR; r <= targetBounds.maxR; r++) {
            for (let c = targetBounds.minC; c <= targetBounds.maxC; c++) {
                const dst = `${colToLetter(c)}${r}`;
                if (String(rawDraft ?? '').startsWith('=')) {
                    patch[dst] = {
                        formula: adjustFormulaReferences(String(rawDraft), c - originP.col, r - originP.row),
                        textPrefixQuote: false
                    };
                } else {
                    const parsed = parseTypedCellInput(rawDraft, cells[dst]);
                    if (parsed.cleared) {
                        if (cells[dst]) {
                            const cleared = { ...cells[dst], val: '', textPrefixQuote: false };
                            delete cleared.formula;
                            patch[dst] = cleared;
                        }
                    } else {
                        patch[dst] = parsed;
                    }
                }
            }
        }
        if (Object.keys(patch).length > 0) {
            commitCellChanges(patch, { sheetIdx: sIdx });
        }
        focusGridContainer();
    }, [canEdit, selectedCell, formulaInput, activeSheetIndex, collab, sheets, getSelectionBounds, commitCellChanges, focusGridContainer]);

    const handleApplyLiveStyle = useCallback((stylePatch) => {
        const targetCoord = liveEditRef.current?.coord || editingCell;
        if (!canEdit || !targetCoord) return;
        const sIdx = liveEditRef.current?.sheetIndex ?? activeSheetIndex;
        const curCell = tabsRef.current.find((t) => t.id === activeTabIdRef.current)?.sheets?.[sIdx]?.cells?.[targetCoord] || {};
        commitCellChanges({ [targetCoord]: { ...curCell, ...stylePatch } }, { sheetIdx: sIdx });
        requestAnimationFrame(() => cellInputRef.current?.focus({ preventScroll: true }));
    }, [canEdit, editingCell, activeSheetIndex, commitCellChanges]);

    const handleInsertNewlineInEdit = useCallback(() => {
        const el = cellInputRef.current;
        const curVal = String(liveEditRef.current?.value || '');
        const start = typeof el?.selectionStart === 'number' ? el.selectionStart : curVal.length;
        const end = typeof el?.selectionEnd === 'number' ? el.selectionEnd : start;
        const nextVal = `${curVal.slice(0, start)}\n${curVal.slice(end)}`;
        handleEditDraftChange(nextVal, start + 1);
        const targetCoord = liveEditRef.current?.coord || editingCell;
        if (canEdit && targetCoord) {
            const sIdx = liveEditRef.current?.sheetIndex ?? activeSheetIndex;
            const curCell = tabsRef.current.find((t) => t.id === activeTabIdRef.current)?.sheets?.[sIdx]?.cells?.[targetCoord] || {};
            if (curCell.wrap !== 'wrap') {
                commitCellChanges({ [targetCoord]: { ...curCell, wrap: 'wrap' } }, { sheetIdx: sIdx });
            }
        }
        requestAnimationFrame(() => {
            if (cellInputRef.current) {
                cellInputRef.current.focus({ preventScroll: true });
                try { cellInputRef.current.setSelectionRange(start + 1, start + 1); } catch {}
            }
        });
    }, [handleEditDraftChange, canEdit, editingCell, activeSheetIndex, commitCellChanges]);

    const handleInlineInputKeyDown = useCallback((e) => {
        if (typeof e.currentTarget?.selectionStart === 'number') {
            editCaretPosRef.current = e.currentTarget.selectionStart;
        }
        const curVal = String(liveEditRef.current.value || '');
        const sugs = !isFormulaBarFocused ? getMatchingFormulaSuggestions(curVal, editCaretPosRef.current) : [];

        if (sugs.length > 0) {
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                e.stopPropagation();
                setInlineSugIdx((i) => (i + 1) % sugs.length);
                return;
            }
            if (e.key === 'ArrowUp') {
                e.preventDefault();
                e.stopPropagation();
                setInlineSugIdx((i) => (i - 1 + sugs.length) % sugs.length);
                return;
            }
            if (e.key === 'Tab') {
                e.preventDefault();
                e.stopPropagation();
                const picked = sugs[Math.max(0, Math.min(inlineSugIdx, sugs.length - 1))];
                if (picked) handleSelectInlineSuggestion(picked);
                return;
            }
        }

        // Ctrl/Cmd + ; inserts date (or Shift+Time) right at caret inside cell editor
        if ((e.metaKey || e.ctrlKey) && e.key === ';') {
            e.preventDefault();
            e.stopPropagation();
            const stamp = e.shiftKey ? new Date().toTimeString().slice(0, 5) : new Date().toISOString().slice(0, 10);
            const start = editCaretPosRef.current ?? curVal.length;
            const end = e.currentTarget?.selectionEnd ?? start;
            const nextVal = `${curVal.slice(0, start)}${stamp}${curVal.slice(end)}`;
            const nextPos = start + stamp.length;
            handleEditDraftChange(nextVal, nextPos);
            requestAnimationFrame(() => {
                try { cellInputRef.current?.setSelectionRange(nextPos, nextPos); } catch {}
            });
            return;
        }

        // In-column AutoComplete match on Tab for non-formula plain text entries
        if (e.key === 'Tab' && !curVal.startsWith('=') && curVal.trim().length >= 2) {
            const p = parseCellCoord(liveEditRef.current?.coord || selectedCell);
            if (p) {
                const colL = colToLetter(p.col);
                const lower = curVal.toLowerCase();
                const cells = activeSheet?.cells || {};
                for (let r = 1; r <= Math.min(rowCount, 400); r++) {
                    if (r === p.row) continue;
                    const cand = cells[`${colL}${r}`]?.val;
                    if (typeof cand === 'string' && cand.toLowerCase().startsWith(lower) && cand !== curVal) {
                        e.preventDefault();
                        e.stopPropagation();
                        handleEditDraftChange(cand, cand.length);
                        requestAnimationFrame(() => handleCommitInlineEdit(e.shiftKey ? 'left' : 'right', { preserveSelectionRange: true }));
                        return;
                    }
                }
            }
        }

        if (e.key === 'Tab') {
            e.preventDefault();
            e.stopPropagation();
            handleCommitInlineEdit(e.shiftKey ? 'left' : 'right', { preserveSelectionRange: true });
            return;
        }
        if (e.key === 'Enter') {
            if (e.altKey || e.metaKey) {
                e.preventDefault();
                e.stopPropagation();
                handleInsertNewlineInEdit();
                return;
            }
            if (e.ctrlKey) {
                e.preventDefault();
                e.stopPropagation();
                handleFillSelectionWithCurrentDraft();
                return;
            }
            e.preventDefault();
            e.stopPropagation();
            handleCommitInlineEdit(e.shiftKey ? 'up' : 'down', { preserveSelectionRange: true });
            return;
        }
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            handleCancelInlineEdit();
            return;
        }
        if (e.key === 'F2' || e.key === 'F4') {
            if (handleFormulaPointArrowKey(e)) return;
            if (e.key === 'F2') {
                e.preventDefault();
                e.stopPropagation();
                editModeKindRef.current = editModeKindRef.current === 'type' ? 'f2' : 'type';
                return;
            }
            if (e.key === 'F4') {
                e.preventDefault();
                e.stopPropagation();
                const res = cycleFormulaAbsoluteRef(curVal, editCaretPosRef.current ?? curVal.length);
                const nextFormula = typeof res === 'object' ? res.formula : res;
                const nextCaret = typeof res === 'object' ? res.caretPos : String(nextFormula).length;
                handleEditDraftChange(nextFormula, nextCaret);
                requestAnimationFrame(() => {
                    try { cellInputRef.current?.setSelectionRange(nextCaret, nextCaret); } catch {}
                });
                return;
            }
        }
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            if (handleFormulaPointArrowKey(e)) return;
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                const hasNewline = curVal.includes('\n');
                if (!hasNewline || editModeKindRef.current === 'type') {
                    e.preventDefault();
                    e.stopPropagation();
                    handleCommitInlineEdit(e.key === 'ArrowUp' ? 'up' : 'down');
                }
                return;
            }
            if (editModeKindRef.current === 'type') {
                e.preventDefault();
                e.stopPropagation();
                handleCommitInlineEdit(e.key === 'ArrowLeft' ? 'left' : 'right');
            }
        }
    }, [
        isFormulaBarFocused, inlineSugIdx, handleSelectInlineSuggestion, selectedCell,
        activeSheet?.cells, rowCount, handleCommitInlineEdit, handleInsertNewlineInEdit,
        handleFillSelectionWithCurrentDraft, handleCancelInlineEdit, handleEditDraftChange,
        handleFormulaPointArrowKey
    ]);

    // =========================================================================
    // CELL & GRID INTERACTIONS
    // =========================================================================
    const getSelectedCoordsList = useCallback(() => {
        const bounds = getSelectionBounds();
        if (!bounds) return [selectedCell];
        const coords = [];
        for (let r = bounds.minR; r <= bounds.maxR; r++) {
            for (let c = bounds.minC; c <= bounds.maxC; c++) {
                coords.push(`${colToLetter(c)}${r}`);
            }
        }
        return coords;
    }, [getSelectionBounds, selectedCell]);

    const getPopulatedSelectedCoordsList = useCallback(() => {
        const bounds = getSelectionBounds();
        if (!bounds) return [selectedCell];
        const area = (bounds.maxC - bounds.minC + 1) * (bounds.maxR - bounds.minR + 1);
        if (area <= 800) {
            return getSelectedCoordsList();
        }
        const cells = activeSheet?.cells || {};
        const matched = [];
        Object.keys(cells).forEach((k) => {
            const p = parseCellCoord(k);
            if (p && p.col >= bounds.minC && p.col <= bounds.maxC && p.row >= bounds.minR && p.row <= bounds.maxR) {
                matched.push(k);
            }
        });
        return matched;
    }, [getSelectionBounds, selectedCell, getSelectedCoordsList, activeSheet?.cells]);

    const applyCellStyleToSelection = useCallback((stylePatch) => {
        if (!canEdit) return;
        commitPendingEditIfAny();
        const bounds = getSelectionBounds();
        if (!bounds) return;
        const area = (bounds.maxC - bounds.minC + 1) * (bounds.maxR - bounds.minR + 1);
        const updates = {};
        if (area <= 2500) {
            for (let r = bounds.minR; r <= bounds.maxR; r++) {
                for (let c = bounds.minC; c <= bounds.maxC; c++) {
                    const coord = `${colToLetter(c)}${r}`;
                    updates[coord] = { ...(activeSheet?.cells?.[coord] || {}), ...stylePatch };
                }
            }
        } else {
            // For massive whole-sheet / whole-column styling, apply cleanly to populated cells + top display window (first 250 rows)
            const cells = activeSheet?.cells || {};
            Object.keys(cells).forEach((k) => {
                const p = parseCellCoord(k);
                if (p && p.col >= bounds.minC && p.col <= bounds.maxC && p.row >= bounds.minR && p.row <= bounds.maxR) {
                    updates[k] = { ...cells[k], ...stylePatch };
                }
            });
            const rowLimit = Math.min(bounds.maxR, bounds.minR + 249);
            for (let r = bounds.minR; r <= rowLimit; r++) {
                for (let c = bounds.minC; c <= bounds.maxC; c++) {
                    const coord = `${colToLetter(c)}${r}`;
                    if (!updates[coord]) updates[coord] = { ...(cells[coord] || {}), ...stylePatch };
                }
            }
        }
        commitCellChanges(updates);
    }, [canEdit, commitPendingEditIfAny, getSelectionBounds, activeSheet?.cells, commitCellChanges]);

    const handleMouseDownCell = useCallback((e, rawCoord) => {
        setContextMenu(null);
        setValidationDropdown(null);
        const coord = resolveMergeAnchor(activeSheet?.cells || {}, rawCoord);

        // Formula Point-and-Click Mode (Excel / Google Sheets parity: click, Shift+Click range, Ctrl+Click multi-arg, drag)
        const curFormulaVal = String(liveEditRef.current.value || '');
        if (e.button === 0 && liveEditRef.current.isEditing && curFormulaVal.startsWith('=')) {
            const curCaret = Math.max(0, Math.min(curFormulaVal.length, editCaretPosRef.current ?? curFormulaVal.length));
            const expectNew = isExpectingFormulaRef(curFormulaVal, curCaret);
            const tokAtCaret = getFormulaPointTokenAtCursor(curFormulaVal, curCaret, formulaPointSpanRef.current);
            const isSameOriginCell =
                coord === liveEditRef.current.coord &&
                activeSheetIndex === liveEditRef.current.sheetIndex;

            const shiftCanExtend = Boolean(e.shiftKey && (formulaDragAnchorRef.current || tokAtCaret));
            const ctrlCanAppend = Boolean((e.ctrlKey || e.metaKey) && (tokAtCaret || expectNew));
            const activeSpanPoint = Boolean(
                (formulaPointSpanRef.current && curCaret >= formulaPointSpanRef.current.start && curCaret <= formulaPointSpanRef.current.end) ||
                (formulaDragAnchorRef.current && tokAtCaret)
            );

            if ((expectNew || shiftCanExtend || ctrlCanAppend || activeSpanPoint) && (!isSameOriginCell || shiftCanExtend)) {
                e.preventDefault();
                if (!formulaPointOriginRef.current) {
                    formulaPointOriginRef.current = {
                        sheetIndex: liveEditRef.current.sheetIndex,
                        sheetName: sheets[liveEditRef.current.sheetIndex]?.name || 'Sheet1',
                        coord: liveEditRef.current.coord
                    };
                }

                const targetSheetLabel = activeSheet?.name || 'Sheet1';
                if (shiftCanExtend) {
                    const anchorCoord = formulaDragAnchorRef.current?.coord
                        || (tokAtCaret?.startToken && parseCellCoord(tokAtCaret.startToken) ? tokAtCaret.startToken : coord);
                    if (!formulaDragAnchorRef.current) {
                        formulaDragAnchorRef.current = { coord: anchorCoord, sheetName: targetSheetLabel };
                    }
                    formulaPointEndRef.current = { coord, sheetName: targetSheetLabel };
                    const p1 = parseCellCoord(anchorCoord);
                    const p2 = parseCellCoord(coord);
                    const normalizedRange = (p1 && p2)
                        ? (p1.col === p2.col && p1.row === p2.row
                            ? coord
                            : `${colToLetter(Math.min(p1.col, p2.col))}${Math.min(p1.row, p2.row)}:${colToLetter(Math.max(p1.col, p2.col))}${Math.max(p1.row, p2.row)}`)
                        : coord;
                    isSelectingRef.current = 'formula';
                    insertOrUpdatePointRef(normalizedRange, { replaceSpan: tokAtCaret });
                } else if (ctrlCanAppend) {
                    formulaDragAnchorRef.current = { coord, sheetName: targetSheetLabel };
                    formulaPointEndRef.current = { coord, sheetName: targetSheetLabel };
                    formulaPointSpanRef.current = null;
                    isSelectingRef.current = 'formula';
                    insertOrUpdatePointRef(coord, { appendComma: true });
                } else {
                    formulaDragAnchorRef.current = { coord, sheetName: targetSheetLabel };
                    formulaPointEndRef.current = { coord, sheetName: targetSheetLabel };
                    isSelectingRef.current = 'formula';
                    insertOrUpdatePointRef(coord, { replaceSpan: expectNew ? null : tokAtCaret });
                }
                return;
            }
        }

        // CRITICAL FIX: Always commit any open cell edit synchronously BEFORE changing selection
        commitPendingEditIfAny();

        if (formatPainterRef.current && canEdit && e.button === 0) {
            formatPainterPendingApplyRef.current = true;
        }

        if (e.shiftKey && (selectionAnchorRef.current || selectedCell)) {
            e.preventDefault();
            const anchorCoord = selectionAnchorRef.current || selectedCell;
            const anchorP = parseCellCoord(anchorCoord);
            const targetP = parseCellCoord(coord);
            if (anchorP && targetP) {
                const cells = activeSheet?.cells || {};
                let minC = Math.min(anchorP.col, targetP.col);
                let maxC = Math.max(anchorP.col, targetP.col);
                let minR = Math.min(anchorP.row, targetP.row);
                let maxR = Math.max(anchorP.row, targetP.row);
                const anchorCell = cells[anchorCoord];
                const targetCell = cells[coord];
                if (anchorCell?.colSpan > 1) maxC = Math.max(maxC, anchorP.col + anchorCell.colSpan - 1);
                if (anchorCell?.rowSpan > 1) maxR = Math.max(maxR, anchorP.row + anchorCell.rowSpan - 1);
                if (targetCell?.colSpan > 1) maxC = Math.max(maxC, targetP.col + targetCell.colSpan - 1);
                if (targetCell?.rowSpan > 1) maxR = Math.max(maxR, targetP.row + targetCell.rowSpan - 1);
                const nextRange = {
                    start: `${colToLetter(minC)}${minR}`,
                    end: `${colToLetter(maxC)}${maxR}`
                };
                selectionRangeRef.current = nextRange;
                setSelectionRange(nextRange);
            } else {
                const nextRange = { start: anchorCoord, end: coord };
                selectionRangeRef.current = nextRange;
                setSelectionRange(nextRange);
            }
        } else {
            selectionAnchorRef.current = coord;
            setSelectedCell(coord);
            const nextRange = { start: coord, end: coord };
            selectionRangeRef.current = nextRange;
            setSelectionRange(nextRange);
            if (e.button === 0) {
                isSelectingRef.current = true;
            }
        }
        collab.emitCursorMove(activeSheet?.name || 'Sheet1', coord, null);
        focusGridContainer();
    }, [
        activeSheetIndex,
        activeSheet?.name,
        activeSheet?.cells,
        sheets,
        insertOrUpdatePointRef,
        commitPendingEditIfAny,
        formatPainterStyle,
        canEdit,
        commitCellChanges,
        selectedCell,
        collab,
        focusGridContainer
    ]);

    const handleMouseEnterCell = useCallback((coord) => {
        if (isSelectingRef.current === 'formula' && formulaDragAnchorRef.current) {
            const p1 = parseCellCoord(formulaDragAnchorRef.current.coord);
            const p2 = parseCellCoord(coord);
            if (!p1 || !p2) return;
            formulaPointEndRef.current = { coord, sheetName: activeSheet?.name || 'Sheet1' };
            const norm = (p1.col === p2.col && p1.row === p2.row)
                ? coord
                : `${colToLetter(Math.min(p1.col, p2.col))}${Math.min(p1.row, p2.row)}:${colToLetter(Math.max(p1.col, p2.col))}${Math.max(p1.row, p2.row)}`;
            insertOrUpdatePointRef(norm);
            return;
        }
        if (isSelectingRef.current !== true) return;
        setSelectionRange((prev) => ({ start: prev?.start || selectedCell, end: coord }));
    }, [selectedCell, activeSheet?.name, insertOrUpdatePointRef]);

    useEffect(() => {
        const handleGlobalMouseUp = () => {
            const wasSelecting = isSelectingRef.current === true || Boolean(headerDragRef.current);
            isSelectingRef.current = false;
            headerDragRef.current = null;
            if (formatPainterPendingApplyRef.current && formatPainterRef.current && canEdit) {
                formatPainterPendingApplyRef.current = false;
                const p = { ...formatPainterRef.current };
                setFormatPainterStyle(null);
                const sr = selectionRangeRef.current;
                const a = parseCellCoord(sr?.start || selectedCell);
                const b = parseCellCoord(sr?.end || selectedCell);
                if (a && b) {
                    const minC = Math.min(a.col, b.col);
                    const maxC = Math.max(a.col, b.col);
                    const minR = Math.min(a.row, b.row);
                    const maxR = Math.max(a.row, b.row);
                    const area = (maxC - minC + 1) * (maxR - minR + 1);
                    const updates = {};
                    const cells = activeSheet?.cells || {};
                    if (area <= 2500) {
                        for (let r = minR; r <= maxR; r++) {
                            for (let c = minC; c <= maxC; c++) {
                                const coord = `${colToLetter(c)}${r}`;
                                updates[coord] = { ...(cells[coord] || {}), ...p };
                            }
                        }
                    } else {
                        Object.keys(cells).forEach((k) => {
                            const kp = parseCellCoord(k);
                            if (kp && kp.col >= minC && kp.col <= maxC && kp.row >= minR && kp.row <= maxR) {
                                updates[k] = { ...cells[k], ...p };
                            }
                        });
                        const rowLimit = Math.min(maxR, minR + 249);
                        for (let r = minR; r <= rowLimit; r++) {
                            for (let c = minC; c <= maxC; c++) {
                                const coord = `${colToLetter(c)}${r}`;
                                if (!updates[coord]) updates[coord] = { ...(cells[coord] || {}), ...p };
                            }
                        }
                    }
                    if (Object.keys(updates).length > 0) commitCellChanges(updates);
                }
            }
            if (fillDragRef.current) {
                const { sourceBounds, targetBounds, altKey } = fillDragRef.current;
                fillDragRef.current = null;
                setFillPreviewRange(null);
                setFillPreviewMap({});
                setFillDragLastVal('');

                if (
                    sourceBounds &&
                    targetBounds &&
                    (targetBounds.minC < sourceBounds.minC ||
                        targetBounds.maxC > sourceBounds.maxC ||
                        targetBounds.minR < sourceBounds.minR ||
                        targetBounds.maxR > sourceBounds.maxR)
                ) {
                    const { patch } = buildAutoFillEntries(
                        activeSheet?.cells || {},
                        sourceBounds,
                        targetBounds,
                        {
                            incrementSingleNumber: !altKey,
                            allSheets: sheets,
                            namedRanges: activeTab?.namedRanges || {}
                        }
                    );
                    if (Object.keys(patch).length > 0) {
                        commitCellChanges(patch);
                        setSelectionRange({
                            start: `${colToLetter(targetBounds.minC)}${targetBounds.minR}`,
                            end: `${colToLetter(targetBounds.maxC)}${targetBounds.maxR}`
                        });
                    }
                }
            }
        };
        window.addEventListener('mouseup', handleGlobalMouseUp);
        return () => window.removeEventListener('mouseup', handleGlobalMouseUp);
    }, [activeSheet?.cells, sheets, activeTab?.namedRanges, commitCellChanges]);

    const handleDoubleClickCell = useCallback((e, coord) => {
        e.stopPropagation();
        if (
            liveEditRef.current.isEditing &&
            String(liveEditRef.current.value || '').startsWith('=') &&
            (formulaDragAnchorRef.current || isExpectingFormulaRef(liveEditRef.current.value, editCaretPosRef.current))
        ) {
            return;
        }
        startEditingCell(coord, null, 'f2');
    }, [startEditingCell]);

    const handleStartFillDrag = useCallback(() => {
        if (!canEdit) return;
        commitPendingEditIfAny();
        const p1 = parseCellCoord(selectionRange?.start || selectedCell);
        const p2 = parseCellCoord(selectionRange?.end || selectedCell);
        if (!p1 || !p2) return;
        const sourceBounds = {
            minC: Math.min(p1.col, p2.col),
            maxC: Math.max(p1.col, p2.col),
            minR: Math.min(p1.row, p2.row),
            maxR: Math.max(p1.row, p2.row)
        };
        fillDragRef.current = {
            sourceBounds,
            targetBounds: { ...sourceBounds },
            altKey: false
        };

        const onMove = (ev) => {
            if (!fillDragRef.current) return;
            const el = document.elementFromPoint(ev.clientX, ev.clientY);
            const td = el?.closest?.('td[data-cell-coord]');
            const hovered = td?.getAttribute?.('data-cell-coord');
            const hp = hovered ? parseCellCoord(hovered) : null;
            if (!hp) return;

            const sb = fillDragRef.current.sourceBounds;
            const dy = hp.row < sb.minR ? sb.minR - hp.row : hp.row > sb.maxR ? hp.row - sb.maxR : 0;
            const dx = hp.col < sb.minC ? sb.minC - hp.col : hp.col > sb.maxC ? hp.col - sb.maxC : 0;

            if (dy === 0 && dx === 0) {
                fillDragRef.current.targetBounds = { ...sb };
                setFillPreviewRange(null);
                setFillPreviewMap({});
                setFillDragLastVal('');
                return;
            }

            const targetBounds = dy >= dx
                ? { minC: sb.minC, maxC: sb.maxC, minR: Math.min(sb.minR, hp.row), maxR: Math.max(sb.maxR, hp.row) }
                : { minC: Math.min(sb.minC, hp.col), maxC: Math.max(sb.maxC, hp.col), minR: sb.minR, maxR: sb.maxR };

            fillDragRef.current.targetBounds = targetBounds;
            fillDragRef.current.altKey = Boolean(ev.altKey);

            const { previewValues, lastPreviewVal } = buildAutoFillEntries(
                activeSheet?.cells || {},
                sb,
                targetBounds,
                {
                    incrementSingleNumber: !ev.altKey,
                    allSheets: sheets,
                    namedRanges: activeTab?.namedRanges || {}
                }
            );
            setFillPreviewRange(targetBounds);
            setFillPreviewMap(previewValues);
            setFillDragLastVal(lastPreviewVal);
        };

        const onUp = () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    }, [canEdit, commitPendingEditIfAny, selectionRange, selectedCell, activeSheet?.cells, sheets, activeTab?.namedRanges]);

    const handleDoubleClickFillHandle = useCallback(() => {
        if (!canEdit) return;
        commitPendingEditIfAny();
        const p1 = parseCellCoord(selectionRange?.start || selectedCell);
        const p2 = parseCellCoord(selectionRange?.end || selectedCell);
        if (!p1 || !p2) return;
        const sb = {
            minC: Math.min(p1.col, p2.col),
            maxC: Math.max(p1.col, p2.col),
            minR: Math.min(p1.row, p2.row),
            maxR: Math.max(p1.row, p2.row)
        };
        const cells = activeSheet?.cells || {};
        const probeCol = sb.minC > 0 ? sb.minC - 1 : sb.maxC + 1;
        const probeColL = colToLetter(probeCol);
        let endR = sb.maxR;
        while (endR + 1 <= rowCount && cellHasContent(cells[`${probeColL}${endR + 1}`])) {
            endR++;
        }
        if (endR <= sb.maxR) return;

        const tb = { minC: sb.minC, maxC: sb.maxC, minR: sb.minR, maxR: endR };
        const { patch } = buildAutoFillEntries(cells, sb, tb, {
            incrementSingleNumber: true,
            allSheets: sheets,
            namedRanges: activeTab?.namedRanges || {}
        });
        if (Object.keys(patch).length > 0) {
            commitCellChanges(patch);
            setSelectionRange({
                start: `${colToLetter(tb.minC)}${tb.minR}`,
                end: `${colToLetter(tb.maxC)}${tb.maxR}`
            });
        }
    }, [canEdit, commitPendingEditIfAny, selectionRange, selectedCell, activeSheet?.cells, rowCount, sheets, activeTab?.namedRanges, commitCellChanges]);

    const handleColHeaderMouseDown = useCallback((cIdx, e) => {
        if (e.button !== 0) return;
        const colL = colToLetter(cIdx);
        const curVal = String(liveEditRef.current.value || '');
        const curCaret = Math.max(0, Math.min(curVal.length, editCaretPosRef.current ?? curVal.length));
        const tokAtCaret = getFormulaPointTokenAtCursor(curVal, curCaret, formulaPointSpanRef.current);
        if (
            liveEditRef.current.isEditing &&
            curVal.startsWith('=') &&
            (isExpectingFormulaRef(curVal, curCaret) || (e.shiftKey && (formulaDragAnchorRef.current || tokAtCaret)) || formulaArrowPointEnabledRef.current)
        ) {
            e.preventDefault();
            if (!formulaPointOriginRef.current) {
                formulaPointOriginRef.current = {
                    sheetIndex: liveEditRef.current.sheetIndex,
                    sheetName: sheets[liveEditRef.current.sheetIndex]?.name || 'Sheet1',
                    coord: liveEditRef.current.coord
                };
            }
            const sheetLabel = activeSheet?.name || 'Sheet1';
            if (e.shiftKey && formulaDragAnchorRef.current?.colIdx !== undefined) {
                const aC = formulaDragAnchorRef.current.colIdx;
                const ref = `${colToLetter(Math.min(aC, cIdx))}:${colToLetter(Math.max(aC, cIdx))}`;
                insertOrUpdatePointRef(ref, { replaceSpan: tokAtCaret });
            } else {
                formulaDragAnchorRef.current = { coord: `${colL}1`, colIdx: cIdx, sheetName: sheetLabel };
                formulaPointEndRef.current = { coord: `${colL}1`, sheetName: sheetLabel };
                headerDragRef.current = { type: 'formula-col', anchor: cIdx };
                insertOrUpdatePointRef(`${colL}:${colL}`, { replaceSpan: tokAtCaret });
            }
            return;
        }
        commitPendingEditIfAny();
        if (formatPainterRef.current && canEdit) {
            formatPainterPendingApplyRef.current = true;
        }
        const endRow = rowCount;
        if (e.shiftKey) {
            e.preventDefault();
            const anchorP = parseCellCoord(selectedCell);
            const aC = anchorP ? anchorP.col : cIdx;
            const minC = Math.min(aC, cIdx);
            const maxC = Math.max(aC, cIdx);
            const nextRange = { start: `${colToLetter(minC)}1`, end: `${colToLetter(maxC)}${endRow}` };
            selectionRangeRef.current = nextRange;
            setSelectionRange(nextRange);
        } else {
            headerDragRef.current = { type: 'col', anchor: cIdx };
            setSelectedCell(`${colL}1`);
            const nextRange = { start: `${colL}1`, end: `${colL}${endRow}` };
            selectionRangeRef.current = nextRange;
            setSelectionRange(nextRange);
        }
        focusGridContainer();
    }, [commitPendingEditIfAny, rowCount, selectedCell, focusGridContainer, sheets, activeSheet?.name, insertOrUpdatePointRef]);

    const handleColHeaderMouseEnter = useCallback((cIdx) => {
        if (headerDragRef.current?.type === 'formula-col') {
            const aC = headerDragRef.current.anchor;
            const ref = `${colToLetter(Math.min(aC, cIdx))}:${colToLetter(Math.max(aC, cIdx))}`;
            insertOrUpdatePointRef(ref);
            return;
        }
        if (headerDragRef.current?.type !== 'col') return;
        const aC = headerDragRef.current.anchor;
        const endRow = rowCount;
        setSelectionRange({
            start: `${colToLetter(Math.min(aC, cIdx))}1`,
            end: `${colToLetter(Math.max(aC, cIdx))}${endRow}`
        });
    }, [rowCount, insertOrUpdatePointRef]);

    const handleRowHeaderMouseDown = useCallback((rNum, e) => {
        if (e.button !== 0) return;
        const curVal = String(liveEditRef.current.value || '');
        const curCaret = Math.max(0, Math.min(curVal.length, editCaretPosRef.current ?? curVal.length));
        const tokAtCaret = getFormulaPointTokenAtCursor(curVal, curCaret, formulaPointSpanRef.current);
        if (
            liveEditRef.current.isEditing &&
            curVal.startsWith('=') &&
            (isExpectingFormulaRef(curVal, curCaret) || (e.shiftKey && (formulaDragAnchorRef.current || tokAtCaret)) || formulaArrowPointEnabledRef.current)
        ) {
            e.preventDefault();
            if (!formulaPointOriginRef.current) {
                formulaPointOriginRef.current = {
                    sheetIndex: liveEditRef.current.sheetIndex,
                    sheetName: sheets[liveEditRef.current.sheetIndex]?.name || 'Sheet1',
                    coord: liveEditRef.current.coord
                };
            }
            const sheetLabel = activeSheet?.name || 'Sheet1';
            if (e.shiftKey && formulaDragAnchorRef.current?.rowNum !== undefined) {
                const aR = formulaDragAnchorRef.current.rowNum;
                const ref = `${Math.min(aR, rNum)}:${Math.max(aR, rNum)}`;
                insertOrUpdatePointRef(ref, { replaceSpan: tokAtCaret });
            } else {
                formulaDragAnchorRef.current = { coord: `A${rNum}`, rowNum: rNum, sheetName: sheetLabel };
                formulaPointEndRef.current = { coord: `A${rNum}`, sheetName: sheetLabel };
                headerDragRef.current = { type: 'formula-row', anchor: rNum };
                insertOrUpdatePointRef(`${rNum}:${rNum}`, { replaceSpan: tokAtCaret });
            }
            return;
        }
        commitPendingEditIfAny();
        if (formatPainterRef.current && canEdit) {
            formatPainterPendingApplyRef.current = true;
        }
        const endColL = colToLetter(colCount - 1);
        if (e.shiftKey) {
            e.preventDefault();
            const anchorP = parseCellCoord(selectedCell);
            const aR = anchorP ? anchorP.row : rNum;
            const nextRange = {
                start: `A${Math.min(aR, rNum)}`,
                end: `${endColL}${Math.max(aR, rNum)}`
            };
            selectionRangeRef.current = nextRange;
            setSelectionRange(nextRange);
        } else {
            headerDragRef.current = { type: 'row', anchor: rNum };
            setSelectedCell(`A${rNum}`);
            const nextRange = { start: `A${rNum}`, end: `${endColL}${rNum}` };
            selectionRangeRef.current = nextRange;
            setSelectionRange(nextRange);
        }
        focusGridContainer();
    }, [commitPendingEditIfAny, colCount, selectedCell, focusGridContainer, sheets, activeSheet?.name, insertOrUpdatePointRef]);

    const handleRowHeaderMouseEnter = useCallback((rNum) => {
        if (headerDragRef.current?.type === 'formula-row') {
            const aR = headerDragRef.current.anchor;
            const ref = `${Math.min(aR, rNum)}:${Math.max(aR, rNum)}`;
            insertOrUpdatePointRef(ref);
            return;
        }
        if (headerDragRef.current?.type !== 'row') return;
        const aR = headerDragRef.current.anchor;
        const endColL = colToLetter(colCount - 1);
        setSelectionRange({
            start: `A${Math.min(aR, rNum)}`,
            end: `${endColL}${Math.max(aR, rNum)}`
        });
    }, [colCount, insertOrUpdatePointRef]);

    const handleColHeaderContextMenu = useCallback((e, cIdx) => {
        e.preventDefault();
        e.stopPropagation();
        commitPendingEditIfAny();
        setValidationDropdown(null);
        const bounds = getSelectionBounds();
        const isWholeColRangeSelected = Boolean(
            bounds &&
            bounds.minR === 1 &&
            bounds.maxR >= rowCount &&
            cIdx >= bounds.minC &&
            cIdx <= bounds.maxC
        );
        const headerStart = isWholeColRangeSelected ? bounds.minC : cIdx;
        const headerEnd = isWholeColRangeSelected ? bounds.maxC : cIdx;
        if (!isWholeColRangeSelected) {
            const colL = colToLetter(cIdx);
            setSelectedCell(`${colL}1`);
            setSelectionRange({ start: `${colL}1`, end: `${colL}${rowCount}` });
        }
        setContextMenu({
            coord: `${colToLetter(headerStart)}1`,
            x: e.clientX,
            y: e.clientY,
            headerKind: 'col',
            headerStart,
            headerEnd,
            count: headerEnd - headerStart + 1
        });
    }, [commitPendingEditIfAny, getSelectionBounds, rowCount]);

    const handleRowHeaderContextMenu = useCallback((e, rNum) => {
        e.preventDefault();
        e.stopPropagation();
        commitPendingEditIfAny();
        setValidationDropdown(null);
        const bounds = getSelectionBounds();
        const isWholeRowRangeSelected = Boolean(
            bounds &&
            bounds.minC === 0 &&
            bounds.maxC >= colCount - 1 &&
            rNum >= bounds.minR &&
            rNum <= bounds.maxR
        );
        const headerStart = isWholeRowRangeSelected ? bounds.minR : rNum;
        const headerEnd = isWholeRowRangeSelected ? bounds.maxR : rNum;
        if (!isWholeRowRangeSelected) {
            setSelectedCell(`A${rNum}`);
            setSelectionRange({ start: `A${rNum}`, end: `${colToLetter(colCount - 1)}${rNum}` });
        }
        setContextMenu({
            coord: `A${headerStart}`,
            x: e.clientX,
            y: e.clientY,
            headerKind: 'row',
            headerStart,
            headerEnd,
            count: headerEnd - headerStart + 1
        });
    }, [commitPendingEditIfAny, getSelectionBounds, colCount]);

    // Auto-fit column width on divider double-click
    const handleAutoFitCol = useCallback((cIdx) => {
        const colL = colToLetter(cIdx);
        let maxPx = 76;
        const cells = activeSheet?.cells || {};
        for (let r = 1; r <= Math.min(rowCount, 400); r++) {
            const c = cells[`${colL}${r}`];
            if (c?.val !== undefined && c?.val !== null && c.val !== '') {
                const len = String(c.val).length;
                maxPx = Math.max(maxPx, Math.min(360, len * 8 + 26));
            }
        }
        updateTab((tab) => {
            const next = cloneSheetsShallow(tab.sheets);
            next[activeSheetIndex].colWidths = { ...(next[activeSheetIndex].colWidths || {}), [colL]: maxPx };
            return { sheets: next, isDirty: true };
        });
        if (activeTab?.docId) {
            collab.queueOps(activeTab.docId, [{ type: 'sheet_meta', sheetName: activeSheet.name, patch: { colWidths: { [colL]: maxPx } } }]);
        }
    }, [activeSheet, activeSheetIndex, activeTab?.docId, collab, rowCount, updateTab]);

    const handleAutoFitRow = useCallback((rNum) => {
        const targetRow = Number(rNum) || 1;
        const cells = activeSheet?.cells || {};
        let maxLines = 1;
        let maxFont = 12;
        for (let c = 0; c < colCount; c++) {
            const colL = colToLetter(c);
            const cell = cells[`${colL}${targetRow}`];
            if (!cell) continue;
            const fs = Number(cell.fontSize) || 12;
            maxFont = Math.max(maxFont, fs);
            const txt = String(cell.val ?? '');
            if (!txt) continue;
            const colW = Number(activeSheet?.colWidths?.[colL]) || 112;
            const charsPerLine = Math.max(8, Math.floor((colW - 14) / (fs * 0.56)));
            const paragraphs = txt.split(/\r?\n/);
            let totalLines = paragraphs.length;
            if (cell.wrap === 'wrap') {
                totalLines = paragraphs.reduce((acc, p) => acc + Math.max(1, Math.ceil(p.length / charsPerLine)), 0);
            }
            maxLines = Math.max(maxLines, totalLines);
        }
        const nextH = Math.max(28, Math.min(220, maxLines * Math.round(maxFont * 1.45) + 10));
        updateTab((tab) => {
            const next = cloneSheetsShallow(tab.sheets);
            next[activeSheetIndex].rowHeights = { ...(next[activeSheetIndex].rowHeights || {}), [targetRow]: nextH };
            return { sheets: next, isDirty: true };
        });
    }, [activeSheet, activeSheetIndex, colCount, updateTab]);

    const handleStartColResize = useCallback((e, cIdx) => {
        e.preventDefault?.();
        const colL = colToLetter(cIdx);
        const startX = e.clientX;
        const startW = Number(activeSheet?.colWidths?.[colL]) || 112;
        const zoomScale = Math.max(0.5, Math.min(2, Number(activeTab?.zoomLevel || 100) / 100));
        const prevCursor = typeof document !== 'undefined' ? document.body.style.cursor : '';
        if (typeof document !== 'undefined') document.body.style.cursor = 'ew-resize';
        const onMove = (ev) => {
            const nextW = Math.round(Math.max(48, Math.min(480, startW + (ev.clientX - startX) / zoomScale)));
            updateTab((tab) => {
                const next = cloneSheetsShallow(tab.sheets);
                next[activeSheetIndex].colWidths = { ...(next[activeSheetIndex].colWidths || {}), [colL]: nextW };
                return { sheets: next, isDirty: true };
            });
        };
        const onUp = () => {
            if (typeof document !== 'undefined') document.body.style.cursor = prevCursor;
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    }, [activeSheet?.colWidths, activeSheetIndex, activeTab?.zoomLevel, updateTab]);

    const handleStartRowResize = useCallback((e, rNum) => {
        e.preventDefault?.();
        const startY = e.clientY;
        const startH = Number(activeSheet?.rowHeights?.[rNum]) || 28;
        const zoomScale = Math.max(0.5, Math.min(2, Number(activeTab?.zoomLevel || 100) / 100));
        const prevCursor = typeof document !== 'undefined' ? document.body.style.cursor : '';
        if (typeof document !== 'undefined') document.body.style.cursor = 'ns-resize';
        const onMove = (ev) => {
            const nextH = Math.round(Math.max(20, Math.min(200, startH + (ev.clientY - startY) / zoomScale)));
            updateTab((tab) => {
                const next = cloneSheetsShallow(tab.sheets);
                next[activeSheetIndex].rowHeights = { ...(next[activeSheetIndex].rowHeights || {}), [rNum]: nextH };
                return { sheets: next, isDirty: true };
            });
        };
        const onUp = () => {
            if (typeof document !== 'undefined') document.body.style.cursor = prevCursor;
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    }, [activeSheet?.rowHeights, activeSheetIndex, activeTab?.zoomLevel, updateTab]);

    // =========================================================================
    // WORKBOOK SAVE, UNDO/REDO, COPY/PASTE, STRUCTURAL OPS & EXPORTS
    // =========================================================================
    const handleUndo = useCallback(() => {
        if (!canEdit) return;
        commitPendingEditIfAny();
        updateTab((tab) => {
            if (!tab.undoStack?.length) return {};
            const prevSheets = tab.undoStack[tab.undoStack.length - 1];
            const nextRedo = [...(tab.redoStack || []).slice(-39), cloneSheetsShallow(tab.sheets)];
            if (tab.docId) {
                collab.queueOps(tab.docId, [{ type: 'sheets_replace', sheets: prevSheets }]);
            }
            return {
                sheets: prevSheets,
                undoStack: tab.undoStack.slice(0, -1),
                redoStack: nextRedo,
                isDirty: true
            };
        });
    }, [canEdit, commitPendingEditIfAny, collab, updateTab]);

    const handleRedo = useCallback(() => {
        if (!canEdit) return;
        commitPendingEditIfAny();
        updateTab((tab) => {
            if (!tab.redoStack?.length) return {};
            const nextSheets = tab.redoStack[tab.redoStack.length - 1];
            const nextUndo = [...(tab.undoStack || []).slice(-39), cloneSheetsShallow(tab.sheets)];
            if (tab.docId) {
                collab.queueOps(tab.docId, [{ type: 'sheets_replace', sheets: nextSheets }]);
            }
            return {
                sheets: nextSheets,
                undoStack: nextUndo,
                redoStack: tab.redoStack.slice(0, -1),
                isDirty: true
            };
        });
    }, [canEdit, commitPendingEditIfAny, collab, updateTab]);

    const saveActiveWorkbook = useCallback(async ({
        silent = false,
        titleOverride = null,
        saveToMediaFolder = false,
        targetTabId = null
    } = {}) => {
        commitPendingEditIfAny();
        const tab = tabsRef.current.find((t) => t.id === (targetTabId || activeTabIdRef.current));
        if (!tab || tab.permission !== 'edit') return null;

        // If a create-doc POST is already running for this tab, await it so parallel triggers never duplicate docs
        const inflightCreate = createDocInFlightRef.current.get(tab.id);
        if (inflightCreate && !tab.docId) {
            try { await inflightCreate; } catch {}
        }

        const freshTab = tabsRef.current.find((t) => t.id === tab.id) || tab;
        const freshSheets = latestSheetsByTabRef.current.get(freshTab.id) || freshTab.sheets;
        const effectiveTitle = String(titleOverride || freshTab.title || 'Untitled Spreadsheet').trim();
        const sheetIdx = Math.min(freshTab.activeSheetIndex || 0, Math.max(0, freshSheets.length - 1));
        const fRows = Number(freshSheets[sheetIdx]?.freezeRows ?? freshTab.freezeRows ?? freezeRows ?? 0);
        const fCols = Number(freshSheets[sheetIdx]?.freezeCols ?? freshTab.freezeCols ?? freezeCols ?? 0);
        const contentPayload = {
            sheets: freshSheets,
            activeSheet: sheetIdx,
            freezeHeader: fRows > 0,
            freezeCol: fCols > 0,
            freezeRows: fRows,
            freezeCols: fCols,
            condRules: freshTab.condRules || [],
            namedRanges: freshTab.namedRanges || {},
            headerFooter: freshTab.headerFooter,
            printSettings: freshTab.printSettings
        };
        const draftKey = freshTab.docId || freshTab.mediaDocId || freshTab.id;

        // Always persist locally in IndexedDB first so offline / connectivity drops never lose data
        await saveOfflineDraft('excel', draftKey, {
            docId: freshTab.docId || null,
            mediaDocId: freshTab.mediaDocId || null,
            title: effectiveTitle,
            content: contentPayload,
            pendingSync: true,
            updatedAt: Date.now()
        });
        setOfflineSavedLocal(true);

        if ((typeof navigator !== 'undefined' && !navigator.onLine) || (!isAuthenticated && !freshTab.shareToken)) {
            collab.setSyncStatus('offline-draft');
            if (!silent) {
                toast.success('Saved locally on this device — will sync to Cloud when online');
            }
            return freshTab.docId || null;
        }

        savingRef.current = true;
        setSaving(true);
        try {
            const payload = {
                title: effectiveTitle,
                docType: 'excel',
                mediaDocId: freshTab.mediaDocId || undefined,
                content: contentPayload
            };

            let savePromise;
            if (freshTab.docId) {
                savePromise = api.put(`/office/documents/${freshTab.docId}`, payload, { headers: collab.getCollabHeaders() });
            } else {
                savePromise = api.post('/office/documents', payload);
                createDocInFlightRef.current.set(freshTab.id, savePromise);
            }

            const res = await savePromise;

            if (res.data?.success && res.data.data) {
                const saved = res.data.data;
                const resolvedId = saved.id || freshTab.docId;
                let linkedMediaId = saved.mediaDocId || saved.metadata?.documentId || freshTab.mediaDocId || null;

                // Always keep linked CloudVault .xlsx synced (immediately on explicit export, or on idle debounce for auto-sync)
                if (saveToMediaFolder) {
                    try {
                        const mRes = await api.post('/office/documents/save-to-media-files', {
                            officeDocId: resolvedId,
                            documentId: linkedMediaId || undefined,
                            docType: 'excel',
                            format: 'xlsx',
                            title: effectiveTitle,
                            content: contentPayload
                        });
                        linkedMediaId = mRes.data?.data?.mediaDocId || mRes.data?.data?.id || linkedMediaId;
                    } catch (cloudErr) {
                        console.warn('Cloud Media folder sync warning:', cloudErr?.response?.data?.message || cloudErr?.message);
                    }
                } else if (linkedMediaId) {
                    scheduleMediaBinarySync({
                        ...freshTab,
                        docId: resolvedId,
                        mediaDocId: linkedMediaId,
                        title: effectiveTitle
                    }, effectiveTitle, contentPayload);
                }

                lastFailedSaveSigRef.current = '';
                setLastSavedAt(new Date());
                setOfflineSavedLocal(false);
                updateTab({
                    docId: resolvedId,
                    title: effectiveTitle,
                    mediaDocId: linkedMediaId,
                    version: Number(saved.version) || (freshTab.version + 1),
                    isDirty: false,
                    isPristineStarter: false,
                    autoSaveEnabled: true
                }, freshTab.id);

                if (collab.syncStatus !== 'saved') collab.setSyncStatus('saved');
                await Promise.all([
                    clearIndexedOfflineDraft('excel', draftKey),
                    resolvedId && resolvedId !== draftKey ? clearIndexedOfflineDraft('excel', resolvedId) : Promise.resolve(),
                    collab.clearOfflineDraft(resolvedId)
                ]).catch(() => {});

                if (!silent) toast.success('All changes synced to Cloud!');
                return resolvedId;
            }
        } catch (err) {
            const status = err.response?.status;
            const offline = (typeof navigator !== 'undefined' && !navigator.onLine) || !err.response;
            lastFailedSaveSigRef.current = `${freshTab.id}:${freshTab.version}:${effectiveTitle}:${JSON.stringify(freshSheets)?.length || 0}`;
            if (offline) {
                collab.setSyncStatus('offline-draft');
                if (!silent) toast('Offline — changes saved safely on this device', { icon: '💾' });
            } else {
                collab.setSyncStatus('error');
                if (!silent) toast.error(err.response?.data?.message || `Sync failed (${status || 'error'})`);
            }
        } finally {
            createDocInFlightRef.current.delete(freshTab.id);
            savingRef.current = false;
            setSaving(false);
        }
        return null;
    }, [commitPendingEditIfAny, collab, freezeRows, freezeCols, isAuthenticated, scheduleMediaBinarySync, updateTab]);

    const handleCommitRename = useCallback(async (nextTitle) => {
        const tab = tabsRef.current.find((t) => t.id === activeTabIdRef.current);
        if (!tab || tab.permission !== 'edit') return;
        const cleanTitle = String(nextTitle || '').trim() || 'Untitled Spreadsheet';
        const changed = cleanTitle !== tab.title;
        updateTab({ title: cleanTitle, ...(tab.docId ? {} : { isDirty: true, isPristineStarter: false }) }, tab.id);
        if (!tab.docId || (!isAuthenticated && !tab.shareToken)) return;
        try {
            const res = await api.put(`/office/documents/${tab.docId}`, {
                title: cleanTitle,
                mediaDocId: tab.mediaDocId || undefined
            }, { headers: collab.getCollabHeaders() });
            if (res.data?.data?.id && res.data.data.id !== tab.docId) {
                updateTab({ docId: res.data.data.id }, tab.id);
            }
            setLastSavedAt(new Date());
            if (changed) toast.success(`Renamed to "${cleanTitle}"`);
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to rename cloud workbook');
        }
    }, [collab, isAuthenticated, updateTab]);

    const handleToggleRibbonMode = useCallback(() => {
        setRibbonMode((prev) => {
            const next = prev === 'classic' ? 'simplified' : 'classic';
            if (typeof window !== 'undefined') {
                try { localStorage.setItem('labrec_excel_ribbon_mode', next); } catch {}
            }
            return next;
        });
    }, []);

    // Instant local IndexedDB draft backup on edit + clean online Cloud sync (zero AutoSave toggles, zero flicker loops)
    useEffect(() => {
        if (!activeTab?.isDirty || activeTab?.isPristineStarter || !canEdit) {
            return undefined;
        }
        const draftKey = activeTab.docId || activeTab.mediaDocId || activeTab.id;
        const sheetsLen = Array.isArray(activeTab.sheets) ? activeTab.sheets.length : 1;
        const cellEstimate = activeTab.sheets?.reduce((sum, s) => sum + Object.keys(s?.cells || {}).length, 0) || 0;
        const editSig = `${activeTab.id}:${activeTab.version}:${activeTab.title}:${sheetsLen}:${cellEstimate}:${collab.isOnline}`;

        const localTimer = setTimeout(() => {
            const fRows = Number(activeSheet?.freezeRows ?? activeTab.freezeRows ?? 0);
            const fCols = Number(activeSheet?.freezeCols ?? activeTab.freezeCols ?? 0);
            saveOfflineDraft('excel', draftKey, {
                docId: activeTab.docId || null,
                mediaDocId: activeTab.mediaDocId || null,
                title: activeTab.title || 'Untitled Spreadsheet',
                content: {
                    sheets: activeTab.sheets,
                    activeSheet: activeTab.activeSheetIndex || 0,
                    freezeHeader: fRows > 0,
                    freezeCol: fCols > 0,
                    freezeRows: fRows,
                    freezeCols: fCols,
                    condRules: activeTab.condRules || [],
                    namedRanges: activeTab.namedRanges || {},
                    headerFooter: activeTab.headerFooter,
                    printSettings: activeTab.printSettings
                },
                pendingSync: true,
                updatedAt: Date.now()
            }).then(() => setOfflineSavedLocal(true)).catch(() => {});
        }, 220);

        if ((!isAuthenticated && !activeTab.shareToken) || !collab.isOnline) {
            return () => clearTimeout(localTimer);
        }

        // Prevent infinite retry flicker if this exact snapshot already failed while online
        if (lastFailedSaveSigRef.current === editSig) {
            return () => clearTimeout(localTimer);
        }

        const cloudTimer = setTimeout(() => {
            if (savingRef.current) return;
            // For existing synced tabs, collab.queueOps handles fast cell deltas unless metadata/sheet-level changes need full PUT
            saveActiveWorkbook({ silent: true, targetTabId: activeTab.id });
        }, activeTab.docId ? 1600 : 1100);

        return () => {
            clearTimeout(localTimer);
            clearTimeout(cloudTimer);
        };
    }, [
        activeTab, activeSheet, canEdit, isAuthenticated, collab.isOnline, saveActiveWorkbook
    ]);

    // When browser comes back online, clear any prior error gate and sync dirty tabs automatically
    const prevOnlineRef = useRef(collab.isOnline);
    useEffect(() => {
        if (!prevOnlineRef.current && collab.isOnline) {
            lastFailedSaveSigRef.current = '';
            const cur = tabsRef.current.find((t) => t.id === activeTabIdRef.current);
            if (cur?.isDirty && !cur?.isPristineStarter && canEdit && (isAuthenticated || cur.shareToken)) {
                saveActiveWorkbook({ silent: true, targetTabId: cur.id });
            }
        }
        prevOnlineRef.current = collab.isOnline;
    }, [collab.isOnline, canEdit, isAuthenticated, saveActiveWorkbook]);

    // Warn before unloading ONLY while an active network save is still in flight; flush offline drafts on visibility hide
    useEffect(() => {
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'hidden') {
                const cur = tabsRef.current.find((t) => t.id === activeTabIdRef.current);
                if (cur?.isDirty && !cur?.isPristineStarter && cur.permission === 'edit') {
                    const draftKey = cur.docId || cur.mediaDocId || cur.id;
                    saveOfflineDraft('excel', draftKey, {
                        docId: cur.docId || null,
                        mediaDocId: cur.mediaDocId || null,
                        title: cur.title || 'Untitled Spreadsheet',
                        content: {
                            sheets: latestSheetsByTabRef.current.get(cur.id) || cur.sheets,
                            activeSheet: cur.activeSheetIndex || 0,
                            condRules: cur.condRules || [],
                            namedRanges: cur.namedRanges || {},
                            headerFooter: cur.headerFooter,
                            printSettings: cur.printSettings
                        },
                        pendingSync: true,
                        updatedAt: Date.now()
                    }).catch(() => {});
                    if (cur.docId && navigator.onLine) {
                        collab.flushPendingOpsNow().catch(() => {});
                    }
                }
            }
        };
        const handleBeforeUnload = (e) => {
            if (savingRef.current) {
                e.preventDefault();
                e.returnValue = '';
            }
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('beforeunload', handleBeforeUnload);
        };
    }, [collab]);

    const handleEnsureSavedForShare = useCallback(async ({ saveToMedia = false } = {}) => {
        const tab = tabsRef.current.find((t) => t.id === activeTabIdRef.current);
        let docId = tab?.docId || null;
        if (!docId || tab?.isDirty) {
            const savedId = await saveActiveWorkbook({ silent: true, saveToMediaFolder: saveToMedia });
            if (savedId) docId = savedId;
        }
        if (!docId) return { docId: null, mediaDocId: null };

        const freshTab = tabsRef.current.find((t) => t.id === tab?.id) || tab;
        let mediaDocId = freshTab?.mediaDocId || null;
        if (saveToMedia && !mediaDocId) {
            try {
                const mediaRes = await api.post('/office/documents/save-to-media-files', {
                    officeDocId: docId,
                    docType: 'excel',
                    format: 'xlsx',
                    title: freshTab?.title || 'Untitled Spreadsheet',
                    content: {
                        sheets: freshTab?.sheets || sheets,
                        activeSheet: freshTab?.activeSheetIndex || 0,
                        freezeRows,
                        freezeCols
                    }
                });
                mediaDocId = mediaRes.data?.data?.mediaDocId || mediaRes.data?.data?.mediaDoc?.id || null;
                if (mediaDocId) {
                    updateTab({ mediaDocId }, freshTab?.id || activeTabIdRef.current);
                }
            } catch {
                // Non-fatal: share link still works via office document ID
            }
        }
        return { docId, mediaDocId };
    }, [saveActiveWorkbook, updateTab, sheets, freezeRows, freezeCols]);

    const handleMakeCopy = useCallback(() => {
        commitPendingEditIfAny();
        const tab = activeTab;
        openWorkbookInTab({
            docId: null,
            mediaDocId: null,
            shareToken: null,
            permission: 'edit',
            title: `Copy of ${tab?.title || 'Workbook'}`,
            sheets: cloneSheetsShallow(tab?.sheets || INITIAL_SAMPLE_SHEETS),
            condRules: [...(tab?.condRules || [])],
            namedRanges: { ...(tab?.namedRanges || {}) },
            freezeRows,
            freezeCols,
            isDirty: true
        }, { replaceCurrentIfStarter: false });
        toast.success('Opened editable copy in a new workbook tab!');
    }, [commitPendingEditIfAny, activeTab, openWorkbookInTab, freezeRows, freezeCols]);

    const handleNativeFileUpload = useCallback(async (file) => {
        if (!file) return;
        commitPendingEditIfAny();
        try {
            const buf = await file.arrayBuffer();
            const parsed = await parseXlsxFileToWorkbook(buf, file.name);
            openWorkbookInTab({
                docId: null,
                mediaDocId: null,
                isDriveFile: false,
                shareToken: null,
                permission: 'edit',
                ...parsed,
                isDirty: true
            });
            toast.success(`Opened "${file.name}" in new tab`);
        } catch (err) {
            toast.error(err.message || 'Failed to parse workbook');
        }
    }, [commitPendingEditIfAny, openWorkbookInTab]);

    const handleOpenOfficeDoc = useCallback(async (fileItem) => {
        if (!fileItem?.id) return;
        commitPendingEditIfAny();
        try {
            let res = await api.get(`/office/documents/${fileItem.id}`).catch(() => null);
            const hasOfficeSheets = Boolean(
                res?.data?.success &&
                (res.data?.data?.current_content?.sheets?.length ||
                    (typeof res.data?.data?.current_content === 'string' && res.data.data.current_content.includes('"sheets"')))
            );
            if (!hasOfficeSheets) {
                res = await api.get(`/office/documents/${fileItem.id}/download-parsed`).catch(() => res);
            }
            if (res?.data?.success && res.data.data) {
                const d = res.data.data;
                const rawContent = d.current_content ?? d.content ?? d;
                const parsedContent = typeof rawContent === 'string'
                    ? JSON.parse(rawContent || '{}')
                    : (rawContent || {});
                // Never fall back to fileItem.id (CloudVault Document.id) when officeDocId is null
                const resolvedOfficeDocId = d.officeDocId !== undefined ? d.officeDocId : (d.current_content ? d.id : null);
                const resolvedMediaDocId = d.mediaDocId || d.metadata?.documentId || (!resolvedOfficeDocId ? fileItem.id : null);
                const merged = await mergePendingOfflineDraftIfNewer({
                    docId: resolvedOfficeDocId,
                    mediaDocId: resolvedMediaDocId,
                    updatedAt: d.updated_at,
                    content: parsedContent,
                    title: d.title || fileItem.name || 'Workbook'
                });
                const content = merged.content || parsedContent;
                const loadedSheets = Array.isArray(content.sheets) && content.sheets.length ? content.sheets : [{ name: 'Sheet1', cells: {} }];
                openWorkbookInTab({
                    docId: resolvedOfficeDocId || null,
                    mediaDocId: resolvedMediaDocId,
                    title: merged.title || d.title || fileItem.name || 'Workbook',
                    version: Number(d.version) || 1,
                    permission: d.permission || 'edit',
                    sheets: loadedSheets,
                    activeSheetIndex: resolveLoadedActiveSheetIndex(content, loadedSheets),
                    condRules: content.condRules || [],
                    namedRanges: content.namedRanges || {},
                    freezeRows: Number(content.freezeRows ?? (content.freezeHeader ? 1 : 0)),
                    freezeCols: Number(content.freezeCols ?? (content.freezeCol ? 1 : 0)),
                    headerFooter: content.headerFooter || null,
                    printSettings: content.printSettings || createDefaultPrintSettings('excel'),
                    isDirty: merged.isDirty
                }, { replaceCurrentIfStarter: true });
                toast.success(`Opened "${d.title || fileItem.name}"`);
            }
        } catch {
            toast.error('Failed to open cloud workbook');
        }
    }, [commitPendingEditIfAny, openWorkbookInTab, mergePendingOfflineDraftIfNewer, resolveLoadedActiveSheetIndex]);

    const handleExportXlsx = useCallback(async () => {
        if (!canDownload) {
            toast.error('Downloads are restricted on this share link.');
            return;
        }
        commitPendingEditIfAny();
        try {
            const xlsx = await import('xlsx');
            const wb = buildXlsxWorkbookFromSheets(sheets, freezeRows, freezeCols);
            xlsx.writeFile(wb, `${(activeTab?.title || 'Workbook').replace(/[^a-z0-9_ -]/gi, '_')}.xlsx`);
            toast.success('Exported styled workbook (.xlsx)');
        } catch (err) {
            toast.error(err.message || 'XLSX export failed');
        }
    }, [canDownload, commitPendingEditIfAny, sheets, freezeRows, freezeCols, activeTab?.title]);

    const handleExportCsv = useCallback(() => {
        if (!canDownload) return;
        commitPendingEditIfAny();
        let maxR = 1;
        let maxC = 1;
        Object.keys(activeSheet?.cells || {}).forEach((k) => {
            const p = parseCellCoord(k);
            if (p) {
                maxR = Math.max(maxR, p.row);
                maxC = Math.max(maxC, p.col + 1);
            }
        });
        const lines = [];
        for (let r = 1; r <= maxR; r++) {
            const row = [];
            for (let c = 0; c < maxC; c++) {
                const raw = activeSheet?.cells?.[`${colToLetter(c)}${r}`]?.val ?? '';
                const s = String(raw).replace(/"/g, '""');
                row.push(/[",\n]/.test(s) ? `"${s}"` : s);
            }
            lines.push(row.join(','));
        }
        const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(activeTab?.title || 'Sheet').replace(/[^a-z0-9_ -]/gi, '_')}_${activeSheet?.name || 'Sheet1'}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    }, [canDownload, commitPendingEditIfAny, activeSheet, activeTab?.title]);

    const activePrintSettings = useMemo(
        () => ({ ...createDefaultPrintSettings('excel'), ...(activeTab?.printSettings || {}) }),
        [activeTab?.printSettings]
    );
    const viewMode = activePrintSettings.viewMode || 'normal';
    const showRulers = activePrintSettings.showRulers !== false;

    const effectiveHeaderFooter = useMemo(
        () => getEffectiveSheetHeaderFooter(activeTab, activeSheet),
        [activeTab, activeSheet]
    );

    const handleUpdatePrintSettings = useCallback((patch) => {
        updateTab((tab) => ({
            printSettings: {
                ...createDefaultPrintSettings('excel'),
                ...(tab.printSettings || {}),
                ...patch
            },
            isDirty: tab.permission === 'edit' ? true : tab.isDirty
        }));
    }, [updateTab]);

    const handleSetViewMode = useCallback((nextMode) => {
        if (!['normal', 'page_layout', 'page_break'].includes(nextMode)) return;
        commitPendingEditIfAny();
        handleUpdatePrintSettings({ viewMode: nextMode });
        if (nextMode === 'page_break') {
            toast.success('Page Break Preview — drag blue lines to adjust breaks');
        } else if (nextMode === 'page_layout') {
            toast.success('Page Layout View — click headers, footers, margins, or cells');
        }
    }, [commitPendingEditIfAny, handleUpdatePrintSettings]);

    const handleOpenPrintPreview = useCallback((marginsOnly = false) => {
        commitPendingEditIfAny();
        setPrintPreviewMarginsMode(Boolean(marginsOnly));
        setShowPrintPreview(true);
    }, [commitPendingEditIfAny]);

    const handleApplyHeaderFooter = useCallback((nextHf, scopeOverride = null) => {
        const scope = scopeOverride || (nextHf?.applyToAllSheets === false ? 'sheet' : 'workbook');
        updateTab((tab) => {
            if (scope === 'sheet') {
                const nextSheets = cloneSheetsShallow(tab.sheets);
                if (nextSheets[activeSheetIndex]) {
                    nextSheets[activeSheetIndex].headerFooter = { ...nextHf, applyToAllSheets: false };
                }
                return { sheets: nextSheets, isDirty: true };
            }
            const nextSheets = cloneSheetsShallow(tab.sheets);
            nextSheets.forEach((s) => {
                if (s?.headerFooter) delete s.headerFooter;
            });
            return {
                headerFooter: { ...nextHf, applyToAllSheets: true },
                sheets: nextSheets,
                isDirty: true
            };
        });
    }, [activeSheetIndex, updateTab]);

    const normalPageBreakLines = useMemo(() => {
        if (!showNormalPageBreaks || viewMode !== 'normal' || !activeSheet) return null;
        const plan = computeSheetPrintPages(activeSheet, activePrintSettings, { selectionRange });
        return {
            autoCols: plan.autoColBreaks,
            manualCols: plan.manualColBreaks,
            autoRows: plan.autoRowBreaks,
            manualRows: plan.manualRowBreaks
        };
    }, [showNormalPageBreaks, viewMode, activeSheet, activePrintSettings, selectionRange]);

    const handleExportPdf = useCallback(async (overridePrintSettings = null) => {
        if (!canDownload) {
            toast.error('Downloads are restricted on this share link.');
            return;
        }
        commitPendingEditIfAny();
        const ps = overridePrintSettings || activePrintSettings;
        if (!isAuthenticated) {
            window.print();
            return;
        }
        try {
            setExportingPdf(true);
            toast.loading('Generating PDF...', { id: 'excel-pdf-export' });
            const docId = activeTab?.docId || (canEdit ? await saveActiveWorkbook({ silent: true }) : null);
            if (!docId) {
                toast.dismiss('excel-pdf-export');
                window.print();
                return;
            }
            const res = await api.post(`/office/documents/${docId}/export`, {
                format: 'pdf',
                sheetIndex: activeSheetIndex,
                sheetName: activeSheet?.name,
                printSettings: ps,
                headerFooter: effectiveHeaderFooter,
                selectionRange
            }, { responseType: 'blob' });
            const blob = new Blob([res.data], { type: 'application/pdf' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${(activeTab?.title || 'Workbook').replace(/[^a-z0-9_ -]/gi, '_')}.pdf`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
            toast.success('Exported workbook as .pdf!', { id: 'excel-pdf-export' });
        } catch (err) {
            console.error('Excel PDF export error:', err);
            toast.error(err?.response?.data?.message || 'PDF export failed — use Print Now to save as PDF', { id: 'excel-pdf-export' });
        } finally {
            setExportingPdf(false);
        }
    }, [
        canDownload, commitPendingEditIfAny, activePrintSettings, isAuthenticated,
        activeTab?.docId, activeTab?.title, canEdit, saveActiveWorkbook,
        activeSheetIndex, activeSheet?.name, effectiveHeaderFooter, selectionRange
    ]);

    const handleCaptureSheetScreenshot = useCallback(async ({ scope = 'selected', action = 'download', autoSaveCloud = true } = {}) => {
        commitPendingEditIfAny();
        setScreenshotBusy(true);
        const host = document.createElement('div');
        try {
            host.style.position = 'fixed';
            host.style.left = '-10000px';
            host.style.top = '0';
            host.style.padding = '16px';
            host.style.backgroundColor = isDark ? '#020617' : '#ffffff';
            host.style.color = isDark ? '#f8fafc' : '#0f172a';
            host.style.fontFamily = 'Inter, system-ui, sans-serif';
            host.style.zIndex = '-1';

            const targetSheets = scope === 'all' ? sheets : [activeSheet];
            targetSheets.forEach((sh, idx) => {
                if (!sh) return;
                const cells = sh.cells || {};
                let minC = 0; let maxC = 0; let minR = 1; let maxR = 1;
                if (scope === 'selected' && idx === 0) {
                    const b = getSelectionBounds();
                    if (b) {
                        minC = b.minC; maxC = b.maxC; minR = b.minR; maxR = b.maxR;
                    }
                } else {
                    const keys = Object.keys(cells);
                    if (keys.length === 0 && scope === 'all' && targetSheets.length > 1) return;
                    let found = false;
                    keys.forEach((k) => {
                        const p = parseCellCoord(k);
                        if (!p) return;
                        if (!found) {
                            minC = maxC = p.col; minR = maxR = p.row; found = true;
                        } else {
                            minC = Math.min(minC, p.col); maxC = Math.max(maxC, p.col);
                            minR = Math.min(minR, p.row); maxR = Math.max(maxR, p.row);
                        }
                    });
                }

                const titleEl = document.createElement('div');
                titleEl.textContent = `${activeTab?.title || 'Workbook'} — ${sh.name || `Sheet${idx + 1}`}`;
                titleEl.style.fontSize = '12px';
                titleEl.style.fontWeight = '700';
                titleEl.style.margin = idx > 0 ? '18px 0 6px 0' : '0 0 6px 0';
                titleEl.style.color = isDark ? '#34d399' : '#059669';
                host.appendChild(titleEl);

                const table = document.createElement('table');
                table.style.borderCollapse = 'collapse';
                table.style.fontSize = '12px';
                for (let r = minR; r <= Math.min(maxR, minR + 80); r++) {
                    const tr = document.createElement('tr');
                    for (let c = minC; c <= Math.min(maxC, minC + 26); c++) {
                        const coord = `${colToLetter(c)}${r}`;
                        const cell = cells[coord] || {};
                        if (cell.isMergedChild) continue;
                        const td = document.createElement('td');
                        if (cell.colSpan > 1) td.colSpan = cell.colSpan;
                        if (cell.rowSpan > 1) td.rowSpan = cell.rowSpan;
                        td.textContent = formatCellDisplayValue(cell);
                        td.style.padding = '5px 10px';
                        td.style.minWidth = `${Number(sh.colWidths?.[colToLetter(c)]) || 90}px`;
                        td.style.border = `1px solid ${isDark ? '#334155' : '#cbd5e1'}`;
                        if (cell.bg) td.style.backgroundColor = cell.bg;
                        if (cell.color) td.style.color = cell.color;
                        if (cell.bold) td.style.fontWeight = '700';
                        if (cell.italic) td.style.fontStyle = 'italic';
                        if (cell.align) td.style.textAlign = cell.align;
                        if (cell.fontFamily) td.style.fontFamily = cell.fontFamily;
                        td.style.whiteSpace = 'pre-wrap';
                        tr.appendChild(td);
                    }
                    table.appendChild(tr);
                }
                host.appendChild(table);
            });

            document.body.appendChild(host);
            const canvas = await html2canvas(host, {
                backgroundColor: isDark ? '#020617' : '#ffffff',
                scale: Math.min(4, Math.max(3, (typeof window !== 'undefined' ? window.devicePixelRatio : 2) || 3)),
                useCORS: true,
                logging: false
            });
            const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
            if (!blob) throw new Error('Failed to render PNG');

            const safeBase = (activeTab?.title || 'LabSheet').replace(/[^a-z0-9_ -]/gi, '_');
            const filename = `${safeBase}_${scope}_${Date.now()}.png`;

            if (autoSaveCloud && isAuthenticated) {
                try {
                    const fd = new FormData();
                    fd.append('file', blob, filename);
                    fd.append('docType', 'image');
                    fd.append('format', 'png');
                    fd.append('title', `${activeTab?.title || 'LabSheet'} (${scope})`);
                    fd.append('folderName', 'LabSheets Captures');
                    await api.post('/office/documents/save-to-media-files', fd, {
                        headers: { 'Content-Type': 'multipart/form-data' }
                    });
                    toast.success('Screenshot auto-saved to Office Cloud');
                } catch (err) {
                    console.warn('Cloud screenshot auto-save failed:', err);
                }
            }

            if (action === 'copy') {
                if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
                    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                    toast.success('Screenshot copied to clipboard');
                } else {
                    throw new Error('Clipboard image copy unavailable in this browser');
                }
            } else {
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                toast.success('Screenshot downloaded');
            }
            return true;
        } catch (err) {
            toast.error(err?.message || 'Screenshot capture failed');
            return false;
        } finally {
            if (host.parentNode) host.parentNode.removeChild(host);
            setScreenshotBusy(false);
        }
    }, [commitPendingEditIfAny, isDark, sheets, activeSheet, getSelectionBounds, activeTab?.title, isAuthenticated]);

    // Copy / Cut / Paste
    const handleCopySelection = useCallback((isCut = false) => {
        const a = parseCellCoord(selectionRange?.start || selectedCell);
        const b = parseCellCoord(selectionRange?.end || selectedCell);
        if (!a || !b) return;
        const minR = Math.min(a.row, b.row);
        const maxR = Math.max(a.row, b.row);
        const minC = Math.min(a.col, b.col);
        const maxC = Math.max(a.col, b.col);
        const matrix = [];
        const coords = [];
        const tsvRows = [];
        for (let r = minR; r <= maxR; r++) {
            const rowArr = [];
            const tsvCols = [];
            for (let c = minC; c <= maxC; c++) {
                const coord = `${colToLetter(c)}${r}`;
                coords.push(coord);
                const cell = activeSheet?.cells?.[coord] ? { ...activeSheet.cells[coord] } : null;
                rowArr.push({ cell, offsetR: r - minR, offsetC: c - minC });
                tsvCols.push(cell?.val ?? '');
            }
            matrix.push(rowArr);
            tsvRows.push(tsvCols.join('\t'));
        }
        setInternalClipboard({
            matrix,
            sheetName: activeSheet?.name || 'Sheet1',
            originCol: minC,
            originRow: minR,
            endCol: maxC,
            endRow: maxR,
            coords,
            isCut
        });
        navigator.clipboard?.writeText(tsvRows.join('\n')).catch(() => {});
        toast.success(isCut ? 'Cut selection' : 'Copied selection');
    }, [selectionRange, selectedCell, activeSheet?.cells, activeSheet?.name]);

    const handlePasteSelection = useCallback(async (mode = 'all') => {
        if (!canEdit) return;
        commitPendingEditIfAny();
        const anchor = parseCellCoord(selectedCell);
        if (!anchor) return;

        if (internalClipboard?.matrix?.length) {
            const patch = {};
            if (internalClipboard.isCut) {
                internalClipboard.coords.forEach((c) => { patch[c] = null; });
            }
            const dCol = anchor.col - internalClipboard.originCol;
            const dRow = anchor.row - internalClipboard.originRow;
            internalClipboard.matrix.forEach((rowArr) => {
                rowArr.forEach(({ cell, offsetR, offsetC }) => {
                    const targetCoord = `${colToLetter(anchor.col + offsetC)}${anchor.row + offsetR}`;
                    if (!cell) return;
                    if (mode === 'values') {
                        patch[targetCoord] = { ...(activeSheet?.cells?.[targetCoord] || {}), val: cell.val ?? '' };
                        delete patch[targetCoord].formula;
                    } else if (mode === 'formulas') {
                        patch[targetCoord] = cell.formula
                            ? { formula: internalClipboard.isCut ? cell.formula : adjustFormulaReferences(cell.formula, dCol, dRow) }
                            : { val: cell.val ?? '' };
                    } else {
                        patch[targetCoord] = cell.formula
                            ? { ...cell, formula: internalClipboard.isCut ? cell.formula : adjustFormulaReferences(cell.formula, dCol, dRow) }
                            : { ...cell };
                    }
                });
            });
            if (internalClipboard.isCut) setInternalClipboard(null);
            commitCellChanges(patch);
            return;
        }

        try {
            const txt = await navigator.clipboard.readText();
            if (!txt) return;
            const rows = txt.split(/\r?\n/);
            const patch = {};
            rows.forEach((line, rOff) => {
                line.split('\t').forEach((val, cOff) => {
                    const k = `${colToLetter(anchor.col + cOff)}${anchor.row + rOff}`;
                    const num = val !== '' && !isNaN(Number(val)) ? Number(val) : val;
                    patch[k] = val.startsWith('=') ? { formula: val } : { val: num };
                });
            });
            commitCellChanges(patch);
        } catch {
            toast.error('Use Ctrl/Cmd+V after granting clipboard permission');
        }
    }, [canEdit, commitPendingEditIfAny, selectedCell, internalClipboard, activeSheet?.cells, commitCellChanges]);

    const handleInsertRowAt = useCallback((offset = 0, explicitSpan = null) => {
        if (!canEdit) return;
        commitPendingEditIfAny();
        const bounds = getSelectionBounds();
        const p = parseCellCoord(selectedCell);
        if (!bounds && !p) return;
        const startR = explicitSpan?.startRow ?? (bounds ? bounds.minR : p.row);
        const endR = explicitSpan?.endRow ?? (bounds ? bounds.maxR : p.row);
        const count = Math.max(1, endR - startR + 1);
        const insertAt = offset > 0 ? endR + 1 : startR;

        updateTab((tab) => {
            const undoSnapshot = cloneSheetsShallow(tab.sheets);
            const result = applyStructuralRowEdit(tab.sheets, activeSheetIndex, {
                mode: 'insert',
                atRow: insertAt,
                count,
                colFilters
            });
            // Re-evaluate formulas after structural shift
            const evalSheets = cloneSheetsShallow(result.sheets);
            evalSheets.forEach((sh) => {
                Object.entries(sh.cells || {}).forEach(([k, cell]) => {
                    if (cell?.formula) {
                        sh.cells[k] = {
                            ...cell,
                            val: evaluateCellFormula(cell.formula, sh.cells, new Set([`${sh.name}!${k}`]), evalSheets, tab.namedRanges)
                        };
                    }
                });
            });
            if (tab.docId) {
                collab.queueOps(tab.docId, [{ type: 'sheets_replace', sheets: evalSheets }]);
            }
            const nextFreezeR = result.freezeRows !== undefined ? result.freezeRows : tab.freezeRows;
            return {
                sheets: evalSheets,
                freezeRows: nextFreezeR,
                rowCount: Math.max(tab.rowCount || 1000, endR + count + 10),
                undoStack: [...(tab.undoStack || []).slice(-39), undoSnapshot],
                redoStack: [],
                isDirty: true
            };
        });
        toast.success(`Inserted ${count} row${count > 1 ? 's' : ''} at row ${insertAt}`);
    }, [canEdit, commitPendingEditIfAny, getSelectionBounds, selectedCell, updateTab, activeSheetIndex, colFilters, collab]);

    const handleInsertColAt = useCallback((offset = 0, explicitSpan = null) => {
        if (!canEdit) return;
        commitPendingEditIfAny();
        const bounds = getSelectionBounds();
        const p = parseCellCoord(selectedCell);
        if (!bounds && !p) return;
        const startC = explicitSpan?.startCol ?? (bounds ? bounds.minC : p.col);
        const endC = explicitSpan?.endCol ?? (bounds ? bounds.maxC : p.col);
        const count = Math.max(1, endC - startC + 1);
        const insertAt = offset > 0 ? endC + 1 : startC;

        let nextFiltersPatch = null;
        updateTab((tab) => {
            const undoSnapshot = cloneSheetsShallow(tab.sheets);
            const result = applyStructuralColEdit(tab.sheets, activeSheetIndex, {
                mode: 'insert',
                atCol: insertAt,
                count,
                colFilters
            });
            nextFiltersPatch = result.colFilters;
            const evalSheets = cloneSheetsShallow(result.sheets);
            evalSheets.forEach((sh) => {
                Object.entries(sh.cells || {}).forEach(([k, cell]) => {
                    if (cell?.formula) {
                        sh.cells[k] = {
                            ...cell,
                            val: evaluateCellFormula(cell.formula, sh.cells, new Set([`${sh.name}!${k}`]), evalSheets, tab.namedRanges)
                        };
                    }
                });
            });
            if (tab.docId) {
                collab.queueOps(tab.docId, [{ type: 'sheets_replace', sheets: evalSheets }]);
            }
            const nextFreezeC = result.freezeCols !== undefined ? result.freezeCols : tab.freezeCols;
            return {
                sheets: evalSheets,
                freezeCols: nextFreezeC,
                colCount: Math.max(tab.colCount || 26, endC + count + 2),
                undoStack: [...(tab.undoStack || []).slice(-39), undoSnapshot],
                redoStack: [],
                isDirty: true
            };
        });
        if (nextFiltersPatch) setColFilters(nextFiltersPatch);
        toast.success(`Inserted ${count} column${count > 1 ? 's' : ''} at ${colToLetter(insertAt)}`);
    }, [canEdit, commitPendingEditIfAny, getSelectionBounds, selectedCell, updateTab, activeSheetIndex, colFilters, collab]);

    const handleDeleteRow = useCallback((explicitSpan = null) => {
        if (!canEdit) return;
        commitPendingEditIfAny();
        const bounds = getSelectionBounds();
        const p = parseCellCoord(selectedCell);
        if (!bounds && !p) return;
        const startR = explicitSpan?.startRow ?? (bounds ? bounds.minR : p.row);
        const endR = explicitSpan?.endRow ?? (bounds ? bounds.maxR : p.row);
        const count = Math.max(1, endR - startR + 1);
        if (count >= rowCount) {
            toast.error('Cannot delete all remaining rows in the sheet');
            return;
        }

        updateTab((tab) => {
            const undoSnapshot = cloneSheetsShallow(tab.sheets);
            const result = applyStructuralRowEdit(tab.sheets, activeSheetIndex, {
                mode: 'delete',
                atRow: startR,
                count,
                colFilters
            });
            const evalSheets = cloneSheetsShallow(result.sheets);
            evalSheets.forEach((sh) => {
                Object.entries(sh.cells || {}).forEach(([k, cell]) => {
                    if (cell?.formula) {
                        sh.cells[k] = {
                            ...cell,
                            val: evaluateCellFormula(cell.formula, sh.cells, new Set([`${sh.name}!${k}`]), evalSheets, tab.namedRanges)
                        };
                    }
                });
            });
            if (tab.docId) {
                collab.queueOps(tab.docId, [{ type: 'sheets_replace', sheets: evalSheets }]);
            }
            const nextFreezeR = result.freezeRows !== undefined ? result.freezeRows : tab.freezeRows;
            return {
                sheets: evalSheets,
                freezeRows: nextFreezeR,
                rowCount: Math.max(20, (tab.rowCount || 1000) - count),
                undoStack: [...(tab.undoStack || []).slice(-39), undoSnapshot],
                redoStack: [],
                isDirty: true
            };
        });
        const safeRow = Math.max(1, startR);
        setSelectedCell((prev) => {
            const cp = parseCellCoord(prev);
            return cp ? `${colToLetter(cp.col)}${Math.min(Math.max(1, rowCount - count), safeRow)}` : `A${safeRow}`;
        });
        setSelectionRange({ start: `A${safeRow}`, end: `${colToLetter(colCount - 1)}${safeRow}` });
        toast.success(count > 1 ? `Deleted rows ${startR}–${endR} (${count} rows)` : `Deleted row ${startR}`);
    }, [canEdit, commitPendingEditIfAny, getSelectionBounds, selectedCell, rowCount, colCount, updateTab, activeSheetIndex, colFilters, collab]);

    const handleDeleteCol = useCallback((explicitSpan = null) => {
        if (!canEdit) return;
        commitPendingEditIfAny();
        const bounds = getSelectionBounds();
        const p = parseCellCoord(selectedCell);
        if (!bounds && !p) return;
        const startC = explicitSpan?.startCol ?? (bounds ? bounds.minC : p.col);
        const endC = explicitSpan?.endCol ?? (bounds ? bounds.maxC : p.col);
        const count = Math.max(1, endC - startC + 1);
        if (count >= colCount) {
            toast.error('Cannot delete all remaining columns in the sheet');
            return;
        }

        let nextFiltersPatch = null;
        updateTab((tab) => {
            const undoSnapshot = cloneSheetsShallow(tab.sheets);
            const result = applyStructuralColEdit(tab.sheets, activeSheetIndex, {
                mode: 'delete',
                atCol: startC,
                count,
                colFilters
            });
            nextFiltersPatch = result.colFilters;
            const evalSheets = cloneSheetsShallow(result.sheets);
            evalSheets.forEach((sh) => {
                Object.entries(sh.cells || {}).forEach(([k, cell]) => {
                    if (cell?.formula) {
                        sh.cells[k] = {
                            ...cell,
                            val: evaluateCellFormula(cell.formula, sh.cells, new Set([`${sh.name}!${k}`]), evalSheets, tab.namedRanges)
                        };
                    }
                });
            });
            if (tab.docId) {
                collab.queueOps(tab.docId, [{ type: 'sheets_replace', sheets: evalSheets }]);
            }
            const nextFreezeC = result.freezeCols !== undefined ? result.freezeCols : tab.freezeCols;
            return {
                sheets: evalSheets,
                freezeCols: nextFreezeC,
                colCount: Math.max(5, (tab.colCount || 26) - count),
                undoStack: [...(tab.undoStack || []).slice(-39), undoSnapshot],
                redoStack: [],
                isDirty: true
            };
        });
        if (nextFiltersPatch) setColFilters(nextFiltersPatch);
        const safeCol = Math.min(Math.max(0, colCount - count - 1), startC);
        const safeL = colToLetter(safeCol);
        setSelectedCell(`${safeL}1`);
        setSelectionRange({ start: `${safeL}1`, end: `${safeL}${Math.max(20, rowCount)}` });
        toast.success(count > 1 ? `Deleted columns ${colToLetter(startC)}–${colToLetter(endC)} (${count} cols)` : `Deleted column ${colToLetter(startC)}`);
    }, [canEdit, commitPendingEditIfAny, getSelectionBounds, selectedCell, colCount, rowCount, updateTab, activeSheetIndex, colFilters, collab]);

    const handleHideSelectedRows = useCallback((explicitSpan = null) => {
        if (!canEdit) return;
        const bounds = getSelectionBounds();
        const p = parseCellCoord(selectedCell);
        const startR = explicitSpan?.startRow ?? (bounds ? bounds.minR : p?.row);
        const endR = explicitSpan?.endRow ?? (bounds ? bounds.maxR : p?.row);
        if (!startR || !endR) return;
        updateTab((tab) => {
            const next = cloneSheetsShallow(tab.sheets);
            const curHidden = new Set(normalizeHiddenIndices(next[activeSheetIndex].hiddenRows));
            for (let r = startR; r <= endR; r++) curHidden.add(r);
            next[activeSheetIndex].hiddenRows = Array.from(curHidden).sort((a, b) => a - b);
            return {
                sheets: next,
                undoStack: [...(tab.undoStack || []).slice(-39), cloneSheetsShallow(tab.sheets)],
                redoStack: [],
                isDirty: true
            };
        });
    }, [canEdit, getSelectionBounds, selectedCell, updateTab, activeSheetIndex]);

    const handleHideSelectedCols = useCallback((explicitSpan = null) => {
        if (!canEdit) return;
        const bounds = getSelectionBounds();
        const p = parseCellCoord(selectedCell);
        const startC = explicitSpan?.startCol ?? (bounds ? bounds.minC : p?.col);
        const endC = explicitSpan?.endCol ?? (bounds ? bounds.maxC : p?.col);
        if (startC === undefined || startC === null || endC === undefined || endC === null) return;
        updateTab((tab) => {
            const next = cloneSheetsShallow(tab.sheets);
            const curHidden = new Set(normalizeHiddenIndices(next[activeSheetIndex].hiddenCols));
            for (let c = startC; c <= endC; c++) curHidden.add(c);
            next[activeSheetIndex].hiddenCols = Array.from(curHidden).sort((a, b) => a - b);
            return {
                sheets: next,
                undoStack: [...(tab.undoStack || []).slice(-39), cloneSheetsShallow(tab.sheets)],
                redoStack: [],
                isDirty: true
            };
        });
    }, [canEdit, getSelectionBounds, selectedCell, updateTab, activeSheetIndex]);

    const handleResizeSelectedRows = useCallback((heightPx, explicitSpan = null) => {
        if (!canEdit) return;
        const clamped = Math.max(20, Math.min(240, Math.round(Number(heightPx) || 28)));
        const bounds = getSelectionBounds();
        const p = parseCellCoord(selectedCell);
        const startR = explicitSpan?.startRow ?? (bounds ? bounds.minR : p?.row);
        const endR = explicitSpan?.endRow ?? (bounds ? bounds.maxR : p?.row);
        if (!startR || !endR) return;
        updateTab((tab) => {
            const next = cloneSheetsShallow(tab.sheets);
            const nextHeights = { ...(next[activeSheetIndex].rowHeights || {}) };
            for (let r = startR; r <= endR; r++) nextHeights[r] = clamped;
            next[activeSheetIndex].rowHeights = nextHeights;
            return { sheets: next, isDirty: true };
        });
    }, [canEdit, getSelectionBounds, selectedCell, updateTab, activeSheetIndex]);

    const handleResizeSelectedCols = useCallback((widthPx, explicitSpan = null) => {
        if (!canEdit) return;
        const clamped = Math.max(44, Math.min(520, Math.round(Number(widthPx) || 112)));
        const bounds = getSelectionBounds();
        const p = parseCellCoord(selectedCell);
        const startC = explicitSpan?.startCol ?? (bounds ? bounds.minC : p?.col);
        const endC = explicitSpan?.endCol ?? (bounds ? bounds.maxC : p?.col);
        if (startC === undefined || startC === null || endC === undefined || endC === null) return;
        updateTab((tab) => {
            const next = cloneSheetsShallow(tab.sheets);
            const nextWidths = { ...(next[activeSheetIndex].colWidths || {}) };
            for (let c = startC; c <= endC; c++) nextWidths[colToLetter(c)] = clamped;
            next[activeSheetIndex].colWidths = nextWidths;
            return { sheets: next, isDirty: true };
        });
    }, [canEdit, getSelectionBounds, selectedCell, updateTab, activeSheetIndex]);

    const handleToggleMerge = useCallback(() => {
        if (!canEdit) return;
        commitPendingEditIfAny();
        const bounds = getSelectionBounds();
        if (!bounds) return;
        const anchorCoord = resolveMergeAnchor(activeSheet?.cells || {}, selectedCell);
        const anchorCell = activeSheet?.cells?.[anchorCoord];
        if (anchorCell?.colSpan > 1 || anchorCell?.rowSpan > 1) {
            const p = parseCellCoord(anchorCoord);
            const patch = {};
            for (let r = p.row; r < p.row + (anchorCell.rowSpan || 1); r++) {
                for (let c = p.col; c < p.col + (anchorCell.colSpan || 1); c++) {
                    const k = `${colToLetter(c)}${r}`;
                    patch[k] = r === p.row && c === p.col ? { colSpan: undefined, rowSpan: undefined } : { isMergedChild: undefined };
                }
            }
            commitCellChanges(patch);
            setSelectedCell(anchorCoord);
            setSelectionRange({ start: anchorCoord, end: anchorCoord });
            return;
        }
        if (bounds.minR === bounds.maxR && bounds.minC === bounds.maxC) return;
        const patch = {};
        for (let r = bounds.minR; r <= bounds.maxR; r++) {
            for (let c = bounds.minC; c <= bounds.maxC; c++) {
                const k = `${colToLetter(c)}${r}`;
                patch[k] = r === bounds.minR && c === bounds.minC
                    ? { colSpan: bounds.maxC - bounds.minC + 1, rowSpan: bounds.maxR - bounds.minR + 1 }
                    : { isMergedChild: true };
            }
        }
        commitCellChanges(patch);
    }, [canEdit, commitPendingEditIfAny, getSelectionBounds, activeSheet?.cells, selectedCell, commitCellChanges]);

    const handleApplyLiveBorders = useCallback((preset, opts = {}) => {
        const targetCoord = liveEditRef.current?.coord || editingCell;
        if (!canEdit || !targetCoord) return;
        const p = parseCellCoord(targetCoord);
        if (!p) return;
        const sIdx = liveEditRef.current?.sheetIndex ?? activeSheetIndex;
        const cells = tabsRef.current.find((t) => t.id === activeTabIdRef.current)?.sheets?.[sIdx]?.cells || {};
        const patch = buildRangeBordersPatch(cells, { minC: p.col, maxC: p.col, minR: p.row, maxR: p.row }, preset, opts);
        if (Object.keys(patch).length > 0) {
            commitCellChanges(patch, { sheetIdx: sIdx });
        }
        requestAnimationFrame(() => cellInputRef.current?.focus({ preventScroll: true }));
    }, [canEdit, editingCell, activeSheetIndex, commitCellChanges]);

    // Data features: Sort, AutoSum, Deduplicate, Trim Whitespace, Split Text to Columns
    const handleSortColumn = useCallback((dir = 'asc', explicitColIdx = null) => {
        if (!canEdit) return;
        commitPendingEditIfAny();
        const p = parseCellCoord(selectedCell);
        const colIndex = explicitColIdx !== null && explicitColIdx !== undefined ? explicitColIdx : p?.col;
        if (colIndex === undefined || colIndex === null) return;
        const sortColL = colToLetter(colIndex);

        const cells = activeSheet?.cells || {};
        let maxR = 1;
        let maxC = 1;
        Object.keys(cells).forEach((k) => {
            const cp = parseCellCoord(k);
            if (cp && cellHasContent(cells[k])) {
                maxR = Math.max(maxR, cp.row);
                maxC = Math.max(maxC, cp.col + 1);
            }
        });
        if (maxR <= 1) return;

        const dataRows = [];
        for (let r = 2; r <= maxR; r++) {
            const rowCells = {};
            let hasAny = false;
            for (let c = 0; c < maxC; c++) {
                const cL = colToLetter(c);
                const cell = cells[`${cL}${r}`];
                if (cellHasContent(cell)) hasAny = true;
                if (cell) rowCells[cL] = { ...cell };
            }
            if (hasAny) {
                dataRows.push({ sortVal: cells[`${sortColL}${r}`]?.val ?? '', rowCells });
            }
        }

        dataRows.sort((a, b) => {
            const na = Number(a.sortVal);
            const nb = Number(b.sortVal);
            let cmp = 0;
            if (!isNaN(na) && !isNaN(nb) && a.sortVal !== '' && b.sortVal !== '') {
                cmp = na - nb;
            } else {
                cmp = String(a.sortVal).localeCompare(String(b.sortVal));
            }
            return dir === 'asc' ? cmp : -cmp;
        });

        const patch = {};
        for (let r = 2; r <= maxR; r++) {
            for (let c = 0; c < maxC; c++) {
                patch[`${colToLetter(c)}${r}`] = null;
            }
        }
        dataRows.forEach((rowObj, idx) => {
            const targetR = idx + 2;
            Object.entries(rowObj.rowCells).forEach(([cL, cell]) => {
                patch[`${cL}${targetR}`] = cell;
            });
        });
        commitCellChanges(patch);
        toast.success(`Sorted column ${sortColL} (${dir === 'asc' ? 'A→Z' : 'Z→A'})`);
    }, [canEdit, commitPendingEditIfAny, selectedCell, activeSheet?.cells, commitCellChanges]);

    const handleAutoSum = useCallback(() => {
        if (!canEdit) return;
        commitPendingEditIfAny();
        const p = parseCellCoord(selectedCell);
        if (!p) return;
        const colL = colToLetter(p.col);
        let startR = p.row - 1;
        while (startR >= 1 && typeof activeSheet?.cells?.[`${colL}${startR}`]?.val === 'number') {
            startR--;
        }
        startR++;
        if (startR <= p.row - 1) {
            commitCellChanges({ [selectedCell]: { formula: `=SUM(${colL}${startR}:${colL}${p.row - 1})` } });
            return;
        }
        // Check horizontal left run
        let startC = p.col - 1;
        while (startC >= 0 && typeof activeSheet?.cells?.[`${colToLetter(startC)}${p.row}`]?.val === 'number') {
            startC--;
        }
        startC++;
        if (startC <= p.col - 1) {
            commitCellChanges({ [selectedCell]: { formula: `=SUM(${colToLetter(startC)}${p.row}:${colToLetter(p.col - 1)}${p.row})` } });
        } else {
            startEditingCell(selectedCell, '=SUM(');
        }
    }, [canEdit, commitPendingEditIfAny, selectedCell, activeSheet?.cells, commitCellChanges, startEditingCell]);

    const handleTrimWhitespace = useCallback(() => {
        if (!canEdit) return;
        commitPendingEditIfAny();
        const patch = {};
        getSelectedCoordsList().forEach((k) => {
            const c = activeSheet?.cells?.[k];
            if (c && typeof c.val === 'string') {
                patch[k] = { ...c, val: c.val.trim().replace(/\s+/g, ' ') };
            }
        });
        if (Object.keys(patch).length > 0) {
            commitCellChanges(patch);
            toast.success(`Trimmed whitespace in ${Object.keys(patch).length} cells`);
        }
    }, [canEdit, commitPendingEditIfAny, getSelectedCoordsList, activeSheet?.cells, commitCellChanges]);

    const handleExecuteRemoveDuplicates = useCallback(({ hasHeader, cols }) => {
        if (!canEdit) return;
        const cells = activeSheet?.cells || {};
        let maxR = 1;
        let maxC = 1;
        Object.keys(cells).forEach((k) => {
            const cp = parseCellCoord(k);
            if (cp && cellHasContent(cells[k])) {
                maxR = Math.max(maxR, cp.row);
                maxC = Math.max(maxC, cp.col + 1);
            }
        });
        const compareCols = cols.length > 0 ? cols : Array.from({ length: maxC }, (_, i) => i);
        const startRow = hasHeader ? 2 : 1;
        const seen = new Set();
        const keptRows = [];
        let removed = 0;

        for (let r = startRow; r <= maxR; r++) {
            const rowData = {};
            let hasVal = false;
            for (let c = 0; c < maxC; c++) {
                const cell = cells[`${colToLetter(c)}${r}`];
                if (cellHasContent(cell)) hasVal = true;
                if (cell) rowData[colToLetter(c)] = { ...cell };
            }
            if (!hasVal) continue;
            const sig = compareCols.map((cIdx) => String(cells[`${colToLetter(cIdx)}${r}`]?.val ?? '')).join('|||');
            if (seen.has(sig)) {
                removed++;
            } else {
                seen.add(sig);
                keptRows.push(rowData);
            }
        }

        if (removed === 0) {
            toast('No duplicate rows found');
            setShowRemoveDuplicates(false);
            return;
        }

        const patch = {};
        for (let r = startRow; r <= maxR; r++) {
            for (let c = 0; c < maxC; c++) patch[`${colToLetter(c)}${r}`] = null;
        }
        keptRows.forEach((rowObj, idx) => {
            const targetR = startRow + idx;
            Object.entries(rowObj).forEach(([cL, cell]) => { patch[`${cL}${targetR}`] = cell; });
        });
        commitCellChanges(patch);
        setShowRemoveDuplicates(false);
        toast.success(`Removed ${removed} duplicate row${removed > 1 ? 's' : ''}`);
    }, [canEdit, activeSheet?.cells, commitCellChanges]);

    const handleExecuteSplitText = useCallback((delimiter) => {
        if (!canEdit || !delimiter) return;
        const coords = getSelectedCoordsList();
        const patch = {};
        coords.forEach((k) => {
            const p = parseCellCoord(k);
            const cell = activeSheet?.cells?.[k];
            if (!p || !cell || cell.val === undefined || cell.val === null) return;
            const parts = String(cell.val).split(delimiter);
            parts.forEach((part, idx) => {
                const trimmed = part.trim();
                const targetKey = `${colToLetter(p.col + idx)}${p.row}`;
                const num = trimmed !== '' && !isNaN(Number(trimmed)) ? Number(trimmed) : trimmed;
                patch[targetKey] = { val: num };
            });
        });
        if (Object.keys(patch).length > 0) {
            commitCellChanges(patch);
            toast.success('Split text across columns');
        }
        setShowSplitText(false);
    }, [canEdit, getSelectedCoordsList, activeSheet?.cells, commitCellChanges]);

    const handleApplyBorders = useCallback((preset, opts = {}) => {
        if (!canEdit) return;
        commitPendingEditIfAny();
        const p1 = parseCellCoord(selectionRange?.start || selectedCell);
        const p2 = parseCellCoord(selectionRange?.end || selectedCell);
        if (!p1 || !p2) return;
        const bounds = {
            minC: Math.min(p1.col, p2.col),
            maxC: Math.max(p1.col, p2.col),
            minR: Math.min(p1.row, p2.row),
            maxR: Math.max(p1.row, p2.row)
        };
        const patch = buildRangeBordersPatch(activeSheet?.cells || {}, bounds, preset, opts);
        if (Object.keys(patch).length > 0) {
            commitCellChanges(patch);
        }
    }, [canEdit, commitPendingEditIfAny, selectionRange, selectedCell, activeSheet?.cells, commitCellChanges]);

    const handleFillDirection = useCallback((dir = 'down') => {
        if (!canEdit) return;
        commitPendingEditIfAny();
        const p1 = parseCellCoord(selectionRange?.start || selectedCell);
        const p2 = parseCellCoord(selectionRange?.end || selectedCell);
        if (!p1 || !p2) return;
        const minC = Math.min(p1.col, p2.col);
        const maxC = Math.max(p1.col, p2.col);
        const minR = Math.min(p1.row, p2.row);
        const maxR = Math.max(p1.row, p2.row);

        let sb;
        let tb;
        if (dir === 'down') {
            if (maxR === minR) {
                if (minR <= 1) return;
                sb = { minC, maxC, minR: minR - 1, maxR: minR - 1 };
                tb = { minC, maxC, minR: minR - 1, maxR };
            } else {
                sb = { minC, maxC, minR, maxR: minR };
                tb = { minC, maxC, minR, maxR };
            }
        } else {
            if (maxC === minC) {
                if (minC <= 0) return;
                sb = { minC: minC - 1, maxC: minC - 1, minR, maxR };
                tb = { minC: minC - 1, maxC, minR, maxR };
            } else {
                sb = { minC, maxC: minC, minR, maxR };
                tb = { minC, maxC, minR, maxR };
            }
        }

        const { patch } = buildAutoFillEntries(activeSheet?.cells || {}, sb, tb, {
            incrementSingleNumber: false,
            allSheets: sheets,
            namedRanges: activeTab?.namedRanges || {}
        });
        if (Object.keys(patch).length > 0) {
            commitCellChanges(patch);
        }
    }, [canEdit, commitPendingEditIfAny, selectionRange, selectedCell, activeSheet?.cells, sheets, activeTab?.namedRanges, commitCellChanges]);

    // Global Keyboard Shortcuts (including Cmd/Ctrl+K -> LabIntel AI!)
    useEffect(() => {
        const onKeyDown = (e) => {
            const mod = e.metaKey || e.ctrlKey;
            const targetTag = e.target?.tagName?.toLowerCase();
            const isInput = targetTag === 'input' || targetTag === 'textarea' || targetTag === 'select';

            // Alt+Q -> Microsoft 365 "Tell Me" Search Commands
            if (e.altKey && !mod && e.key.toLowerCase() === 'q') {
                e.preventDefault();
                setShowCommandPalette((v) => !v);
                return;
            }

            // Cmd/Ctrl + K owns OfficeIntel AI inside LabSheets
            if (mod && !e.shiftKey && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                e.stopPropagation();
                if (canEdit) {
                    setOfficeIntelMode('quick');
                    setShowOfficeIntel((v) => !v);
                }
                return;
            }

            if (mod && e.shiftKey && e.key.toLowerCase() === 's') {
                e.preventDefault();
                setShowSaveAsModal(true);
                return;
            }

            if (mod && e.key.toLowerCase() === 's') {
                e.preventDefault();
                saveActiveWorkbook();
                return;
            }

            if (mod && e.key.toLowerCase() === 'f') {
                e.preventDefault();
                setShowFindReplace(true);
                return;
            }
            if (mod && e.key.toLowerCase() === 'h') {
                e.preventDefault();
                setShowFindReplace(true);
                return;
            }
            if (mod && e.key.toLowerCase() === 'p') {
                e.preventDefault();
                handleOpenPrintPreview(false);
                return;
            }
            if (mod && e.altKey && (e.code === 'Digit1' || e.key === '1')) {
                e.preventDefault();
                handleSetViewMode('normal');
                return;
            }
            if (mod && e.altKey && (e.code === 'Digit2' || e.key === '2')) {
                e.preventDefault();
                handleSetViewMode('page_layout');
                return;
            }
            if (mod && e.altKey && (e.code === 'Digit3' || e.key === '3')) {
                e.preventDefault();
                handleSetViewMode('page_break');
                return;
            }
            if (e.key === 'F5' || (mod && e.key.toLowerCase() === 'g')) {
                e.preventDefault();
                nameBoxInputRef.current?.focus();
                nameBoxInputRef.current?.select();
                return;
            }
            if (e.key === 'F9') {
                e.preventDefault();
                depGraphRef.current.rebuildWorkbook(sheets);
                toast.success('Recalculated workbook');
                return;
            }
            if (mod && e.altKey && e.key.toLowerCase() === 'm') {
                e.preventDefault();
                setShowCommentsDrawer(true);
                return;
            }

            // While inline editing formula -> F4 cycles $ anchors at cursor; Enter/Esc work even during cross-sheet picking
            if (liveEditRef.current.isEditing) {
                if (e.key === 'F4') {
                    e.preventDefault();
                    const curStr = String(liveEditRef.current.value || '');
                    const res = cycleFormulaAbsoluteRef(curStr, editCaretPosRef.current ?? curStr.length);
                    const nextF = typeof res === 'object' ? res.formula : res;
                    const nextC = typeof res === 'object' ? res.caretPos : String(nextF).length;
                    handleEditDraftChange(nextF, nextC);
                    return;
                }
                if (e.key === 'Enter' && mod && !isInput) {
                    e.preventDefault();
                    handleFillSelectionWithCurrentDraft();
                    return;
                }
                if (!isInput && e.key === 'Enter') {
                    e.preventDefault();
                    handleCommitInlineEdit(e.shiftKey ? 'up' : 'down', { preserveSelectionRange: true });
                    return;
                }
                if (!isInput && e.key === 'Escape') {
                    e.preventDefault();
                    handleCancelInlineEdit();
                }
                return;
            }

            // Global shortcuts active even outside grid when focused
            if (mod && e.key === '/' ) {
                e.preventDefault();
                setShowShortcuts(true);
                return;
            }
            if (e.key === 'F11' && e.shiftKey) {
                e.preventDefault();
                if (canEdit) {
                    updateTab((tab) => {
                        const next = [...cloneSheetsShallow(tab.sheets), { name: `Sheet${tab.sheets.length + 1}`, cells: {} }];
                        return { sheets: next, activeSheetIndex: next.length - 1, isDirty: true };
                    });
                }
                return;
            }
            if (mod && (e.key === 'PageUp' || e.key === 'PageDown')) {
                e.preventDefault();
                const dir = e.key === 'PageDown' ? 1 : -1;
                const nextIdx = (activeSheetIndex + dir + sheets.length) % sheets.length;
                if (nextIdx !== activeSheetIndex) {
                    commitPendingEditIfAny();
                    updateTab({ activeSheetIndex: nextIdx });
                }
                return;
            }

            if (isInput) return;

            if (e.key === 'Escape') {
                if (internalClipboard) setInternalClipboard(null);
                if (formatPainterStyle) setFormatPainterStyle(null);
                setContextMenu(null);
                setValidationDropdown(null);
                return;
            }

            if (e.key === '?' && e.shiftKey) {
                e.preventDefault();
                setShowShortcuts(true);
                return;
            }
            if (mod && (e.key === '=' || e.key === '+')) {
                e.preventDefault();
                updateTab((tab) => ({ zoomLevel: Math.min(200, (tab.zoomLevel || 100) + 10) }));
                return;
            }
            if (mod && e.key === '-') {
                e.preventDefault();
                updateTab((tab) => ({ zoomLevel: Math.max(50, (tab.zoomLevel || 100) - 10) }));
                return;
            }
            if (mod && e.shiftKey && e.code === 'Digit1') {
                e.preventDefault();
                applyCellStyleToSelection({ numFormat: 'number', decimals: 2 });
                return;
            }
            if (mod && e.shiftKey && e.code === 'Digit4') {
                e.preventDefault();
                applyCellStyleToSelection({ numFormat: 'currency_inr' });
                return;
            }
            if (mod && e.shiftKey && e.code === 'Digit5') {
                e.preventDefault();
                applyCellStyleToSelection({ numFormat: 'percent', decimals: 1 });
                return;
            }
            if (mod && e.shiftKey && (e.key === '~' || e.code === 'Backquote')) {
                e.preventDefault();
                applyCellStyleToSelection({ numFormat: 'general' });
                return;
            }
            if (mod && e.key === '9') {
                e.preventDefault();
                handleHideSelectedRows();
                return;
            }
            if (mod && e.key === '0') {
                e.preventDefault();
                handleHideSelectedCols();
                return;
            }
            if (e.altKey && e.key === 'ArrowDown') {
                const items = activeSheet?.validation?.[selectedCell]?.items;
                if (Array.isArray(items) && items.length > 0) {
                    e.preventDefault();
                    const td = document.querySelector(`td[data-cell-coord="${selectedCell}"]`);
                    const rect = td?.getBoundingClientRect();
                    setValidationDropdown({
                        coord: selectedCell,
                        items,
                        x: rect ? rect.left : 160,
                        y: rect ? rect.bottom + 2 : 200
                    });
                    return;
                }
            }
            if (mod && e.code === 'Space') {
                e.preventDefault();
                const p = parseCellCoord(selectedCell);
                if (p) {
                    const colL = colToLetter(p.col);
                    setSelectionRange({ start: `${colL}1`, end: `${colL}${rowCount}` });
                }
                return;
            }
            if (e.shiftKey && !mod && e.code === 'Space') {
                e.preventDefault();
                const p = parseCellCoord(selectedCell);
                if (p) {
                    setSelectionRange({ start: `A${p.row}`, end: `${colToLetter(colCount - 1)}${p.row}` });
                }
                return;
            }
            if (e.key === 'Home') {
                e.preventDefault();
                const cur = parseCellCoord(e.shiftKey ? (selectionRange?.end || selectedCell) : selectedCell) || { col: 0, row: 1 };
                const targetCoord = mod ? 'A1' : `A${cur.row}`;
                if (e.shiftKey) {
                    setSelectionRange({ start: selectedCell, end: targetCoord });
                } else {
                    setSelectedCell(targetCoord);
                    setSelectionRange({ start: targetCoord, end: targetCoord });
                }
                return;
            }
            if (e.key === 'End' && mod) {
                e.preventDefault();
                let maxR = 1;
                let maxC = 0;
                Object.entries(activeSheet?.cells || {}).forEach(([k, c]) => {
                    if (!cellHasContent(c)) return;
                    const cp = parseCellCoord(k);
                    if (cp) {
                        maxR = Math.max(maxR, cp.row);
                        maxC = Math.max(maxC, cp.col);
                    }
                });
                const endCoord = resolveMergeAnchor(activeSheet?.cells || {}, `${colToLetter(maxC)}${maxR}`);
                if (e.shiftKey) {
                    setSelectionRange({ start: selectedCell, end: endCoord });
                } else {
                    setSelectedCell(endCoord);
                    setSelectionRange({ start: endCoord, end: endCoord });
                }
                return;
            }
            if (e.key === 'PageUp' || e.key === 'PageDown') {
                e.preventDefault();
                const delta = e.key === 'PageDown' ? 20 : -20;
                const curEnd = parseCellCoord(e.shiftKey ? (selectionRange?.end || selectedCell) : selectedCell) || { col: 0, row: 1 };
                const nr = Math.max(1, Math.min(rowCount, curEnd.row + delta));
                const nextCoord = resolveMergeAnchor(activeSheet?.cells || {}, `${colToLetter(curEnd.col)}${nr}`);
                if (e.shiftKey) {
                    setSelectionRange({ start: selectedCell, end: nextCoord });
                } else {
                    setSelectedCell(nextCoord);
                    setSelectionRange({ start: nextCoord, end: nextCoord });
                }
                return;
            }
            if (mod && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                if (e.shiftKey) handleRedo();
                else handleUndo();
                return;
            }
            if (mod && e.key.toLowerCase() === 'y') {
                e.preventDefault();
                handleRedo();
                return;
            }
            if (mod && e.key.toLowerCase() === 'c') {
                e.preventDefault();
                handleCopySelection(false);
                return;
            }
            if (mod && e.key.toLowerCase() === 'x') {
                e.preventDefault();
                handleCopySelection(true);
                return;
            }
            if (mod && e.key.toLowerCase() === 'v') {
                e.preventDefault();
                if (e.shiftKey) handlePasteSelection('values');
                else if (e.altKey) handlePasteSelection('formulas');
                else handlePasteSelection('all');
                return;
            }
            if (mod && e.key.toLowerCase() === 'a') {
                e.preventDefault();
                const fullEnd = `${colToLetter(colCount - 1)}${rowCount}`;
                const sp = parseCellCoord(selectedCell);
                const cells = activeSheet?.cells || {};
                const hasAtOrigin = sp && cellHasContent(cells[`${colToLetter(sp.col)}${sp.row}`]);
                if (sp && hasAtOrigin) {
                    let minR = sp.row;
                    let maxR = sp.row;
                    let minC = sp.col;
                    let maxC = sp.col;
                    let expanded = true;
                    while (expanded) {
                        expanded = false;
                        if (minR > 1) {
                            for (let c = minC; c <= maxC; c++) {
                                if (cellHasContent(cells[`${colToLetter(c)}${minR - 1}`])) { minR--; expanded = true; break; }
                            }
                        }
                        if (maxR < rowCount) {
                            for (let c = minC; c <= maxC; c++) {
                                if (cellHasContent(cells[`${colToLetter(c)}${maxR + 1}`])) { maxR++; expanded = true; break; }
                            }
                        }
                        if (minC > 0) {
                            for (let r = minR; r <= maxR; r++) {
                                if (cellHasContent(cells[`${colToLetter(minC - 1)}${r}`])) { minC--; expanded = true; break; }
                            }
                        }
                        if (maxC < colCount - 1) {
                            for (let r = minR; r <= maxR; r++) {
                                if (cellHasContent(cells[`${colToLetter(maxC + 1)}${r}`])) { maxC++; expanded = true; break; }
                            }
                        }
                    }
                    const blockStart = `${colToLetter(minC)}${minR}`;
                    const blockEnd = `${colToLetter(maxC)}${maxR}`;
                    if (
                        (minC > 0 || minR > 1 || maxC < colCount - 1 || maxR < rowCount) &&
                        !(selectionRange?.start === blockStart && selectionRange?.end === blockEnd)
                    ) {
                        setSelectionRange({ start: blockStart, end: blockEnd });
                        return;
                    }
                }
                setSelectionRange({ start: 'A1', end: fullEnd });
                return;
            }
            if (mod && e.key.toLowerCase() === 'd') {
                e.preventDefault();
                handleFillDirection('down');
                return;
            }
            if (mod && e.key.toLowerCase() === 'r') {
                e.preventDefault();
                handleFillDirection('right');
                return;
            }
            if (mod && e.key === '5') {
                e.preventDefault();
                applyCellStyleToSelection({ strike: !activeSheet?.cells?.[selectedCell]?.strike });
                return;
            }
            if (mod && e.shiftKey && e.key.toLowerCase() === 'l') {
                e.preventDefault();
                setAutoFilterActive((v) => !v);
                return;
            }
            if (mod && e.key === ';') {
                e.preventDefault();
                if (canEdit) {
                    const val = e.shiftKey ? new Date().toTimeString().slice(0, 5) : new Date().toISOString().slice(0, 10);
                    commitCellChanges({ [selectedCell]: { val } });
                }
                return;
            }
            if (mod && e.key.toLowerCase() === 'b') {
                e.preventDefault();
                applyCellStyleToSelection({ bold: !activeSheet?.cells?.[selectedCell]?.bold });
                return;
            }
            if (mod && e.key.toLowerCase() === 'i') {
                e.preventDefault();
                applyCellStyleToSelection({ italic: !activeSheet?.cells?.[selectedCell]?.italic });
                return;
            }
            if (mod && e.key.toLowerCase() === 'u') {
                e.preventDefault();
                applyCellStyleToSelection({ underline: !activeSheet?.cells?.[selectedCell]?.underline });
                return;
            }
            if (e.altKey && e.key === '=') {
                e.preventDefault();
                handleAutoSum();
                return;
            }
            if (e.key === 'F2') {
                e.preventDefault();
                startEditingCell(selectedCell, null, 'f2');
                return;
            }
            if (e.key === 'Delete' || e.key === 'Backspace') {
                if (!canEdit) return;
                e.preventDefault();
                const patch = {};
                getPopulatedSelectedCoordsList().forEach((k) => { patch[k] = null; });
                if (Object.keys(patch).length > 0) commitCellChanges(patch);
                return;
            }

            // Arrow navigation & Ctrl+Arrow data-edge jump
            const dirMap = { ArrowDown: [0, 1], ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowLeft: [-1, 0] };
            if (dirMap[e.key]) {
                e.preventDefault();
                const [dCol, dRow] = dirMap[e.key];
                const curEnd = parseCellCoord(e.shiftKey ? (selectionRange?.end || selectedCell) : selectedCell);
                if (!curEnd) return;
                let nextCoord;
                if (mod) {
                    const edge = findEdgeCoord(activeSheet?.cells || {}, curEnd.col, curEnd.row, dCol, dRow, colCount, rowCount);
                    nextCoord = `${colToLetter(edge.col)}${edge.row}`;
                } else {
                    const nc = Math.max(0, Math.min(colCount - 1, curEnd.col + dCol));
                    const nr = Math.max(1, Math.min(rowCount, curEnd.row + dRow));
                    nextCoord = `${colToLetter(nc)}${nr}`;
                }
                if (e.shiftKey) {
                    setSelectionRange({ start: selectedCell, end: nextCoord });
                } else {
                    const resolved = resolveMergeAnchor(activeSheet?.cells || {}, nextCoord);
                    setSelectedCell(resolved);
                    setSelectionRange({ start: resolved, end: resolved });
                    collab.emitCursorMove(activeSheet?.name || 'Sheet1', resolved, null);
                }
                return;
            }

            if (e.key === 'Enter') {
                e.preventDefault();
                moveSelection(e.shiftKey ? 'up' : 'down', null, { preserveSelectionRange: true });
                return;
            }
            if (e.key === 'Tab') {
                e.preventDefault();
                moveSelection(e.shiftKey ? 'left' : 'right', null, { preserveSelectionRange: true });
                return;
            }

            // Type-to-edit on any printable key when grid cell is focused
            if (viewMode === 'normal' && !mod && !e.altKey && e.key.length === 1 && canEdit) {
                e.preventDefault();
                startEditingCell(selectedCell, e.key, 'type');
            }
        };

        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [
        canEdit, saveActiveWorkbook, sheets, activeSheetIndex, commitPendingEditIfAny, updateTab,
        handleEditDraftChange, handleCommitInlineEdit, handleCancelInlineEdit, handleFillSelectionWithCurrentDraft,
        handleRedo, handleUndo, handleCopySelection, handlePasteSelection, handleFillDirection, applyCellStyleToSelection,
        handleHideSelectedRows, handleHideSelectedCols, activeSheet, selectedCell, handleAutoSum, startEditingCell,
        getPopulatedSelectedCoordsList, commitCellChanges, selectionRange?.start, selectionRange?.end, colCount, rowCount,
        collab, moveSelection, internalClipboard, formatPainterStyle, viewMode, handleOpenPrintPreview, handleSetViewMode
    ]);

    // Evaluate conditional formatting for any cell value
    const evaluateCondStyle = useCallback((val) => {
        const rules = activeTab?.condRules || [];
        if (!rules.length || val === undefined || val === null || val === '') return null;
        for (const r of rules) {
            const num = Number(val);
            const target = Number(r.val);
            if (r.condition === 'gt' && !isNaN(num) && num > target) return { bg: r.bg, color: r.color };
            if (r.condition === 'lt' && !isNaN(num) && num < target) return { bg: r.bg, color: r.color };
            if (r.condition === 'eq' && String(val).toLowerCase() === String(r.val).toLowerCase()) return { bg: r.bg, color: r.color };
            if (r.condition === 'neq' && String(val).toLowerCase() !== String(r.val).toLowerCase()) return { bg: r.bg, color: r.color };
            if (r.condition === 'between' && !isNaN(num) && num >= Math.min(target, Number(r.val2)) && num <= Math.max(target, Number(r.val2))) {
                return { bg: r.bg, color: r.color };
            }
            if (r.condition === 'contains' && String(val).toLowerCase().includes(String(r.val).toLowerCase())) {
                return { bg: r.bg, color: r.color };
            }
        }
        return null;
    }, [activeTab?.condRules]);

    // Selection summary stats
    const selectionStats = useMemo(() => {
        const coords = getPopulatedSelectedCoordsList();
        if (!coords.length) return null;
        let count = 0;
        let numCount = 0;
        let sum = 0;
        let min = Infinity;
        let max = -Infinity;
        const cells = activeSheet?.cells || {};
        coords.forEach((k) => {
            const c = cells[k];
            if (!cellHasContent(c)) return;
            count++;
            const n = Number(c.val);
            if (c.val !== '' && !isNaN(n)) {
                numCount++;
                sum += n;
                if (n < min) min = n;
                if (n > max) max = n;
            }
        });
        return {
            count,
            numCount,
            sum,
            avg: numCount > 0 ? sum / numCount : 0,
            min: numCount > 0 ? min : 0,
            max: numCount > 0 ? max : 0
        };
    }, [getPopulatedSelectedCoordsList, activeSheet?.cells]);

    // Find & Replace matches
    const findMatches = useMemo(() => {
        if (!findQuery.trim()) return [];
        const q = matchCase ? findQuery : findQuery.toLowerCase();
        const matches = [];
        Object.entries(activeSheet?.cells || {}).forEach(([k, cell]) => {
            const s = String(cell?.val ?? '');
            const hay = matchCase ? s : s.toLowerCase();
            if (hay.includes(q)) matches.push(k);
        });
        return matches;
    }, [findQuery, matchCase, activeSheet?.cells]);

    // Chart data builder (smart header + label column detection, plus Switch Row/Column transposition)
    const buildChartData = useCallback((rangeStr, seriesCols = [], switchRowCol = false, options = {}) => (
        buildChartDataFromCells(activeSheet?.cells || {}, rangeStr, seriesCols, switchRowCol, options)
    ), [activeSheet?.cells]);

    const activeEditingChart = useMemo(
        () => (activeSheet?.charts || []).find((c) => c.id === editingChartId) || null,
        [activeSheet?.charts, editingChartId]
    );

    const effectiveChartConfig = useMemo(
        () => (activeEditingChart ? buildNormalizedChartConfig(activeEditingChart) : chartConfig),
        [activeEditingChart, buildNormalizedChartConfig, chartConfig]
    );

    const handleUpdateChartById = useCallback((chartId, patch) => {
        if (!canEdit || !chartId || !patch) return;
        updateTab((tab) => {
            const next = cloneSheetsShallow(tab.sheets);
            next[activeSheetIndex].charts = (next[activeSheetIndex].charts || []).map((ch) => {
                if (ch.id !== chartId) return ch;
                const updated = { ...ch, ...patch };
                if (
                    (patch.range !== undefined || patch.switchRowCol !== undefined || patch.useFirstRowAsHeaders !== undefined || patch.useFirstColAsLabels !== undefined) &&
                    patch.seriesCols === undefined
                ) {
                    const rebuilt = buildChartDataFromCells(
                        next[activeSheetIndex].cells || {},
                        updated.range,
                        [],
                        Boolean(updated.switchRowCol),
                        {
                            useFirstRowAsHeaders: updated.useFirstRowAsHeaders ?? 'auto',
                            useFirstColAsLabels: updated.useFirstColAsLabels ?? 'auto'
                        }
                    );
                    updated.seriesCols = rebuilt.seriesKeys;
                }
                return updated;
            });
            return { sheets: next, isDirty: true };
        });
    }, [activeSheetIndex, canEdit, updateTab]);

    const handleCreateChartFromSelection = useCallback(() => {
        if (!canEdit) return;
        const range = selectionRange.start === selectionRange.end ? 'A1:D5' : `${selectionRange.start}:${selectionRange.end}`;
        const built = buildChartData(range, [], Boolean(chartConfig.switchRowCol), {
            useFirstRowAsHeaders: chartConfig.useFirstRowAsHeaders ?? 'auto',
            useFirstColAsLabels: chartConfig.useFirstColAsLabels ?? 'auto'
        });
        const newId = `ch_${Date.now()}`;
        const existingCount = (activeSheet?.charts || []).length;
        const baseCfg = buildNormalizedChartConfig({ ...chartConfig, range, seriesCols: built.seriesKeys });
        const nextChart = {
            ...baseCfg,
            id: newId,
            title: chartConfig.title === 'Lab Metrics Comparison' ? 'Sheet Chart' : (chartConfig.title || 'Sheet Chart'),
            x: 340 + (existingCount % 4) * 24,
            y: 56 + (existingCount % 4) * 24,
            width: 440,
            height: 290
        };
        updateTab((tab) => {
            const next = cloneSheetsShallow(tab.sheets);
            next[activeSheetIndex].charts = [
                ...(next[activeSheetIndex].charts || []),
                nextChart
            ];
            return { sheets: next, isDirty: true };
        });
        setIsNewChartDraft(false);
        setEditingChartId(newId);
        setChartConfig(buildNormalizedChartConfig(nextChart));
        setShowChartBuilder(true);
        toast.success('Inserted embedded chart on active sheet');
    }, [activeSheet?.charts, activeSheetIndex, buildChartData, buildNormalizedChartConfig, canEdit, chartConfig, selectionRange.end, selectionRange.start, updateTab]);

    const handleToggleChartBuilder = useCallback(() => {
        if (showChartBuilder) {
            setShowChartBuilder(false);
            return;
        }
        setIsNewChartDraft(false);
        const existing = activeSheet?.charts || [];
        if (existing.length > 0 && (!editingChartId || !existing.some((c) => c.id === editingChartId))) {
            const latest = existing[existing.length - 1];
            setEditingChartId(latest.id);
            setChartConfig(buildNormalizedChartConfig(latest));
        } else if (!editingChartId && selectionRange?.start && selectionRange?.end && selectionRange.start !== selectionRange.end) {
            const selRange = `${selectionRange.start}:${selectionRange.end}`;
            const rebuilt = buildChartData(selRange, [], false);
            setChartConfig((prev) => ({ ...prev, range: selRange, seriesCols: rebuilt.seriesKeys }));
        }
        setShowChartBuilder(true);
    }, [activeSheet?.charts, buildChartData, buildNormalizedChartConfig, editingChartId, selectionRange?.end, selectionRange?.start, showChartBuilder]);

    // Jump to cell, range, or named range
    const handleJumpToTarget = useCallback((inputStr) => {
        const clean = String(inputStr || '').trim().toUpperCase();
        if (!clean) return;
        const mapped = activeTab?.namedRanges?.[clean] || clean;
        const ref = typeof mapped === 'string' ? mapped : mapped.range;
        if (!ref) return;
        const pure = ref.includes('!') ? ref.split('!').pop() : ref;
        if (pure.includes(':')) {
            const [s, e] = pure.split(':');
            setSelectedCell(s);
            setSelectionRange({ start: s, end: e });
        } else if (parseCellCoord(pure)) {
            setSelectedCell(pure);
            setSelectionRange({ start: pure, end: pure });
        }
    }, [activeTab?.namedRanges]);

    // Context Builder & Action Applier for OfficeIntel AI
    const officeIntelContext = useMemo(() => {
        const cells = activeSheet?.cells || {};
        const structure = analyzeSheetStructure(cells, selectedCell, selectionRange);
        return {
            title: activeTab?.title || 'Workbook',
            sheetNames: (sheets || []).map((s) => s.name),
            activeSheet: activeSheet?.name || 'Sheet1',
            activeSheetName: activeSheet?.name || 'Sheet1',
            activeCell: selectedCell,
            selectedCell,
            selectedRange: selectionRange?.start && selectionRange?.end
                ? `${selectionRange.start}:${selectionRange.end}`
                : selectedCell,
            selectionRange,
            selectedRangeValues: structure.selectedRangeValues,
            headers: structure.headers,
            columns: structure.columns,
            sampleRows: structure.sampleRows,
            usedRange: structure.usedRange,
            activeColumnDataRange: structure.activeColumnDataRange,
            structure,
            freezeRows,
            freezeCols,
            autoFilterActive,
            existingCharts: (activeSheet?.charts || []).map((c) => ({
                id: c.id,
                title: c.title,
                type: c.type,
                range: c.range
            })),
            rowCount,
            colCount
        };
    }, [activeSheet, activeTab?.title, autoFilterActive, colCount, freezeCols, freezeRows, rowCount, selectedCell, selectionRange, sheets]);

    const handleApplyOfficeIntelAction = useCallback((aiPayload) => {
        if (!aiPayload || !canEdit) return false;
        const curTab = tabsRef.current.find((t) => t.id === activeTabIdRef.current);
        if (!curTab) return false;
        const curSheetIdx = Math.min(curTab.activeSheetIndex || 0, (curTab.sheets?.length || 1) - 1);

        const outcome = executeOfficeIntelPlan({
            aiPayload,
            tab: curTab,
            activeSheetIndex: curSheetIdx,
            selectedCell,
            selectionRange,
            rowCount,
            colCount,
            colFilters,
            buildChartConfigFn: buildNormalizedChartConfig
        });

        if (!outcome?.changed) {
            const cells = activeSheet?.cells || {};
            const { patch, appliedRange, focusCell } = buildOfficeIntelSheetPatch(aiPayload, cells, selectedCell);
            if (patch && Object.keys(patch).length > 0) {
                commitCellChanges(patch);
                if (focusCell) {
                    setSelectedCell(focusCell);
                    setSelectionRange(appliedRange || null);
                }
                focusGridContainer();
                return true;
            }
            return false;
        }

        const tabPatch = {
            sheets: outcome.workingSheets,
            activeSheetIndex: outcome.activeSheetIndex,
            undoStack: [...(curTab.undoStack || []).slice(-39), outcome.undoSnapshot],
            redoStack: [],
            isDirty: true,
            isPristineStarter: false
        };
        if (outcome.title !== undefined && outcome.title !== curTab.title) tabPatch.title = outcome.title;
        if (outcome.namedRanges !== undefined) tabPatch.namedRanges = outcome.namedRanges;
        if (outcome.condRules !== undefined) tabPatch.condRules = outcome.condRules;
        if (outcome.freezeRows !== undefined) tabPatch.freezeRows = outcome.freezeRows;
        if (outcome.freezeCols !== undefined) tabPatch.freezeCols = outcome.freezeCols;

        updateTab(tabPatch, curTab.id);

        if (outcome.colFilters !== undefined) setColFilters(outcome.colFilters);
        if (outcome.autoFilterActive !== null && outcome.autoFilterActive !== undefined) {
            setAutoFilterActive(Boolean(outcome.autoFilterActive));
        }

        if (outcome.focusCell) {
            setSelectedCell(outcome.focusCell);
            setSelectionRange(outcome.selectionRange || { start: outcome.focusCell, end: outcome.focusCell });
        }
        if (outcome.createdChartId) {
            const targetSheet = outcome.workingSheets[outcome.activeSheetIndex];
            const created = (targetSheet?.charts || []).find((c) => c.id === outcome.createdChartId);
            setEditingChartId(outcome.createdChartId);
            setIsNewChartDraft(false);
            if (created) setChartConfig(buildNormalizedChartConfig(created));
        }

        if (curTab.docId) {
            collab.queueOps(curTab.docId, [{ type: 'sheets_replace', sheets: outcome.workingSheets }]);
        }

        focusGridContainer();
        return true;
    }, [
        activeSheet?.cells,
        buildNormalizedChartConfig,
        canEdit,
        colCount,
        colFilters,
        collab,
        commitCellChanges,
        focusGridContainer,
        rowCount,
        selectedCell,
        selectionRange,
        updateTab
    ]);

    const handleOpenRevisions = useCallback((createNamed = false) => {
        setShowChartBuilder(false);
        setShowOfficeIntel(false);
        setShowCommentsDrawer(false);
        setRevisionsInitialCreateNamed(Boolean(createNamed));
        setShowRevisions(true);
    }, []);

    const handleCloseRevisions = useCallback(() => {
        setShowRevisions(false);
        setRevisionsInitialCreateNamed(false);
    }, []);

    const handleRestoreVersionSuccess = useCallback((restored) => {
        const content = restored?.snapshot || restored || {};
        if (Array.isArray(content.sheets) && content.sheets.length > 0) {
            commitPendingEditIfAny();
            const nextTabPatch = {
                sheets: content.sheets,
                activeSheetIndex: 0,
                version: Number(restored?.version) || (activeTab?.version || 1) + 1,
                isDirty: false
            };
            if (content.condRules) nextTabPatch.condRules = content.condRules;
            if (content.namedRanges) nextTabPatch.namedRanges = content.namedRanges;
            updateTab(nextTabPatch);
            depGraphRef.current.rebuildWorkbook(content.sheets);
        }
    }, [activeTab?.version, commitPendingEditIfAny, updateTab]);

    const handleMakeVersionCopySuccess = useCallback((newDoc) => {
        if (!newDoc?.id) return;
        const content = typeof newDoc.current_content === 'string'
            ? JSON.parse(newDoc.current_content || '{}')
            : (newDoc.current_content || {});
        openWorkbookInTab({
            docId: newDoc.id,
            title: newDoc.title || 'Workbook Copy',
            version: Number(newDoc.version) || 1,
            permission: 'edit',
            sheets: Array.isArray(content.sheets) && content.sheets.length ? content.sheets : [{ name: 'Sheet1', cells: {} }],
            condRules: content.condRules || [],
            namedRanges: content.namedRanges || {}
        }, { replaceCurrentIfStarter: false });
    }, [openWorkbookInTab]);

    const vh = useOfficeVersionHistory({
        isOpen: showRevisions,
        docId: activeTab?.docId || null,
        docTitle: activeTab?.title || 'Untitled Workbook',
        canEdit,
        shareToken: activeTab?.shareToken || null,
        initialCreateNamed: revisionsInitialCreateNamed,
        refreshSignal: revisionRefreshTick,
        onRestoreSuccess: handleRestoreVersionSuccess,
        onMakeCopySuccess: handleMakeVersionCopySuccess,
        onClose: handleCloseRevisions
    });

    const unresolvedCommentCount = useMemo(() => {
        return collab.comments.filter((c) => !c.parent_id && !c.resolved).length;
    }, [collab.comments]);

    const excelPaletteCommands = useMemo(() => [
        { id: 'save', category: 'File', label: 'Sync Now (Cloud & Offline)', shortcut: 'Ctrl+S', keywords: 'cloud save sync offline', disabled: !canEdit, onRun: () => saveActiveWorkbook() },
        { id: 'rename', category: 'File', label: 'Rename Workbook', keywords: 'title name file', disabled: !canEdit, onRun: () => setOpenRenameSignal((n) => n + 1) },
        { id: 'save-as', category: 'File', label: 'Save As / Save a Copy', shortcut: 'Ctrl+Shift+S', keywords: 'copy duplicate folder download', onRun: () => setShowSaveAsModal(true) },
        { id: 'revisions', category: 'File', label: 'Open Version History Sidebar', keywords: 'version history revisions restore compare', onRun: () => handleOpenRevisions(false) },
        { id: 'export-xlsx', category: 'File', label: 'Download as Excel (.xlsx)', keywords: 'export xlsx download', disabled: !canDownload, onRun: () => handleExportXlsx() },
        { id: 'export-pdf', category: 'File', label: 'Export Workbook to PDF (.pdf)', keywords: 'pdf export download print', disabled: !canDownload, onRun: () => handleExportPdf() },
        { id: 'export-csv', category: 'File', label: 'Download Active Sheet (.csv)', keywords: 'export csv', disabled: !canDownload, onRun: () => handleExportCsv() },
        { id: 'print', category: 'File', label: 'Print Preview & Page Setup', shortcut: 'Ctrl+P', keywords: 'pdf header footer', onRun: () => handleOpenPrintPreview(false) },
        { id: 'print-margins', category: 'View', label: 'Print Margins View (Interactive Margins & Cols)', keywords: 'margins ruler print preview', onRun: () => handleOpenPrintPreview(true) },
        { id: 'view-normal', category: 'View', label: 'Workbook View: Normal', shortcut: 'Ctrl+Alt+1', keywords: 'normal sheet view', onRun: () => handleSetViewMode('normal') },
        { id: 'view-page-layout', category: 'View', label: 'Workbook View: Page Layout (Rulers, Headers & Footers)', shortcut: 'Ctrl+Alt+2', keywords: 'page layout ruler header footer margins', onRun: () => handleSetViewMode('page_layout') },
        { id: 'view-page-break', category: 'View', label: 'Workbook View: Page Break Preview', shortcut: 'Ctrl+Alt+3', keywords: 'page break print area blue lines', onRun: () => handleSetViewMode('page_break') },
        { id: 'header-footer', category: 'Insert', label: 'Customize Headers & Footers', keywords: 'header footer page number logo school', onRun: () => setShowHeaderFooterModal(true) },
        { id: 'freeze-row', category: 'View', label: 'Freeze Row 1 (Header)', keywords: 'freeze panes lock header', onRun: () => updateTab((tab) => { const next = cloneSheetsShallow(tab.sheets); next[activeSheetIndex].freezeRows = 1; next[activeSheetIndex].freezeCols = 0; return { sheets: next, freezeRows: 1, freezeCols: 0, isDirty: true }; }) },
        { id: 'freeze-sel', category: 'View', label: 'Freeze Panes Up To Selection', keywords: 'freeze rows cols', onRun: () => { const p = parseCellCoord(selectedCell); if (!p) return; updateTab((tab) => { const next = cloneSheetsShallow(tab.sheets); const fr = Math.max(0, p.row - 1); const fc = Math.max(0, p.col); next[activeSheetIndex].freezeRows = fr; next[activeSheetIndex].freezeCols = fc; return { sheets: next, freezeRows: fr, freezeCols: fc, isDirty: true }; }); } },
        { id: 'unfreeze', category: 'View', label: 'Unfreeze Panes', keywords: 'freeze reset', onRun: () => updateTab((tab) => { const next = cloneSheetsShallow(tab.sheets); next[activeSheetIndex].freezeRows = 0; next[activeSheetIndex].freezeCols = 0; return { sheets: next, freezeRows: 0, freezeCols: 0, isDirty: true }; }) },
        { id: 'border-all', category: 'Format', label: 'Apply All Borders to Selection', keywords: 'borders outline grid', disabled: !canEdit, onRun: () => handleApplyBorders('all') },
        { id: 'border-outer', category: 'Format', label: 'Apply Outer Borders to Selection', keywords: 'border box', disabled: !canEdit, onRun: () => handleApplyBorders('outer') },
        { id: 'border-none', category: 'Format', label: 'Clear All Borders in Selection', keywords: 'remove border clear', disabled: !canEdit, onRun: () => handleApplyBorders('none') },
        { id: 'merge', category: 'Format', label: 'Merge / Unmerge Cells', keywords: 'combine center', disabled: !canEdit, onRun: () => handleToggleMerge() },
        { id: 'autofilter', category: 'Data', label: 'Toggle Row 1 AutoFilter', shortcut: 'Ctrl+Shift+L', keywords: 'filter dropdown sort', onRun: () => setAutoFilterActive((v) => !v) },
        { id: 'sort-az', category: 'Data', label: 'Sort Active Column A to Z', keywords: 'ascending sort', disabled: !canEdit, onRun: () => handleSortColumn('asc') },
        { id: 'sort-za', category: 'Data', label: 'Sort Active Column Z to A', keywords: 'descending sort', disabled: !canEdit, onRun: () => handleSortColumn('desc') },
        { id: 'data-form', category: 'Data', label: 'Open Data Entry Form (Record View)', keywords: 'form record operator', disabled: !canEdit, onRun: () => setShowDataEntryForm(true) },
        { id: 'find', category: 'Edit', label: 'Find & Replace', shortcut: 'Ctrl+F', keywords: 'search replace', onRun: () => setShowFindReplace(true) },
        { id: 'ribbon', category: 'View', label: ribbonMode === 'classic' ? 'Switch to Simplified Ribbon' : 'Switch to Classic Grouped Ribbon', keywords: 'toolbar density layout', onRun: () => handleToggleRibbonMode() },
        { id: 'autosum', category: 'Formula', label: 'AutoSum Active Range', shortcut: 'Alt+=', keywords: 'sum formula total', disabled: !canEdit, onRun: () => handleAutoSum() },
        { id: 'chart', category: 'Insert', label: 'Open Chart Builder & Inspector', keywords: 'bar line pie chart', onRun: () => handleToggleChartBuilder() },
        { id: 'comments', category: 'Review', label: 'Toggle Cell Comments Drawer', shortcut: 'Ctrl+Alt+M', keywords: 'notes review', onRun: () => setShowCommentsDrawer((v) => !v) }
    ], [
        canEdit, canDownload, saveActiveWorkbook, handleOpenRevisions, handleExportXlsx, handleExportPdf, handleExportCsv,
        handleOpenPrintPreview, handleSetViewMode, updateTab,
        activeSheetIndex, selectedCell, handleApplyBorders, handleToggleMerge, handleSortColumn,
        ribbonMode, handleToggleRibbonMode, handleAutoSum, handleToggleChartBuilder
    ]);

    // Restricted Share Login CTA screen
    if (authRequiredPrompt && !isAuthenticated) {
        return (
            <div className={`min-h-screen flex items-center justify-center p-6 ${isDark ? 'bg-slate-950 text-white' : 'bg-slate-50 text-slate-900'}`}>
                <div className={`max-w-md w-full rounded-2xl border p-6 text-center space-y-4 shadow-xl ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                    <div className="w-12 h-12 rounded-2xl bg-sky-500/15 text-sky-500 mx-auto flex items-center justify-center">
                        <Lock size={22} />
                    </div>
                    <h1 className="text-lg font-bold">Institution Sign-In Required</h1>
                    <p className="text-xs opacity-75">
                        This spreadsheet link is scoped to members of the organization. Sign in to view or collaborate, or ask the owner to enable &ldquo;Anyone with the link&rdquo;.
                    </p>
                    <button
                        type="button"
                        onClick={() => router.push('/login')}
                        className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center justify-center gap-2"
                    >
                        <LogIn size={16} /> Sign In to Open Workbook
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div
            onClick={() => {
                setContextMenu(null);
                setValidationDropdown(null);
            }}
            className={`${isFullscreen ? 'fixed inset-0 z-[90]' : 'h-[100dvh] w-full'} flex flex-col overflow-hidden ${
                isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'
            }`}
        >
            {/* Hidden file input for File -> Open Local File */}
            <input
                ref={localFileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleNativeFileUpload(f);
                    e.target.value = '';
                }}
            />

            {/* 1. VERY TOP: Multi-Workbook Tab Bar + Docked 4-Square Suite Launcher */}
            <OfficeTabBar
                tabs={tabs}
                activeTabId={activeTabId}
                appType="excel"
                className="sticky top-0 z-[70]"
                leadingSlot={
                    <button
                        type="button"
                        onClick={() => window.dispatchEvent(new CustomEvent('open-office-suite-launchpad'))}
                        aria-label="Open Office Suite Hub"
                        title="Switch Office App / Launchpad"
                        className={`p-1.5 rounded-lg border transition flex items-center justify-center ${
                            isDark ? 'bg-slate-900 border-slate-700 text-emerald-400 hover:border-emerald-500' : 'bg-white border-slate-200 text-emerald-600 hover:border-emerald-500'
                        }`}
                    >
                        <LayoutGrid size={15} />
                    </button>
                }
                trailingSlot={
                    <OfficeOpenImportMenu
                        currentApp="excel"
                        accept=".xlsx,.xls,.csv"
                        onFileSelected={handleNativeFileUpload}
                        onOpenOfficeDoc={handleOpenOfficeDoc}
                        iconOnly
                        align="right"
                    />
                }
                onSelectTab={(id) => {
                    commitPendingEditIfAny();
                    setEditingChartId(null);
                    setActiveTabId(id);
                }}
                onAddTab={() => {
                    commitPendingEditIfAny();
                    setEditingChartId(null);
                    openWorkbookInTab({
                        title: `Untitled Workbook ${tabs.length + 1}`,
                        sheets: [{ name: 'Sheet1', cells: {} }]
                    }, { replaceCurrentIfStarter: false });
                }}
                onCloseTab={(id) => {
                    commitPendingEditIfAny();
                    setTabs((prev) => {
                        if (prev.length <= 1) {
                            const fresh = createWorkbookTabRecord({ title: 'Untitled Workbook', isPristineStarter: true });
                            setActiveTabId(fresh.id);
                            return [fresh];
                        }
                        const filtered = prev.filter((t) => t.id !== id);
                        if (id === activeTabIdRef.current) {
                            setActiveTabId(filtered[0].id);
                        }
                        return filtered;
                    });
                }}
            />

            {/* 2. Workbook Header Bar */}
            <WorkbookHeaderBar
                isDark={isDark}
                onToggleTheme={() => setTheme(isDark ? 'light' : 'dark')}
                title={activeTab?.title || 'Untitled Spreadsheet'}
                onTitleChange={(nextTitle) => updateTab({ title: nextTitle })}
                onCommitRename={handleCommitRename}
                canEdit={canEdit}
                canDownload={canDownload}
                permission={activeTab?.permission || 'edit'}
                shareToken={activeTab?.shareToken}
                isDriveFile={Boolean(activeTab?.isDriveFile)}
                mediaDocId={activeTab?.mediaDocId || null}
                isDirty={Boolean(activeTab?.isDirty)}
                lastSavedAt={lastSavedAt}
                offlineSavedLocal={offlineSavedLocal}
                openRenameSignal={openRenameSignal}
                onOpenSaveAs={() => setShowSaveAsModal(true)}
                onOpenCommandPalette={() => setShowCommandPalette(true)}
                saving={saving}
                syncStatus={collab.syncStatus}
                isOnline={collab.isOnline}
                onRetrySync={() => {
                    lastFailedSaveSigRef.current = '';
                    collab.retrySync();
                    saveActiveWorkbook({ silent: false });
                }}
                offlineDraftInfo={collab.offlineDraftInfo}
                onRestoreOfflineDraft={() => {
                    if (collab.offlineDraftInfo?.ops?.length) {
                        applyRemoteOpsToTab(collab.offlineDraftInfo.ops);
                        collab.clearOfflineDraft(activeTab?.docId);
                        toast.success('Recovered offline draft edits');
                    }
                }}
                onDismissOfflineDraft={() => collab.clearOfflineDraft(activeTab?.docId)}
                onMakeCopy={handleMakeCopy}
                remoteCollaborators={collab.remoteCollaborators}
                followingSocketId={collab.followingSocketId}
                onToggleFollow={(p) => {
                    const next = collab.followingSocketId === p.socketId ? null : p.socketId;
                    collab.setFollowingSocketId(next);
                    if (next) navigateToSheetAndCell(p.sheetName, p.selectedCell);
                }}
                unresolvedCommentCount={unresolvedCommentCount}
                showCommentsDrawer={showCommentsDrawer}
                onToggleComments={() => setShowCommentsDrawer((v) => !v)}
                hasDocId={Boolean(activeTab?.docId)}
                isAuthenticated={isAuthenticated}
                onOpenRevisions={() => {
                    if (showRevisions) handleCloseRevisions();
                    else handleOpenRevisions(false);
                }}
                onOpenSchoolData={() => setShowSchoolData(true)}
                onOpenShare={() => setShowShareModal(true)}
                onToggleOfficeIntel={() => {
                    setShowRevisions(false);
                    setOfficeIntelMode('quick');
                    setShowOfficeIntel((v) => !v);
                }}
                showChartBuilder={showChartBuilder}
                onToggleChartBuilder={() => {
                    setShowRevisions(false);
                    handleToggleChartBuilder();
                }}
                onSave={saveActiveWorkbook}
                onExportXlsx={handleExportXlsx}
                onExportCsv={handleExportCsv}
                onOpenPrintPreview={() => handleOpenPrintPreview(false)}
                onCaptureSheetScreenshot={handleCaptureSheetScreenshot}
                screenshotBusy={screenshotBusy}
            />

            {/* 3. Full WAI-ARIA Menu Bar (100% Parity) */}
            <EditorMenuBar
                isDark={isDark}
                canEdit={canEdit}
                canDownload={canDownload}
                hasDocId={Boolean(activeTab?.docId)}
                isAuthenticated={isAuthenticated}
                isDriveFile={Boolean(activeTab?.isDriveFile)}
                showGridlines={showGridlines}
                showFormulaBar={showFormulaBar}
                showHeaderFooterGuides={showHeaderFooterGuides}
                highlightFormulas={highlightFormulas}
                autoFilterActive={autoFilterActive}
                isFullscreen={isFullscreen}
                densityMode={densityMode}
                ribbonMode={ribbonMode}
                zoomLevel={activeTab?.zoomLevel || 100}
                freezeRows={freezeRows}
                freezeCols={freezeCols}
                viewMode={viewMode}
                showRulers={showRulers}
                showPageBreaksOverlay={showNormalPageBreaks}
                activeCellData={activeSheet?.cells?.[selectedCell]}
                formatPainterActive={Boolean(formatPainterStyle)}
                onNewBlankWorkbook={() => {
                    commitPendingEditIfAny();
                    openWorkbookInTab({ title: `Untitled Workbook ${tabs.length + 1}` }, { replaceCurrentIfStarter: false });
                }}
                onOpenWelcomeHub={() => setShowWelcomeHub(true)}
                onTriggerLocalUpload={() => localFileInputRef.current?.click()}
                onOpenMediaFiles={() => setShowCloudOpenModal(true)}
                onOpenGoogleDrive={() => setShowCloudOpenModal(true)}
                onRename={() => setOpenRenameSignal((n) => n + 1)}
                onSaveAs={() => setShowSaveAsModal(true)}
                onMakeCopy={handleMakeCopy}
                onOpenRevisions={() => handleOpenRevisions(false)}
                onSaveNamedVersion={() => handleOpenRevisions(true)}
                onOpenPrintPreview={() => handleOpenPrintPreview(false)}
                onOpenPrintMarginsView={() => handleOpenPrintPreview(true)}
                onOpenHeaderFooter={() => setShowHeaderFooterModal(true)}
                onSetViewMode={handleSetViewMode}
                onToggleRulers={() => handleUpdatePrintSettings({ showRulers: !showRulers })}
                onTogglePageBreaksOverlay={() => setShowNormalPageBreaks((v) => !v)}
                onExportXlsx={handleExportXlsx}
                onExportCsv={handleExportCsv}
                onOpenShare={() => setShowShareModal(true)}
                onCloseActiveTab={() => {
                    if (tabs.length <= 1) return;
                    setTabs((prev) => prev.filter((t) => t.id !== activeTabId));
                    setActiveTabId(tabs.find((t) => t.id !== activeTabId)?.id);
                }}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onCut={() => handleCopySelection(true)}
                onCopy={() => handleCopySelection(false)}
                onPaste={() => handlePasteSelection('all')}
                onPasteSpecial={handlePasteSelection}
                onFillDown={() => {
                    const p = parseCellCoord(selectionRange?.start || selectedCell);
                    const e = parseCellCoord(selectionRange?.end || selectedCell);
                    if (!p || !e) return;
                    const patch = {};
                    const minR = Math.min(p.row, e.row);
                    const maxR = Math.max(p.row, e.row);
                    for (let c = Math.min(p.col, e.col); c <= Math.max(p.col, e.col); c++) {
                        const src = activeSheet?.cells?.[`${colToLetter(c)}${minR}`];
                        for (let r = minR + 1; r <= maxR; r++) {
                            if (src) patch[`${colToLetter(c)}${r}`] = { ...src };
                        }
                    }
                    commitCellChanges(patch);
                }}
                onFillRight={() => {
                    const p = parseCellCoord(selectionRange?.start || selectedCell);
                    const e = parseCellCoord(selectionRange?.end || selectedCell);
                    if (!p || !e) return;
                    const patch = {};
                    const minC = Math.min(p.col, e.col);
                    const maxC = Math.max(p.col, e.col);
                    for (let r = Math.min(p.row, e.row); r <= Math.max(p.row, e.row); r++) {
                        const src = activeSheet?.cells?.[`${colToLetter(minC)}${r}`];
                        for (let c = minC + 1; c <= maxC; c++) {
                            if (src) patch[`${colToLetter(c)}${r}`] = { ...src };
                        }
                    }
                    commitCellChanges(patch);
                }}
                onOpenFindReplace={() => setShowFindReplace(true)}
                onFocusNameBox={() => nameBoxInputRef.current?.focus()}
                onSelectAll={() => setSelectionRange({ start: 'A1', end: `${colToLetter(colCount - 1)}${rowCount}` })}
                onClearSelection={() => {
                    const patch = {};
                    getPopulatedSelectedCoordsList().forEach((k) => { patch[k] = null; });
                    if (Object.keys(patch).length > 0) commitCellChanges(patch);
                }}
                onToggleSelectionCheckbox={() => applyCellStyleToSelection({ type: 'checkbox', val: false })}
                onToggleGridlines={() => setShowGridlines((v) => !v)}
                onToggleFormulaBar={() => setShowFormulaBar((v) => !v)}
                onToggleHeaderFooterGuides={() => setShowHeaderFooterGuides((v) => !v)}
                onToggleHighlightFormulas={() => setHighlightFormulas((v) => !v)}
                onToggleAutoFilter={() => setAutoFilterActive((v) => !v)}
                onSetZoom={(z) => updateTab({ zoomLevel: z })}
                onSetDensityMode={setDensityMode}
                onToggleRibbonMode={handleToggleRibbonMode}
                onSetFreeze={(r, c) => updateTab((tab) => {
                    const next = cloneSheetsShallow(tab.sheets);
                    next[activeSheetIndex].freezeRows = r;
                    next[activeSheetIndex].freezeCols = c;
                    return { sheets: next, freezeRows: r, freezeCols: c, isDirty: true };
                })}
                onFreezeToSelection={() => {
                    const p = parseCellCoord(selectedCell);
                    if (!p) return;
                    const fr = Math.max(0, p.row - 1);
                    const fc = Math.max(0, p.col);
                    updateTab((tab) => {
                        const next = cloneSheetsShallow(tab.sheets);
                        next[activeSheetIndex].freezeRows = fr;
                        next[activeSheetIndex].freezeCols = fc;
                        return { sheets: next, freezeRows: fr, freezeCols: fc, isDirty: true };
                    });
                }}
                onToggleFullscreen={() => setIsFullscreen((v) => !v)}
                onToggleTheme={() => setTheme(isDark ? 'light' : 'dark')}
                onInsertRow={handleInsertRowAt}
                onInsertCol={handleInsertColAt}
                onAppendColumns={(cnt) => updateTab({ colCount: Math.min(200, colCount + cnt) })}
                onAppendRows={(cnt) => updateTab({ rowCount: Math.min(5000, rowCount + cnt) })}
                onAddSheet={() => updateTab((tab) => {
                    const next = [...cloneSheetsShallow(tab.sheets), { name: `Sheet${tab.sheets.length + 1}`, cells: {} }];
                    return { sheets: next, activeSheetIndex: next.length - 1, isDirty: true };
                })}
                onOpenHyperlinkModal={() => setHyperlinkModal({
                    isOpen: true,
                    coord: selectedCell,
                    initialText: String(activeSheet?.cells?.[selectedCell]?.val || ''),
                    initialUrl: activeSheet?.cells?.[selectedCell]?.hyperlink || 'https://'
                })}
                onOpenImageModal={() => setImageModal({ isOpen: true, coord: selectedCell })}
                onAddCommentAtCell={() => setShowCommentsDrawer(true)}
                onCreateChartFromSelection={handleCreateChartFromSelection}
                onInsertStamp={(kind) => {
                    const val = kind === 'date' ? new Date().toISOString().slice(0, 10) : new Date().toTimeString().slice(0, 5);
                    commitCellChanges({ [selectedCell]: { val } });
                }}
                onAutoSum={handleAutoSum}
                onOpenShortcutsModal={() => setShowShortcuts(true)}
                onApplyCellStyle={applyCellStyleToSelection}
                onApplyPreset={(preset) => {
                    const map = {
                        header: { bold: true, bg: '#0f172a', color: '#ffffff' },
                        accent: { bold: true, bg: '#e0e7ff', color: '#312e81' },
                        good: { bold: true, bg: '#dcfce7', color: '#166534' },
                        warn: { bold: true, bg: '#fef3c7', color: '#92400e' },
                        reset: { bold: false, italic: false, underline: false, strike: false, bg: undefined, color: undefined }
                    };
                    if (map[preset]) applyCellStyleToSelection(map[preset]);
                }}
                onApplyBorders={handleApplyBorders}
                onAdjustDecimals={(delta) => {
                    const cur = Number(activeSheet?.cells?.[selectedCell]?.decimals ?? 2);
                    applyCellStyleToSelection({ numFormat: 'number', decimals: Math.max(0, Math.min(8, cur + delta)) });
                }}
                onToggleMerge={handleToggleMerge}
                onToggleFormatPainter={() => {
                    if (formatPainterStyle) setFormatPainterStyle(null);
                    else setFormatPainterStyle(extractCellFormat(activeSheet?.cells?.[selectedCell] || {}));
                }}
                onClearFormatting={() => applyCellStyleToSelection({
                    bold: false, italic: false, underline: false, strike: false, bg: undefined, color: undefined,
                    borderAll: false, borderOuter: false, borderBottom: false, borderThickBottom: false, borders: undefined, numFormat: 'general'
                })}
                onOpenCondFormatModal={() => setShowCondFormat(true)}
                onOpenValidationModal={() => { setValidationTarget(selectedCell); setShowValidationModal(true); }}
                onSortColumn={handleSortColumn}
                onOpenNamedRangesModal={() => setShowNamedRanges(true)}
                onOpenRemoveDuplicatesModal={() => setShowRemoveDuplicates(true)}
                onTrimWhitespace={handleTrimWhitespace}
                onOpenSplitTextModal={() => setShowSplitText(true)}
                onOpenDataEntryForm={() => setShowDataEntryForm(true)}
                onHideActiveRow={() => handleHideSelectedRows()}
                onHideActiveCol={() => handleHideSelectedCols()}
                onUnhideAllRowsCols={() => updateTab((tab) => {
                    const next = cloneSheetsShallow(tab.sheets);
                    next[activeSheetIndex].hiddenRows = [];
                    next[activeSheetIndex].hiddenCols = [];
                    return { sheets: next, isDirty: true };
                })}
                onOpenSchoolDataModal={() => setShowSchoolData(true)}
                onRecalculateAll={() => {
                    depGraphRef.current.rebuildWorkbook(sheets);
                    toast.success('Recalculated workbook');
                }}
                onToggleOfficeIntel={() => {
                    setOfficeIntelMode('quick');
                    setShowOfficeIntel((v) => !v);
                }}
                onToggleOfficeIntelSidebar={() => {
                    setOfficeIntelMode('chat');
                    setShowOfficeIntel((v) => !v);
                }}
                onToggleChartBuilder={handleToggleChartBuilder}
                onToggleCommentsDrawer={() => setShowCommentsDrawer((v) => !v)}
                onOpenCommandPalette={() => setShowCommandPalette(true)}
            />

            {/* 4. Symmetrical Minimal Icon-Only Ribbon (Never Overflows Horizontally) */}
            <MinimalIconRibbon
                isDark={isDark}
                canEdit={canEdit}
                activeCellData={activeSheet?.cells?.[selectedCell]}
                canUndo={Boolean(activeTab?.undoStack?.length)}
                canRedo={Boolean(activeTab?.redoStack?.length)}
                formatPainterActive={Boolean(formatPainterStyle)}
                showGridlines={showGridlines}
                autoFilterActive={autoFilterActive}
                activeFilterCount={Object.keys(colFilters).length}
                onClearAllFilters={() => setColFilters({})}
                freezeRows={freezeRows}
                freezeCols={freezeCols}
                hasDocId={Boolean(activeTab?.docId)}
                ribbonMode={ribbonMode}
                onToggleRibbonMode={handleToggleRibbonMode}
                viewMode={viewMode}
                showRulers={showRulers}
                onSetViewMode={handleSetViewMode}
                onToggleRulers={() => handleUpdatePrintSettings({ showRulers: !showRulers })}
                onOpenPrintMargins={() => handleOpenPrintPreview(true)}
                onOpenHeaderFooter={() => setShowHeaderFooterModal(true)}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onToggleFormatPainter={() => {
                    if (formatPainterStyle) setFormatPainterStyle(null);
                    else setFormatPainterStyle(extractCellFormat(activeSheet?.cells?.[selectedCell] || {}));
                }}
                onClearFormatting={() => applyCellStyleToSelection({
                    bold: false, italic: false, underline: false, strike: false, bg: undefined, color: undefined,
                    borderAll: false, borderOuter: false, borderBottom: false, borderThickBottom: false, borders: undefined, numFormat: 'general'
                })}
                onApplyCellStyle={applyCellStyleToSelection}
                onApplyPreset={(preset) => {
                    const map = {
                        header: { bold: true, bg: '#0f172a', color: '#ffffff' },
                        accent: { bold: true, bg: '#e0e7ff', color: '#312e81' },
                        good: { bold: true, bg: '#dcfce7', color: '#166534' },
                        warn: { bold: true, bg: '#fef3c7', color: '#92400e' },
                        reset: { bold: false, bg: undefined, color: undefined }
                    };
                    if (map[preset]) applyCellStyleToSelection(map[preset]);
                }}
                onApplyBorders={handleApplyBorders}
                onToggleMerge={handleToggleMerge}
                onAdjustDecimals={(d) => {
                    const cur = Number(activeSheet?.cells?.[selectedCell]?.decimals ?? 2);
                    applyCellStyleToSelection({ numFormat: 'number', decimals: Math.max(0, Math.min(8, cur + d)) });
                }}
                onSetFreeze={(r, c) => updateTab((tab) => {
                    const next = cloneSheetsShallow(tab.sheets);
                    next[activeSheetIndex].freezeRows = r;
                    next[activeSheetIndex].freezeCols = c;
                    return { sheets: next, freezeRows: r, freezeCols: c, isDirty: true };
                })}
                onFreezeToSelection={() => {
                    const p = parseCellCoord(selectedCell);
                    if (!p) return;
                    updateTab((tab) => {
                        const next = cloneSheetsShallow(tab.sheets);
                        next[activeSheetIndex].freezeRows = Math.max(0, p.row - 1);
                        next[activeSheetIndex].freezeCols = Math.max(0, p.col);
                        return { sheets: next, freezeRows: Math.max(0, p.row - 1), freezeCols: Math.max(0, p.col), isDirty: true };
                    });
                }}
                onToggleGridlines={() => setShowGridlines((v) => !v)}
                onToggleAutoFilter={() => setAutoFilterActive((v) => !v)}
                onSortColumn={handleSortColumn}
                onAutoSum={handleAutoSum}
                onCreateChartFromSelection={handleCreateChartFromSelection}
                onOpenHyperlinkModal={() => setHyperlinkModal({
                    isOpen: true,
                    coord: selectedCell,
                    initialText: String(activeSheet?.cells?.[selectedCell]?.val || ''),
                    initialUrl: activeSheet?.cells?.[selectedCell]?.hyperlink || 'https://'
                })}
                onOpenImageModal={() => setImageModal({ isOpen: true, coord: selectedCell })}
                onAddCommentAtCell={() => setShowCommentsDrawer(true)}
                onOpenCondFormatModal={() => setShowCondFormat(true)}
                onOpenValidationModal={() => { setValidationTarget(selectedCell); setShowValidationModal(true); }}
            />

            {/* 5. Formula Bar */}
            {showFormulaBar && (
                <FormulaBar
                    isDark={isDark}
                    canEdit={canEdit}
                    selectedCell={selectedCell}
                    namedRanges={activeTab?.namedRanges}
                    formulaInput={formulaInput}
                    isEditingCell={Boolean(editingCell)}
                    activeAutoFilter={Object.keys(colFilters).length > 0}
                    nameBoxInputRef={nameBoxInputRef}
                    formulaInputRef={formulaInputRef}
                    onFocusFormula={() => {
                        if (!canEdit) return;
                        setIsFormulaBarFocused(true);
                        focusSourceRef.current = 'formulabar';
                        editModeKindRef.current = 'f2';
                        if (!liveEditRef.current.isEditing) {
                            const cur = activeSheet?.cells?.[selectedCell];
                            const init = cur?.formula ? String(cur.formula) : String(cur?.val ?? '');
                            const val = formulaInput || init;
                            setEditingSheetIndex(activeSheetIndex);
                            liveEditRef.current = {
                                coord: selectedCell,
                                sheetIndex: activeSheetIndex,
                                value: val,
                                isEditing: true,
                                initialValue: init
                            };
                            editCaretPosRef.current = val.length;
                            setEditCaretPos(val.length);
                        }
                    }}
                    onBlurFormula={() => {
                        setIsFormulaBarFocused(false);
                    }}
                    onFormulaInputChange={(val, caretPos = null) => {
                        const targetCoord = liveEditRef.current.isEditing ? liveEditRef.current.coord : selectedCell;
                        const targetSheetIdx = liveEditRef.current.isEditing ? liveEditRef.current.sheetIndex : activeSheetIndex;
                        liveEditRef.current.coord = targetCoord;
                        liveEditRef.current.sheetIndex = targetSheetIdx;
                        liveEditRef.current.value = val;
                        liveEditRef.current.isEditing = true;
                        formulaPointSpanRef.current = null;
                        formulaDragAnchorRef.current = null;
                        formulaPointEndRef.current = null;
                        const nextPos = typeof caretPos === 'number' ? caretPos : String(val || '').length;
                        editCaretPosRef.current = nextPos;
                        formulaArrowPointEnabledRef.current = isExpectingFormulaRef(val, nextPos);
                        setEditCaretPos(nextPos);
                        setFormulaInput(val);
                        if (editingCell === targetCoord) setLiveEditValue(val);
                    }}
                    onFormulaCaretChange={(pos) => {
                        if (typeof pos !== 'number') return;
                        editCaretPosRef.current = pos;
                        setEditCaretPos(pos);
                        const span = formulaPointSpanRef.current;
                        if (span && pos >= span.start && pos <= span.end) return;
                        formulaArrowPointEnabledRef.current = isExpectingFormulaRef(liveEditRef.current.value, pos);
                    }}
                    onFormulaKeyDown={handleFormulaPointArrowKey}
                    onCommitFormula={(dir) => {
                        const originCoord = formulaPointOriginRef.current?.coord || liveEditRef.current.coord || selectedCell;
                        setIsFormulaBarFocused(false);
                        commitPendingEditIfAny();
                        if (dir) moveSelection(dir, originCoord);
                        focusGridContainer();
                    }}
                    onCancelFormula={handleCancelInlineEdit}
                    onJumpToTarget={handleJumpToTarget}
                    onAutoSum={handleAutoSum}
                    onToggleOfficeIntel={() => {
                        setOfficeIntelMode('quick');
                        setShowOfficeIntel((v) => !v);
                    }}
                />
            )}

            {/* Formula Point-and-Click Cross-Sheet Banner */}
            {formulaPointSheetNotice && (
                <div className={`px-3 py-1 border-b text-[11px] flex items-center justify-between gap-2 z-20 ${
                    isDark ? 'bg-emerald-950/80 border-emerald-800/70 text-emerald-200' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}>
                    <span className="font-medium">{formulaPointSheetNotice}</span>
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => handleCommitInlineEdit(null)}
                            className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[10px]"
                        >
                            Apply (Enter)
                        </button>
                        <button
                            type="button"
                            onClick={handleCancelInlineEdit}
                            className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                                isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 bg-white hover:bg-slate-100'
                            }`}
                        >
                            Cancel (Esc)
                        </button>
                    </div>
                </div>
            )}

            {/* Header / Footer Optional Band */}
            {showHeaderFooterGuides && viewMode === 'normal' && (() => {
                const guideBands = resolvePageHeaderFooterBands(effectiveHeaderFooter, 1, 1, {
                    title: activeTab?.title || 'Workbook',
                    sheetName: activeSheet?.name || 'Sheet1',
                    schoolName: schoolContext?.school?.name || schoolContext?.school?.code || 'LabSuite',
                    authorName: [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Instructor'
                });
                return (
                    <button
                        type="button"
                        onClick={() => setShowHeaderFooterModal(true)}
                        title="Click to customize Workbook / Sheet Headers & Footers"
                        className={`w-full px-3 py-1 border-b text-[11px] flex items-center justify-between gap-3 text-left transition ${
                            isDark ? 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-900' : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200/70'
                        }`}
                    >
                        <span className="flex-1 truncate">{guideBands.header.left || `Header: ${activeTab?.title || 'Workbook'}`}</span>
                        <span className="flex-1 text-center font-semibold truncate">{guideBands.header.center || `Worksheet: ${activeSheet?.name || 'Sheet1'}`}</span>
                        <span className="flex-1 text-right truncate opacity-80">{guideBands.header.right || new Date().toLocaleDateString()}</span>
                    </button>
                );
            })()}

            {/* 6. MAIN CANVAS: Virtualized Spreadsheet Grid (or Page Layout / Page Break / Version Preview) + Drawers */}
            <div className="flex-1 flex min-h-0 overflow-hidden relative z-10">
                {showRevisions && activeTab?.docId && vh.detailData ? (
                    <OfficeVersionPreviewCanvas
                        isDark={isDark}
                        canEdit={canEdit}
                        isAuthenticated={isAuthenticated}
                        liveSheets={sheets}
                        vh={vh}
                        onExit={handleCloseRevisions}
                    />
                ) : viewMode === 'page_layout' ? (
                    <SheetPageLayoutView
                        isDark={isDark}
                        canEdit={canEdit}
                        activeSheet={activeSheet}
                        title={activeTab?.title || 'Workbook'}
                        printSettings={activePrintSettings}
                        headerFooter={effectiveHeaderFooter}
                        zoomLevel={activeTab?.zoomLevel || 100}
                        showRulers={showRulers}
                        onToggleRulers={() => handleUpdatePrintSettings({ showRulers: !showRulers })}
                        selectedCell={selectedCell}
                        schoolContext={schoolContext}
                        user={user}
                        onSelectCell={(coord) => {
                            setSelectedCell(coord);
                            setSelectionRange({ start: coord, end: coord });
                        }}
                        onCommitCellChanges={commitCellChanges}
                        onUpdatePrintSettings={handleUpdatePrintSettings}
                        onChangeHeaderFooter={(nextHf) => handleApplyHeaderFooter(nextHf)}
                        onOpenHeaderFooterModal={() => setShowHeaderFooterModal(true)}
                        onOpenPrintPreview={() => handleOpenPrintPreview(false)}
                        onExitToNormal={() => handleSetViewMode('normal')}
                        onInspectChart={(chart) => {
                            handleSetViewMode('normal');
                            setIsNewChartDraft(false);
                            setEditingChartId(chart.id);
                            setChartConfig(buildNormalizedChartConfig(chart));
                            setShowChartBuilder(true);
                        }}
                    />
                ) : viewMode === 'page_break' ? (
                    <SheetPageBreakView
                        isDark={isDark}
                        canEdit={canEdit}
                        activeSheet={activeSheet}
                        printSettings={activePrintSettings}
                        zoomLevel={activeTab?.zoomLevel || 100}
                        selectedCell={selectedCell}
                        selectionRange={selectionRange}
                        onSelectCell={(coord) => {
                            setSelectedCell(coord);
                            setSelectionRange({ start: coord, end: coord });
                        }}
                        onUpdatePageBreaks={(nextBreaks) => {
                            if (!canEdit) return;
                            updateTab((tab) => {
                                const next = cloneSheetsShallow(tab.sheets);
                                if (next[activeSheetIndex]) {
                                    next[activeSheetIndex].pageBreaks = nextBreaks;
                                }
                                return { sheets: next, isDirty: true };
                            });
                        }}
                        onUpdatePrintSettings={handleUpdatePrintSettings}
                        onOpenPrintPreview={() => handleOpenPrintPreview(false)}
                        onExitToNormal={() => handleSetViewMode('normal')}
                    />
                ) : (
                <SpreadsheetGrid
                    containerRef={gridContainerRef}
                    isDark={isDark}
                    canEdit={canEdit}
                    activeSheet={activeSheet}
                    rowCount={rowCount}
                    colCount={colCount}
                    freezeRows={freezeRows}
                    freezeCols={freezeCols}
                    densityMode={densityMode}
                    zoomLevel={activeTab?.zoomLevel || 100}
                    showGridlines={showGridlines}
                    showPageBreaksOverlay={showNormalPageBreaks && viewMode === 'normal'}
                    pageBreakLines={normalPageBreakLines}
                    highlightFormulas={highlightFormulas}
                    autoFilterActive={autoFilterActive}
                    colFilters={colFilters}
                    hiddenRows={activeSheet?.hiddenRows || []}
                    hiddenCols={activeSheet?.hiddenCols || []}
                    selectedCell={selectedCell}
                    selectionRange={selectionRange}
                    editingCell={editingCell && editingSheetIndex === activeSheetIndex ? editingCell : null}
                    liveEditValue={liveEditValue}
                    editCaretPos={editCaretPos}
                    isFormulaBarFocused={isFormulaBarFocused}
                    inlineSugIdx={inlineSugIdx}
                    clipboardRange={internalClipboard ? {
                        sheetName: internalClipboard.sheetName,
                        startCol: internalClipboard.originCol,
                        startRow: internalClipboard.originRow,
                        endCol: internalClipboard.endCol ?? internalClipboard.originCol,
                        endRow: internalClipboard.endRow ?? internalClipboard.originRow,
                        isCut: Boolean(internalClipboard.isCut)
                    } : null}
                    fillPreviewRange={fillPreviewRange}
                    fillPreviewMap={fillPreviewMap}
                    fillDragLastVal={fillDragLastVal}
                    findMatches={findMatches}
                    activeMatchIdx={activeMatchIdx}
                    highlightedRefs={highlightedRefs}
                    remoteCursorsMap={collab.activeSheetRemoteCursors}
                    editingLocksMap={collab.editingLocks}
                    commentCountsMap={collab.activeSheetCommentCounts}
                    condRules={activeTab?.condRules || []}
                    colWidths={activeSheet?.colWidths || {}}
                    rowHeights={activeSheet?.rowHeights || {}}
                    validationRules={activeSheet?.validation || {}}
                    cellInputRef={cellInputRef}
                    evaluateCondStyle={evaluateCondStyle}
                    onMouseDownCell={handleMouseDownCell}
                    onMouseEnterCell={handleMouseEnterCell}
                    onDoubleClickCell={handleDoubleClickCell}
                    onContextMenuCell={(e, coord) => {
                        e.preventDefault();
                        commitPendingEditIfAny();
                        const cp = parseCellCoord(coord);
                        const p1 = parseCellCoord(selectionRange?.start || selectedCell);
                        const p2 = parseCellCoord(selectionRange?.end || selectedCell);
                        const insideCurrentSel = Boolean(
                            cp && p1 && p2 &&
                            cp.col >= Math.min(p1.col, p2.col) &&
                            cp.col <= Math.max(p1.col, p2.col) &&
                            cp.row >= Math.min(p1.row, p2.row) &&
                            cp.row <= Math.max(p1.row, p2.row)
                        );
                        setSelectedCell(coord);
                        if (!insideCurrentSel) {
                            setSelectionRange({ start: coord, end: coord });
                        }
                        setContextMenu({ coord, x: e.clientX, y: e.clientY });
                    }}
                    onEditDraftChange={handleEditDraftChange}
                    onEditCaretChange={handleEditCaretChange}
                    onInlineInputKeyDown={handleInlineInputKeyDown}
                    onSelectInlineSuggestion={handleSelectInlineSuggestion}
                    onStartFillDrag={handleStartFillDrag}
                    onDoubleClickFillHandle={handleDoubleClickFillHandle}
                    onToggleCheckbox={(coord, checked) => canEdit && commitCellChanges({ [coord]: { type: 'checkbox', val: checked } })}
                    onOpenValidationDropdown={(coord, e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const items = activeSheet?.validation?.[coord]?.items || [];
                        setValidationDropdown({ coord, items, x: rect.left, y: rect.bottom + 2 });
                    }}
                    onStartColResize={handleStartColResize}
                    onStartRowResize={handleStartRowResize}
                    onAutoFitCol={handleAutoFitCol}
                    onAutoFitRow={handleAutoFitRow}
                    onColHeaderMouseDown={handleColHeaderMouseDown}
                    onColHeaderMouseEnter={handleColHeaderMouseEnter}
                    onColHeaderContextMenu={handleColHeaderContextMenu}
                    onRowHeaderMouseDown={handleRowHeaderMouseDown}
                    onRowHeaderMouseEnter={handleRowHeaderMouseEnter}
                    onRowHeaderContextMenu={handleRowHeaderContextMenu}
                    onSelectAllGrid={() => setSelectionRange({ start: 'A1', end: `${colToLetter(colCount - 1)}${rowCount}` })}
                    onAppendColumns={(cnt) => updateTab({ colCount: Math.min(200, colCount + cnt) })}
                    onAppendRows={(cnt) => updateTab({ rowCount: Math.min(5000, rowCount + cnt) })}
                    onApplyColFilter={(cIdx, vals) => setColFilters((prev) => ({ ...prev, [cIdx]: vals }))}
                    onClearColFilter={(cIdx) => setColFilters((prev) => {
                        const next = { ...prev };
                        delete next[cIdx];
                        return next;
                    })}
                    onSortColByIdx={(cIdx, dir) => handleSortColumn(dir, cIdx)}
                    childrenOverlay={
                        <EmbeddedChartLayer
                            charts={activeSheet?.charts || []}
                            isDark={isDark}
                            canEdit={canEdit}
                            selectedChartId={editingChartId}
                            buildChartData={buildChartData}
                            onMoveChart={(chartId, x, y) => updateTab((tab) => {
                                const next = cloneSheetsShallow(tab.sheets);
                                next[activeSheetIndex].charts = (next[activeSheetIndex].charts || []).map((ch) => (ch.id === chartId ? { ...ch, x, y } : ch));
                                return { sheets: next, isDirty: true };
                            })}
                            onResizeChart={(chartId, width, height) => updateTab((tab) => {
                                const next = cloneSheetsShallow(tab.sheets);
                                next[activeSheetIndex].charts = (next[activeSheetIndex].charts || []).map((ch) => (ch.id === chartId ? { ...ch, width, height } : ch));
                                return { sheets: next, isDirty: true };
                            })}
                            onDeleteChart={(chartId) => {
                                if (editingChartId === chartId) {
                                    setEditingChartId(null);
                                    setIsNewChartDraft(true);
                                }
                                updateTab((tab) => {
                                    const next = cloneSheetsShallow(tab.sheets);
                                    next[activeSheetIndex].charts = (next[activeSheetIndex].charts || []).filter((ch) => ch.id !== chartId);
                                    return { sheets: next, isDirty: true };
                                });
                            }}
                            onInspectChart={(chart) => {
                                setIsNewChartDraft(false);
                                setEditingChartId(chart.id);
                                setChartConfig(buildNormalizedChartConfig(chart));
                                setShowChartBuilder(true);
                            }}
                            onUpdateChart={handleUpdateChartById}
                        />
                    }
                />
                )}

                {/* Inline Text Edit Floating Context Toolbar */}
                <FloatingCellToolbar
                    isDark={isDark}
                    canEdit={canEdit}
                    editingCell={editingCell && editingSheetIndex === activeSheetIndex ? editingCell : null}
                    liveEditValue={liveEditValue}
                    cellData={editingCell ? activeSheet?.cells?.[editingCell] : null}
                    containerRef={gridContainerRef}
                    zoomLevel={activeTab?.zoomLevel || 100}
                    onApplyLiveStyle={handleApplyLiveStyle}
                    onApplyLiveBorders={handleApplyLiveBorders}
                    onCycleFormulaAnchor={() => {
                        const cur = String(liveEditRef.current?.value || '');
                        const pos = editCaretPosRef.current ?? cur.length;
                        const res = cycleFormulaAbsoluteRef(cur, pos);
                        if (typeof res === 'object' && res !== null) {
                            handleEditDraftChange(res.formula, res.caretPos);
                        } else {
                            handleEditDraftChange(res, String(res).length);
                        }
                    }}
                    onInsertNewLine={handleInsertNewlineInEdit}
                    onOpenHyperlinkModal={() => setHyperlinkModal({
                        isOpen: true,
                        coord: editingCell || selectedCell,
                        initialText: String(liveEditRef.current?.value || activeSheet?.cells?.[selectedCell]?.val || ''),
                        initialUrl: activeSheet?.cells?.[selectedCell]?.hyperlink || 'https://'
                    })}
                    onCommitEdit={() => handleCommitInlineEdit(null)}
                    onCancelEdit={handleCancelInlineEdit}
                />

                {/* Right-Side Drawers */}
                <ChartInspectorDrawer
                    isOpen={showChartBuilder}
                    onClose={() => setShowChartBuilder(false)}
                    isDark={isDark}
                    canEdit={canEdit}
                    selectionRange={selectionRange}
                    chartConfig={effectiveChartConfig}
                    setChartConfig={setChartConfig}
                    availableCols={buildChartData(
                        effectiveChartConfig.range,
                        [],
                        effectiveChartConfig.switchRowCol,
                        {
                            useFirstRowAsHeaders: effectiveChartConfig.useFirstRowAsHeaders ?? 'auto',
                            useFirstColAsLabels: effectiveChartConfig.useFirstColAsLabels ?? 'auto'
                        }
                    ).seriesKeys}
                    activeSheetCharts={activeSheet?.charts || []}
                    statsSummary={selectionStats}
                    editingChartId={activeEditingChart ? activeEditingChart.id : null}
                    onUpdateEditingChart={handleUpdateChartById}
                    onClearEditingChart={() => {
                        setIsNewChartDraft(true);
                        setEditingChartId(null);
                        if (selectionRange?.start && selectionRange?.end && selectionRange.start !== selectionRange.end) {
                            const nextRange = `${selectionRange.start}:${selectionRange.end}`;
                            const rebuilt = buildChartData(nextRange, [], false);
                            setChartConfig((prev) => buildNormalizedChartConfig({
                                ...prev,
                                range: nextRange,
                                seriesCols: rebuilt.seriesKeys
                            }));
                        }
                    }}
                    onSelectChartForEdit={(chart) => {
                        setIsNewChartDraft(false);
                        setEditingChartId(chart.id);
                        setChartConfig(buildNormalizedChartConfig(chart));
                    }}
                    onPickRangeFromSelection={() => {
                        const nextRange = selectionRange?.start && selectionRange?.end
                            ? (selectionRange.start === selectionRange.end ? selectionRange.start : `${selectionRange.start}:${selectionRange.end}`)
                            : 'A1:D5';
                        const rebuilt = buildChartData(nextRange, [], Boolean(effectiveChartConfig.switchRowCol), {
                            useFirstRowAsHeaders: effectiveChartConfig.useFirstRowAsHeaders ?? 'auto',
                            useFirstColAsLabels: effectiveChartConfig.useFirstColAsLabels ?? 'auto'
                        });
                        setChartConfig((prev) => ({ ...prev, range: nextRange, seriesCols: rebuilt.seriesKeys }));
                        if (activeEditingChart && canEdit) {
                            handleUpdateChartById(activeEditingChart.id, { range: nextRange, seriesCols: rebuilt.seriesKeys });
                        }
                    }}
                    onInsertEmbeddedChart={() => {
                        const built = buildChartData(
                            effectiveChartConfig.range,
                            effectiveChartConfig.seriesCols,
                            Boolean(effectiveChartConfig.switchRowCol),
                            {
                                useFirstRowAsHeaders: effectiveChartConfig.useFirstRowAsHeaders ?? 'auto',
                                useFirstColAsLabels: effectiveChartConfig.useFirstColAsLabels ?? 'auto'
                            }
                        );
                        const newId = `ch_${Date.now()}`;
                        const existingCount = (activeSheet?.charts || []).length;
                        const inserted = {
                            ...buildNormalizedChartConfig(effectiveChartConfig),
                            id: newId,
                            seriesCols: built.seriesKeys,
                            x: 340 + (existingCount % 4) * 28,
                            y: 48 + (existingCount % 4) * 28,
                            width: 440,
                            height: 290
                        };
                        updateTab((tab) => {
                            const next = cloneSheetsShallow(tab.sheets);
                            next[activeSheetIndex].charts = [
                                ...(next[activeSheetIndex].charts || []),
                                inserted
                            ];
                            return { sheets: next, isDirty: true };
                        });
                        setIsNewChartDraft(false);
                        setEditingChartId(newId);
                        setChartConfig(buildNormalizedChartConfig(inserted));
                        toast.success(activeEditingChart ? 'Saved chart copy on active sheet' : 'Inserted floating chart on active sheet');
                    }}
                    onDeleteEmbeddedChart={(id) => {
                        if (editingChartId === id) {
                            setEditingChartId(null);
                            setIsNewChartDraft(true);
                        }
                        updateTab((tab) => {
                            const next = cloneSheetsShallow(tab.sheets);
                            next[activeSheetIndex].charts = (next[activeSheetIndex].charts || []).filter((ch) => ch.id !== id);
                            return { sheets: next, isDirty: true };
                        });
                    }}
                />

                <CommentsDrawer
                    isOpen={showCommentsDrawer}
                    onClose={() => setShowCommentsDrawer(false)}
                    isDark={isDark}
                    docId={activeTab?.docId}
                    activeSheetName={activeSheet?.name || 'Sheet1'}
                    selectedCell={selectedCell}
                    comments={collab.comments}
                    commentsLoading={collab.commentsLoading}
                    isAuthenticated={isAuthenticated}
                    onAddComment={collab.addComment}
                    onUpdateComment={collab.updateComment}
                    onDeleteComment={collab.deleteComment}
                    onJumpToCell={navigateToSheetAndCell}
                />

                <OfficeIntelSidebar
                    isOpen={showOfficeIntel}
                    onClose={() => setShowOfficeIntel(false)}
                    isDark={isDark}
                    initialMode={officeIntelMode}
                    activeCell={selectedCell}
                    sheetContext={officeIntelContext}
                    onApplyAction={handleApplyOfficeIntelAction}
                    onApplyFormula={(formulaStr) => {
                        if (!canEdit || !formulaStr) return;
                        commitCellChanges({ [selectedCell]: { formula: String(formulaStr) } });
                        focusGridContainer();
                    }}
                    onUndo={handleUndo}
                />

                <OfficeVersionHistorySidebar
                    isOpen={showRevisions}
                    onClose={handleCloseRevisions}
                    isDark={isDark}
                    canEdit={canEdit}
                    isAuthenticated={isAuthenticated}
                    docId={activeTab?.docId || null}
                    undoStackCount={activeTab?.undoStack?.length || 0}
                    onUndoStep={handleUndo}
                    onSaveToCloud={() => saveActiveWorkbook()}
                    vh={vh}
                />
            </div>

            {/* 7. VERY BOTTOM: Worksheet Tabs + Status Metrics Bar */}
            <SheetTabsFooter
                isDark={isDark}
                canEdit={canEdit}
                sheets={sheets}
                activeSheetIndex={activeSheetIndex}
                onSelectSheet={(idx) => {
                    if (
                        liveEditRef.current.isEditing &&
                        isExpectingFormulaRef(liveEditRef.current.value, editCaretPosRef.current)
                    ) {
                        if (!formulaPointOriginRef.current) {
                            const originIdx = liveEditRef.current.sheetIndex ?? activeSheetIndex;
                            formulaPointOriginRef.current = {
                                sheetIndex: originIdx,
                                sheetName: sheets[originIdx]?.name || 'Sheet1',
                                coord: liveEditRef.current.coord || selectedCell
                            };
                        }
                        formulaPointSpanRef.current = null;
                        formulaDragAnchorRef.current = null;
                        setEditingChartId(null);
                        updateTab({ activeSheetIndex: idx });
                        const origin = formulaPointOriginRef.current;
                        const targetName = sheets[idx]?.name || `Sheet${idx + 1}`;
                        if (idx === origin.sheetIndex) {
                            setFormulaPointSheetNotice(null);
                        } else {
                            setFormulaPointSheetNotice(
                                `Selecting formula reference for ${origin.sheetName}!${origin.coord} — pick cells on ${targetName}, press Enter to apply`
                            );
                        }
                        return;
                    }
                    commitPendingEditIfAny();
                    setEditingChartId(null);
                    updateTab({ activeSheetIndex: idx });
                }}
                onAddSheet={() => {
                    commitPendingEditIfAny();
                    updateTab((tab) => {
                        const next = [...cloneSheetsShallow(tab.sheets), { name: `Sheet${tab.sheets.length + 1}`, cells: {} }];
                        return { sheets: next, activeSheetIndex: next.length - 1, isDirty: true };
                    });
                }}
                onRenameSheet={(idx) => setRenameModal({ idx, name: sheets[idx]?.name || 'Sheet1' })}
                onDuplicateSheet={(idx) => updateTab((tab) => {
                    const next = cloneSheetsShallow(tab.sheets);
                    const copy = cloneSheetsShallow([next[idx]])[0];
                    copy.name = `${copy.name} (Copy)`;
                    next.splice(idx + 1, 0, copy);
                    return { sheets: next, activeSheetIndex: idx + 1, isDirty: true };
                })}
                onDeleteSheet={(idx) => updateTab((tab) => {
                    const visible = tab.sheets.filter((s) => !s.hidden);
                    if (visible.length <= 1) return {};
                    const next = cloneSheetsShallow(tab.sheets);
                    next.splice(idx, 1);
                    return { sheets: next, activeSheetIndex: Math.min(idx, next.length - 1), isDirty: true };
                })}
                onSetSheetColor={(idx, color) => updateTab((tab) => {
                    const next = cloneSheetsShallow(tab.sheets);
                    next[idx].tabColor = color || null;
                    return { sheets: next, isDirty: true };
                })}
                onToggleHideSheet={(idx, hidden) => updateTab((tab) => {
                    const next = cloneSheetsShallow(tab.sheets);
                    next[idx].hidden = hidden;
                    const firstVisible = next.findIndex((s) => !s.hidden);
                    return {
                        sheets: next,
                        activeSheetIndex: hidden && activeSheetIndex === idx ? Math.max(0, firstVisible) : idx,
                        isDirty: true
                    };
                })}
                onReorderSheet={(fromIdx, toIdx) => updateTab((tab) => {
                    const next = cloneSheetsShallow(tab.sheets);
                    const [moved] = next.splice(fromIdx, 1);
                    next.splice(toIdx, 0, moved);
                    return { sheets: next, activeSheetIndex: toIdx, isDirty: true };
                })}
                selectionStats={selectionStats}
                collaboratorCount={collab.remoteCollaborators.length}
                densityMode={densityMode}
                onToggleDensity={() => setDensityMode((d) => (d === 'compact' ? 'comfortable' : 'compact'))}
                viewMode={viewMode}
                onSetViewMode={handleSetViewMode}
                onOpenPrintMargins={() => handleOpenPrintPreview(true)}
                zoomLevel={activeTab?.zoomLevel || 100}
                onSetZoom={(z) => updateTab({ zoomLevel: z })}
                isFullscreen={isFullscreen}
                onToggleFullscreen={() => setIsFullscreen((v) => !v)}
            />

            {/* Modals & Shared Office Dialogs */}
            <SheetModals
                isDark={isDark}
                canEdit={canEdit}
                activeSheet={activeSheet}
                showCloudOpenModal={showCloudOpenModal}
                onCloseCloudOpenModal={() => setShowCloudOpenModal(false)}
                onOpenCloudDoc={(item) => {
                    setShowCloudOpenModal(false);
                    handleOpenOfficeDoc(item);
                }}
                rowCount={rowCount}
                colCount={colCount}
                contextMenu={contextMenu}
                onCloseContextMenu={() => setContextMenu(null)}
                onCut={() => handleCopySelection(true)}
                onCopy={() => handleCopySelection(false)}
                onPaste={() => handlePasteSelection('all')}
                onPasteSpecial={handlePasteSelection}
                onClearSelection={() => {
                    const patch = {};
                    getPopulatedSelectedCoordsList().forEach((k) => { patch[k] = null; });
                    if (Object.keys(patch).length > 0) commitCellChanges(patch);
                }}
                onInsertRow={handleInsertRowAt}
                onInsertCol={handleInsertColAt}
                onDeleteActiveRow={handleDeleteRow}
                onDeleteActiveCol={handleDeleteCol}
                onHideActiveRow={() => handleHideSelectedRows()}
                onHideActiveCol={() => handleHideSelectedCols()}
                onUnhideRowsCols={() => updateTab((tab) => {
                    const next = cloneSheetsShallow(tab.sheets);
                    next[activeSheetIndex].hiddenRows = [];
                    next[activeSheetIndex].hiddenCols = [];
                    return { sheets: next, isDirty: true };
                })}
                onAutoFitRow={handleAutoFitRow}
                onAutoFitCol={handleAutoFitCol}
                onResizeSelectedRows={handleResizeSelectedRows}
                onResizeSelectedCols={handleResizeSelectedCols}
                onSortColumn={handleSortColumn}
                onToggleAutoFilter={() => setAutoFilterActive((v) => !v)}
                onSetFreeze={(r, c) => updateTab((tab) => {
                    const next = cloneSheetsShallow(tab.sheets);
                    next[activeSheetIndex].freezeRows = r;
                    next[activeSheetIndex].freezeCols = c;
                    return { sheets: next, freezeRows: r, freezeCols: c, isDirty: true };
                })}
                freezeRows={freezeRows}
                freezeCols={freezeCols}
                onApplyCellStyle={applyCellStyleToSelection}
                onApplyBorders={handleApplyBorders}
                onAddCommentAtCell={() => setShowCommentsDrawer(true)}
                validationDropdown={validationDropdown}
                onCloseValidationDropdown={() => setValidationDropdown(null)}
                onSelectValidationItem={(coord, item) => commitCellChanges({ [coord]: { val: item } })}
                showFindReplace={showFindReplace}
                onCloseFindReplace={() => setShowFindReplace(false)}
                findQuery={findQuery}
                setFindQuery={(q) => { setFindQuery(q); setActiveMatchIdx(0); }}
                replaceQuery={replaceQuery}
                setReplaceQuery={setReplaceQuery}
                matchCase={matchCase}
                setMatchCase={setMatchCase}
                findMatches={findMatches}
                activeMatchIdx={activeMatchIdx}
                onStepMatch={(delta) => {
                    if (!findMatches.length) return;
                    const nextIdx = (activeMatchIdx + delta + findMatches.length) % findMatches.length;
                    setActiveMatchIdx(nextIdx);
                    const coord = findMatches[nextIdx];
                    setSelectedCell(coord);
                    setSelectionRange({ start: coord, end: coord });
                }}
                onReplaceOne={() => {
                    const coord = findMatches[activeMatchIdx];
                    if (!coord || !canEdit) return;
                    const s = String(activeSheet?.cells?.[coord]?.val ?? '');
                    commitCellChanges({ [coord]: { val: s.split(findQuery).join(replaceQuery) } });
                }}
                onReplaceAll={() => {
                    if (!findMatches.length || !canEdit) return;
                    const patch = {};
                    findMatches.forEach((coord) => {
                        const s = String(activeSheet?.cells?.[coord]?.val ?? '');
                        patch[coord] = { val: s.split(findQuery).join(replaceQuery) };
                    });
                    commitCellChanges(patch);
                    toast.success(`Replaced ${findMatches.length} matches`);
                }}
                renameModal={renameModal}
                setRenameModal={setRenameModal}
                onConfirmRenameSheet={() => {
                    if (!renameModal?.name?.trim()) return;
                    updateTab((tab) => {
                        const next = cloneSheetsShallow(tab.sheets);
                        if (next[renameModal.idx]) next[renameModal.idx].name = renameModal.name.trim().slice(0, 31);
                        return { sheets: next, isDirty: true };
                    });
                    setRenameModal(null);
                }}
                showCondFormat={showCondFormat}
                onCloseCondFormat={() => setShowCondFormat(false)}
                condRules={activeTab?.condRules || []}
                onAddCondRule={(rule) => updateTab((t) => ({ condRules: [...(t.condRules || []), { id: `cr_${Date.now()}`, ...rule }], isDirty: true }))}
                onDeleteCondRule={(id) => updateTab((t) => ({ condRules: (t.condRules || []).filter((r) => r.id !== id), isDirty: true }))}
                showValidationModal={showValidationModal}
                onCloseValidationModal={() => setShowValidationModal(false)}
                validationTarget={validationTarget}
                setValidationTarget={setValidationTarget}
                onSaveValidationRule={(targetRange, form) => {
                    const items = String(form.itemsText || '').split(',').map((s) => s.trim()).filter(Boolean);
                    updateTab((tab) => {
                        const next = cloneSheetsShallow(tab.sheets);
                        const cur = next[activeSheetIndex];
                        const valMap = { ...(cur.validation || {}) };
                        const [sStr, eStr] = targetRange.includes(':') ? targetRange.split(':') : [targetRange, targetRange];
                        const p1 = parseCellCoord(sStr);
                        const p2 = parseCellCoord(eStr);
                        if (p1 && p2) {
                            for (let r = Math.min(p1.row, p2.row); r <= Math.max(p1.row, p2.row); r++) {
                                for (let c = Math.min(p1.col, p2.col); c <= Math.max(p1.col, p2.col); c++) {
                                    const k = `${colToLetter(c)}${r}`;
                                    if (form.type === 'none') delete valMap[k];
                                    else valMap[k] = form.type === 'list' ? { type: 'list', items } : { type: 'number_range', min: form.min, max: form.max };
                                }
                            }
                        }
                        cur.validation = valMap;
                        return { sheets: next, isDirty: true };
                    });
                    setShowValidationModal(false);
                    toast.success('Updated data validation rules');
                }}
                showNamedRanges={showNamedRanges}
                onCloseNamedRanges={() => setShowNamedRanges(false)}
                namedRanges={activeTab?.namedRanges || {}}
                selectionRange={selectionRange}
                onAddNamedRange={(name, range) => {
                    updateTab((t) => ({ namedRanges: { ...(t.namedRanges || {}), [name]: range }, isDirty: true }));
                    toast.success(`Saved Named Range "${name}"`);
                }}
                onDeleteNamedRange={(name) => updateTab((t) => {
                    const next = { ...(t.namedRanges || {}) };
                    delete next[name];
                    return { namedRanges: next, isDirty: true };
                })}
                onJumpToTarget={handleJumpToTarget}
                showRemoveDuplicates={showRemoveDuplicates}
                onCloseRemoveDuplicates={() => setShowRemoveDuplicates(false)}
                onExecuteRemoveDuplicates={handleExecuteRemoveDuplicates}
                showSplitText={showSplitText}
                onCloseSplitText={() => setShowSplitText(false)}
                showDataEntryForm={showDataEntryForm}
                onCloseDataEntryForm={() => setShowDataEntryForm(false)}
                onCommitCellChanges={commitCellChanges}
                selectedCell={selectedCell}
                onExecuteSplitText={handleExecuteSplitText}
                hyperlinkModal={hyperlinkModal}
                setHyperlinkModal={setHyperlinkModal}
                onConfirmHyperlink={({ text, url }) => {
                    const coord = hyperlinkModal?.coord || selectedCell;
                    commitCellChanges({ [coord]: { val: text || url, hyperlink: url } });
                }}
                imageModal={imageModal}
                setImageModal={setImageModal}
                onConfirmImage={(src) => {
                    const coord = imageModal?.coord || selectedCell;
                    commitCellChanges({ [coord]: { type: 'image', val: src } });
                }}
                showSchoolData={showSchoolData}
                onCloseSchoolData={() => setShowSchoolData(false)}
                schoolDataLoading={schoolDataLoading}
                onLoadSchoolDataset={async (datasetKey) => {
                    setSchoolDataLoading(true);
                    try {
                        const res = await api.get(`/office/documents/school-data?dataset=${encodeURIComponent(datasetKey)}`);
                        if (res.data?.success && Array.isArray(res.data.data?.rows)) {
                            const patch = {};
                            res.data.data.rows.forEach((rowArr, rIdx) => {
                                rowArr.forEach((cellVal, cIdx) => {
                                    patch[`${colToLetter(cIdx)}${rIdx + 1}`] = { val: cellVal, bold: rIdx === 0 };
                                });
                            });
                            commitCellChanges(patch);
                            setShowSchoolData(false);
                            toast.success(`Imported ${datasetKey} dataset`);
                        }
                    } catch {
                        toast.error(`Could not fetch ${datasetKey} dataset`);
                    } finally {
                        setSchoolDataLoading(false);
                    }
                }}
                showShortcuts={showShortcuts}
                onCloseShortcuts={() => setShowShortcuts(false)}
            />

            <OfficeAppWelcomeHub
                isOpen={showWelcomeHub}
                onClose={() => setShowWelcomeHub(false)}
                appName="excel"
                onSelectBlank={() => openWorkbookInTab({ title: `Untitled Workbook ${tabs.length + 1}` }, { replaceCurrentIfStarter: false })}
                onSelectTemplate={(tmplId) => openWorkbookInTab({
                    title: tmplId === 'budget' ? 'Lab Equipment Budget' : 'Scientific Experiment Workbook',
                    sheets: buildTemplateSheets(tmplId)
                }, { replaceCurrentIfStarter: false })}
                onOpenFile={() => localFileInputRef.current?.click()}
                onOpenDrive={() => router.push('/documents?tab=drive')}
                onOpenOfficeMedia={() => {
                    setShowWelcomeHub(false);
                    router.push('/documents');
                }}
                onOpenRecentFile={handleOpenOfficeDoc}
            />

            <OfficeShareModal
                isOpen={showShareModal}
                onClose={() => setShowShareModal(false)}
                docType="excel"
                docId={activeTab?.docId}
                mediaDocId={activeTab?.mediaDocId}
                title={activeTab?.title || 'Untitled Spreadsheet'}
                onEnsureSaved={handleEnsureSavedForShare}
                isDark={isDark}
                onOpenDriveImport={() => router.push('/documents?tab=drive')}
            />

            <OfficeSaveAsModal
                isOpen={showSaveAsModal}
                isDark={isDark}
                appType="excel"
                currentTitle={activeTab?.title || 'Untitled Spreadsheet'}
                hasDocId={Boolean(activeTab?.docId)}
                isAuthenticated={isAuthenticated}
                downloadFormats={EXCEL_SAVE_AS_FORMATS}
                onSaveCloudCopy={async ({ title: copyTitle, openInNewTab, enableAutoSave }) => {
                    commitPendingEditIfAny();
                    const content = {
                        sheets: cloneSheetsShallow(sheets),
                        activeSheet: activeSheetIndex,
                        freezeHeader: freezeRows > 0,
                        freezeCol: freezeCols > 0,
                        freezeRows,
                        freezeCols,
                        condRules: activeTab?.condRules || [],
                        namedRanges: activeTab?.namedRanges || {},
                        headerFooter: activeTab?.headerFooter,
                        printSettings: activeTab?.printSettings
                    };
                    const res = await api.post('/office/documents', {
                        title: copyTitle,
                        docType: 'excel',
                        content
                    });
                    if (res.data?.success && res.data.data) {
                        const saved = res.data.data;
                        if (openInNewTab) {
                            openWorkbookInTab({
                                docId: saved.id,
                                mediaDocId: null,
                                title: saved.title || copyTitle,
                                version: Number(saved.version) || 1,
                                permission: 'edit',
                                sheets: cloneSheetsShallow(sheets),
                                condRules: activeTab?.condRules || [],
                                namedRanges: activeTab?.namedRanges || {},
                                freezeRows,
                                freezeCols,
                                headerFooter: activeTab?.headerFooter,
                                printSettings: activeTab?.printSettings,
                                autoSaveEnabled: true,
                                isDirty: false
                            }, { replaceCurrentIfStarter: false });
                        } else {
                            updateTab({
                                docId: saved.id,
                                mediaDocId: null,
                                title: saved.title || copyTitle,
                                version: Number(saved.version) || 1,
                                autoSaveEnabled: true,
                                isDirty: false
                            });
                        }
                        toast.success(`Saved copy "${copyTitle}" to Cloud!`);
                    }
                }}
                onSaveToFolder={async ({ title: copyTitle, subfolderName, folderId }) => {
                    commitPendingEditIfAny();
                    const content = {
                        sheets: cloneSheetsShallow(sheets),
                        activeSheet: activeSheetIndex,
                        freezeRows,
                        freezeCols
                    };
                    let fileBase64 = null;
                    try {
                        const xlsx = await import('xlsx');
                        const wb = buildXlsxWorkbookFromSheets(sheets, freezeRows, freezeCols);
                        fileBase64 = xlsx.write(wb, { bookType: 'xlsx', type: 'base64' });
                    } catch {
                        fileBase64 = null;
                    }
                    await api.post('/office/documents/save-to-media-files', {
                        docType: 'excel',
                        title: copyTitle,
                        content,
                        fileBase64,
                        format: 'xlsx',
                        subfolderName,
                        folderId,
                        createCopy: true
                    });
                    toast.success(`Saved "${copyTitle}.xlsx" copy to "${subfolderName}"!`);
                }}
                onDownloadCopy={({ format }) => {
                    if (format === 'csv') handleExportCsv();
                    else handleExportXlsx();
                }}
                onClose={() => setShowSaveAsModal(false)}
            />

            <OfficeCommandPaletteModal
                isOpen={showCommandPalette}
                isDark={isDark}
                appTitle="LabSheets"
                commands={excelPaletteCommands}
                onClose={() => setShowCommandPalette(false)}
            />

            <OfficeHeaderFooterModal
                isOpen={showHeaderFooterModal}
                onClose={() => setShowHeaderFooterModal(false)}
                appType="excel"
                value={effectiveHeaderFooter}
                onChange={(nextHf, applyScopeExcel) => {
                    handleApplyHeaderFooter(nextHf, applyScopeExcel);
                    toast.success(
                        applyScopeExcel === 'sheet'
                            ? `Updated headers & footers for "${activeSheet?.name || 'Sheet1'}"`
                            : 'Updated workbook headers & footers'
                    );
                }}
                isDark={isDark}
                title={activeTab?.title || 'Workbook'}
                sheetName={activeSheet?.name || 'Sheet1'}
                schoolName={schoolContext?.school?.name || schoolContext?.school?.code || 'LabSuite'}
                authorName={[user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Instructor'}
                schoolLogoUrl={schoolContext?.school?.logoUrl || schoolContext?.school?.letterheadUrl || ''}
            />

            <OfficePrintPreviewDialog
                isOpen={showPrintPreview}
                onClose={() => setShowPrintPreview(false)}
                appType="excel"
                title={activeTab?.title || 'Workbook'}
                printSettings={activePrintSettings}
                onChangePrintSettings={(nextSettings) => handleUpdatePrintSettings(nextSettings)}
                headerFooter={effectiveHeaderFooter}
                onChangeHeaderFooter={(nextHf) => handleApplyHeaderFooter(nextHf)}
                onOpenHeaderFooter={() => {
                    setShowPrintPreview(false);
                    setShowHeaderFooterModal(true);
                }}
                onPrintSystem={() => {
                    setTimeout(() => window.print(), 60);
                }}
                onExportPdf={(resolvedSettings) => handleExportPdf(resolvedSettings)}
                exportingPdf={exportingPdf}
                isDark={isDark}
                initialShowMargins={printPreviewMarginsMode}
                onSwitchViewMode={(mode) => handleSetViewMode(mode)}
                onDragExcelColWidth={canEdit ? (sheetName, colIdx, nextWidthPx) => {
                    updateTab((tab) => {
                        const nextSheets = cloneSheetsShallow(tab.sheets);
                        const targetIdx = nextSheets.findIndex((s) => s.name === sheetName);
                        const idx = targetIdx >= 0 ? targetIdx : activeSheetIndex;
                        if (nextSheets[idx]) {
                            nextSheets[idx].colWidths = {
                                ...(nextSheets[idx].colWidths || {}),
                                [colToLetter(colIdx)]: Math.max(36, Math.round(nextWidthPx))
                            };
                        }
                        return { sheets: nextSheets, isDirty: true };
                    });
                } : undefined}
                previewMeta={{
                    sheets,
                    activeSheetIndex,
                    selectionRange,
                    formatCell: formatCellDisplayValue,
                    schoolName: schoolContext?.school?.name || schoolContext?.school?.code || 'LabSuite',
                    authorName: [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Instructor'
                }}
            />
        </div>
    );
}

export default function LabSheetsPage() {
    return (
        <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-xs text-slate-500">Loading LabSheets Studio...</div>}>
            <LabSheetsWorkspaceInner />
        </Suspense>
    );
}
