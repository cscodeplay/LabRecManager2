'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
    Undo2, Redo2, Paintbrush, Eraser, Bold, Italic, Underline, Strikethrough,
    Baseline, PaintBucket, Grid, AlignLeft, AlignCenter, AlignRight,
    AlignVerticalJustifyStart, AlignVerticalJustifyCenter, AlignVerticalJustifyEnd,
    WrapText, Combine, Hash, Snowflake, Filter, ArrowUpAZ, ArrowDownZA,
    Sigma, BarChart2, Link2, Image as ImageIcon, MessageSquare, Layers,
    ShieldCheck, MoreHorizontal, ChevronDown, Eye, Sparkles, Type,
    LayoutTemplate, Sliders, Scissors, Table2, Ruler
} from 'lucide-react';
import { EXCEL_FONT_FAMILIES } from '../utils/sheetHelpers';

const TEXT_SWATCHES = [
    '#0f172a', '#334155', '#64748b', '#dc2626', '#ea580c',
    '#ca8a04', '#16a34a', '#0891b2', '#2563eb', '#7c3aed', '#db2777', '#ffffff'
];

const FILL_SWATCHES = [
    '#ffffff', '#f8fafc', '#f1f5f9', '#fee2e2', '#ffedd5',
    '#fef3c7', '#dcfce7', '#d1fae5', '#e0f2fe', '#e0e7ff', '#ede9fe', '#fce7f3'
];

const BORDER_SWATCHES = [
    '#0f172a', '#334155', '#64748b', '#94a3b8', '#ffffff',
    '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#0891b2', '#2563eb', '#7c3aed'
];

function BorderPresetSvg({ preset }) {
    const faint = 'currentColor';
    const faintOp = 0.22;
    const stroke = 'currentColor';
    return (
        <svg viewBox="0 0 18 18" className="w-[18px] h-[18px]" fill="none">
            {/* Faint inner guide */}
            <rect x="2" y="2" width="14" height="14" stroke={faint} strokeOpacity={faintOp} strokeWidth="1" strokeDasharray="1.5 1.5" />
            <line x1="9" y1="2" x2="9" y2="16" stroke={faint} strokeOpacity={faintOp} strokeWidth="1" strokeDasharray="1.5 1.5" />
            <line x1="2" y1="9" x2="16" y2="9" stroke={faint} strokeOpacity={faintOp} strokeWidth="1" strokeDasharray="1.5 1.5" />

            {preset === 'all' && (
                <>
                    <rect x="2" y="2" width="14" height="14" stroke={stroke} strokeWidth="1.5" />
                    <line x1="9" y1="2" x2="9" y2="16" stroke={stroke} strokeWidth="1.3" />
                    <line x1="2" y1="9" x2="16" y2="9" stroke={stroke} strokeWidth="1.3" />
                </>
            )}
            {preset === 'inner' && (
                <>
                    <line x1="9" y1="2" x2="9" y2="16" stroke={stroke} strokeWidth="1.5" />
                    <line x1="2" y1="9" x2="16" y2="9" stroke={stroke} strokeWidth="1.5" />
                </>
            )}
            {preset === 'inside-h' && <line x1="2" y1="9" x2="16" y2="9" stroke={stroke} strokeWidth="1.6" />}
            {preset === 'inside-v' && <line x1="9" y1="2" x2="9" y2="16" stroke={stroke} strokeWidth="1.6" />}
            {preset === 'outer' && <rect x="2" y="2" width="14" height="14" stroke={stroke} strokeWidth="1.6" />}
            {preset === 'thick-outer' && <rect x="2" y="2" width="14" height="14" stroke={stroke} strokeWidth="2.4" />}
            {preset === 'left' && <line x1="2.5" y1="2" x2="2.5" y2="16" stroke={stroke} strokeWidth="1.8" />}
            {preset === 'top' && <line x1="2" y1="2.5" x2="16" y2="2.5" stroke={stroke} strokeWidth="1.8" />}
            {preset === 'right' && <line x1="15.5" y1="2" x2="15.5" y2="16" stroke={stroke} strokeWidth="1.8" />}
            {preset === 'bottom' && <line x1="2" y1="15.5" x2="16" y2="15.5" stroke={stroke} strokeWidth="1.8" />}
            {preset === 'thick-bottom' && <line x1="2" y1="15" x2="16" y2="15" stroke={stroke} strokeWidth="2.5" />}
            {preset === 'top-double-bottom' && (
                <>
                    <line x1="2" y1="2.5" x2="16" y2="2.5" stroke={stroke} strokeWidth="1.4" />
                    <line x1="2" y1="13.5" x2="16" y2="13.5" stroke={stroke} strokeWidth="1.2" />
                    <line x1="2" y1="16" x2="16" y2="16" stroke={stroke} strokeWidth="1.2" />
                </>
            )}
            {preset === 'none' && (
                <line x1="3" y1="15" x2="15" y2="3" stroke="#ef4444" strokeWidth="1.6" />
            )}
        </svg>
    );
}

/**
 * Viewport-aware popover anchored beneath a trigger button so right-side
 * ribbon menus never clip horizontally off-screen.
 */
function ToolbarPopover({ isOpen, onClose, triggerRef, isDark, widthClass = 'w-56', children }) {
    const [alignRight, setAlignRight] = useState(false);
    const popRef = useRef(null);

    useEffect(() => {
        if (!isOpen) return undefined;
        if (triggerRef?.current && typeof window !== 'undefined') {
            const rect = triggerRef.current.getBoundingClientRect();
            setAlignRight(rect.left + 240 > window.innerWidth - 12);
        }
        const onDocDown = (e) => {
            if (
                popRef.current &&
                !popRef.current.contains(e.target) &&
                (!triggerRef?.current || !triggerRef.current.contains(e.target))
            ) {
                onClose();
            }
        };
        document.addEventListener('mousedown', onDocDown);
        return () => document.removeEventListener('mousedown', onDocDown);
    }, [isOpen, onClose, triggerRef]);

    if (!isOpen) return null;

    return (
        <div
            ref={popRef}
            className={`absolute top-full mt-1 ${alignRight ? 'right-0' : 'left-0'} ${widthClass} rounded-xl border shadow-2xl p-2 z-50 ${
                isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
            }`}
        >
            {children}
        </div>
    );
}

/**
 * Symmetrical, minimalist icon-only ribbon (zero horizontal scroll overflow).
 * Follows WAI-ARIA toolbar pattern: role="toolbar", role="group", vertical role="separator",
 * aria-pressed strictly on state toggles, aria-disabled on read-only actions,
 * and ResizeObserver-backed responsive "..." More overflow cluster.
 */
export default function MinimalIconRibbon({
    isDark,
    canEdit,
    activeCellData,
    canUndo,
    canRedo,
    formatPainterActive,
    showGridlines,
    autoFilterActive,
    activeFilterCount = 0,
    freezeRows,
    freezeCols,
    hasDocId,
    ribbonMode = 'simplified',
    onToggleRibbonMode,
    viewMode = 'normal',
    showRulers = true,
    onSetViewMode,
    onToggleRulers,
    onOpenPrintMargins,
    onOpenHeaderFooter,
    // Callbacks
    onUndo,
    onRedo,
    onToggleFormatPainter,
    onClearFormatting,
    onApplyCellStyle,
    onApplyPreset,
    onApplyBorders,
    onToggleMerge,
    onAdjustDecimals,
    onSetFreeze,
    onFreezeToSelection,
    onToggleGridlines,
    onToggleAutoFilter,
    onClearAllFilters,
    onSortColumn,
    onAutoSum,
    onCreateChartFromSelection,
    onOpenHyperlinkModal,
    onOpenImageModal,
    onAddCommentAtCell,
    onOpenCondFormatModal,
    onOpenValidationModal
}) {
    const [openPop, setOpenPop] = useState(null);
    const [compactTier, setCompactTier] = useState(0); // 0 = full, 1 = fold last 2 groups, 2 = fold last 4 groups
    const [borderColor, setBorderColor] = useState('#334155');
    const [borderStyle, setBorderStyle] = useState('thin');
    const toolbarRef = useRef(null);
    const triggerRefs = useRef({});

    useEffect(() => {
        if (typeof ResizeObserver === 'undefined' || !toolbarRef.current) return undefined;
        const obs = new ResizeObserver((entries) => {
            const w = entries[0]?.contentRect?.width || 1200;
            if (w < 680) setCompactTier(2);
            else if (w < 920) setCompactTier(1);
            else setCompactTier(0);
        });
        obs.observe(toolbarRef.current);
        return () => obs.disconnect();
    }, []);

    const closePop = useCallback(() => setOpenPop(null), []);

    const btnBase = `h-7 min-w-[28px] px-1 rounded-md flex items-center justify-center gap-0.5 text-xs transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
        isDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
    }`;
    const btnActive = isDark ? 'bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/40' : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-300';
    const sepCls = `h-4 w-px mx-0.5 shrink-0 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`;

    const guardEdit = (fn) => () => {
        if (!canEdit) return;
        fn?.();
    };

    const handleToolbarKeyDown = (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const buttons = Array.from(toolbarRef.current?.querySelectorAll('button') || []);
        const idx = buttons.indexOf(document.activeElement);
        if (idx === -1 || buttons.length === 0) return;
        e.preventDefault();
        const nextIdx = e.key === 'ArrowRight'
            ? (idx + 1) % buttons.length
            : (idx - 1 + buttons.length) % buttons.length;
        buttons[nextIdx]?.focus();
    };

    const fontSize = String(activeCellData?.fontSize || '12');
    const fontFamily = String(activeCellData?.fontFamily || '');
    const fontFamilyLabel = EXCEL_FONT_FAMILIES.find((f) => f.value === fontFamily)?.label || fontFamily || 'Font';
    const isMerged = Boolean(activeCellData?.colSpan > 1 || activeCellData?.rowSpan > 1);

    const renderRulesGroup = (
        <div role="group" aria-label="Rules and validation" className="flex items-center gap-0.5 shrink-0">
            <button
                type="button"
                aria-label="Conditional formatting rules"
                aria-disabled={!canEdit}
                title="Conditional Formatting"
                onClick={guardEdit(onOpenCondFormatModal)}
                className={`${btnBase} ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
            >
                <Layers size={14} />
            </button>
            <button
                type="button"
                aria-label="Data validation rules"
                aria-disabled={!canEdit}
                title="Data Validation"
                onClick={guardEdit(onOpenValidationModal)}
                className={`${btnBase} ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
            >
                <ShieldCheck size={14} />
            </button>
        </div>
    );

    const renderInsertGroup = (
        <div role="group" aria-label="Insert elements" className="flex items-center gap-0.5 shrink-0">
            <button
                type="button"
                aria-label="AutoSum"
                aria-disabled={!canEdit}
                title="AutoSum (Alt+=)"
                onClick={guardEdit(onAutoSum)}
                className={`${btnBase} ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
            >
                <Sigma size={14} />
            </button>
            <button
                type="button"
                aria-label="Insert chart"
                title="Insert Chart from Selection"
                onClick={onCreateChartFromSelection}
                className={btnBase}
            >
                <BarChart2 size={14} />
            </button>
            <button
                type="button"
                aria-label="Insert hyperlink"
                aria-disabled={!canEdit}
                title="Insert Cell Hyperlink"
                onClick={guardEdit(onOpenHyperlinkModal)}
                className={`${btnBase} ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
            >
                <Link2 size={14} />
            </button>
            <button
                type="button"
                aria-label="Insert image"
                aria-disabled={!canEdit}
                title="Insert Image into Cell"
                onClick={guardEdit(onOpenImageModal)}
                className={`${btnBase} ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
            >
                <ImageIcon size={14} />
            </button>
            <button
                type="button"
                aria-label="Add comment"
                aria-disabled={!hasDocId}
                title="Add Comment (Ctrl+Alt+M)"
                onClick={() => hasDocId && onAddCommentAtCell?.()}
                className={`${btnBase} ${!hasDocId ? 'opacity-40 cursor-not-allowed' : ''}`}
            >
                <MessageSquare size={14} />
            </button>
        </div>
    );

    const renderDataViewGroup = (
        <div role="group" aria-label="Sheet view, freeze, and sort" className="flex items-center gap-0.5 shrink-0">
            {/* Freeze Panes */}
            <div className="relative">
                <button
                    ref={(el) => { triggerRefs.current.freeze = el; }}
                    type="button"
                    aria-label="Freeze panes"
                    aria-expanded={openPop === 'freeze'}
                    title="Freeze Rows & Columns"
                    onClick={() => setOpenPop(openPop === 'freeze' ? null : 'freeze')}
                    className={`${btnBase} ${freezeRows > 0 || freezeCols > 0 ? btnActive : ''}`}
                >
                    <Snowflake size={14} />
                    <ChevronDown size={10} />
                </button>
                <ToolbarPopover
                    isOpen={openPop === 'freeze'}
                    onClose={closePop}
                    triggerRef={{ current: triggerRefs.current.freeze }}
                    isDark={isDark}
                    widthClass="w-52"
                >
                    <div className="space-y-0.5 text-xs">
                        <button type="button" onClick={() => { onSetFreeze(0, 0); closePop(); }} className={`w-full text-left px-2.5 py-1.5 rounded-md ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Unfreeze All Panes</button>
                        <button type="button" onClick={() => { onSetFreeze(1, 0); closePop(); }} className={`w-full text-left px-2.5 py-1.5 rounded-md ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Freeze Header Row (Row 1)</button>
                        <button type="button" onClick={() => { onSetFreeze(0, 1); closePop(); }} className={`w-full text-left px-2.5 py-1.5 rounded-md ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Freeze First Column (Col A)</button>
                        <button type="button" onClick={() => { onSetFreeze(1, 1); closePop(); }} className={`w-full text-left px-2.5 py-1.5 rounded-md ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Freeze Header + First Col</button>
                        <button type="button" onClick={() => { onFreezeToSelection?.(); closePop(); }} className={`w-full text-left px-2.5 py-1.5 rounded-md font-semibold text-emerald-500 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Freeze Up To Active Cell</button>
                    </div>
                </ToolbarPopover>
            </div>

            {/* Gridlines toggle */}
            <button
                type="button"
                aria-label="Toggle gridlines"
                aria-pressed={Boolean(showGridlines)}
                title="Toggle Gridlines"
                onClick={onToggleGridlines}
                className={`${btnBase} ${showGridlines ? btnActive : ''}`}
            >
                <Eye size={14} />
            </button>

            {/* Workbook Views & Print Setup Popover */}
            {onSetViewMode && (
                <div className="relative">
                    <button
                        ref={(el) => { triggerRefs.current.wbview = el; }}
                        type="button"
                        aria-label="Workbook views, margins and headers"
                        aria-expanded={openPop === 'wbview'}
                        title="Workbook Views, Rulers, Print Margins & Headers/Footers"
                        onClick={() => setOpenPop(openPop === 'wbview' ? null : 'wbview')}
                        className={`${btnBase} ${viewMode !== 'normal' ? btnActive : ''}`}
                    >
                        <LayoutTemplate size={14} />
                        <ChevronDown size={10} />
                    </button>
                    <ToolbarPopover
                        isOpen={openPop === 'wbview'}
                        onClose={closePop}
                        triggerRef={{ current: triggerRefs.current.wbview }}
                        isDark={isDark}
                        widthClass="w-56"
                    >
                        <div className="space-y-0.5 text-xs">
                            <div className="text-[10px] font-bold uppercase opacity-60 px-2 py-0.5">Workbook Views</div>
                            <button
                                type="button"
                                onClick={() => { onSetViewMode('normal'); closePop(); }}
                                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md ${
                                    viewMode === 'normal'
                                        ? 'bg-emerald-600 text-white font-semibold'
                                        : isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                                }`}
                            >
                                <Table2 size={13} /> Normal View
                            </button>
                            <button
                                type="button"
                                onClick={() => { onSetViewMode('page_layout'); closePop(); }}
                                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md ${
                                    viewMode === 'page_layout'
                                        ? 'bg-emerald-600 text-white font-semibold'
                                        : isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                                }`}
                            >
                                <LayoutTemplate size={13} /> Page Layout View
                            </button>
                            <button
                                type="button"
                                onClick={() => { onSetViewMode('page_break'); closePop(); }}
                                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md ${
                                    viewMode === 'page_break'
                                        ? 'bg-emerald-600 text-white font-semibold'
                                        : isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                                }`}
                            >
                                <Scissors size={13} /> Page Break Preview
                            </button>
                            <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                            {onToggleRulers && (
                                <button
                                    type="button"
                                    onClick={() => { onToggleRulers(); closePop(); }}
                                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md ${
                                        isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                                    }`}
                                >
                                    <span className="flex items-center gap-2"><Ruler size={13} /> Show Rulers</span>
                                    {showRulers && <span className="text-[10px] font-bold text-emerald-500">ON</span>}
                                </button>
                            )}
                            {onOpenPrintMargins && (
                                <button
                                    type="button"
                                    onClick={() => { onOpenPrintMargins(); closePop(); }}
                                    className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md ${
                                        isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                                    }`}
                                >
                                    <Sliders size={13} className="text-indigo-500" /> Print Margins View...
                                </button>
                            )}
                            {onOpenHeaderFooter && (
                                <button
                                    type="button"
                                    onClick={() => { onOpenHeaderFooter(); closePop(); }}
                                    className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md ${
                                        isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                                    }`}
                                >
                                    <LayoutTemplate size={13} className="text-sky-500" /> Headers &amp; Footers...
                                </button>
                            )}
                        </div>
                    </ToolbarPopover>
                </div>
            )}

            {/* AutoFilter toggle + active filter clear pill */}
            <button
                type="button"
                aria-label="Toggle Row 1 AutoFilter"
                aria-pressed={Boolean(autoFilterActive)}
                title="Row 1 AutoFilter (Ctrl+Shift+L)"
                onClick={onToggleAutoFilter}
                className={`${btnBase} ${autoFilterActive ? btnActive : ''}`}
            >
                <Filter size={14} />
                {activeFilterCount > 0 && (
                    <span className="ml-0.5 px-1 rounded-full bg-emerald-600 text-white text-[9px] font-bold leading-tight">
                        {activeFilterCount}
                    </span>
                )}
            </button>
            {activeFilterCount > 0 && onClearAllFilters && (
                <button
                    type="button"
                    onClick={onClearAllFilters}
                    title="Clear all active column filters"
                    className="px-1.5 py-0.5 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 text-[10px] font-bold transition"
                >
                    Reset Filter
                </button>
            )}

            {/* Grouped Sort Popover */}
            <div className="relative">
                <button
                    ref={(el) => { triggerRefs.current.sort = el; }}
                    type="button"
                    aria-label="Sort column"
                    aria-expanded={openPop === 'sort'}
                    aria-disabled={!canEdit}
                    title="Sort Active Column"
                    onClick={() => canEdit && setOpenPop(openPop === 'sort' ? null : 'sort')}
                    className={`${btnBase} ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
                >
                    <ArrowUpAZ size={14} />
                    <ChevronDown size={10} />
                </button>
                <ToolbarPopover
                    isOpen={openPop === 'sort'}
                    onClose={closePop}
                    triggerRef={{ current: triggerRefs.current.sort }}
                    isDark={isDark}
                    widthClass="w-44"
                >
                    <div className="space-y-0.5 text-xs">
                        <button type="button" onClick={() => { onSortColumn('asc'); closePop(); }} className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                            <ArrowUpAZ size={13} /> Sort A → Z
                        </button>
                        <button type="button" onClick={() => { onSortColumn('desc'); closePop(); }} className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
                            <ArrowDownZA size={13} /> Sort Z → A
                        </button>
                    </div>
                </ToolbarPopover>
            </div>
        </div>
    );

    return (
        <div
            ref={toolbarRef}
            role="toolbar"
            aria-label="Spreadsheet formatting toolbar"
            onKeyDown={handleToolbarKeyDown}
            className={`px-2 ${ribbonMode === 'classic' ? 'py-1.5' : 'py-1'} border-b flex items-center justify-center gap-0.5 select-none relative z-[55] shrink-0 ${
                isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200'
            }`}
        >
            {/* 1. Undo / Redo + Format Brush */}
            <div role="group" aria-label="History and format brush" className="flex items-center gap-0.5 shrink-0">
                <button
                    type="button"
                    aria-label="Undo"
                    aria-disabled={!canEdit || !canUndo}
                    title="Undo (Ctrl+Z)"
                    onClick={() => canEdit && canUndo && onUndo()}
                    className={`${btnBase} ${!canEdit || !canUndo ? 'opacity-35 cursor-not-allowed' : ''}`}
                >
                    <Undo2 size={14} />
                </button>
                <button
                    type="button"
                    aria-label="Redo"
                    aria-disabled={!canEdit || !canRedo}
                    title="Redo (Ctrl+Y)"
                    onClick={() => canEdit && canRedo && onRedo()}
                    className={`${btnBase} ${!canEdit || !canRedo ? 'opacity-35 cursor-not-allowed' : ''}`}
                >
                    <Redo2 size={14} />
                </button>
                <button
                    type="button"
                    aria-label="Format painter"
                    aria-pressed={Boolean(formatPainterActive)}
                    aria-disabled={!canEdit}
                    title="Format Painter"
                    onClick={guardEdit(onToggleFormatPainter)}
                    className={`${btnBase} ${formatPainterActive ? btnActive : ''} ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
                >
                    <Paintbrush size={14} />
                </button>
                <button
                    type="button"
                    aria-label="Clear formatting"
                    aria-disabled={!canEdit}
                    title="Clear Cell Formatting"
                    onClick={guardEdit(onClearFormatting)}
                    className={`${btnBase} ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
                >
                    <Eraser size={14} />
                </button>
            </div>

            <div role="separator" aria-orientation="vertical" className={sepCls} />

            {/* 2. Font Family, Size + BIUS */}
            <div role="group" aria-label="Font family, size and style" className="flex items-center gap-0.5 shrink-0">
                <div className="relative">
                    <button
                        ref={(el) => { triggerRefs.current.fontFamily = el; }}
                        type="button"
                        aria-label={`Font family ${fontFamilyLabel}`}
                        aria-expanded={openPop === 'fontFamily'}
                        aria-disabled={!canEdit}
                        title="Font Family"
                        onClick={() => canEdit && setOpenPop(openPop === 'fontFamily' ? null : 'fontFamily')}
                        className={`${btnBase} px-1.5 max-w-[96px] text-[11px] font-medium ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
                    >
                        <Type size={11} className="shrink-0 opacity-70" />
                        <span className="truncate">{fontFamilyLabel}</span>
                        <ChevronDown size={10} className="shrink-0" />
                    </button>
                    <ToolbarPopover
                        isOpen={openPop === 'fontFamily'}
                        onClose={closePop}
                        triggerRef={{ current: triggerRefs.current.fontFamily }}
                        isDark={isDark}
                        widthClass="w-44"
                    >
                        <div className="max-h-56 overflow-y-auto space-y-0.5 text-xs">
                            {EXCEL_FONT_FAMILIES.map((f) => (
                                <button
                                    key={f.label}
                                    type="button"
                                    style={{ fontFamily: f.css }}
                                    onClick={() => {
                                        onApplyCellStyle({ fontFamily: f.value || undefined });
                                        closePop();
                                    }}
                                    className={`w-full px-2.5 py-1.5 rounded-md text-left flex items-center justify-between ${
                                        fontFamily === f.value
                                            ? 'bg-emerald-600 text-white'
                                            : isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                                    }`}
                                >
                                    <span className="truncate">{f.label}</span>
                                    {fontFamily === f.value && <span className="text-[10px] font-bold">✓</span>}
                                </button>
                            ))}
                        </div>
                    </ToolbarPopover>
                </div>

                <div className="relative">
                    <button
                        ref={(el) => { triggerRefs.current.fontSize = el; }}
                        type="button"
                        aria-label={`Font size ${fontSize}`}
                        aria-expanded={openPop === 'fontSize'}
                        aria-disabled={!canEdit}
                        title="Font Size"
                        onClick={() => canEdit && setOpenPop(openPop === 'fontSize' ? null : 'fontSize')}
                        className={`${btnBase} px-1.5 font-mono text-[11px] font-semibold ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
                    >
                        <span>{fontSize}</span>
                        <ChevronDown size={10} />
                    </button>
                    <ToolbarPopover
                        isOpen={openPop === 'fontSize'}
                        onClose={closePop}
                        triggerRef={{ current: triggerRefs.current.fontSize }}
                        isDark={isDark}
                        widthClass="w-24"
                    >
                        <div className="grid grid-cols-2 gap-1 text-xs">
                            {['10', '11', '12', '14', '16', '18', '20', '24'].map((sz) => (
                                <button
                                    key={sz}
                                    type="button"
                                    onClick={() => { onApplyCellStyle({ fontSize: sz }); closePop(); }}
                                    className={`py-1 rounded text-center font-mono ${
                                        fontSize === sz
                                            ? 'bg-emerald-600 text-white'
                                            : isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                                    }`}
                                >
                                    {sz}
                                </button>
                            ))}
                        </div>
                    </ToolbarPopover>
                </div>

                <button
                    type="button"
                    aria-label="Bold"
                    aria-pressed={Boolean(activeCellData?.bold)}
                    aria-disabled={!canEdit}
                    title="Bold (Ctrl+B)"
                    onClick={guardEdit(() => onApplyCellStyle({ bold: !activeCellData?.bold }))}
                    className={`${btnBase} ${activeCellData?.bold ? btnActive : ''} ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
                >
                    <Bold size={14} />
                </button>
                <button
                    type="button"
                    aria-label="Italic"
                    aria-pressed={Boolean(activeCellData?.italic)}
                    aria-disabled={!canEdit}
                    title="Italic (Ctrl+I)"
                    onClick={guardEdit(() => onApplyCellStyle({ italic: !activeCellData?.italic }))}
                    className={`${btnBase} ${activeCellData?.italic ? btnActive : ''} ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
                >
                    <Italic size={14} />
                </button>
                <button
                    type="button"
                    aria-label="Underline"
                    aria-pressed={Boolean(activeCellData?.underline)}
                    aria-disabled={!canEdit}
                    title="Underline (Ctrl+U)"
                    onClick={guardEdit(() => onApplyCellStyle({ underline: !activeCellData?.underline }))}
                    className={`${btnBase} ${activeCellData?.underline ? btnActive : ''} ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
                >
                    <Underline size={14} />
                </button>
                <button
                    type="button"
                    aria-label="Strikethrough"
                    aria-pressed={Boolean(activeCellData?.strike)}
                    aria-disabled={!canEdit}
                    title="Strikethrough (Ctrl+5)"
                    onClick={guardEdit(() => onApplyCellStyle({ strike: !activeCellData?.strike }))}
                    className={`${btnBase} ${activeCellData?.strike ? btnActive : ''} ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
                >
                    <Strikethrough size={14} />
                </button>
            </div>

            <div role="separator" aria-orientation="vertical" className={sepCls} />

            {/* 3. Colors, Presets & Borders */}
            <div role="group" aria-label="Colors and borders" className="flex items-center gap-0.5 shrink-0">
                {/* Text Color Popover */}
                <div className="relative">
                    <button
                        ref={(el) => { triggerRefs.current.textColor = el; }}
                        type="button"
                        aria-label="Text color"
                        aria-expanded={openPop === 'textColor'}
                        aria-disabled={!canEdit}
                        title="Text Color"
                        onClick={() => canEdit && setOpenPop(openPop === 'textColor' ? null : 'textColor')}
                        className={`${btnBase} ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
                    >
                        <span className="flex flex-col items-center leading-none">
                            <Baseline size={13} />
                            <span
                                className="w-3.5 h-0.5 rounded-full mt-0.5"
                                style={{ backgroundColor: activeCellData?.color || (isDark ? '#f8fafc' : '#0f172a') }}
                            />
                        </span>
                    </button>
                    <ToolbarPopover
                        isOpen={openPop === 'textColor'}
                        onClose={closePop}
                        triggerRef={{ current: triggerRefs.current.textColor }}
                        isDark={isDark}
                        widthClass="w-52"
                    >
                        <div className="text-[10px] font-bold uppercase opacity-60 mb-1.5">Text Color</div>
                        <div className="grid grid-cols-6 gap-1.5 mb-2">
                            {TEXT_SWATCHES.map((hex) => (
                                <button
                                    key={hex}
                                    type="button"
                                    aria-label={`Color ${hex}`}
                                    style={{ backgroundColor: hex }}
                                    onClick={() => { onApplyCellStyle({ color: hex }); closePop(); }}
                                    className="w-5 h-5 rounded border border-slate-300 dark:border-slate-700 hover:scale-110 transition"
                                />
                            ))}
                        </div>
                        <div className="flex items-center gap-1.5 pt-1.5 border-t border-slate-200 dark:border-slate-800">
                            <input
                                type="color"
                                aria-label="Custom text color"
                                value={activeCellData?.color || '#0f172a'}
                                onChange={(e) => onApplyCellStyle({ color: e.target.value })}
                                className="w-7 h-6 p-0 border-0 rounded cursor-pointer bg-transparent shrink-0"
                            />
                            <input
                                type="text"
                                aria-label="Custom text color hex"
                                defaultValue={activeCellData?.color || '#0f172a'}
                                placeholder="#RRGGBB"
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && /^#[0-9a-f]{3,8}$/i.test(e.currentTarget.value.trim())) {
                                        onApplyCellStyle({ color: e.currentTarget.value.trim() });
                                        closePop();
                                    }
                                }}
                                className={`flex-1 min-w-0 px-1.5 py-0.5 rounded border font-mono text-[10px] outline-none ${
                                    isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-800'
                                }`}
                            />
                        </div>
                        <button
                            type="button"
                            onClick={() => { onApplyCellStyle({ color: undefined }); closePop(); }}
                            className={`mt-2 w-full py-1 rounded text-[11px] font-medium ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'}`}
                        >
                            Reset Default Color
                        </button>
                    </ToolbarPopover>
                </div>

                {/* Fill + Style Presets Popover */}
                <div className="relative">
                    <button
                        ref={(el) => { triggerRefs.current.fillColor = el; }}
                        type="button"
                        aria-label="Fill color and style presets"
                        aria-expanded={openPop === 'fillColor'}
                        aria-disabled={!canEdit}
                        title="Fill Color & Presets"
                        onClick={() => canEdit && setOpenPop(openPop === 'fillColor' ? null : 'fillColor')}
                        className={`${btnBase} ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
                    >
                        <span className="flex flex-col items-center leading-none">
                            <PaintBucket size={13} />
                            <span
                                className="w-3.5 h-0.5 rounded-full mt-0.5"
                                style={{ backgroundColor: activeCellData?.bg || '#10b981' }}
                            />
                        </span>
                    </button>
                    <ToolbarPopover
                        isOpen={openPop === 'fillColor'}
                        onClose={closePop}
                        triggerRef={{ current: triggerRefs.current.fillColor }}
                        isDark={isDark}
                        widthClass="w-56"
                    >
                        <div className="text-[10px] font-bold uppercase opacity-60 mb-1.5">Fill Color</div>
                        <div className="grid grid-cols-6 gap-1.5 mb-2">
                            {FILL_SWATCHES.map((hex) => (
                                <button
                                    key={hex}
                                    type="button"
                                    aria-label={`Fill ${hex}`}
                                    style={{ backgroundColor: hex }}
                                    onClick={() => { onApplyCellStyle({ bg: hex === '#ffffff' ? undefined : hex }); closePop(); }}
                                    className="w-5 h-5 rounded border border-slate-300 dark:border-slate-700 hover:scale-110 transition"
                                />
                            ))}
                        </div>
                        <div className="flex items-center gap-1.5 mb-2 pt-1.5 border-t border-slate-200 dark:border-slate-800">
                            <input
                                type="color"
                                aria-label="Custom fill color"
                                value={activeCellData?.bg || '#10b981'}
                                onChange={(e) => onApplyCellStyle({ bg: e.target.value })}
                                className="w-7 h-6 p-0 border-0 rounded cursor-pointer bg-transparent shrink-0"
                            />
                            <input
                                type="text"
                                aria-label="Custom fill hex"
                                defaultValue={activeCellData?.bg || ''}
                                placeholder="#RRGGBB"
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && /^#[0-9a-f]{3,8}$/i.test(e.currentTarget.value.trim())) {
                                        onApplyCellStyle({ bg: e.currentTarget.value.trim() });
                                        closePop();
                                    }
                                }}
                                className={`flex-1 min-w-0 px-1.5 py-0.5 rounded border font-mono text-[10px] outline-none ${
                                    isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-800'
                                }`}
                            />
                            <button
                                type="button"
                                onClick={() => { onApplyCellStyle({ bg: undefined }); closePop(); }}
                                className={`px-2 py-1 rounded text-[10px] font-semibold shrink-0 ${
                                    isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-200' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                }`}
                            >
                                Clear
                            </button>
                        </div>
                        <div className="text-[10px] font-bold uppercase opacity-60 mb-1">Cell Presets</div>
                        <div className="grid grid-cols-2 gap-1 text-[11px]">
                            <button type="button" onClick={() => { onApplyPreset('header'); closePop(); }} className="px-2 py-1 rounded bg-slate-800 text-white font-semibold">Header</button>
                            <button type="button" onClick={() => { onApplyPreset('accent'); closePop(); }} className="px-2 py-1 rounded bg-indigo-100 text-indigo-800 font-semibold">Accent</button>
                            <button type="button" onClick={() => { onApplyPreset('good'); closePop(); }} className="px-2 py-1 rounded bg-emerald-100 text-emerald-800 font-semibold">Pass</button>
                            <button type="button" onClick={() => { onApplyPreset('warn'); closePop(); }} className="px-2 py-1 rounded bg-amber-100 text-amber-900 font-semibold">Flag</button>
                        </div>
                    </ToolbarPopover>
                </div>

                {/* Borders Popover */}
                <div className="relative">
                    <button
                        ref={(el) => { triggerRefs.current.borders = el; }}
                        type="button"
                        aria-label="Borders"
                        aria-expanded={openPop === 'borders'}
                        aria-disabled={!canEdit}
                        title="Cell Borders"
                        onClick={() => canEdit && setOpenPop(openPop === 'borders' ? null : 'borders')}
                        className={`${btnBase} ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
                    >
                        <Grid size={14} />
                        <ChevronDown size={10} />
                    </button>
                    <ToolbarPopover
                        isOpen={openPop === 'borders'}
                        onClose={closePop}
                        triggerRef={{ current: triggerRefs.current.borders }}
                        isDark={isDark}
                        widthClass="w-72"
                    >
                        <div className="space-y-2.5 text-xs">
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-bold uppercase opacity-60">Borders</span>
                                <span className="text-[10px] font-mono opacity-55">
                                    {borderStyle} • {borderColor}
                                </span>
                            </div>

                            {/* Google Sheets 2x5 Visual Icon Placement Grid */}
                            <div className="grid grid-cols-5 gap-1">
                                {[
                                    ['all', 'All Borders'],
                                    ['inner', 'Inner Borders'],
                                    ['inside-h', 'Inner Horizontal'],
                                    ['inside-v', 'Inner Vertical'],
                                    ['outer', 'Outer Box'],
                                    ['left', 'Left Border'],
                                    ['top', 'Top Border'],
                                    ['right', 'Right Border'],
                                    ['bottom', 'Bottom Border'],
                                    ['none', 'Clear Borders']
                                ].map(([preset, title]) => (
                                    <button
                                        key={preset}
                                        type="button"
                                        title={title}
                                        aria-label={title}
                                        onClick={() => {
                                            onApplyBorders(preset, { color: borderColor, lineStyle: borderStyle });
                                            closePop();
                                        }}
                                        className={`h-8 rounded-lg border flex items-center justify-center transition ${
                                            isDark
                                                ? 'border-slate-700 hover:bg-slate-800 hover:border-emerald-500/60 text-slate-200'
                                                : 'border-slate-200 hover:bg-emerald-50 hover:border-emerald-400 text-slate-700'
                                        }`}
                                    >
                                        <BorderPresetSvg preset={preset} />
                                    </button>
                                ))}
                            </div>

                            {/* Excel Signature Edge Presets */}
                            <div className="grid grid-cols-3 gap-1 pt-1 border-t border-slate-200 dark:border-slate-800">
                                {[
                                    ['thick-outer', 'Thick Box'],
                                    ['thick-bottom', 'Thick Bottom'],
                                    ['top-double-bottom', 'Top & Double']
                                ].map(([preset, label]) => (
                                    <button
                                        key={preset}
                                        type="button"
                                        title={label}
                                        onClick={() => {
                                            onApplyBorders(preset, { color: borderColor, lineStyle: borderStyle });
                                            closePop();
                                        }}
                                        className={`px-1.5 py-1 rounded-md border flex items-center justify-center gap-1 text-[10px] font-medium ${
                                            isDark ? 'border-slate-800 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'
                                        }`}
                                    >
                                        <BorderPresetSvg preset={preset} />
                                        <span className="truncate">{label}</span>
                                    </button>
                                ))}
                            </div>

                            {/* Line Style Visual Stroke Previews */}
                            <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800">
                                <div className="text-[10px] font-bold uppercase opacity-60 mb-1.5">Border Style</div>
                                <div className="grid grid-cols-3 gap-1">
                                    {[
                                        ['thin', 'Thin', '1px solid'],
                                        ['medium', 'Medium', '2px solid'],
                                        ['thick', 'Thick', '3px solid'],
                                        ['dashed', 'Dashed', '1.5px dashed'],
                                        ['dotted', 'Dotted', '1.5px dotted'],
                                        ['double', 'Double', '3px double']
                                    ].map(([st, lbl, cssLine]) => (
                                        <button
                                            key={st}
                                            type="button"
                                            title={lbl}
                                            onClick={() => setBorderStyle(st)}
                                            className={`px-2 py-1.5 rounded-md border flex flex-col items-center gap-1 text-[10px] transition ${
                                                borderStyle === st
                                                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500 font-bold'
                                                    : isDark ? 'border-slate-800 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'
                                            }`}
                                        >
                                            <span className="w-full block" style={{ borderTop: cssLine, borderColor: 'currentColor', height: '3px' }} />
                                            <span>{lbl}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Border Color Palette + Custom Hex Picker */}
                            <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800">
                                <div className="flex items-center justify-between mb-1.5">
                                    <span className="text-[10px] font-bold uppercase opacity-60">Border Color</span>
                                    <label className="inline-flex items-center gap-1 text-[10px] font-semibold cursor-pointer hover:text-emerald-500">
                                        <span>Custom</span>
                                        <input
                                            type="color"
                                            value={borderColor}
                                            onChange={(e) => setBorderColor(e.target.value)}
                                            className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                                        />
                                    </label>
                                </div>
                                <div className="grid grid-cols-6 gap-1.5">
                                    {BORDER_SWATCHES.map((hex) => (
                                        <button
                                            key={hex}
                                            type="button"
                                            aria-label={`Border color ${hex}`}
                                            style={{ backgroundColor: hex }}
                                            onClick={() => setBorderColor(hex)}
                                            className={`h-4 rounded-sm border transition ${
                                                borderColor.toLowerCase() === hex.toLowerCase()
                                                    ? 'ring-2 ring-emerald-500 scale-110'
                                                    : 'border-slate-300 dark:border-slate-700 hover:scale-105'
                                            }`}
                                        />
                                    ))}
                                </div>
                            </div>
                        </div>
                    </ToolbarPopover>
                </div>
            </div>

            <div role="separator" aria-orientation="vertical" className={sepCls} />

            {/* 4. Alignment + Wrap + Merge + Numbers */}
            <div role="group" aria-label="Alignment and number formatting" className="flex items-center gap-0.5 shrink-0">
                {/* Grouped H+V Alignment Popover */}
                <div className="relative">
                    <button
                        ref={(el) => { triggerRefs.current.align = el; }}
                        type="button"
                        aria-label="Text alignment"
                        aria-expanded={openPop === 'align'}
                        aria-disabled={!canEdit}
                        title="Horizontal & Vertical Alignment"
                        onClick={() => canEdit && setOpenPop(openPop === 'align' ? null : 'align')}
                        className={`${btnBase} ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
                    >
                        {activeCellData?.align === 'center' ? <AlignCenter size={14} /> : activeCellData?.align === 'right' ? <AlignRight size={14} /> : <AlignLeft size={14} />}
                        <ChevronDown size={10} />
                    </button>
                    <ToolbarPopover
                        isOpen={openPop === 'align'}
                        onClose={closePop}
                        triggerRef={{ current: triggerRefs.current.align }}
                        isDark={isDark}
                        widthClass="w-40"
                    >
                        <div className="text-[10px] font-bold uppercase opacity-60 mb-1">Horizontal</div>
                        <div className="grid grid-cols-3 gap-1 mb-2">
                            <button type="button" aria-label="Align left" onClick={() => { onApplyCellStyle({ align: 'left' }); closePop(); }} className={`p-1.5 rounded flex justify-center ${activeCellData?.align === 'left' ? 'bg-emerald-600 text-white' : isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}><AlignLeft size={14} /></button>
                            <button type="button" aria-label="Align center" onClick={() => { onApplyCellStyle({ align: 'center' }); closePop(); }} className={`p-1.5 rounded flex justify-center ${activeCellData?.align === 'center' ? 'bg-emerald-600 text-white' : isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}><AlignCenter size={14} /></button>
                            <button type="button" aria-label="Align right" onClick={() => { onApplyCellStyle({ align: 'right' }); closePop(); }} className={`p-1.5 rounded flex justify-center ${activeCellData?.align === 'right' ? 'bg-emerald-600 text-white' : isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}><AlignRight size={14} /></button>
                        </div>
                        <div className="text-[10px] font-bold uppercase opacity-60 mb-1">Vertical</div>
                        <div className="grid grid-cols-3 gap-1">
                            <button type="button" aria-label="Align top" onClick={() => { onApplyCellStyle({ vAlign: 'top' }); closePop(); }} className={`p-1.5 rounded flex justify-center ${activeCellData?.vAlign === 'top' ? 'bg-emerald-600 text-white' : isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}><AlignVerticalJustifyStart size={14} /></button>
                            <button type="button" aria-label="Align middle" onClick={() => { onApplyCellStyle({ vAlign: 'middle' }); closePop(); }} className={`p-1.5 rounded flex justify-center ${(!activeCellData?.vAlign || activeCellData?.vAlign === 'middle') ? 'bg-emerald-600 text-white' : isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}><AlignVerticalJustifyCenter size={14} /></button>
                            <button type="button" aria-label="Align bottom" onClick={() => { onApplyCellStyle({ vAlign: 'bottom' }); closePop(); }} className={`p-1.5 rounded flex justify-center ${activeCellData?.vAlign === 'bottom' ? 'bg-emerald-600 text-white' : isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}><AlignVerticalJustifyEnd size={14} /></button>
                        </div>
                    </ToolbarPopover>
                </div>

                <button
                    type="button"
                    aria-label="Wrap text"
                    aria-pressed={activeCellData?.wrap === 'wrap'}
                    aria-disabled={!canEdit}
                    title="Wrap Text"
                    onClick={guardEdit(() => onApplyCellStyle({ wrap: activeCellData?.wrap === 'wrap' ? 'clip' : 'wrap' }))}
                    className={`${btnBase} ${activeCellData?.wrap === 'wrap' ? btnActive : ''} ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
                >
                    <WrapText size={14} />
                </button>

                <button
                    type="button"
                    aria-label={isMerged ? 'Unmerge cells' : 'Merge selected cells'}
                    aria-pressed={isMerged}
                    aria-disabled={!canEdit}
                    title={isMerged ? 'Unmerge Cells' : 'Merge Selected Cells'}
                    onClick={guardEdit(onToggleMerge)}
                    className={`${btnBase} ${isMerged ? btnActive : ''} ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
                >
                    <Combine size={14} />
                </button>

                {/* Grouped Number Format + Decimals */}
                <div className="relative">
                    <button
                        ref={(el) => { triggerRefs.current.numFmt = el; }}
                        type="button"
                        aria-label="Number format and decimals"
                        aria-expanded={openPop === 'numFmt'}
                        aria-disabled={!canEdit}
                        title="Number Format & Decimals"
                        onClick={() => canEdit && setOpenPop(openPop === 'numFmt' ? null : 'numFmt')}
                        className={`${btnBase} px-1.5 ${!canEdit ? 'opacity-40 cursor-not-allowed' : ''}`}
                    >
                        <Hash size={13} />
                        <ChevronDown size={10} />
                    </button>
                    <ToolbarPopover
                        isOpen={openPop === 'numFmt'}
                        onClose={closePop}
                        triggerRef={{ current: triggerRefs.current.numFmt }}
                        isDark={isDark}
                        widthClass="w-52"
                    >
                        <div className="flex items-center justify-between gap-1 pb-2 mb-1.5 border-b border-slate-200 dark:border-slate-800">
                            <span className="text-[10px] font-bold uppercase opacity-60">Decimals</span>
                            <div className="flex gap-1">
                                <button type="button" onClick={() => onAdjustDecimals(-1)} className={`px-2 py-0.5 rounded text-[11px] font-mono ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'}`}>.0</button>
                                <button type="button" onClick={() => onAdjustDecimals(1)} className={`px-2 py-0.5 rounded text-[11px] font-mono ${isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'}`}>.00</button>
                            </div>
                        </div>
                        <div className="space-y-0.5 text-xs">
                            {[
                                ['general', 'General (Auto)'],
                                ['number', 'Number (1,234.56)'],
                                ['currency_inr', 'Currency INR (₹)'],
                                ['lakhs', 'Indian Lakhs / Cr'],
                                ['currency_usd', 'Currency USD ($)'],
                                ['currency_eur', 'Currency EUR (€)'],
                                ['percent', 'Percent (%)'],
                                ['date', 'Date']
                            ].map(([val, label]) => (
                                <button
                                    key={val}
                                    type="button"
                                    onClick={() => { onApplyCellStyle({ numFormat: val }); closePop(); }}
                                    className={`w-full text-left px-2.5 py-1.5 rounded-md ${
                                        activeCellData?.numFormat === val
                                            ? 'bg-emerald-600 text-white'
                                            : isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                                    }`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    </ToolbarPopover>
                </div>
            </div>

            {compactTier < 2 && (
                <>
                    <div role="separator" aria-orientation="vertical" className={sepCls} />
                    {renderDataViewGroup}
                </>
            )}

            {compactTier === 0 && (
                <>
                    <div role="separator" aria-orientation="vertical" className={sepCls} />
                    {renderInsertGroup}
                    <div role="separator" aria-orientation="vertical" className={sepCls} />
                    {renderRulesGroup}
                </>
            )}

            {compactTier > 0 && (
                <>
                    <div role="separator" aria-orientation="vertical" className={sepCls} />
                    <div className="relative shrink-0">
                        <button
                            ref={(el) => { triggerRefs.current.more = el; }}
                            type="button"
                            aria-label="More formatting and data tools"
                            aria-expanded={openPop === 'more'}
                            title="More Tools"
                            onClick={() => setOpenPop(openPop === 'more' ? null : 'more')}
                            className={btnBase}
                        >
                            <MoreHorizontal size={15} />
                        </button>
                        <ToolbarPopover
                            isOpen={openPop === 'more'}
                            onClose={closePop}
                            triggerRef={{ current: triggerRefs.current.more }}
                            isDark={isDark}
                            widthClass="w-60"
                        >
                            <div className="space-y-2">
                                {compactTier === 2 && (
                                    <div>
                                        <div className="text-[10px] font-bold uppercase opacity-60 mb-1">View, Freeze &amp; Sort</div>
                                        {renderDataViewGroup}
                                    </div>
                                )}
                                <div>
                                    <div className="text-[10px] font-bold uppercase opacity-60 mb-1">Insert &amp; Functions</div>
                                    {renderInsertGroup}
                                </div>
                                <div>
                                    <div className="text-[10px] font-bold uppercase opacity-60 mb-1">Rules</div>
                                    {renderRulesGroup}
                                </div>
                            </div>
                        </ToolbarPopover>
                    </div>
                </>
            )}

            {ribbonMode === 'classic' && (
                <span className="hidden 2xl:inline-flex items-center px-1.5 py-0.5 ml-1 rounded bg-emerald-500/10 text-emerald-500 text-[9px] font-bold uppercase tracking-wider shrink-0">
                    Classic
                </span>
            )}

            {onToggleRibbonMode && (
                <button
                    type="button"
                    onClick={onToggleRibbonMode}
                    title={ribbonMode === 'classic' ? 'Switch to Simplified Ribbon' : 'Switch to Classic Ribbon'}
                    aria-pressed={ribbonMode === 'classic'}
                    className={`ml-1 px-1.5 py-1 rounded-md text-[10px] font-semibold flex items-center gap-1 border shrink-0 transition ${
                        ribbonMode === 'classic'
                            ? 'bg-emerald-600/15 border-emerald-500/40 text-emerald-500'
                            : isDark ? 'border-slate-800 text-slate-400 hover:bg-slate-800' : 'border-slate-200 text-slate-500 hover:bg-slate-100'
                    }`}
                >
                    <ChevronDown size={11} className={ribbonMode === 'classic' ? 'rotate-180 transition-transform' : 'transition-transform'} />
                    <span className="hidden xl:inline">{ribbonMode === 'classic' ? 'Classic' : 'Simplified'}</span>
                </button>
            )}
        </div>
    );
}
