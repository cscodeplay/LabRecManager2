'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    X, Printer, Download, LayoutTemplate, ZoomIn, ZoomOut,
    FileSpreadsheet, FileText, Presentation, Grid, Rows, Sliders, Ruler
} from 'lucide-react';
import DOMPurify from 'dompurify';
import { formatDateLocale } from '@/lib/localeUtils';
import {
    MM_TO_PX,
    MARGIN_PRESETS_MM,
    EXCEL_HF_PRESETS,
    createDefaultPrintSettings,
    normalizeHeaderFooterConfig,
    parsePageRange,
    resolveEffectiveMarginsMm,
    getPaperDimensionsPx,
    computeSheetPrintPages,
    getEffectiveSheetHeaderFooter,
    resolvePageHeaderFooterBands,
    isLightHexColor
} from '@/lib/officePrintShareUtils';
import InteractiveMarginsOverlay from '@/app/documents/excel-editor/components/SheetRulersAndMarginsOverlay';

export default function OfficePrintPreviewDialog({
    isOpen,
    onClose,
    appType = 'word', // 'excel' | 'word' | 'slides'
    title = 'Untitled Document',
    printSettings,
    onChangePrintSettings,
    headerFooter,
    onChangeHeaderFooter,
    onOpenHeaderFooter,
    onPrintSystem,
    onExportPdf,
    exportingPdf = false,
    isDark = false,
    previewMeta = {},
    initialShowMargins = false,
    onSwitchViewMode,
    onDragExcelColWidth
}) {
    const { t } = useTranslation(['office', 'common']);
    const [previewZoom, setPreviewZoom] = useState(0.85);
    const [showMarginsView, setShowMarginsView] = useState(() => Boolean(initialShowMargins || printSettings?.showMarginsOverlay));

    useEffect(() => {
        if (isOpen) {
            setShowMarginsView(Boolean(initialShowMargins || printSettings?.showMarginsOverlay));
        }
    }, [isOpen, initialShowMargins, printSettings?.showMarginsOverlay]);

    const settings = useMemo(
        () => ({ ...createDefaultPrintSettings(appType), ...(printSettings || {}) }),
        [appType, printSettings]
    );
    const hf = useMemo(
        () => normalizeHeaderFooterConfig(headerFooter, title),
        [headerFooter, title]
    );

    const updateSetting = (patch) => {
        onChangePrintSettings?.({ ...settings, ...patch });
    };

    const marginsMm = useMemo(() => resolveEffectiveMarginsMm(settings), [settings]);
    const marginCssMap = {
        narrow: '10mm',
        normal: '18mm',
        wide: '25mm',
        custom: `${Math.round(marginsMm.topMm)}mm ${Math.round(marginsMm.rightMm)}mm ${Math.round(marginsMm.bottomMm)}mm ${Math.round(marginsMm.leftMm)}mm`
    };
    const marginPadPx = {
        top: Math.round(marginsMm.topMm * MM_TO_PX),
        bottom: Math.round(marginsMm.bottomMm * MM_TO_PX),
        left: Math.round(marginsMm.leftMm * MM_TO_PX),
        right: Math.round(marginsMm.rightMm * MM_TO_PX),
        header: Math.round(marginsMm.headerMm * MM_TO_PX),
        footer: Math.round(marginsMm.footerMm * MM_TO_PX)
    };

    // Excel paginated calculation using shared computeSheetPrintPages engine (1:1 with Page Layout View)
    const excelPreviewSheets = useMemo(() => {
        if (appType !== 'excel') return [];
        const allSheets = Array.isArray(previewMeta.sheets) ? previewMeta.sheets : [];
        if (allSheets.length === 0) return [];
        const activeIdx = Math.max(0, previewMeta.activeSheetIndex || 0);
        const list = settings.scope === 'workbook'
            ? allSheets.filter((s) => !s.hidden)
            : [allSheets[activeIdx] || allSheets[0]];

        const outPages = [];
        list.forEach((sheet) => {
            const plan = computeSheetPrintPages(sheet, settings, { selectionRange: previewMeta.selectionRange });
            plan.pages.forEach((pg) => {
                outPages.push({
                    sheet,
                    name: sheet.name || 'Sheet1',
                    cells: sheet.cells || {},
                    colWidths: sheet.colWidths || {},
                    rowHeights: sheet.rowHeights || {},
                    ...pg
                });
            });
        });
        return outPages;
    }, [appType, previewMeta.sheets, previewMeta.activeSheetIndex, previewMeta.selectionRange, settings]);

    // Word segments for preview
    const wordSegments = useMemo(() => {
        if (appType !== 'word') return [];
        const rawHtml = String(previewMeta.htmlContent || '<p>Document is empty.</p>');
        const safe = DOMPurify.sanitize(rawHtml);
        const parts = safe.split(/<div[^>]*class="[^"]*doc-page-break[^"]*"[^>]*>[\s\S]*?<\/div>/i);
        const segments = parts.map((p) => p.trim()).filter(Boolean);
        return segments.length > 0 ? segments : [safe];
    }, [appType, previewMeta.htmlContent]);

    // Slides list for preview
    const filteredSlides = useMemo(() => {
        if (appType !== 'slides') return [];
        const list = Array.isArray(previewMeta.slides) ? previewMeta.slides : [];
        if (settings.scope === 'current') {
            const idx = Math.max(0, Math.min(list.length - 1, previewMeta.currentSlideIndex || 0));
            return list[idx] ? [{ slide: list[idx], num: idx + 1 }] : [];
        }
        const visible = list
            .map((slide, idx) => ({ slide, num: idx + 1 }))
            .filter(({ slide }) => settings.includeHiddenSlides || !slide.hidden);
        if (settings.scope === 'custom' && settings.customRange) {
            const allowed = new Set(parsePageRange(settings.customRange, visible.length));
            return visible.filter((_, i) => allowed.has(i + 1));
        }
        return visible;
    }, [appType, previewMeta.slides, previewMeta.currentSlideIndex, settings.scope, settings.includeHiddenSlides, settings.customRange]);

    const slideHandoutPages = useMemo(() => {
        if (appType !== 'slides') return [];
        const perPage = settings.handoutLayout === 'handout6' ? 6
            : settings.handoutLayout === 'handout4' ? 4
            : settings.handoutLayout === 'handout2' ? 2 : 1;
        const pages = [];
        for (let i = 0; i < filteredSlides.length; i += perPage) {
            pages.push(filteredSlides.slice(i, i + perPage));
        }
        return pages;
    }, [appType, filteredSlides, settings.handoutLayout]);

    if (!isOpen) return null;

    const surfaceCls = isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900';
    const panelCls = isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200';
    const inputCls = isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-300 text-slate-900';
    const mutedCls = isDark ? 'text-slate-400' : 'text-slate-500';
    const paperDims = getPaperDimensionsPx(settings.pageSize || 'A4', settings.orientation || 'landscape');
    const pageAspectStyle = {
        width: paperDims.widthPx,
        minHeight: paperDims.heightPx
    };

    const colLetter = (idx) => {
        let s = '';
        let n = idx;
        while (n >= 0) {
            s = String.fromCharCode((n % 26) + 65) + s;
            n = Math.floor(n / 26) - 1;
        }
        return s;
    };

    const formatRangeLabel = (sel) => {
        if (!sel) return 'A1';
        if (typeof sel === 'string') return sel || 'A1';
        if (sel.start && sel.end) {
            return sel.start === sel.end ? String(sel.start) : `${sel.start}:${sel.end}`;
        }
        return String(sel.start || 'A1');
    };

    const triggerSystemPrint = () => {
        if (typeof document !== 'undefined') {
            const root = document.documentElement;
            root.style.setProperty('--office-print-size', `${settings.pageSize} ${settings.orientation}`);
            root.style.setProperty('--office-print-margin', marginCssMap[settings.margins] || '14mm');
        }
        onPrintSystem?.(settings);
    };

    const AppBadgeIcon = appType === 'excel' ? FileSpreadsheet : appType === 'slides' ? Presentation : FileText;

    return (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-xs office-print-dialog-backdrop">
            {appType === 'excel' && (
                <style>{`
                    @media print {
                        @page { size: ${settings.pageSize || 'A4'} ${settings.orientation || 'landscape'}; margin: 0; }
                        body * { visibility: hidden !important; }
                        .office-excel-print-stage, .office-excel-print-stage * { visibility: visible !important; }
                        .office-print-dialog-backdrop, .office-print-dialog-shell {
                            position: static !important;
                            inset: auto !important;
                            width: auto !important;
                            height: auto !important;
                            max-width: none !important;
                            max-height: none !important;
                            overflow: visible !important;
                            background: transparent !important;
                            border: none !important;
                            box-shadow: none !important;
                            padding: 0 !important;
                            display: block !important;
                        }
                        .office-excel-print-stage {
                            position: absolute !important;
                            left: 0 !important;
                            top: 0 !important;
                            width: 100% !important;
                            overflow: visible !important;
                            padding: 0 !important;
                            background: #ffffff !important;
                            display: block !important;
                        }
                        .office-excel-print-wrap {
                            width: auto !important;
                            min-height: auto !important;
                        }
                        .office-excel-print-card {
                            transform: none !important;
                            margin: 0 auto !important;
                            box-shadow: none !important;
                            page-break-after: always;
                            break-after: page;
                        }
                        .office-excel-print-card:last-child {
                            page-break-after: auto;
                            break-after: auto;
                        }
                    }
                `}</style>
            )}
            <div className={`office-print-dialog-shell w-full max-w-6xl h-[92dvh] rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${surfaceCls}`}>
                {/* Dialog Header */}
                <div className={`px-4 sm:px-5 py-3 border-b flex flex-wrap items-center justify-between gap-2.5 ${isDark ? 'border-slate-800 bg-slate-950/70' : 'border-slate-200 bg-slate-50'}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            appType === 'excel' ? 'bg-emerald-500/15 text-emerald-500' : appType === 'slides' ? 'bg-amber-500/15 text-amber-500' : 'bg-blue-500/15 text-blue-500'
                        }`}>
                            <AppBadgeIcon size={17} />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm font-bold truncate">{t('print.title', { ns: 'office', defaultValue: 'Print Preview & Page Setup' })} — {title}</h3>
                            <p className={`text-[11px] truncate ${mutedCls}`}>
                                {settings.pageSize} • {settings.orientation} • {settings.margins === 'custom' ? `Custom (${Math.round(marginsMm.leftMm)}/${Math.round(marginsMm.topMm)}mm)` : `${settings.margins} margins`}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div className={`flex items-center rounded-lg border px-1 py-0.5 text-xs ${inputCls}`}>
                            <button type="button" onClick={() => setPreviewZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))))} className="p-1 hover:opacity-75" title="Zoom Out"><ZoomOut size={13} /></button>
                            <span className="px-2 font-mono text-[11px]">{Math.round(previewZoom * 100)}%</span>
                            <button type="button" onClick={() => setPreviewZoom((z) => Math.min(1.3, Number((z + 0.1).toFixed(2))))} className="p-1 hover:opacity-75" title="Zoom In"><ZoomIn size={13} /></button>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                const nextVal = !showMarginsView;
                                setShowMarginsView(nextVal);
                                updateSetting({ showMarginsOverlay: nextVal });
                            }}
                            aria-pressed={showMarginsView}
                            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
                                showMarginsView
                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                    : `${inputCls} hover:border-indigo-500`
                            }`}
                            title="Toggle interactive draggable Margin & Column guides (Show Margins)"
                        >
                            <Sliders size={13} />
                            Show Margins
                        </button>
                        {appType === 'excel' && onSwitchViewMode && (
                            <button
                                type="button"
                                onClick={() => { onSwitchViewMode('page_layout'); onClose?.(); }}
                                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${inputCls} hover:border-emerald-500`}
                                title="Edit headers, footers & cells directly in Excel Page Layout View"
                            >
                                <Ruler size={13} className="text-emerald-500" />
                                Page Layout View
                            </button>
                        )}
                        {onOpenHeaderFooter && (
                            <button
                                type="button"
                                onClick={onOpenHeaderFooter}
                                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${inputCls} hover:border-indigo-500`}
                            >
                                <LayoutTemplate size={13} className="text-indigo-500" />
                                Headers &amp; Footers
                            </button>
                        )}
                        {onExportPdf && (
                            <button
                                type="button"
                                onClick={() => onExportPdf?.(settings)}
                                disabled={exportingPdf}
                                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${isDark ? 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-100' : 'bg-white border-slate-300 hover:bg-slate-100 text-slate-800'} disabled:opacity-50`}
                            >
                                <Download size={13} />
                                {exportingPdf ? 'Building PDF...' : 'Export PDF'}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={triggerSystemPrint}
                            className={`px-4 py-1.5 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition ${
                                appType === 'excel' ? 'bg-emerald-600 hover:bg-emerald-500' : appType === 'slides' ? 'bg-amber-600 hover:bg-amber-500' : 'bg-blue-600 hover:bg-blue-500'
                            }`}
                        >
                            <Printer size={14} />
                            Print Now
                        </button>
                        <button type="button" onClick={onClose} className={`p-1.5 rounded-lg ${isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200'}`}>
                            <X size={16} />
                        </button>
                    </div>
                </div>

                {/* Split Pane: Settings (Left) + Paper Preview (Right) */}
                <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
                    {/* Settings Sidebar */}
                    <aside className={`w-full md:w-72 border-b md:border-b-0 md:border-r p-4 overflow-y-auto space-y-4 text-xs shrink-0 ${panelCls}`}>
                        {/* Scope */}
                        <div className="space-y-1.5">
                            <label className={`block text-[10px] font-bold uppercase tracking-wider ${mutedCls}`}>Print Scope</label>
                            {appType === 'excel' ? (
                                <select value={settings.scope} onChange={(e) => updateSetting({ scope: e.target.value })} className={`w-full px-2.5 py-2 rounded-xl border text-xs ${inputCls}`}>
                                    <option value="active">Active Sheet Only</option>
                                    <option value="workbook">Entire Workbook (All Sheets)</option>
                                    <option value="selection">Selected Range ({formatRangeLabel(previewMeta.selectionRange)})</option>
                                </select>
                            ) : appType === 'slides' ? (
                                <div className="space-y-1.5">
                                    <select value={settings.scope} onChange={(e) => updateSetting({ scope: e.target.value })} className={`w-full px-2.5 py-2 rounded-xl border text-xs ${inputCls}`}>
                                        <option value="all">All Slides ({previewMeta.slides?.length || 0})</option>
                                        <option value="current">Current Slide Only</option>
                                        <option value="custom">Custom Slide Range</option>
                                    </select>
                                    {settings.scope === 'custom' && (
                                        <input
                                            type="text"
                                            value={settings.customRange || ''}
                                            onChange={(e) => updateSetting({ customRange: e.target.value })}
                                            placeholder="e.g., 1-3, 5"
                                            className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}
                                        />
                                    )}
                                </div>
                            ) : (
                                <select value={settings.scope} onChange={(e) => updateSetting({ scope: e.target.value })} className={`w-full px-2.5 py-2 rounded-xl border text-xs ${inputCls}`}>
                                    <option value="all">All Pages</option>
                                    <option value="custom">Custom Range</option>
                                </select>
                            )}
                            {appType === 'word' && settings.scope === 'custom' && (
                                <input
                                    type="text"
                                    value={settings.customRange || ''}
                                    onChange={(e) => updateSetting({ customRange: e.target.value })}
                                    placeholder="e.g., 1-2, 4"
                                    className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}
                                />
                            )}
                        </div>

                        {/* Layout: Paper Size + Orientation + Margins */}
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className={`block text-[10px] font-bold uppercase tracking-wider mb-1 ${mutedCls}`}>Paper</label>
                                <select value={settings.pageSize} onChange={(e) => updateSetting({ pageSize: e.target.value })} className={`w-full px-2 py-1.5 rounded-lg border text-xs ${inputCls}`}>
                                    <option value="A4">A4 (210×297mm)</option>
                                    <option value="Letter">US Letter</option>
                                    <option value="Legal">US Legal</option>
                                </select>
                            </div>
                            <div>
                                <label className={`block text-[10px] font-bold uppercase tracking-wider mb-1 ${mutedCls}`}>Orientation</label>
                                <select value={settings.orientation} onChange={(e) => updateSetting({ orientation: e.target.value })} className={`w-full px-2 py-1.5 rounded-lg border text-xs ${inputCls}`}>
                                    <option value="portrait">Portrait</option>
                                    <option value="landscape">Landscape</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className={`block text-[10px] font-bold uppercase tracking-wider mb-1 ${mutedCls}`}>Margins</label>
                            <select
                                value={settings.margins}
                                onChange={(e) => {
                                    const preset = MARGIN_PRESETS_MM[e.target.value];
                                    updateSetting({
                                        margins: e.target.value,
                                        ...(preset ? { customMargins: { ...preset } } : {})
                                    });
                                }}
                                className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}
                            >
                                <option value="normal">Normal (Standard)</option>
                                <option value="narrow">Narrow (More Content)</option>
                                <option value="wide">Wide (Letterhead / Binding)</option>
                                <option value="custom">Custom (Dragged / Numeric)</option>
                            </select>
                            <div className="grid grid-cols-2 gap-1.5 mt-2">
                                {[
                                    { key: 'topMm', label: 'Top (mm)' },
                                    { key: 'bottomMm', label: 'Bottom (mm)' },
                                    { key: 'leftMm', label: 'Left (mm)' },
                                    { key: 'rightMm', label: 'Right (mm)' }
                                ].map((f) => (
                                    <label key={f.key} className="text-[10px] block">
                                        <span className={mutedCls}>{f.label}</span>
                                        <input
                                            type="number"
                                            min={4}
                                            max={60}
                                            value={Math.round(marginsMm[f.key] || 18)}
                                            onChange={(e) => updateSetting({
                                                margins: 'custom',
                                                customMargins: { ...marginsMm, [f.key]: Math.max(4, Math.min(60, Number(e.target.value) || 4)) }
                                            })}
                                            className={`w-full mt-0.5 px-2 py-1 rounded border text-[11px] ${inputCls}`}
                                        />
                                    </label>
                                ))}
                            </div>
                        </div>

                        {/* App-Specific Print Options */}
                        {appType === 'excel' && (
                            <div className="space-y-2.5 pt-2 border-t border-slate-500/20">
                                <div className={`text-[10px] font-bold uppercase tracking-wider ${mutedCls}`}>Sheet Scaling, Titles &amp; Layout</div>
                                <select value={(!settings.scaleExplicit && settings.scaleMode === 'fitCols') ? 'actual' : (settings.scaleMode || 'actual')} onChange={(e) => updateSetting({ scaleMode: e.target.value, scaleExplicit: true })} className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}>
                                    <option value="actual">Normal (100%)</option>
                                    <option value="fitCols">Fit All Columns to Width</option>
                                    <option value="fitRows">Fit All Rows to Height</option>
                                    <option value="fitPage">Fit Sheet on 1 Page</option>
                                    <option value="custom">Custom Scale %</option>
                                </select>
                                {settings.scaleMode === 'custom' && (
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="range"
                                            min={25}
                                            max={200}
                                            step={5}
                                            value={Number(settings.scalePercent) || 100}
                                            onChange={(e) => updateSetting({ scaleMode: 'custom', scaleExplicit: true, scalePercent: Number(e.target.value) })}
                                            className="flex-1 accent-emerald-600"
                                        />
                                        <span className="font-mono text-[11px] w-10 text-right">{settings.scalePercent || 100}%</span>
                                    </div>
                                )}
                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <label className={`block text-[10px] ${mutedCls}`}>Repeat Top Rows</label>
                                        <input
                                            type="number"
                                            min={0}
                                            max={10}
                                            value={Number(settings.repeatRowsCount ?? (settings.repeatHeaderRow ? 1 : 0)) || 0}
                                            onChange={(e) => {
                                                const v = Math.max(0, Math.min(10, Number(e.target.value) || 0));
                                                updateSetting({ repeatRowsCount: v, repeatHeaderRow: v > 0 });
                                            }}
                                            className={`w-full mt-0.5 px-2 py-1 rounded border text-[11px] ${inputCls}`}
                                        />
                                    </div>
                                    <div>
                                        <label className={`block text-[10px] ${mutedCls}`}>Repeat Left Cols</label>
                                        <input
                                            type="number"
                                            min={0}
                                            max={5}
                                            value={Number(settings.repeatColsCount) || 0}
                                            onChange={(e) => updateSetting({ repeatColsCount: Math.max(0, Math.min(5, Number(e.target.value) || 0)) })}
                                            className={`w-full mt-0.5 px-2 py-1 rounded border text-[11px] ${inputCls}`}
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className={`block text-[10px] ${mutedCls}`}>Print Area (Optional)</label>
                                    <input
                                        type="text"
                                        placeholder="e.g., A1:G25"
                                        value={settings.printArea || ''}
                                        onChange={(e) => updateSetting({ printArea: e.target.value.toUpperCase() })}
                                        className={`w-full mt-0.5 px-2 py-1 rounded border text-[11px] font-mono ${inputCls}`}
                                    />
                                </div>
                                <select value={settings.pageOrder || 'downThenOver'} onChange={(e) => updateSetting({ pageOrder: e.target.value })} className={`w-full px-2 py-1.5 rounded-lg border text-xs ${inputCls}`}>
                                    <option value="downThenOver">Page Order: Down, then over</option>
                                    <option value="overThenDown">Page Order: Over, then down</option>
                                </select>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" checked={Boolean(settings.printGridlines)} onChange={(e) => updateSetting({ printGridlines: e.target.checked })} className="rounded text-emerald-600" />
                                    <Grid size={12} className="text-emerald-500" /> Print Cell Gridlines
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" checked={Boolean(settings.printRowColHeaders)} onChange={(e) => updateSetting({ printRowColHeaders: e.target.checked })} className="rounded text-emerald-600" />
                                    <Rows size={12} className="text-emerald-500" /> Print Row &amp; Col Headings (A, B, 1)
                                </label>
                                <div className="grid grid-cols-2 gap-1.5">
                                    <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                                        <input type="checkbox" checked={Boolean(settings.centerHorizontally)} onChange={(e) => updateSetting({ centerHorizontally: e.target.checked })} className="rounded text-emerald-600" />
                                        Center Horiz.
                                    </label>
                                    <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                                        <input type="checkbox" checked={Boolean(settings.centerVertically)} onChange={(e) => updateSetting({ centerVertically: e.target.checked })} className="rounded text-emerald-600" />
                                        Center Vert.
                                    </label>
                                </div>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" checked={Boolean(settings.blackAndWhite)} onChange={(e) => updateSetting({ blackAndWhite: e.target.checked })} className="rounded text-emerald-600" />
                                    Black &amp; White (Ink Saver)
                                </label>
                            </div>
                        )}

                        {appType === 'word' && (
                            <div className="space-y-2 pt-2 border-t border-slate-500/20">
                                <div className={`text-[10px] font-bold uppercase tracking-wider ${mutedCls}`}>Document Print Options</div>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" checked={Boolean(settings.printBackgrounds)} onChange={(e) => updateSetting({ printBackgrounds: e.target.checked })} className="rounded text-blue-600" />
                                    Print Background Colors &amp; Shading
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" checked={Boolean(settings.printComments)} onChange={(e) => updateSetting({ printComments: e.target.checked })} className="rounded text-blue-600" />
                                    Include Suggestions Summary
                                </label>
                            </div>
                        )}

                        {appType === 'slides' && (
                            <div className="space-y-2.5 pt-2 border-t border-slate-500/20">
                                <div className={`text-[10px] font-bold uppercase tracking-wider ${mutedCls}`}>Slides Print Layout</div>
                                <select value={settings.handoutLayout} onChange={(e) => updateSetting({ handoutLayout: e.target.value })} className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}>
                                    <option value="full">Full Page Slides (1 per page)</option>
                                    <option value="handout2">Handouts (2 Slides / page)</option>
                                    <option value="handout4">Handouts (4 Slides / page)</option>
                                    <option value="handout6">Handouts (6 Slides / page)</option>
                                    <option value="notes">Notes Pages (Slide + Speaker Notes)</option>
                                </select>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" checked={Boolean(settings.frameSlides)} onChange={(e) => updateSetting({ frameSlides: e.target.checked })} className="rounded text-amber-600" />
                                    Frame Slides
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" checked={Boolean(settings.includeHiddenSlides)} onChange={(e) => updateSetting({ includeHiddenSlides: e.target.checked })} className="rounded text-amber-600" />
                                    Include Hidden Slides
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" checked={Boolean(settings.pureBlackWhite)} onChange={(e) => updateSetting({ pureBlackWhite: e.target.checked })} className="rounded text-amber-600" />
                                    Pure Black &amp; White (Save Ink)
                                </label>
                            </div>
                        )}

                        {/* Header & Footer Inclusion (Google Sheets & Excel Parity) */}
                        <div className="pt-2 border-t border-slate-500/20 space-y-2">
                            <label className="flex items-center gap-2 font-semibold cursor-pointer">
                                <input type="checkbox" checked={Boolean(settings.includeHeaderFooter)} onChange={(e) => updateSetting({ includeHeaderFooter: e.target.checked })} className="rounded text-indigo-600" />
                                Headers &amp; Footers
                            </label>
                            {appType === 'excel' && settings.includeHeaderFooter && onChangeHeaderFooter && (
                                <div className="pl-2 space-y-1.5 text-[11px]">
                                    <div className="grid grid-cols-2 gap-1.5">
                                        {[
                                            {
                                                label: 'Page numbers',
                                                checked: `${hf.footer?.left || ''}${hf.footer?.center || ''}${hf.footer?.right || ''}${hf.header?.left || ''}${hf.header?.center || ''}${hf.header?.right || ''}`.includes('&[Page]'),
                                                onToggle: (on) => onChangeHeaderFooter({
                                                    ...hf,
                                                    enabled: true,
                                                    footer: { ...hf.footer, right: on ? 'Page &[Page] of &[Pages]' : '' }
                                                })
                                            },
                                            {
                                                label: 'Workbook title',
                                                checked: `${hf.header?.left || ''}${hf.header?.center || ''}${hf.header?.right || ''}`.includes('&[Title]') || `${hf.header?.left || ''}${hf.header?.center || ''}${hf.header?.right || ''}`.includes('&[File]'),
                                                onToggle: (on) => onChangeHeaderFooter({
                                                    ...hf,
                                                    enabled: true,
                                                    header: { ...hf.header, left: on ? '&[File]' : '' }
                                                })
                                            },
                                            {
                                                label: 'Sheet name',
                                                checked: `${hf.header?.left || ''}${hf.header?.center || ''}${hf.header?.right || ''}`.includes('&[Sheet]'),
                                                onToggle: (on) => onChangeHeaderFooter({
                                                    ...hf,
                                                    enabled: true,
                                                    header: { ...hf.header, center: on ? '&[Sheet]' : '' }
                                                })
                                            },
                                            {
                                                label: 'Current date',
                                                checked: `${hf.header?.left || ''}${hf.header?.center || ''}${hf.header?.right || ''}${hf.footer?.left || ''}${hf.footer?.center || ''}${hf.footer?.right || ''}`.includes('&[Date]'),
                                                onToggle: (on) => onChangeHeaderFooter({
                                                    ...hf,
                                                    enabled: true,
                                                    header: { ...hf.header, right: on ? '&[Date]' : '' }
                                                })
                                            },
                                            {
                                                label: 'Current time',
                                                checked: `${hf.header?.left || ''}${hf.header?.center || ''}${hf.header?.right || ''}${hf.footer?.left || ''}${hf.footer?.center || ''}${hf.footer?.right || ''}`.includes('&[Time]'),
                                                onToggle: (on) => onChangeHeaderFooter({
                                                    ...hf,
                                                    enabled: true,
                                                    footer: { ...hf.footer, left: on ? '&[Time]' : '' }
                                                })
                                            }
                                        ].map((item) => (
                                            <label key={item.label} className="flex items-center gap-1.5 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={item.checked}
                                                    onChange={(e) => item.onToggle(e.target.checked)}
                                                    className="rounded text-emerald-600"
                                                />
                                                <span className="truncate">{item.label}</span>
                                            </label>
                                        ))}
                                    </div>
                                    <select
                                        value=""
                                        onChange={(e) => {
                                            const preset = EXCEL_HF_PRESETS.find((p) => p.id === e.target.value);
                                            if (!preset) return;
                                            onChangeHeaderFooter({
                                                ...hf,
                                                enabled: preset.id !== 'none',
                                                header: { ...preset.header },
                                                footer: { ...preset.footer }
                                            });
                                        }}
                                        className={`w-full px-2 py-1 rounded-lg border text-[11px] ${inputCls}`}
                                    >
                                        <option value="">Header/Footer Preset...</option>
                                        {EXCEL_HF_PRESETS.map((p) => (
                                            <option key={p.id} value={p.id}>{p.label}</option>
                                        ))}
                                    </select>
                                </div>
                            )}
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                {onOpenHeaderFooter && (
                                    <button type="button" onClick={onOpenHeaderFooter} className="text-[11px] text-indigo-500 hover:underline font-medium">
                                        Edit custom fields &rarr;
                                    </button>
                                )}
                                {appType === 'excel' && onSwitchViewMode && (
                                    <button
                                        type="button"
                                        onClick={() => { onSwitchViewMode('page_layout'); onClose?.(); }}
                                        className="text-[11px] text-emerald-600 dark:text-emerald-400 hover:underline font-medium"
                                    >
                                        Edit inline on sheet &rarr;
                                    </button>
                                )}
                            </div>
                        </div>
                    </aside>

                    {/* Live Sheet Preview Pane */}
                    <div className={`office-excel-print-stage flex-1 overflow-auto p-6 ${isDark ? 'bg-slate-800/70' : 'bg-slate-200/80'}`}>
                        <div className="min-w-full w-fit flex flex-col items-center gap-6 mx-auto">
                        {appType === 'excel' && excelPreviewSheets.map((page, pIdx) => {
                            const pageHf = getEffectiveSheetHeaderFooter({ title, headerFooter }, page.sheet);
                            const bands = settings.includeHeaderFooter
                                ? resolvePageHeaderFooterBands(pageHf, page.pageNumber || pIdx + 1, excelPreviewSheets.length, {
                                    title,
                                    sheetName: page.name,
                                    schoolName: previewMeta.schoolName,
                                    authorName: previewMeta.authorName
                                })
                                : { showHeader: false, showFooter: false };
                            const unit = settings.rulerUnit === 'in' ? 'in' : 'cm';
                            const colTicksMeta = (page.colIndices || []).map((cIdx) => {
                                const rawW = Math.max(36, Number(page.colWidths?.[colLetter(cIdx)]) || 96);
                                return {
                                    colIdx: cIdx,
                                    label: colLetter(cIdx),
                                    rawWidthPx: rawW,
                                    widthPx: rawW * page.effectiveScale
                                };
                            });

                            return (
                                <div
                                    key={`${page.name}_${pIdx}`}
                                    style={{
                                        width: `${Math.round(pageAspectStyle.width * previewZoom)}px`,
                                        minHeight: `${Math.round(pageAspectStyle.minHeight * previewZoom)}px`
                                    }}
                                    className="office-excel-print-wrap relative shrink-0"
                                >
                                <div
                                    style={{
                                        width: pageAspectStyle.width,
                                        minHeight: pageAspectStyle.minHeight,
                                        transform: `scale(${previewZoom})`,
                                        transformOrigin: 'top left'
                                    }}
                                    className={`office-excel-print-card relative bg-white text-slate-900 shadow-2xl rounded-xs flex flex-col justify-between shrink-0 overflow-hidden ${
                                        settings.blackAndWhite ? 'grayscale' : ''
                                    }`}
                                >
                                    {showMarginsView && (
                                        <div className="print:hidden">
                                            <InteractiveMarginsOverlay
                                                paperWidthPx={pageAspectStyle.width}
                                                paperHeightPx={pageAspectStyle.minHeight}
                                                marginsMm={marginsMm}
                                                unit={unit}
                                                scale={previewZoom}
                                                onChangeMargins={(nextM) => updateSetting({ margins: 'custom', customMargins: nextM })}
                                                showColumnTicks={true}
                                                colWidthsPx={colTicksMeta}
                                                onDragColumnWidth={onDragExcelColWidth ? (cIdx, w) => onDragExcelColWidth(page.name, cIdx, w) : undefined}
                                            />
                                        </div>
                                    )}

                                    {/* Top Running Header Band */}
                                    <div
                                        style={{
                                            minHeight: `${marginPadPx.top}px`,
                                            paddingTop: `${marginPadPx.header}px`,
                                            paddingLeft: pageHf.alignWithMargins !== false ? `${marginPadPx.left}px` : '14px',
                                            paddingRight: pageHf.alignWithMargins !== false ? `${marginPadPx.right}px` : '14px'
                                        }}
                                        onClick={() => onOpenHeaderFooter?.()}
                                        title={onOpenHeaderFooter ? 'Click to edit Header & Footer' : undefined}
                                        className="relative z-10 flex flex-col justify-start cursor-pointer"
                                    >
                                        {bands.showHeader && (
                                            <div
                                                style={{
                                                    fontFamily: pageHf.style?.fontFamily || undefined,
                                                    fontSize: `${Math.max(7, (Number(pageHf.style?.fontSizePt) || 9) * (pageHf.scaleWithDoc !== false ? page.effectiveScale : 1)) * 1.15}px`,
                                                    fontWeight: pageHf.style?.bold ? 700 : 400,
                                                    fontStyle: pageHf.style?.italic ? 'italic' : 'normal',
                                                    color: pageHf.style?.color || '#64748b'
                                                }}
                                                className="flex justify-between border-b border-slate-200 pb-1 gap-2"
                                            >
                                                <span className="flex-1 text-left whitespace-pre-wrap">{bands.header.left}</span>
                                                <span className="flex-1 text-center font-semibold whitespace-pre-wrap">{bands.header.center}</span>
                                                <span className="flex-1 text-right whitespace-pre-wrap">{bands.header.right}</span>
                                            </div>
                                        )}
                                    </div>

                                    {/* Main Excel Cells Area */}
                                    <div
                                        style={{
                                            paddingLeft: `${marginPadPx.left}px`,
                                            paddingRight: `${marginPadPx.right}px`
                                        }}
                                        className={`flex-1 overflow-hidden flex ${
                                            settings.centerHorizontally ? 'justify-center' : 'justify-start'
                                        } ${
                                            settings.centerVertically ? 'items-center' : 'items-start'
                                        }`}
                                    >
                                        <div
                                            style={{
                                                transform: page.effectiveScale !== 1 ? `scale(${page.effectiveScale})` : undefined,
                                                transformOrigin: 'top left'
                                            }}
                                        >
                                            <div className="text-[10px] font-bold text-slate-600 mb-1">
                                                {page.name} — Page {pIdx + 1} of {excelPreviewSheets.length}
                                            </div>
                                            {(() => {
                                                const getColW = (cIdx) => Math.max(36, Number(page.colWidths?.[colLetter(cIdx)]) || 96);
                                                const tableTotalW = (settings.printRowColHeaders ? 28 : 0) + (page.colIndices || []).reduce((acc, cIdx) => acc + getColW(cIdx), 0);
                                                return (
                                                    <table style={{ width: `${tableTotalW}px` }} className="border-collapse text-[11px] table-fixed">
                                                        <colgroup>
                                                            {settings.printRowColHeaders && <col style={{ width: '28px' }} />}
                                                            {(page.colIndices || []).map((cIdx) => (
                                                                <col key={`pcol_${cIdx}`} style={{ width: `${getColW(cIdx)}px` }} />
                                                            ))}
                                                        </colgroup>
                                                        {settings.printRowColHeaders && (
                                                            <thead>
                                                                <tr className="bg-slate-100 text-slate-600">
                                                                    <th className="w-7 border border-slate-300 py-0.5 text-[10px]">#</th>
                                                                    {(page.colIndices || []).map((cIdx, ci) => (
                                                                        <th
                                                                            key={ci}
                                                                            className="border border-slate-300 py-0.5 text-[10px] font-semibold"
                                                                        >
                                                                            {colLetter(cIdx)}
                                                                        </th>
                                                                    ))}
                                                                </tr>
                                                            </thead>
                                                        )}
                                                        <tbody>
                                                            {(page.rowNumbers || []).map((rNum, rPos) => (
                                                                <tr key={`${rNum}_${rPos}`} style={{ height: `${Math.max(18, Number(page.rowHeights?.[rNum]) || 26)}px` }}>
                                                                    {settings.printRowColHeaders && (
                                                                        <td className="border border-slate-300 bg-slate-100 text-center text-[10px] font-semibold text-slate-600">{rNum}</td>
                                                                    )}
                                                                    {(page.colIndices || []).map((cIdx, ci) => {
                                                                        const ref = `${colLetter(cIdx)}${rNum}`;
                                                                        const cell = page.cells?.[ref] || {};
                                                                        if (cell.isMergedChild) return null;
                                                                        const disp = typeof previewMeta.formatCell === 'function'
                                                                            ? previewMeta.formatCell(cell)
                                                                            : String(cell.val ?? '');
                                                                        const textColor = cell.color || (isLightHexColor(cell.bg) ? '#0f172a' : (cell.bg ? '#ffffff' : '#0f172a'));
                                                                        return (
                                                                            <td
                                                                                key={`${ref}_${ci}`}
                                                                                colSpan={cell.colSpan > 1 ? Math.min(cell.colSpan, page.colIndices.length - ci) : undefined}
                                                                                rowSpan={cell.rowSpan > 1 ? Math.min(cell.rowSpan, page.rowNumbers.length - rPos) : undefined}
                                                                                style={{
                                                                                    backgroundColor: cell.bg || '#ffffff',
                                                                                    color: textColor,
                                                                                    fontWeight: cell.bold ? 700 : 400,
                                                                                    fontStyle: cell.italic ? 'italic' : 'normal',
                                                                                    textAlign: cell.align || (typeof cell.val === 'number' ? 'right' : 'left')
                                                                                }}
                                                                                className={`px-1.5 py-0.5 truncate ${settings.printGridlines ? 'border border-slate-300' : ''}`}
                                                                            >
                                                                                {String(disp)}
                                                                            </td>
                                                                        );
                                                                    })}
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                );
                                            })()}
                                        </div>
                                    </div>

                                    {/* Bottom Running Footer Band */}
                                    <div
                                        style={{
                                            minHeight: `${marginPadPx.bottom}px`,
                                            paddingBottom: `${marginPadPx.footer}px`,
                                            paddingLeft: pageHf.alignWithMargins !== false ? `${marginPadPx.left}px` : '14px',
                                            paddingRight: pageHf.alignWithMargins !== false ? `${marginPadPx.right}px` : '14px'
                                        }}
                                        onClick={() => onOpenHeaderFooter?.()}
                                        title={onOpenHeaderFooter ? 'Click to edit Header & Footer' : undefined}
                                        className="relative z-10 flex flex-col justify-end cursor-pointer"
                                    >
                                        {bands.showFooter && (
                                            <div
                                                style={{
                                                    fontFamily: pageHf.style?.fontFamily || undefined,
                                                    fontSize: `${Math.max(7, (Number(pageHf.style?.fontSizePt) || 9) * (pageHf.scaleWithDoc !== false ? page.effectiveScale : 1)) * 1.15}px`,
                                                    fontWeight: pageHf.style?.bold ? 700 : 400,
                                                    fontStyle: pageHf.style?.italic ? 'italic' : 'normal',
                                                    color: pageHf.style?.color || '#64748b'
                                                }}
                                                className="flex justify-between border-t border-slate-200 pt-1 gap-2"
                                            >
                                                <span className="flex-1 text-left whitespace-pre-wrap">{bands.footer.left}</span>
                                                <span className="flex-1 text-center whitespace-pre-wrap">{bands.footer.center}</span>
                                                <span className="flex-1 text-right whitespace-pre-wrap">{bands.footer.right}</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                                </div>
                            );
                        })}

                        {appType === 'word' && wordSegments.map((segHtml, pIdx) => {
                            const bands = settings.includeHeaderFooter
                                ? resolvePageHeaderFooterBands(hf, pIdx + 1, wordSegments.length, {
                                    title,
                                    sheetName: 'Document',
                                    schoolName: previewMeta.schoolName,
                                    authorName: previewMeta.authorName
                                })
                                : { showHeader: false, showFooter: false };

                            return (
                                <div
                                    key={pIdx}
                                    style={{
                                        width: pageAspectStyle.width,
                                        minHeight: pageAspectStyle.minHeight,
                                        paddingTop: marginPadPx.top,
                                        paddingBottom: marginPadPx.bottom,
                                        paddingLeft: marginPadPx.left,
                                        paddingRight: marginPadPx.right,
                                        transform: `scale(${previewZoom})`,
                                        transformOrigin: 'top center',
                                        marginBottom: `${(previewZoom - 1) * pageAspectStyle.minHeight}px`
                                    }}
                                    className="relative bg-white text-slate-900 shadow-2xl rounded-xs flex flex-col justify-between shrink-0 overflow-hidden"
                                >
                                    {showMarginsView && (
                                        <InteractiveMarginsOverlay
                                            paperWidthPx={pageAspectStyle.width}
                                            paperHeightPx={pageAspectStyle.minHeight}
                                            marginsMm={marginsMm}
                                            unit={settings.rulerUnit || 'cm'}
                                            scale={previewZoom}
                                            onChangeMargins={(nextM) => updateSetting({ margins: 'custom', customMargins: nextM })}
                                        />
                                    )}
                                    <div>
                                        {bands.showHeader && (
                                            <div className="flex justify-between text-[10px] text-slate-500 border-b border-slate-200 pb-1.5 mb-4">
                                                <span>{bands.header.left}</span>
                                                <span className="font-medium">{bands.header.center}</span>
                                                <span>{bands.header.right}</span>
                                            </div>
                                        )}
                                        <div
                                            className="labdocs-prose text-xs leading-relaxed"
                                            dangerouslySetInnerHTML={{ __html: segHtml }}
                                        />
                                    </div>
                                    {bands.showFooter && (
                                        <div className="flex justify-between text-[10px] text-slate-500 border-t border-slate-200 pt-1.5 mt-6">
                                            <span>{bands.footer.left}</span>
                                            <span>{bands.footer.center}</span>
                                            <span>{bands.footer.right}</span>
                                        </div>
                                    )}
                                </div>
                            );
                        })}

                        {appType === 'slides' && slideHandoutPages.map((group, pIdx) => {
                            const colsClass = settings.handoutLayout === 'handout6'
                                ? 'grid-cols-2 grid-rows-3'
                                : settings.handoutLayout === 'handout4'
                                    ? 'grid-cols-2 grid-rows-2'
                                    : settings.handoutLayout === 'handout2'
                                        ? 'grid-cols-1 grid-rows-2'
                                        : 'grid-cols-1';
                            const isSingle = settings.handoutLayout === 'full' || settings.handoutLayout === 'notes';

                            return (
                                <div
                                    key={pIdx}
                                    style={{
                                        width: pageAspectStyle.width,
                                        minHeight: pageAspectStyle.minHeight,
                                        paddingTop: marginPadPx.top,
                                        paddingBottom: marginPadPx.bottom,
                                        paddingLeft: marginPadPx.left,
                                        paddingRight: marginPadPx.right,
                                        transform: `scale(${previewZoom})`,
                                        transformOrigin: 'top center',
                                        marginBottom: `${(previewZoom - 1) * pageAspectStyle.minHeight}px`
                                    }}
                                    className="bg-white text-slate-900 shadow-2xl rounded-xs flex flex-col justify-between shrink-0"
                                >
                                    <div className="flex-1 flex flex-col">
                                        {!isSingle && settings.includeHeaderFooter && (
                                            <div className="flex justify-between text-[10px] text-slate-500 border-b border-slate-200 pb-1.5 mb-3">
                                                <span>{hf.handoutHeader || title}</span>
                                                <span>{hf.handoutShowDate ? formatDateLocale(new Date()) : ''}</span>
                                            </div>
                                        )}

                                        <div className={`grid gap-3 flex-1 ${colsClass}`}>
                                            {group.map(({ slide, num }) => {
                                                const slideBg = settings.pureBlackWhite ? '#ffffff' : (slide.bgColor || '#0f172a');
                                                const slideFg = settings.pureBlackWhite ? '#0f172a' : (slide.textColor || (isLightHexColor(slideBg) ? '#0f172a' : '#f8fafc'));
                                                return (
                                                    <div key={slide.id || num} className="flex flex-col gap-2">
                                                        <div
                                                            style={{
                                                                background: settings.pureBlackWhite ? '#ffffff' : (slide.bgGradient || slideBg),
                                                                color: slideFg
                                                            }}
                                                            className={`rounded-md p-4 aspect-video flex flex-col justify-between overflow-hidden ${
                                                                settings.frameSlides ? 'border border-slate-300 shadow-xs' : ''
                                                            }`}
                                                        >
                                                            <div>
                                                                <div className="font-bold text-sm leading-snug">{slide.title || `Slide ${num}`}</div>
                                                                {slide.subtitle && <div className="text-[11px] opacity-80 mt-0.5">{slide.subtitle}</div>}
                                                            </div>
                                                            <div className="space-y-1 my-auto text-[10px] opacity-90 overflow-hidden max-h-28">
                                                                {(slide.elements || []).slice(0, 4).map((el, ei) => (
                                                                    <div key={el.id || ei} className="truncate">
                                                                        {el.type === 'text' ? `• ${el.content}` : `[${el.type.toUpperCase()}] ${el.title || el.label || ''}`}
                                                                    </div>
                                                                ))}
                                                            </div>
                                                            {settings.includeHeaderFooter && !(hf.differentFirstPage && num === 1) && (
                                                                <div className="flex justify-between text-[8px] opacity-70 border-t border-current/15 pt-1">
                                                                    <span>{hf.showFooterOnSlides ? (hf.slideFooterText || previewMeta.schoolName || '') : ''}</span>
                                                                    <span>{hf.showSlideNumber ? num : ''}</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                        {settings.handoutLayout === 'notes' && (
                                                            <div className="border border-slate-300 rounded-md p-3 flex-1 text-[11px] text-slate-700 bg-slate-50">
                                                                <div className="text-[9px] font-bold uppercase text-slate-400 mb-1">Speaker Notes — Slide {num}</div>
                                                                {slide.notes || 'No speaker notes for this slide.'}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {!isSingle && settings.includeHeaderFooter && (
                                        <div className="flex justify-between text-[10px] text-slate-500 border-t border-slate-200 pt-1.5 mt-3">
                                            <span>{hf.handoutFooter || ''}</span>
                                            <span>{hf.handoutShowPageNumber ? `Page ${pIdx + 1} of ${slideHandoutPages.length}` : ''}</span>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
