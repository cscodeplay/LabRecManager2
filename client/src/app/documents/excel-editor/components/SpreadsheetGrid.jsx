'use client';

import React, { useMemo, useRef, useState, useCallback, useEffect, useLayoutEffect } from 'react';
import { Filter, Plus, Sparkles } from 'lucide-react';
import GridCell from './GridCell';
import {
    colToLetter,
    normalizeHiddenIndices,
    parseCellCoord,
    REFERENCE_COLORS,
    getMatchingFormulaSuggestions,
    getActiveFormulaFunctionHelp
} from '../utils/sheetHelpers';

const HEADER_COL_W = 46;
const HEADER_ROW_H = 26;
const DEFAULT_COL_W = 112;
const BLANK_FILTER_TOKEN = '__LAB_BLANK__';

/**
 * Virtualized high-FPS spreadsheet grid with multi-row/column sticky Freeze Panes,
 * unified perimeter selection & enlarged fill handle with live preview, marching-ants
 * copy/cut outlines, unique-color animated formula argument boxes, and cell-anchored
 * formula autocomplete + syntax cards.
 */
export default function SpreadsheetGrid({
    containerRef,
    isDark,
    canEdit,
    activeSheet,
    rowCount,
    colCount,
    freezeRows = 0,
    freezeCols = 0,
    densityMode = 'comfortable',
    zoomLevel = 100,
    showGridlines = true,
    highlightFormulas = false,
    autoFilterActive = false,
    colFilters = {},
    hiddenRows = [],
    hiddenCols = [],
    selectedCell,
    selectionRange,
    editingCell,
    liveEditValue,
    editCaretPos = 0,
    isFormulaBarFocused = false,
    inlineSugIdx = 0,
    clipboardRange = null,
    fillPreviewRange = null,
    fillPreviewMap = {},
    fillDragLastVal = '',
    findMatches = [],
    activeMatchIdx = 0,
    highlightedRefs = [],
    remoteCursorsMap = {},
    editingLocksMap = {},
    commentCountsMap = {},
    condRules = [],
    colWidths = {},
    rowHeights = {},
    validationRules = {},
    cellInputRef,
    // Handlers
    onMouseDownCell,
    onMouseEnterCell,
    onDoubleClickCell,
    onContextMenuCell,
    onEditDraftChange,
    onEditCaretChange,
    onInlineInputKeyDown,
    onSelectInlineSuggestion,
    onStartFillDrag,
    onDoubleClickFillHandle,
    onToggleCheckbox,
    onOpenValidationDropdown,
    onStartColResize,
    onStartRowResize,
    onAutoFitCol,
    onAutoFitRow,
    onColHeaderClick,
    onRowHeaderClick,
    onColHeaderMouseDown,
    onColHeaderMouseEnter,
    onColHeaderContextMenu,
    onRowHeaderMouseDown,
    onRowHeaderMouseEnter,
    onRowHeaderContextMenu,
    onSelectAllGrid,
    onAppendColumns,
    onAppendRows,
    onApplyColFilter,
    onClearColFilter,
    onSortColByIdx,
    evaluateCondStyle,
    childrenOverlay = null,
    showPageBreaksOverlay = false,
    pageBreakLines = null
}) {
    const baseRowH = densityMode === 'compact' ? 22 : 28;
    const [scrollTop, setScrollTop] = useState(0);
    const [scrollLeft, setScrollLeft] = useState(0);
    const [viewportSize, setViewportSize] = useState({ width: 1200, height: 680 });
    const viewportAutoScale = viewportSize.width >= 2400 ? 1.25 : viewportSize.width >= 1800 ? 1.12 : 1;
    const scale = Math.max(0.5, Math.min(2.5, (Number(zoomLevel) / 100) * viewportAutoScale));
    const [openFilterCol, setOpenFilterCol] = useState(null);
    const [filterSearch, setFilterSearch] = useState('');
    const gridWrapperRef = useRef(null);
    const rafRef = useRef(null);

    useEffect(() => {
        const el = containerRef?.current;
        if (!el || typeof ResizeObserver === 'undefined') return undefined;
        const update = () => {
            setViewportSize({
                width: el.clientWidth || 1200,
                height: el.clientHeight || 680
            });
        };
        update();
        const obs = new ResizeObserver(update);
        obs.observe(el);
        return () => obs.disconnect();
    }, [containerRef]);

    const handleScroll = useCallback((e) => {
        const el = e.currentTarget;
        if (gridWrapperRef.current) {
            gridWrapperRef.current.style.setProperty('--lab-scroll-x', `${el.scrollLeft / scale}px`);
            gridWrapperRef.current.style.setProperty('--lab-scroll-y', `${el.scrollTop / scale}px`);
        }
        if (rafRef.current) return;
        rafRef.current = requestAnimationFrame(() => {
            rafRef.current = null;
            setScrollTop(el.scrollTop);
            setScrollLeft(el.scrollLeft);
        });
    }, [scale]);

    useEffect(() => {
        const el = containerRef?.current;
        if (el && gridWrapperRef.current) {
            gridWrapperRef.current.style.setProperty('--lab-scroll-x', `${el.scrollLeft / scale}px`);
            gridWrapperRef.current.style.setProperty('--lab-scroll-y', `${el.scrollTop / scale}px`);
        }
    }, [containerRef, scale]);

    useEffect(() => () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
    }, []);

    const hiddenRowSet = useMemo(() => new Set(normalizeHiddenIndices(hiddenRows)), [hiddenRows]);
    const hiddenColSet = useMemo(() => new Set(normalizeHiddenIndices(hiddenCols)), [hiddenCols]);

    const visibleRowNumbers = useMemo(() => {
        const cells = activeSheet?.cells || {};
        const filterEntries = Object.entries(colFilters || {}).filter(([, allowed]) => Array.isArray(allowed));
        const list = [];
        for (let r = 1; r <= rowCount; r++) {
            if (hiddenRowSet.has(r)) continue;
            if (r > 1 && filterEntries.length > 0) {
                let passes = true;
                for (const [colIdxStr, allowedVals] of filterEntries) {
                    const colL = colToLetter(Number(colIdxStr));
                    const raw = cells[`${colL}${r}`]?.val ?? '';
                    const str = raw === '' || raw === null || raw === undefined ? BLANK_FILTER_TOKEN : String(raw);
                    if (!allowedVals.includes(str)) {
                        passes = false;
                        break;
                    }
                }
                if (!passes) continue;
            }
            list.push(r);
        }
        return list;
    }, [rowCount, hiddenRowSet, colFilters, activeSheet?.cells]);

    const visibleColIndices = useMemo(() => {
        const list = [];
        for (let c = 0; c < colCount; c++) {
            if (!hiddenColSet.has(c)) list.push(c);
        }
        return list;
    }, [colCount, hiddenColSet]);

    const getColWidth = useCallback((cIdx) => {
        return Number(colWidths[colToLetter(cIdx)]) || DEFAULT_COL_W;
    }, [colWidths]);

    const getRowHeight = useCallback((rNum) => {
        return Number(rowHeights[rNum]) || baseRowH;
    }, [rowHeights, baseRowH]);

    const frozenColOffsets = useMemo(() => {
        const map = {};
        let left = HEADER_COL_W;
        for (let i = 0; i < visibleColIndices.length; i++) {
            const c = visibleColIndices[i];
            if (c < freezeCols) {
                map[c] = left;
                left += getColWidth(c);
            } else break;
        }
        return map;
    }, [visibleColIndices, freezeCols, getColWidth]);

    const frozenRowOffsets = useMemo(() => {
        const map = {};
        let top = HEADER_ROW_H;
        for (let i = 0; i < visibleRowNumbers.length; i++) {
            const r = visibleRowNumbers[i];
            if (r <= freezeRows) {
                map[r] = top;
                top += getRowHeight(r);
            } else break;
        }
        return map;
    }, [visibleRowNumbers, freezeRows, getRowHeight]);

    // Cumulative visual geometry maps for overlay alignment and instant scroll-into-view
    const { colGeomMap, frozenHeaderW } = useMemo(() => {
        const map = {};
        let x = HEADER_COL_W;
        let fW = HEADER_COL_W;
        for (let i = 0; i < visibleColIndices.length; i++) {
            const c = visibleColIndices[i];
            const w = getColWidth(c);
            map[c] = { left: x, width: w };
            x += w;
            if (c < freezeCols) fW += w;
        }
        return { colGeomMap: map, frozenHeaderW: fW };
    }, [visibleColIndices, getColWidth, freezeCols]);

    const { rowGeomMap, frozenHeaderH } = useMemo(() => {
        const map = {};
        let y = HEADER_ROW_H;
        let fH = HEADER_ROW_H;
        for (let i = 0; i < visibleRowNumbers.length; i++) {
            const r = visibleRowNumbers[i];
            const h = getRowHeight(r);
            map[r] = { top: y, height: h };
            y += h;
            if (r <= freezeRows) fH += h;
        }
        return { rowGeomMap: map, frozenHeaderH: fH };
    }, [visibleRowNumbers, getRowHeight, freezeRows]);

    const getRangePixelRect = useCallback((minC, maxC, minR, maxR) => {
        let firstC = -1;
        let lastC = -1;
        for (let c = minC; c <= maxC; c++) {
            if (colGeomMap[c]) {
                if (firstC === -1) firstC = c;
                lastC = c;
            }
        }
        let firstR = -1;
        let lastR = -1;
        for (let r = minR; r <= maxR; r++) {
            if (rowGeomMap[r]) {
                if (firstR === -1) firstR = r;
                lastR = r;
            }
        }
        if (firstC === -1 || firstR === -1) return null;

        const cStart = colGeomMap[firstC];
        const cEnd = colGeomMap[lastC];
        const rStart = rowGeomMap[firstR];
        const rEnd = rowGeomMap[lastR];

        const leftFrozen = frozenColOffsets[firstC] !== undefined;
        const rightFrozen = frozenColOffsets[lastC] !== undefined;
        const topFrozen = frozenRowOffsets[firstR] !== undefined;
        const bottomFrozen = frozenRowOffsets[lastR] !== undefined;

        const frozenLeftVal = leftFrozen ? frozenColOffsets[firstC] : cStart.left;
        const frozenRightVal = rightFrozen ? frozenColOffsets[lastC] + cEnd.width : cEnd.left + cEnd.width;
        const frozenTopVal = topFrozen ? frozenRowOffsets[firstR] : rStart.top;
        const frozenBottomVal = bottomFrozen ? frozenRowOffsets[lastR] + rEnd.height : rEnd.top + rEnd.height;

        const leftCss = leftFrozen ? `calc(${frozenLeftVal}px + var(--lab-scroll-x, 0px))` : `${cStart.left}px`;
        const topCss = topFrozen ? `calc(${frozenTopVal}px + var(--lab-scroll-y, 0px))` : `${rStart.top}px`;

        const widthCss = leftFrozen === rightFrozen
            ? `${Math.max(4, frozenRightVal - frozenLeftVal)}px`
            : `max(4px, calc(${cEnd.left + cEnd.width}px - (${frozenLeftVal}px + var(--lab-scroll-x, 0px))))`;

        const heightCss = topFrozen === bottomFrozen
            ? `${Math.max(4, frozenBottomVal - frozenTopVal)}px`
            : `max(4px, calc(${rEnd.top + rEnd.height}px - (${frozenTopVal}px + var(--lab-scroll-y, 0px))))`;

        const numericLeft = leftFrozen ? frozenLeftVal + scrollLeft / scale : cStart.left;
        const numericRight = rightFrozen ? frozenRightVal + scrollLeft / scale : cEnd.left + cEnd.width;
        const numericTop = topFrozen ? frozenTopVal + scrollTop / scale : rStart.top;
        const numericBottom = bottomFrozen ? frozenBottomVal + scrollTop / scale : rEnd.top + rEnd.height;

        const layerZIndex = (topFrozen && leftFrozen)
            ? 27
            : (topFrozen || leftFrozen)
                ? 22
                : 15;

        const handleZIndex = (bottomFrozen || rightFrozen) ? 28 : 18;

        return {
            left: numericLeft,
            top: numericTop,
            width: Math.max(4, numericRight - numericLeft),
            height: Math.max(4, numericBottom - numericTop),
            leftCss,
            topCss,
            widthCss,
            heightCss,
            layerZIndex,
            handleZIndex
        };
    }, [colGeomMap, rowGeomMap, frozenColOffsets, frozenRowOffsets, scrollLeft, scrollTop, scale]);

    // Auto-scroll selectedCell smoothly into view on keyboard navigation
    useEffect(() => {
        if (!selectedCell) return;
        const el = containerRef?.current;
        if (!el) return;
        const parsed = parseCellCoord(selectedCell);
        if (!parsed) return;
        const cGeom = colGeomMap[parsed.col];
        const rGeom = rowGeomMap[parsed.row];
        if (!cGeom || !rGeom) return;

        if (parsed.col >= freezeCols) {
            const leftPx = cGeom.left * scale;
            const rightPx = (cGeom.left + cGeom.width) * scale;
            const minVisibleX = el.scrollLeft + frozenHeaderW * scale;
            const maxVisibleX = el.scrollLeft + el.clientWidth;
            if (leftPx < minVisibleX) {
                el.scrollLeft = Math.max(0, leftPx - frozenHeaderW * scale);
            } else if (rightPx > maxVisibleX) {
                el.scrollLeft = Math.max(0, rightPx - el.clientWidth + 12);
            }
        }

        if (parsed.row > freezeRows) {
            const topPx = rGeom.top * scale;
            const bottomPx = (rGeom.top + rGeom.height) * scale;
            const minVisibleY = el.scrollTop + frozenHeaderH * scale;
            const maxVisibleY = el.scrollTop + el.clientHeight;
            if (topPx < minVisibleY) {
                el.scrollTop = Math.max(0, topPx - frozenHeaderH * scale);
            } else if (bottomPx > maxVisibleY) {
                el.scrollTop = Math.max(0, bottomPx - el.clientHeight + 12);
            }
        }
    }, [selectedCell, containerRef, colGeomMap, rowGeomMap, freezeCols, freezeRows, frozenHeaderW, frozenHeaderH, scale]);

    // Vertical viewport window over visibleRowNumbers
    const {
        frozenRowsSlice,
        renderBodyRows,
        topSpacerHeight,
        bottomSpacerHeight
    } = useMemo(() => {
        const frozen = [];
        const scrollables = [];
        for (const r of visibleRowNumbers) {
            if (r <= freezeRows) frozen.push(r);
            else scrollables.push(r);
        }

        const effectiveViewH = viewportSize.height / scale;
        const effectiveScrollT = scrollTop / scale;
        const bufferPx = 220;

        let acc = 0;
        let startIdx = 0;
        let topPad = 0;
        while (startIdx < scrollables.length) {
            const h = getRowHeight(scrollables[startIdx]);
            if (acc + h >= effectiveScrollT - bufferPx) break;
            acc += h;
            topPad = acc;
            startIdx++;
        }

        let endIdx = startIdx;
        while (endIdx < scrollables.length && acc < effectiveScrollT + effectiveViewH + bufferPx) {
            acc += getRowHeight(scrollables[endIdx]);
            endIdx++;
        }

        let bottomPad = 0;
        for (let i = endIdx; i < scrollables.length; i++) {
            bottomPad += getRowHeight(scrollables[i]);
        }

        return {
            frozenRowsSlice: frozen,
            renderBodyRows: scrollables.slice(startIdx, endIdx),
            topSpacerHeight: topPad,
            bottomSpacerHeight: bottomPad
        };
    }, [visibleRowNumbers, freezeRows, viewportSize.height, scale, scrollTop, getRowHeight]);

    // Horizontal viewport window when visibleColIndices > 32
    const {
        frozenColsSlice,
        renderScrollCols,
        leftSpacerWidth,
        rightSpacerWidth
    } = useMemo(() => {
        const frozen = [];
        const scrollables = [];
        for (const c of visibleColIndices) {
            if (c < freezeCols) frozen.push(c);
            else scrollables.push(c);
        }

        if (visibleColIndices.length <= 32) {
            return {
                frozenColsSlice: frozen,
                renderScrollCols: scrollables,
                leftSpacerWidth: 0,
                rightSpacerWidth: 0
            };
        }

        const effectiveViewW = viewportSize.width / scale;
        const effectiveScrollL = scrollLeft / scale;
        const bufferPx = 260;

        let acc = 0;
        let startIdx = 0;
        let leftPad = 0;
        while (startIdx < scrollables.length) {
            const w = getColWidth(scrollables[startIdx]);
            if (acc + w >= effectiveScrollL - bufferPx) break;
            acc += w;
            leftPad = acc;
            startIdx++;
        }

        let endIdx = startIdx;
        while (endIdx < scrollables.length && acc < effectiveScrollL + effectiveViewW + bufferPx) {
            acc += getColWidth(scrollables[endIdx]);
            endIdx++;
        }

        let rightPad = 0;
        for (let i = endIdx; i < scrollables.length; i++) {
            rightPad += getColWidth(scrollables[i]);
        }

        return {
            frozenColsSlice: frozen,
            renderScrollCols: scrollables.slice(startIdx, endIdx),
            leftSpacerWidth: leftPad,
            rightSpacerWidth: rightPad
        };
    }, [visibleColIndices, freezeCols, viewportSize.width, scale, scrollLeft, getColWidth]);

    const activeCols = useMemo(() => [...frozenColsSlice, ...renderScrollCols], [frozenColsSlice, renderScrollCols]);
    const activeRows = useMemo(() => [...frozenRowsSlice, ...renderBodyRows], [frozenRowsSlice, renderBodyRows]);

    const totalTableWidth = useMemo(() => {
        let sum = HEADER_COL_W + leftSpacerWidth + rightSpacerWidth + (canEdit ? 40 : 0);
        for (let i = 0; i < activeCols.length; i++) {
            sum += getColWidth(activeCols[i]);
        }
        return sum;
    }, [leftSpacerWidth, rightSpacerWidth, canEdit, activeCols, getColWidth]);

    const bodyColSpan = 1 + (leftSpacerWidth > 0 ? 1 : 0) + activeCols.length + (rightSpacerWidth > 0 ? 1 : 0) + (canEdit ? 1 : 0);

    const selBounds = useMemo(() => {
        if (!selectionRange?.start || !selectionRange?.end) return null;
        const a = parseCellCoord(selectionRange.start);
        const b = parseCellCoord(selectionRange.end);
        if (!a || !b) return null;
        return {
            minC: Math.min(a.col, b.col),
            maxC: Math.max(a.col, b.col),
            minR: Math.min(a.row, b.row),
            maxR: Math.max(a.row, b.row)
        };
    }, [selectionRange]);

    const hasMultiSelection = Boolean(selBounds && (selBounds.maxC > selBounds.minC || selBounds.maxR > selBounds.minR));
    const selectedParsed = useMemo(() => parseCellCoord(selectedCell), [selectedCell]);
    const matchSet = useMemo(() => new Set(findMatches || []), [findMatches]);
    const currentMatchCoord = findMatches?.[activeMatchIdx] || null;

    // Selection perimeter box (geometry baseline + exact DOM td measurement for wrapped/resized cells)
    const geomSelRect = useMemo(() => {
        if (selBounds) {
            return getRangePixelRect(selBounds.minC, selBounds.maxC, selBounds.minR, selBounds.maxR);
        }
        if (selectedParsed) {
            const anchorCell = activeSheet?.cells?.[selectedCell];
            const cSpan = Math.max(1, Number(anchorCell?.colSpan) || 1);
            const rSpan = Math.max(1, Number(anchorCell?.rowSpan) || 1);
            return getRangePixelRect(
                selectedParsed.col,
                selectedParsed.col + cSpan - 1,
                selectedParsed.row,
                selectedParsed.row + rSpan - 1
            );
        }
        return null;
    }, [selBounds, selectedParsed, activeSheet?.cells, selectedCell, getRangePixelRect]);

    const [domSelRect, setDomSelRect] = useState(null);

    useLayoutEffect(() => {
        const wrapper = gridWrapperRef.current;
        if (!wrapper || !geomSelRect) {
            setDomSelRect(null);
            return;
        }
        const minC = selBounds ? selBounds.minC : selectedParsed?.col;
        const maxC = selBounds ? selBounds.maxC : (selectedParsed ? selectedParsed.col + Math.max(1, Number(activeSheet?.cells?.[selectedCell]?.colSpan) || 1) - 1 : undefined);
        const minR = selBounds ? selBounds.minR : selectedParsed?.row;
        const maxR = selBounds ? selBounds.maxR : (selectedParsed ? selectedParsed.row + Math.max(1, Number(activeSheet?.cells?.[selectedCell]?.rowSpan) || 1) - 1 : undefined);
        if (minC === undefined || maxC === undefined || minR === undefined || maxR === undefined) {
            setDomSelRect(null);
            return;
        }
        // Keep CSS sticky-var rect for frozen panes so scroll pinning stays exact
        const touchesFrozen =
            frozenColOffsets[minC] !== undefined ||
            frozenColOffsets[maxC] !== undefined ||
            frozenRowOffsets[minR] !== undefined ||
            frozenRowOffsets[maxR] !== undefined;
        if (touchesFrozen) {
            setDomSelRect(null);
            return;
        }
        const startCoord = `${colToLetter(minC)}${minR}`;
        const endCoord = `${colToLetter(maxC)}${maxR}`;
        const startTd = wrapper.querySelector(`td[data-cell-coord="${startCoord}"]`);
        const endTd = startCoord === endCoord ? startTd : wrapper.querySelector(`td[data-cell-coord="${endCoord}"]`);
        if (!startTd || !endTd) {
            setDomSelRect(null);
            return;
        }
        const wRect = wrapper.getBoundingClientRect();
        const sRect = startTd.getBoundingClientRect();
        const eRect = endTd.getBoundingClientRect();
        const left = (sRect.left - wRect.left) / scale;
        const top = (sRect.top - wRect.top) / scale;
        const right = (eRect.right - wRect.left) / scale;
        const bottom = (eRect.bottom - wRect.top) / scale;
        setDomSelRect({
            ...geomSelRect,
            left,
            top,
            width: Math.max(4, right - left),
            height: Math.max(4, bottom - top),
            leftCss: `${left}px`,
            topCss: `${top}px`,
            widthCss: `${Math.max(4, right - left)}px`,
            heightCss: `${Math.max(4, bottom - top)}px`
        });
    }, [
        geomSelRect,
        selBounds,
        selectedParsed,
        selectedCell,
        activeSheet?.cells,
        colWidths,
        rowHeights,
        densityMode,
        scale,
        frozenColOffsets,
        frozenRowOffsets,
        viewportSize.width,
        viewportSize.height
    ]);

    const selRect = domSelRect || geomSelRect;

    // Copy / Cut animated marching-ants rectangle
    const clipboardRect = useMemo(() => {
        if (!clipboardRange) return null;
        const curName = String(activeSheet?.name || '').trim().toLowerCase();
        if (clipboardRange.sheetName && String(clipboardRange.sheetName).trim().toLowerCase() !== curName) {
            return null;
        }
        return getRangePixelRect(
            clipboardRange.startCol,
            clipboardRange.endCol,
            clipboardRange.startRow,
            clipboardRange.endRow
        );
    }, [clipboardRange, activeSheet?.name, getRangePixelRect]);

    // Auto-fill preview perimeter
    const fillPreviewRect = useMemo(() => {
        if (!fillPreviewRange) return null;
        return getRangePixelRect(
            fillPreviewRange.minC,
            fillPreviewRange.maxC,
            fillPreviewRange.minR,
            fillPreviewRange.maxR
        );
    }, [fillPreviewRange, getRangePixelRect]);

    // Unique-color animated dashed rectangles for every referenced argument in an active formula
    const formulaRefOverlays = useMemo(() => {
        const curName = String(activeSheet?.name || '').trim().toLowerCase();
        const out = [];
        (highlightedRefs || []).forEach((refItem, idx) => {
            if (!refItem) return;
            if (typeof refItem === 'object') {
                if (refItem.sheetName && String(refItem.sheetName).trim().toLowerCase() !== curName) return;
                const r = getRangePixelRect(refItem.startCol, refItem.endCol, refItem.startRow, refItem.endRow);
                if (!r) return;
                const colObj = refItem.color || REFERENCE_COLORS[idx % REFERENCE_COLORS.length];
                out.push({ key: `${idx}-${refItem.raw}`, label: refItem.raw, rect: r, color: colObj });
            } else {
                const rawStr = String(refItem);
                const clean = rawStr.includes('!') ? rawStr.split('!').pop() : rawStr;
                const colObj = REFERENCE_COLORS[idx % REFERENCE_COLORS.length];
                if (clean.includes(':')) {
                    const [s, e] = clean.split(':');
                    const p1 = parseCellCoord(s);
                    const p2 = parseCellCoord(e);
                    if (p1 && p2) {
                        const r = getRangePixelRect(
                            Math.min(p1.col, p2.col),
                            Math.max(p1.col, p2.col),
                            Math.min(p1.row, p2.row),
                            Math.max(p1.row, p2.row)
                        );
                        if (r) out.push({ key: `${idx}-${rawStr}`, label: rawStr, rect: r, color: colObj });
                    }
                } else {
                    const p = parseCellCoord(clean);
                    if (p) {
                        const r = getRangePixelRect(p.col, p.col, p.row, p.row);
                        if (r) out.push({ key: `${idx}-${rawStr}`, label: rawStr, rect: r, color: colObj });
                    }
                }
            }
        });
        return out;
    }, [highlightedRefs, activeSheet?.name, getRangePixelRect]);

    // Inline cell-anchored formula autocomplete + syntax card (suppressed when FormulaBar has focus)
    const inlineSuggestions = useMemo(() => {
        if (!editingCell || isFormulaBarFocused) return [];
        return getMatchingFormulaSuggestions(liveEditValue, editCaretPos);
    }, [editingCell, isFormulaBarFocused, liveEditValue, editCaretPos]);

    const inlineFnHelp = useMemo(() => {
        if (!editingCell || isFormulaBarFocused) return null;
        return getActiveFormulaFunctionHelp(liveEditValue, editCaretPos);
    }, [editingCell, isFormulaBarFocused, liveEditValue, editCaretPos]);

    const editCellAnchorRect = useMemo(() => {
        if (!editingCell || isFormulaBarFocused) return null;
        const p = parseCellCoord(editingCell);
        if (!p) return null;
        return getRangePixelRect(p.col, p.col, p.row, p.row);
    }, [editingCell, isFormulaBarFocused, getRangePixelRect]);

    // AutoFilter unique values (tracks both complete column set + filtered search set, including Blanks)
    const { allFilterColValues, filterColValues } = useMemo(() => {
        if (openFilterCol === null) return { allFilterColValues: [], filterColValues: [] };
        const colL = colToLetter(openFilterCol);
        const cells = activeSheet?.cells || {};
        const uniq = new Set();
        let hasBlank = false;
        let maxDataRow = 2;
        Object.keys(cells).forEach((k) => {
            const p = parseCellCoord(k);
            if (p && p.row > maxDataRow && cells[k]?.val !== undefined && cells[k]?.val !== null && cells[k]?.val !== '') {
                maxDataRow = p.row;
            }
        });
        for (let r = 2; r <= Math.min(rowCount, Math.max(maxDataRow, 2)); r++) {
            const v = cells[`${colL}${r}`]?.val;
            if (v === undefined || v === null || v === '') {
                hasBlank = true;
            } else {
                uniq.add(String(v));
            }
        }
        const sorted = Array.from(uniq).sort((a, b) => a.localeCompare(b));
        if (hasBlank) sorted.push(BLANK_FILTER_TOKEN);
        if (!filterSearch.trim()) return { allFilterColValues: sorted, filterColValues: sorted };
        const q = filterSearch.trim().toLowerCase();
        const filtered = sorted.filter((s) => (s === BLANK_FILTER_TOKEN ? '(blanks)' : s.toLowerCase()).includes(q));
        return { allFilterColValues: sorted, filterColValues: filtered };
    }, [openFilterCol, activeSheet?.cells, rowCount, filterSearch]);

    const cellsMap = activeSheet?.cells || {};
    const clampedInlineSugIdx = inlineSuggestions.length > 0 ? Math.max(0, Math.min(inlineSugIdx, inlineSuggestions.length - 1)) : 0;
    const highlightedInlineFunc = inlineSuggestions[clampedInlineSugIdx] || null;

    return (
        <div
            ref={containerRef}
            tabIndex={0}
            onScroll={handleScroll}
            className={`relative flex-1 overflow-auto select-none outline-none ${
                isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'
            }`}
        >
            <div
                ref={gridWrapperRef}
                style={{
                    transform: scale !== 1 ? `scale(${scale})` : undefined,
                    transformOrigin: 'top left',
                    width: scale !== 1 ? `${100 / scale}%` : undefined
                }}
                className="relative min-w-max"
            >
                <table
                    style={{
                        width: `${totalTableWidth}px`,
                        minWidth: `${totalTableWidth}px`,
                        tableLayout: 'fixed'
                    }}
                    className="border-separate border-spacing-0 table-fixed"
                >
                    <colgroup>
                        <col style={{ width: `${HEADER_COL_W}px` }} />
                        {leftSpacerWidth > 0 && <col style={{ width: `${leftSpacerWidth}px` }} />}
                        {activeCols.map((cIdx) => (
                            <col key={`cg_${cIdx}`} style={{ width: `${getColWidth(cIdx)}px` }} />
                        ))}
                        {rightSpacerWidth > 0 && <col style={{ width: `${rightSpacerWidth}px` }} />}
                        {canEdit && <col style={{ width: '40px' }} />}
                    </colgroup>
                    <thead>
                        <tr>
                            <th
                                onClick={onSelectAllGrid}
                                style={{
                                    width: `${HEADER_COL_W}px`,
                                    minWidth: `${HEADER_COL_W}px`,
                                    maxWidth: `${HEADER_COL_W}px`,
                                    boxSizing: 'border-box',
                                    height: `${HEADER_ROW_H}px`,
                                    position: 'sticky',
                                    top: 0,
                                    left: 0,
                                    zIndex: 40
                                }}
                                title="Select all cells (Ctrl+A)"
                                className={`border-b border-r text-[10px] font-bold cursor-pointer select-none ${
                                    isDark
                                        ? 'bg-slate-900 border-slate-800 text-slate-400 hover:bg-slate-800'
                                        : 'bg-slate-100 border-slate-300 text-slate-500 hover:bg-slate-200'
                                }`}
                            >
                                #
                            </th>

                            {leftSpacerWidth > 0 && (
                                <th style={{ width: `${leftSpacerWidth}px`, minWidth: `${leftSpacerWidth}px`, padding: 0, border: 0 }} />
                            )}

                            {activeCols.map((cIdx, colRenderIdx) => {
                                const colL = colToLetter(cIdx);
                                const prevColIdx = colRenderIdx > 0 ? activeCols[colRenderIdx - 1] : null;
                                const w = getColWidth(cIdx);
                                const isColHighlighted = selBounds ? (cIdx >= selBounds.minC && cIdx <= selBounds.maxC) : selectedParsed?.col === cIdx;
                                const isFrozenC = frozenColOffsets[cIdx] !== undefined;
                                const isFreezeColBoundary = freezeCols > 0 && cIdx === freezeCols - 1;
                                const hasColFilter = Boolean(colFilters[cIdx]);

                                return (
                                    <th
                                        key={cIdx}
                                        data-col-idx={cIdx}
                                        onMouseDown={(e) => {
                                            if (onColHeaderMouseDown) onColHeaderMouseDown(cIdx, e);
                                            else onColHeaderClick?.(cIdx, e);
                                        }}
                                        onMouseEnter={() => onColHeaderMouseEnter?.(cIdx)}
                                        onContextMenu={(e) => {
                                            if (onColHeaderContextMenu) onColHeaderContextMenu(e, cIdx);
                                        }}
                                        style={{
                                            width: `${w}px`,
                                            minWidth: `${w}px`,
                                            maxWidth: `${w}px`,
                                            boxSizing: 'border-box',
                                            height: `${HEADER_ROW_H}px`,
                                            position: 'sticky',
                                            top: 0,
                                            left: isFrozenC ? `${frozenColOffsets[cIdx]}px` : undefined,
                                            zIndex: isFrozenC ? 35 : 30,
                                            ...(isFreezeColBoundary ? { borderRight: `2px solid ${isDark ? '#475569' : '#94a3b8'}` } : {})
                                        }}
                                        className={`relative box-border border-b border-r text-[11px] font-semibold cursor-pointer select-none transition-colors ${
                                            isColHighlighted
                                                ? isDark
                                                    ? 'bg-emerald-950/80 text-emerald-300 border-slate-700 border-b-2 border-b-emerald-400'
                                                    : 'bg-emerald-100 text-emerald-800 border-emerald-300 border-b-2 border-b-emerald-600'
                                                : isDark
                                                    ? 'bg-slate-900 text-slate-400 border-slate-800 hover:bg-slate-800'
                                                    : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                                        }`}
                                    >
                                        {canEdit && prevColIdx !== null && (
                                            <div
                                                onMouseDown={(e) => {
                                                    e.stopPropagation();
                                                    onStartColResize?.(e, prevColIdx);
                                                }}
                                                onDoubleClick={(e) => {
                                                    e.stopPropagation();
                                                    onAutoFitCol?.(prevColIdx);
                                                }}
                                                title={`Drag to resize ${colToLetter(prevColIdx)} • Double-click to auto-fit`}
                                                style={{ cursor: 'ew-resize' }}
                                                className="group/colresL absolute top-0 left-0 w-[6px] h-full z-30 cursor-ew-resize flex items-center justify-start hover:bg-emerald-500/60 transition-colors"
                                            >
                                                <span className="opacity-0 group-hover/colresL:opacity-100 -ml-[1px] px-0.5 rounded bg-emerald-600 text-white text-[9px] leading-none font-bold pointer-events-none shadow-sm">
                                                    ↔
                                                </span>
                                            </div>
                                        )}
                                        <div className="flex items-center justify-center px-2">
                                            <span>{colL}</span>
                                            {autoFilterActive && (
                                                <button
                                                    type="button"
                                                    aria-label={`Filter column ${colL}`}
                                                    onMouseDown={(e) => e.stopPropagation()}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setFilterSearch('');
                                                        setOpenFilterCol(openFilterCol === cIdx ? null : cIdx);
                                                    }}
                                                    className={`ml-1 p-0.5 rounded ${
                                                        hasColFilter
                                                            ? 'bg-emerald-600 text-white'
                                                            : isDark ? 'hover:bg-slate-700 text-slate-400' : 'hover:bg-slate-300 text-slate-500'
                                                    }`}
                                                >
                                                    <Filter size={10} />
                                                </button>
                                            )}
                                        </div>

                                        {openFilterCol === cIdx && (
                                            <div
                                                onMouseDown={(e) => e.stopPropagation()}
                                                onClick={(e) => e.stopPropagation()}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Escape') {
                                                        e.stopPropagation();
                                                        setOpenFilterCol(null);
                                                    }
                                                }}
                                                className={`absolute ${cIdx > Math.max(4, visibleColIndices.length - 4) ? 'right-0' : 'left-0'} top-full mt-1 w-60 rounded-xl border shadow-2xl p-2.5 z-50 text-left font-normal ${
                                                    isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                                                }`}
                                            >
                                                {/* Quick Column Sort Actions */}
                                                {onSortColByIdx && canEdit && (
                                                    <div className="grid grid-cols-2 gap-1 mb-2 pb-1.5 border-b border-slate-200 dark:border-slate-800">
                                                        <button
                                                            type="button"
                                                            onClick={() => onSortColByIdx(cIdx, 'asc')}
                                                            className={`px-2 py-1 rounded text-[11px] font-medium text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
                                                        >
                                                            Sort A → Z
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => onSortColByIdx(cIdx, 'desc')}
                                                            className={`px-2 py-1 rounded text-[11px] font-medium text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
                                                        >
                                                            Sort Z → A
                                                        </button>
                                                    </div>
                                                )}

                                                {/* Filter Value Search */}
                                                <input
                                                    type="text"
                                                    value={filterSearch}
                                                    onChange={(e) => setFilterSearch(e.target.value)}
                                                    placeholder="Search values..."
                                                    className={`w-full px-2 py-1 rounded border text-[11px] mb-1.5 focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                                                        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300'
                                                    }`}
                                                />

                                                {/* Select All / Clear Checklist Links (keep dropdown open) */}
                                                <div className="flex items-center justify-between text-[10px] mb-1.5 px-0.5">
                                                    <div className="flex items-center gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                if (filterSearch.trim()) {
                                                                    const base = Array.isArray(colFilters[cIdx]) ? colFilters[cIdx] : [];
                                                                    onApplyColFilter?.(cIdx, Array.from(new Set([...base, ...filterColValues])));
                                                                } else {
                                                                    onClearColFilter?.(cIdx);
                                                                }
                                                            }}
                                                            className="text-emerald-500 font-semibold hover:underline"
                                                        >
                                                            Select All
                                                        </button>
                                                        <span className="opacity-30">•</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => onApplyColFilter?.(cIdx, [])}
                                                            className="text-sky-500 font-semibold hover:underline"
                                                        >
                                                            Clear
                                                        </button>
                                                    </div>
                                                    <span className="opacity-55 font-mono">
                                                        {(Array.isArray(colFilters[cIdx]) ? colFilters[cIdx].length : allFilterColValues.length)}/{allFilterColValues.length}
                                                    </span>
                                                </div>

                                                <div className="max-h-40 overflow-y-auto space-y-1 text-[11px] pr-0.5">
                                                    {filterColValues.length === 0 ? (
                                                        <div className="opacity-60 py-2 text-center">No matching values</div>
                                                    ) : (
                                                        filterColValues.map((val) => {
                                                            const checked = !Array.isArray(colFilters[cIdx]) || colFilters[cIdx].includes(val);
                                                            const labelText = val === BLANK_FILTER_TOKEN ? '(Blanks)' : val;
                                                            return (
                                                                <label key={val} className="flex items-center gap-1.5 cursor-pointer py-0.5 px-1 rounded hover:bg-slate-500/10 truncate">
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={checked}
                                                                        onChange={(e) => {
                                                                            const base = Array.isArray(colFilters[cIdx]) ? [...colFilters[cIdx]] : [...allFilterColValues];
                                                                            const next = e.target.checked
                                                                                ? Array.from(new Set([...base, val]))
                                                                                : base.filter((x) => x !== val);
                                                                            onApplyColFilter?.(cIdx, next);
                                                                        }}
                                                                    />
                                                                    <span className={`truncate ${val === BLANK_FILTER_TOKEN ? 'italic opacity-75' : ''}`}>
                                                                        {labelText}
                                                                    </span>
                                                                </label>
                                                            );
                                                        })
                                                    )}
                                                </div>
                                                <div className="flex items-center justify-between pt-2 mt-2 border-t border-slate-200 dark:border-slate-800">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            // Clears the column filter & resets selection WITHOUT closing the dropdown
                                                            onClearColFilter?.(cIdx);
                                                            setFilterSearch('');
                                                        }}
                                                        className="text-[10px] text-rose-500 font-semibold hover:underline"
                                                    >
                                                        Clear Filter
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setOpenFilterCol(null)}
                                                        className="px-2.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-semibold"
                                                    >
                                                        Done
                                                    </button>
                                                </div>
                                            </div>
                                        )}

                                        {canEdit && (
                                            <div
                                                onMouseDown={(e) => {
                                                    e.stopPropagation();
                                                    onStartColResize?.(e, cIdx);
                                                }}
                                                onDoubleClick={(e) => {
                                                    e.stopPropagation();
                                                    onAutoFitCol?.(cIdx);
                                                }}
                                                title={`Drag to resize ${colL} • Double-click to auto-fit column`}
                                                style={{ cursor: 'ew-resize' }}
                                                className="group/colresR absolute top-0 right-0 w-[7px] h-full z-30 cursor-ew-resize flex items-center justify-end hover:bg-emerald-500/70 transition-colors"
                                            >
                                                <span className="opacity-0 group-hover/colresR:opacity-100 -mr-[1px] px-0.5 rounded bg-emerald-600 text-white text-[9px] leading-none font-bold pointer-events-none shadow-sm">
                                                    ↔
                                                </span>
                                            </div>
                                        )}
                                    </th>
                                );
                            })}

                            {rightSpacerWidth > 0 && (
                                <th style={{ width: `${rightSpacerWidth}px`, minWidth: `${rightSpacerWidth}px`, padding: 0, border: 0 }} />
                            )}

                            {canEdit && (
                                <th
                                    style={{ width: '40px', minWidth: '40px', maxWidth: '40px', boxSizing: 'border-box', height: `${HEADER_ROW_H}px`, position: 'sticky', top: 0, zIndex: 25 }}
                                    className={`border-b border-r ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-300'}`}
                                >
                                    <button
                                        type="button"
                                        onClick={() => onAppendColumns?.(26)}
                                        title="Add 26 more columns"
                                        aria-label="Add 26 more columns"
                                        className={`w-full h-full flex items-center justify-center transition ${
                                            isDark ? 'text-slate-400 hover:text-emerald-400' : 'text-slate-500 hover:text-emerald-600'
                                        }`}
                                    >
                                        <Plus size={13} />
                                    </button>
                                </th>
                            )}
                        </tr>
                    </thead>

                    <tbody>
                        {topSpacerHeight > 0 && (
                            <tr>
                                <td
                                    colSpan={bodyColSpan}
                                    style={{ height: `${topSpacerHeight}px`, padding: 0, border: 0 }}
                                />
                            </tr>
                        )}

                        {activeRows.map((rNum, rIdxInRender) => {
                            const h = getRowHeight(rNum);
                            const isRowHighlighted = selBounds ? (rNum >= selBounds.minR && rNum <= selBounds.maxR) : selectedParsed?.row === rNum;
                            const isFrozenR = frozenRowOffsets[rNum] !== undefined;
                            const isFreezeRowBoundary = freezeRows > 0 && rNum === freezeRows;
                            const isFirstVisRow = visibleRowNumbers[0] === rNum;
                            const prevVisRow = rIdxInRender > 0 ? activeRows[rIdxInRender - 1] : null;

                            return (
                                <tr key={rNum} style={{ height: `${h}px` }}>
                                    <th
                                        data-row-num={rNum}
                                        onMouseDown={(e) => {
                                            if (onRowHeaderMouseDown) onRowHeaderMouseDown(rNum, e);
                                            else onRowHeaderClick?.(rNum, e);
                                        }}
                                        onMouseEnter={() => onRowHeaderMouseEnter?.(rNum)}
                                        onContextMenu={(e) => {
                                            if (onRowHeaderContextMenu) onRowHeaderContextMenu(e, rNum);
                                        }}
                                        style={{
                                            width: `${HEADER_COL_W}px`,
                                            minWidth: `${HEADER_COL_W}px`,
                                            maxWidth: `${HEADER_COL_W}px`,
                                            boxSizing: 'border-box',
                                            height: `${h}px`,
                                            position: 'sticky',
                                            left: 0,
                                            top: isFrozenR ? `${frozenRowOffsets[rNum]}px` : undefined,
                                            zIndex: isFrozenR ? 26 : 20,
                                            ...(isFreezeRowBoundary ? { borderBottom: `2px solid ${isDark ? '#475569' : '#94a3b8'}` } : {})
                                        }}
                                        className={`relative box-border border-b border-r text-[11px] font-medium cursor-pointer select-none transition-colors ${
                                            isRowHighlighted
                                                ? isDark
                                                    ? 'bg-emerald-950/80 text-emerald-300 border-slate-700 border-r-2 border-r-emerald-400'
                                                    : 'bg-emerald-100 text-emerald-800 border-emerald-300 border-r-2 border-r-emerald-600'
                                                : isDark
                                                    ? 'bg-slate-900 text-slate-400 border-slate-800 hover:bg-slate-800'
                                                    : 'bg-slate-100 text-slate-500 border-slate-300 hover:bg-slate-200'
                                        }`}
                                    >
                                        {canEdit && prevVisRow !== null && (
                                            <div
                                                onMouseDown={(e) => {
                                                    e.stopPropagation();
                                                    onStartRowResize?.(e, prevVisRow);
                                                }}
                                                onDoubleClick={(e) => {
                                                    e.stopPropagation();
                                                    onAutoFitRow?.(prevVisRow);
                                                }}
                                                title={`Drag to resize row ${prevVisRow} • Double-click to auto-fit`}
                                                style={{ cursor: 'ns-resize' }}
                                                className="group/rowresT absolute top-0 left-0 w-full h-[5px] z-30 cursor-ns-resize flex items-start justify-center hover:bg-emerald-500/60 transition-colors"
                                            >
                                                <span className="opacity-0 group-hover/rowresT:opacity-100 -mt-[1px] px-1 rounded bg-emerald-600 text-white text-[8px] leading-none font-bold pointer-events-none shadow-sm">
                                                    ↕
                                                </span>
                                            </div>
                                        )}
                                        <span>{rNum}</span>
                                        {canEdit && (
                                            <div
                                                onMouseDown={(e) => {
                                                    e.stopPropagation();
                                                    onStartRowResize?.(e, rNum);
                                                }}
                                                onDoubleClick={(e) => {
                                                    e.stopPropagation();
                                                    onAutoFitRow?.(rNum);
                                                }}
                                                title={`Drag to resize row ${rNum} • Double-click to auto-fit`}
                                                style={{ cursor: 'ns-resize' }}
                                                className="group/rowresB absolute bottom-0 left-0 w-full h-[6px] z-30 cursor-ns-resize flex items-end justify-center hover:bg-emerald-500/70 transition-colors"
                                            >
                                                <span className="opacity-0 group-hover/rowresB:opacity-100 -mb-[1px] px-1 rounded bg-emerald-600 text-white text-[8px] leading-none font-bold pointer-events-none shadow-sm">
                                                    ↕
                                                </span>
                                            </div>
                                        )}
                                    </th>

                                    {leftSpacerWidth > 0 && (
                                        <td style={{ width: `${leftSpacerWidth}px`, minWidth: `${leftSpacerWidth}px`, padding: 0, border: 0 }} />
                                    )}

                                    {activeCols.map((cIdx, cIdxInRender) => {
                                        const colL = colToLetter(cIdx);
                                        const coord = `${colL}${rNum}`;
                                        const cellData = cellsMap[coord];
                                        const isSelected = selectedCell === coord;
                                        const isInSel = selBounds
                                            ? cIdx >= selBounds.minC && cIdx <= selBounds.maxC && rNum >= selBounds.minR && rNum <= selBounds.maxR
                                            : isSelected;
                                        const isCellEditing = editingCell === coord;
                                        const condStyle = cellData && condRules?.length > 0 ? evaluateCondStyle?.(cellData.val) : null;
                                        const remoteCursor = remoteCursorsMap[coord]?.[0] || null;
                                        const editingLock = editingLocksMap[`${activeSheet?.name || 'Sheet1'}::${coord}`] || null;
                                        const commentCount = commentCountsMap[coord] || 0;
                                        const valRule = validationRules[coord];
                                        const valList = valRule?.type === 'list' ? valRule.items : null;

                                        const isFirstVisCol = visibleColIndices[0] === cIdx;
                                        const prevVisCol = cIdxInRender > 0 ? activeCols[cIdxInRender - 1] : null;
                                        const aboveCell = prevVisRow ? cellsMap[`${colL}${prevVisRow}`] : null;
                                        const leftCell = prevVisCol !== null ? cellsMap[`${colToLetter(prevVisCol)}${rNum}`] : null;
                                        const topStroke = cellData?.borders?.top;
                                        const aboveBottom = aboveCell?.borders?.bottom || (aboveCell?.borderAll ? '1px solid #64748b' : undefined);
                                        const showTopOverlay = Boolean(topStroke) && (!aboveBottom || aboveBottom !== topStroke);
                                        const leftStroke = cellData?.borders?.left;
                                        const leftRight = leftCell?.borders?.right || (leftCell?.borderAll ? '1px solid #64748b' : undefined);
                                        const showLeftOverlay = Boolean(leftStroke) && (!leftRight || leftRight !== leftStroke);

                                        return (
                                            <GridCell
                                                key={coord}
                                                coord={coord}
                                                cellData={cellData}
                                                condStyle={condStyle}
                                                isDark={isDark}
                                                canEdit={canEdit && !editingLock}
                                                isSelected={isSelected}
                                                isInSelection={isInSel}
                                                hasMultiSelection={hasMultiSelection}
                                                isEditing={isCellEditing}
                                                editDraftValue={isCellEditing ? liveEditValue : ''}
                                                fillPreviewVal={fillPreviewMap[coord]}
                                                isMatch={matchSet.has(coord)}
                                                isCurrentMatch={currentMatchCoord === coord}
                                                remoteCursor={remoteCursor}
                                                editingLock={editingLock}
                                                commentCount={commentCount}
                                                showGridlines={showGridlines}
                                                highlightFormulas={highlightFormulas}
                                                isRowSelected={isRowHighlighted}
                                                isColSelected={selBounds ? (cIdx >= selBounds.minC && cIdx <= selBounds.maxC) : selectedParsed?.col === cIdx}
                                                frozenLeftPx={frozenColOffsets[cIdx] !== undefined ? frozenColOffsets[cIdx] : null}
                                                frozenTopPx={frozenRowOffsets[rNum] !== undefined ? frozenRowOffsets[rNum] : null}
                                                isFirstVisibleRow={isFirstVisRow}
                                                isFirstVisibleCol={isFirstVisCol}
                                                isFreezeRowEdge={isFreezeRowBoundary}
                                                isFreezeColEdge={freezeCols > 0 && cIdx === freezeCols - 1}
                                                showTopBorderOverlay={showTopOverlay}
                                                showLeftBorderOverlay={showLeftOverlay}
                                                validationList={valList}
                                                widthPx={getColWidth(cIdx)}
                                                heightPx={h}
                                                cellInputRef={cellInputRef}
                                                onMouseDownCell={onMouseDownCell}
                                                onMouseEnterCell={onMouseEnterCell}
                                                onDoubleClickCell={onDoubleClickCell}
                                                onContextMenuCell={onContextMenuCell}
                                                onEditDraftChange={onEditDraftChange}
                                                onEditCaretChange={onEditCaretChange}
                                                onInlineInputKeyDown={onInlineInputKeyDown}
                                                onToggleCheckbox={onToggleCheckbox}
                                                onOpenValidationDropdown={onOpenValidationDropdown}
                                            />
                                        );
                                    })}

                                    {rightSpacerWidth > 0 && (
                                        <td style={{ width: `${rightSpacerWidth}px`, minWidth: `${rightSpacerWidth}px`, padding: 0, border: 0 }} />
                                    )}

                                    {canEdit && (
                                        <td style={{ width: '40px', minWidth: '40px', maxWidth: '40px', padding: 0, border: 0 }} />
                                    )}
                                </tr>
                            );
                        })}

                        {bottomSpacerHeight > 0 && (
                            <tr>
                                <td
                                    colSpan={bodyColSpan}
                                    style={{ height: `${bottomSpacerHeight}px`, padding: 0, border: 0 }}
                                />
                            </tr>
                        )}
                    </tbody>
                </table>

                {/* 1. Clipboard Copy/Cut Animated Marching-Ants Rectangle */}
                {clipboardRect && (
                    <div
                        data-overlay="clipboard-marching-ants"
                        style={{
                            position: 'absolute',
                            left: clipboardRect.leftCss || `${clipboardRect.left}px`,
                            top: clipboardRect.topCss || `${clipboardRect.top}px`,
                            width: clipboardRect.widthCss || `${clipboardRect.width}px`,
                            height: clipboardRect.heightCss || `${clipboardRect.height}px`,
                            backgroundColor: clipboardRange?.isCut ? 'rgba(245, 158, 11, 0.08)' : 'rgba(16, 185, 129, 0.06)',
                            zIndex: clipboardRect.layerZIndex ? Math.min(28, clipboardRect.layerZIndex + 1) : 16,
                            pointerEvents: 'none'
                        }}
                    >
                        <svg className="w-full h-full overflow-visible">
                            <rect
                                x="1"
                                y="1"
                                width="100%"
                                height="100%"
                                fill="none"
                                stroke={clipboardRange?.isCut ? '#f59e0b' : '#10b981'}
                                strokeWidth="2"
                                className="lab-marching-ants-rect"
                            />
                        </svg>
                    </div>
                )}

                {/* 2. Auto-Fill Drag Preview Perimeter + Floating Value Badge */}
                {fillPreviewRect && (
                    <div
                        data-overlay="autofill-preview"
                        style={{
                            position: 'absolute',
                            left: fillPreviewRect.leftCss || `${fillPreviewRect.left}px`,
                            top: fillPreviewRect.topCss || `${fillPreviewRect.top}px`,
                            width: fillPreviewRect.widthCss || `${fillPreviewRect.width}px`,
                            height: fillPreviewRect.heightCss || `${fillPreviewRect.height}px`,
                            border: '2px dashed #10b981',
                            backgroundColor: 'rgba(16, 185, 129, 0.06)',
                            zIndex: fillPreviewRect.layerZIndex ? Math.min(28, fillPreviewRect.layerZIndex + 1) : 16,
                            pointerEvents: 'none'
                        }}
                    >
                        {fillDragLastVal !== '' && fillDragLastVal !== undefined && (
                            <div className="absolute -bottom-6 right-0 px-2 py-0.5 rounded-md bg-slate-900 text-emerald-300 border border-emerald-500/60 shadow-lg text-[10px] font-mono font-bold whitespace-nowrap">
                                {String(fillDragLastVal)}
                            </div>
                        )}
                    </div>
                )}

                {/* 3. Unified Active Selection Perimeter & Enlarged Bottom-Right Fill Handle */}
                {selRect && (
                    <div
                        data-overlay="selection-perimeter"
                        style={{
                            position: 'absolute',
                            boxSizing: 'border-box',
                            left: selRect.leftCss || `${selRect.left}px`,
                            top: selRect.topCss || `${selRect.top}px`,
                            width: selRect.widthCss || `${selRect.width}px`,
                            height: selRect.heightCss || `${selRect.height}px`,
                            border: '2px solid #10b981',
                            zIndex: selRect.layerZIndex || 15,
                            pointerEvents: 'none'
                        }}
                    >
                        {canEdit && (!editingCell || editingCell !== selectedCell) && (
                            <div
                                onMouseDown={(e) => {
                                    e.stopPropagation();
                                    e.preventDefault();
                                    onStartFillDrag?.(e);
                                }}
                                onDoubleClick={(e) => {
                                    e.stopPropagation();
                                    e.preventDefault();
                                    onDoubleClickFillHandle?.();
                                }}
                                title="Drag to auto-fill series • Double-click to fill down • Hold Alt to toggle sequence"
                                className="absolute -right-[7px] -bottom-[7px] w-[14px] h-[14px] flex items-center justify-center cursor-crosshair group"
                                style={{ pointerEvents: 'auto', zIndex: selRect.handleZIndex || 18 }}
                            >
                                <span className="w-[9px] h-[9px] bg-emerald-600 border-2 border-white rounded-[2px] shadow-sm group-hover:scale-125 transition-transform" />
                            </div>
                        )}
                    </div>
                )}

                {/* 4. Unique-Color Animated Dashed Formula Argument Rectangles */}
                {formulaRefOverlays.map((ov) => {
                    const placeBadgeInside = ov.rect.top <= HEADER_ROW_H + 14;
                    return (
                        <div
                            key={ov.key}
                            data-overlay="formula-arg-rect"
                            style={{
                                position: 'absolute',
                                left: ov.rect.leftCss || `${ov.rect.left}px`,
                                top: ov.rect.topCss || `${ov.rect.top}px`,
                                width: ov.rect.widthCss || `${ov.rect.width}px`,
                                height: ov.rect.heightCss || `${ov.rect.height}px`,
                                backgroundColor: ov.color?.bg || 'rgba(37, 99, 235, 0.12)',
                                zIndex: ov.rect.layerZIndex ? Math.min(28, ov.rect.layerZIndex + 1) : 16,
                                pointerEvents: 'none'
                            }}
                        >
                            <svg className="w-full h-full overflow-visible">
                                <rect
                                    x="1"
                                    y="1"
                                    width="100%"
                                    height="100%"
                                    fill="none"
                                    stroke={ov.color?.border || '#2563eb'}
                                    strokeWidth="2"
                                    className="lab-formula-ref-rect"
                                />
                            </svg>
                            <span
                                style={{ backgroundColor: ov.color?.border || '#2563eb' }}
                                className={`absolute left-0 px-1 py-0.2 rounded text-[9px] font-mono font-bold text-white shadow-sm leading-tight whitespace-nowrap ${
                                    placeBadgeInside ? 'top-0.5' : '-top-4'
                                }`}
                            >
                                {ov.label}
                            </span>
                        </div>
                    );
                })}

                {/* 5. Cell-Anchored Formula Autocomplete + Syntax Card */}
                {editCellAnchorRect && (inlineSuggestions.length > 0 || inlineFnHelp) && (
                    <div
                        data-overlay="inline-formula-autocomplete"
                        onMouseDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                        }}
                        style={{
                            position: 'absolute',
                            left: editCellAnchorRect.leftCss || `${editCellAnchorRect.left}px`,
                            top: `calc(${editCellAnchorRect.topCss || `${editCellAnchorRect.top}px`} + ${editCellAnchorRect.height}px + 4px)`,
                            zIndex: 45
                        }}
                    >
                        {inlineSuggestions.length > 0 ? (
                            <div
                                className={`w-[440px] max-w-[90vw] rounded-xl border shadow-2xl overflow-hidden grid grid-cols-12 ${
                                    isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                                }`}
                            >
                                <div className="col-span-6 max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border-r border-slate-200 dark:border-slate-800">
                                    {inlineSuggestions.map((f, idx) => {
                                        const isHighlighted = idx === clampedInlineSugIdx;
                                        return (
                                            <button
                                                key={f.name}
                                                type="button"
                                                onMouseDown={(e) => {
                                                    e.preventDefault();
                                                    onSelectInlineSuggestion?.(f);
                                                }}
                                                className={`w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2 transition ${
                                                    isHighlighted
                                                        ? isDark
                                                            ? 'bg-emerald-950/70 text-emerald-300'
                                                            : 'bg-emerald-50 text-emerald-800'
                                                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/70'
                                                }`}
                                            >
                                                <span className="font-mono font-bold text-[11px] text-emerald-600 dark:text-emerald-400">
                                                    {f.name}
                                                </span>
                                                <span className="text-[10px] font-mono opacity-55 truncate">
                                                    {f.syntax}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                                <div className={`col-span-6 p-2.5 flex flex-col justify-between gap-1.5 ${isDark ? 'bg-slate-950/60' : 'bg-slate-50/80'}`}>
                                    {highlightedInlineFunc && (
                                        <div className="space-y-1">
                                            <div className="flex items-center justify-between">
                                                <span className="font-mono font-bold text-xs text-emerald-500">
                                                    {highlightedInlineFunc.name}
                                                </span>
                                                <Sparkles size={11} className="text-emerald-500 opacity-75" />
                                            </div>
                                            <div className="font-mono text-[10px] px-1.5 py-1 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 break-words">
                                                {highlightedInlineFunc.syntax}
                                            </div>
                                            <p className="text-[11px] leading-snug opacity-80">
                                                {highlightedInlineFunc.desc}
                                            </p>
                                        </div>
                                    )}
                                    <div className="text-[10px] opacity-55 pt-1 border-t border-slate-200 dark:border-slate-800">
                                        `Tab` insert • `↑`/`↓` choose • click cells to pick refs
                                    </div>
                                </div>
                            </div>
                        ) : inlineFnHelp ? (
                            <div
                                className={`px-2.5 py-1.5 rounded-lg border shadow-xl text-[11px] max-w-md ${
                                    isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                                }`}
                            >
                                <div className="flex items-center gap-2">
                                    <span className="font-mono font-bold text-emerald-500 shrink-0">
                                        {inlineFnHelp.funcMeta.syntax}
                                    </span>
                                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-500 font-semibold shrink-0">
                                        Arg #{inlineFnHelp.argIndex + 1}
                                    </span>
                                </div>
                                <div className="text-[10px] opacity-75 mt-0.5">{inlineFnHelp.funcMeta.desc}</div>
                            </div>
                        ) : null}
                    </div>
                )}

                {childrenOverlay}

                {showPageBreaksOverlay && pageBreakLines && (
                    <div className="pointer-events-none absolute inset-0 z-[25]">
                        {(pageBreakLines.autoCols || []).map((cIdx) => {
                            const g = colGeomMap[cIdx];
                            if (!g) return null;
                            return (
                                <div
                                    key={`pba_c_${cIdx}`}
                                    style={{ left: `${g.left}px`, top: `${HEADER_ROW_H}px`, bottom: 0 }}
                                    className="absolute border-l-2 border-dashed border-sky-500/70"
                                />
                            );
                        })}
                        {(pageBreakLines.manualCols || []).map((cIdx) => {
                            const g = colGeomMap[cIdx];
                            if (!g) return null;
                            return (
                                <div
                                    key={`pbm_c_${cIdx}`}
                                    style={{ left: `${g.left}px`, top: `${HEADER_ROW_H}px`, bottom: 0 }}
                                    className="absolute border-l-2 border-blue-600/85"
                                />
                            );
                        })}
                        {(pageBreakLines.autoRows || []).map((rNum) => {
                            const g = rowGeomMap[rNum];
                            if (!g) return null;
                            return (
                                <div
                                    key={`pba_r_${rNum}`}
                                    style={{ top: `${g.top}px`, left: `${HEADER_COL_W}px`, right: 0 }}
                                    className="absolute border-t-2 border-dashed border-sky-500/70"
                                />
                            );
                        })}
                        {(pageBreakLines.manualRows || []).map((rNum) => {
                            const g = rowGeomMap[rNum];
                            if (!g) return null;
                            return (
                                <div
                                    key={`pbm_r_${rNum}`}
                                    style={{ top: `${g.top}px`, left: `${HEADER_COL_W}px`, right: 0 }}
                                    className="absolute border-t-2 border-blue-600/85"
                                />
                            );
                        })}
                    </div>
                )}
            </div>

            {canEdit && (
                <div className="p-3 flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => onAppendRows?.(100)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition ${
                            isDark ? 'bg-slate-900 border-slate-800 hover:bg-slate-800 text-slate-300' : 'bg-white border-slate-200 hover:bg-slate-100 text-slate-700'
                        }`}
                    >
                        <Plus size={12} /> Add 100 Rows
                    </button>
                </div>
            )}
        </div>
    );
}
