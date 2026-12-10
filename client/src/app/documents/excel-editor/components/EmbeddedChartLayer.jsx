'use client';

import React, { useRef, useState } from 'react';
import {
    ResponsiveContainer, BarChart, Bar, LineChart, Line, AreaChart, Area,
    PieChart, Pie, Cell, ScatterChart, Scatter, XAxis, YAxis, CartesianGrid,
    Tooltip, Legend, LabelList
} from 'recharts';
import { X, Download, Copy, Check, Move, Settings2, Bold, Italic, Moon, Sun } from 'lucide-react';
import toast from 'react-hot-toast';
import { PALETTES, CHART_THEMES, EXCEL_FONT_FAMILIES } from '../utils/sheetHelpers';
import ThreeDChartSvg from './ThreeDChartSvg';

const INLINE_LABEL_SWATCHES = ['#0f172a', '#475569', '#f8fafc', '#10b981', '#38bdf8', '#f59e0b', '#ef4444'];

function resolveChartThemeColors(chart, sheetIsDark) {
    const preset = CHART_THEMES[chart?.chartTheme || 'auto'];
    const useDark = preset?.forceDark !== null && preset?.forceDark !== undefined ? preset.forceDark : Boolean(sheetIsDark);
    if (preset && preset.id !== 'auto') {
        return { ...preset, isDarkSurface: useDark };
    }
    return useDark
        ? { ...CHART_THEMES.dark_slate, bg: '#0f172a', headerBg: '#020617', isDarkSurface: true }
        : { ...CHART_THEMES.light, isDarkSurface: false };
}

function formatAxisTickValue(val, fmt = 'auto') {
    const num = Number(val);
    if (isNaN(num)) return val;
    if (fmt === 'currency') return `$${num.toLocaleString()}`;
    if (fmt === 'percent') return `${Math.round(num * 100)}%`;
    if (fmt === 'compact') {
        if (Math.abs(num) >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
        if (Math.abs(num) >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
        return String(num);
    }
    if (fmt === 'number') return num.toLocaleString();
    return val;
}

/**
 * Draggable / resizable pinned chart cards overlaid onto the active worksheet grid
 * supporting 2D & 3D charts, Excel dark-mode chart styles, live auto-sync,
 * inline editable & formattable Title / Axis labels, PNG download, and icon-only clipboard copy.
 */
export default function EmbeddedChartLayer({
    charts = [],
    isDark,
    canEdit,
    selectedChartId = null,
    buildChartData,
    onMoveChart,
    onResizeChart,
    onDeleteChart,
    onInspectChart,
    onUpdateChart
}) {
    const [dragState, setDragState] = useState(null);
    const [copiedChartId, setCopiedChartId] = useState(null);
    const [selectedLabel, setSelectedLabel] = useState(null); // { chartId, target: 'title' | 'xAxisTitle' | 'yAxisTitle' }
    const [editingLabel, setEditingLabel] = useState(null); // { chartId, target, draft }
    const cardRefs = useRef({});

    if (!Array.isArray(charts) || charts.length === 0) return null;

    const renderChartToPngBlob = (chart) => new Promise((resolve, reject) => {
        const container = cardRefs.current[chart.id];
        const svg = container?.querySelector('svg.recharts-surface') || container?.querySelector('svg');
        if (!svg) {
            reject(new Error('No rendered chart SVG available'));
            return;
        }
        const themeColors = resolveChartThemeColors(chart, isDark);
        const clone = svg.cloneNode(true);
        const rect = svg.getBoundingClientRect();
        const svgW = Math.max(320, Math.round(rect.width || svg.clientWidth || 420));
        const svgH = Math.max(180, Math.round(rect.height || svg.clientHeight || 240));
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        clone.setAttribute('width', String(svgW));
        clone.setAttribute('height', String(svgH));

        const xml = new XMLSerializer().serializeToString(clone);
        const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(svgBlob);
        const img = new Image();
        img.onload = () => {
            const scaleFactor = 2;
            const headerH = chart.title ? 34 : 12;
            const padX = 14;
            const canvas = document.createElement('canvas');
            canvas.width = (svgW + padX * 2) * scaleFactor;
            canvas.height = (svgH + headerH + 14) * scaleFactor;
            const ctx = canvas.getContext('2d');
            ctx.scale(scaleFactor, scaleFactor);
            ctx.fillStyle = themeColors.bg || (isDark ? '#0f172a' : '#ffffff');
            ctx.fillRect(0, 0, canvas.width / scaleFactor, canvas.height / scaleFactor);

            if (chart.title) {
                const tStyle = chart.titleStyle || {};
                ctx.fillStyle = tStyle.color || themeColors.titleColor || (isDark ? '#f8fafc' : '#0f172a');
                ctx.font = `${tStyle.italic ? 'italic ' : ''}${tStyle.bold === false ? '500' : 'bold'} ${tStyle.fontSize || 13}px ${tStyle.fontFamily || 'system-ui, sans-serif'}`;
                ctx.fillText(String(chart.title), padX, 22);
            }
            ctx.drawImage(img, padX, headerH, svgW, svgH);
            URL.revokeObjectURL(url);
            canvas.toBlob((blob) => {
                if (blob) resolve(blob);
                else reject(new Error('Failed to encode PNG image'));
            }, 'image/png');
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Failed to rasterize chart SVG'));
        };
        img.src = url;
    });

    const downloadBlob = (blob, title) => {
        const objUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objUrl;
        a.download = `${(title || 'chart').replace(/[^a-z0-9_-]/gi, '_')}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(objUrl), 1000);
    };

    const exportChartPng = async (chart) => {
        try {
            const blob = await renderChartToPngBlob(chart);
            downloadBlob(blob, chart.title);
        } catch (err) {
            toast.error(err?.message || 'Could not export chart image');
        }
    };

    const copyChartAsImage = async (chart) => {
        try {
            const blob = await renderChartToPngBlob(chart);
            if (typeof navigator !== 'undefined' && navigator.clipboard?.write && typeof window.ClipboardItem !== 'undefined') {
                await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
                setCopiedChartId(chart.id);
                setTimeout(() => setCopiedChartId((prev) => (prev === chart.id ? null : prev)), 1600);
                toast.success('Chart copied as image');
                return;
            }
            downloadBlob(blob, chart.title);
            toast('Clipboard image API unavailable here; downloaded PNG instead', { icon: 'ℹ️' });
        } catch {
            try {
                const blob = await renderChartToPngBlob(chart);
                downloadBlob(blob, chart.title);
                toast('Browser blocked clipboard image write; downloaded PNG instead', { icon: 'ℹ️' });
            } catch (err) {
                toast.error(err?.message || 'Could not copy chart image');
            }
        }
    };

    const startDrag = (e, chart) => {
        if (!canEdit || editingLabel?.chartId === chart.id) return;
        e.preventDefault();
        e.stopPropagation();
        onInspectChart?.(chart);
        const startX = e.clientX;
        const startY = e.clientY;
        const origX = chart.x ?? 420;
        const origY = chart.y ?? 64;
        setDragState(chart.id);

        const onMove = (ev) => {
            onMoveChart?.(chart.id, Math.max(48, origX + (ev.clientX - startX)), Math.max(28, origY + (ev.clientY - startY)));
        };
        const onUp = () => {
            setDragState(null);
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    };

    const startResize = (e, chart) => {
        if (!canEdit) return;
        e.preventDefault();
        e.stopPropagation();
        const startX = e.clientX;
        const startY = e.clientY;
        const origW = chart.width ?? 420;
        const origH = chart.height ?? 280;

        const onMove = (ev) => {
            onResizeChart?.(
                chart.id,
                Math.max(280, origW + (ev.clientX - startX)),
                Math.max(210, origH + (ev.clientY - startY))
            );
        };
        const onUp = () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    };

    const commitInlineLabel = () => {
        if (!editingLabel) return;
        const { chartId, target, draft } = editingLabel;
        onUpdateChart?.(chartId, { [target]: draft });
        setEditingLabel(null);
    };

    const updateInlineLabelStyle = (chart, target, patch) => {
        const styleKey = `${target}Style`;
        const prev = chart[styleKey] || {};
        onUpdateChart?.(chart.id, { [styleKey]: { ...prev, ...patch } });
    };

    const renderLegendElement = (chart, themeColors) => {
        const legendPos = chart.legendPosition || (chart.showLegend === false ? 'none' : 'bottom');
        if (legendPos === 'none') return null;
        const baseStyle = { fontSize: 10, color: themeColors.legendColor };
        if (legendPos === 'top') {
            return <Legend verticalAlign="top" align="center" height={24} wrapperStyle={baseStyle} />;
        }
        if (legendPos === 'left') {
            return <Legend verticalAlign="middle" align="left" layout="vertical" width={88} wrapperStyle={{ ...baseStyle, paddingRight: 6 }} />;
        }
        if (legendPos === 'right') {
            return <Legend verticalAlign="middle" align="right" layout="vertical" width={88} wrapperStyle={{ ...baseStyle, paddingLeft: 6 }} />;
        }
        return <Legend verticalAlign="bottom" align="center" height={22} wrapperStyle={baseStyle} />;
    };

    const renderThreeDLegendBar = (chart, seriesKeys, data, palette, themeColors) => {
        const legendPos = chart.legendPosition || (chart.showLegend === false ? 'none' : 'bottom');
        if (legendPos === 'none') return null;
        const isPie = chart.type === 'pie3d' || chart.type === 'donut3d';
        const items = isPie
            ? data.map((d, i) => ({ name: String(d.name || `Slice ${i + 1}`), color: palette[i % palette.length] }))
            : seriesKeys.map((k, i) => ({ name: k, color: palette[i % palette.length] }));
        const isVertical = legendPos === 'left' || legendPos === 'right';

        return (
            <div
                style={{ color: themeColors.legendColor }}
                className={`flex ${isVertical ? 'flex-col justify-center w-24 px-1.5 gap-1 shrink-0' : 'flex-wrap items-center justify-center gap-x-3 gap-y-0.5 py-1'} text-[10px]`}
            >
                {items.map((it, idx) => (
                    <div key={idx} className="flex items-center gap-1 min-w-0">
                        <span className="w-2 h-2 rounded-xs shrink-0" style={{ backgroundColor: it.color }} />
                        <span className="truncate">{it.name}</span>
                    </div>
                ))}
            </div>
        );
    };

    return (
        <>
            {charts.map((chart) => {
                const { data, seriesKeys } = buildChartData(
                    chart.range,
                    chart.seriesCols,
                    Boolean(chart.switchRowCol),
                    {
                        useFirstRowAsHeaders: chart.useFirstRowAsHeaders ?? 'auto',
                        useFirstColAsLabels: chart.useFirstColAsLabels ?? 'auto'
                    }
                );
                const themeColors = resolveChartThemeColors(chart, isDark);
                const palette = PALETTES[chart.palette] || PALETTES.emerald;
                const w = chart.width || 440;
                const h = chart.height || 290;
                const isSelected = selectedChartId === chart.id;
                const axisTextFill = themeColors.axisColor;
                const gridStroke = themeColors.gridColor;
                const dataLabelFill = themeColors.dataLabelColor;
                const showHGrid = chart.showHorizontalGrid !== false;
                const showVGrid = Boolean(chart.showVerticalGrid);
                const showDataLabels = Boolean(chart.showDataLabels);
                const isStacked = chart.stacking === 'stacked';
                const isHorizontalBar = chart.type === 'bar' && chart.barLayout === 'horizontal';
                const is3D = ['bar3d', 'bar3d_horizontal', 'area3d', 'pie3d', 'donut3d'].includes(chart.type);
                const isPieOrDonut = ['pie', 'donut', 'pie3d', 'donut3d'].includes(chart.type);
                const curveType = chart.lineCurve === 'linear' ? 'linear' : 'monotone';
                const markerDot = chart.showMarkers === false ? false : { r: 2.5 };
                const yAxisFmt = chart.yAxisFormat || 'auto';
                const legendPos = chart.legendPosition || (chart.showLegend === false ? 'none' : 'bottom');

                const minNum = chart.yAxisMin !== undefined && chart.yAxisMin !== '' && !isNaN(Number(chart.yAxisMin))
                    ? Number(chart.yAxisMin)
                    : 'auto';
                const maxNum = chart.yAxisMax !== undefined && chart.yAxisMax !== '' && !isNaN(Number(chart.yAxisMax))
                    ? Number(chart.yAxisMax)
                    : 'auto';
                const yDomain = (minNum !== 'auto' || maxNum !== 'auto') ? [minNum, maxNum] : undefined;

                const tStyle = chart.titleStyle || {};
                const xStyle = chart.xAxisTitleStyle || {};
                const yStyle = chart.yAxisTitleStyle || {};

                const xAxisLabel = undefined;
                const yAxisLabel = undefined;

                const chartMargin = {
                    top: 10,
                    right: 12,
                    left: (!isPieOrDonut && !is3D && (chart.yAxisTitle || (isSelected && canEdit))) ? 22 : 4,
                    bottom: (!isPieOrDonut && !is3D && (chart.xAxisTitle || (isSelected && canEdit))) ? 22 : 4
                };

                const labelPosSetting = chart.dataLabelPosition || 'outside';
                const verticalBarLabelPos = labelPosSetting === 'insideTop' ? 'insideTop' : labelPosSetting === 'insideBottom' ? 'insideBottom' : 'top';
                const horizontalBarLabelPos = labelPosSetting === 'insideTop' ? 'insideRight' : labelPosSetting === 'insideBottom' ? 'insideLeft' : 'right';
                const barLabelFill = labelPosSetting === 'outside' ? dataLabelFill : '#ffffff';
                const fmtDataLabel = (v) => {
                    const n = Number(v);
                    if (isNaN(n)) return v;
                    const clean = Math.round(n * 1e6) / 1e6;
                    return yAxisFmt && yAxisFmt !== 'auto' ? formatAxisTickValue(clean, yAxisFmt) : String(clean);
                };

                const layoutKey = [
                    chart.id, chart.type, chart.barLayout || 'vertical', legendPos,
                    showDataLabels, chart.dataLabelPosition || 'outside', chart.stacking || 'clustered', Boolean(chart.switchRowCol),
                    chart.chartTheme || 'auto', yAxisFmt, showHGrid, showVGrid, curveType,
                    chart.showMarkers !== false, chart.useFirstRowAsHeaders ?? 'auto', chart.useFirstColAsLabels ?? 'auto'
                ].join(':');

                const activeInlineTarget = selectedLabel?.chartId === chart.id ? selectedLabel.target : null;
                const activeInlineStyle = activeInlineTarget ? (chart[`${activeInlineTarget}Style`] || {}) : {};

                const renderInlineLabelBar = () => {
                    if (!canEdit || !activeInlineTarget) return null;
                    return (
                        <div
                            onClick={(e) => e.stopPropagation()}
                            onMouseDown={(e) => e.stopPropagation()}
                            style={{ backgroundColor: themeColors.headerBg, borderColor: themeColors.border, color: themeColors.titleColor }}
                            className="px-2 py-1 border-b flex flex-wrap items-center gap-1 text-[10px]"
                        >
                            <span className="font-mono font-bold text-emerald-500 uppercase text-[9px] mr-0.5">
                                {activeInlineTarget === 'title' ? 'Title' : activeInlineTarget === 'xAxisTitle' ? 'X Label' : 'Y Label'}
                            </span>
                            <select
                                value={activeInlineStyle.fontFamily || ''}
                                onChange={(e) => updateInlineLabelStyle(chart, activeInlineTarget, { fontFamily: e.target.value || undefined })}
                                className="px-1 py-0.5 rounded border border-slate-500/40 bg-transparent text-[10px] outline-none max-w-[78px]"
                                title="Label font"
                            >
                                {EXCEL_FONT_FAMILIES.map((f) => (
                                    <option key={f.label} value={f.value} className="text-slate-900">{f.label}</option>
                                ))}
                            </select>
                            <select
                                value={String(activeInlineStyle.fontSize || (activeInlineTarget === 'title' ? '12' : '10'))}
                                onChange={(e) => updateInlineLabelStyle(chart, activeInlineTarget, { fontSize: e.target.value })}
                                className="px-1 py-0.5 rounded border border-slate-500/40 bg-transparent text-[10px] outline-none font-mono"
                                title="Label size"
                            >
                                {['9', '10', '11', '12', '14', '16'].map((s) => (
                                    <option key={s} value={s} className="text-slate-900">{s}px</option>
                                ))}
                            </select>
                            <button
                                type="button"
                                onClick={() => updateInlineLabelStyle(chart, activeInlineTarget, { bold: !activeInlineStyle.bold })}
                                className={`p-0.5 rounded ${activeInlineStyle.bold ? 'bg-emerald-600 text-white' : 'hover:bg-slate-500/20'}`}
                                title="Bold label"
                            >
                                <Bold size={11} />
                            </button>
                            <button
                                type="button"
                                onClick={() => updateInlineLabelStyle(chart, activeInlineTarget, { italic: !activeInlineStyle.italic })}
                                className={`p-0.5 rounded ${activeInlineStyle.italic ? 'bg-emerald-600 text-white' : 'hover:bg-slate-500/20'}`}
                                title="Italic label"
                            >
                                <Italic size={11} />
                            </button>
                            <div className="flex items-center gap-0.5 ml-0.5">
                                {INLINE_LABEL_SWATCHES.map((hex) => (
                                    <button
                                        key={hex}
                                        type="button"
                                        style={{ backgroundColor: hex }}
                                        onClick={() => updateInlineLabelStyle(chart, activeInlineTarget, { color: hex })}
                                        className={`w-3 h-3 rounded-full border ${
                                            activeInlineStyle.color === hex ? 'ring-1 ring-emerald-400 scale-110' : 'border-slate-400/60'
                                        }`}
                                        title={`Color ${hex}`}
                                    />
                                ))}
                            </div>
                            <button
                                type="button"
                                onClick={() => setEditingLabel({ chartId: chart.id, target: activeInlineTarget, draft: chart[activeInlineTarget] || '' })}
                                className="ml-auto px-1.5 py-0.5 rounded bg-emerald-600 text-white font-semibold"
                            >
                                Edit Text
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedLabel(null)}
                                className="p-0.5 opacity-60 hover:opacity-100"
                                title="Close label formatter"
                            >
                                <X size={10} />
                            </button>
                        </div>
                    );
                };

                const renderCoreChart = () => {
                    if (data.length === 0) {
                        return (
                            <div className="w-full h-full flex items-center justify-center text-xs opacity-60" style={{ color: axisTextFill }}>
                                Select numeric columns in {chart.range}
                            </div>
                        );
                    }
                    if (is3D) {
                        return (
                            <div className={`w-full h-full flex ${legendPos === 'left' || legendPos === 'right' ? 'flex-row' : 'flex-col'} min-h-0`}>
                                {(legendPos === 'top' || legendPos === 'left') && renderThreeDLegendBar(chart, seriesKeys, data, palette, themeColors)}
                                <div className="flex-1 min-h-0 min-w-0">
                                    <ThreeDChartSvg
                                        chart={chart}
                                        data={data}
                                        seriesKeys={seriesKeys}
                                        palette={palette}
                                        themeColors={themeColors}
                                        showDataLabels={showDataLabels}
                                        showHGrid={showHGrid}
                                        showVGrid={showVGrid}
                                        formatTick={(v) => formatAxisTickValue(v, yAxisFmt)}
                                        xAxisTitle={chart.xAxisTitle}
                                        yAxisTitle={chart.yAxisTitle}
                                        xAxisTitleStyle={xStyle}
                                        yAxisTitleStyle={yStyle}
                                    />
                                </div>
                                {(legendPos === 'bottom' || legendPos === 'right') && renderThreeDLegendBar(chart, seriesKeys, data, palette, themeColors)}
                            </div>
                        );
                    }

                    return (
                        <ResponsiveContainer key={layoutKey} width="100%" height="100%">
                            {chart.type === 'line' ? (
                                <LineChart data={data} margin={chartMargin}>
                                    {(showHGrid || showVGrid) && (
                                        <CartesianGrid horizontal={showHGrid} vertical={showVGrid} strokeDasharray="3 3" stroke={gridStroke} />
                                    )}
                                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: axisTextFill }} label={xAxisLabel} />
                                    <YAxis domain={yDomain} tickFormatter={(v) => formatAxisTickValue(v, yAxisFmt)} tick={{ fontSize: 10, fill: axisTextFill }} label={yAxisLabel} />
                                    <Tooltip contentStyle={{ backgroundColor: themeColors.headerBg, borderColor: themeColors.border, color: themeColors.titleColor, fontSize: 11 }} />
                                    {renderLegendElement(chart, themeColors)}
                                    {seriesKeys.map((k, idx) => (
                                        <Line key={k} type={curveType} dataKey={k} stroke={palette[idx % palette.length]} strokeWidth={2} dot={markerDot}>
                                            {showDataLabels && <LabelList dataKey={k} position="top" style={{ fontSize: 9, fill: dataLabelFill }} />}
                                        </Line>
                                    ))}
                                </LineChart>
                            ) : chart.type === 'area' ? (
                                <AreaChart data={data} margin={chartMargin}>
                                    {(showHGrid || showVGrid) && (
                                        <CartesianGrid horizontal={showHGrid} vertical={showVGrid} strokeDasharray="3 3" stroke={gridStroke} />
                                    )}
                                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: axisTextFill }} label={xAxisLabel} />
                                    <YAxis domain={yDomain} tickFormatter={(v) => formatAxisTickValue(v, yAxisFmt)} tick={{ fontSize: 10, fill: axisTextFill }} label={yAxisLabel} />
                                    <Tooltip contentStyle={{ backgroundColor: themeColors.headerBg, borderColor: themeColors.border, color: themeColors.titleColor, fontSize: 11 }} />
                                    {renderLegendElement(chart, themeColors)}
                                    {seriesKeys.map((k, idx) => (
                                        <Area
                                            key={k}
                                            type={curveType}
                                            dataKey={k}
                                            stackId={isStacked ? 'stack' : undefined}
                                            stroke={palette[idx % palette.length]}
                                            fill={palette[idx % palette.length]}
                                            fillOpacity={0.28}
                                            dot={chart.showMarkers === false ? false : markerDot}
                                        >
                                            {showDataLabels && <LabelList dataKey={k} position="top" style={{ fontSize: 9, fill: dataLabelFill }} />}
                                        </Area>
                                    ))}
                                </AreaChart>
                            ) : chart.type === 'pie' || chart.type === 'donut' ? (
                                <PieChart>
                                    <Tooltip contentStyle={{ backgroundColor: themeColors.headerBg, borderColor: themeColors.border, color: themeColors.titleColor, fontSize: 11 }} />
                                    {renderLegendElement(chart, themeColors)}
                                    <Pie
                                        data={data}
                                        dataKey={seriesKeys[0] || 'value'}
                                        nameKey="name"
                                        innerRadius={chart.type === 'donut' ? '45%' : 0}
                                        outerRadius="74%"
                                        label={showDataLabels ? ({ name, percent }) => `${name} (${Math.round((percent || 0) * 100)}%)` : false}
                                        labelLine={showDataLabels}
                                    >
                                        {data.map((_, idx) => (
                                            <Cell key={idx} fill={palette[idx % palette.length]} />
                                        ))}
                                    </Pie>
                                </PieChart>
                            ) : chart.type === 'scatter' ? (
                                <ScatterChart margin={chartMargin}>
                                    {(showHGrid || showVGrid) && (
                                        <CartesianGrid horizontal={showHGrid} vertical={showVGrid} strokeDasharray="3 3" stroke={gridStroke} />
                                    )}
                                    <XAxis dataKey="name" type="category" allowDuplicatedCategory={false} tick={{ fontSize: 10, fill: axisTextFill }} label={xAxisLabel} />
                                    <YAxis dataKey="y" type="number" domain={yDomain} tickFormatter={(v) => formatAxisTickValue(v, yAxisFmt)} tick={{ fontSize: 10, fill: axisTextFill }} label={yAxisLabel} />
                                    <Tooltip contentStyle={{ backgroundColor: themeColors.headerBg, borderColor: themeColors.border, color: themeColors.titleColor, fontSize: 11 }} />
                                    {renderLegendElement(chart, themeColors)}
                                    {seriesKeys.map((k, idx) => {
                                        const pts = data
                                            .map((row) => ({ name: row.name, y: row[k] }))
                                            .filter((pt) => pt.y !== undefined && pt.y !== null && !Number.isNaN(Number(pt.y)));
                                        return (
                                            <Scatter key={k} name={k} data={pts} fill={palette[idx % palette.length]}>
                                                {showDataLabels && <LabelList dataKey="y" position="top" style={{ fontSize: 9, fill: dataLabelFill }} />}
                                            </Scatter>
                                        );
                                    })}
                                </ScatterChart>
                            ) : isHorizontalBar ? (
                                <BarChart layout="vertical" data={data} margin={{ ...chartMargin, left: Math.max(chartMargin.left, 16) }}>
                                    {(showHGrid || showVGrid) && (
                                        <CartesianGrid horizontal={showHGrid} vertical={showVGrid} strokeDasharray="3 3" stroke={gridStroke} />
                                    )}
                                    <XAxis type="number" domain={yDomain} tickFormatter={(v) => formatAxisTickValue(v, yAxisFmt)} tick={{ fontSize: 10, fill: axisTextFill }} label={xAxisLabel} />
                                    <YAxis type="category" dataKey="name" width={64} tick={{ fontSize: 10, fill: axisTextFill }} label={yAxisLabel} />
                                    <Tooltip contentStyle={{ backgroundColor: themeColors.headerBg, borderColor: themeColors.border, color: themeColors.titleColor, fontSize: 11 }} />
                                    {renderLegendElement(chart, themeColors)}
                                    {seriesKeys.map((k, idx) => (
                                        <Bar key={k} dataKey={k} stackId={isStacked ? 'stack' : undefined} fill={palette[idx % palette.length]} radius={[0, 4, 4, 0]}>
                                            {showDataLabels && <LabelList dataKey={k} position={horizontalBarLabelPos} formatter={fmtDataLabel} style={{ fontSize: 9, fontWeight: 600, fill: barLabelFill }} />}
                                        </Bar>
                                    ))}
                                </BarChart>
                            ) : (
                                <BarChart data={data} margin={chartMargin}>
                                    {(showHGrid || showVGrid) && (
                                        <CartesianGrid horizontal={showHGrid} vertical={showVGrid} strokeDasharray="3 3" stroke={gridStroke} />
                                    )}
                                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: axisTextFill }} label={xAxisLabel} />
                                    <YAxis domain={yDomain} tickFormatter={(v) => formatAxisTickValue(v, yAxisFmt)} tick={{ fontSize: 10, fill: axisTextFill }} label={yAxisLabel} />
                                    <Tooltip contentStyle={{ backgroundColor: themeColors.headerBg, borderColor: themeColors.border, color: themeColors.titleColor, fontSize: 11 }} />
                                    {renderLegendElement(chart, themeColors)}
                                    {seriesKeys.map((k, idx) => (
                                        <Bar key={k} dataKey={k} stackId={isStacked ? 'stack' : undefined} fill={palette[idx % palette.length]} radius={[4, 4, 0, 0]}>
                                            {showDataLabels && <LabelList dataKey={k} position={verticalBarLabelPos} formatter={fmtDataLabel} style={{ fontSize: 9, fontWeight: 600, fill: barLabelFill }} />}
                                        </Bar>
                                    ))}
                                </BarChart>
                            )}
                        </ResponsiveContainer>
                    );
                };

                return (
                    <div
                        key={chart.id}
                        ref={(el) => { cardRefs.current[chart.id] = el; }}
                        onClick={(e) => {
                            e.stopPropagation();
                            onInspectChart?.(chart);
                        }}
                        style={{
                            position: 'absolute',
                            left: `${chart.x ?? 420}px`,
                            top: `${chart.y ?? 64}px`,
                            width: `${w}px`,
                            height: `${h}px`,
                            zIndex: dragState === chart.id ? 38 : (isSelected ? 34 : 28),
                            backgroundColor: themeColors.bg,
                            borderColor: isSelected ? '#10b981' : themeColors.border,
                            color: themeColors.titleColor
                        }}
                        className={`rounded-2xl border shadow-2xl flex flex-col overflow-hidden transition-shadow ${
                            isSelected ? 'ring-2 ring-emerald-500' : ''
                        }`}
                    >
                        {/* Header Bar with Inline Editable Title & Dark Mode Switch */}
                        <div
                            onMouseDown={(e) => startDrag(e, chart)}
                            style={{ backgroundColor: themeColors.headerBg, borderColor: themeColors.border }}
                            className={`px-3 py-1.5 border-b flex items-center justify-between gap-2 text-xs select-none ${
                                canEdit ? 'cursor-move' : ''
                            }`}
                        >
                            <div className={`flex items-center gap-1.5 min-w-0 font-semibold flex-1 ${chart.titleAlign === 'center' ? 'justify-center' : ''}`}>
                                {canEdit && <Move size={11} className="opacity-50 shrink-0" />}
                                {editingLabel?.chartId === chart.id && editingLabel.target === 'title' ? (
                                    <input
                                        type="text"
                                        value={editingLabel.draft}
                                        autoFocus
                                        onMouseDown={(e) => e.stopPropagation()}
                                        onClick={(e) => e.stopPropagation()}
                                        onChange={(e) => setEditingLabel((prev) => ({ ...prev, draft: e.target.value }))}
                                        onBlur={commitInlineLabel}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') { e.preventDefault(); commitInlineLabel(); }
                                            if (e.key === 'Escape') { e.preventDefault(); setEditingLabel(null); }
                                        }}
                                        className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500 text-xs outline-none flex-1 min-w-0"
                                    />
                                ) : (
                                    <span
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onInspectChart?.(chart);
                                            if (canEdit) setSelectedLabel({ chartId: chart.id, target: 'title' });
                                        }}
                                        onDoubleClick={(e) => {
                                            e.stopPropagation();
                                            if (canEdit) setEditingLabel({ chartId: chart.id, target: 'title', draft: chart.title || '' });
                                        }}
                                        title="Click to format • Double-click to rename title inline"
                                        style={{
                                            fontFamily: tStyle.fontFamily || undefined,
                                            fontSize: tStyle.fontSize ? `${tStyle.fontSize}px` : undefined,
                                            fontWeight: tStyle.bold === false ? '500' : '700',
                                            fontStyle: tStyle.italic ? 'italic' : 'normal',
                                            color: tStyle.color || themeColors.titleColor
                                        }}
                                        className="truncate cursor-text hover:underline decoration-emerald-500/60"
                                    >
                                        {chart.title || 'Worksheet Chart'}
                                    </span>
                                )}
                                {is3D && (
                                    <span className="px-1 py-0.2 rounded text-[8px] font-bold bg-indigo-500/20 text-indigo-400 shrink-0">
                                        3D
                                    </span>
                                )}
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0" onMouseDown={(e) => e.stopPropagation()}>
                                {canEdit && (
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onUpdateChart?.(chart.id, { chartTheme: themeColors.isDarkSurface ? 'light' : 'dark_slate' });
                                        }}
                                        title={themeColors.isDarkSurface ? 'Switch chart to Light Mode' : 'Switch chart to Dark Mode'}
                                        aria-label="Toggle dark mode chart"
                                        className="p-1 rounded hover:bg-slate-500/20 transition"
                                    >
                                        {themeColors.isDarkSurface ? <Sun size={12} /> : <Moon size={12} />}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); copyChartAsImage(chart); }}
                                    title="Copy chart as image"
                                    aria-label="Copy chart as image"
                                    className={`p-1 rounded transition ${
                                        copiedChartId === chart.id
                                            ? 'bg-emerald-500/20 text-emerald-500'
                                            : 'hover:bg-slate-500/20'
                                    }`}
                                >
                                    {copiedChartId === chart.id ? <Check size={12} /> : <Copy size={12} />}
                                </button>
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); exportChartPng(chart); }}
                                    title="Download PNG"
                                    aria-label="Download chart as PNG"
                                    className="p-1 rounded hover:bg-slate-500/20"
                                >
                                    <Download size={12} />
                                </button>
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); onInspectChart?.(chart); }}
                                    title="Edit chart properties"
                                    aria-label="Edit chart properties"
                                    className={`p-1 rounded ${
                                        isSelected ? 'bg-emerald-500/20 text-emerald-500' : 'hover:bg-slate-500/20'
                                    }`}
                                >
                                    <Settings2 size={12} />
                                </button>
                                {canEdit && (
                                    <button
                                        type="button"
                                        onClick={(e) => { e.stopPropagation(); onDeleteChart?.(chart.id); }}
                                        title="Remove chart"
                                        aria-label="Remove chart"
                                        className="p-1 rounded hover:bg-rose-500/15 text-rose-500"
                                    >
                                        <X size={12} />
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Inline Label Formatting Bar (appears when clicking Chart Title / X Label / Y Label) */}
                        {renderInlineLabelBar()}

                        {/* Plot Area with In-Place Editable X & Y Axis Labels */}
                        <div className="flex-1 p-2 min-h-0 relative flex flex-col">
                            <div className="flex-1 min-h-0 relative">
                                {renderCoreChart()}

                                {/* In-Place Y-Axis Label (left margin, rotated -90deg) */}
                                {!isPieOrDonut && !is3D && (chart.yAxisTitle || (isSelected && canEdit)) && (
                                    <div
                                        onClick={(e) => e.stopPropagation()}
                                        onMouseDown={(e) => e.stopPropagation()}
                                        className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1/2 -rotate-90 origin-center z-20 flex items-center justify-center"
                                        style={{ left: '10px' }}
                                    >
                                        {editingLabel?.chartId === chart.id && editingLabel.target === 'yAxisTitle' ? (
                                            <input
                                                type="text"
                                                value={editingLabel.draft}
                                                autoFocus
                                                placeholder="Y-Axis..."
                                                onChange={(e) => setEditingLabel((prev) => ({ ...prev, draft: e.target.value }))}
                                                onBlur={commitInlineLabel}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') { e.preventDefault(); commitInlineLabel(); }
                                                    if (e.key === 'Escape') { e.preventDefault(); setEditingLabel(null); }
                                                }}
                                                className="px-1.5 py-0.5 rounded border border-emerald-500 bg-slate-900/90 text-white outline-none text-[10px] w-28 text-center shadow-lg"
                                            />
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => canEdit && setSelectedLabel({ chartId: chart.id, target: 'yAxisTitle' })}
                                                onDoubleClick={() => canEdit && setEditingLabel({ chartId: chart.id, target: 'yAxisTitle', draft: chart.yAxisTitle || '' })}
                                                title={canEdit ? 'Click to format • Double-click to edit Y-Axis label' : chart.yAxisTitle}
                                                style={{
                                                    fontSize: `${Number(yStyle.fontSize) || 10}px`,
                                                    fontWeight: yStyle.bold ? 700 : 600,
                                                    fontStyle: yStyle.italic ? 'italic' : 'normal',
                                                    fontFamily: yStyle.fontFamily || undefined,
                                                    color: yStyle.color || axisTextFill
                                                }}
                                                className={`px-1.5 py-0.5 rounded whitespace-nowrap transition ${
                                                    selectedLabel?.chartId === chart.id && selectedLabel.target === 'yAxisTitle'
                                                        ? 'ring-1 ring-emerald-500 bg-emerald-500/15'
                                                        : !chart.yAxisTitle ? 'border border-dashed border-slate-500/40 opacity-60 hover:opacity-100 text-[9px]' : 'hover:bg-slate-500/10'
                                                }`}
                                            >
                                                {chart.yAxisTitle || '+ Y Axis'}
                                            </button>
                                        )}
                                    </div>
                                )}

                                {/* In-Place X-Axis Label (bottom center) */}
                                {!isPieOrDonut && !is3D && (chart.xAxisTitle || (isSelected && canEdit)) && (
                                    <div
                                        onClick={(e) => e.stopPropagation()}
                                        onMouseDown={(e) => e.stopPropagation()}
                                        className="absolute bottom-0 left-1/2 -translate-x-1/2 z-20 flex items-center justify-center"
                                    >
                                        {editingLabel?.chartId === chart.id && editingLabel.target === 'xAxisTitle' ? (
                                            <input
                                                type="text"
                                                value={editingLabel.draft}
                                                autoFocus
                                                placeholder="X-Axis..."
                                                onChange={(e) => setEditingLabel((prev) => ({ ...prev, draft: e.target.value }))}
                                                onBlur={commitInlineLabel}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') { e.preventDefault(); commitInlineLabel(); }
                                                    if (e.key === 'Escape') { e.preventDefault(); setEditingLabel(null); }
                                                }}
                                                className="px-2 py-0.5 rounded border border-emerald-500 bg-slate-900/90 text-white outline-none text-[10px] w-36 text-center shadow-lg"
                                            />
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => canEdit && setSelectedLabel({ chartId: chart.id, target: 'xAxisTitle' })}
                                                onDoubleClick={() => canEdit && setEditingLabel({ chartId: chart.id, target: 'xAxisTitle', draft: chart.xAxisTitle || '' })}
                                                title={canEdit ? 'Click to format • Double-click to edit X-Axis label' : chart.xAxisTitle}
                                                style={{
                                                    fontSize: `${Number(xStyle.fontSize) || 10}px`,
                                                    fontWeight: xStyle.bold ? 700 : 600,
                                                    fontStyle: xStyle.italic ? 'italic' : 'normal',
                                                    fontFamily: xStyle.fontFamily || undefined,
                                                    color: xStyle.color || axisTextFill
                                                }}
                                                className={`px-1.5 py-0.5 rounded whitespace-nowrap transition ${
                                                    selectedLabel?.chartId === chart.id && selectedLabel.target === 'xAxisTitle'
                                                        ? 'ring-1 ring-emerald-500 bg-emerald-500/15'
                                                        : !chart.xAxisTitle ? 'border border-dashed border-slate-500/40 opacity-60 hover:opacity-100 text-[9px]' : 'hover:bg-slate-500/10'
                                                }`}
                                            >
                                                {chart.xAxisTitle || '+ X Axis'}
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        {canEdit && (
                            <div
                                onMouseDown={(e) => startResize(e, chart)}
                                title="Drag to resize chart"
                                className="absolute bottom-1 right-1 w-3 h-3 cursor-nwse-resize opacity-40 hover:opacity-100 border-r-2 border-b-2 border-emerald-500 rounded-br"
                            />
                        )}
                    </div>
                );
            })}
        </>
    );
}
