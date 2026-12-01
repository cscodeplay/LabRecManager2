'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
    Undo2, Redo2, Paintbrush, Eraser, Bold, Italic, Underline, Strikethrough,
    Baseline, PaintBucket, Grid, AlignLeft, AlignCenter, AlignRight,
    AlignVerticalJustifyStart, AlignVerticalJustifyCenter, AlignVerticalJustifyEnd,
    WrapText, Combine, Hash, Snowflake, Filter, ArrowUpAZ, ArrowDownZA,
    Sigma, BarChart2, Link2, Image as ImageIcon, MessageSquare, Layers,
    ShieldCheck, MoreHorizontal, ChevronDown, Eye, Sparkles
} from 'lucide-react';

const TEXT_SWATCHES = [
    '#0f172a', '#334155', '#64748b', '#dc2626', '#ea580c',
    '#ca8a04', '#16a34a', '#0891b2', '#2563eb', '#7c3aed', '#db2777', '#ffffff'
];

const FILL_SWATCHES = [
    '#ffffff', '#f8fafc', '#f1f5f9', '#fee2e2', '#ffedd5',
    '#fef3c7', '#dcfce7', '#d1fae5', '#e0f2fe', '#e0e7ff', '#ede9fe', '#fce7f3'
];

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
    freezeRows,
    freezeCols,
    hasDocId,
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

            {/* AutoFilter toggle */}
            <button
                type="button"
                aria-label="Toggle Row 1 AutoFilter"
                aria-pressed={Boolean(autoFilterActive)}
                title="Row 1 AutoFilter (Ctrl+Shift+L)"
                onClick={onToggleAutoFilter}
                className={`${btnBase} ${autoFilterActive ? btnActive : ''}`}
            >
                <Filter size={14} />
            </button>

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
            className={`px-2 py-1 border-b flex items-center justify-center gap-0.5 select-none relative z-[55] shrink-0 ${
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

            {/* 2. Font Size + BIUS */}
            <div role="group" aria-label="Font style and size" className="flex items-center gap-0.5 shrink-0">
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
                        widthClass="w-44"
                    >
                        <div className="text-[10px] font-bold uppercase opacity-60 mb-1.5">Text Color</div>
                        <div className="grid grid-cols-6 gap-1.5">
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
                        widthClass="w-52"
                    >
                        <div className="text-[10px] font-bold uppercase opacity-60 mb-1.5">Fill Color</div>
                        <div className="grid grid-cols-6 gap-1.5 mb-2.5">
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
                        widthClass="w-64"
                    >
                        <div className="space-y-2 text-xs">
                            <div>
                                <div className="text-[10px] font-bold uppercase opacity-60 mb-1">Border Placement</div>
                                <div className="grid grid-cols-2 gap-1 text-[11px]">
                                    {[
                                        ['all', 'All Borders'],
                                        ['outer', 'Outside Box'],
                                        ['thick-outer', 'Thick Box'],
                                        ['inside-h', 'Inside Horiz.'],
                                        ['inside-v', 'Inside Vert.'],
                                        ['top', 'Top Border'],
                                        ['bottom', 'Bottom Border'],
                                        ['left', 'Left Border'],
                                        ['right', 'Right Border'],
                                        ['top-bottom', 'Top & Bottom'],
                                        ['thick-bottom', 'Thick Bottom'],
                                        ['top-double-bottom', 'Top & Double']
                                    ].map(([preset, label]) => (
                                        <button
                                            key={preset}
                                            type="button"
                                            onClick={() => {
                                                onApplyBorders(preset, { color: borderColor, lineStyle: borderStyle });
                                                closePop();
                                            }}
                                            className={`text-left px-2 py-1 rounded border text-[11px] truncate ${
                                                isDark ? 'border-slate-800 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'
                                            }`}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800">
                                <div className="text-[10px] font-bold uppercase opacity-60 mb-1">Line Style</div>
                                <div className="grid grid-cols-3 gap-1 text-[10px]">
                                    {[
                                        ['thin', 'Thin'],
                                        ['medium', 'Medium'],
                                        ['thick', 'Thick'],
                                        ['dashed', 'Dashed'],
                                        ['dotted', 'Dotted'],
                                        ['double', 'Double']
                                    ].map(([st, lbl]) => (
                                        <button
                                            key={st}
                                            type="button"
                                            onClick={() => setBorderStyle(st)}
                                            className={`px-1.5 py-1 rounded font-semibold ${
                                                borderStyle === st
                                                    ? 'bg-emerald-600 text-white'
                                                    : isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'
                                            }`}
                                        >
                                            {lbl}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800">
                                <div className="text-[10px] font-bold uppercase opacity-60 mb-1">Border Color</div>
                                <div className="flex items-center gap-1.5">
                                    {['#0f172a', '#334155', '#64748b', '#2563eb', '#059669', '#dc2626', '#d97706'].map((hex) => (
                                        <button
                                            key={hex}
                                            type="button"
                                            aria-label={`Border color ${hex}`}
                                            style={{ backgroundColor: hex }}
                                            onClick={() => setBorderColor(hex)}
                                            className={`w-4 h-4 rounded-full border ${borderColor === hex ? 'ring-2 ring-emerald-500 scale-110' : 'border-slate-300 dark:border-slate-700'}`}
                                        />
                                    ))}
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => { onApplyBorders('none'); closePop(); }}
                                className={`w-full text-center px-2.5 py-1.5 rounded-md text-rose-500 font-semibold border border-rose-500/20 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-rose-50'}`}
                            >
                                Clear All Borders
                            </button>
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
        </div>
    );
}
