'use client';

import React from 'react';
import { BarChart2, X, Plus, Trash2, Sparkles, Check, Crosshair } from 'lucide-react';
import { PALETTES } from '../utils/sheetHelpers';

/**
 * Right-side Chart Builder & Statistical Inspector Drawer.
 * Supports live in-place editing of selected existing charts as well as inserting new charts.
 */
export default function ChartInspectorDrawer({
    isOpen,
    onClose,
    isDark,
    canEdit,
    selectionRange,
    chartConfig,
    setChartConfig,
    availableCols = [],
    onInsertEmbeddedChart,
    activeSheetCharts = [],
    onDeleteEmbeddedChart,
    editingChartId = null,
    onUpdateEditingChart,
    onClearEditingChart,
    onSelectChartForEdit,
    onPickRangeFromSelection,
    statsSummary
}) {
    if (!isOpen) return null;

    const rangeLabel = selectionRange
        ? (selectionRange.start === selectionRange.end ? selectionRange.start : `${selectionRange.start}:${selectionRange.end}`)
        : 'A1:D5';

    const updateConfigField = (patch) => {
        setChartConfig((prev) => {
            const next = { ...prev, ...patch };
            return next;
        });
        if (editingChartId && canEdit) {
            onUpdateEditingChart?.(editingChartId, patch);
        }
    };

    return (
        <aside
            aria-label="Chart builder and statistical inspector"
            className={`w-80 border-l flex flex-col shrink-0 h-full overflow-y-auto ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
            }`}
        >
            <div className={`px-3.5 py-2.5 border-b flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                <div className="flex items-center gap-2 font-bold text-xs">
                    <BarChart2 size={14} className="text-emerald-500" />
                    <span>{editingChartId ? 'Edit Chart & Stats' : 'Chart & Stats Inspector'}</span>
                </div>
                <button type="button" onClick={onClose} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800" aria-label="Close inspector">
                    <X size={14} />
                </button>
            </div>

            <div className="p-3.5 space-y-4 text-xs">
                {/* Selection Stats */}
                {statsSummary && (
                    <div className={`p-3 rounded-xl border space-y-1.5 ${isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase opacity-60">
                            <span>Selection Stats ({rangeLabel})</span>
                            <Sparkles size={11} className="text-emerald-500" />
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                            <div>Cells: <strong>{statsSummary.count}</strong></div>
                            <div>Numeric: <strong>{statsSummary.numCount}</strong></div>
                            <div>Sum: <strong>{statsSummary.sum.toLocaleString()}</strong></div>
                            <div>Mean: <strong>{statsSummary.avg.toFixed(2)}</strong></div>
                            <div>Min: <strong>{statsSummary.min.toLocaleString()}</strong></div>
                            <div>Max: <strong>{statsSummary.max.toLocaleString()}</strong></div>
                        </div>
                    </div>
                )}

                {/* Chart Configuration */}
                <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-bold uppercase opacity-60">
                                {editingChartId ? 'Editing Existing Chart' : 'New Embedded Chart'}
                            </span>
                            {editingChartId && (
                                <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/15 text-emerald-500">
                                    Live Sync
                                </span>
                            )}
                        </div>
                        {editingChartId && (
                            <button
                                type="button"
                                onClick={onClearEditingChart}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-600/10 text-emerald-500 hover:bg-emerald-600/20"
                            >
                                <Plus size={10} /> New Chart
                            </button>
                        )}
                    </div>

                    <div>
                        <label className="block text-[11px] font-semibold mb-1">Chart Title</label>
                        <input
                            type="text"
                            disabled={!canEdit && Boolean(editingChartId)}
                            value={chartConfig.title}
                            onChange={(e) => updateConfigField({ title: e.target.value })}
                            className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${
                                isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-300'
                            }`}
                        />
                    </div>

                    <div>
                        <div className="flex items-center justify-between mb-1">
                            <label className="block text-[11px] font-semibold">Data Range</label>
                            {canEdit && (
                                <button
                                    type="button"
                                    onClick={onPickRangeFromSelection}
                                    title="Use active grid selection"
                                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-500 hover:underline"
                                >
                                    <Crosshair size={10} /> Use Grid Selection ({rangeLabel})
                                </button>
                            )}
                        </div>
                        <input
                            type="text"
                            disabled={!canEdit && Boolean(editingChartId)}
                            value={chartConfig.range}
                            placeholder={rangeLabel}
                            onChange={(e) => updateConfigField({ range: e.target.value.toUpperCase() })}
                            className={`w-full px-2.5 py-1.5 rounded-lg border font-mono text-xs ${
                                isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-300'
                            }`}
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className="block text-[11px] font-semibold mb-1">Chart Type</label>
                            <select
                                disabled={!canEdit && Boolean(editingChartId)}
                                value={chartConfig.type}
                                onChange={(e) => updateConfigField({ type: e.target.value })}
                                className={`w-full px-2 py-1.5 rounded-lg border text-xs ${
                                    isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-300'
                                }`}
                            >
                                <option value="bar">Bar</option>
                                <option value="line">Line</option>
                                <option value="area">Area</option>
                                <option value="pie">Pie</option>
                                <option value="donut">Donut</option>
                                <option value="scatter">Scatter</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-[11px] font-semibold mb-1">Palette</label>
                            <select
                                disabled={!canEdit && Boolean(editingChartId)}
                                value={chartConfig.palette}
                                onChange={(e) => updateConfigField({ palette: e.target.value })}
                                className={`w-full px-2 py-1.5 rounded-lg border text-xs ${
                                    isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-300'
                                }`}
                            >
                                {Object.keys(PALETTES).map((p) => (
                                    <option key={p} value={p} className="capitalize">{p}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {availableCols.length > 0 && (
                        <div>
                            <label className="block text-[11px] font-semibold mb-1">Series Columns</label>
                            <div className="flex flex-wrap gap-1.5">
                                {availableCols.map((colKey) => {
                                    const active = chartConfig.seriesCols.includes(colKey);
                                    return (
                                        <button
                                            key={colKey}
                                            type="button"
                                            disabled={!canEdit && Boolean(editingChartId)}
                                            onClick={() => {
                                                const nextSeriesCols = active
                                                    ? chartConfig.seriesCols.filter((c) => c !== colKey)
                                                    : [...chartConfig.seriesCols, colKey];
                                                updateConfigField({ seriesCols: nextSeriesCols });
                                            }}
                                            className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                                                active
                                                    ? 'bg-emerald-600 text-white border-emerald-500'
                                                    : isDark ? 'bg-slate-950 border-slate-700 text-slate-300' : 'bg-slate-50 border-slate-300 text-slate-700'
                                            }`}
                                        >
                                            {colKey}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {editingChartId ? (
                        <div className="grid grid-cols-2 gap-2 pt-0.5">
                            <button
                                type="button"
                                onClick={onClearEditingChart}
                                className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center justify-center gap-1.5 transition"
                            >
                                <Check size={14} /> Done Editing
                            </button>
                            <button
                                type="button"
                                disabled={!canEdit}
                                onClick={onInsertEmbeddedChart}
                                className={`py-2 rounded-xl font-semibold border flex items-center justify-center gap-1 transition disabled:opacity-40 ${
                                    isDark
                                        ? 'border-slate-700 bg-slate-950 hover:bg-slate-800 text-slate-200'
                                        : 'border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700'
                                }`}
                            >
                                <Plus size={13} /> Save as Copy
                            </button>
                        </div>
                    ) : (
                        <button
                            type="button"
                            disabled={!canEdit}
                            onClick={onInsertEmbeddedChart}
                            className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-semibold flex items-center justify-center gap-1.5 transition"
                        >
                            <Plus size={14} /> Insert Floating Chart on Sheet
                        </button>
                    )}
                </div>

                {/* Active Charts List */}
                {activeSheetCharts.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <div className="text-[10px] font-bold uppercase opacity-60">Charts on Active Sheet (Click to Edit)</div>
                        {activeSheetCharts.map((ch) => {
                            const isCurrent = editingChartId === ch.id;
                            return (
                                <div
                                    key={ch.id}
                                    onClick={() => onSelectChartForEdit?.(ch)}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            onSelectChartForEdit?.(ch);
                                        }
                                    }}
                                    className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between cursor-pointer transition ${
                                        isCurrent
                                            ? 'border-emerald-500 bg-emerald-500/10'
                                            : isDark
                                                ? 'bg-slate-950 border-slate-800 hover:border-slate-700'
                                                : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                                    }`}
                                >
                                    <div className="truncate flex items-center gap-1.5">
                                        <span className="font-semibold truncate">{ch.title || 'Chart'}</span>
                                        <span className="text-[10px] opacity-60 uppercase shrink-0">{ch.type}</span>
                                        {isCurrent && (
                                            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-500/20 text-emerald-500 shrink-0">
                                                Active
                                            </span>
                                        )}
                                    </div>
                                    {canEdit && (
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onDeleteEmbeddedChart?.(ch.id);
                                            }}
                                            className="text-rose-500 p-0.5 hover:opacity-75 shrink-0"
                                            title="Remove chart"
                                        >
                                            <Trash2 size={12} />
                                        </button>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </aside>
    );
}
