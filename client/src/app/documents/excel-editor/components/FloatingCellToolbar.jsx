'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
    Bold, Italic, Underline, Strikethrough, AlignLeft, AlignCenter, AlignRight,
    WrapText, Check, X, Anchor, CornerDownLeft, Link2, Grid, Eraser, PaintBucket, Type
} from 'lucide-react';
import { EXCEL_FONT_FAMILIES } from '../utils/sheetHelpers';

const QUICK_TEXT_COLORS = ['#0f172a', '#dc2626', '#2563eb', '#059669', '#d97706', '#7c3aed', '#ffffff'];
const QUICK_BG_COLORS = ['#ffffff', '#fef3c7', '#dcfce7', '#e0f2fe', '#fce7f3', '#f1f5f9'];

/**
 * Excel / Google Sheets Floating Context Toolbar anchored cleanly near the
 * active editing cell. Every button prevents mouse-down focus theft so the
 * inline editor retains focus, draft text, and caret position seamlessly.
 */
export default function FloatingCellToolbar({
    isDark,
    canEdit,
    editingCell,
    liveEditValue,
    cellData,
    containerRef,
    zoomLevel = 100,
    onApplyLiveStyle,
    onApplyLiveBorders,
    onCycleFormulaAnchor,
    onInsertNewLine,
    onOpenHyperlinkModal,
    onCommitEdit,
    onCancelEdit
}) {
    const [pos, setPos] = useState(null);
    const [openSub, setOpenSub] = useState(null); // 'color' | 'bg' | 'borders' | null

    const updatePosition = useCallback(() => {
        if (!editingCell || typeof document === 'undefined') {
            setPos(null);
            return;
        }
        const td = document.querySelector(`td[data-cell-coord="${editingCell}"]`);
        if (!td) {
            setPos(null);
            return;
        }
        const rect = td.getBoundingClientRect();
        const estWidth = 430;
        const estHeight = 40;
        const left = Math.max(12, Math.min(window.innerWidth - estWidth - 12, rect.left));
        // Anchor above the cell unless near top header/toolbar -> flip gracefully below cell
        const showBelow = rect.top < 165;
        const top = showBelow
            ? Math.min(window.innerHeight - estHeight - 16, rect.bottom + 8)
            : Math.max(8, rect.top - estHeight - 8);
        setPos({ left, top, showBelow });
    }, [editingCell]);

    useEffect(() => {
        setOpenSub(null);
        if (!editingCell) {
            setPos(null);
            return undefined;
        }
        const raf = requestAnimationFrame(updatePosition);
        const scrollEl = containerRef?.current;
        scrollEl?.addEventListener('scroll', updatePosition, { passive: true });
        window.addEventListener('resize', updatePosition);
        return () => {
            cancelAnimationFrame(raf);
            scrollEl?.removeEventListener('scroll', updatePosition);
            window.removeEventListener('resize', updatePosition);
        };
    }, [editingCell, liveEditValue, zoomLevel, containerRef, updatePosition]);

    if (!editingCell || !canEdit || !pos) return null;

    const isFormula = String(liveEditValue || '').startsWith('=');
    const keepFocus = (fn) => (e) => {
        e.preventDefault();
        e.stopPropagation();
        fn?.();
    };

    const btnCls = (active = false) => `p-1.5 rounded-md transition flex items-center justify-center ${
        active
            ? 'bg-emerald-600 text-white'
            : isDark ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-700 hover:bg-slate-100'
    }`;

    return (
        <div
            data-overlay="floating-cell-toolbar"
            onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
            }}
            style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
            className={`fixed z-[115] flex items-center gap-0.5 px-1.5 py-1 rounded-xl border shadow-2xl backdrop-blur-md text-xs ${
                isDark ? 'bg-slate-900/95 border-slate-700 text-slate-100' : 'bg-white/95 border-slate-300 text-slate-800'
            }`}
        >
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 font-mono text-[10px] font-bold mr-0.5 select-none">
                {editingCell}
            </span>

            <select
                title="Font Family"
                aria-label="Font Family"
                value={cellData?.fontFamily || ''}
                onMouseDown={(e) => e.stopPropagation()}
                onChange={(e) => onApplyLiveStyle({ fontFamily: e.target.value || undefined })}
                className={`h-6 max-w-[92px] px-1 rounded border text-[10px] font-medium outline-none cursor-pointer ${
                    isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-800'
                }`}
            >
                {EXCEL_FONT_FAMILIES.map((f) => (
                    <option key={f.label} value={f.value}>{f.label}</option>
                ))}
            </select>

            <button type="button" title="Bold (Ctrl+B)" onMouseDown={keepFocus(() => onApplyLiveStyle({ bold: !cellData?.bold }))} className={btnCls(Boolean(cellData?.bold))}>
                <Bold size={13} />
            </button>
            <button type="button" title="Italic (Ctrl+I)" onMouseDown={keepFocus(() => onApplyLiveStyle({ italic: !cellData?.italic }))} className={btnCls(Boolean(cellData?.italic))}>
                <Italic size={13} />
            </button>
            <button type="button" title="Underline (Ctrl+U)" onMouseDown={keepFocus(() => onApplyLiveStyle({ underline: !cellData?.underline }))} className={btnCls(Boolean(cellData?.underline))}>
                <Underline size={13} />
            </button>
            <button type="button" title="Strikethrough (Ctrl+5)" onMouseDown={keepFocus(() => onApplyLiveStyle({ strike: !cellData?.strike }))} className={btnCls(Boolean(cellData?.strike))}>
                <Strikethrough size={13} />
            </button>

            <span className={`w-px h-4 mx-0.5 ${isDark ? 'bg-slate-700' : 'bg-slate-200'}`} />

            {/* Text Color Quick Picker */}
            <div className="relative">
                <button type="button" title="Text Color" onMouseDown={keepFocus(() => setOpenSub((s) => (s === 'color' ? null : 'color')))} className={btnCls(openSub === 'color')}>
                    <Type size={13} style={{ color: cellData?.color || undefined }} />
                </button>
                {openSub === 'color' && (
                    <div className={`absolute left-0 ${pos.showBelow ? 'top-full mt-1.5' : 'bottom-full mb-1.5'} p-1.5 rounded-xl border shadow-xl flex items-center gap-1 z-50 ${
                        isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'
                    }`}>
                        {QUICK_TEXT_COLORS.map((hex) => (
                            <button
                                key={hex}
                                type="button"
                                style={{ backgroundColor: hex }}
                                onMouseDown={keepFocus(() => { onApplyLiveStyle({ color: hex }); setOpenSub(null); })}
                                className="w-4 h-4 rounded border border-slate-300 dark:border-slate-600 hover:scale-110 transition"
                            />
                        ))}
                        <button
                            type="button"
                            onMouseDown={keepFocus(() => { onApplyLiveStyle({ color: undefined }); setOpenSub(null); })}
                            className="px-1.5 py-0.5 text-[10px] rounded bg-slate-500/15 hover:bg-slate-500/25 font-semibold"
                        >
                            Reset
                        </button>
                    </div>
                )}
            </div>

            {/* Fill Color Quick Picker */}
            <div className="relative">
                <button type="button" title="Fill Color" onMouseDown={keepFocus(() => setOpenSub((s) => (s === 'bg' ? null : 'bg')))} className={btnCls(openSub === 'bg')}>
                    <PaintBucket size={13} />
                </button>
                {openSub === 'bg' && (
                    <div className={`absolute left-0 ${pos.showBelow ? 'top-full mt-1.5' : 'bottom-full mb-1.5'} p-1.5 rounded-xl border shadow-xl flex items-center gap-1 z-50 ${
                        isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'
                    }`}>
                        {QUICK_BG_COLORS.map((hex) => (
                            <button
                                key={hex}
                                type="button"
                                style={{ backgroundColor: hex }}
                                onMouseDown={keepFocus(() => { onApplyLiveStyle({ bg: hex }); setOpenSub(null); })}
                                className="w-4 h-4 rounded border border-slate-300 dark:border-slate-600 hover:scale-110 transition"
                            />
                        ))}
                        <input
                            type="color"
                            aria-label="Custom fill color"
                            value={cellData?.bg || '#fef3c7'}
                            onMouseDown={(e) => e.stopPropagation()}
                            onChange={(e) => onApplyLiveStyle({ bg: e.target.value })}
                            className="w-5 h-5 p-0 border-0 rounded cursor-pointer bg-transparent"
                            title="Full color palette"
                        />
                        <button
                            type="button"
                            onMouseDown={keepFocus(() => { onApplyLiveStyle({ bg: undefined }); setOpenSub(null); })}
                            className="px-1.5 py-0.5 text-[10px] rounded bg-slate-500/15 hover:bg-slate-500/25 font-semibold"
                        >
                            Clear
                        </button>
                    </div>
                )}
            </div>

            {/* Quick Cell Borders */}
            <div className="relative">
                <button type="button" title="Quick Cell Borders" onMouseDown={keepFocus(() => setOpenSub((s) => (s === 'borders' ? null : 'borders')))} className={btnCls(openSub === 'borders')}>
                    <Grid size={13} />
                </button>
                {openSub === 'borders' && (
                    <div className={`absolute left-0 ${pos.showBelow ? 'top-full mt-1.5' : 'bottom-full mb-1.5'} p-1.5 rounded-xl border shadow-xl flex items-center gap-1 whitespace-nowrap z-50 ${
                        isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'
                    }`}>
                        <button type="button" onMouseDown={keepFocus(() => { onApplyLiveBorders('all'); setOpenSub(null); })} className="px-2 py-1 rounded text-[11px] hover:bg-emerald-500/15 font-semibold">All</button>
                        <button type="button" onMouseDown={keepFocus(() => { onApplyLiveBorders('top'); setOpenSub(null); })} className="px-2 py-1 rounded text-[11px] hover:bg-emerald-500/15">Top</button>
                        <button type="button" onMouseDown={keepFocus(() => { onApplyLiveBorders('bottom'); setOpenSub(null); })} className="px-2 py-1 rounded text-[11px] hover:bg-emerald-500/15">Bottom</button>
                        <button type="button" onMouseDown={keepFocus(() => { onApplyLiveBorders('none'); setOpenSub(null); })} className="px-1.5 py-1 rounded text-[11px] text-rose-500 hover:bg-rose-500/15 flex items-center gap-0.5">
                            <Eraser size={11} /> Clear
                        </button>
                    </div>
                )}
            </div>

            <span className={`w-px h-4 mx-0.5 ${isDark ? 'bg-slate-700' : 'bg-slate-200'}`} />

            {/* Align & Wrap */}
            <button type="button" title="Align Left" onMouseDown={keepFocus(() => onApplyLiveStyle({ align: 'left' }))} className={btnCls(cellData?.align === 'left')}>
                <AlignLeft size={13} />
            </button>
            <button type="button" title="Align Center" onMouseDown={keepFocus(() => onApplyLiveStyle({ align: 'center' }))} className={btnCls(cellData?.align === 'center')}>
                <AlignCenter size={13} />
            </button>
            <button type="button" title="Align Right" onMouseDown={keepFocus(() => onApplyLiveStyle({ align: 'right' }))} className={btnCls(cellData?.align === 'right')}>
                <AlignRight size={13} />
            </button>
            <button type="button" title="Wrap Text" onMouseDown={keepFocus(() => onApplyLiveStyle({ wrap: cellData?.wrap === 'wrap' ? 'overflow' : 'wrap' }))} className={btnCls(cellData?.wrap === 'wrap')}>
                <WrapText size={13} />
            </button>

            <span className={`w-px h-4 mx-0.5 ${isDark ? 'bg-slate-700' : 'bg-slate-200'}`} />

            {/* Edit Actions: Newline, F4 Reference Anchor, Hyperlink, Cancel, Commit */}
            <button type="button" title="Insert Line Break (Alt+Enter)" onMouseDown={keepFocus(onInsertNewLine)} className={btnCls(false)}>
                <CornerDownLeft size={13} />
            </button>
            {isFormula && (
                <button
                    type="button"
                    title="Cycle Reference $ Anchor (F4)"
                    onMouseDown={keepFocus(onCycleFormulaAnchor)}
                    className={`px-1.5 py-1 rounded-md font-mono text-[11px] font-bold flex items-center gap-0.5 ${
                        isDark ? 'text-sky-400 hover:bg-slate-800' : 'text-sky-600 hover:bg-slate-100'
                    }`}
                >
                    <Anchor size={11} /> $
                </button>
            )}
            {onOpenHyperlinkModal && (
                <button type="button" title="Hyperlink (Ctrl+K)" onMouseDown={keepFocus(onOpenHyperlinkModal)} className={btnCls(Boolean(cellData?.hyperlink))}>
                    <Link2 size={13} />
                </button>
            )}
            <button type="button" title="Cancel Edit (Esc)" onMouseDown={keepFocus(onCancelEdit)} className="p-1.5 rounded-md text-rose-500 hover:bg-rose-500/15 transition">
                <X size={13} />
            </button>
            <button type="button" title="Confirm Edit (Enter)" onMouseDown={keepFocus(onCommitEdit)} className="p-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white transition">
                <Check size={13} />
            </button>
        </div>
    );
}
