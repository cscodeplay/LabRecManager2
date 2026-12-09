'use client';

import React from 'react';

function adjustHexBrightness(hex, delta = 0) {
    const clean = String(hex || '#10b981').replace('#', '');
    if (clean.length !== 6) return hex;
    const num = parseInt(clean, 16);
    if (isNaN(num)) return hex;
    const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
    const r = clamp(((num >> 16) & 255) + 255 * delta);
    const g = clamp(((num >> 8) & 255) + 255 * delta);
    const b = clamp((num & 255) + 255 * delta);
    return `rgb(${r}, ${g}, ${b})`;
}

function polarToCartesian(cx, cy, rx, ry, angleDeg) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
        x: cx + rx * Math.cos(rad),
        y: cy + ry * Math.sin(rad)
    };
}

function buildEllipseSectorPath(cx, cy, rx, ry, startAngle, endAngle, innerRatio = 0) {
    const startOuter = polarToCartesian(cx, cy, rx, ry, endAngle);
    const endOuter = polarToCartesian(cx, cy, rx, ry, startAngle);
    const largeArc = endAngle - startAngle <= 180 ? '0' : '1';

    if (innerRatio > 0) {
        const irx = rx * innerRatio;
        const iry = ry * innerRatio;
        const startInner = polarToCartesian(cx, cy, irx, iry, endAngle);
        const endInner = polarToCartesian(cx, cy, irx, iry, startAngle);
        return [
            `M ${startOuter.x.toFixed(2)} ${startOuter.y.toFixed(2)}`,
            `A ${rx} ${ry} 0 ${largeArc} 0 ${endOuter.x.toFixed(2)} ${endOuter.y.toFixed(2)}`,
            `L ${endInner.x.toFixed(2)} ${endInner.y.toFixed(2)}`,
            `A ${irx} ${iry} 0 ${largeArc} 1 ${startInner.x.toFixed(2)} ${startInner.y.toFixed(2)}`,
            'Z'
        ].join(' ');
    }

    return [
        `M ${cx} ${cy}`,
        `L ${endOuter.x.toFixed(2)} ${endOuter.y.toFixed(2)}`,
        `A ${rx} ${ry} 0 ${largeArc} 1 ${startOuter.x.toFixed(2)} ${startOuter.y.toFixed(2)}`,
        'Z'
    ].join(' ');
}

/**
 * Isometric 3D SVG renderer for Excel-style 3D Column, 3D Horizontal Bar,
 * 3D Pie / Doughnut, and 3D Area Ribbon charts. Exports crisply to PNG via SVG serializer.
 */
export default function ThreeDChartSvg({
    chart,
    data = [],
    seriesKeys = [],
    palette = [],
    themeColors,
    showDataLabels = false,
    showHGrid = true,
    showVGrid = false,
    formatTick = (v) => v,
    xAxisTitle = '',
    yAxisTitle = '',
    xAxisTitleStyle = {},
    yAxisTitleStyle = {}
}) {
    const W = 400;
    const H = 215;
    const axisColor = themeColors?.axisColor || '#64748b';
    const gridColor = themeColors?.gridColor || '#cbd5e1';
    const labelColor = themeColors?.dataLabelColor || axisColor;
    const isDarkSurface = Boolean(themeColors?.forceDark);
    const chartType = chart.type || 'bar3d';
    const isStacked = chart.stacking === 'stacked';

    // 3D Pie & 3D Doughnut
    if (chartType === 'pie3d' || chartType === 'donut3d') {
        const key = seriesKeys[0] || 'value';
        const valid = data
            .map((d, idx) => ({
                name: String(d.name ?? `Item ${idx + 1}`),
                value: Math.max(0, Number(d[key]) || 0),
                color: palette[idx % palette.length] || '#10b981'
            }))
            .filter((d) => d.value > 0);
        const total = valid.reduce((acc, d) => acc + d.value, 0) || 1;
        const cx = 198;
        const cy = 96;
        const rx = 104;
        const ry = 56;
        const depth = 18;
        const innerRatio = chartType === 'donut3d' ? 0.45 : 0;

        let cursor = 0;
        const slices = valid.map((item) => {
            const sweep = Math.max(0.5, (item.value / total) * 359.8);
            const start = cursor;
            const end = cursor + sweep;
            cursor = end;
            return { ...item, start, end, mid: (start + end) / 2, pct: Math.round((item.value / total) * 100) };
        });

        return (
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full recharts-surface" role="img" aria-label={chart.title || '3D Pie Chart'}>
                {/* Floor ambient ellipse shadow */}
                <ellipse cx={cx} cy={cy + depth + 5} rx={rx + 6} ry={ry + 3} fill={isDarkSurface ? 'rgba(0,0,0,0.45)' : 'rgba(15,23,42,0.12)'} />

                {/* 3D Extruded Skirt Layers */}
                {Array.from({ length: 5 }, (_, layerIdx) => {
                    const dy = depth - layerIdx * (depth / 5);
                    return slices.map((sl, sIdx) => (
                        <path
                            key={`skirt-${layerIdx}-${sIdx}`}
                            d={buildEllipseSectorPath(cx, cy + dy, rx, ry, sl.start, sl.end, innerRatio)}
                            fill={adjustHexBrightness(sl.color, -0.26)}
                            stroke={adjustHexBrightness(sl.color, -0.34)}
                            strokeWidth="0.6"
                        />
                    ));
                })}

                {/* Top Illuminated Pie Slices */}
                {slices.map((sl, sIdx) => {
                    const labelPos = polarToCartesian(cx, cy, rx * 0.72, ry * 0.72, sl.mid);
                    const extPos = polarToCartesian(cx, cy, rx + 18, ry + 16, sl.mid);
                    return (
                        <g key={`slice-${sIdx}`}>
                            <path
                                d={buildEllipseSectorPath(cx, cy, rx, ry, sl.start, sl.end, innerRatio)}
                                fill={adjustHexBrightness(sl.color, 0.05)}
                                stroke={isDarkSurface ? '#0f172a' : '#ffffff'}
                                strokeWidth="1"
                            />
                            {showDataLabels && sl.pct >= 4 && (
                                <text
                                    x={sl.pct >= 12 ? labelPos.x : extPos.x}
                                    y={sl.pct >= 12 ? labelPos.y : extPos.y}
                                    textAnchor="middle"
                                    dominantBaseline="middle"
                                    fill={sl.pct >= 12 ? '#ffffff' : labelColor}
                                    fontSize="9.5"
                                    fontWeight="700"
                                >
                                    {sl.pct}%
                                </text>
                            )}
                        </g>
                    );
                })}
            </svg>
        );
    }

    // Shared Y / X domain computation for Column3D, HorizontalBar3D, Area3D
    const numKeys = seriesKeys.length > 0 ? seriesKeys : ['value'];
    let minVal = 0;
    let maxVal = 0;
    data.forEach((row) => {
        if (isStacked) {
            const sum = numKeys.reduce((acc, k) => acc + Math.max(0, Number(row[k]) || 0), 0);
            maxVal = Math.max(maxVal, sum);
        } else {
            numKeys.forEach((k) => {
                const v = Number(row[k]);
                if (!isNaN(v)) {
                    maxVal = Math.max(maxVal, v);
                    minVal = Math.min(minVal, v);
                }
            });
        }
    });
    if (chart.yAxisMin !== undefined && chart.yAxisMin !== '' && !isNaN(Number(chart.yAxisMin))) {
        minVal = Number(chart.yAxisMin);
    }
    if (chart.yAxisMax !== undefined && chart.yAxisMax !== '' && !isNaN(Number(chart.yAxisMax))) {
        maxVal = Number(chart.yAxisMax);
    }
    if (maxVal <= minVal) maxVal = minVal + 10;

    const padLeft = yAxisTitle ? 54 : 42;
    const padRight = 24;
    const padTop = 22;
    const padBottom = xAxisTitle ? 38 : 26;
    const plotW = W - padLeft - padRight;
    const plotH = H - padTop - padBottom;
    const dx = 10;
    const dy = -8;
    const valSpan = maxVal - minVal || 1;
    const valToY = (v) => padTop + plotH - ((v - minVal) / valSpan) * plotH;

    // 3D Horizontal Bar
    if (chartType === 'bar3d_horizontal') {
        const valToX = (v) => padLeft + ((v - minVal) / valSpan) * plotW;
        const catCount = Math.max(1, data.length);
        const catStep = plotH / catCount;
        const barsPerCat = isStacked ? 1 : Math.max(1, numKeys.length);
        const barH = Math.max(6, Math.min(18, (catStep * 0.72) / barsPerCat));
        const hDx = 7;
        const hDy = -5;

        return (
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full recharts-surface" role="img" aria-label={chart.title || '3D Horizontal Bar Chart'}>
                {/* 3D Back Wall */}
                <polygon
                    points={`${padLeft},${padTop} ${padLeft + hDx},${padTop + hDy} ${padLeft + plotW + hDx},${padTop + hDy} ${padLeft + plotW},${padTop + plotH} ${padLeft},${padTop + plotH}`}
                    fill={isDarkSurface ? 'rgba(255,255,255,0.025)' : 'rgba(15,23,42,0.025)'}
                />
                {showVGrid && [0, 0.25, 0.5, 0.75, 1].map((t, idx) => {
                    const x = padLeft + t * plotW;
                    const tv = minVal + t * valSpan;
                    return (
                        <g key={`vg-${idx}`}>
                            <line x1={x} y1={padTop} x2={x} y2={padTop + plotH} stroke={gridColor} strokeDasharray="3 3" strokeWidth="0.8" />
                            <text x={x} y={padTop + plotH + 13} textAnchor="middle" fill={axisColor} fontSize="8.5">
                                {formatTick(Math.round(tv * 100) / 100)}
                            </text>
                        </g>
                    );
                })}
                {!showVGrid && [0, 0.5, 1].map((t, idx) => {
                    const x = padLeft + t * plotW;
                    const tv = minVal + t * valSpan;
                    return (
                        <text key={`xt-${idx}`} x={x} y={padTop + plotH + 13} textAnchor="middle" fill={axisColor} fontSize="8.5">
                            {formatTick(Math.round(tv * 100) / 100)}
                        </text>
                    );
                })}

                {data.map((row, rIdx) => {
                    const groupY = padTop + rIdx * catStep + (catStep - barH * barsPerCat) / 2;
                    let stackCursor = minVal;
                    return (
                        <g key={`row-${rIdx}`}>
                            <text x={padLeft - 6} y={padTop + rIdx * catStep + catStep / 2 + 3} textAnchor="end" fill={axisColor} fontSize="8.5">
                                {String(row.name || '').slice(0, 10)}
                            </text>
                            {numKeys.map((k, sIdx) => {
                                const v = Math.max(minVal, Number(row[k]) || 0);
                                const x0 = isStacked ? valToX(stackCursor) : padLeft;
                                const x1 = isStacked ? valToX(stackCursor + (v - minVal)) : valToX(v);
                                if (isStacked) stackCursor += (v - minVal);
                                const y = isStacked ? groupY : groupY + sIdx * barH;
                                const bw = Math.max(2, x1 - x0);
                                const fillColor = palette[sIdx % palette.length] || '#10b981';
                                return (
                                    <g key={`bar-${rIdx}-${k}`}>
                                        <rect x={x0} y={y} width={bw} height={barH - 1.5} fill={fillColor} />
                                        <polygon
                                            points={`${x0},${y} ${x0 + hDx},${y + hDy} ${x0 + bw + hDx},${y + hDy} ${x0 + bw},${y}`}
                                            fill={adjustHexBrightness(fillColor, 0.2)}
                                        />
                                        <polygon
                                            points={`${x0 + bw},${y} ${x0 + bw + hDx},${y + hDy} ${x0 + bw + hDx},${y + barH - 1.5 + hDy} ${x0 + bw},${y + barH - 1.5}`}
                                            fill={adjustHexBrightness(fillColor, -0.22)}
                                        />
                                        {showDataLabels && (!isStacked || sIdx === numKeys.length - 1) && (() => {
                                            const lp = chart?.dataLabelPosition || 'outside';
                                            const textX = lp === 'insideBottom' ? x0 + 6 : lp === 'insideTop' ? Math.max(x0 + 6, x0 + bw - 6) : x0 + bw + hDx + 4;
                                            const anchor = lp === 'insideTop' ? 'end' : 'start';
                                            return (
                                                <text x={textX} y={y + (barH - 1.5) / 2 + 3} textAnchor={anchor} fill={lp === 'outside' ? labelColor : '#ffffff'} fontSize="8.5" fontWeight="600">
                                                    {formatTick(v)}
                                                </text>
                                            );
                                        })()}
                                    </g>
                                );
                            })}
                        </g>
                    );
                })}

                {xAxisTitle && (
                    <text
                        x={padLeft + plotW / 2}
                        y={H - 5}
                        textAnchor="middle"
                        fill={xAxisTitleStyle.color || axisColor}
                        fontSize={xAxisTitleStyle.fontSize || 10}
                        fontWeight={xAxisTitleStyle.bold ? '700' : '600'}
                        fontStyle={xAxisTitleStyle.italic ? 'italic' : 'normal'}
                        fontFamily={xAxisTitleStyle.fontFamily || 'inherit'}
                    >
                        {xAxisTitle}
                    </text>
                )}
                {yAxisTitle && (
                    <text
                        x={12}
                        y={padTop + plotH / 2}
                        textAnchor="middle"
                        transform={`rotate(-90 12 ${padTop + plotH / 2})`}
                        fill={yAxisTitleStyle.color || axisColor}
                        fontSize={yAxisTitleStyle.fontSize || 10}
                        fontWeight={yAxisTitleStyle.bold ? '700' : '600'}
                        fontStyle={yAxisTitleStyle.italic ? 'italic' : 'normal'}
                        fontFamily={yAxisTitleStyle.fontFamily || 'inherit'}
                    >
                        {yAxisTitle}
                    </text>
                )}
            </svg>
        );
    }

    // 3D Vertical Column OR 3D Area Ribbon
    const catCount = Math.max(1, data.length);
    const catStep = plotW / catCount;
    const barsPerCat = isStacked ? 1 : Math.max(1, numKeys.length);
    const barW = Math.max(8, Math.min(26, (catStep * 0.68) / barsPerCat));
    const yTicks = [0, 0.25, 0.5, 0.75, 1];

    return (
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full recharts-surface" role="img" aria-label={chart.title || '3D Chart'}>
            {/* 3D Left Side Wall + Floor Base Plate */}
            <polygon
                points={`${padLeft},${padTop} ${padLeft + dx},${padTop + dy} ${padLeft + dx},${padTop + plotH + dy} ${padLeft},${padTop + plotH}`}
                fill={isDarkSurface ? 'rgba(255,255,255,0.035)' : 'rgba(15,23,42,0.04)'}
                stroke={gridColor}
                strokeWidth="0.6"
            />
            <polygon
                points={`${padLeft},${padTop + plotH} ${padLeft + dx},${padTop + plotH + dy} ${padLeft + plotW + dx},${padTop + plotH + dy} ${padLeft + plotW},${padTop + plotH}`}
                fill={isDarkSurface ? 'rgba(255,255,255,0.055)' : 'rgba(15,23,42,0.07)'}
                stroke={gridColor}
                strokeWidth="0.7"
            />

            {/* Back Wall Gridlines & Y Ticks */}
            {yTicks.map((t, idx) => {
                const y = padTop + plotH - t * plotH;
                const tv = minVal + t * valSpan;
                return (
                    <g key={`hg-${idx}`}>
                        {showHGrid && (
                            <>
                                <line x1={padLeft} y1={y} x2={padLeft + dx} y2={y + dy} stroke={gridColor} strokeWidth="0.7" />
                                <line x1={padLeft + dx} y1={y + dy} x2={padLeft + plotW + dx} y2={y + dy} stroke={gridColor} strokeDasharray="3 3" strokeWidth="0.75" />
                            </>
                        )}
                        <text x={padLeft - 6} y={y + 3} textAnchor="end" fill={axisColor} fontSize="8.5">
                            {formatTick(Math.round(tv * 100) / 100)}
                        </text>
                    </g>
                );
            })}

            {chartType === 'area3d' ? (
                numKeys.map((k, sIdx) => {
                    const depthShiftX = (numKeys.length - 1 - sIdx) * 5;
                    const depthShiftY = -(numKeys.length - 1 - sIdx) * 4;
                    const pts = data.map((row, rIdx) => ({
                        x: padLeft + rIdx * catStep + catStep / 2 + depthShiftX,
                        y: valToY(Number(row[k]) || minVal) + depthShiftY,
                        v: Number(row[k]) || 0
                    }));
                    const fillColor = palette[sIdx % palette.length] || '#10b981';
                    const polyPts = [
                        `${pts[0].x},${padTop + plotH + depthShiftY}`,
                        ...pts.map((p) => `${p.x},${p.y}`),
                        `${pts[pts.length - 1].x},${padTop + plotH + depthShiftY}`
                    ].join(' ');
                    return (
                        <g key={`area3d-${k}`}>
                            <polygon points={polyPts} fill={fillColor} fillOpacity="0.62" stroke={adjustHexBrightness(fillColor, 0.25)} strokeWidth="1.5" />
                            {pts.map((p, idx) => (
                                <g key={idx}>
                                    <circle cx={p.x} cy={p.y} r="2.5" fill={adjustHexBrightness(fillColor, 0.28)} />
                                    {showDataLabels && (
                                        <text x={p.x} y={p.y - 6} textAnchor="middle" fill={labelColor} fontSize="8.5" fontWeight="600">
                                            {formatTick(p.v)}
                                        </text>
                                    )}
                                </g>
                            ))}
                        </g>
                    );
                })
            ) : (
                /* 3D Vertical Column Bars */
                data.map((row, rIdx) => {
                    const catCenter = padLeft + rIdx * catStep + catStep / 2;
                    const groupStart = catCenter - (barsPerCat * barW) / 2;
                    let stackBase = minVal;
                    return (
                        <g key={`col3d-${rIdx}`}>
                            {numKeys.map((k, sIdx) => {
                                const v = Number(row[k]) || 0;
                                const x = isStacked ? groupStart : groupStart + sIdx * barW;
                                const topVal = isStacked ? stackBase + Math.max(0, v) : Math.max(minVal, v);
                                const botVal = isStacked ? stackBase : minVal;
                                if (isStacked) stackBase += Math.max(0, v);
                                const yTop = valToY(topVal);
                                const yBot = valToY(botVal);
                                const bh = Math.max(2, yBot - yTop);
                                const bw = barW - 2;
                                const fillColor = palette[sIdx % palette.length] || '#10b981';
                                return (
                                    <g key={`c-${rIdx}-${k}`}>
                                        <rect x={x} y={yTop} width={bw} height={bh} fill={fillColor} />
                                        <polygon
                                            points={`${x},${yTop} ${x + dx},${yTop + dy} ${x + bw + dx},${yTop + dy} ${x + bw},${yTop}`}
                                            fill={adjustHexBrightness(fillColor, 0.22)}
                                        />
                                        <polygon
                                            points={`${x + bw},${yTop} ${x + bw + dx},${yTop + dy} ${x + bw + dx},${yTop + bh + dy} ${x + bw},${yTop + bh}`}
                                            fill={adjustHexBrightness(fillColor, -0.24)}
                                        />
                                        {showDataLabels && (!isStacked || sIdx === numKeys.length - 1) && (() => {
                                            const lp = chart?.dataLabelPosition || 'outside';
                                            const textY = lp === 'insideBottom'
                                                ? yTop + bh - 5
                                                : lp === 'insideTop'
                                                    ? yTop + 12
                                                    : yTop + dy - 4;
                                            return (
                                                <text x={x + bw / 2 + dx / 2} y={textY} textAnchor="middle" fill={lp === 'outside' ? labelColor : '#ffffff'} fontSize="8.5" fontWeight="700">
                                                    {formatTick(isStacked ? stackBase : v)}
                                                </text>
                                            );
                                        })()}
                                    </g>
                                );
                            })}
                            <text x={catCenter} y={padTop + plotH + 14} textAnchor="middle" fill={axisColor} fontSize="8.5">
                                {String(row.name || '').slice(0, 9)}
                            </text>
                        </g>
                    );
                })
            )}

            {chartType === 'area3d' && data.map((row, rIdx) => (
                <text key={`axl-${rIdx}`} x={padLeft + rIdx * catStep + catStep / 2} y={padTop + plotH + 14} textAnchor="middle" fill={axisColor} fontSize="8.5">
                    {String(row.name || '').slice(0, 9)}
                </text>
            ))}

            {xAxisTitle && (
                <text
                    x={padLeft + plotW / 2}
                    y={H - 5}
                    textAnchor="middle"
                    fill={xAxisTitleStyle.color || axisColor}
                    fontSize={xAxisTitleStyle.fontSize || 10}
                    fontWeight={xAxisTitleStyle.bold ? '700' : '600'}
                    fontStyle={xAxisTitleStyle.italic ? 'italic' : 'normal'}
                    fontFamily={xAxisTitleStyle.fontFamily || 'inherit'}
                >
                    {xAxisTitle}
                </text>
            )}
            {yAxisTitle && (
                <text
                    x={12}
                    y={padTop + plotH / 2}
                    textAnchor="middle"
                    transform={`rotate(-90 12 ${padTop + plotH / 2})`}
                    fill={yAxisTitleStyle.color || axisColor}
                    fontSize={yAxisTitleStyle.fontSize || 10}
                    fontWeight={yAxisTitleStyle.bold ? '700' : '600'}
                    fontStyle={yAxisTitleStyle.italic ? 'italic' : 'normal'}
                    fontFamily={yAxisTitleStyle.fontFamily || 'inherit'}
                >
                    {yAxisTitle}
                </text>
            )}
        </svg>
    );
}
