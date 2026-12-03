'use client';

import React, { useRef, useState } from 'react';
import {
    ResponsiveContainer, BarChart, Bar, LineChart, Line, AreaChart, Area,
    PieChart, Pie, Cell, ScatterChart, Scatter, XAxis, YAxis, CartesianGrid,
    Tooltip, Legend, LabelList
} from 'recharts';
import { X, Download, Copy, Check, Move, Settings2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { PALETTES } from '../utils/sheetHelpers';

/**
 * Draggable / resizable pinned chart cards overlaid onto the active worksheet grid
 * with Excel-style legend positioning, axis titles, gridlines, data labels, stacked/bar layouts,
 * PNG download, and icon-only clipboard image copy.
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
    onInspectChart
}) {
    const [dragState, setDragState] = useState(null);
    const [copiedChartId, setCopiedChartId] = useState(null);
    const cardRefs = useRef({});

    if (!Array.isArray(charts) || charts.length === 0) return null;

    const renderChartToPngBlob = (chartId, title) => new Promise((resolve, reject) => {
        const container = cardRefs.current[chartId];
        const svg = container?.querySelector('svg.recharts-surface') || container?.querySelector('svg');
        if (!svg) {
            reject(new Error('No rendered chart SVG available'));
            return;
        }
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
            const headerH = title ? 34 : 12;
            const padX = 14;
            const canvas = document.createElement('canvas');
            canvas.width = (svgW + padX * 2) * scaleFactor;
            canvas.height = (svgH + headerH + 14) * scaleFactor;
            const ctx = canvas.getContext('2d');
            ctx.scale(scaleFactor, scaleFactor);
            ctx.fillStyle = isDark ? '#0f172a' : '#ffffff';
            ctx.fillRect(0, 0, canvas.width / scaleFactor, canvas.height / scaleFactor);

            if (title) {
                ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
                ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
                ctx.fillText(String(title), padX, 22);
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

    const exportChartPng = async (chartId, title) => {
        try {
            const blob = await renderChartToPngBlob(chartId, title);
            downloadBlob(blob, title);
        } catch (err) {
            toast.error(err?.message || 'Could not export chart image');
        }
    };

    const copyChartAsImage = async (chartId, title) => {
        try {
            const blob = await renderChartToPngBlob(chartId, title);
            if (typeof navigator !== 'undefined' && navigator.clipboard?.write && typeof window.ClipboardItem !== 'undefined') {
                await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
                setCopiedChartId(chartId);
                setTimeout(() => setCopiedChartId((prev) => (prev === chartId ? null : prev)), 1600);
                toast.success('Chart copied as image');
                return;
            }
            downloadBlob(blob, title);
            toast('Clipboard image API unavailable here; downloaded PNG instead', { icon: 'ℹ️' });
        } catch {
            try {
                const blob = await renderChartToPngBlob(chartId, title);
                downloadBlob(blob, title);
                toast('Browser blocked clipboard image write; downloaded PNG instead', { icon: 'ℹ️' });
            } catch (err) {
                toast.error(err?.message || 'Could not copy chart image');
            }
        }
    };

    const startDrag = (e, chart) => {
        if (!canEdit) return;
        e.preventDefault();
        e.stopPropagation();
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
                Math.max(200, origH + (ev.clientY - startY))
            );
        };
        const onUp = () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    };

    const renderLegendElement = (chart) => {
        const legendPos = chart.legendPosition || (chart.showLegend === false ? 'none' : 'bottom');
        if (legendPos === 'none') return null;
        if (legendPos === 'top') {
            return <Legend verticalAlign="top" align="center" height={24} wrapperStyle={{ fontSize: 10 }} />;
        }
        if (legendPos === 'left') {
            return <Legend verticalAlign="middle" align="left" layout="vertical" width={88} wrapperStyle={{ fontSize: 10, paddingRight: 6 }} />;
        }
        if (legendPos === 'right') {
            return <Legend verticalAlign="middle" align="right" layout="vertical" width={88} wrapperStyle={{ fontSize: 10, paddingLeft: 6 }} />;
        }
        return <Legend verticalAlign="bottom" align="center" height={22} wrapperStyle={{ fontSize: 10 }} />;
    };

    return (
        <>
            {charts.map((chart) => {
                const { data, seriesKeys } = buildChartData(chart.range, chart.seriesCols, Boolean(chart.switchRowCol));
                const palette = PALETTES[chart.palette] || PALETTES.emerald;
                const w = chart.width || 420;
                const h = chart.height || 280;
                const isSelected = selectedChartId === chart.id;
                const axisTextFill = isDark ? '#94a3b8' : '#475569';
                const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
                const showHGrid = chart.showHorizontalGrid !== false;
                const showVGrid = Boolean(chart.showVerticalGrid);
                const showDataLabels = Boolean(chart.showDataLabels);
                const isStacked = chart.stacking === 'stacked';
                const isHorizontalBar = chart.type === 'bar' && chart.barLayout === 'horizontal';
                const curveType = chart.lineCurve === 'linear' ? 'linear' : 'monotone';
                const markerDot = chart.showMarkers === false ? false : { r: 2.5 };

                const minNum = chart.yAxisMin !== undefined && chart.yAxisMin !== '' && !isNaN(Number(chart.yAxisMin))
                    ? Number(chart.yAxisMin)
                    : 'auto';
                const maxNum = chart.yAxisMax !== undefined && chart.yAxisMax !== '' && !isNaN(Number(chart.yAxisMax))
                    ? Number(chart.yAxisMax)
                    : 'auto';
                const yDomain = (minNum !== 'auto' || maxNum !== 'auto') ? [minNum, maxNum] : undefined;

                const xAxisLabel = chart.xAxisTitle
                    ? { value: chart.xAxisTitle, position: 'insideBottom', offset: -2, fontSize: 10, fill: axisTextFill }
                    : undefined;
                const yAxisLabel = chart.yAxisTitle
                    ? { value: chart.yAxisTitle, angle: -90, position: 'insideLeft', fontSize: 10, fill: axisTextFill }
                    : undefined;
                const chartMargin = {
                    top: 10,
                    right: 12,
                    left: chart.yAxisTitle ? 14 : 4,
                    bottom: chart.xAxisTitle ? 14 : 4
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
                            zIndex: dragState === chart.id ? 38 : (isSelected ? 34 : 28)
                        }}
                        className={`rounded-2xl border shadow-2xl flex flex-col overflow-hidden transition-shadow ${
                            isSelected ? 'ring-2 ring-emerald-500 border-emerald-500' : ''
                        } ${
                            isDark ? 'bg-slate-900/95 border-slate-700 text-slate-100' : 'bg-white/95 border-slate-200 text-slate-800'
                        }`}
                    >
                        <div
                            onMouseDown={(e) => startDrag(e, chart)}
                            className={`px-3 py-1.5 border-b flex items-center justify-between gap-2 text-xs select-none ${
                                canEdit ? 'cursor-move' : ''
                            } ${isDark ? 'border-slate-800 bg-slate-950/70' : 'border-slate-200 bg-slate-50'}`}
                        >
                            <div className={`flex items-center gap-1.5 min-w-0 font-semibold flex-1 ${chart.titleAlign === 'center' ? 'justify-center' : ''}`}>
                                {canEdit && <Move size={11} className="opacity-50 shrink-0" />}
                                <span className="truncate">{chart.title || 'Worksheet Chart'}</span>
                                {isSelected && (
                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/15 text-emerald-500 shrink-0">
                                        Editing
                                    </span>
                                )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0" onMouseDown={(e) => e.stopPropagation()}>
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); copyChartAsImage(chart.id, chart.title); }}
                                    title="Copy chart as image"
                                    aria-label="Copy chart as image"
                                    className={`p-1 rounded transition ${
                                        copiedChartId === chart.id
                                            ? 'bg-emerald-500/20 text-emerald-500'
                                            : 'hover:bg-slate-200 dark:hover:bg-slate-800'
                                    }`}
                                >
                                    {copiedChartId === chart.id ? <Check size={12} /> : <Copy size={12} />}
                                </button>
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); exportChartPng(chart.id, chart.title); }}
                                    title="Download PNG"
                                    aria-label="Download chart as PNG"
                                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
                                >
                                    <Download size={12} />
                                </button>
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); onInspectChart?.(chart); }}
                                    title="Edit chart properties"
                                    aria-label="Edit chart properties"
                                    className={`p-1 rounded ${
                                        isSelected
                                            ? 'bg-emerald-500/20 text-emerald-500'
                                            : 'hover:bg-slate-200 dark:hover:bg-slate-800'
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

                        <div className="flex-1 p-2 min-h-0">
                            {data.length === 0 ? (
                                <div className="w-full h-full flex items-center justify-center text-xs opacity-60">
                                    Select numeric columns in {chart.range}
                                </div>
                            ) : (
                                <ResponsiveContainer width="100%" height="100%">
                                    {chart.type === 'line' ? (
                                        <LineChart data={data} margin={chartMargin}>
                                            {(showHGrid || showVGrid) && (
                                                <CartesianGrid horizontal={showHGrid} vertical={showVGrid} strokeDasharray="3 3" stroke={gridStroke} />
                                            )}
                                            <XAxis dataKey="name" tick={{ fontSize: 10, fill: axisTextFill }} label={xAxisLabel} />
                                            <YAxis domain={yDomain} tick={{ fontSize: 10, fill: axisTextFill }} label={yAxisLabel} />
                                            <Tooltip />
                                            {renderLegendElement(chart)}
                                            {seriesKeys.map((k, idx) => (
                                                <Line key={k} type={curveType} dataKey={k} stroke={palette[idx % palette.length]} strokeWidth={2} dot={markerDot}>
                                                    {showDataLabels && <LabelList dataKey={k} position="top" style={{ fontSize: 9, fill: axisTextFill }} />}
                                                </Line>
                                            ))}
                                        </LineChart>
                                    ) : chart.type === 'area' ? (
                                        <AreaChart data={data} margin={chartMargin}>
                                            {(showHGrid || showVGrid) && (
                                                <CartesianGrid horizontal={showHGrid} vertical={showVGrid} strokeDasharray="3 3" stroke={gridStroke} />
                                            )}
                                            <XAxis dataKey="name" tick={{ fontSize: 10, fill: axisTextFill }} label={xAxisLabel} />
                                            <YAxis domain={yDomain} tick={{ fontSize: 10, fill: axisTextFill }} label={yAxisLabel} />
                                            <Tooltip />
                                            {renderLegendElement(chart)}
                                            {seriesKeys.map((k, idx) => (
                                                <Area
                                                    key={k}
                                                    type={curveType}
                                                    dataKey={k}
                                                    stackId={isStacked ? 'stack' : undefined}
                                                    stroke={palette[idx % palette.length]}
                                                    fill={palette[idx % palette.length]}
                                                    fillOpacity={0.25}
                                                    dot={chart.showMarkers ? markerDot : false}
                                                >
                                                    {showDataLabels && <LabelList dataKey={k} position="top" style={{ fontSize: 9, fill: axisTextFill }} />}
                                                </Area>
                                            ))}
                                        </AreaChart>
                                    ) : chart.type === 'pie' || chart.type === 'donut' ? (
                                        <PieChart>
                                            <Tooltip />
                                            {renderLegendElement(chart)}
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
                                            <XAxis dataKey="name" type="category" tick={{ fontSize: 10, fill: axisTextFill }} label={xAxisLabel} />
                                            <YAxis dataKey={seriesKeys[0] || 'value'} domain={yDomain} tick={{ fontSize: 10, fill: axisTextFill }} label={yAxisLabel} />
                                            <Tooltip />
                                            {renderLegendElement(chart)}
                                            <Scatter name={seriesKeys[0] || 'Series'} data={data} fill={palette[0]} />
                                        </ScatterChart>
                                    ) : isHorizontalBar ? (
                                        <BarChart layout="vertical" data={data} margin={{ ...chartMargin, left: Math.max(chartMargin.left, 16) }}>
                                            {(showHGrid || showVGrid) && (
                                                <CartesianGrid horizontal={showHGrid} vertical={showVGrid} strokeDasharray="3 3" stroke={gridStroke} />
                                            )}
                                            <XAxis type="number" domain={yDomain} tick={{ fontSize: 10, fill: axisTextFill }} label={xAxisLabel} />
                                            <YAxis type="category" dataKey="name" width={64} tick={{ fontSize: 10, fill: axisTextFill }} label={yAxisLabel} />
                                            <Tooltip />
                                            {renderLegendElement(chart)}
                                            {seriesKeys.map((k, idx) => (
                                                <Bar key={k} dataKey={k} stackId={isStacked ? 'stack' : undefined} fill={palette[idx % palette.length]} radius={[0, 4, 4, 0]}>
                                                    {showDataLabels && <LabelList dataKey={k} position="right" style={{ fontSize: 9, fill: axisTextFill }} />}
                                                </Bar>
                                            ))}
                                        </BarChart>
                                    ) : (
                                        <BarChart data={data} margin={chartMargin}>
                                            {(showHGrid || showVGrid) && (
                                                <CartesianGrid horizontal={showHGrid} vertical={showVGrid} strokeDasharray="3 3" stroke={gridStroke} />
                                            )}
                                            <XAxis dataKey="name" tick={{ fontSize: 10, fill: axisTextFill }} label={xAxisLabel} />
                                            <YAxis domain={yDomain} tick={{ fontSize: 10, fill: axisTextFill }} label={yAxisLabel} />
                                            <Tooltip />
                                            {renderLegendElement(chart)}
                                            {seriesKeys.map((k, idx) => (
                                                <Bar key={k} dataKey={k} stackId={isStacked ? 'stack' : undefined} fill={palette[idx % palette.length]} radius={[4, 4, 0, 0]}>
                                                    {showDataLabels && <LabelList dataKey={k} position="top" style={{ fontSize: 9, fill: axisTextFill }} />}
                                                </Bar>
                                            ))}
                                        </BarChart>
                                    )}
                                </ResponsiveContainer>
                            )}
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
