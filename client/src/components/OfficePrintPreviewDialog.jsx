'use client';

import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    X, Printer, Download, LayoutTemplate, ZoomIn, ZoomOut,
    FileSpreadsheet, FileText, Presentation, Grid, Rows
} from 'lucide-react';
import DOMPurify from 'dompurify';
import { formatDateLocale } from '@/lib/localeUtils';
import {
    createDefaultPrintSettings,
    normalizeHeaderFooterConfig,
    parsePageRange,
    resolvePageHeaderFooterBands,
    isLightHexColor
} from '@/lib/officePrintShareUtils';

export default function OfficePrintPreviewDialog({
    isOpen,
    onClose,
    appType = 'word', // 'excel' | 'word' | 'slides'
    title = 'Untitled Document',
    printSettings,
    onChangePrintSettings,
    headerFooter,
    onOpenHeaderFooter,
    onPrintSystem,
    onExportPdf,
    exportingPdf = false,
    isDark = false,
    previewMeta = {}
}) {
    const { t } = useTranslation(['office', 'common']);
    const [previewZoom, setPreviewZoom] = useState(0.85);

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

    const marginCssMap = { narrow: '8mm', normal: '14mm', wide: '24mm' };
    const marginPadPx = settings.margins === 'narrow' ? 20 : settings.margins === 'wide' ? 48 : 32;

    // Excel grid calculation for preview
    const excelPreviewSheets = useMemo(() => {
        if (appType !== 'excel') return [];
        const allSheets = Array.isArray(previewMeta.sheets) ? previewMeta.sheets : [];
        if (allSheets.length === 0) return [];
        const activeIdx = Math.max(0, previewMeta.activeSheetIndex || 0);
        const list = settings.scope === 'workbook'
            ? allSheets.filter((s) => !s.hidden)
            : [allSheets[activeIdx] || allSheets[0]];

        return list.map((sheet) => {
            const cells = sheet.cells || {};
            let maxRow = 1;
            let maxCol = 1;

            if (settings.scope === 'selection' && previewMeta.selectionRange) {
                const m = String(previewMeta.selectionRange).match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/);
                if (m) {
                    const colToIdx = (c) => c.split('').reduce((acc, ch) => acc * 26 + (ch.charCodeAt(0) - 64), 0) - 1;
                    const c1 = colToIdx(m[1]);
                    const r1 = parseInt(m[2], 10);
                    const c2 = colToIdx(m[3] || m[1]);
                    const r2 = parseInt(m[4] || m[2], 10);
                    const minC = Math.min(c1, c2);
                    const maxC = Math.max(c1, c2);
                    const minR = Math.min(r1, r2);
                    const maxR = Math.max(r1, r2);
                    return {
                        name: sheet.name || 'Sheet1',
                        cells,
                        startRow: minR,
                        endRow: Math.min(minR + 60, maxR),
                        startCol: minC,
                        endCol: Math.min(minC + 20, maxC)
                    };
                }
            }

            Object.keys(cells).forEach((ref) => {
                const m = ref.match(/^([A-Z]+)(\d+)$/);
                if (!m) return;
                const cIdx = m[1].split('').reduce((acc, ch) => acc * 26 + (ch.charCodeAt(0) - 64), 0);
                const rIdx = parseInt(m[2], 10);
                const cell = cells[ref];
                if (cell && (cell.val !== '' || cell.formula || cell.bg)) {
                    if (cIdx > maxCol) maxCol = cIdx;
                    if (rIdx > maxRow) maxRow = rIdx;
                }
            });

            return {
                name: sheet.name || 'Sheet1',
                cells,
                startRow: 1,
                endRow: Math.min(Math.max(maxRow, 10), 80),
                startCol: 0,
                endCol: Math.min(Math.max(maxCol - 1, 5), 18)
            };
        });
    }, [appType, previewMeta.sheets, previewMeta.activeSheetIndex, previewMeta.selectionRange, settings.scope]);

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
    const isLandscape = settings.orientation === 'landscape';
    const pageAspectStyle = {
        width: isLandscape ? (settings.pageSize === 'Letter' ? 792 : 842) : (settings.pageSize === 'Letter' ? 612 : 595),
        minHeight: isLandscape ? (settings.pageSize === 'Letter' ? 612 : 595) : (settings.pageSize === 'Letter' ? 792 : 842)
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
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-xs">
            <div className={`w-full max-w-6xl h-[92vh] rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${surfaceCls}`}>
                {/* Dialog Header */}
                <div className={`px-5 py-3 border-b flex items-center justify-between gap-3 ${isDark ? 'border-slate-800 bg-slate-950/70' : 'border-slate-200 bg-slate-50'}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            appType === 'excel' ? 'bg-emerald-500/15 text-emerald-500' : appType === 'slides' ? 'bg-amber-500/15 text-amber-500' : 'bg-blue-500/15 text-blue-500'
                        }`}>
                            <AppBadgeIcon size={17} />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm font-bold truncate">{t('print.title', { ns: 'office', defaultValue: 'Print Preview & Page Setup' })} — {title}</h3>
                            <p className={`text-[11px] truncate ${mutedCls}`}>
                                {settings.pageSize} • {settings.orientation} • {settings.margins} margins
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <div className={`flex items-center rounded-lg border px-1 py-0.5 text-xs ${inputCls}`}>
                            <button type="button" onClick={() => setPreviewZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))} className="p-1 hover:opacity-75" title="Zoom Out"><ZoomOut size={13} /></button>
                            <span className="px-2 font-mono text-[11px]">{Math.round(previewZoom * 100)}%</span>
                            <button type="button" onClick={() => setPreviewZoom((z) => Math.min(1.3, Number((z + 0.1).toFixed(2))))} className="p-1 hover:opacity-75" title="Zoom In"><ZoomIn size={13} /></button>
                        </div>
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
                        <button
                            type="button"
                            onClick={() => onExportPdf?.(settings)}
                            disabled={exportingPdf}
                            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${isDark ? 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-100' : 'bg-white border-slate-300 hover:bg-slate-100 text-slate-800'} disabled:opacity-50`}
                        >
                            <Download size={13} />
                            {exportingPdf ? 'Building PDF...' : 'Export PDF'}
                        </button>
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
                                    <option value="selection">Selected Range ({previewMeta.selectionRange || 'A1'})</option>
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
                            <select value={settings.margins} onChange={(e) => updateSetting({ margins: e.target.value })} className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}>
                                <option value="normal">Normal (Standard)</option>
                                <option value="narrow">Narrow (More Content)</option>
                                <option value="wide">Wide (Letterhead / Binding)</option>
                            </select>
                        </div>

                        {/* App-Specific Print Options */}
                        {appType === 'excel' && (
                            <div className="space-y-2.5 pt-2 border-t border-slate-500/20">
                                <div className={`text-[10px] font-bold uppercase tracking-wider ${mutedCls}`}>Sheet Scaling &amp; Grid</div>
                                <select value={settings.scaleMode} onChange={(e) => updateSetting({ scaleMode: e.target.value })} className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${inputCls}`}>
                                    <option value="fitCols">Fit All Columns on 1 Page Wide</option>
                                    <option value="fitPage">Fit Sheet on 1 Page</option>
                                    <option value="actual">Actual Size (100%)</option>
                                </select>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" checked={Boolean(settings.printGridlines)} onChange={(e) => updateSetting({ printGridlines: e.target.checked })} className="rounded text-emerald-600" />
                                    <Grid size={12} className="text-emerald-500" /> Print Cell Gridlines
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" checked={Boolean(settings.printRowColHeaders)} onChange={(e) => updateSetting({ printRowColHeaders: e.target.checked })} className="rounded text-emerald-600" />
                                    <Rows size={12} className="text-emerald-500" /> Print Row &amp; Col Headings (A, B, 1)
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="checkbox" checked={Boolean(settings.repeatHeaderRow)} onChange={(e) => updateSetting({ repeatHeaderRow: e.target.checked })} className="rounded text-emerald-600" />
                                    Repeat Row 1 on Each PDF Page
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

                        {/* Header & Footer Inclusion */}
                        <div className="pt-2 border-t border-slate-500/20 space-y-2">
                            <label className="flex items-center gap-2 font-semibold cursor-pointer">
                                <input type="checkbox" checked={Boolean(settings.includeHeaderFooter)} onChange={(e) => updateSetting({ includeHeaderFooter: e.target.checked })} className="rounded text-indigo-600" />
                                Print Headers &amp; Footers
                            </label>
                            {onOpenHeaderFooter && (
                                <button type="button" onClick={onOpenHeaderFooter} className="text-[11px] text-indigo-500 hover:underline font-medium">
                                    Edit Header/Footer Text &amp; Tokens &rarr;
                                </button>
                            )}
                        </div>
                    </aside>

                    {/* Live Sheet Preview Pane */}
                    <div className={`flex-1 overflow-auto p-6 flex flex-col items-center gap-6 ${isDark ? 'bg-slate-800/70' : 'bg-slate-200/80'}`}>
                        {appType === 'excel' && excelPreviewSheets.map((sheet, sIdx) => {
                            const bands = settings.includeHeaderFooter
                                ? resolvePageHeaderFooterBands(hf, sIdx + 1, excelPreviewSheets.length, {
                                    title,
                                    sheetName: sheet.name,
                                    schoolName: previewMeta.schoolName,
                                    authorName: previewMeta.authorName
                                })
                                : { showHeader: false, showFooter: false };

                            return (
                                <div
                                    key={sheet.name + sIdx}
                                    style={{
                                        width: pageAspectStyle.width,
                                        minHeight: pageAspectStyle.minHeight,
                                        padding: marginPadPx,
                                        transform: `scale(${previewZoom})`,
                                        transformOrigin: 'top center',
                                        marginBottom: `${(previewZoom - 1) * pageAspectStyle.minHeight}px`
                                    }}
                                    className="bg-white text-slate-900 shadow-2xl rounded-xs flex flex-col justify-between shrink-0"
                                >
                                    <div>
                                        {bands.showHeader && (
                                            <div className="flex justify-between text-[10px] text-slate-500 border-b border-slate-200 pb-1.5 mb-3">
                                                <span>{bands.header.left}</span>
                                                <span className="font-semibold">{bands.header.center}</span>
                                                <span>{bands.header.right}</span>
                                            </div>
                                        )}
                                        <div className="text-[11px] font-bold text-slate-700 mb-2">
                                            {sheet.name}
                                        </div>
                                        <div className="overflow-hidden">
                                            <table className="w-full border-collapse text-[9px] table-fixed">
                                                {settings.printRowColHeaders && (
                                                    <thead>
                                                        <tr className="bg-slate-100 text-slate-600">
                                                            <th className="w-7 border border-slate-300 py-0.5">#</th>
                                                            {Array.from({ length: sheet.endCol - sheet.startCol + 1 }, (_, ci) => (
                                                                <th key={ci} className="border border-slate-300 py-0.5 font-semibold">
                                                                    {colLetter(sheet.startCol + ci)}
                                                                </th>
                                                            ))}
                                                        </tr>
                                                    </thead>
                                                )}
                                                <tbody>
                                                    {Array.from({ length: sheet.endRow - sheet.startRow + 1 }, (_, ri) => {
                                                        const rNum = sheet.startRow + ri;
                                                        return (
                                                            <tr key={rNum}>
                                                                {settings.printRowColHeaders && (
                                                                    <td className="border border-slate-300 bg-slate-100 text-center font-semibold text-slate-600">{rNum}</td>
                                                                )}
                                                                {Array.from({ length: sheet.endCol - sheet.startCol + 1 }, (_, ci) => {
                                                                    const ref = `${colLetter(sheet.startCol + ci)}${rNum}`;
                                                                    const cell = sheet.cells?.[ref] || {};
                                                                    const disp = cell.val ?? '';
                                                                    const textColor = cell.color || (isLightHexColor(cell.bg) ? '#0f172a' : (cell.bg ? '#ffffff' : '#0f172a'));
                                                                    return (
                                                                        <td
                                                                            key={ref}
                                                                            style={{
                                                                                backgroundColor: cell.bg || '#ffffff',
                                                                                color: textColor,
                                                                                fontWeight: cell.bold ? 700 : 400,
                                                                                fontStyle: cell.italic ? 'italic' : 'normal',
                                                                                textAlign: cell.align || (typeof disp === 'number' ? 'right' : 'left')
                                                                            }}
                                                                            className={`px-1 py-0.5 truncate ${settings.printGridlines ? 'border border-slate-300' : ''}`}
                                                                        >
                                                                            {String(disp)}
                                                                        </td>
                                                                    );
                                                                })}
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>

                                    {bands.showFooter && (
                                        <div className="flex justify-between text-[10px] text-slate-500 border-t border-slate-200 pt-1.5 mt-4">
                                            <span>{bands.footer.left}</span>
                                            <span>{bands.footer.center}</span>
                                            <span>{bands.footer.right}</span>
                                        </div>
                                    )}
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
                                        padding: marginPadPx,
                                        transform: `scale(${previewZoom})`,
                                        transformOrigin: 'top center',
                                        marginBottom: `${(previewZoom - 1) * pageAspectStyle.minHeight}px`
                                    }}
                                    className="bg-white text-slate-900 shadow-2xl rounded-xs flex flex-col justify-between shrink-0"
                                >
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
                                        padding: marginPadPx,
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
    );
}
