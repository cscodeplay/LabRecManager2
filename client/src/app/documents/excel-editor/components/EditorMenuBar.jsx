'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
    FilePlus, FolderOpen, Save, Copy, Clock, Printer, Share2, Download,
    Undo2, Redo2, Scissors, ClipboardCopy, ClipboardPaste, Search, Navigation,
    Trash2, Grid, Eye, Maximize2, Snowflake, Columns, Rows, Plus, FileSpreadsheet,
    Link2, Image as ImageIcon, MessageSquare, BarChart2, Calendar, Clock3, Sigma,
    Bold, Italic, Underline, Strikethrough, AlignLeft, AlignCenter, AlignRight,
    AlignVerticalJustifyStart, AlignVerticalJustifyCenter, AlignVerticalJustifyEnd,
    WrapText, Combine, Sparkles, PaintBucket, Type, ArrowUpAZ, ArrowDownZA, Filter,
    ShieldCheck, Tags, ScissorsLineDashed, EyeOff, Database, RefreshCw, HelpCircle,
    Keyboard, BookOpen, Check, ChevronRight, Sun, Moon, Layers, Upload, FileText, Pencil,
    LayoutTemplate, Ruler, Sliders, Table2
} from 'lucide-react';

/**
 * WAI-ARIA compliant Menubar (role="menubar") with 100% option parity across
 * File, Edit, View, Insert, Format, Data, Tools, and Help menus.
 * Supports ArrowLeft/Right wrapping, hover switching while open, Escape close,
 * and viewport-clamped dropdowns/submenus.
 */
export default function EditorMenuBar({
    isDark,
    canEdit,
    canDownload,
    hasDocId,
    isAuthenticated,
    isDriveFile,
    // State indicators for checkboxes
    showGridlines,
    showFormulaBar,
    showHeaderFooterGuides,
    highlightFormulas,
    autoFilterActive,
    isFullscreen,
    densityMode,
    ribbonMode,
    zoomLevel,
    freezeRows,
    freezeCols,
    viewMode = 'normal',
    showRulers = true,
    showPageBreaksOverlay = false,
    activeCellData,
    formatPainterActive,
    // Menu Actions
    onNewBlankWorkbook,
    onOpenWelcomeHub,
    onTriggerLocalUpload,
    onOpenMediaFiles,
    onOpenGoogleDrive,
    onSave,
    onRename,
    onSaveAs,
    onMakeCopy,
    onOpenRevisions,
    onSaveNamedVersion,
    onOpenPrintPreview,
    onExportXlsx,
    onExportCsv,
    onOpenShare,
    onCloseActiveTab,
    // Edit actions
    onUndo,
    onRedo,
    onCut,
    onCopy,
    onPaste,
    onPasteSpecial,
    onFillDown,
    onFillRight,
    onOpenFindReplace,
    onFocusNameBox,
    onSelectAll,
    onClearSelection,
    onToggleSelectionCheckbox,
    // View actions
    onToggleGridlines,
    onToggleFormulaBar,
    onToggleHeaderFooterGuides,
    onToggleHighlightFormulas,
    onToggleAutoFilter,
    onSetZoom,
    onSetDensityMode,
    onToggleRibbonMode,
    onSetFreeze,
    onFreezeToSelection,
    onToggleFullscreen,
    onToggleTheme,
    onSetViewMode,
    onToggleRulers,
    onTogglePageBreaksOverlay,
    onOpenHeaderFooter,
    onOpenPrintMarginsView,
    // Insert actions
    onInsertRow,
    onInsertCol,
    onAppendColumns,
    onAppendRows,
    onAddSheet,
    onOpenHyperlinkModal,
    onOpenImageModal,
    onAddCommentAtCell,
    onCreateChartFromSelection,
    onInsertStamp,
    onAutoSum,
    onOpenShortcutsModal,
    // Format actions
    onApplyCellStyle,
    onApplyPreset,
    onApplyBorders,
    onAdjustDecimals,
    onToggleMerge,
    onToggleFormatPainter,
    onClearFormatting,
    onOpenCondFormatModal,
    onOpenValidationModal,
    // Data actions
    onSortColumn,
    onOpenNamedRangesModal,
    onOpenRemoveDuplicatesModal,
    onTrimWhitespace,
    onOpenSplitTextModal,
    onOpenDataEntryForm,
    onHideActiveRow,
    onHideActiveCol,
    onUnhideAllRowsCols,
    onOpenSchoolDataModal,
    onRecalculateAll,
    // Tools actions
    onToggleOfficeIntel,
    onToggleOfficeIntelSidebar,
    onToggleLabIntel,
    onToggleLabIntelSidebar,
    onToggleChartBuilder,
    onToggleCommentsDrawer,
    onOpenCommandPalette
}) {
    const [openMenuKey, setOpenMenuKey] = useState(null);
    const [openSubKey, setOpenSubKey] = useState(null);
    const [focusedIdx, setFocusedIdx] = useState(0);
    const [alignRight, setAlignRight] = useState(false);

    const barRef = useRef(null);
    const triggerRefs = useRef([]);
    const menuRef = useRef(null);

    const closeMenus = useCallback(() => {
        setOpenMenuKey(null);
        setOpenSubKey(null);
    }, []);

    useEffect(() => {
        if (!openMenuKey) return undefined;
        const onDocMouseDown = (e) => {
            if (barRef.current && !barRef.current.contains(e.target)) {
                closeMenus();
            }
        };
        document.addEventListener('mousedown', onDocMouseDown);
        return () => document.removeEventListener('mousedown', onDocMouseDown);
    }, [openMenuKey, closeMenus]);

    const openMenuByIndex = useCallback((idx, focusFirstItem = false) => {
        const trigger = triggerRefs.current[idx];
        const key = MENU_DEFS_ORDER[idx];
        setFocusedIdx(idx);
        setOpenMenuKey(key);
        setOpenSubKey(null);
        if (trigger && typeof window !== 'undefined') {
            const rect = trigger.getBoundingClientRect();
            setAlignRight(rect.left + 260 > window.innerWidth - 16);
        }
        if (focusFirstItem) {
            setTimeout(() => {
                const firstItem = menuRef.current?.querySelector('[role="menuitem"]:not([aria-disabled="true"]), [role="menuitemcheckbox"]:not([aria-disabled="true"])');
                firstItem?.focus();
            }, 0);
        }
    }, []);

    const menus = [
        {
            key: 'file',
            label: 'File',
            items: [
                { id: 'new-blank', label: 'New Blank Workbook', icon: FilePlus, onClick: onNewBlankWorkbook },
                { id: 'welcome', label: 'Templates & Welcome Hub...', icon: FileSpreadsheet, onClick: onOpenWelcomeHub },
                { type: 'sep' },
                { id: 'open-local', label: 'Open Local File (.xlsx / .csv)...', icon: Upload, onClick: onTriggerLocalUpload },
                { id: 'open-media', label: 'Open Office Media / Cloud File...', icon: FolderOpen, onClick: onOpenMediaFiles },
                { id: 'open-drive', label: 'Import from Google Drive...', icon: FolderOpen, onClick: onOpenGoogleDrive },
                { type: 'sep' },
                { id: 'save', label: 'Save Workbook', shortcut: 'Ctrl+S', icon: Save, disabled: !canEdit, onClick: onSave },
                { id: 'rename-wb', label: 'Rename Workbook...', icon: Pencil, disabled: !canEdit, onClick: onRename },
                { id: 'save-as', label: 'Save As / Save a Copy...', shortcut: 'Ctrl+Shift+S', icon: Copy, onClick: onSaveAs },
                { id: 'make-copy', label: 'Make a Copy (New Tab)', icon: Copy, onClick: onMakeCopy },
                { id: 'revisions', label: 'Version History...', icon: Clock, onClick: onOpenRevisions },
                { id: 'save-named-version', label: 'Name Current Version...', icon: Tags, disabled: !hasDocId || !isAuthenticated || !canEdit, onClick: onSaveNamedVersion },
                { type: 'sep' },
                { id: 'share', label: 'Share & Permissions...', icon: Share2, disabled: !isAuthenticated, onClick: onOpenShare },
                {
                    id: 'export-sub',
                    label: 'Download / Export',
                    icon: Download,
                    disabled: !canDownload,
                    children: [
                        { id: 'exp-xlsx', label: 'Microsoft Excel (.xlsx)', icon: FileSpreadsheet, onClick: onExportXlsx },
                        { id: 'exp-csv', label: 'Comma-Separated Values (.csv)', icon: FileText, onClick: onExportCsv }
                    ]
                },
                { id: 'print', label: 'Print Preview & Page Setup...', shortcut: 'Ctrl+P', icon: Printer, onClick: onOpenPrintPreview },
                { id: 'print-margins', label: 'Print Margins View...', icon: Sliders, onClick: onOpenPrintMarginsView },
                { id: 'file-hf', label: 'Headers & Footers...', icon: LayoutTemplate, onClick: onOpenHeaderFooter },
                { type: 'sep' },
                { id: 'close-tab', label: 'Close Active Workbook Tab', onClick: onCloseActiveTab }
            ]
        },
        {
            key: 'edit',
            label: 'Edit',
            items: [
                { id: 'undo', label: 'Undo', shortcut: 'Ctrl+Z', icon: Undo2, disabled: !canEdit, onClick: onUndo },
                { id: 'redo', label: 'Redo', shortcut: 'Ctrl+Y', icon: Redo2, disabled: !canEdit, onClick: onRedo },
                { type: 'sep' },
                { id: 'cut', label: 'Cut', shortcut: 'Ctrl+X', icon: Scissors, disabled: !canEdit, onClick: onCut },
                { id: 'copy', label: 'Copy', shortcut: 'Ctrl+C', icon: ClipboardCopy, onClick: onCopy },
                { id: 'paste', label: 'Paste', shortcut: 'Ctrl+V', icon: ClipboardPaste, disabled: !canEdit, onClick: onPaste },
                {
                    id: 'paste-special',
                    label: 'Paste Special',
                    icon: ClipboardPaste,
                    disabled: !canEdit,
                    children: [
                        { id: 'paste-vals', label: 'Paste Values Only', shortcut: 'Ctrl+Shift+V', onClick: () => onPasteSpecial('values') },
                        { id: 'paste-forms', label: 'Paste Formulas Only', shortcut: 'Ctrl+Alt+V', onClick: () => onPasteSpecial('formulas') }
                    ]
                },
                { type: 'sep' },
                { id: 'fill-down', label: 'Fill Down Selection', shortcut: 'Ctrl+D', disabled: !canEdit, onClick: onFillDown },
                { id: 'fill-right', label: 'Fill Right Selection', shortcut: 'Ctrl+R', disabled: !canEdit, onClick: onFillRight },
                { type: 'sep' },
                { id: 'find', label: 'Find & Replace...', shortcut: 'Ctrl+H', icon: Search, onClick: onOpenFindReplace },
                { id: 'goto', label: 'Go To Cell / Range...', shortcut: 'F5', icon: Navigation, onClick: onFocusNameBox },
                { id: 'select-all', label: 'Select Region / Sheet', shortcut: 'Ctrl+A', onClick: onSelectAll },
                { id: 'clear-cells', label: 'Clear Selection Contents', shortcut: 'Del', icon: Trash2, disabled: !canEdit, onClick: onClearSelection }
            ]
        },
        {
            key: 'view',
            label: 'View',
            items: [
                { id: 'view-normal', label: 'Normal View', shortcut: 'Ctrl+Alt+1', role: 'menuitemcheckbox', checked: viewMode === 'normal', icon: Table2, onClick: () => onSetViewMode?.('normal') },
                { id: 'view-page-layout', label: 'Page Layout View (Rulers, Margins, H/F)', shortcut: 'Ctrl+Alt+2', role: 'menuitemcheckbox', checked: viewMode === 'page_layout', icon: LayoutTemplate, onClick: () => onSetViewMode?.('page_layout') },
                { id: 'view-page-break', label: 'Page Break Preview', shortcut: 'Ctrl+Alt+3', role: 'menuitemcheckbox', checked: viewMode === 'page_break', icon: Scissors, onClick: () => onSetViewMode?.('page_break') },
                { id: 'view-print-margins', label: 'Print Margins View...', icon: Sliders, onClick: onOpenPrintMarginsView },
                { type: 'sep' },
                { id: 'view-rulers', label: 'Show Rulers', role: 'menuitemcheckbox', checked: Boolean(showRulers), icon: Ruler, onClick: onToggleRulers },
                { id: 'view-page-breaks-grid', label: 'Show Page Break Lines', role: 'menuitemcheckbox', checked: Boolean(showPageBreaksOverlay), onClick: onTogglePageBreaksOverlay },
                { id: 'gridlines', label: 'Show Gridlines', role: 'menuitemcheckbox', checked: showGridlines, icon: Grid, onClick: onToggleGridlines },
                { id: 'formula-bar', label: 'Show Formula Bar', role: 'menuitemcheckbox', checked: showFormulaBar, icon: Eye, onClick: onToggleFormulaBar },
                { id: 'hf-guides', label: 'Show Header & Footer', role: 'menuitemcheckbox', checked: showHeaderFooterGuides, onClick: onToggleHeaderFooterGuides },
                { id: 'edit-hf', label: 'Customize Headers & Footers...', icon: LayoutTemplate, onClick: onOpenHeaderFooter },
                { id: 'hl-formulas', label: 'Highlight Formula Cells', role: 'menuitemcheckbox', checked: highlightFormulas, onClick: onToggleHighlightFormulas },
                { id: 'auto-filter-view', label: 'Row 1 AutoFilter Arrows', shortcut: 'Ctrl+Shift+L', role: 'menuitemcheckbox', checked: autoFilterActive, icon: Filter, onClick: onToggleAutoFilter },
                { type: 'sep' },
                {
                    id: 'freeze-sub',
                    label: 'Freeze Panes',
                    icon: Snowflake,
                    children: [
                        { id: 'frz-none', label: 'No Rows or Columns Frozen', checked: freezeRows === 0 && freezeCols === 0, onClick: () => onSetFreeze(0, 0) },
                        { id: 'frz-row1', label: 'Freeze Header Row (Row 1)', checked: freezeRows === 1 && freezeCols === 0, onClick: () => onSetFreeze(1, 0) },
                        { id: 'frz-col1', label: 'Freeze First Column (Col A)', checked: freezeCols === 1 && freezeRows === 0, onClick: () => onSetFreeze(0, 1) },
                        { id: 'frz-both', label: 'Freeze Row 1 & Column A', checked: freezeRows === 1 && freezeCols === 1, onClick: () => onSetFreeze(1, 1) },
                        { id: 'frz-cursor', label: 'Freeze Up To Active Cell', onClick: onFreezeToSelection }
                    ]
                },
                {
                    id: 'zoom-sub',
                    label: `Zoom (${zoomLevel}%)`,
                    children: [50, 75, 100, 125, 150, 200].map((z) => ({
                        id: `zoom-${z}`,
                        label: `${z}%`,
                        checked: zoomLevel === z,
                        onClick: () => onSetZoom(z)
                    }))
                },
                {
                    id: 'density-sub',
                    label: `Grid Density (${densityMode === 'compact' ? 'Compact' : 'Comfortable'})`,
                    children: [
                        { id: 'dens-comf', label: 'Comfortable (28px rows)', checked: densityMode !== 'compact', onClick: () => onSetDensityMode('comfortable') },
                        { id: 'dens-comp', label: 'Compact (22px rows)', checked: densityMode === 'compact', onClick: () => onSetDensityMode('compact') }
                    ]
                },
                { type: 'sep' },
                { id: 'theme-toggle', label: isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode', icon: isDark ? Sun : Moon, onClick: onToggleTheme },
                ...(onToggleRibbonMode ? [{
                    id: 'ribbon-mode',
                    label: ribbonMode === 'classic' ? 'Use Simplified Ribbon' : 'Use Classic Grouped Ribbon',
                    role: 'menuitemcheckbox',
                    checked: ribbonMode === 'classic',
                    onClick: onToggleRibbonMode
                }] : []),
                { id: 'fullscreen', label: 'Fullscreen Workspace', role: 'menuitemcheckbox', checked: isFullscreen, icon: Maximize2, onClick: onToggleFullscreen }
            ]
        },
        {
            key: 'insert',
            label: 'Insert',
            items: [
                { id: 'ins-row-above', label: 'Row Above Active Cell', icon: Rows, disabled: !canEdit, onClick: () => onInsertRow(0) },
                { id: 'ins-row-below', label: 'Row Below Active Cell', icon: Rows, disabled: !canEdit, onClick: () => onInsertRow(1) },
                { id: 'ins-col-left', label: 'Column Left of Active Cell', icon: Columns, disabled: !canEdit, onClick: () => onInsertCol(0) },
                { id: 'ins-col-right', label: 'Column Right of Active Cell', icon: Columns, disabled: !canEdit, onClick: () => onInsertCol(1) },
                { id: 'ins-26-cols', label: 'Append 26 Columns (Grid Width)', icon: Plus, disabled: !canEdit, onClick: () => onAppendColumns(26) },
                { id: 'ins-100-rows', label: 'Append 100 Rows', icon: Plus, disabled: !canEdit, onClick: () => onAppendRows(100) },
                { id: 'ins-sheet', label: 'New Worksheet Tab', shortcut: 'Shift+F11', icon: FileSpreadsheet, disabled: !canEdit, onClick: onAddSheet },
                { type: 'sep' },
                { id: 'ins-checkbox', label: 'Checkbox in Selection', disabled: !canEdit, onClick: onToggleSelectionCheckbox },
                { id: 'ins-link', label: 'Cell Hyperlink...', icon: Link2, disabled: !canEdit, onClick: onOpenHyperlinkModal },
                { id: 'ins-image', label: 'Image into Cell...', icon: ImageIcon, disabled: !canEdit, onClick: onOpenImageModal },
                { id: 'ins-comment', label: 'Cell Comment...', shortcut: 'Ctrl+Alt+M', icon: MessageSquare, disabled: !hasDocId, onClick: onAddCommentAtCell },
                { id: 'ins-chart', label: 'Embedded Chart from Selection', icon: BarChart2, onClick: onCreateChartFromSelection },
                { type: 'sep' },
                { id: 'ins-autosum', label: 'AutoSum Formula (SUM)', shortcut: 'Alt+=', icon: Sigma, disabled: !canEdit, onClick: onAutoSum },
                { id: 'ins-date', label: 'Current Date Stamp', shortcut: 'Ctrl+;', icon: Calendar, disabled: !canEdit, onClick: () => onInsertStamp('date') },
                { id: 'ins-time', label: 'Current Time Stamp', shortcut: 'Ctrl+Shift+;', icon: Clock3, disabled: !canEdit, onClick: () => onInsertStamp('time') },
                { type: 'sep' },
                { id: 'ins-hf', label: 'Header & Footer...', icon: LayoutTemplate, disabled: !canEdit, onClick: onOpenHeaderFooter }
            ]
        },
        {
            key: 'format',
            label: 'Format',
            items: [
                {
                    id: 'fmt-num',
                    label: 'Number & Currency Format',
                    disabled: !canEdit,
                    children: [
                        { id: 'num-gen', label: 'General (Auto)', onClick: () => onApplyCellStyle({ numFormat: 'general' }) },
                        { id: 'num-dec', label: 'Number (1,234.56)', onClick: () => onApplyCellStyle({ numFormat: 'number' }) },
                        { id: 'num-inr', label: 'Currency INR (₹)', onClick: () => onApplyCellStyle({ numFormat: 'currency_inr' }) },
                        { id: 'num-lakh', label: 'Indian Lakhs / Crores', onClick: () => onApplyCellStyle({ numFormat: 'lakhs' }) },
                        { id: 'num-usd', label: 'Currency USD ($)', onClick: () => onApplyCellStyle({ numFormat: 'currency_usd' }) },
                        { id: 'num-eur', label: 'Currency EUR (€)', onClick: () => onApplyCellStyle({ numFormat: 'currency_eur' }) },
                        { id: 'num-pct', label: 'Percent (%)', shortcut: 'Ctrl+Shift+5', onClick: () => onApplyCellStyle({ numFormat: 'percent' }) },
                        { id: 'num-date', label: 'Date (DD MMM YYYY)', onClick: () => onApplyCellStyle({ numFormat: 'date' }) }
                    ]
                },
                { id: 'dec-inc', label: 'Increase Decimal Places (.00)', disabled: !canEdit, onClick: () => onAdjustDecimals(1) },
                { id: 'dec-dec', label: 'Decrease Decimal Places (.0)', disabled: !canEdit, onClick: () => onAdjustDecimals(-1) },
                { type: 'sep' },
                { id: 'fmt-bold', label: 'Bold', shortcut: 'Ctrl+B', role: 'menuitemcheckbox', checked: Boolean(activeCellData?.bold), icon: Bold, disabled: !canEdit, onClick: () => onApplyCellStyle({ bold: !activeCellData?.bold }) },
                { id: 'fmt-italic', label: 'Italic', shortcut: 'Ctrl+I', role: 'menuitemcheckbox', checked: Boolean(activeCellData?.italic), icon: Italic, disabled: !canEdit, onClick: () => onApplyCellStyle({ italic: !activeCellData?.italic }) },
                { id: 'fmt-underline', label: 'Underline', shortcut: 'Ctrl+U', role: 'menuitemcheckbox', checked: Boolean(activeCellData?.underline), icon: Underline, disabled: !canEdit, onClick: () => onApplyCellStyle({ underline: !activeCellData?.underline }) },
                { id: 'fmt-strike', label: 'Strikethrough', shortcut: 'Ctrl+5', role: 'menuitemcheckbox', checked: Boolean(activeCellData?.strike), icon: Strikethrough, disabled: !canEdit, onClick: () => onApplyCellStyle({ strike: !activeCellData?.strike }) },
                {
                    id: 'fmt-fontsize',
                    label: `Font Size (${activeCellData?.fontSize || 12}px)`,
                    icon: Type,
                    disabled: !canEdit,
                    children: ['10', '11', '12', '14', '16', '18', '20', '24'].map((sz) => ({
                        id: `fs-${sz}`,
                        label: `${sz}px`,
                        checked: String(activeCellData?.fontSize || 12) === sz,
                        onClick: () => onApplyCellStyle({ fontSize: sz })
                    }))
                },
                {
                    id: 'fmt-align',
                    label: 'Horizontal & Vertical Alignment',
                    icon: AlignLeft,
                    disabled: !canEdit,
                    children: [
                        { id: 'al-left', label: 'Align Left', icon: AlignLeft, onClick: () => onApplyCellStyle({ align: 'left' }) },
                        { id: 'al-center', label: 'Align Center', icon: AlignCenter, onClick: () => onApplyCellStyle({ align: 'center' }) },
                        { id: 'al-right', label: 'Align Right', icon: AlignRight, onClick: () => onApplyCellStyle({ align: 'right' }) },
                        { type: 'sep' },
                        { id: 'va-top', label: 'Vertical Top', icon: AlignVerticalJustifyStart, onClick: () => onApplyCellStyle({ vAlign: 'top' }) },
                        { id: 'va-middle', label: 'Vertical Middle', icon: AlignVerticalJustifyCenter, onClick: () => onApplyCellStyle({ vAlign: 'middle' }) },
                        { id: 'va-bottom', label: 'Vertical Bottom', icon: AlignVerticalJustifyEnd, onClick: () => onApplyCellStyle({ vAlign: 'bottom' }) }
                    ]
                },
                { id: 'fmt-wrap', label: 'Wrap Text', role: 'menuitemcheckbox', checked: activeCellData?.wrap === 'wrap', icon: WrapText, disabled: !canEdit, onClick: () => onApplyCellStyle({ wrap: activeCellData?.wrap === 'wrap' ? 'clip' : 'wrap' }) },
                { id: 'fmt-merge', label: activeCellData?.colSpan > 1 || activeCellData?.rowSpan > 1 ? 'Unmerge Cells' : 'Merge Selected Cells', icon: Combine, disabled: !canEdit, onClick: onToggleMerge },
                {
                    id: 'fmt-borders',
                    label: 'Cell Borders',
                    disabled: !canEdit,
                    children: [
                        { id: 'brd-all', label: 'All Borders', onClick: () => onApplyBorders('all') },
                        { id: 'brd-outer', label: 'Outside Borders', onClick: () => onApplyBorders('outer') },
                        { id: 'brd-thick-outer', label: 'Thick Outside Box Border', onClick: () => onApplyBorders('thick-outer') },
                        { id: 'brd-inside-h', label: 'Inside Horizontal Borders', onClick: () => onApplyBorders('inside-h') },
                        { id: 'brd-inside-v', label: 'Inside Vertical Borders', onClick: () => onApplyBorders('inside-v') },
                        { type: 'sep' },
                        { id: 'brd-bottom', label: 'Bottom Border', onClick: () => onApplyBorders('bottom') },
                        { id: 'brd-top', label: 'Top Border', onClick: () => onApplyBorders('top') },
                        { id: 'brd-left', label: 'Left Border', onClick: () => onApplyBorders('left') },
                        { id: 'brd-right', label: 'Right Border', onClick: () => onApplyBorders('right') },
                        { id: 'brd-top-bottom', label: 'Top & Bottom Border', onClick: () => onApplyBorders('top-bottom') },
                        { id: 'brd-thick', label: 'Thick Bottom Border', onClick: () => onApplyBorders('thick-bottom') },
                        { id: 'brd-double', label: 'Top & Double Bottom Border', onClick: () => onApplyBorders('top-double-bottom') },
                        { type: 'sep' },
                        { id: 'brd-none', label: 'No Border (Clear)', onClick: () => onApplyBorders('none') }
                    ]
                },
                {
                    id: 'fmt-presets',
                    label: 'Quick Cell Presets',
                    icon: PaintBucket,
                    disabled: !canEdit,
                    children: [
                        { id: 'pre-hdr', label: 'Table Header Style', onClick: () => onApplyPreset('header') },
                        { id: 'pre-acc', label: 'Accent Indigo Highlight', onClick: () => onApplyPreset('accent') },
                        { id: 'pre-good', label: 'Pass / Good Green', onClick: () => onApplyPreset('good') },
                        { id: 'pre-warn', label: 'Warning / Flag Amber', onClick: () => onApplyPreset('warn') },
                        { id: 'pre-reset', label: 'Reset Default Style', onClick: () => onApplyPreset('reset') }
                    ]
                },
                { type: 'sep' },
                { id: 'fmt-painter', label: 'Format Painter', role: 'menuitemcheckbox', checked: formatPainterActive, disabled: !canEdit, onClick: onToggleFormatPainter },
                { id: 'fmt-cond', label: 'Conditional Formatting Rules...', icon: Layers, disabled: !canEdit, onClick: onOpenCondFormatModal },
                { id: 'fmt-clear', label: 'Clear All Formatting', disabled: !canEdit, onClick: onClearFormatting }
            ]
        },
        {
            key: 'data',
            label: 'Data',
            items: [
                { id: 'sort-az', label: 'Sort Sheet by Active Column (A → Z)', icon: ArrowUpAZ, disabled: !canEdit, onClick: () => onSortColumn('asc') },
                { id: 'sort-za', label: 'Sort Sheet by Active Column (Z → A)', icon: ArrowDownZA, disabled: !canEdit, onClick: () => onSortColumn('desc') },
                { id: 'autofilter', label: 'Toggle Row 1 AutoFilter', shortcut: 'Ctrl+Shift+L', role: 'menuitemcheckbox', checked: autoFilterActive, icon: Filter, onClick: onToggleAutoFilter },
                { type: 'sep' },
                { id: 'validation', label: 'Data Validation Rules...', icon: ShieldCheck, disabled: !canEdit, onClick: onOpenValidationModal },
                { id: 'named-ranges', label: 'Named Ranges Manager...', icon: Tags, disabled: !canEdit, onClick: onOpenNamedRangesModal },
                { id: 'remove-dups', label: 'Remove Duplicate Rows...', icon: Trash2, disabled: !canEdit, onClick: onOpenRemoveDuplicatesModal },
                { id: 'trim-ws', label: 'Trim Whitespace in Selection', disabled: !canEdit, onClick: onTrimWhitespace },
                { id: 'split-text', label: 'Split Text to Columns...', icon: ScissorsLineDashed, disabled: !canEdit, onClick: onOpenSplitTextModal },
                { id: 'data-entry-form', label: 'Data Entry Form (Record View)...', icon: Layers, disabled: !canEdit, onClick: onOpenDataEntryForm },
                { type: 'sep' },
                { id: 'hide-row', label: 'Hide Active Row', icon: EyeOff, disabled: !canEdit, onClick: onHideActiveRow },
                { id: 'hide-col', label: 'Hide Active Column', icon: EyeOff, disabled: !canEdit, onClick: onHideActiveCol },
                { id: 'unhide-all', label: 'Unhide All Hidden Rows & Columns', icon: Eye, disabled: !canEdit, onClick: onUnhideAllRowsCols },
                { type: 'sep' },
                { id: 'school-data', label: 'Import Institution / Lab Dataset...', icon: Database, disabled: !isAuthenticated || !canEdit, onClick: onOpenSchoolDataModal },
                { id: 'recalc', label: 'Recalculate Workbook Formulas', shortcut: 'F9', icon: RefreshCw, onClick: onRecalculateAll }
            ]
        },
        {
            key: 'tools',
            label: 'Tools',
            items: [
                { id: 'officeintel-bar', label: 'OfficeIntel Quick Command Bar', shortcut: 'Ctrl+K', icon: Sparkles, disabled: !canEdit, onClick: onToggleOfficeIntel || onToggleLabIntel },
                { id: 'officeintel-side', label: 'OfficeIntel Analyst & Tables...', icon: Sparkles, onClick: onToggleOfficeIntelSidebar || onToggleLabIntelSidebar },
                { id: 'chart-side', label: 'Chart Builder & Inspector...', icon: BarChart2, onClick: onToggleChartBuilder },
                { id: 'comments-drawer', label: 'Comments & Discussions...', icon: MessageSquare, disabled: !hasDocId, onClick: onToggleCommentsDrawer }
            ]
        },
        {
            key: 'help',
            label: 'Help',
            items: [
                ...(onOpenCommandPalette ? [{ id: 'tell-me', label: 'Tell Me (Search Commands)...', shortcut: 'Alt+Q', icon: Search, onClick: onOpenCommandPalette }] : []),
                { id: 'shortcuts', label: 'Keyboard Shortcuts & Function Catalog', shortcut: 'Shift+?', icon: Keyboard, onClick: onOpenShortcutsModal },
                { id: 'welcome-help', label: 'Open LabSheets Welcome Hub & Templates', icon: BookOpen, onClick: onOpenWelcomeHub }
            ]
        }
    ];

    const handleTriggerKeyDown = (e, idx) => {
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            const next = (idx + 1) % menus.length;
            setFocusedIdx(next);
            triggerRefs.current[next]?.focus();
            if (openMenuKey) openMenuByIndex(next, false);
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            const prev = (idx - 1 + menus.length) % menus.length;
            setFocusedIdx(prev);
            triggerRefs.current[prev]?.focus();
            if (openMenuKey) openMenuByIndex(prev, false);
        } else if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openMenuByIndex(idx, true);
        } else if (e.key === 'Escape' && openMenuKey) {
            e.preventDefault();
            closeMenus();
        }
    };

    const handleMenuKeyDown = (e) => {
        const items = Array.from(
            menuRef.current?.querySelectorAll(':scope > div > [role="menuitem"], :scope > div > [role="menuitemcheckbox"]') || []
        );
        const curIdx = items.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            const next = items[(curIdx + 1) % items.length];
            next?.focus();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            const prev = items[(curIdx - 1 + items.length) % items.length];
            prev?.focus();
        } else if (e.key === 'ArrowRight') {
            const subTrigger = document.activeElement?.dataset?.hasSubmenu === 'true';
            if (subTrigger) {
                e.preventDefault();
                setOpenSubKey(document.activeElement.dataset.itemId);
            } else {
                e.preventDefault();
                const curMenuIdx = MENU_DEFS_ORDER.indexOf(openMenuKey);
                const nextIdx = (curMenuIdx + 1) % menus.length;
                openMenuByIndex(nextIdx, true);
            }
        } else if (e.key === 'ArrowLeft') {
            if (openSubKey) {
                e.preventDefault();
                setOpenSubKey(null);
            } else {
                e.preventDefault();
                const curMenuIdx = MENU_DEFS_ORDER.indexOf(openMenuKey);
                const prevIdx = (curMenuIdx - 1 + menus.length) % menus.length;
                openMenuByIndex(prevIdx, true);
            }
        } else if (e.key === 'Escape') {
            e.preventDefault();
            const idx = MENU_DEFS_ORDER.indexOf(openMenuKey);
            closeMenus();
            if (idx >= 0) triggerRefs.current[idx]?.focus();
        }
    };

    const activeMenu = menus.find((m) => m.key === openMenuKey);

    return (
        <div
            ref={barRef}
            role="menubar"
            aria-label="Spreadsheet menus"
            className={`px-3 py-1 border-b flex items-center gap-0.5 text-xs select-none relative z-[60] shrink-0 ${
                isDark ? 'bg-slate-900/90 border-slate-800 text-slate-300' : 'bg-slate-50/90 border-slate-200 text-slate-700'
            }`}
        >
            {menus.map((menu, idx) => {
                const isOpen = openMenuKey === menu.key;
                return (
                    <div key={menu.key} className="relative">
                        <button
                            ref={(el) => { triggerRefs.current[idx] = el; }}
                            type="button"
                            role="menuitem"
                            aria-haspopup="menu"
                            aria-expanded={isOpen}
                            tabIndex={focusedIdx === idx ? 0 : -1}
                            onClick={() => {
                                if (isOpen) closeMenus();
                                else openMenuByIndex(idx, false);
                            }}
                            onMouseEnter={() => {
                                if (openMenuKey && openMenuKey !== menu.key) {
                                    openMenuByIndex(idx, false);
                                }
                            }}
                            onKeyDown={(e) => handleTriggerKeyDown(e, idx)}
                            className={`px-2.5 py-1 rounded-md font-medium transition ${
                                isOpen
                                    ? isDark ? 'bg-slate-800 text-white' : 'bg-white text-slate-900 shadow-2xs ring-1 ring-slate-200'
                                    : isDark ? 'hover:bg-slate-800/70 hover:text-white' : 'hover:bg-slate-200/70 hover:text-slate-900'
                            }`}
                        >
                            {menu.label}
                        </button>

                        {isOpen && activeMenu?.key === menu.key && (
                            <div
                                ref={menuRef}
                                role="menu"
                                aria-label={`${menu.label} menu`}
                                onKeyDown={handleMenuKeyDown}
                                className={`absolute top-full mt-1 w-64 max-h-[72vh] overflow-y-auto rounded-xl border shadow-2xl py-1.5 z-50 ${
                                    alignRight ? 'right-0' : 'left-0'
                                } ${
                                    isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                                }`}
                            >
                                {menu.items.map((item, i) => {
                                    if (item.type === 'sep') {
                                        return (
                                            <div
                                                key={`sep-${i}`}
                                                role="separator"
                                                className={`my-1 h-px ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}
                                            />
                                        );
                                    }
                                    const Icon = item.icon;
                                    const hasSub = Array.isArray(item.children) && item.children.length > 0;
                                    const subOpen = hasSub && openSubKey === item.id;
                                    const isDisabled = Boolean(item.disabled);
                                    const roleAttr = item.role || 'menuitem';

                                    return (
                                        <div
                                            key={item.id}
                                            className="relative"
                                            onMouseEnter={() => setOpenSubKey(hasSub ? item.id : null)}
                                        >
                                            <button
                                                type="button"
                                                role={roleAttr}
                                                aria-checked={roleAttr === 'menuitemcheckbox' ? Boolean(item.checked) : undefined}
                                                aria-disabled={isDisabled}
                                                aria-haspopup={hasSub ? 'menu' : undefined}
                                                aria-expanded={hasSub ? subOpen : undefined}
                                                data-has-submenu={hasSub ? 'true' : 'false'}
                                                data-item-id={item.id}
                                                onClick={() => {
                                                    if (isDisabled) return;
                                                    if (hasSub) {
                                                        setOpenSubKey(subOpen ? null : item.id);
                                                        return;
                                                    }
                                                    item.onClick?.();
                                                    closeMenus();
                                                }}
                                                className={`w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 text-xs transition ${
                                                    isDisabled
                                                        ? 'opacity-40 cursor-not-allowed'
                                                        : isDark ? 'hover:bg-slate-800 focus:bg-slate-800 focus:outline-none' : 'hover:bg-slate-100 focus:bg-slate-100 focus:outline-none'
                                                }`}
                                            >
                                                <span className="flex items-center gap-2 min-w-0">
                                                    <span className="w-4 flex items-center justify-center shrink-0">
                                                        {item.checked ? (
                                                            <Check size={13} className="text-emerald-500" />
                                                        ) : Icon ? (
                                                            <Icon size={13} className={isDark ? 'text-slate-400' : 'text-slate-500'} />
                                                        ) : null}
                                                    </span>
                                                    <span className="truncate">{item.label}</span>
                                                </span>
                                                <span className="flex items-center gap-1 shrink-0">
                                                    {item.shortcut && (
                                                        <span className={`text-[10px] font-mono ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                                                            {item.shortcut}
                                                        </span>
                                                    )}
                                                    {hasSub && <ChevronRight size={12} className="opacity-60" />}
                                                </span>
                                            </button>

                                            {subOpen && (
                                                <div
                                                    role="menu"
                                                    className={`mt-0.5 mx-1.5 mb-1 pl-2 rounded-lg border py-1 ${
                                                        isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
                                                    }`}
                                                >
                                                    {item.children.map((sub, si) => {
                                                        if (sub.type === 'sep') {
                                                            return <div key={`subsep-${si}`} className={`my-1 h-px ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />;
                                                        }
                                                        const SubIcon = sub.icon;
                                                        return (
                                                            <button
                                                                key={sub.id}
                                                                type="button"
                                                                role={sub.checked !== undefined ? 'menuitemcheckbox' : 'menuitem'}
                                                                aria-checked={sub.checked !== undefined ? Boolean(sub.checked) : undefined}
                                                                onClick={() => {
                                                                    sub.onClick?.();
                                                                    closeMenus();
                                                                }}
                                                                className={`w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2 text-[11px] rounded transition ${
                                                                    isDark ? 'hover:bg-slate-800 text-slate-200' : 'hover:bg-white text-slate-700'
                                                                }`}
                                                            >
                                                                <span className="flex items-center gap-2 truncate">
                                                                    <span className="w-3.5 flex items-center justify-center shrink-0">
                                                                        {sub.checked ? (
                                                                            <Check size={12} className="text-emerald-500" />
                                                                        ) : SubIcon ? (
                                                                            <SubIcon size={12} className="opacity-70" />
                                                                        ) : null}
                                                                    </span>
                                                                    <span className="truncate">{sub.label}</span>
                                                                </span>
                                                                {sub.shortcut && (
                                                                    <span className="text-[9px] font-mono opacity-55">{sub.shortcut}</span>
                                                                )}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

const MENU_DEFS_ORDER = ['file', 'edit', 'view', 'insert', 'format', 'data', 'tools', 'help'];
