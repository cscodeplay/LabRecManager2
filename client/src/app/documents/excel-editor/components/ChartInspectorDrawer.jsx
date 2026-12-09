'use client';

import React, { useState } from 'react';
import { BarChart2, X, Plus, Trash2, Sparkles, Crosshair, SlidersHorizontal, ArrowLeftRight, Moon, Sun } from 'lucide-react';
import { PALETTES, CHART_THEMES } from '../utils/sheetHelpers';

/**
 * Right-side Excel-parity Chart Builder, Customize Elements, & Statistical Inspector Drawer.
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
    const [activeSection, setActiveSection] = useState('setup'); // 'setup' | 'customize'

    if (!isOpen) return null;

    const rangeLabel = selectionRange
        ? (selectionRange.start === selectionRange.end ? selectionRange.start : `${selectionRange.start}:${selectionRange.end}`)
        : 'A1:D5';

    const updateConfigField = (patch) => {
        setChartConfig((prev) => ({ ...prev, ...patch }));
        if (editingChartId && canEdit) {
            onUpdateEditingChart?.(editingChartId, patch);
        }
    };

    const isReadOnlyExisting = !canEdit && Boolean(editingChartId);
    const inputCls = `w-full px-2.5 py-1.5 rounded-lg border text-xs ${
        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
    }`;
    const chipBtn = (active) => `px-2 py-1 rounded-md text-[11px] font-semibold border transition ${
        active
            ? 'bg-emerald-600 text-white border-emerald-500'
            : isDark ? 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500' : 'bg-slate-50 border-slate-300 text-slate-700 hover:border-slate-400'
    }`;

    const legendPos = chartConfig.legendPosition || (chartConfig.showLegend === false ? 'none' : 'bottom');
    const chartType = chartConfig.type || 'bar';
    const baseChartType = chartType.replace(/3d$/, '');
    const isPieOrDonut = baseChartType === 'pie' || baseChartType === 'donut';
    const isLineOrArea = baseChartType === 'line' || baseChartType === 'area';
    const isBarOrArea = baseChartType === 'bar' || baseChartType === 'bar_horizontal' || baseChartType === 'area' || chartType === 'bar3d_horizontal';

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
                    <span>{editingChartId ? 'Format Chart & Stats' : 'Chart & Stats Inspector'}</span>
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

                {/* Chart Header & Section Tabs */}
                <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-bold uppercase opacity-60">
                                {editingChartId ? 'Editing Existing Chart' : 'New Embedded Chart'}
                            </span>
                            {editingChartId && (
                                <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/15 text-emerald-500">
                                    Auto-Synced Live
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

                    <div className={`grid grid-cols-2 p-0.5 rounded-xl border ${isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'}`}>
                        <button
                            type="button"
                            onClick={() => setActiveSection('setup')}
                            className={`py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                                activeSection === 'setup'
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            <BarChart2 size={11} /> Data & Type
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveSection('customize')}
                            className={`py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                                activeSection === 'customize'
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            <SlidersHorizontal size={11} /> Excel Options
                        </button>
                    </div>

                    {activeSection === 'setup' ? (
                        <div className="space-y-2.5">
                            <div>
                                <div className="flex items-center justify-between mb-1">
                                    <label className="block text-[11px] font-semibold">Chart Title</label>
                                    <div className="flex items-center gap-1">
                                        {['left', 'center'].map((al) => (
                                            <button
                                                key={al}
                                                type="button"
                                                disabled={isReadOnlyExisting}
                                                onClick={() => updateConfigField({ titleAlign: al })}
                                                className={`px-1.5 py-0.5 rounded text-[10px] capitalize border ${
                                                    (chartConfig.titleAlign || 'left') === al
                                                        ? 'bg-emerald-600 text-white border-emerald-500'
                                                        : isDark ? 'border-slate-700 text-slate-400' : 'border-slate-300 text-slate-600'
                                                }`}
                                            >
                                                {al}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <input
                                    type="text"
                                    disabled={isReadOnlyExisting}
                                    value={chartConfig.title}
                                    onChange={(e) => updateConfigField({ title: e.target.value })}
                                    className={inputCls}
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
                                            <Crosshair size={10} /> Use Grid ({rangeLabel})
                                        </button>
                                    )}
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <input
                                        type="text"
                                        disabled={isReadOnlyExisting}
                                        value={chartConfig.range}
                                        placeholder={rangeLabel}
                                        onChange={(e) => updateConfigField({ range: e.target.value.toUpperCase() })}
                                        className={`${inputCls} font-mono`}
                                    />
                                    <button
                                        type="button"
                                        disabled={isReadOnlyExisting}
                                        onClick={() => updateConfigField({ switchRowCol: !chartConfig.switchRowCol, seriesCols: [] })}
                                        title="Switch Row / Column data orientation"
                                        aria-label="Switch Row / Column"
                                        className={`px-2 py-1.5 rounded-lg border shrink-0 transition flex items-center gap-1 text-[10px] font-semibold ${
                                            chartConfig.switchRowCol
                                                ? 'bg-emerald-600 text-white border-emerald-500'
                                                : isDark ? 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500' : 'bg-slate-50 border-slate-300 text-slate-700 hover:border-slate-400'
                                        }`}
                                    >
                                        <ArrowLeftRight size={11} />
                                        <span>Swap</span>
                                    </button>
                                </div>
                                {/* Explicit Header Row / Category Column Controls */}
                                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                    <button
                                        type="button"
                                        disabled={isReadOnlyExisting}
                                        onClick={() => {
                                            const next = chartConfig.useFirstRowAsHeaders === false ? 'auto' : chartConfig.useFirstRowAsHeaders === true ? false : true;
                                            updateConfigField({ useFirstRowAsHeaders: next, seriesCols: [] });
                                        }}
                                        className={chipBtn(chartConfig.useFirstRowAsHeaders !== false)}
                                        title="Cycle Row 1 Headers: Auto -> On -> Off"
                                    >
                                        Row 1 Headers: {chartConfig.useFirstRowAsHeaders === 'auto' || chartConfig.useFirstRowAsHeaders === undefined ? 'Auto' : chartConfig.useFirstRowAsHeaders ? 'On' : 'Off'}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={isReadOnlyExisting}
                                        onClick={() => {
                                            const next = chartConfig.useFirstColAsLabels === true ? false : chartConfig.useFirstColAsLabels === false ? 'auto' : true;
                                            updateConfigField({ useFirstColAsLabels: next, seriesCols: [] });
                                        }}
                                        className={chipBtn(chartConfig.useFirstColAsLabels !== false)}
                                        title="Cycle 1st Col Labels: Auto -> On -> Off (keep Off when 1st column is numeric data)"
                                    >
                                        1st Col Labels: {chartConfig.useFirstColAsLabels === 'auto' || chartConfig.useFirstColAsLabels === undefined ? 'Auto' : chartConfig.useFirstColAsLabels ? 'On' : 'Off'}
                                    </button>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="block text-[11px] font-semibold mb-1">Chart Type (2D &amp; 3D)</label>
                                    <select
                                        disabled={isReadOnlyExisting}
                                        value={chartType === 'bar' && chartConfig.barLayout === 'horizontal' ? 'bar_horizontal' : chartType}
                                        onChange={(e) => {
                                            const v = e.target.value;
                                            if (v === 'bar_horizontal') {
                                                updateConfigField({ type: 'bar', barLayout: 'horizontal' });
                                            } else if (v === 'bar') {
                                                updateConfigField({ type: 'bar', barLayout: 'vertical' });
                                            } else {
                                                updateConfigField({ type: v });
                                            }
                                        }}
                                        className={inputCls}
                                    >
                                        <optgroup label="2D Charts (Excel)">
                                            <option value="bar">Column (Vertical)</option>
                                            <option value="bar_horizontal">Bar (Horizontal)</option>
                                            <option value="line">Line</option>
                                            <option value="area">Area</option>
                                            <option value="pie">Pie</option>
                                            <option value="donut">Doughnut</option>
                                            <option value="scatter">Scatter</option>
                                        </optgroup>
                                        <optgroup label="3D Charts (Excel)">
                                            <option value="bar3d">3D Column</option>
                                            <option value="bar3d_horizontal">3D Horizontal Bar</option>
                                            <option value="area3d">3D Area</option>
                                            <option value="pie3d">3D Pie</option>
                                            <option value="donut3d">3D Doughnut</option>
                                        </optgroup>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-[11px] font-semibold mb-1">Color Palette</label>
                                    <select
                                        disabled={isReadOnlyExisting}
                                        value={chartConfig.palette}
                                        onChange={(e) => updateConfigField({ palette: e.target.value })}
                                        className={inputCls}
                                    >
                                        {Object.keys(PALETTES).map((p) => (
                                            <option key={p} value={p} className="capitalize">{p}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Color Palette Preview Strip */}
                            <div className="flex items-center gap-1 px-0.5">
                                {(PALETTES[chartConfig.palette] || PALETTES.emerald).map((hex, idx) => (
                                    <span key={idx} className="h-2 flex-1 rounded-full" style={{ backgroundColor: hex }} />
                                ))}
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
                                                    disabled={isReadOnlyExisting}
                                                    onClick={() => {
                                                        const nextSeriesCols = active
                                                            ? chartConfig.seriesCols.filter((c) => c !== colKey)
                                                            : [...chartConfig.seriesCols, colKey];
                                                        updateConfigField({ seriesCols: nextSeriesCols });
                                                    }}
                                                    className={chipBtn(active)}
                                                >
                                                    {colKey}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {/* Legend Position (Excel parity) */}
                            <div>
                                <label className="block text-[11px] font-semibold mb-1">Legend Position</label>
                                <div className="grid grid-cols-5 gap-1">
                                    {[
                                        { id: 'top', label: 'Top' },
                                        { id: 'bottom', label: 'Bottom' },
                                        { id: 'left', label: 'Left' },
                                        { id: 'right', label: 'Right' },
                                        { id: 'none', label: 'None' }
                                    ].map((pos) => (
                                        <button
                                            key={pos.id}
                                            type="button"
                                            disabled={isReadOnlyExisting}
                                            onClick={() => updateConfigField({
                                                legendPosition: pos.id,
                                                showLegend: pos.id !== 'none'
                                            })}
                                            className={`py-1 rounded-md text-[10px] font-semibold border transition ${
                                                legendPos === pos.id
                                                    ? 'bg-emerald-600 text-white border-emerald-500'
                                                    : isDark ? 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500' : 'bg-slate-50 border-slate-300 text-slate-700 hover:border-slate-400'
                                            }`}
                                        >
                                            {pos.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Chart Surface Style / Dark Mode Chart (Excel parity) */}
                            <div>
                                <div className="flex items-center justify-between mb-1">
                                    <label className="block text-[11px] font-semibold">Chart Style / Dark Mode</label>
                                    <button
                                        type="button"
                                        disabled={isReadOnlyExisting}
                                        onClick={() => updateConfigField({
                                            chartTheme: chartConfig.chartTheme === 'dark_slate' ? 'light' : 'dark_slate'
                                        })}
                                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-500 hover:underline"
                                    >
                                        {CHART_THEMES[chartConfig.chartTheme]?.forceDark ? <Sun size={10} /> : <Moon size={10} />}
                                        {CHART_THEMES[chartConfig.chartTheme]?.forceDark ? 'Switch Light' : 'Dark Chart'}
                                    </button>
                                </div>
                                <select
                                    disabled={isReadOnlyExisting}
                                    value={chartConfig.chartTheme || 'auto'}
                                    onChange={(e) => updateConfigField({ chartTheme: e.target.value })}
                                    className={inputCls}
                                >
                                    {Object.values(CHART_THEMES).map((th) => (
                                        <option key={th.id} value={th.id}>{th.label}</option>
                                    ))}
                                </select>
                            </div>

                            {/* Axis Titles */}
                            {!isPieOrDonut && (
                                <div className="space-y-2">
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <label className="block text-[11px] font-semibold mb-1">X-Axis Title</label>
                                            <input
                                                type="text"
                                                disabled={isReadOnlyExisting}
                                                value={chartConfig.xAxisTitle || ''}
                                                placeholder="Click chart label or type..."
                                                onChange={(e) => updateConfigField({ xAxisTitle: e.target.value })}
                                                className={inputCls}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold mb-1">Y-Axis Title</label>
                                            <input
                                                type="text"
                                                disabled={isReadOnlyExisting}
                                                value={chartConfig.yAxisTitle || ''}
                                                placeholder="Click chart label or type..."
                                                onChange={(e) => updateConfigField({ yAxisTitle: e.target.value })}
                                                className={inputCls}
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-semibold mb-1">Axis Number Format</label>
                                        <select
                                            disabled={isReadOnlyExisting}
                                            value={chartConfig.yAxisFormat || 'auto'}
                                            onChange={(e) => updateConfigField({ yAxisFormat: e.target.value })}
                                            className={inputCls}
                                        >
                                            <option value="auto">Auto</option>
                                            <option value="number">Number (1,234)</option>
                                            <option value="currency">Currency ($ / ₹)</option>
                                            <option value="percent">Percent (%)</option>
                                            <option value="compact">Compact (1.2K / 1M)</option>
                                        </select>
                                    </div>
                                </div>
                            )}

                            {/* Gridlines & Data Labels */}
                            <div>
                                <label className="block text-[11px] font-semibold mb-1">Chart Elements</label>
                                <div className="flex flex-wrap gap-1.5">
                                    <button
                                        type="button"
                                        disabled={isReadOnlyExisting}
                                        onClick={() => updateConfigField({ showDataLabels: !chartConfig.showDataLabels })}
                                        className={chipBtn(Boolean(chartConfig.showDataLabels))}
                                    >
                                        Data Labels
                                    </button>
                                    {!isPieOrDonut && (
                                        <>
                                            <button
                                                type="button"
                                                disabled={isReadOnlyExisting}
                                                onClick={() => updateConfigField({ showHorizontalGrid: chartConfig.showHorizontalGrid === false })}
                                                className={chipBtn(chartConfig.showHorizontalGrid !== false)}
                                            >
                                                H Gridlines
                                            </button>
                                            <button
                                                type="button"
                                                disabled={isReadOnlyExisting}
                                                onClick={() => updateConfigField({ showVerticalGrid: !chartConfig.showVerticalGrid })}
                                                className={chipBtn(Boolean(chartConfig.showVerticalGrid))}
                                            >
                                                V Gridlines
                                            </button>
                                        </>
                                    )}
                                </div>
                                {chartConfig.showDataLabels && (chartConfig.type === 'bar' || chartConfig.type === 'column') && (
                                    <div className="mt-2">
                                        <label className="block text-[10px] font-semibold opacity-75 mb-1">Data Label Position</label>
                                        <div className="grid grid-cols-3 gap-1">
                                            {[
                                                { id: 'outside', label: 'Outside' },
                                                { id: 'insideTop', label: 'Inside Top' },
                                                { id: 'insideBottom', label: 'Inside Bottom' }
                                            ].map((opt) => (
                                                <button
                                                    key={opt.id}
                                                    type="button"
                                                    disabled={isReadOnlyExisting}
                                                    onClick={() => updateConfigField({ dataLabelPosition: opt.id })}
                                                    className={`py-1 rounded-md text-[10px] font-semibold border transition ${
                                                        (chartConfig.dataLabelPosition || 'outside') === opt.id
                                                            ? 'bg-emerald-600 text-white border-emerald-500'
                                                            : isDark ? 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500' : 'bg-slate-50 border-slate-300 text-slate-700 hover:border-slate-400'
                                                    }`}
                                                >
                                                    {opt.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Series Mode Options (Stacking, Curves, Markers, Bounds) */}
                            {isBarOrArea && (
                                <div>
                                    <label className="block text-[11px] font-semibold mb-1">Series Grouping</label>
                                    <div className="grid grid-cols-2 gap-1.5">
                                        {[
                                            { id: 'clustered', label: 'Clustered' },
                                            { id: 'stacked', label: 'Stacked' }
                                        ].map((st) => (
                                            <button
                                                key={st.id}
                                                type="button"
                                                disabled={isReadOnlyExisting}
                                                onClick={() => updateConfigField({ stacking: st.id })}
                                                className={chipBtn((chartConfig.stacking || 'clustered') === st.id)}
                                            >
                                                {st.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {isLineOrArea && (
                                <div className="grid grid-cols-2 gap-1.5">
                                    <button
                                        type="button"
                                        disabled={isReadOnlyExisting}
                                        onClick={() => updateConfigField({ lineCurve: chartConfig.lineCurve === 'linear' ? 'monotone' : 'linear' })}
                                        className={chipBtn((chartConfig.lineCurve || 'monotone') === 'monotone')}
                                    >
                                        Smooth Curve
                                    </button>
                                    <button
                                        type="button"
                                        disabled={isReadOnlyExisting}
                                        onClick={() => updateConfigField({ showMarkers: chartConfig.showMarkers === false })}
                                        className={chipBtn(chartConfig.showMarkers !== false)}
                                    >
                                        Data Markers
                                    </button>
                                </div>
                            )}

                            {!isPieOrDonut && (
                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <label className="block text-[11px] font-semibold mb-1">Axis Min (Optional)</label>
                                        <input
                                            type="number"
                                            disabled={isReadOnlyExisting}
                                            value={chartConfig.yAxisMin ?? ''}
                                            placeholder="Auto"
                                            onChange={(e) => updateConfigField({ yAxisMin: e.target.value })}
                                            className={`${inputCls} font-mono`}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-semibold mb-1">Axis Max (Optional)</label>
                                        <input
                                            type="number"
                                            disabled={isReadOnlyExisting}
                                            value={chartConfig.yAxisMax ?? ''}
                                            placeholder="Auto"
                                            onChange={(e) => updateConfigField({ yAxisMax: e.target.value })}
                                            className={`${inputCls} font-mono`}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {editingChartId ? (
                        <button
                            type="button"
                            disabled={!canEdit}
                            onClick={onInsertEmbeddedChart}
                            className={`w-full py-2 rounded-xl font-semibold border flex items-center justify-center gap-1.5 transition disabled:opacity-40 ${
                                isDark
                                    ? 'border-slate-700 bg-slate-950 hover:bg-slate-800 text-slate-200'
                                    : 'border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700'
                            }`}
                        >
                            <Plus size={13} /> Save as Copy on Sheet
                        </button>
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
