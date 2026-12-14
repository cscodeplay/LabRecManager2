'use client';

import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
    Scissors, RotateCcw, Grid, Crop, ArrowDownUp, Printer, X, Plus, Trash2
} from 'lucide-react';
import { computeSheetPrintPages } from '@/lib/officePrintShareUtils';
import { colToLetter, formatCellDisplayValue, parseCellCoord } from '../utils/sheetHelpers';

/**
 * Microsoft Excel `View > Page Break Preview`:
 * - Shades cells outside the Print Area
 * - Renders dashed blue automatic & solid blue draggable manual page break lines
 * - Shows translucent "Page 1", "Page 2" watermarks following pageOrder
 */
export default function SheetPageBreakView({
    isDark,
    canEdit,
    activeSheet,
    printSettings = {},
    zoomLevel = 80,
    selectedCell = 'A1',
    selectionRange = null,
    onSelectCell,
    onUpdatePageBreaks,
    onUpdatePrintSettings,
    onOpenPrintPreview,
    onExitToNormal
}) {
    const [dragNotice, setDragNotice] = useState(null);
    const [dragPreview, setDragPreview] = useState(null); // { kind: 'col'|'row'|'area-right'|'area-bottom'|'area-left'|'area-top', targetIdx }
    const scale = Math.max(0.45, Math.min(1.25, (Number(zoomLevel) || 85) / 100));

    const pagination = useMemo(
        () => computeSheetPrintPages(activeSheet, printSettings, { defaultColW: 96, defaultRowH: 26, selectionRange }),
        [activeSheet, printSettings, selectionRange]
    );

    const { usedBounds, pages, manualColBreaks, manualRowBreaks, autoColBreaks, autoRowBreaks } = pagination;
    const totalColsToShow = Math.max(usedBounds.maxC + 6, 12);
    const totalRowsToShow = Math.max(usedBounds.maxR + 10, 24);

    const colOffsetX = [36]; // 36px row header column
    const colWidths = [];
    for (let c = 0; c <= totalColsToShow; c++) {
        const w = Math.max(36, Number(activeSheet?.colWidths?.[colToLetter(c)]) || 96);
        colWidths.push(w);
        colOffsetX.push(colOffsetX[c] + w);
    }

    const rowOffsetY = [24]; // 24px col header row
    const rowHeights = [24];
    for (let r = 1; r <= totalRowsToShow; r++) {
        const h = Math.max(18, Number(activeSheet?.rowHeights?.[r]) || 26);
        rowHeights[r] = h;
        rowOffsetY[r] = rowOffsetY[r - 1] + h;
    }

    const printX1 = colOffsetX[usedBounds.minC];
    const printX2 = colOffsetX[usedBounds.maxC + 1] ?? colOffsetX[colOffsetX.length - 1];
    const printY1 = rowOffsetY[usedBounds.minR - 1] ?? 24;
    const printY2 = rowOffsetY[usedBounds.maxR] ?? rowOffsetY[rowOffsetY.length - 1];

    const colBreakLines = [
        ...autoColBreaks.filter((cIdx) => !manualColBreaks.includes(cIdx)).map((cIdx) => ({ colIdx: cIdx, manual: false })),
        ...manualColBreaks.map((cIdx) => ({ colIdx: cIdx, manual: true }))
    ];
    const rowBreakLines = [
        ...autoRowBreaks.filter((rNum) => !manualRowBreaks.includes(rNum)).map((rNum) => ({ rowNum: rNum, manual: false })),
        ...manualRowBreaks.map((rNum) => ({ rowNum: rNum, manual: true }))
    ];

    const snapColFromX = (relX, minCol = 0, maxCol = totalColsToShow + 1) => {
        let best = minCol;
        let bestDiff = Infinity;
        for (let c = minCol; c <= maxCol; c++) {
            const d = Math.abs((colOffsetX[c] || 0) - relX);
            if (d < bestDiff) {
                bestDiff = d;
                best = c;
            }
        }
        return best;
    };

    const snapRowFromY = (relY, minRow = 1, maxRow = totalRowsToShow + 1) => {
        let best = minRow;
        let bestDiff = Infinity;
        for (let r = minRow; r <= maxRow; r++) {
            const d = Math.abs((rowOffsetY[r - 1] || 24) - relY);
            if (d < bestDiff) {
                bestDiff = d;
                best = r;
            }
        }
        return best;
    };

    const startDragColBreak = (origColIdx) => (e) => {
        if (!canEdit || !onUpdatePageBreaks) return;
        e.preventDefault();
        e.stopPropagation();
        try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
        const startX = e.clientX;
        const baseX = colOffsetX[origColIdx] || printX1;
        let currentTarget = origColIdx;
        setDragPreview({ kind: 'col', targetIdx: currentTarget });

        const onMove = (mv) => {
            const nextX = baseX + (mv.clientX - startX) / scale;
            currentTarget = snapColFromX(nextX, usedBounds.minC + 1, usedBounds.maxC + 1);
            setDragPreview({ kind: 'col', targetIdx: currentTarget });
            setDragNotice(
                currentTarget > usedBounds.maxC
                    ? 'Release outside to remove break'
                    : `Column Page Break before ${colToLetter(currentTarget)}`
            );
        };
        const finishDrag = () => {
            setDragNotice(null);
            setDragPreview(null);
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', finishDrag);
            window.removeEventListener('pointercancel', finishDrag);

            const nextCols = manualColBreaks.filter((c) => c !== origColIdx);
            if (currentTarget > usedBounds.minC && currentTarget <= usedBounds.maxC) {
                nextCols.push(currentTarget);
            }
            onUpdatePageBreaks({
                rows: manualRowBreaks,
                cols: Array.from(new Set(nextCols)).sort((a, b) => a - b)
            });
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', finishDrag);
        window.addEventListener('pointercancel', finishDrag);
    };

    const startDragRowBreak = (origRowNum) => (e) => {
        if (!canEdit || !onUpdatePageBreaks) return;
        e.preventDefault();
        e.stopPropagation();
        try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
        const startY = e.clientY;
        const baseY = rowOffsetY[origRowNum - 1] || printY1;
        let currentTarget = origRowNum;
        setDragPreview({ kind: 'row', targetIdx: currentTarget });

        const onMove = (mv) => {
            const nextY = baseY + (mv.clientY - startY) / scale;
            currentTarget = snapRowFromY(nextY, usedBounds.minR + 1, usedBounds.maxR + 1);
            setDragPreview({ kind: 'row', targetIdx: currentTarget });
            setDragNotice(
                currentTarget > usedBounds.maxR
                    ? 'Release outside to remove break'
                    : `Row Page Break before Row ${currentTarget}`
            );
        };
        const finishDrag = () => {
            setDragNotice(null);
            setDragPreview(null);
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', finishDrag);
            window.removeEventListener('pointercancel', finishDrag);

            const nextRows = manualRowBreaks.filter((r) => r !== origRowNum);
            if (currentTarget > usedBounds.minR && currentTarget <= usedBounds.maxR) {
                nextRows.push(currentTarget);
            }
            onUpdatePageBreaks({
                rows: Array.from(new Set(nextRows)).sort((a, b) => a - b),
                cols: manualColBreaks
            });
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', finishDrag);
        window.addEventListener('pointercancel', finishDrag);
    };

    const startDragPrintAreaEdge = (edge) => (e) => {
        if (!canEdit || !onUpdatePrintSettings) return;
        e.preventDefault();
        e.stopPropagation();
        try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
        const startX = e.clientX;
        const startY = e.clientY;
        const orig = { ...usedBounds };
        let nextBounds = { ...orig };

        const onMove = (mv) => {
            if (edge === 'right') {
                const c = snapColFromX(printX2 + (mv.clientX - startX) / scale, orig.minC + 1, totalColsToShow + 1);
                nextBounds.maxC = Math.max(orig.minC, Math.min(totalColsToShow, c - 1));
                setDragPreview({ kind: 'area-right', targetIdx: nextBounds.maxC + 1 });
            } else if (edge === 'left') {
                const c = snapColFromX(printX1 + (mv.clientX - startX) / scale, 0, orig.maxC);
                nextBounds.minC = Math.max(0, Math.min(orig.maxC, c));
                setDragPreview({ kind: 'area-left', targetIdx: nextBounds.minC });
            } else if (edge === 'bottom') {
                const r = snapRowFromY(printY2 + (mv.clientY - startY) / scale, orig.minR + 1, totalRowsToShow + 1);
                nextBounds.maxR = Math.max(orig.minR, Math.min(totalRowsToShow, r - 1));
                setDragPreview({ kind: 'area-bottom', targetIdx: nextBounds.maxR + 1 });
            } else if (edge === 'top') {
                const r = snapRowFromY(printY1 + (mv.clientY - startY) / scale, 1, orig.maxR);
                nextBounds.minR = Math.max(1, Math.min(orig.maxR, r));
                setDragPreview({ kind: 'area-top', targetIdx: nextBounds.minR });
            }
            setDragNotice(`Print Area: ${colToLetter(nextBounds.minC)}${nextBounds.minR}:${colToLetter(nextBounds.maxC)}${nextBounds.maxR}`);
        };
        const finishDrag = () => {
            setDragNotice(null);
            setDragPreview(null);
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', finishDrag);
            window.removeEventListener('pointercancel', finishDrag);
            onUpdatePrintSettings({
                printArea: `${colToLetter(nextBounds.minC)}${nextBounds.minR}:${colToLetter(nextBounds.maxC)}${nextBounds.maxR}`,
                scope: 'active'
            });
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', finishDrag);
        window.addEventListener('pointercancel', finishDrag);
    };

    const handleInsertBreakAtSelection = () => {
        if (!canEdit) return;
        const coord = parseCellCoord(selectedCell);
        if (!coord) return;
        const nextCols = [...manualColBreaks];
        const nextRows = [...manualRowBreaks];
        let added = false;
        if (coord.col > usedBounds.minC && coord.col <= usedBounds.maxC) {
            if (!nextCols.includes(coord.col)) {
                nextCols.push(coord.col);
                added = true;
            }
        }
        if (coord.row > usedBounds.minR && coord.row <= usedBounds.maxR) {
            if (!nextRows.includes(coord.row)) {
                nextRows.push(coord.row);
                added = true;
            }
        }
        if (!added) {
            toast('Select a cell below Row 1 or right of Col A to split there');
            return;
        }
        onUpdatePageBreaks?.({
            cols: Array.from(new Set(nextCols)).sort((a, b) => a - b),
            rows: Array.from(new Set(nextRows)).sort((a, b) => a - b)
        });
    };

    const handleSetPrintArea = () => {
        if (selectionRange?.start && selectionRange?.end) {
            onUpdatePrintSettings?.({
                printArea: `${selectionRange.start}:${selectionRange.end}`,
                scope: 'active'
            });
        } else if (selectedCell) {
            onUpdatePrintSettings?.({ printArea: selectedCell, scope: 'active' });
        }
    };

    return (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {/* Page Break Preview Top Action Bar */}
            <div className={`px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-700'
            }`}>
                <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-1 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 font-bold text-[11px] flex items-center gap-1.5">
                        <Grid size={13} />
                        Page Break Preview ({pages.length} {pages.length === 1 ? 'Page' : 'Pages'} • {Math.round(pagination.effectiveScale * 100)}%)
                    </span>

                    {canEdit && (
                        <>
                            <button
                                type="button"
                                onClick={handleInsertBreakAtSelection}
                                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${
                                    isDark ? 'bg-slate-950 border-slate-700 hover:border-sky-500' : 'bg-slate-50 border-slate-300 hover:border-sky-500'
                                }`}
                                title={`Insert break above/left of ${selectedCell}`}
                            >
                                <Plus size={12} className="text-sky-500" /> Insert Page Break
                            </button>
                            <button
                                type="button"
                                onClick={() => onUpdatePageBreaks?.({ rows: [], cols: [] })}
                                disabled={manualColBreaks.length === 0 && manualRowBreaks.length === 0}
                                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 disabled:opacity-40 ${
                                    isDark ? 'bg-slate-950 border-slate-700 hover:border-amber-500' : 'bg-slate-50 border-slate-300 hover:border-amber-500'
                                }`}
                            >
                                <RotateCcw size={12} /> Reset All Breaks
                            </button>
                            <button
                                type="button"
                                onClick={handleSetPrintArea}
                                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${
                                    isDark ? 'bg-slate-950 border-slate-700 hover:border-emerald-500' : 'bg-slate-50 border-slate-300 hover:border-emerald-500'
                                }`}
                            >
                                <Crop size={12} className="text-emerald-500" /> Set Print Area
                            </button>
                            {printSettings?.printArea && (
                                <button
                                    type="button"
                                    onClick={() => onUpdatePrintSettings?.({ printArea: '' })}
                                    className="px-2 py-1 rounded-lg border border-rose-300 text-rose-600 text-[11px] font-semibold flex items-center gap-1"
                                >
                                    <Trash2 size={11} /> Clear Area ({printSettings.printArea})
                                </button>
                            )}
                        </>
                    )}

                    <select
                        value={(!printSettings?.scaleExplicit && printSettings?.scaleMode === 'fitCols') ? 'actual' : (printSettings?.scaleMode || 'actual')}
                        onChange={(e) => onUpdatePrintSettings?.({
                            scaleMode: e.target.value,
                            scaleExplicit: true
                        })}
                        title="Sheet print scale"
                        className={`px-2 py-1 rounded-lg border text-[11px] font-medium ${
                            isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-300'
                        }`}
                    >
                        <option value="actual">Scale: 100% (Normal)</option>
                        <option value="fitCols">Fit All Columns</option>
                        <option value="fitRows">Fit All Rows</option>
                        <option value="fitPage">Fit Sheet on 1 Page</option>
                    </select>

                    {pagination.effectiveScale < 0.99 && (
                        <button
                            type="button"
                            onClick={() => onUpdatePrintSettings?.({ scaleMode: 'actual', scaleExplicit: true })}
                            className="px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-600 dark:text-amber-300 text-[11px] font-semibold"
                        >
                            Reset 100%
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => onUpdatePrintSettings?.({
                            pageOrder: printSettings?.pageOrder === 'overThenDown' ? 'downThenOver' : 'overThenDown'
                        })}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${
                            isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-300'
                        }`}
                    >
                        <ArrowDownUp size={12} />
                        {printSettings?.pageOrder === 'overThenDown' ? 'Over, then down' : 'Down, then over'}
                    </button>
                </div>

                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => onOpenPrintPreview?.()}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1"
                    >
                        <Printer size={12} /> Print / Margins Preview
                    </button>
                    <button
                        type="button"
                        onClick={onExitToNormal}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${
                            isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
                        }`}
                    >
                        <X size={12} /> Normal View
                    </button>
                </div>
            </div>

            {dragNotice && (
                <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[120] px-3.5 py-1 rounded-full bg-sky-900 text-white text-xs font-bold shadow-lg border border-sky-400">
                    {dragNotice}
                </div>
            )}

            {/* Overview Grid With Shaded Non-Print Area & Blue Page Break Handles */}
            <div className={`flex-1 overflow-auto p-6 ${isDark ? 'bg-slate-950' : 'bg-slate-200'}`}>
                <div
                    style={{
                        width: `${colOffsetX[totalColsToShow + 1] * scale}px`,
                        height: `${rowOffsetY[totalRowsToShow] * scale}px`
                    }}
                    className="relative shrink-0"
                >
                    <div
                        style={{
                            transform: `scale(${scale})`,
                            transformOrigin: 'top left',
                            width: `${colOffsetX[totalColsToShow + 1]}px`,
                            height: `${rowOffsetY[totalRowsToShow]}px`
                        }}
                        className="relative bg-white text-slate-900 shadow-2xl border border-slate-300 select-none"
                    >
                        <table
                            style={{ width: `${colOffsetX[totalColsToShow + 1]}px` }}
                            className="border-collapse table-fixed text-[12px]"
                        >
                            <colgroup>
                                <col style={{ width: '36px' }} />
                                {colWidths.map((w, cIdx) => (
                                    <col key={`pbc_col_${cIdx}`} style={{ width: `${w}px` }} />
                                ))}
                            </colgroup>
                            <thead>
                                <tr className="h-[24px] bg-slate-100 text-slate-600">
                                    <th className="w-[36px] border border-slate-300 text-[10px]">#</th>
                                    {Array.from({ length: totalColsToShow + 1 }, (_, cIdx) => (
                                        <th
                                            key={`pbc_${cIdx}`}
                                            className="border border-slate-300 font-semibold text-[10px]"
                                        >
                                            {colToLetter(cIdx)}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {Array.from({ length: totalRowsToShow }, (_, idx) => {
                                    const rNum = idx + 1;
                                    return (
                                        <tr key={`pbr_${rNum}`} style={{ height: `${rowHeights[rNum]}px` }}>
                                            <td className="border border-slate-300 bg-slate-100 text-center text-[10px] font-semibold text-slate-600">
                                                {rNum}
                                            </td>
                                            {Array.from({ length: totalColsToShow + 1 }, (__, cIdx) => {
                                                const coord = `${colToLetter(cIdx)}${rNum}`;
                                                const cell = activeSheet?.cells?.[coord];
                                                if (cell?.isMergedChild) return null;
                                                const inPrint = cIdx >= usedBounds.minC && cIdx <= usedBounds.maxC && rNum >= usedBounds.minR && rNum <= usedBounds.maxR;
                                                const isSel = selectedCell === coord;

                                                return (
                                                    <td
                                                        key={coord}
                                                        colSpan={cell?.colSpan > 1 ? cell.colSpan : undefined}
                                                        rowSpan={cell?.rowSpan > 1 ? cell.rowSpan : undefined}
                                                        onClick={() => onSelectCell?.(coord)}
                                                        style={{
                                                            backgroundColor: inPrint ? (cell?.bg || '#ffffff') : '#e2e8f0',
                                                            color: inPrint ? (cell?.color || '#0f172a') : '#64748b',
                                                            fontWeight: cell?.bold ? 700 : 400
                                                        }}
                                                        className={`border border-slate-200 px-1.5 truncate cursor-pointer ${
                                                            !inPrint ? 'opacity-60' : ''
                                                        } ${isSel ? 'outline outline-2 outline-emerald-600 z-10' : ''}`}
                                                    >
                                                        {formatCellDisplayValue(cell)}
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>

                        {/* Outer Print Area Blue Boundary + Draggable Edges */}
                        <div
                            style={{
                                left: `${printX1}px`,
                                top: `${printY1}px`,
                                width: `${Math.max(40, printX2 - printX1)}px`,
                                height: `${Math.max(24, printY2 - printY1)}px`
                            }}
                            className="absolute border-2 border-blue-700 pointer-events-none z-10"
                        />
                        {canEdit && (
                            <>
                                <div
                                    onPointerDown={startDragPrintAreaEdge('left')}
                                    style={{ left: `${printX1}px`, top: `${printY1}px`, height: `${Math.max(24, printY2 - printY1)}px`, touchAction: 'none' }}
                                    title="Drag left Print Area border"
                                    className="absolute -translate-x-1/2 w-5 cursor-ew-resize z-20 flex justify-center group"
                                >
                                    <div className="h-full border-l-2 border-blue-700 group-hover:border-blue-500" />
                                </div>
                                <div
                                    onPointerDown={startDragPrintAreaEdge('right')}
                                    style={{ left: `${printX2}px`, top: `${printY1}px`, height: `${Math.max(24, printY2 - printY1)}px`, touchAction: 'none' }}
                                    title="Drag right Print Area border to include/exclude columns"
                                    className="absolute -translate-x-1/2 w-5 cursor-ew-resize z-20 flex justify-center group"
                                >
                                    <div className="h-full border-l-2 border-blue-700 group-hover:border-blue-500" />
                                    <div className="absolute top-1/2 -translate-y-1/2 w-2.5 h-6 rounded-sm bg-blue-700 border border-white shadow-xs" />
                                </div>
                                <div
                                    onPointerDown={startDragPrintAreaEdge('top')}
                                    style={{ top: `${printY1}px`, left: `${printX1}px`, width: `${Math.max(40, printX2 - printX1)}px`, touchAction: 'none' }}
                                    title="Drag top Print Area border"
                                    className="absolute -translate-y-1/2 h-5 cursor-ns-resize z-20 flex items-center"
                                >
                                    <div className="w-full border-t-2 border-blue-700" />
                                </div>
                                <div
                                    onPointerDown={startDragPrintAreaEdge('bottom')}
                                    style={{ top: `${printY2}px`, left: `${printX1}px`, width: `${Math.max(40, printX2 - printX1)}px`, touchAction: 'none' }}
                                    title="Drag bottom Print Area border to include/exclude rows"
                                    className="absolute -translate-y-1/2 h-5 cursor-ns-resize z-20 flex items-center justify-center"
                                >
                                    <div className="w-full border-t-2 border-blue-700" />
                                    <div className="w-6 h-2.5 rounded-sm bg-blue-700 border border-white shadow-xs" />
                                </div>
                            </>
                        )}

                        {/* Prominent MS Excel Page 1, Page 2... Watermarks per Paginated Tile */}
                        {pages.map((p) => {
                            const x1 = colOffsetX[p.colStart] ?? printX1;
                            const x2 = colOffsetX[p.colEnd + 1] ?? printX2;
                            const y1 = rowOffsetY[p.rowStart - 1] ?? printY1;
                            const y2 = rowOffsetY[p.rowEnd] ?? printY2;
                            const boxW = Math.max(60, x2 - x1);
                            const boxH = Math.max(36, y2 - y1);
                            return (
                                <div
                                    key={`wm_${p.pageNumber}`}
                                    style={{
                                        left: `${x1}px`,
                                        top: `${y1}px`,
                                        width: `${boxW}px`,
                                        height: `${boxH}px`
                                    }}
                                    className="absolute pointer-events-none z-10 overflow-hidden flex items-center justify-center"
                                >
                                    <span className={`text-sky-700/35 font-black tracking-tight select-none ${
                                        boxH < 85 ? 'text-xl sm:text-2xl' : 'text-3xl sm:text-4xl'
                                    }`}>
                                        Page {p.pageNumber}
                                    </span>
                                </div>
                            );
                        })}

                        {/* Draggable Vertical Column Page Breaks */}
                        {colBreakLines.map(({ colIdx, manual }) => {
                            const x = colOffsetX[colIdx];
                            if (x === undefined) return null;
                            return (
                                <div
                                    key={`cb_${colIdx}_${manual ? 'm' : 'a'}`}
                                    onPointerDown={startDragColBreak(colIdx)}
                                    onDoubleClick={(e) => {
                                        e.stopPropagation();
                                        if (manual && canEdit && onUpdatePageBreaks) {
                                            onUpdatePageBreaks({
                                                rows: manualRowBreaks,
                                                cols: manualColBreaks.filter((c) => c !== colIdx)
                                            });
                                        }
                                    }}
                                    style={{
                                        left: `${x}px`,
                                        top: `${printY1}px`,
                                        height: `${Math.max(40, printY2 - printY1)}px`,
                                        touchAction: 'none'
                                    }}
                                    title={`${manual ? 'Manual (double-click to remove)' : 'Auto'} column break before ${colToLetter(colIdx)} (drag left/right)`}
                                    className="absolute -translate-x-1/2 w-6 cursor-col-resize z-20 flex justify-center group"
                                >
                                    <div className={`h-full ${
                                        manual
                                            ? 'border-l-2 border-blue-700'
                                            : 'border-l-2 border-dashed border-sky-600'
                                    } group-hover:border-indigo-500 group-hover:border-l-[3px]`} />
                                    <span className="absolute -top-5 px-1.5 py-0.5 rounded bg-blue-700 text-white text-[9px] font-bold opacity-0 group-hover:opacity-100 whitespace-nowrap shadow-xs transition-opacity pointer-events-none">
                                        <Scissors size={9} className="inline mr-0.5" />
                                        {colToLetter(colIdx)}
                                    </span>
                                </div>
                            );
                        })}

                        {/* Draggable Horizontal Row Page Breaks */}
                        {rowBreakLines.map(({ rowNum, manual }) => {
                            const y = rowOffsetY[rowNum - 1];
                            if (y === undefined) return null;
                            return (
                                <div
                                    key={`rb_${rowNum}_${manual ? 'm' : 'a'}`}
                                    onPointerDown={startDragRowBreak(rowNum)}
                                    onDoubleClick={(e) => {
                                        e.stopPropagation();
                                        if (manual && canEdit && onUpdatePageBreaks) {
                                            onUpdatePageBreaks({
                                                rows: manualRowBreaks.filter((r) => r !== rowNum),
                                                cols: manualColBreaks
                                            });
                                        }
                                    }}
                                    style={{
                                        top: `${y}px`,
                                        left: `${printX1}px`,
                                        width: `${Math.max(40, printX2 - printX1)}px`,
                                        touchAction: 'none'
                                    }}
                                    title={`${manual ? 'Manual (double-click to remove)' : 'Auto'} row break before Row ${rowNum} (drag up/down)`}
                                    className="absolute -translate-y-1/2 h-6 cursor-row-resize z-20 flex items-center group"
                                >
                                    <div className={`w-full ${
                                        manual
                                            ? 'border-t-2 border-blue-700'
                                            : 'border-t-2 border-dashed border-sky-600'
                                    } group-hover:border-indigo-500 group-hover:border-t-[3px]`} />
                                    <span className="absolute -left-1 px-1.5 py-0.5 rounded bg-blue-700 text-white text-[9px] font-bold opacity-0 group-hover:opacity-100 whitespace-nowrap shadow-xs transition-opacity pointer-events-none">
                                        <Scissors size={9} className="inline mr-0.5" />
                                        Row {rowNum}
                                    </span>
                                </div>
                            );
                        })}

                        {/* Live Drag Ghost Indicator Line */}
                        {dragPreview && (dragPreview.kind === 'col' || dragPreview.kind === 'area-left' || dragPreview.kind === 'area-right') && colOffsetX[dragPreview.targetIdx] !== undefined && (
                            <div
                                style={{
                                    left: `${colOffsetX[dragPreview.targetIdx]}px`,
                                    top: `${printY1}px`,
                                    height: `${Math.max(40, printY2 - printY1)}px`
                                }}
                                className="absolute -translate-x-1/2 border-l-[3px] border-indigo-500 pointer-events-none z-30 shadow-lg"
                            />
                        )}
                        {dragPreview && (dragPreview.kind === 'row' || dragPreview.kind === 'area-top' || dragPreview.kind === 'area-bottom') && rowOffsetY[dragPreview.targetIdx - 1] !== undefined && (
                            <div
                                style={{
                                    top: `${rowOffsetY[dragPreview.targetIdx - 1]}px`,
                                    left: `${printX1}px`,
                                    width: `${Math.max(40, printX2 - printX1)}px`
                                }}
                                className="absolute -translate-y-1/2 border-t-[3px] border-indigo-500 pointer-events-none z-30 shadow-lg"
                            />
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
