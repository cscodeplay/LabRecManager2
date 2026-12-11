'use client';

import React, { useRef, useState } from 'react';
import { MM_TO_PX } from '@/lib/officePrintShareUtils';

function formatMarginMetric(mm, unit = 'cm') {
    const val = Number(mm) || 0;
    if (unit === 'in') {
        return `${(val / 25.4).toFixed(2)} in`;
    }
    return `${(val / 10).toFixed(1)} cm (${Math.round(val)} mm)`;
}

/**
 * Interactive Horizontal & Vertical Paper Rulers (cm / in toggleable)
 * aligned 1:1 with the active paper tile in Page Layout View.
 */
export function PageLayoutRulers({
    paperWidthPx,
    paperHeightPx,
    marginsMm,
    unit = 'cm',
    scale = 1,
    isDark = false,
    onToggleUnit,
    onChangeMargins
}) {
    const [dragInfo, setDragInfo] = useState(null); // { key, label, mm }

    const scaledW = paperWidthPx * scale;
    const scaledH = paperHeightPx * scale;
    const widthMm = paperWidthPx / MM_TO_PX;
    const heightMm = paperHeightPx / MM_TO_PX;

    const stepMm = unit === 'in' ? 25.4 : 10; // 1 in or 1 cm major ticks
    const halfStepMm = stepMm / 2;

    const hMajorTicks = [];
    for (let mm = 0; mm <= widthMm + 0.1; mm += halfStepMm) {
        const isMajor = Math.abs((mm / stepMm) - Math.round(mm / stepMm)) < 0.05;
        hMajorTicks.push({
            mm,
            px: mm * MM_TO_PX * scale,
            isMajor,
            label: isMajor ? Math.round(mm / stepMm) : ''
        });
    }

    const vMajorTicks = [];
    for (let mm = 0; mm <= heightMm + 0.1; mm += halfStepMm) {
        const isMajor = Math.abs((mm / stepMm) - Math.round(mm / stepMm)) < 0.05;
        vMajorTicks.push({
            mm,
            px: mm * MM_TO_PX * scale,
            isMajor,
            label: isMajor ? Math.round(mm / stepMm) : ''
        });
    }

    const startDrag = (key, label, startClientPos, isVertical) => (e) => {
        if (!onChangeMargins) return;
        e.preventDefault();
        e.stopPropagation();
        const originPx = startClientPos ?? (isVertical ? e.clientY : e.clientX);
        const startMm = Number(marginsMm?.[key]) || 0;

        const onMove = (mv) => {
            const cur = isVertical ? mv.clientY : mv.clientX;
            const deltaMm = (cur - originPx) / (MM_TO_PX * scale);
            let nextMm = startMm;
            if (key === 'leftMm' || key === 'topMm' || key === 'headerMm') {
                nextMm = Math.round(startMm + deltaMm);
            } else {
                nextMm = Math.round(startMm - deltaMm);
            }

            if (key === 'leftMm') {
                nextMm = Math.max(4, Math.min(widthMm - (marginsMm.rightMm || 18) - 50, nextMm));
            } else if (key === 'rightMm') {
                nextMm = Math.max(4, Math.min(widthMm - (marginsMm.leftMm || 18) - 50, nextMm));
            } else if (key === 'topMm') {
                nextMm = Math.max(6, Math.min(heightMm - (marginsMm.bottomMm || 19) - 50, nextMm));
            } else if (key === 'bottomMm') {
                nextMm = Math.max(6, Math.min(heightMm - (marginsMm.topMm || 19) - 50, nextMm));
            } else if (key === 'headerMm') {
                nextMm = Math.max(2, Math.min((marginsMm.topMm || 19) - 2, nextMm));
            } else if (key === 'footerMm') {
                nextMm = Math.max(2, Math.min((marginsMm.bottomMm || 19) - 2, nextMm));
            }

            setDragInfo({ key, label, mm: nextMm });
            onChangeMargins({
                ...marginsMm,
                [key]: nextMm
            });
        };

        const onUp = () => {
            setDragInfo(null);
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
    };

    const leftPadPx = (marginsMm?.leftMm || 18) * MM_TO_PX * scale;
    const rightPadPx = (marginsMm?.rightMm || 18) * MM_TO_PX * scale;
    const topPadPx = (marginsMm?.topMm || 19) * MM_TO_PX * scale;
    const bottomPadPx = (marginsMm?.bottomMm || 19) * MM_TO_PX * scale;

    return (
        <>
            {/* Top Sticky Ruler Bar Row */}
            <div className="flex items-end select-none shrink-0 mb-2">
                {/* Corner Unit Pill (cm / in) */}
                <button
                    type="button"
                    onClick={onToggleUnit}
                    title="Click to toggle ruler units (cm / in)"
                    className={`w-6 h-6 mr-2 rounded border text-[9px] font-bold uppercase flex items-center justify-center shrink-0 transition ${
                        isDark
                            ? 'bg-slate-800 border-slate-700 text-slate-300 hover:border-indigo-500'
                            : 'bg-white border-slate-300 text-slate-700 hover:border-indigo-500 shadow-2xs'
                    }`}
                >
                    {unit}
                </button>

                {/* Horizontal Ruler */}
                <div
                    style={{ width: `${scaledW}px` }}
                    className={`relative h-6 rounded-sm border overflow-hidden shrink-0 ${
                        isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-300 shadow-2xs'
                    }`}
                >
                    {/* Shaded Left & Right Non-Printable Margin Tracks */}
                    <div
                        style={{ width: `${leftPadPx}px` }}
                        className={`absolute left-0 top-0 bottom-0 ${isDark ? 'bg-slate-800/90' : 'bg-slate-200/85'}`}
                    />
                    <div
                        style={{ width: `${rightPadPx}px` }}
                        className={`absolute right-0 top-0 bottom-0 ${isDark ? 'bg-slate-800/90' : 'bg-slate-200/85'}`}
                    />

                    {/* Ticks */}
                    {hMajorTicks.map((t, idx) => (
                        <div
                            key={idx}
                            style={{ left: `${t.px}px` }}
                            className="absolute bottom-0 pointer-events-none flex flex-col items-center"
                        >
                            {t.isMajor && t.label > 0 && (
                                <span className={`text-[8px] font-mono -translate-x-1/2 leading-none mb-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                    {t.label}
                                </span>
                            )}
                            <div className={`w-px ${t.isMajor ? 'h-2.5' : 'h-1.5'} ${isDark ? 'bg-slate-600' : 'bg-slate-400'}`} />
                        </div>
                    ))}

                    {/* Draggable Left Margin Handle */}
                    <div
                        onPointerDown={startDrag('leftMm', 'Left Margin', null, false)}
                        style={{ left: `${leftPadPx}px`, touchAction: 'none' }}
                        title={`Drag Left Margin (${formatMarginMetric(marginsMm?.leftMm, unit)})`}
                        className="absolute top-0 bottom-0 -translate-x-1/2 w-5 cursor-ew-resize flex items-center justify-center group z-10"
                    >
                        <div className="w-2 h-3.5 rounded-xs bg-indigo-500/85 group-hover:bg-indigo-600 border border-white shadow-xs" />
                    </div>

                    {/* Draggable Right Margin Handle */}
                    <div
                        onPointerDown={startDrag('rightMm', 'Right Margin', null, false)}
                        style={{ left: `${scaledW - rightPadPx}px`, touchAction: 'none' }}
                        title={`Drag Right Margin (${formatMarginMetric(marginsMm?.rightMm, unit)})`}
                        className="absolute top-0 bottom-0 -translate-x-1/2 w-5 cursor-ew-resize flex items-center justify-center group z-10"
                    >
                        <div className="w-2 h-3.5 rounded-xs bg-indigo-500/85 group-hover:bg-indigo-600 border border-white shadow-xs" />
                    </div>
                </div>
            </div>

            {dragInfo && (
                <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[120] px-3 py-1 rounded-full bg-slate-900 text-white text-xs font-semibold shadow-lg border border-indigo-400/50 pointer-events-none">
                    {dragInfo.label}: {formatMarginMetric(dragInfo.mm, unit)}
                </div>
            )}

            {/* Vertical Ruler Portal Helper attached beside paper via render prop or sibling */}
            <VerticalRulerColumn
                scaledH={scaledH}
                vMajorTicks={vMajorTicks}
                topPadPx={topPadPx}
                bottomPadPx={bottomPadPx}
                marginsMm={marginsMm}
                unit={unit}
                isDark={isDark}
                startDrag={startDrag}
            />
        </>
    );
}

function VerticalRulerColumn() {
    return null; // Rendered explicitly beside the paper stack via SheetVerticalRuler below
}

export function SheetVerticalRuler({
    paperHeightPx,
    marginsMm,
    unit = 'cm',
    scale = 1,
    isDark = false,
    onChangeMargins
}) {
    const [dragInfo, setDragInfo] = useState(null);
    const scaledH = paperHeightPx * scale;
    const heightMm = paperHeightPx / MM_TO_PX;
    const stepMm = unit === 'in' ? 25.4 : 10;
    const halfStepMm = stepMm / 2;

    const vTicks = [];
    for (let mm = 0; mm <= heightMm + 0.1; mm += halfStepMm) {
        const isMajor = Math.abs((mm / stepMm) - Math.round(mm / stepMm)) < 0.05;
        vTicks.push({
            mm,
            px: mm * MM_TO_PX * scale,
            isMajor,
            label: isMajor ? Math.round(mm / stepMm) : ''
        });
    }

    const startDrag = (key, label) => (e) => {
        if (!onChangeMargins) return;
        e.preventDefault();
        e.stopPropagation();
        const originPx = e.clientY;
        const startMm = Number(marginsMm?.[key]) || 0;

        const onMove = (mv) => {
            const deltaMm = (mv.clientY - originPx) / (MM_TO_PX * scale);
            let nextMm = key === 'topMm' ? Math.round(startMm + deltaMm) : Math.round(startMm - deltaMm);
            if (key === 'topMm') {
                nextMm = Math.max(6, Math.min(heightMm - (marginsMm.bottomMm || 19) - 50, nextMm));
            } else {
                nextMm = Math.max(6, Math.min(heightMm - (marginsMm.topMm || 19) - 50, nextMm));
            }
            setDragInfo({ label, mm: nextMm });
            onChangeMargins({ ...marginsMm, [key]: nextMm });
        };
        const onUp = () => {
            setDragInfo(null);
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
    };

    const topPadPx = (marginsMm?.topMm || 19) * MM_TO_PX * scale;
    const bottomPadPx = (marginsMm?.bottomMm || 19) * MM_TO_PX * scale;

    return (
        <>
            <div
                style={{ height: `${scaledH}px` }}
                className={`relative w-6 mr-2 rounded-sm border overflow-hidden shrink-0 select-none ${
                    isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-300 shadow-2xs'
                }`}
            >
                <div style={{ height: `${topPadPx}px` }} className={`absolute top-0 left-0 right-0 ${isDark ? 'bg-slate-800/90' : 'bg-slate-200/85'}`} />
                <div style={{ height: `${bottomPadPx}px` }} className={`absolute bottom-0 left-0 right-0 ${isDark ? 'bg-slate-800/90' : 'bg-slate-200/85'}`} />

                {vTicks.map((t, idx) => (
                    <div
                        key={idx}
                        style={{ top: `${t.px}px` }}
                        className="absolute right-0 pointer-events-none flex items-center"
                    >
                        {t.isMajor && t.label > 0 && (
                            <span className={`text-[8px] font-mono -translate-y-1/2 pr-0.5 leading-none ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                {t.label}
                            </span>
                        )}
                        <div className={`h-px ${t.isMajor ? 'w-2.5' : 'w-1.5'} ${isDark ? 'bg-slate-600' : 'bg-slate-400'}`} />
                    </div>
                ))}

                <div
                    onPointerDown={startDrag('topMm', 'Top Margin')}
                    style={{ top: `${topPadPx}px`, touchAction: 'none' }}
                    title={`Drag Top Margin (${formatMarginMetric(marginsMm?.topMm, unit)})`}
                    className="absolute left-0 right-0 -translate-y-1/2 h-5 cursor-ns-resize flex items-center justify-center group z-10"
                >
                    <div className="h-2 w-3.5 rounded-xs bg-indigo-500/85 group-hover:bg-indigo-600 border border-white shadow-xs" />
                </div>

                <div
                    onPointerDown={startDrag('bottomMm', 'Bottom Margin')}
                    style={{ top: `${scaledH - bottomPadPx}px`, touchAction: 'none' }}
                    title={`Drag Bottom Margin (${formatMarginMetric(marginsMm?.bottomMm, unit)})`}
                    className="absolute left-0 right-0 -translate-y-1/2 h-5 cursor-ns-resize flex items-center justify-center group z-10"
                >
                    <div className="h-2 w-3.5 rounded-xs bg-indigo-500/85 group-hover:bg-indigo-600 border border-white shadow-xs" />
                </div>
            </div>
            {dragInfo && (
                <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[120] px-3 py-1 rounded-full bg-slate-900 text-white text-xs font-semibold shadow-lg border border-indigo-400/50 pointer-events-none">
                    {dragInfo.label}: {formatMarginMetric(dragInfo.mm, unit)}
                </div>
            )}
        </>
    );
}

/**
 * Interactive Print Margin & Column Edge Guidelines rendered directly over
 * paper cards inside Page Layout View and Print Preview ("Show Margins").
 */
export default function InteractiveMarginsOverlay({
    paperWidthPx,
    paperHeightPx,
    marginsMm,
    unit = 'cm',
    scale = 1,
    onChangeMargins,
    showColumnTicks = false,
    colWidthsPx = [],
    onDragColumnWidth
}) {
    const [dragTip, setDragTip] = useState(null);
    const activeDragRef = useRef(false);

    const widthMm = paperWidthPx / MM_TO_PX;
    const heightMm = paperHeightPx / MM_TO_PX;

    const topPx = (marginsMm?.topMm || 19) * MM_TO_PX;
    const bottomPx = (marginsMm?.bottomMm || 19) * MM_TO_PX;
    const leftPx = (marginsMm?.leftMm || 18) * MM_TO_PX;
    const rightPx = (marginsMm?.rightMm || 18) * MM_TO_PX;
    const headerPx = (marginsMm?.headerMm || 8) * MM_TO_PX;
    const footerPx = (marginsMm?.footerMm || 8) * MM_TO_PX;

    const beginMarginDrag = (key, label, axis) => (e) => {
        if (!onChangeMargins) return;
        e.preventDefault();
        e.stopPropagation();
        activeDragRef.current = true;
        const origin = axis === 'x' ? e.clientX : e.clientY;
        const startMm = Number(marginsMm?.[key]) || 0;

        const onMove = (mv) => {
            const cur = axis === 'x' ? mv.clientX : mv.clientY;
            const deltaMm = (cur - origin) / (MM_TO_PX * scale);
            let nextMm = (key === 'leftMm' || key === 'topMm' || key === 'headerMm')
                ? Math.round(startMm + deltaMm)
                : Math.round(startMm - deltaMm);

            if (key === 'leftMm') {
                nextMm = Math.max(4, Math.min(widthMm - (marginsMm.rightMm || 18) - 50, nextMm));
            } else if (key === 'rightMm') {
                nextMm = Math.max(4, Math.min(widthMm - (marginsMm.leftMm || 18) - 50, nextMm));
            } else if (key === 'topMm') {
                nextMm = Math.max((marginsMm.headerMm || 8) + 2, Math.min(heightMm - (marginsMm.bottomMm || 19) - 50, nextMm));
            } else if (key === 'bottomMm') {
                nextMm = Math.max((marginsMm.footerMm || 8) + 2, Math.min(heightMm - (marginsMm.topMm || 19) - 50, nextMm));
            } else if (key === 'headerMm') {
                nextMm = Math.max(2, Math.min((marginsMm.topMm || 19) - 2, nextMm));
            } else if (key === 'footerMm') {
                nextMm = Math.max(2, Math.min((marginsMm.bottomMm || 19) - 2, nextMm));
            }

            setDragTip({ label, text: formatMarginMetric(nextMm, unit) });
            onChangeMargins({ ...marginsMm, [key]: nextMm });
        };

        const onUp = () => {
            activeDragRef.current = false;
            setDragTip(null);
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
    };

    const beginColTickDrag = (colIdx, startW) => (e) => {
        if (!onDragColumnWidth) return;
        e.preventDefault();
        e.stopPropagation();
        const originX = e.clientX;
        const onMove = (mv) => {
            const nextW = Math.max(36, Math.min(420, Math.round(startW + (mv.clientX - originX) / scale)));
            setDragTip({ label: 'Column Width', text: `${nextW}px` });
            onDragColumnWidth(colIdx, nextW);
        };
        const onUp = () => {
            setDragTip(null);
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
    };

    let accColX = leftPx;

    return (
        <div className="absolute inset-0 pointer-events-none z-20 select-none">
            {/* Left Margin Line */}
            <div
                onPointerDown={beginMarginDrag('leftMm', 'Left Margin', 'x')}
                style={{ left: `${leftPx}px`, touchAction: 'none' }}
                title={`Left Margin: ${formatMarginMetric(marginsMm?.leftMm, unit)} (drag to adjust)`}
                className="pointer-events-auto absolute top-0 bottom-0 -translate-x-1/2 w-5 cursor-ew-resize group flex justify-center"
            >
                <div className="h-full border-l border-dashed border-slate-500/70 group-hover:border-indigo-600 group-hover:border-l-2 transition" />
                <span className="absolute top-1.5 w-2.5 h-2.5 rounded-xs bg-slate-700 group-hover:bg-indigo-600 border border-white shadow-xs" />
            </div>

            {/* Right Margin Line */}
            <div
                onPointerDown={beginMarginDrag('rightMm', 'Right Margin', 'x')}
                style={{ right: `${rightPx}px`, touchAction: 'none' }}
                title={`Right Margin: ${formatMarginMetric(marginsMm?.rightMm, unit)} (drag to adjust)`}
                className="pointer-events-auto absolute top-0 bottom-0 translate-x-1/2 w-5 cursor-ew-resize group flex justify-center"
            >
                <div className="h-full border-l border-dashed border-slate-500/70 group-hover:border-indigo-600 group-hover:border-l-2 transition" />
                <span className="absolute top-1.5 w-2.5 h-2.5 rounded-xs bg-slate-700 group-hover:bg-indigo-600 border border-white shadow-xs" />
            </div>

            {/* Top Margin Line */}
            <div
                onPointerDown={beginMarginDrag('topMm', 'Top Margin', 'y')}
                style={{ top: `${topPx}px`, touchAction: 'none' }}
                title={`Top Margin: ${formatMarginMetric(marginsMm?.topMm, unit)} (drag to adjust)`}
                className="pointer-events-auto absolute left-0 right-0 -translate-y-1/2 h-5 cursor-ns-resize group flex items-center"
            >
                <div className="w-full border-t border-dashed border-slate-500/70 group-hover:border-indigo-600 group-hover:border-t-2 transition" />
                <span className="absolute left-1.5 w-2.5 h-2.5 rounded-xs bg-slate-700 group-hover:bg-indigo-600 border border-white shadow-xs" />
            </div>

            {/* Bottom Margin Line */}
            <div
                onPointerDown={beginMarginDrag('bottomMm', 'Bottom Margin', 'y')}
                style={{ bottom: `${bottomPx}px`, touchAction: 'none' }}
                title={`Bottom Margin: ${formatMarginMetric(marginsMm?.bottomMm, unit)} (drag to adjust)`}
                className="pointer-events-auto absolute left-0 right-0 translate-y-1/2 h-5 cursor-ns-resize group flex items-center"
            >
                <div className="w-full border-t border-dashed border-slate-500/70 group-hover:border-indigo-600 group-hover:border-t-2 transition" />
                <span className="absolute left-1.5 w-2.5 h-2.5 rounded-xs bg-slate-700 group-hover:bg-indigo-600 border border-white shadow-xs" />
            </div>

            {/* Header Edge Guide */}
            <div
                onPointerDown={beginMarginDrag('headerMm', 'Header Margin', 'y')}
                style={{ top: `${headerPx}px`, touchAction: 'none' }}
                title={`Header Offset: ${formatMarginMetric(marginsMm?.headerMm, unit)} (drag to adjust)`}
                className="pointer-events-auto absolute left-0 right-0 -translate-y-1/2 h-4 cursor-ns-resize group flex items-center"
            >
                <div className="w-full border-t border-dotted border-sky-500/60 group-hover:border-sky-600 group-hover:border-t-2 transition" />
                <span className="absolute right-1.5 w-2 h-2 rounded-full bg-sky-600 border border-white opacity-75 group-hover:opacity-100" />
            </div>

            {/* Footer Edge Guide */}
            <div
                onPointerDown={beginMarginDrag('footerMm', 'Footer Margin', 'y')}
                style={{ bottom: `${footerPx}px`, touchAction: 'none' }}
                title={`Footer Offset: ${formatMarginMetric(marginsMm?.footerMm, unit)} (drag to adjust)`}
                className="pointer-events-auto absolute left-0 right-0 translate-y-1/2 h-4 cursor-ns-resize group flex items-center"
            >
                <div className="w-full border-t border-dotted border-sky-500/60 group-hover:border-sky-600 group-hover:border-t-2 transition" />
                <span className="absolute right-1.5 w-2 h-2 rounded-full bg-sky-600 border border-white opacity-75 group-hover:opacity-100" />
            </div>

            {/* Excel Print Preview Top Column Width Grab Ticks */}
            {showColumnTicks && Array.isArray(colWidthsPx) && colWidthsPx.map((col, idx) => {
                accColX += col.widthPx;
                if (accColX > paperWidthPx - rightPx + 2) return null;
                return (
                    <div
                        key={`coltick_${col.colIdx}_${idx}`}
                        onPointerDown={beginColTickDrag(col.colIdx, col.rawWidthPx)}
                        style={{ left: `${accColX}px`, touchAction: 'none' }}
                        title={`Drag Column Boundary (${col.label})`}
                        className="pointer-events-auto absolute top-0 h-5 -translate-x-1/2 w-3 cursor-col-resize flex flex-col items-center group"
                    >
                        <div className="w-2.5 h-1.5 bg-slate-800 group-hover:bg-emerald-600 rounded-b-xs" />
                        <div className="w-px h-2 bg-slate-600/60 group-hover:bg-emerald-600" />
                    </div>
                );
            })}

            {dragTip && (
                <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[120] px-3 py-1 rounded-full bg-slate-900 text-white text-xs font-semibold shadow-xl border border-indigo-400/50">
                    {dragTip.label}: {dragTip.text}
                </div>
            )}
        </div>
    );
}
