'use client';

import React, { useEffect, useRef } from 'react';
import { ExternalLink, ChevronDown, Lock } from 'lucide-react';
import { formatCellDisplayValue } from '../utils/sheetHelpers';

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

    useEffect(() => {
        if (isEditing && localInputRef.current) {
            if (cellInputRef) cellInputRef.current = localInputRef.current;
            localInputRef.current.focus();
            const len = localInputRef.current.value?.length || 0;
            try {
                localInputRef.current.setSelectionRange(len, len);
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
    if (cellData?.borders && typeof cellData.borders === 'object') {
        if (cellData.borders.top) borderCss.borderTop = cellData.borders.top;
        if (cellData.borders.right) borderCss.borderRight = cellData.borders.right;
        if (cellData.borders.bottom) borderCss.borderBottom = cellData.borders.bottom;
        if (cellData.borders.left) borderCss.borderLeft = cellData.borders.left;
    }
    if (cellData?.borderAll && !borderCss.borderTop) {
        borderCss.borderTop = '1px solid #64748b';
        borderCss.borderBottom = '1px solid #64748b';
        borderCss.borderLeft = '1px solid #64748b';
        borderCss.borderRight = '1px solid #64748b';
    } else if (cellData?.borderOuter && !borderCss.borderTop) {
        borderCss.borderTop = '1.5px solid #475569';
        borderCss.borderBottom = '1.5px solid #475569';
        borderCss.borderLeft = '1.5px solid #475569';
        borderCss.borderRight = '1.5px solid #475569';
    } else if (cellData?.borderBottom && !borderCss.borderBottom) {
        borderCss.borderBottom = '1.5px solid #475569';
    } else if (cellData?.borderThickBottom && !borderCss.borderBottom) {
        borderCss.borderBottom = '2.5px solid #0f172a';
    }

    const isFrozen = frozenLeftPx !== null || frozenTopPx !== null;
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

    const outlineStyle = isSelected && !hasMultiSelection && !isEditing
        ? { boxShadow: 'inset 0 0 0 2px #10b981' }
        : isSelected && hasMultiSelection && !isEditing
            ? { backgroundColor: effectiveBg || (isDark ? 'rgba(255,255,255,0.06)' : '#ffffff') }
            : remoteCursor
                ? { boxShadow: `inset 0 0 0 2px ${remoteCursor.color}` }
                : isCurrentMatch
                    ? { boxShadow: 'inset 0 0 0 2px #f59e0b', backgroundColor: isDark ? 'rgba(245, 158, 11, 0.25)' : 'rgba(254, 240, 138, 0.85)' }
                    : isMatch
                        ? { backgroundColor: isDark ? 'rgba(245, 158, 11, 0.14)' : 'rgba(254, 240, 138, 0.45)' }
                        : {};

    const selectionTint = !isSelected && isInSelection
        ? isDark ? 'bg-emerald-500/15' : 'bg-emerald-50/75'
        : (isRowSelected || isColSelected) && !effectiveBg
            ? isDark ? 'bg-slate-800/30' : 'bg-slate-100/50'
            : '';

    const gridBorderClass = showGridlines
        ? isDark ? 'border-b border-r border-slate-800/80' : 'border-b border-r border-slate-200'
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
                height: `${heightPx}px`,
                backgroundColor: effectiveBg || (isFrozen ? (isDark ? '#020617' : '#ffffff') : undefined),
                color: effectiveColor,
                fontSize: cellData?.fontSize ? `${cellData.fontSize}px` : undefined,
                fontWeight: cellData?.bold ? '700' : undefined,
                fontStyle: cellData?.italic ? 'italic' : undefined,
                textDecoration: [cellData?.underline ? 'underline' : '', cellData?.strike ? 'line-through' : ''].filter(Boolean).join(' ') || undefined,
                zIndex: isEditing ? 38 : (frozenLeftPx !== null && frozenTopPx !== null ? 24 : isFrozen ? 18 : isSelected ? 12 : undefined),
                ...stickyStyle,
                ...borderCss,
                ...outlineStyle
            }}
            className={`relative p-0 select-none text-xs ${gridBorderClass} ${selectionTint}`}
        >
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

            {isEditing ? (
                <input
                    ref={localInputRef}
                    type="text"
                    value={editDraftValue}
                    onMouseDown={(e) => e.stopPropagation()}
                    onChange={(e) => {
                        onEditDraftChange(e.target.value, e.target.selectionStart);
                        onEditCaretChange?.(e.target.selectionStart);
                    }}
                    onClick={(e) => onEditCaretChange?.(e.currentTarget.selectionStart)}
                    onKeyUp={(e) => onEditCaretChange?.(e.currentTarget.selectionStart)}
                    onKeyDown={(e) => onInlineInputKeyDown?.(e)}
                    style={{
                        minWidth: '100%',
                        width: `${Math.max(widthPx, Math.min(440, (editDraftValue?.length || 8) * 8 + 24))}px`
                    }}
                    className={`absolute left-0 top-0 h-full px-1.5 text-xs font-mono focus:outline-none ring-2 ring-emerald-500 shadow-lg z-40 rounded-2xs ${
                        isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'
                    }`}
                />
            ) : fillPreviewVal !== undefined && fillPreviewVal !== '' ? (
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
                        cellData?.wrap === 'wrap' ? 'whitespace-pre-wrap break-words leading-tight' : 'whitespace-nowrap overflow-hidden text-ellipsis'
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
                        <span className="truncate w-full">{displayText}</span>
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
    prev.validationList === next.validationList &&
    prev.widthPx === next.widthPx &&
    prev.heightPx === next.heightPx
));

export default GridCell;
