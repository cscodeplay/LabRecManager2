'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
    Plus, List, ChevronDown, Minus, Maximize2, Minimize2,
    Eye, Trash2, Copy, Edit3, Palette, Users, Rows,
    Table2, LayoutTemplate, Scissors, Sliders
} from 'lucide-react';
import { TAB_COLORS } from '../utils/sheetHelpers';

/**
 * Bottom Worksheet Tab Bar + Status Metrics Footer for the active workbook.
 * Mirrors MS Excel / Google Sheets hierarchy: workbooks sit at the top edge while
 * individual worksheet tabs sit at the bottom of each workbook.
 */
export default function SheetTabsFooter({
    isDark,
    canEdit,
    sheets = [],
    activeSheetIndex = 0,
    onSelectSheet,
    onAddSheet,
    onRenameSheet,
    onDuplicateSheet,
    onDeleteSheet,
    onSetSheetColor,
    onToggleHideSheet,
    onReorderSheet,
    selectionStats,
    collaboratorCount = 0,
    densityMode = 'comfortable',
    onToggleDensity,
    viewMode = 'normal',
    onSetViewMode,
    onOpenPrintMargins,
    zoomLevel = 100,
    onSetZoom,
    isFullscreen,
    onToggleFullscreen
}) {
    const [allSheetsOpen, setAllSheetsOpen] = useState(false);
    const [contextMenu, setContextMenu] = useState(null); // { idx, x }
    const [dragIdx, setDragIdx] = useState(null);
    const footerRef = useRef(null);

    useEffect(() => {
        if (!allSheetsOpen && !contextMenu) return undefined;
        const onDocDown = (e) => {
            if (footerRef.current && !footerRef.current.contains(e.target)) {
                setAllSheetsOpen(false);
                setContextMenu(null);
            }
        };
        document.addEventListener('mousedown', onDocDown);
        return () => document.removeEventListener('mousedown', onDocDown);
    }, [allSheetsOpen, contextMenu]);

    const visibleCount = sheets.filter((s) => !s?.hidden).length;

    return (
        <footer
            ref={footerRef}
            className={`px-2 py-1 border-t flex items-center justify-between gap-2 select-none relative z-30 shrink-0 ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-700'
            }`}
        >
            {/* Left: Add Sheet + All Sheets Menu + Worksheet Tabs */}
            <div className="flex items-center gap-1 min-w-0 flex-1">
                {canEdit && (
                    <button
                        type="button"
                        onClick={onAddSheet}
                        aria-label="Add new worksheet"
                        title="Add New Worksheet (Shift+F11)"
                        className={`p-1.5 rounded-md transition shrink-0 ${
                            isDark ? 'hover:bg-slate-800 text-slate-300 hover:text-emerald-400' : 'hover:bg-slate-200 text-slate-600 hover:text-emerald-600'
                        }`}
                    >
                        <Plus size={14} />
                    </button>
                )}

                {/* All Sheets + Hidden Sheets Navigator */}
                <div className="relative shrink-0">
                    <button
                        type="button"
                        onClick={() => setAllSheetsOpen((v) => !v)}
                        aria-label="All worksheets menu"
                        aria-expanded={allSheetsOpen}
                        title="All Worksheets (including hidden)"
                        className={`p-1.5 rounded-md transition ${
                            isDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-200 text-slate-600'
                        }`}
                    >
                        <List size={14} />
                    </button>

                    {allSheetsOpen && (
                        <div
                            className={`absolute left-0 bottom-full mb-1 w-56 max-h-64 overflow-y-auto rounded-xl border shadow-2xl py-1 z-50 text-xs ${
                                isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                            }`}
                        >
                            <div className="px-2.5 py-1 text-[10px] font-bold uppercase opacity-60">Worksheets ({sheets.length})</div>
                            {sheets.map((sh, idx) => (
                                <div
                                    key={`${sh.name}-${idx}`}
                                    className={`px-2.5 py-1.5 flex items-center justify-between gap-2 ${
                                        idx === activeSheetIndex
                                            ? isDark ? 'bg-emerald-500/15 text-emerald-400 font-semibold' : 'bg-emerald-50 text-emerald-700 font-semibold'
                                            : isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                                    }`}
                                >
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (sh.hidden && canEdit) onToggleHideSheet(idx, false);
                                            onSelectSheet(idx);
                                            setAllSheetsOpen(false);
                                        }}
                                        className="flex-1 text-left truncate flex items-center gap-1.5"
                                    >
                                        {sh.tabColor && (
                                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: sh.tabColor }} />
                                        )}
                                        <span className={sh.hidden ? 'italic opacity-60' : ''}>{sh.name}</span>
                                    </button>
                                    {sh.hidden && canEdit && (
                                        <button
                                            type="button"
                                            onClick={() => onToggleHideSheet(idx, false)}
                                            className="text-[10px] text-sky-500 hover:underline flex items-center gap-0.5"
                                        >
                                            <Eye size={10} /> Unhide
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Visible Sheet Tabs */}
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0 flex-1 py-0.5">
                    {sheets.map((sh, idx) => {
                        if (sh.hidden) return null;
                        const isActive = idx === activeSheetIndex;
                        return (
                            <div
                                key={`${sh.name}-${idx}`}
                                draggable={canEdit}
                                onDragStart={() => setDragIdx(idx)}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={() => {
                                    if (canEdit && dragIdx !== null && dragIdx !== idx) {
                                        onReorderSheet?.(dragIdx, idx);
                                    }
                                    setDragIdx(null);
                                }}
                                onClick={() => onSelectSheet(idx)}
                                onDoubleClick={() => canEdit && onRenameSheet(idx)}
                                onContextMenu={(e) => {
                                    e.preventDefault();
                                    setContextMenu({ idx, x: e.clientX });
                                }}
                                style={{
                                    borderBottomColor: sh.tabColor || (isActive ? '#10b981' : 'transparent')
                                }}
                                className={`group flex items-center gap-1.5 px-3 py-1 rounded-md border-b-2 text-xs cursor-pointer shrink-0 transition ${
                                    isActive
                                        ? isDark
                                            ? 'bg-slate-950 text-white font-semibold shadow-xs ring-1 ring-slate-700'
                                            : 'bg-white text-emerald-700 font-semibold shadow-2xs ring-1 ring-slate-200'
                                        : isDark
                                            ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                                            : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                                }`}
                            >
                                <span className="truncate max-w-[140px]">{sh.name}</span>
                                <button
                                    type="button"
                                    aria-label={`Options for ${sh.name}`}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        const rect = e.currentTarget.getBoundingClientRect();
                                        setContextMenu({ idx, x: rect.left });
                                    }}
                                    className="p-0.5 rounded opacity-55 group-hover:opacity-100 hover:bg-slate-200/50 dark:hover:bg-slate-700/60"
                                >
                                    <ChevronDown size={11} />
                                </button>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Viewport-safe Dropup Context Menu for Sheet Tab */}
            {contextMenu !== null && sheets[contextMenu.idx] && (
                <div
                    style={{
                        left: typeof window !== 'undefined'
                            ? `${Math.max(8, Math.min(contextMenu.x, window.innerWidth - 220))}px`
                            : '16px'
                    }}
                    className={`fixed bottom-10 w-52 rounded-xl border shadow-2xl py-1.5 z-50 text-xs ${
                        isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                    }`}
                >
                    {canEdit && (
                        <>
                            <button
                                type="button"
                                onClick={() => { onRenameSheet(contextMenu.idx); setContextMenu(null); }}
                                className={`w-full px-3 py-1.5 text-left flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
                            >
                                <Edit3 size={12} /> Rename Sheet
                            </button>
                            <button
                                type="button"
                                onClick={() => { onDuplicateSheet(contextMenu.idx); setContextMenu(null); }}
                                className={`w-full px-3 py-1.5 text-left flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
                            >
                                <Copy size={12} /> Duplicate Sheet
                            </button>
                            {visibleCount > 1 && (
                                <button
                                    type="button"
                                    onClick={() => { onToggleHideSheet(contextMenu.idx, true); setContextMenu(null); }}
                                    className={`w-full px-3 py-1.5 text-left flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
                                >
                                    <Eye size={12} /> Hide Sheet
                                </button>
                            )}
                            <div className="px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 mt-1">
                                <div className="text-[10px] font-bold uppercase opacity-60 mb-1 flex items-center gap-1">
                                    <Palette size={10} /> Tab Color
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {TAB_COLORS.map((tc) => (
                                        <button
                                            key={tc.name}
                                            type="button"
                                            title={tc.name}
                                            onClick={() => { onSetSheetColor(contextMenu.idx, tc.value); setContextMenu(null); }}
                                            style={{ backgroundColor: tc.value || (isDark ? '#475569' : '#cbd5e1') }}
                                            className="w-4 h-4 rounded-full border border-white dark:border-slate-800 hover:scale-110 transition"
                                        />
                                    ))}
                                </div>
                            </div>
                            {visibleCount > 1 && (
                                <button
                                    type="button"
                                    onClick={() => { onDeleteSheet(contextMenu.idx); setContextMenu(null); }}
                                    className={`w-full px-3 py-1.5 text-left flex items-center gap-2 text-rose-500 border-t border-slate-200 dark:border-slate-800 mt-1 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
                                >
                                    <Trash2 size={12} /> Delete Sheet
                                </button>
                            )}
                        </>
                    )}
                </div>
            )}

            {/* Right: Selection Summary Metrics + Density + Zoom + Fullscreen */}
            <div className="flex items-center gap-2.5 text-[11px] shrink-0">
                {selectionStats && selectionStats.count > 1 && (
                    <div className="hidden lg:flex items-center gap-2.5 font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        <span>Count: <strong>{selectionStats.count}</strong></span>
                        {selectionStats.numCount > 0 && (
                            <>
                                <span>Sum: <strong>{selectionStats.sum.toLocaleString()}</strong></span>
                                <span>Avg: <strong>{selectionStats.avg.toFixed(2)}</strong></span>
                                <span>Min: <strong>{selectionStats.min.toLocaleString()}</strong></span>
                                <span>Max: <strong>{selectionStats.max.toLocaleString()}</strong></span>
                            </>
                        )}
                    </div>
                )}

                {collaboratorCount > 0 && (
                    <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-500 font-semibold">
                        <Users size={11} /> {collaboratorCount} live
                    </span>
                )}

                <button
                    type="button"
                    onClick={onToggleDensity}
                    title={`Grid density: ${densityMode}`}
                    className={`hidden md:inline-flex items-center gap-1 px-1.5 py-0.5 rounded ${
                        isDark ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-200 text-slate-600'
                    }`}
                >
                    <Rows size={11} />
                    <span className="capitalize">{densityMode}</span>
                </button>

                {onSetViewMode && (
                    <div
                        role="group"
                        aria-label="Workbook views"
                        className={`flex items-center gap-0.5 px-1 py-0.5 rounded-lg border ${
                            isDark ? 'border-slate-800 bg-slate-900/80' : 'border-slate-200 bg-white shadow-2xs'
                        }`}
                    >
                        {[
                            {
                                id: 'normal',
                                label: 'Normal View',
                                hint: 'Standard spreadsheet grid (Ctrl+Alt+1)',
                                active: viewMode === 'normal',
                                icon: Table2,
                                onClick: () => onSetViewMode('normal')
                            },
                            {
                                id: 'page_layout',
                                label: 'Page Layout',
                                hint: 'Edit headers, footers & margins on pages (Ctrl+Alt+2)',
                                active: viewMode === 'page_layout',
                                icon: LayoutTemplate,
                                onClick: () => onSetViewMode('page_layout')
                            },
                            {
                                id: 'page_break',
                                label: 'Page Break Preview',
                                hint: 'View page numbers & drag blue break lines (Ctrl+Alt+3)',
                                active: viewMode === 'page_break',
                                icon: Scissors,
                                onClick: () => onSetViewMode('page_break')
                            },
                            ...(onOpenPrintMargins ? [{
                                id: 'print_margins',
                                label: 'Print & Margins',
                                hint: 'Print setup, headers & draggable margins (Ctrl+P)',
                                active: false,
                                accent: true,
                                icon: Sliders,
                                onClick: onOpenPrintMargins
                            }] : [])
                        ].map((item) => {
                            const Icon = item.icon;
                            return (
                                <div key={item.id} className="relative group/vtip">
                                    <button
                                        type="button"
                                        onClick={item.onClick}
                                        aria-label={item.label}
                                        aria-pressed={item.active}
                                        title={`${item.label} — ${item.hint}`}
                                        className={`p-1.5 rounded transition flex items-center justify-center ${
                                            item.active
                                                ? 'bg-emerald-600 text-white shadow-xs'
                                                : item.accent
                                                    ? (isDark ? 'text-indigo-400 hover:bg-slate-800' : 'text-indigo-600 hover:bg-indigo-50')
                                                    : (isDark ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-100' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900')
                                        }`}
                                    >
                                        <Icon size={12} />
                                    </button>
                                    <div
                                        role="tooltip"
                                        className={`pointer-events-none opacity-0 group-hover/vtip:opacity-100 group-focus-within/vtip:opacity-100 transition-opacity duration-100 absolute bottom-full right-0 mb-2 z-[140] px-2.5 py-1.5 rounded-lg border shadow-xl whitespace-nowrap text-[11px] ${
                                            isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-slate-900 border-slate-800 text-white'
                                        }`}
                                    >
                                        <div className="font-bold">{item.label}</div>
                                        <div className="text-[10px] text-slate-300">{item.hint}</div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        onClick={() => onSetZoom(Math.max(50, zoomLevel - 10))}
                        aria-label="Zoom out"
                        className={`p-1 rounded ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-200'}`}
                    >
                        <Minus size={11} />
                    </button>
                    <span className="font-mono text-[11px] w-10 text-center font-semibold">{zoomLevel}%</span>
                    <button
                        type="button"
                        onClick={() => onSetZoom(Math.min(200, zoomLevel + 10))}
                        aria-label="Zoom in"
                        className={`p-1 rounded ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-200'}`}
                    >
                        <Plus size={11} />
                    </button>
                </div>

                <button
                    type="button"
                    onClick={onToggleFullscreen}
                    aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                    title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Grid'}
                    className={`p-1 rounded ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-200'}`}
                >
                    {isFullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
                </button>
            </div>
        </footer>
    );
}
