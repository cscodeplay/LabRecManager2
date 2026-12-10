'use client';

import React, { useState, useEffect } from 'react';
import {
    X, Search, Trash2, Plus, Database, Printer,
    Keyboard, BookOpen, ShieldCheck, Layers, Tags, ScissorsLineDashed,
    Link2, Image as ImageIcon, Upload, Cloud,
    Bold, Italic, Underline, AlignLeft, AlignCenter, AlignRight,
    Snowflake, ArrowUpAZ, ArrowDownZA, Filter, Eye, EyeOff, Eraser
} from 'lucide-react';
import {
    EXCEL_SHORTCUT_CATALOG,
    FORMULA_SUGGESTIONS,
    colToLetter,
    parseCellCoord,
    parseTypedCellInput,
    formatCellDisplayValue
} from '../utils/sheetHelpers';
import api from '@/lib/api';

/**
 * Unified container for LabSheets modals & floating overlays:
 * Context menu, Validation Picker, Find & Replace, Rename Sheet,
 * Conditional Formatting, Data Validation, Named Ranges, Remove Duplicates,
 * Split Text to Columns, Insert Hyperlink, Insert Image (URL / Upload),
 * School Data Import, Revisions History, Shortcuts + Functions, Print Preview.
 */
export default function SheetModals({
    isDark,
    canEdit,
    activeSheet,
    rowCount,
    colCount,
    title,
    headerFooter,
    setHeaderFooter,
    // Context Menu
    contextMenu,
    onCloseContextMenu,
    onCut,
    onCopy,
    onPaste,
    onPasteSpecial,
    onClearSelection,
    onInsertRow,
    onInsertCol,
    onDeleteActiveRow,
    onDeleteActiveCol,
    onHideActiveRow,
    onHideActiveCol,
    onUnhideRowsCols,
    onAutoFitRow,
    onAutoFitCol,
    onResizeSelectedRows,
    onResizeSelectedCols,
    onSortColumn,
    onToggleAutoFilter,
    onSetFreeze,
    freezeRows = 0,
    freezeCols = 0,
    onApplyCellStyle,
    onApplyBorders,
    onAddCommentAtCell,
    // Validation Dropdown
    validationDropdown,
    onCloseValidationDropdown,
    onSelectValidationItem,
    // Find & Replace
    showFindReplace,
    onCloseFindReplace,
    findQuery,
    setFindQuery,
    replaceQuery,
    setReplaceQuery,
    matchCase,
    setMatchCase,
    findMatches,
    activeMatchIdx,
    onStepMatch,
    onReplaceOne,
    onReplaceAll,
    // Rename Sheet
    renameModal,
    setRenameModal,
    onConfirmRenameSheet,
    // Conditional Formatting
    showCondFormat,
    onCloseCondFormat,
    condRules,
    onAddCondRule,
    onDeleteCondRule,
    // Data Validation
    showValidationModal,
    onCloseValidationModal,
    validationTarget,
    setValidationTarget,
    onSaveValidationRule,
    // Named Ranges
    showNamedRanges,
    onCloseNamedRanges,
    namedRanges,
    selectionRange,
    onAddNamedRange,
    onDeleteNamedRange,
    onJumpToTarget,
    // Remove Duplicates
    showRemoveDuplicates,
    onCloseRemoveDuplicates,
    onExecuteRemoveDuplicates,
    // Split Text to Columns
    showSplitText,
    onCloseSplitText,
    onExecuteSplitText,
    // Data Entry Form
    showDataEntryForm,
    onCloseDataEntryForm,
    onCommitCellChanges,
    selectedCell = 'A1',
    // Hyperlink Modal
    hyperlinkModal,
    setHyperlinkModal,
    onConfirmHyperlink,
    // Image Modal
    imageModal,
    setImageModal,
    onConfirmImage,
    // School Data Modal
    showSchoolData,
    onCloseSchoolData,
    schoolDataLoading,
    onLoadSchoolDataset,
    // Shortcuts Modal
    showShortcuts,
    onCloseShortcuts,
    // Print Preview Modal
    showPrintPreview,
    onClosePrintPreview,
    printSettings,
    onUpdatePrintSettings,
    sheets = [],
    showCloudOpenModal = false,
    onCloseCloudOpenModal,
    onOpenCloudDoc
}) {
    const [condForm, setCondForm] = useState({
        condition: 'gt',
        val: '50',
        val2: '100',
        bg: '#dcfce7',
        color: '#166534'
    });
    const [valRuleForm, setValRuleForm] = useState({
        type: 'list',
        itemsText: 'Pass, Review, Fail',
        min: '0',
        max: '100'
    });
    const [namedForm, setNamedForm] = useState({ name: '', range: '' });
    const [dupForm, setDupForm] = useState({ hasHeader: true, cols: [] });
    const [splitDelimiter, setSplitDelimiter] = useState(',');
    const [customDelimiter, setCustomDelimiter] = useState('|');
    const [linkForm, setLinkForm] = useState({ text: '', url: 'https://' });
    const [imgUrlDraft, setImgUrlDraft] = useState('');
    const [shortcutTab, setShortcutTab] = useState('shortcuts'); // 'shortcuts' | 'formulas'
    const [valDropdownQuery, setValDropdownQuery] = useState('');
    const [valActiveIdx, setValActiveIdx] = useState(0);
    const [formRowIdx, setFormRowIdx] = useState(2);
    const [formDrafts, setFormDrafts] = useState({});

    useEffect(() => {
        if (validationDropdown) {
            setValDropdownQuery('');
            setValActiveIdx(0);
        }
    }, [validationDropdown]);

    useEffect(() => {
        if (showDataEntryForm) {
            const p = parseCellCoord(selectedCell);
            const r = p && p.row >= 2 ? p.row : 2;
            setFormRowIdx(r);
        }
    }, [showDataEntryForm, selectedCell]);

    useEffect(() => {
        if (!showDataEntryForm || !activeSheet) return;
        const cells = activeSheet.cells || {};
        const drafts = {};
        for (let c = 0; c < Math.min(colCount || 26, 26); c++) {
            const colL = colToLetter(c);
            const cell = cells[`${colL}${formRowIdx}`];
            drafts[colL] = cell?.formula || (cell?.val !== undefined && cell?.val !== null ? String(cell.val) : '');
        }
        setFormDrafts(drafts);
    }, [showDataEntryForm, formRowIdx, activeSheet, colCount]);

    useEffect(() => {
        if (showNamedRanges) {
            const r = selectionRange
                ? (selectionRange.start === selectionRange.end ? selectionRange.start : `${selectionRange.start}:${selectionRange.end}`)
                : 'A1:D10';
            setNamedForm({ name: '', range: r });
        }
    }, [showNamedRanges, selectionRange]);

    useEffect(() => {
        if (hyperlinkModal?.isOpen) {
            setLinkForm({ text: hyperlinkModal.initialText || '', url: hyperlinkModal.initialUrl || 'https://' });
        }
    }, [hyperlinkModal]);

    const [imgSourceTab, setImgSourceTab] = useState('url'); // 'url' | 'cloud'
    const [cloudImages, setCloudImages] = useState([]);
    const [cloudImagesLoading, setCloudImagesLoading] = useState(false);

    useEffect(() => {
        if (imageModal?.isOpen) {
            setImgUrlDraft(imageModal.initialUrl || '');
            setImgSourceTab('url');
        }
    }, [imageModal]);

    const loadCloudImages = async () => {
        setCloudImagesLoading(true);
        try {
            const res = await api.get('/documents?limit=40');
            const list = Array.isArray(res.data?.data?.documents)
                ? res.data.data.documents
                : Array.isArray(res.data?.data)
                    ? res.data.data
                    : [];
            const imgs = list.filter((d) => {
                const name = String(d.name || d.fileName || '').toLowerCase();
                const mime = String(d.mimeType || d.fileType || '').toLowerCase();
                return mime.includes('image') || /\.(png|jpe?g|gif|webp|svg)$/i.test(name);
            });
            setCloudImages(imgs);
        } catch {
            setCloudImages([]);
        } finally {
            setCloudImagesLoading(false);
        }
    };

    const [resizePxDraft, setResizePxDraft] = useState('');
    const [showResizeBox, setShowResizeBox] = useState(false);

    const [cloudDocsList, setCloudDocsList] = useState([]);
    const [cloudDocsLoading, setCloudDocsLoading] = useState(false);
    const [cloudDocsQuery, setCloudDocsQuery] = useState('');

    useEffect(() => {
        if (!showCloudOpenModal) return;
        let cancelled = false;
        setCloudDocsLoading(true);
        Promise.all([
            api.get('/office/documents?limit=40').catch(() => ({ data: { data: [] } })),
            api.get('/documents?limit=50').catch(() => ({ data: { data: { documents: [] } } }))
        ]).then(([offRes, docRes]) => {
            if (cancelled) return;
            const offList = Array.isArray(offRes.data?.data) ? offRes.data.data : [];
            const rawDocs = Array.isArray(docRes.data?.data?.documents)
                ? docRes.data.data.documents
                : Array.isArray(docRes.data?.data) ? docRes.data.data : [];
            const excelDocs = rawDocs.filter((d) => {
                const name = String(d.name || d.fileName || '').toLowerCase();
                return /\.(xlsx|xls|csv)$/i.test(name) || String(d.fileType || '').toLowerCase().includes('sheet');
            }).map((d) => ({
                id: d.id,
                title: d.name || d.fileName || 'Spreadsheet',
                updated_at: d.updatedAt || d.createdAt,
                source: 'CloudVault'
            }));
            const officeExcels = offList
                .filter((d) => String(d.doc_type || '').toLowerCase() === 'excel')
                .map((d) => ({
                    id: d.id,
                    title: d.title || 'Workbook',
                    updated_at: d.updated_at,
                    source: 'Office Cloud'
                }));
            setCloudDocsList([...officeExcels, ...excelDocs]);
        }).finally(() => {
            if (!cancelled) setCloudDocsLoading(false);
        });
        return () => { cancelled = true; };
    }, [showCloudOpenModal]);

    useEffect(() => {
        setShowResizeBox(false);
        if (contextMenu?.headerKind === 'row') {
            setResizePxDraft(String(activeSheet?.rowHeights?.[contextMenu.headerStart] || 28));
        } else if (contextMenu?.headerKind === 'col') {
            setResizePxDraft(String(activeSheet?.colWidths?.[colToLetter(contextMenu.headerStart)] || 112));
        }
    }, [contextMenu, activeSheet?.rowHeights, activeSheet?.colWidths]);

    const overlayCls = 'fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4';
    const cardCls = `w-full rounded-2xl border shadow-2xl overflow-hidden ${
        isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
    }`;
    const inputCls = `w-full px-3 py-1.5 rounded-lg border text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
    }`;

    const hiddenRowsList = Array.isArray(activeSheet?.hiddenRows) ? activeSheet.hiddenRows : [];
    const hiddenColsList = Array.isArray(activeSheet?.hiddenCols) ? activeSheet.hiddenCols : [];

    return (
        <>
            {/* 1. Floating Cell / Row Header / Column Header Context Menu */}
            {contextMenu && (
                <div
                    onMouseDown={(e) => e.stopPropagation()}
                    style={{
                        left: typeof window !== 'undefined' ? `${Math.max(8, Math.min(contextMenu.x, window.innerWidth - 260))}px` : '100px',
                        top: typeof window !== 'undefined' ? `${Math.max(8, Math.min(contextMenu.y, window.innerHeight - 400))}px` : '100px'
                    }}
                    className={`fixed z-[120] w-60 max-h-[82vh] overflow-y-auto rounded-xl border shadow-2xl py-1 text-xs ${
                        isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                    }`}
                >
                    {/* Header Badge or Cell Mini-Format Toolbar */}
                    {contextMenu.headerKind ? (
                        <div className={`px-3 py-1.5 border-b text-[10px] font-bold uppercase tracking-wider flex items-center justify-between ${
                            isDark ? 'border-slate-800 bg-slate-950/60 text-emerald-400' : 'border-slate-100 bg-slate-50 text-emerald-700'
                        }`}>
                            <span>
                                {contextMenu.headerKind === 'row'
                                    ? (contextMenu.count > 1
                                        ? `Rows ${contextMenu.headerStart}–${contextMenu.headerEnd} (${contextMenu.count})`
                                        : `Row ${contextMenu.headerStart}`)
                                    : (contextMenu.count > 1
                                        ? `Columns ${colToLetter(contextMenu.headerStart)}–${colToLetter(contextMenu.headerEnd)} (${contextMenu.count})`
                                        : `Column ${colToLetter(contextMenu.headerStart)}`)}
                            </span>
                            <span className="opacity-65 font-normal">Header Menu</span>
                        </div>
                    ) : canEdit && onApplyCellStyle ? (
                        <div className={`px-2 py-1.5 border-b flex items-center justify-between gap-1 ${
                            isDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-100 bg-slate-50/80'
                        }`}>
                            <button
                                type="button"
                                title="Bold (Ctrl+B)"
                                onClick={() => { onApplyCellStyle({ bold: !activeSheet?.cells?.[contextMenu.coord]?.bold }); onCloseContextMenu(); }}
                                className={`p-1 rounded ${activeSheet?.cells?.[contextMenu.coord]?.bold ? 'bg-emerald-600 text-white' : isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-200'}`}
                            >
                                <Bold size={12} />
                            </button>
                            <button
                                type="button"
                                title="Italic (Ctrl+I)"
                                onClick={() => { onApplyCellStyle({ italic: !activeSheet?.cells?.[contextMenu.coord]?.italic }); onCloseContextMenu(); }}
                                className={`p-1 rounded ${activeSheet?.cells?.[contextMenu.coord]?.italic ? 'bg-emerald-600 text-white' : isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-200'}`}
                            >
                                <Italic size={12} />
                            </button>
                            <button
                                type="button"
                                title="Underline (Ctrl+U)"
                                onClick={() => { onApplyCellStyle({ underline: !activeSheet?.cells?.[contextMenu.coord]?.underline }); onCloseContextMenu(); }}
                                className={`p-1 rounded ${activeSheet?.cells?.[contextMenu.coord]?.underline ? 'bg-emerald-600 text-white' : isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-200'}`}
                            >
                                <Underline size={12} />
                            </button>
                            <span className={`w-px h-3.5 ${isDark ? 'bg-slate-700' : 'bg-slate-300'}`} />
                            <button
                                type="button"
                                title="Align Left"
                                onClick={() => { onApplyCellStyle({ align: 'left' }); onCloseContextMenu(); }}
                                className={`p-1 rounded ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-200'}`}
                            >
                                <AlignLeft size={12} />
                            </button>
                            <button
                                type="button"
                                title="Align Center"
                                onClick={() => { onApplyCellStyle({ align: 'center' }); onCloseContextMenu(); }}
                                className={`p-1 rounded ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-200'}`}
                            >
                                <AlignCenter size={12} />
                            </button>
                            <button
                                type="button"
                                title="Align Right"
                                onClick={() => { onApplyCellStyle({ align: 'right' }); onCloseContextMenu(); }}
                                className={`p-1 rounded ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-200'}`}
                            >
                                <AlignRight size={12} />
                            </button>
                            {onApplyBorders && (
                                <>
                                    <span className={`w-px h-3.5 ${isDark ? 'bg-slate-700' : 'bg-slate-300'}`} />
                                    <button
                                        type="button"
                                        title="Apply All Borders"
                                        onClick={() => { onApplyBorders('all'); onCloseContextMenu(); }}
                                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-200'}`}
                                    >
                                        Box
                                    </button>
                                    <button
                                        type="button"
                                        title="Clear Borders"
                                        onClick={() => { onApplyBorders('none'); onCloseContextMenu(); }}
                                        className="p-1 rounded text-rose-500 hover:bg-rose-500/10"
                                    >
                                        <Eraser size={12} />
                                    </button>
                                </>
                            )}
                        </div>
                    ) : null}

                    {canEdit && (
                        <>
                            <button type="button" onClick={() => { onCut(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left flex items-center justify-between ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}><span>Cut</span><span className="text-[10px] opacity-45 font-mono">Ctrl+X</span></button>
                            <button type="button" onClick={() => { onCopy(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left flex items-center justify-between ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}><span>Copy</span><span className="text-[10px] opacity-45 font-mono">Ctrl+C</span></button>
                            <button type="button" onClick={() => { onPaste(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left flex items-center justify-between ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}><span>Paste</span><span className="text-[10px] opacity-45 font-mono">Ctrl+V</span></button>
                            <button type="button" onClick={() => { onPasteSpecial('values'); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Paste Values Only</button>
                            <div className={`my-1 h-px ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

                            {contextMenu.headerKind === 'row' ? (
                                <>
                                    <button type="button" onClick={() => { onInsertRow(0, { startRow: contextMenu.headerStart, endRow: contextMenu.headerEnd }); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                        Insert {contextMenu.count > 1 ? `${contextMenu.count} Rows` : '1 Row'} Above
                                    </button>
                                    <button type="button" onClick={() => { onInsertRow(1, { startRow: contextMenu.headerStart, endRow: contextMenu.headerEnd }); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                        Insert {contextMenu.count > 1 ? `${contextMenu.count} Rows` : '1 Row'} Below
                                    </button>
                                    <button type="button" onClick={() => { onDeleteActiveRow({ startRow: contextMenu.headerStart, endRow: contextMenu.headerEnd }); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left text-rose-500 font-semibold ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                        {contextMenu.count > 1 ? `Delete Rows ${contextMenu.headerStart}–${contextMenu.headerEnd} (${contextMenu.count})` : `Delete Row ${contextMenu.headerStart}`}
                                    </button>
                                    <button type="button" onClick={() => { onClearSelection(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                        Clear Row{contextMenu.count > 1 ? 's' : ''} Contents
                                    </button>
                                    <div className={`my-1 h-px ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                    <button type="button" onClick={() => { onHideActiveRow({ startRow: contextMenu.headerStart, endRow: contextMenu.headerEnd }); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                        <EyeOff size={12} /> Hide {contextMenu.count > 1 ? `Rows ${contextMenu.headerStart}–${contextMenu.headerEnd}` : `Row ${contextMenu.headerStart}`}
                                    </button>
                                    {hiddenRowsList.length > 0 && onUnhideRowsCols && (
                                        <button type="button" onClick={() => { onUnhideRowsCols(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left flex items-center gap-2 text-emerald-500 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                            <Eye size={12} /> Unhide All Hidden Rows ({hiddenRowsList.length})
                                        </button>
                                    )}
                                    <button type="button" onClick={() => { for (let r = contextMenu.headerStart; r <= contextMenu.headerEnd; r++) onAutoFitRow?.(r); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                        Auto-Fit Row Height{contextMenu.count > 1 ? 's' : ''}
                                    </button>
                                    <button type="button" onClick={() => setShowResizeBox((v) => !v)} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                        Resize Row{contextMenu.count > 1 ? 's' : ''} Height...
                                    </button>
                                    {showResizeBox && (
                                        <div className="px-3 py-1.5 flex items-center gap-1.5">
                                            <input
                                                type="number"
                                                min={20}
                                                max={240}
                                                value={resizePxDraft}
                                                onChange={(e) => setResizePxDraft(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') {
                                                        onResizeSelectedRows?.(resizePxDraft, { startRow: contextMenu.headerStart, endRow: contextMenu.headerEnd });
                                                        onCloseContextMenu();
                                                    }
                                                }}
                                                className={`w-20 px-2 py-1 rounded border text-xs ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300'}`}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    onResizeSelectedRows?.(resizePxDraft, { startRow: contextMenu.headerStart, endRow: contextMenu.headerEnd });
                                                    onCloseContextMenu();
                                                }}
                                                className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold"
                                            >
                                                Set px
                                            </button>
                                        </div>
                                    )}
                                    {onSetFreeze && (
                                        <button type="button" onClick={() => { onSetFreeze(contextMenu.headerEnd, freezeCols); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                            <Snowflake size={12} className="text-sky-500" /> Freeze Up To Row {contextMenu.headerEnd}
                                        </button>
                                    )}
                                </>
                            ) : contextMenu.headerKind === 'col' ? (
                                <>
                                    <button type="button" onClick={() => { onInsertCol(0, { startCol: contextMenu.headerStart, endCol: contextMenu.headerEnd }); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                        Insert {contextMenu.count > 1 ? `${contextMenu.count} Columns` : '1 Column'} Left
                                    </button>
                                    <button type="button" onClick={() => { onInsertCol(1, { startCol: contextMenu.headerStart, endCol: contextMenu.headerEnd }); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                        Insert {contextMenu.count > 1 ? `${contextMenu.count} Columns` : '1 Column'} Right
                                    </button>
                                    <button type="button" onClick={() => { onDeleteActiveCol({ startCol: contextMenu.headerStart, endCol: contextMenu.headerEnd }); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left text-rose-500 font-semibold ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                        {contextMenu.count > 1 ? `Delete Columns ${colToLetter(contextMenu.headerStart)}–${colToLetter(contextMenu.headerEnd)} (${contextMenu.count})` : `Delete Column ${colToLetter(contextMenu.headerStart)}`}
                                    </button>
                                    <button type="button" onClick={() => { onClearSelection(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                        Clear Column{contextMenu.count > 1 ? 's' : ''} Contents
                                    </button>
                                    <div className={`my-1 h-px ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                    {onSortColumn && (
                                        <>
                                            <button type="button" onClick={() => { onSortColumn('asc'); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                                <ArrowUpAZ size={12} /> Sort Column A → Z
                                            </button>
                                            <button type="button" onClick={() => { onSortColumn('desc'); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                                <ArrowDownZA size={12} /> Sort Column Z → A
                                            </button>
                                        </>
                                    )}
                                    {onToggleAutoFilter && (
                                        <button type="button" onClick={() => { onToggleAutoFilter(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                            <Filter size={12} /> Toggle AutoFilter (Row 1)
                                        </button>
                                    )}
                                    <div className={`my-1 h-px ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                    <button type="button" onClick={() => { onHideActiveCol({ startCol: contextMenu.headerStart, endCol: contextMenu.headerEnd }); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                        <EyeOff size={12} /> Hide {contextMenu.count > 1 ? `Cols ${colToLetter(contextMenu.headerStart)}–${colToLetter(contextMenu.headerEnd)}` : `Column ${colToLetter(contextMenu.headerStart)}`}
                                    </button>
                                    {hiddenColsList.length > 0 && onUnhideRowsCols && (
                                        <button type="button" onClick={() => { onUnhideRowsCols(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left flex items-center gap-2 text-emerald-500 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                            <Eye size={12} /> Unhide Hidden Columns ({hiddenColsList.length})
                                        </button>
                                    )}
                                    <button type="button" onClick={() => { for (let c = contextMenu.headerStart; c <= contextMenu.headerEnd; c++) onAutoFitCol?.(c); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                        Auto-Fit Column Width{contextMenu.count > 1 ? 's' : ''}
                                    </button>
                                    <button type="button" onClick={() => setShowResizeBox((v) => !v)} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                        Resize Column{contextMenu.count > 1 ? 's' : ''} Width...
                                    </button>
                                    {showResizeBox && (
                                        <div className="px-3 py-1.5 flex items-center gap-1.5">
                                            <input
                                                type="number"
                                                min={44}
                                                max={520}
                                                value={resizePxDraft}
                                                onChange={(e) => setResizePxDraft(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') {
                                                        onResizeSelectedCols?.(resizePxDraft, { startCol: contextMenu.headerStart, endCol: contextMenu.headerEnd });
                                                        onCloseContextMenu();
                                                    }
                                                }}
                                                className={`w-20 px-2 py-1 rounded border text-xs ${isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300'}`}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    onResizeSelectedCols?.(resizePxDraft, { startCol: contextMenu.headerStart, endCol: contextMenu.headerEnd });
                                                    onCloseContextMenu();
                                                }}
                                                className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold"
                                            >
                                                Set px
                                            </button>
                                        </div>
                                    )}
                                    {onSetFreeze && (
                                        <button type="button" onClick={() => { onSetFreeze(freezeRows, contextMenu.headerEnd + 1); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                                            <Snowflake size={12} className="text-sky-500" /> Freeze Up To Column {colToLetter(contextMenu.headerEnd)}
                                        </button>
                                    )}
                                </>
                            ) : (
                                <>
                                    <button type="button" onClick={() => { onInsertRow(0); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Insert Row(s) Above</button>
                                    <button type="button" onClick={() => { onInsertRow(1); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Insert Row(s) Below</button>
                                    <button type="button" onClick={() => { onInsertCol(0); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Insert Column(s) Left</button>
                                    <button type="button" onClick={() => { onInsertCol(1); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Insert Column(s) Right</button>
                                    <button type="button" onClick={() => { onHideActiveRow(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Hide Selected Row(s)</button>
                                    <button type="button" onClick={() => { onHideActiveCol(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Hide Selected Column(s)</button>
                                    <button type="button" onClick={() => { onDeleteActiveRow(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left text-rose-500 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Delete Selected Row(s)</button>
                                    <button type="button" onClick={() => { onDeleteActiveCol(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left text-rose-500 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Delete Selected Column(s)</button>
                                    <div className={`my-1 h-px ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                                    <button type="button" onClick={() => { onClearSelection(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Clear Cell Contents</button>
                                </>
                            )}
                        </>
                    )}
                    {!canEdit && (
                        <button type="button" onClick={() => { onCopy(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Copy Selection</button>
                    )}
                    <button type="button" onClick={() => { onAddCommentAtCell(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Add Comment</button>
                </div>
            )}

            {/* 2. Searchable & Keyboard-Navigable Data Validation Cell Dropdown Picker */}
            {validationDropdown && (() => {
                const filteredItems = (validationDropdown.items || []).filter((item) =>
                    !valDropdownQuery.trim() || String(item).toLowerCase().includes(valDropdownQuery.trim().toLowerCase())
                );
                const clampedIdx = Math.max(0, Math.min(valActiveIdx, filteredItems.length - 1));
                return (
                    <div
                        onMouseDown={(e) => e.stopPropagation()}
                        onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                                e.stopPropagation();
                                onCloseValidationDropdown();
                            } else if (e.key === 'ArrowDown' && filteredItems.length > 0) {
                                e.preventDefault();
                                setValActiveIdx((i) => (i + 1) % filteredItems.length);
                            } else if (e.key === 'ArrowUp' && filteredItems.length > 0) {
                                e.preventDefault();
                                setValActiveIdx((i) => (i - 1 + filteredItems.length) % filteredItems.length);
                            } else if (e.key === 'Enter' && filteredItems[clampedIdx] !== undefined) {
                                e.preventDefault();
                                onSelectValidationItem(validationDropdown.coord, filteredItems[clampedIdx]);
                                onCloseValidationDropdown();
                            }
                        }}
                        style={{
                            left: `${Math.min(validationDropdown.x, (typeof window !== 'undefined' ? window.innerWidth : 1000) - 210)}px`,
                            top: `${Math.min(validationDropdown.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 260)}px`
                        }}
                        className={`fixed z-[120] w-52 rounded-xl border shadow-2xl p-1.5 text-xs ${
                            isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                        }`}
                    >
                        {validationDropdown.items.length > 5 && (
                            <input
                                type="text"
                                autoFocus
                                value={valDropdownQuery}
                                onChange={(e) => { setValDropdownQuery(e.target.value); setValActiveIdx(0); }}
                                placeholder="Filter options..."
                                className={`w-full px-2 py-1 mb-1 rounded-md border text-[11px] focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                                    isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300'
                                }`}
                            />
                        )}
                        <div className="max-h-48 overflow-y-auto space-y-0.5">
                            {filteredItems.length === 0 ? (
                                <div className="px-2 py-2 text-center opacity-60 text-[11px]">No matching items</div>
                            ) : (
                                filteredItems.map((item, idx) => (
                                    <button
                                        key={item}
                                        type="button"
                                        onClick={() => {
                                            onSelectValidationItem(validationDropdown.coord, item);
                                            onCloseValidationDropdown();
                                        }}
                                        className={`w-full px-2.5 py-1.5 text-left rounded-md truncate ${
                                            idx === clampedIdx
                                                ? isDark ? 'bg-emerald-600/30 text-emerald-300 font-semibold' : 'bg-emerald-50 text-emerald-700 font-semibold'
                                                : isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                                        }`}
                                    >
                                        {item}
                                    </button>
                                ))
                            )}
                        </div>
                    </div>
                );
            })()}

            {/* 3. Find & Replace Floating Panel */}
            {showFindReplace && (
                <div className="fixed top-28 right-6 z-[105] w-80 rounded-2xl border shadow-2xl p-4 space-y-3 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs">
                    <div className="flex items-center justify-between font-bold">
                        <span className="flex items-center gap-1.5"><Search size={13} className="text-emerald-500" /> Find &amp; Replace</span>
                        <button type="button" onClick={onCloseFindReplace}><X size={14} /></button>
                    </div>
                    <input type="text" placeholder="Find text or value..." value={findQuery} onChange={(e) => setFindQuery(e.target.value)} className={inputCls} autoFocus />
                    <input type="text" placeholder="Replace with..." value={replaceQuery} onChange={(e) => setReplaceQuery(e.target.value)} className={inputCls} />
                    <div className="flex items-center justify-between">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                            <input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} />
                            <span>Match case</span>
                        </label>
                        <span className="font-mono text-[11px] opacity-70">
                            {findMatches.length > 0 ? `${activeMatchIdx + 1} / ${findMatches.length}` : '0 matches'}
                        </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                        <button type="button" onClick={() => onStepMatch(-1)} className={`py-1.5 rounded-lg border font-semibold ${isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'}`}>Previous</button>
                        <button type="button" onClick={() => onStepMatch(1)} className="py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold">Find Next</button>
                        {canEdit && (
                            <>
                                <button type="button" onClick={onReplaceOne} className={`py-1.5 rounded-lg border font-semibold ${isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'}`}>Replace</button>
                                <button type="button" onClick={onReplaceAll} className="py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold">Replace All</button>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* 4. Rename Sheet Modal */}
            {renameModal && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && setRenameModal(null)}>
                    <form
                        onSubmit={(e) => { e.preventDefault(); onConfirmRenameSheet(); }}
                        className={`${cardCls} max-w-sm p-5 space-y-3`}
                    >
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span>Rename Worksheet</span>
                            <button type="button" onClick={() => setRenameModal(null)}><X size={15} /></button>
                        </div>
                        <input
                            type="text"
                            autoFocus
                            value={renameModal.name}
                            onChange={(e) => setRenameModal((p) => ({ ...p, name: e.target.value }))}
                            className={inputCls}
                        />
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setRenameModal(null)} className="px-3 py-1.5 rounded-lg text-xs opacity-70 hover:underline">Cancel</button>
                            <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold">Save Name</button>
                        </div>
                    </form>
                </div>
            )}

            {/* 5. Conditional Formatting Modal */}
            {showCondFormat && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && onCloseCondFormat()}>
                    <div className={`${cardCls} max-w-md p-5 space-y-4 text-xs`}>
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span className="flex items-center gap-2"><Layers size={15} className="text-emerald-500" /> Conditional Formatting</span>
                            <button type="button" onClick={onCloseCondFormat}><X size={15} /></button>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                            <div>
                                <label className="block font-semibold mb-1">Condition</label>
                                <select value={condForm.condition} onChange={(e) => setCondForm((p) => ({ ...p, condition: e.target.value }))} className={inputCls}>
                                    <option value="gt">Greater than (&gt;)</option>
                                    <option value="lt">Less than (&lt;)</option>
                                    <option value="eq">Equals (=)</option>
                                    <option value="neq">Not equal (≠)</option>
                                    <option value="between">Between</option>
                                    <option value="contains">Text contains</option>
                                </select>
                            </div>
                            <div>
                                <label className="block font-semibold mb-1">Value</label>
                                <input type="text" value={condForm.val} onChange={(e) => setCondForm((p) => ({ ...p, val: e.target.value }))} className={inputCls} />
                            </div>
                            {condForm.condition === 'between' && (
                                <div className="col-span-2">
                                    <label className="block font-semibold mb-1">And Upper Value</label>
                                    <input type="text" value={condForm.val2} onChange={(e) => setCondForm((p) => ({ ...p, val2: e.target.value }))} className={inputCls} />
                                </div>
                            )}
                            <div>
                                <label className="block font-semibold mb-1">Fill Color</label>
                                <input type="color" value={condForm.bg} onChange={(e) => setCondForm((p) => ({ ...p, bg: e.target.value }))} className="w-full h-8 rounded cursor-pointer" />
                            </div>
                            <div>
                                <label className="block font-semibold mb-1">Text Color</label>
                                <input type="color" value={condForm.color} onChange={(e) => setCondForm((p) => ({ ...p, color: e.target.value }))} className="w-full h-8 rounded cursor-pointer" />
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => onAddCondRule(condForm)}
                            className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center justify-center gap-1"
                        >
                            <Plus size={13} /> Add Highlight Rule
                        </button>

                        {condRules.length > 0 && (
                            <div className="space-y-1.5 max-h-40 overflow-y-auto pt-2 border-t border-slate-200 dark:border-slate-800">
                                {condRules.map((rule) => (
                                    <div key={rule.id} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800">
                                        <div className="flex items-center gap-2">
                                            <span style={{ backgroundColor: rule.bg, color: rule.color }} className="px-2 py-0.5 rounded font-semibold">Abc</span>
                                            <span>{rule.condition} <strong>{rule.val}</strong>{rule.val2 ? ` – ${rule.val2}` : ''}</span>
                                        </div>
                                        <button type="button" onClick={() => onDeleteCondRule(rule.id)} className="text-rose-500"><Trash2 size={13} /></button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* 6. Data Validation Modal */}
            {showValidationModal && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && onCloseValidationModal()}>
                    <div className={`${cardCls} max-w-md p-5 space-y-3 text-xs`}>
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span className="flex items-center gap-2"><ShieldCheck size={15} className="text-emerald-500" /> Data Validation</span>
                            <button type="button" onClick={onCloseValidationModal}><X size={15} /></button>
                        </div>
                        <div>
                            <label className="block font-semibold mb-1">Apply to Cell / Range</label>
                            <input type="text" value={validationTarget} onChange={(e) => setValidationTarget(e.target.value.toUpperCase())} className={`${inputCls} font-mono`} />
                        </div>
                        <div>
                            <label className="block font-semibold mb-1">Rule Type</label>
                            <select value={valRuleForm.type} onChange={(e) => setValRuleForm((p) => ({ ...p, type: e.target.value }))} className={inputCls}>
                                <option value="list">Dropdown List of Values</option>
                                <option value="number_range">Number Range (Min – Max)</option>
                                <option value="none">Clear Validation Rule</option>
                            </select>
                        </div>
                        {valRuleForm.type === 'list' && (
                            <div>
                                <label className="block font-semibold mb-1">Dropdown Items (comma-separated)</label>
                                <input type="text" value={valRuleForm.itemsText} onChange={(e) => setValRuleForm((p) => ({ ...p, itemsText: e.target.value }))} className={inputCls} />
                            </div>
                        )}
                        {valRuleForm.type === 'number_range' && (
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="block font-semibold mb-1">Min</label>
                                    <input type="number" value={valRuleForm.min} onChange={(e) => setValRuleForm((p) => ({ ...p, min: e.target.value }))} className={inputCls} />
                                </div>
                                <div>
                                    <label className="block font-semibold mb-1">Max</label>
                                    <input type="number" value={valRuleForm.max} onChange={(e) => setValRuleForm((p) => ({ ...p, max: e.target.value }))} className={inputCls} />
                                </div>
                            </div>
                        )}
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={onCloseValidationModal} className="px-3 py-1.5 opacity-70 hover:underline">Cancel</button>
                            <button type="button" onClick={() => onSaveValidationRule(validationTarget, valRuleForm)} className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold">Apply Rule</button>
                        </div>
                    </div>
                </div>
            )}

            {/* 7. Named Ranges Manager */}
            {showNamedRanges && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && onCloseNamedRanges()}>
                    <div className={`${cardCls} max-w-md p-5 space-y-3 text-xs`}>
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span className="flex items-center gap-2"><Tags size={15} className="text-emerald-500" /> Named Ranges</span>
                            <button type="button" onClick={onCloseNamedRanges}><X size={15} /></button>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <input
                                type="text"
                                placeholder="Name (e.g. TAX_RATE)"
                                value={namedForm.name}
                                onChange={(e) => setNamedForm((p) => ({ ...p, name: e.target.value.replace(/[^A-Za-z0-9_]/g, '').toUpperCase() }))}
                                className={`${inputCls} font-mono`}
                            />
                            <input
                                type="text"
                                placeholder="Range (e.g. B2:B20)"
                                value={namedForm.range}
                                onChange={(e) => setNamedForm((p) => ({ ...p, range: e.target.value.toUpperCase() }))}
                                className={`${inputCls} font-mono`}
                            />
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                if (!namedForm.name || !namedForm.range) return;
                                onAddNamedRange(namedForm.name, namedForm.range);
                                setNamedForm({ name: '', range: namedForm.range });
                            }}
                            className="w-full py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                        >
                            Save Named Range (use inside =SUM(NAME))
                        </button>
                        <div className="max-h-44 overflow-y-auto space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                            {Object.entries(namedRanges || {}).length === 0 ? (
                                <div className="opacity-60 text-center py-3">No named ranges defined yet.</div>
                            ) : (
                                Object.entries(namedRanges).map(([name, range]) => (
                                    <div key={name} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800">
                                        <button type="button" onClick={() => { onJumpToTarget(name); onCloseNamedRanges(); }} className="flex items-center gap-2 hover:underline">
                                            <span className="font-mono font-bold text-emerald-500">{name}</span>
                                            <span className="font-mono opacity-60">{range}</span>
                                        </button>
                                        <button type="button" onClick={() => onDeleteNamedRange(name)} className="text-rose-500"><Trash2 size={13} /></button>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* 8. Remove Duplicates Modal */}
            {showRemoveDuplicates && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && onCloseRemoveDuplicates()}>
                    <div className={`${cardCls} max-w-md p-5 space-y-3 text-xs`}>
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span>Remove Duplicate Rows</span>
                            <button type="button" onClick={onCloseRemoveDuplicates}><X size={15} /></button>
                        </div>
                        <label className="flex items-center gap-2 cursor-pointer">
                            <input type="checkbox" checked={dupForm.hasHeader} onChange={(e) => setDupForm((p) => ({ ...p, hasHeader: e.target.checked }))} />
                            <span>Row 1 contains column headers</span>
                        </label>
                        <div>
                            <div className="font-semibold mb-1.5">Columns to compare (empty = all used columns)</div>
                            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                                {Array.from({ length: Math.min(26, colCount) }, (_, idx) => {
                                    const colL = colToLetter(idx);
                                    const checked = dupForm.cols.includes(idx);
                                    return (
                                        <button
                                            key={colL}
                                            type="button"
                                            onClick={() => setDupForm((p) => ({
                                                ...p,
                                                cols: checked ? p.cols.filter((c) => c !== idx) : [...p.cols, idx]
                                            }))}
                                            className={`px-2 py-1 rounded border font-mono ${
                                                checked ? 'bg-emerald-600 text-white border-emerald-500' : isDark ? 'border-slate-700' : 'border-slate-300'
                                            }`}
                                        >
                                            {colL}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={onCloseRemoveDuplicates} className="px-3 py-1.5 opacity-70">Cancel</button>
                            <button type="button" onClick={() => onExecuteRemoveDuplicates(dupForm)} className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold">Remove Duplicates</button>
                        </div>
                    </div>
                </div>
            )}

            {/* 9. Split Text to Columns Modal */}
            {showSplitText && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && onCloseSplitText()}>
                    <div className={`${cardCls} max-w-sm p-5 space-y-3 text-xs`}>
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span className="flex items-center gap-2"><ScissorsLineDashed size={15} className="text-emerald-500" /> Split Text to Columns</span>
                            <button type="button" onClick={onCloseSplitText}><X size={15} /></button>
                        </div>
                        <select value={splitDelimiter} onChange={(e) => setSplitDelimiter(e.target.value)} className={inputCls}>
                            <option value=",">Comma (,)</option>
                            <option value=" ">Space ( )</option>
                            <option value=";">Semicolon (;)</option>
                            <option value="\t">Tab</option>
                            <option value="custom">Custom Delimiter</option>
                        </select>
                        {splitDelimiter === 'custom' && (
                            <input type="text" value={customDelimiter} onChange={(e) => setCustomDelimiter(e.target.value)} placeholder="Delimiter" className={inputCls} />
                        )}
                        <div className="flex justify-end gap-2 pt-1">
                            <button type="button" onClick={onCloseSplitText} className="px-3 py-1.5 opacity-70">Cancel</button>
                            <button
                                type="button"
                                onClick={() => onExecuteSplitText(splitDelimiter === 'custom' ? customDelimiter : (splitDelimiter === '\\t' ? '\t' : splitDelimiter))}
                                className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                            >
                                Split Cells
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* 10. Insert Hyperlink Modal */}
            {hyperlinkModal?.isOpen && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && setHyperlinkModal(null)}>
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            onConfirmHyperlink(linkForm);
                            setHyperlinkModal(null);
                        }}
                        className={`${cardCls} max-w-sm p-5 space-y-3 text-xs`}
                    >
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span className="flex items-center gap-2"><Link2 size={15} className="text-sky-500" /> Insert Cell Hyperlink</span>
                            <button type="button" onClick={() => setHyperlinkModal(null)}><X size={15} /></button>
                        </div>
                        <div>
                            <label className="block font-semibold mb-1">Display Label</label>
                            <input type="text" value={linkForm.text} onChange={(e) => setLinkForm((p) => ({ ...p, text: e.target.value }))} placeholder="Open Reference" className={inputCls} />
                        </div>
                        <div>
                            <label className="block font-semibold mb-1">URL</label>
                            <input type="url" required value={linkForm.url} onChange={(e) => setLinkForm((p) => ({ ...p, url: e.target.value }))} placeholder="https://..." className={inputCls} autoFocus />
                        </div>
                        <div className="flex justify-end gap-2 pt-1">
                            <button type="button" onClick={() => setHyperlinkModal(null)} className="px-3 py-1.5 opacity-70">Cancel</button>
                            <button type="submit" className="px-4 py-1.5 rounded-lg bg-sky-600 text-white font-semibold">Apply Link</button>
                        </div>
                    </form>
                </div>
            )}

            {/* 11. Insert Image Modal (URL / Local Upload / Browse Cloud Files) */}
            {imageModal?.isOpen && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && setImageModal(null)}>
                    <div className={`${cardCls} max-w-md p-5 space-y-3 text-xs`}>
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span className="flex items-center gap-2"><ImageIcon size={15} className="text-emerald-500" /> Insert Image into Cell</span>
                            <button type="button" onClick={() => setImageModal(null)}><X size={15} /></button>
                        </div>
                        <div className={`grid grid-cols-2 gap-1 p-1 rounded-lg border ${isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'}`}>
                            <button
                                type="button"
                                onClick={() => setImgSourceTab('url')}
                                className={`py-1 rounded-md text-[11px] font-semibold transition ${
                                    imgSourceTab === 'url' ? 'bg-emerald-600 text-white' : 'opacity-70 hover:opacity-100'
                                }`}
                            >
                                URL / Upload
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setImgSourceTab('cloud');
                                    if (cloudImages.length === 0) loadCloudImages();
                                }}
                                className={`py-1 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1 transition ${
                                    imgSourceTab === 'cloud' ? 'bg-emerald-600 text-white' : 'opacity-70 hover:opacity-100'
                                }`}
                            >
                                <Cloud size={12} /> Browse Cloud Files
                            </button>
                        </div>

                        {imgSourceTab === 'cloud' ? (
                            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                                {cloudImagesLoading ? (
                                    <div className="py-8 text-center opacity-60">Loading Cloud images...</div>
                                ) : cloudImages.length === 0 ? (
                                    <div className="py-8 text-center opacity-60">No image files found in Cloud.</div>
                                ) : (
                                    <div className="grid grid-cols-2 gap-2">
                                        {cloudImages.map((img) => {
                                            const imgUrl = img.fileUrl || img.url || `${(api.defaults.baseURL || '/api').replace(/\/$/, '')}/documents/${img.id}/download`;
                                            return (
                                                <button
                                                    key={img.id}
                                                    type="button"
                                                    onClick={() => {
                                                        onConfirmImage(imgUrl);
                                                        setImageModal(null);
                                                    }}
                                                    className={`p-2 rounded-xl border text-left transition flex items-center gap-2 ${
                                                        isDark ? 'border-slate-800 bg-slate-950 hover:border-emerald-500' : 'border-slate-200 bg-slate-50 hover:border-emerald-500'
                                                    }`}
                                                >
                                                    <ImageIcon size={14} className="text-emerald-500 shrink-0" />
                                                    <span className="truncate font-medium">{img.name || img.fileName || 'Image'}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        ) : (
                            <>
                                <div>
                                    <label className="block font-semibold mb-1">Image URL</label>
                                    <input type="url" value={imgUrlDraft} onChange={(e) => setImgUrlDraft(e.target.value)} placeholder="https://example.com/chart.png" className={inputCls} autoFocus />
                                </div>
                                <div className="flex items-center justify-between pt-1">
                                    <label className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer flex items-center gap-1.5 ${isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'}`}>
                                        <Upload size={12} /> Upload Local Image
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={(e) => {
                                                const file = e.target.files?.[0];
                                                if (!file) return;
                                                const reader = new FileReader();
                                                reader.onload = () => {
                                                    if (typeof reader.result === 'string') {
                                                        onConfirmImage(reader.result);
                                                        setImageModal(null);
                                                    }
                                                };
                                                reader.readAsDataURL(file);
                                            }}
                                        />
                                    </label>
                                    <button
                                        type="button"
                                        disabled={!imgUrlDraft.trim()}
                                        onClick={() => {
                                            onConfirmImage(imgUrlDraft.trim());
                                            setImageModal(null);
                                        }}
                                        className="px-4 py-1.5 rounded-lg bg-emerald-600 disabled:opacity-40 text-white font-semibold"
                                    >
                                        Insert Image
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* 12. School Data Import Modal */}
            {showSchoolData && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && onCloseSchoolData()}>
                    <div className={`${cardCls} max-w-md p-5 space-y-3 text-xs`}>
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span className="flex items-center gap-2"><Database size={15} className="text-sky-500" /> Import Live Institution Dataset</span>
                            <button type="button" onClick={onCloseSchoolData}><X size={15} /></button>
                        </div>
                        <p className="opacity-70">Populate active sheet columns directly from your connected school database:</p>
                        <div className="grid grid-cols-2 gap-2">
                            {[
                                ['students', 'Students Roster'],
                                ['grades', 'Lab Grades & Marks'],
                                ['courses', 'Courses & Subjects'],
                                ['attendance', 'Attendance Summary']
                            ].map(([key, label]) => (
                                <button
                                    key={key}
                                    type="button"
                                    disabled={schoolDataLoading}
                                    onClick={() => onLoadSchoolDataset(key)}
                                    className={`p-3 rounded-xl border text-left font-semibold transition ${
                                        isDark ? 'border-slate-700 hover:border-emerald-500 hover:bg-slate-800' : 'border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/50'
                                    }`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* 13. Shortcuts & Formulas Catalog Modal */}
            {showShortcuts && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && onCloseShortcuts()}>
                    <div className={`${cardCls} max-w-3xl max-h-[82vh] flex flex-col`}>
                        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShortcutTab('shortcuts')}
                                    className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                                        shortcutTab === 'shortcuts' ? 'bg-emerald-600 text-white' : 'opacity-70'
                                    }`}
                                >
                                    <Keyboard size={13} /> Keyboard Shortcuts
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShortcutTab('formulas')}
                                    className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                                        shortcutTab === 'formulas' ? 'bg-emerald-600 text-white' : 'opacity-70'
                                    }`}
                                >
                                    <BookOpen size={13} /> Formula Catalog ({FORMULA_SUGGESTIONS.length})
                                </button>
                            </div>
                            <button type="button" onClick={onCloseShortcuts}><X size={16} /></button>
                        </div>

                        <div className="p-5 overflow-y-auto text-xs space-y-4">
                            {shortcutTab === 'shortcuts' ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {EXCEL_SHORTCUT_CATALOG.map((cat) => (
                                        <div key={cat.category} className={`p-3 rounded-xl border ${isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50'}`}>
                                            <div className="font-bold text-emerald-500 mb-2">{cat.category}</div>
                                            <div className="space-y-1.5">
                                                {cat.items.map(([k, desc]) => (
                                                    <div key={k} className="flex items-center justify-between gap-2">
                                                        <span className="opacity-80">{desc}</span>
                                                        <kbd className={`px-1.5 py-0.5 rounded font-mono text-[10px] shrink-0 ${isDark ? 'bg-slate-800 text-slate-200' : 'bg-white border border-slate-300 text-slate-700'}`}>{k}</kbd>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    {FORMULA_SUGGESTIONS.map((fn) => (
                                        <div key={fn.name} className={`p-2.5 rounded-xl border ${isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50'}`}>
                                            <div className="font-mono font-bold text-emerald-500">{fn.syntax}</div>
                                            <div className="opacity-75 text-[11px] mt-0.5">{fn.desc}</div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* 15. Print Preview Modal */}
            {/* 13. Print Preview & Integrated Print Settings */}
            {showPrintPreview && activeSheet && (() => {
                const ps = {
                    orientation: printSettings?.orientation || 'landscape',
                    paperSize: printSettings?.paperSize || 'A4',
                    margins: printSettings?.margins || 'normal',
                    scale: printSettings?.scale || '100',
                    scope: printSettings?.scope || 'active',
                    showGridlines: printSettings?.showGridlines !== false,
                    showHeaders: Boolean(printSettings?.showHeaders)
                };
                const marginPad = ps.margins === 'narrow' ? '14px' : ps.margins === 'wide' ? '36px' : '24px';
                const targetSheets = ps.scope === 'all' && sheets.length > 0 ? sheets : [activeSheet];

                const selBounds = (() => {
                    if (ps.scope !== 'selected' || !selectionRange?.start || !selectionRange?.end) return null;
                    const a = parseCellCoord(selectionRange.start);
                    const b = parseCellCoord(selectionRange.end);
                    if (!a || !b) return null;
                    return {
                        minC: Math.min(a.col, b.col),
                        maxC: Math.max(a.col, b.col),
                        minR: Math.min(a.row, b.row),
                        maxR: Math.max(a.row, b.row)
                    };
                })();

                return (
                    <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && onClosePrintPreview()}>
                        <style>{`
                            @media print {
                                body * { visibility: hidden !important; }
                                .labsheets-print-area, .labsheets-print-area * { visibility: visible !important; }
                                .labsheets-print-area { position: fixed !important; left: 0 !important; top: 0 !important; width: 100% !important; box-shadow: none !important; margin: 0 !important; }
                                @page { size: ${ps.paperSize} ${ps.orientation}; margin: ${ps.margins === 'narrow' ? '8mm' : ps.margins === 'wide' ? '22mm' : '14mm'}; }
                            }
                        `}</style>
                        <div className={`${cardCls} max-w-5xl max-h-[90vh] flex flex-col`}>
                            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                                <span className="font-bold text-sm flex items-center gap-2"><Printer size={15} className="text-indigo-500" /> Print Preview &amp; Page Setup — {title}</span>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => window.print()}
                                        className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-1.5"
                                    >
                                        <Printer size={13} /> Print / Save PDF
                                    </button>
                                    <button type="button" onClick={onClosePrintPreview}><X size={16} /></button>
                                </div>
                            </div>

                            {/* Integrated Page Setup & Print Options Bar */}
                            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-[11px]">
                                <div>
                                    <label className="block opacity-65 font-semibold mb-0.5">Orientation</label>
                                    <select value={ps.orientation} onChange={(e) => onUpdatePrintSettings?.({ orientation: e.target.value })} className={inputCls}>
                                        <option value="landscape">Landscape</option>
                                        <option value="portrait">Portrait</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block opacity-65 font-semibold mb-0.5">Paper Size</label>
                                    <select value={ps.paperSize} onChange={(e) => onUpdatePrintSettings?.({ paperSize: e.target.value })} className={inputCls}>
                                        <option value="A4">A4</option>
                                        <option value="Letter">Letter</option>
                                        <option value="Legal">Legal</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block opacity-65 font-semibold mb-0.5">Margins</label>
                                    <select value={ps.margins} onChange={(e) => onUpdatePrintSettings?.({ margins: e.target.value })} className={inputCls}>
                                        <option value="normal">Normal</option>
                                        <option value="narrow">Narrow</option>
                                        <option value="wide">Wide</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block opacity-65 font-semibold mb-0.5">Scale / Fit</label>
                                    <select value={ps.scale} onChange={(e) => onUpdatePrintSettings?.({ scale: e.target.value })} className={inputCls}>
                                        <option value="100">100% (Actual)</option>
                                        <option value="fitWidth">Fit All Cols</option>
                                        <option value="75">75%</option>
                                        <option value="50">50%</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block opacity-65 font-semibold mb-0.5">Print Area</label>
                                    <select value={ps.scope} onChange={(e) => onUpdatePrintSettings?.({ scope: e.target.value })} className={inputCls}>
                                        <option value="active">Active Sheet</option>
                                        <option value="selected">Selected Range</option>
                                        <option value="all">Entire Workbook</option>
                                    </select>
                                </div>
                                <label className="flex items-center gap-1.5 pt-4 cursor-pointer select-none">
                                    <input type="checkbox" checked={ps.showGridlines} onChange={(e) => onUpdatePrintSettings?.({ showGridlines: e.target.checked })} className="rounded accent-indigo-600" />
                                    <span className="font-medium">Gridlines</span>
                                </label>
                                <label className="flex items-center gap-1.5 pt-4 cursor-pointer select-none">
                                    <input type="checkbox" checked={ps.showHeaders} onChange={(e) => onUpdatePrintSettings?.({ showHeaders: e.target.checked })} className="rounded accent-indigo-600" />
                                    <span className="font-medium">Row/Col Headers</span>
                                </label>
                            </div>

                            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-2 text-xs">
                                <input
                                    type="text"
                                    placeholder="Header Left"
                                    value={headerFooter?.headerLeft || ''}
                                    onChange={(e) => setHeaderFooter?.((p) => ({ ...p, headerLeft: e.target.value }))}
                                    className={inputCls}
                                />
                                <input
                                    type="text"
                                    placeholder="Header Center"
                                    value={headerFooter?.headerCenter || ''}
                                    onChange={(e) => setHeaderFooter?.((p) => ({ ...p, headerCenter: e.target.value }))}
                                    className={inputCls}
                                />
                                <input
                                    type="text"
                                    placeholder="Footer Note"
                                    value={headerFooter?.footerLeft || ''}
                                    onChange={(e) => setHeaderFooter?.((p) => ({ ...p, footerLeft: e.target.value }))}
                                    className={inputCls}
                                />
                            </div>
                            <div className="flex-1 overflow-auto p-6 bg-slate-200 dark:bg-slate-950">
                                <div
                                    style={{
                                        padding: marginPad,
                                        zoom: ps.scale === '75' ? 0.75 : ps.scale === '50' ? 0.5 : 1
                                    }}
                                    className={`labsheets-print-area mx-auto bg-white text-slate-900 shadow-lg overflow-auto ${
                                        ps.orientation === 'landscape' ? 'max-w-4xl' : 'max-w-2xl'
                                    }`}
                                >
                                    <div className="flex justify-between text-[10px] text-slate-500 pb-2 mb-3 border-b border-slate-300">
                                        <span>{headerFooter?.headerLeft || title}</span>
                                        <span>{headerFooter?.headerCenter || activeSheet.name}</span>
                                        <span>{new Date().toLocaleDateString()}</span>
                                    </div>
                                    {targetSheets.map((sh, sIdx) => {
                                        const cMap = sh.cells || {};
                                        let minR = 1; let maxR = 25; let minC = 0; let maxC = 8;
                                        if (selBounds && sIdx === 0) {
                                            minR = selBounds.minR; maxR = selBounds.maxR; minC = selBounds.minC; maxC = selBounds.maxC;
                                        } else {
                                            let found = false;
                                            Object.keys(cMap).forEach((k) => {
                                                const cp = parseCellCoord(k);
                                                if (!cp) return;
                                                if (!found) {
                                                    minR = maxR = cp.row; minC = maxC = cp.col; found = true;
                                                } else {
                                                    maxR = Math.max(maxR, cp.row); maxC = Math.max(maxC, cp.col);
                                                }
                                            });
                                            maxR = Math.min(80, Math.max(minR + 8, maxR));
                                            maxC = Math.min(25, Math.max(minC + 5, maxC));
                                        }
                                        return (
                                            <div key={sh.name || sIdx} className={sIdx > 0 ? 'mt-6 pt-4 border-t border-slate-300' : ''}>
                                                {targetSheets.length > 1 && (
                                                    <div className="text-[11px] font-bold text-slate-700 mb-1.5">{sh.name}</div>
                                                )}
                                                <table className={`w-full border-collapse text-[11px] ${ps.scale === 'fitWidth' ? 'table-fixed' : ''}`}>
                                                    {ps.showHeaders && (
                                                        <thead>
                                                            <tr>
                                                                <th className="border border-slate-300 bg-slate-100 px-1 py-0.5 w-8 text-[10px]" />
                                                                {Array.from({ length: maxC - minC + 1 }, (_, ci) => (
                                                                    <th key={ci} className="border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold">
                                                                        {colToLetter(minC + ci)}
                                                                    </th>
                                                                ))}
                                                            </tr>
                                                        </thead>
                                                    )}
                                                    <tbody>
                                                        {Array.from({ length: maxR - minR + 1 }, (_, ri) => {
                                                            const r = minR + ri;
                                                            return (
                                                                <tr key={r}>
                                                                    {ps.showHeaders && (
                                                                        <td className="border border-slate-300 bg-slate-100 px-1 py-0.5 text-center text-[10px] font-semibold">
                                                                            {r}
                                                                        </td>
                                                                    )}
                                                                    {Array.from({ length: maxC - minC + 1 }, (_, ci) => {
                                                                        const c = minC + ci;
                                                                        const k = `${colToLetter(c)}${r}`;
                                                                        const cell = cMap[k];
                                                                        if (cell?.isMergedChild) return null;
                                                                        return (
                                                                            <td
                                                                                key={k}
                                                                                colSpan={cell?.colSpan > 1 ? cell.colSpan : undefined}
                                                                                rowSpan={cell?.rowSpan > 1 ? cell.rowSpan : undefined}
                                                                                style={{
                                                                                    backgroundColor: cell?.bg,
                                                                                    color: cell?.color,
                                                                                    fontWeight: cell?.bold ? '700' : '400',
                                                                                    textAlign: cell?.align || undefined
                                                                                }}
                                                                                className={`${ps.showGridlines ? 'border border-slate-300' : ''} px-1.5 py-1 truncate max-w-[140px]`}
                                                                            >
                                                                                {formatCellDisplayValue(cell)}
                                                                            </td>
                                                                        );
                                                                    })}
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        );
                                    })}
                                    {headerFooter?.footerLeft && (
                                        <div className="text-[10px] text-slate-500 pt-3 mt-3 border-t border-slate-300">
                                            {headerFooter.footerLeft}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* 14. Excel-Style Row Record Data Entry Form */}
            {showDataEntryForm && (() => {
                const cells = activeSheet?.cells || {};
                const headers = [];
                for (let c = 0; c < Math.min(colCount || 26, 26); c++) {
                    const colL = colToLetter(c);
                    const hdrVal = cells[`${colL}1`]?.val;
                    const hasDataInCol = Object.keys(cells).some((k) => {
                        const cp = parseCellCoord(k);
                        return cp && cp.col === c && cells[k]?.val !== undefined && cells[k]?.val !== '';
                    });
                    if (hdrVal || hasDataInCol || c < 6) {
                        headers.push({ c, colL, label: hdrVal ? String(hdrVal) : `Column ${colL}` });
                    }
                }
                let lastUsedRow = 2;
                Object.keys(cells).forEach((k) => {
                    const cp = parseCellCoord(k);
                    if (cp && cp.row > lastUsedRow && cells[k]?.val !== undefined && cells[k]?.val !== '') {
                        lastUsedRow = cp.row;
                    }
                });

                const commitFormRecord = () => {
                    if (!onCommitCellChanges) return;
                    const patch = {};
                    headers.forEach(({ colL }) => {
                        const coord = `${colL}${formRowIdx}`;
                        const existing = cells[coord];
                        const draft = formDrafts[colL] ?? '';
                        const parsed = parseTypedCellInput(draft, existing);
                        if (parsed.cleared) {
                            if (existing) {
                                const cleared = { ...existing, val: '', textPrefixQuote: false };
                                delete cleared.formula;
                                patch[coord] = cleared;
                            }
                        } else if (parsed.formula) {
                            patch[coord] = { formula: parsed.formula, textPrefixQuote: false };
                        } else {
                            patch[coord] = parsed;
                        }
                    });
                    if (Object.keys(patch).length > 0) onCommitCellChanges(patch);
                };

                return (
                    <div className={overlayCls} onClick={onCloseDataEntryForm}>
                        <div className={`${cardCls} max-w-lg`} onClick={(e) => e.stopPropagation()}>
                            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                                <span className="font-bold text-sm flex items-center gap-2">
                                    <Layers size={15} className="text-emerald-500" />
                                    {activeSheet?.name || 'Sheet1'} — Data Entry Form
                                </span>
                                <div className="flex items-center gap-2 text-xs">
                                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 font-mono font-bold">
                                        Row {formRowIdx} / {Math.max(lastUsedRow, formRowIdx)}
                                    </span>
                                    <button type="button" onClick={onCloseDataEntryForm}><X size={15} /></button>
                                </div>
                            </div>

                            <div className="p-4 max-h-[60vh] overflow-y-auto space-y-2.5 text-xs">
                                {headers.map(({ colL, label }) => {
                                    const coord = `${colL}${formRowIdx}`;
                                    const valRule = activeSheet?.validation?.[coord] || activeSheet?.validation?.[`${colL}2`];
                                    return (
                                        <div key={colL} className="grid grid-cols-12 items-center gap-2">
                                            <label className="col-span-4 font-semibold truncate text-right pr-2 opacity-80" title={label}>
                                                {label}
                                            </label>
                                            <div className="col-span-8">
                                                {valRule?.type === 'list' && Array.isArray(valRule.items) ? (
                                                    <select
                                                        value={formDrafts[colL] ?? ''}
                                                        onChange={(e) => setFormDrafts((p) => ({ ...p, [colL]: e.target.value }))}
                                                        className={inputCls}
                                                    >
                                                        <option value="">-- Select --</option>
                                                        {valRule.items.map((opt) => (
                                                            <option key={opt} value={opt}>{opt}</option>
                                                        ))}
                                                    </select>
                                                ) : (
                                                    <input
                                                        type="text"
                                                        value={formDrafts[colL] ?? ''}
                                                        onChange={(e) => setFormDrafts((p) => ({ ...p, [colL]: e.target.value }))}
                                                        placeholder={`${coord}...`}
                                                        className={inputCls}
                                                    />
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        disabled={formRowIdx <= 2}
                                        onClick={() => { commitFormRecord(); setFormRowIdx((r) => Math.max(2, r - 1)); }}
                                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                                    >
                                        Find Prev
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { commitFormRecord(); setFormRowIdx((r) => Math.min(rowCount || 1000, r + 1)); }}
                                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700"
                                    >
                                        Find Next
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { commitFormRecord(); setFormRowIdx(Math.min(rowCount || 1000, lastUsedRow + 1)); }}
                                        className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold"
                                    >
                                        New Record
                                    </button>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            commitFormRecord();
                                            onCloseDataEntryForm?.();
                                        }}
                                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                                    >
                                        Save &amp; Close
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* 15. Inline Open Cloud Workbook Dialog (without leaving LabSheets) */}
            {showCloudOpenModal && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && onCloseCloudOpenModal?.()}>
                    <div className={`${cardCls} max-w-lg p-5 space-y-3 text-xs`}>
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span className="flex items-center gap-2"><Cloud size={15} className="text-sky-500" /> Open Cloud Spreadsheet</span>
                            <button type="button" onClick={onCloseCloudOpenModal}><X size={15} /></button>
                        </div>
                        <div className="relative">
                            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
                            <input
                                type="text"
                                value={cloudDocsQuery}
                                onChange={(e) => setCloudDocsQuery(e.target.value)}
                                placeholder="Search workbooks & uploaded .xlsx / .csv files..."
                                className={`${inputCls} pl-8`}
                                autoFocus
                            />
                        </div>
                        <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
                            {cloudDocsLoading ? (
                                <div className="py-10 text-center opacity-60">Loading Cloud spreadsheets...</div>
                            ) : cloudDocsList.filter((d) => !cloudDocsQuery.trim() || String(d.title || '').toLowerCase().includes(cloudDocsQuery.trim().toLowerCase())).length === 0 ? (
                                <div className="py-10 text-center opacity-60">No matching Cloud spreadsheets found.</div>
                            ) : (
                                cloudDocsList
                                    .filter((d) => !cloudDocsQuery.trim() || String(d.title || '').toLowerCase().includes(cloudDocsQuery.trim().toLowerCase()))
                                    .map((item) => (
                                        <button
                                            key={`${item.source}-${item.id}`}
                                            type="button"
                                            onClick={() => onOpenCloudDoc?.(item)}
                                            className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition ${
                                                isDark ? 'border-slate-800 bg-slate-950 hover:border-emerald-500' : 'border-slate-200 bg-slate-50 hover:border-emerald-500'
                                            }`}
                                        >
                                            <div className="min-w-0 flex-1">
                                                <div className="font-semibold truncate">{item.title}</div>
                                                <div className="text-[10px] opacity-60">
                                                    {item.source}{item.updated_at ? ` • ${new Date(item.updated_at).toLocaleDateString()}` : ''}
                                                </div>
                                            </div>
                                            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 font-semibold text-[10px] shrink-0">
                                                Open Tab
                                            </span>
                                        </button>
                                    ))
                            )}
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
