'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, ChevronDown, Lock } from 'lucide-react';
import { formatCellDisplayValue, tokenizeFormulaParentheses } from '../utils/sheetHelpers';

/**
 * Memoized single spreadsheet cell component.
 * Renders structured Excel-style per-edge borders, live fill-drag preview values,
 * auto-expanding inline cell editing with keyboard & formula-point carets,
 * checkboxes, images, hyperlinks, comments, and remote collaborator indicators.
 */
const GridCell = React.memo(function GridCell({
    coord,
    cellData,
    condStyle,
    isDark,
    canEdit,
    isSelected,
    isInSelection,
    hasMultiSelection,
    isEditing,
    editDraftValue,
    fillPreviewVal,
    isMatch,
    isCurrentMatch,
    remoteCursor,
    editingLock,
    commentCount,
    showGridlines,
    highlightFormulas,
    isRowSelected,
    isColSelected,
    frozenLeftPx,
    frozenTopPx,
    isFirstVisibleRow = false,
    isFirstVisibleCol = false,
    isFreezeRowEdge = false,
    isFreezeColEdge = false,
    showTopBorderOverlay = true,
    showLeftBorderOverlay = true,
    validationList,
    widthPx,
    heightPx,
    cellInputRef,
    onMouseDownCell,
    onMouseEnterCell,
    onDoubleClickCell,
    onContextMenuCell,
    onEditDraftChange,
    onEditCaretChange,
    onInlineInputKeyDown,
    onToggleCheckbox,
    onOpenValidationDropdown
}) {
    const localInputRef = useRef(null);
    const [inlineCaret, setInlineCaret] = useState(0);
    const [inlineScrollTop, setInlineScrollTop] = useState(0);
    const [inlineScrollLeft, setInlineScrollLeft] = useState(0);

    useEffect(() => {
        if (isEditing && localInputRef.current) {
            if (cellInputRef) cellInputRef.current = localInputRef.current;
            localInputRef.current.focus();
            const len = localInputRef.current.value?.length || 0;
            try {
                localInputRef.current.setSelectionRange(len, len);
                setInlineCaret(len);
                onEditCaretChange?.(len);
            } catch {}
        }
    // Only run on entering editing state for this cell
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isEditing]);

    if (cellData?.isMergedChild) {
        return null;
    }

    const colSpan = Number(cellData?.colSpan) > 1 ? Number(cellData.colSpan) : undefined;
    const rowSpan = Number(cellData?.rowSpan) > 1 ? Number(cellData.rowSpan) : undefined;

    const effectiveBg = condStyle?.bg || cellData?.bg || (
        highlightFormulas && cellData?.formula
            ? isDark ? 'rgba(99, 102, 241, 0.14)' : 'rgba(99, 102, 241, 0.08)'
            : undefined
    );
    const effectiveColor = condStyle?.color || cellData?.color || undefined;

    const align = cellData?.align || (typeof cellData?.val === 'number' ? 'right' : 'left');
    const vAlign = cellData?.vAlign || 'middle';
    const vFlex = vAlign === 'top' ? 'items-start' : vAlign === 'bottom' ? 'items-end' : 'items-center';
    const hJustify = align === 'center' ? 'justify-center text-center' : align === 'right' ? 'justify-end text-right' : 'justify-start text-left';

    // Structured per-edge Excel borders + legacy flag compatibility
    const borderCss = {};
    let topEdgeStroke = null;
    let leftEdgeStroke = null;
    if (cellData?.borders && typeof cellData.borders === 'object') {
        if (cellData.borders.top) topEdgeStroke = cellData.borders.top;
        if (cellData.borders.right) borderCss.borderRight = cellData.borders.right;
        if (cellData.borders.bottom) borderCss.borderBottom = cellData.borders.bottom;
        if (cellData.borders.left) leftEdgeStroke = cellData.borders.left;
    }
    if (cellData?.borderAll && !topEdgeStroke) {
        topEdgeStroke = '1px solid #64748b';
        borderCss.borderBottom = borderCss.borderBottom || '1px solid #64748b';
        leftEdgeStroke = '1px solid #64748b';
        borderCss.borderRight = borderCss.borderRight || '1px solid #64748b';
    } else if (cellData?.borderOuter && !topEdgeStroke) {
        topEdgeStroke = '1.5px solid #475569';
        borderCss.borderBottom = borderCss.borderBottom || '1.5px solid #475569';
        leftEdgeStroke = '1.5px solid #475569';
        borderCss.borderRight = borderCss.borderRight || '1.5px solid #475569';
    } else if (cellData?.borderBottom && !borderCss.borderBottom) {
        borderCss.borderBottom = '1.5px solid #475569';
    } else if (cellData?.borderThickBottom && !borderCss.borderBottom) {
        borderCss.borderBottom = '2px solid #0f172a';
    }

    const isFrozen = frozenLeftPx !== null || frozenTopPx !== null;
    const isCornerFrozen = frozenLeftPx !== null && frozenTopPx !== null;
    const stickyStyle = {};
    if (frozenLeftPx !== null) {
        stickyStyle.position = 'sticky';
        stickyStyle.left = `${frozenLeftPx}px`;
    }
    if (frozenTopPx !== null) {
        stickyStyle.position = 'sticky';
        stickyStyle.top = `${frozenTopPx}px`;
    }

    const displayText = formatCellDisplayValue(cellData);

    // Composited box-shadow stack (active focus ring, collaborator/find ring, freeze pane dividers)
    const shadows = [];
    if (isSelected && !isEditing) {
        shadows.push('inset 0 0 0 2px #10b981');
    } else if (remoteCursor) {
        shadows.push(`inset 0 0 0 2px ${remoteCursor.color}`);
    } else if (isCurrentMatch) {
        shadows.push('inset 0 0 0 2px #f59e0b');
    }

    const dividerColor = isDark ? '#475569' : '#94a3b8';
    if (isFreezeRowEdge && !borderCss.borderBottom) {
        shadows.push(`inset 0 -2px 0 ${dividerColor}`);
        shadows.push(isDark ? '0 2px 5px rgba(0,0,0,0.45)' : '0 2px 5px rgba(15,23,42,0.08)');
    }
    if (isFreezeColEdge && !borderCss.borderRight) {
        shadows.push(`inset -2px 0 0 ${dividerColor}`);
        shadows.push(isDark ? '2px 0 5px rgba(0,0,0,0.45)' : '2px 0 5px rgba(15,23,42,0.08)');
    }

    // Translucent selection wash layered over any cell fill color or frozen background
    const selectionOverlayGradient = isInSelection && !isSelected
        ? (isDark
            ? 'linear-gradient(rgba(16, 185, 129, 0.22), rgba(16, 185, 129, 0.22))'
            : 'linear-gradient(rgba(16, 185, 129, 0.14), rgba(16, 185, 129, 0.14))')
        : isCurrentMatch
            ? (isDark ? 'linear-gradient(rgba(245, 158, 11, 0.25), rgba(245, 158, 11, 0.25))' : 'linear-gradient(rgba(254, 240, 138, 0.85), rgba(254, 240, 138, 0.85))')
            : isMatch
                ? (isDark ? 'linear-gradient(rgba(245, 158, 11, 0.14), rgba(245, 158, 11, 0.14))' : 'linear-gradient(rgba(254, 240, 138, 0.45), rgba(254, 240, 138, 0.45))')
                : (isRowSelected || isColSelected) && !effectiveBg && !isSelected
                    ? (isDark ? 'linear-gradient(rgba(30, 41, 59, 0.32), rgba(30, 41, 59, 0.32))' : 'linear-gradient(rgba(241, 245, 249, 0.6), rgba(241, 245, 249, 0.6))')
                    : undefined;

    const resolvedBaseBg = effectiveBg || (
        isFrozen
            ? (isDark ? '#020617' : '#ffffff')
            : isSelected && hasMultiSelection
                ? (isDark ? '#0f172a' : '#ffffff')
                : undefined
    );

    const gridBorderClass = showGridlines
        ? isInSelection
            ? (isDark ? 'border-b border-r border-emerald-500/35' : 'border-b border-r border-emerald-600/25')
            : (isDark ? 'border-b border-r border-slate-800/80' : 'border-b border-r border-slate-200')
        : '';

    return (
        <td
            data-cell-coord={coord}
            colSpan={colSpan}
            rowSpan={rowSpan}
            onMouseDown={(e) => onMouseDownCell(e, coord)}
            onMouseEnter={() => onMouseEnterCell(coord)}
            onDoubleClick={(e) => onDoubleClickCell(e, coord)}
            onContextMenu={(e) => onContextMenuCell(e, coord)}
            style={{
                width: `${widthPx}px`,
                minWidth: `${widthPx}px`,
                maxWidth: `${widthPx}px`,
                height: `${heightPx}px`,
                maxHeight: `${heightPx}px`,
                boxSizing: 'border-box',
                overflow: (isEditing || remoteCursor || editingLock) ? 'visible' : 'hidden',
                backgroundColor: resolvedBaseBg,
                backgroundImage: selectionOverlayGradient,
                color: effectiveColor,
                fontFamily: cellData?.fontFamily || undefined,
                fontSize: cellData?.fontSize ? `${cellData.fontSize}px` : undefined,
                fontWeight: cellData?.bold ? '700' : undefined,
                fontStyle: cellData?.italic ? 'italic' : undefined,
                textDecoration: [cellData?.underline ? 'underline' : '', cellData?.strike ? 'line-through' : ''].filter(Boolean).join(' ') || undefined,
                zIndex: isEditing ? 42 : (isCornerFrozen ? 24 : isFrozen ? 20 : isSelected ? 10 : undefined),
                ...stickyStyle,
                ...borderCss,
                ...(shadows.length > 0 ? { boxShadow: shadows.join(', ') } : {})
            }}
            className={`relative p-0 select-none text-xs box-border ${gridBorderClass}`}
        >
            {/* Inner Top & Left border overlays (ensures Row 1 top & Col A left borders render crisply above sticky headers/scroll) */}
            {topEdgeStroke && (showTopBorderOverlay || isFirstVisibleRow || isFreezeRowEdge) && (
                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 left-0 right-0"
                    style={{ borderTop: topEdgeStroke, height: 0, zIndex: 7 }}
                />
            )}
            {leftEdgeStroke && (showLeftBorderOverlay || isFirstVisibleCol || isFreezeColEdge) && (
                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 bottom-0 left-0"
                    style={{ borderLeft: leftEdgeStroke, width: 0, zIndex: 7 }}
                />
            )}
            {/* Collaborator cursor / editing soft-lock floating label */}
            {(remoteCursor || editingLock) && (
                <div
                    style={{ backgroundColor: (editingLock || remoteCursor).color }}
                    className="pointer-events-none absolute -top-4 left-0 z-30 px-1.5 py-0.5 rounded-t text-[9px] font-bold text-white whitespace-nowrap shadow-xs flex items-center gap-0.5"
                >
                    {editingLock && <Lock size={8} />}
                    <span>{(editingLock || remoteCursor).name}{editingLock ? ' editing' : ''}</span>
                </div>
            )}

            {/* Comment corner triangle badge */}
            {commentCount > 0 && (
                <span
                    title={`${commentCount} unresolved comment${commentCount > 1 ? 's' : ''}`}
                    className="pointer-events-none absolute top-0 right-0 w-0 h-0 border-t-[7px] border-l-[7px] border-t-indigo-500 border-l-transparent z-20"
                />
            )}

            {isEditing ? (() => {
                const draftStr = String(editDraftValue || '');
                const lines = draftStr.split('\n');
                const boxW = Math.max(
                    widthPx,
                    Math.min(460, Math.max(...lines.map((l) => l.length), 8) * 8 + 24)
                );
                const boxH = Math.max(heightPx, Math.min(160, lines.length * 18 + 10));
                const parenInfo = draftStr.startsWith('=')
                    ? tokenizeFormulaParentheses(draftStr, inlineCaret)
                    : null;
                const showParenOverlay = Boolean(parenInfo?.hasParens);
                return (
                    <>
                        {showParenOverlay && (
                            <div
                                aria-hidden="true"
                                style={{
                                    minWidth: '100%',
                                    width: `${boxW}px`,
                                    minHeight: `${heightPx}px`,
                                    height: `${boxH}px`,
                                    fontFamily: cellData?.fontFamily || undefined
                                }}
                                className={`pointer-events-none absolute left-0 top-0 px-1.5 py-1 text-xs ${
                                    cellData?.fontFamily ? '' : 'font-mono'
                                } leading-[1.35] overflow-hidden whitespace-pre-wrap break-words z-[39] rounded-2xs ${
                                    isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'
                                }`}
                            >
                                <div style={{ transform: `translate(-${inlineScrollLeft}px, -${inlineScrollTop}px)` }}>
                                    {parenInfo.tokens.map((tok, idx) => {
                                        if (tok.type === 'text') return <span key={idx}>{tok.text}</span>;
                                        return (
                                            <span
                                                key={idx}
                                                style={{
                                                    color: tok.color,
                                                    backgroundColor: tok.isActive ? tok.bg : 'transparent',
                                                    boxShadow: tok.isActive ? `0 0 0 1px ${tok.color}` : 'none',
                                                    borderRadius: '3px',
                                                    fontWeight: 700
                                                }}
                                            >
                                                {tok.text}
                                            </span>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                        <textarea
                            ref={localInputRef}
                            rows={Math.max(1, Math.min(6, lines.length))}
                            value={editDraftValue}
                            onMouseDown={(e) => e.stopPropagation()}
                            onScroll={(e) => {
                                setInlineScrollTop(e.currentTarget.scrollTop);
                                setInlineScrollLeft(e.currentTarget.scrollLeft);
                            }}
                            onSelect={(e) => {
                                setInlineCaret(e.currentTarget.selectionStart);
                                onEditCaretChange?.(e.currentTarget.selectionStart);
                            }}
                            onChange={(e) => {
                                setInlineCaret(e.target.selectionStart);
                                onEditDraftChange(e.target.value, e.target.selectionStart);
                                onEditCaretChange?.(e.target.selectionStart);
                            }}
                            onClick={(e) => {
                                setInlineCaret(e.currentTarget.selectionStart);
                                onEditCaretChange?.(e.currentTarget.selectionStart);
                            }}
                            onKeyUp={(e) => {
                                setInlineCaret(e.currentTarget.selectionStart);
                                onEditCaretChange?.(e.currentTarget.selectionStart);
                            }}
                            onKeyDown={(e) => onInlineInputKeyDown?.(e)}
                            style={{
                                minWidth: '100%',
                                width: `${boxW}px`,
                                minHeight: `${heightPx}px`,
                                height: `${boxH}px`,
                                fontFamily: cellData?.fontFamily || undefined,
                                ...(showParenOverlay ? { WebkitTextFillColor: 'transparent' } : {})
                            }}
                            className={`absolute left-0 top-0 px-1.5 py-1 text-xs ${cellData?.fontFamily ? '' : 'font-mono'} leading-[1.35] resize-none overflow-y-auto focus:outline-none ring-2 ring-emerald-500 shadow-lg z-40 rounded-2xs ${
                                showParenOverlay
                                    ? 'bg-transparent text-transparent caret-emerald-500 selection:bg-emerald-500/25'
                                    : isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'
                            }`}
                        />
                    </>
                );
            })() : fillPreviewVal !== undefined && fillPreviewVal !== '' ? (
                <div className={`w-full h-full px-1.5 py-0.5 flex ${vFlex} ${hJustify}`}>
                    <span className="truncate w-full italic font-medium text-emerald-600 dark:text-emerald-400 opacity-85">
                        {fillPreviewVal}
                    </span>
                </div>
            ) : cellData?.type === 'checkbox' ? (
                <div className="w-full h-full flex items-center justify-center">
                    <input
                        type="checkbox"
                        checked={cellData.val === true || String(cellData.val).toUpperCase() === 'TRUE'}
                        disabled={!canEdit}
                        onMouseDown={(e) => e.stopPropagation()}
                        onChange={(e) => onToggleCheckbox(coord, e.target.checked)}
                        className="w-3.5 h-3.5 accent-emerald-600 cursor-pointer"
                    />
                </div>
            ) : cellData?.type === 'image' && cellData?.val ? (
                <div className="w-full h-full flex items-center justify-center p-0.5 overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={cellData.val}
                        alt="Cell image"
                        className="max-h-full max-w-full object-contain rounded-2xs"
                    />
                </div>
            ) : (
                <div
                    className={`w-full h-full px-1.5 py-0.5 flex ${vFlex} ${hJustify} ${
                        cellData?.wrap === 'wrap' || String(displayText).includes('\n')
                            ? 'whitespace-pre-wrap break-words leading-tight'
                            : 'whitespace-nowrap overflow-hidden text-ellipsis'
                    }`}
                >
                    {cellData?.hyperlink ? (
                        <a
                            href={cellData.hyperlink}
                            target="_blank"
                            rel="noopener noreferrer"
                            onMouseDown={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-sky-500 hover:underline truncate max-w-full"
                            title={cellData.hyperlink}
                        >
                            <span className="truncate">{displayText || cellData.hyperlink}</span>
                            <ExternalLink size={10} className="shrink-0" />
                        </a>
                    ) : (
                        <span className={`w-full ${cellData?.wrap === 'wrap' || String(displayText).includes('\n') ? '' : 'truncate'}`}>
                            {displayText}
                        </span>
                    )}

                    {validationList && isSelected && canEdit && (
                        <button
                            type="button"
                            onMouseDown={(e) => {
                                e.stopPropagation();
                                onOpenValidationDropdown(coord, e);
                            }}
                            aria-label="Open cell dropdown list"
                            className={`ml-0.5 p-0.5 rounded shrink-0 ${isDark ? 'hover:bg-slate-700 text-slate-300' : 'hover:bg-slate-200 text-slate-600'}`}
                        >
                            <ChevronDown size={11} />
                        </button>
                    )}
                </div>
            )}
        </td>
    );
}, (prev, next) => (
    prev.cellData === next.cellData &&
    prev.condStyle?.bg === next.condStyle?.bg &&
    prev.condStyle?.color === next.condStyle?.color &&
    prev.isDark === next.isDark &&
    prev.canEdit === next.canEdit &&
    prev.isSelected === next.isSelected &&
    prev.isInSelection === next.isInSelection &&
    prev.hasMultiSelection === next.hasMultiSelection &&
    prev.isEditing === next.isEditing &&
    (!prev.isEditing || prev.editDraftValue === next.editDraftValue) &&
    prev.fillPreviewVal === next.fillPreviewVal &&
    prev.isMatch === next.isMatch &&
    prev.isCurrentMatch === next.isCurrentMatch &&
    prev.remoteCursor === next.remoteCursor &&
    prev.editingLock === next.editingLock &&
    prev.commentCount === next.commentCount &&
    prev.showGridlines === next.showGridlines &&
    prev.highlightFormulas === next.highlightFormulas &&
    prev.isRowSelected === next.isRowSelected &&
    prev.isColSelected === next.isColSelected &&
    prev.frozenLeftPx === next.frozenLeftPx &&
    prev.frozenTopPx === next.frozenTopPx &&
    prev.isFirstVisibleRow === next.isFirstVisibleRow &&
    prev.isFirstVisibleCol === next.isFirstVisibleCol &&
    prev.isFreezeRowEdge === next.isFreezeRowEdge &&
    prev.isFreezeColEdge === next.isFreezeColEdge &&
    prev.showTopBorderOverlay === next.showTopBorderOverlay &&
    prev.showLeftBorderOverlay === next.showLeftBorderOverlay &&
    prev.validationList === next.validationList &&
    prev.widthPx === next.widthPx &&
    prev.heightPx === next.heightPx
));

export default GridCell;
