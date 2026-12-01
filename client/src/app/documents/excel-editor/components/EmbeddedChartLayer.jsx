'use client';

import React, { useRef, useState } from 'react';
import {
    ResponsiveContainer, BarChart, Bar, LineChart, Line, AreaChart, Area,
    PieChart, Pie, Cell, ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, Legend
} from 'recharts';
import { X, Download, Move, Settings2 } from 'lucide-react';
import { PALETTES } from '../utils/sheetHelpers';

/**
 * Draggable / resizable pinned chart cards overlaid onto the active worksheet grid.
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
    const cardRefs = useRef({});

    if (!Array.isArray(charts) || charts.length === 0) return null;

    const exportChartPng = (chartId, title) => {
        const container = cardRefs.current[chartId];
        const svg = container?.querySelector('svg');
        if (!svg) return;
        const xml = new XMLSerializer().serializeToString(svg);
        const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(svgBlob);
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = svg.clientWidth * 2 || 800;
            canvas.height = svg.clientHeight * 2 || 500;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = isDark ? '#0f172a' : '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            URL.revokeObjectURL(url);
            const pngUrl = canvas.toDataURL('image/png');
            const a = document.createElement('a');
            a.href = pngUrl;
            a.download = `${(title || 'chart').replace(/[^a-z0-9_-]/gi, '_')}.png`;
            a.click();
        };
        img.src = url;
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

    return (
        <>
            {charts.map((chart) => {
                const { data, seriesKeys } = buildChartData(chart.range, chart.seriesCols);
                const palette = PALETTES[chart.palette] || PALETTES.emerald;
                const w = chart.width || 420;
                const h = chart.height || 280;
                const isSelected = selectedChartId === chart.id;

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
                            <div className="flex items-center gap-1.5 min-w-0 font-semibold">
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
                                    onClick={(e) => { e.stopPropagation(); exportChartPng(chart.id, chart.title); }}
                                    title="Download PNG"
                                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
                                >
                                    <Download size={12} />
                                </button>
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); onInspectChart?.(chart); }}
                                    title="Edit chart properties"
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
                                        <LineChart data={data}>
                                            <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                                            <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                                            <YAxis tick={{ fontSize: 10 }} />
                                            <Tooltip />
                                            <Legend wrapperStyle={{ fontSize: 10 }} />
                                            {seriesKeys.map((k, idx) => (
                                                <Line key={k} type="monotone" dataKey={k} stroke={palette[idx % palette.length]} strokeWidth={2} dot={{ r: 2.5 }} />
                                            ))}
                                        </LineChart>
                                    ) : chart.type === 'area' ? (
                                        <AreaChart data={data}>
                                            <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                                            <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                                            <YAxis tick={{ fontSize: 10 }} />
                                            <Tooltip />
                                            <Legend wrapperStyle={{ fontSize: 10 }} />
                                            {seriesKeys.map((k, idx) => (
                                                <Area key={k} type="monotone" dataKey={k} stroke={palette[idx % palette.length]} fill={palette[idx % palette.length]} fillOpacity={0.25} />
                                            ))}
                                        </AreaChart>
                                    ) : chart.type === 'pie' || chart.type === 'donut' ? (
                                        <PieChart>
                                            <Tooltip />
                                            <Legend wrapperStyle={{ fontSize: 10 }} />
                                            <Pie
                                                data={data}
                                                dataKey={seriesKeys[0] || 'value'}
                                                nameKey="name"
                                                innerRadius={chart.type === 'donut' ? '45%' : 0}
                                                outerRadius="76%"
                                            >
                                                {data.map((_, idx) => (
                                                    <Cell key={idx} fill={palette[idx % palette.length]} />
                                                ))}
                                            </Pie>
                                        </PieChart>
                                    ) : chart.type === 'scatter' ? (
                                        <ScatterChart>
                                            <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                                            <XAxis dataKey="name" type="category" tick={{ fontSize: 10 }} />
                                            <YAxis dataKey={seriesKeys[0] || 'value'} tick={{ fontSize: 10 }} />
                                            <Tooltip />
                                            <Scatter name={seriesKeys[0] || 'Series'} data={data} fill={palette[0]} />
                                        </ScatterChart>
                                    ) : (
                                        <BarChart data={data}>
                                            <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                                            <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                                            <YAxis tick={{ fontSize: 10 }} />
                                            <Tooltip />
                                            <Legend wrapperStyle={{ fontSize: 10 }} />
                                            {seriesKeys.map((k, idx) => (
                                                <Bar key={k} dataKey={k} fill={palette[idx % palette.length]} radius={[4, 4, 0, 0]} />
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
