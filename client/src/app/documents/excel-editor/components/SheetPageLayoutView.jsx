'use client';

import React, { useMemo, useState, useRef } from 'react';
import {
    LayoutTemplate, Ruler, Sliders, Printer, X, ArrowUpDown,
    Sparkles, Image as ImageIcon, Check, Layers
} from 'lucide-react';
import {
    MM_TO_PX,
    EXCEL_HF_PRESETS,
    computeSheetPrintPages,
    normalizeHeaderFooterConfig,
    resolveHeaderFooterToken
} from '@/lib/officePrintShareUtils';
import { colToLetter, formatCellDisplayValue, parseTypedCellInput } from '../utils/sheetHelpers';
import InteractiveMarginsOverlay, { PageLayoutRulers, SheetVerticalRuler } from './SheetRulersAndMarginsOverlay';

const HEADER_TOKENS = [
    { token: '&[Page]', label: 'Page #' },
    { token: '&[Pages]', label: 'Pages' },
    { token: '&[Date]', label: 'Date' },
    { token: '&[Time]', label: 'Time' },
    { token: '&[File]', label: 'File' },
    { token: '&[Path]', label: 'Path' },
    { token: '&[Sheet]', label: 'Sheet' },
    { token: '&[School]', label: 'School' },
    { token: '&[Logo]', label: 'Logo', icon: ImageIcon }
];

/**
 * Microsoft Excel `View > Page Layout` workspace view:
 * - Physical pages on neutral desk with Rulers (cm/in) & Draggable Print Margin guides
 * - Direct inline 6-zone Header & Footer boxes ("Click to add header/footer")
 * - Contextual Header & Footer Tools Design Strip
 * - Clickable & editable cells + repeating Print Title rows/cols
 */
export default function SheetPageLayoutView({
    isDark,
    canEdit,
    activeSheet,
    title = 'Workbook',
    printSettings = {},
    headerFooter,
    zoomLevel = 100,
    showRulers = true,
    onToggleRulers,
    selectedCell = 'A1',
    schoolContext,
    user,
    onSelectCell,
    onCommitCellChanges,
    onUpdatePrintSettings,
    onChangeHeaderFooter,
    onOpenHeaderFooterModal,
    onOpenPrintPreview,
    onExitToNormal,
    onInspectChart
}) {
    const [focusedSlot, setFocusedSlot] = useState(null); // { band: 'header'|'footer', section: 'left'|'center'|'right', bandKey: 'header'|'firstPageHeader'|... }
    const [showMarginGuides, setShowMarginGuides] = useState(true);
    const [editingCoord, setEditingCoord] = useState(null);
    const [draftVal, setDraftVal] = useState('');
    const slotInputRef = useRef(null);

    const hf = useMemo(() => normalizeHeaderFooterConfig(headerFooter, title), [headerFooter, title]);
    const scale = Math.max(0.5, Math.min(1.5, (Number(zoomLevel) || 100) / 100));
    const unit = printSettings?.rulerUnit === 'in' ? 'in' : 'cm';

    const schoolName = schoolContext?.school?.name || schoolContext?.school?.code || 'LabSuite';
    const schoolLogoUrl = hf.logoUrl || schoolContext?.school?.logoUrl || schoolContext?.school?.letterheadUrl || '';
    const authorName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Instructor';

    const layoutPlan = useMemo(
        () => computeSheetPrintPages(activeSheet, printSettings, { defaultColW: 96, defaultRowH: 26 }),
        [activeSheet, printSettings]
    );

    const { pages, totalPages, colChunks, paper, marginsMm } = layoutPlan;
    const marginsPx = {
        top: Math.round(marginsMm.topMm * MM_TO_PX),
        bottom: Math.round(marginsMm.bottomMm * MM_TO_PX),
        left: Math.round(marginsMm.leftMm * MM_TO_PX),
        right: Math.round(marginsMm.rightMm * MM_TO_PX),
        header: Math.round(marginsMm.headerMm * MM_TO_PX),
        footer: Math.round(marginsMm.footerMm * MM_TO_PX)
    };

    const getColW = (cIdx) => Math.max(36, Number(activeSheet?.colWidths?.[colToLetter(cIdx)]) || 96);
    const getRowH = (rNum) => Math.max(18, Number(activeSheet?.rowHeights?.[rNum]) || 26);

    const resolveBandKeysForPage = (pageNumber) => {
        if (hf.differentFirstPage && pageNumber === 1) {
            return { hKey: 'firstPageHeader', fKey: 'firstPageFooter', label: 'First Page' };
        }
        if (hf.differentOddEven && pageNumber % 2 === 0) {
            return { hKey: 'evenPageHeader', fKey: 'evenPageFooter', label: 'Even Pages' };
        }
        return { hKey: 'header', fKey: 'footer', label: hf.differentOddEven ? 'Odd Pages' : 'All Pages' };
    };

    const updateHfSlot = (bandKey, section, nextValue) => {
        const nextHf = {
            ...hf,
            enabled: true,
            [bandKey]: {
                ...(hf[bandKey] || {}),
                [section]: nextValue
            }
        };
        if (bandKey === 'firstPageHeader') nextHf.firstHeader = nextHf.firstPageHeader;
        if (bandKey === 'firstPageFooter') nextHf.firstFooter = nextHf.firstPageFooter;
        if (bandKey === 'evenPageHeader') nextHf.evenHeader = nextHf.evenPageHeader;
        if (bandKey === 'evenPageFooter') nextHf.evenFooter = nextHf.evenPageFooter;
        onChangeHeaderFooter?.(nextHf);
    };

    const insertTokenIntoFocused = (token) => {
        const target = focusedSlot || { band: 'header', section: 'center', bandKey: 'header', pageNumber: 1 };
        const cur = hf[target.bandKey]?.[target.section] || '';
        const el = slotInputRef.current;
        let nextText = `${cur}${cur ? ' ' : ''}${token}`;
        if (el && typeof el.selectionStart === 'number') {
            nextText = cur.slice(0, el.selectionStart) + token + cur.slice(el.selectionEnd);
        }
        updateHfSlot(target.bandKey, target.section, nextText);
    };

    const commitInlineCell = (coord) => {
        if (!coord || !canEdit || !onCommitCellChanges) {
            setEditingCoord(null);
            return;
        }
        const existing = activeSheet?.cells?.[coord];
        const parsed = parseTypedCellInput(draftVal, existing);
        if (parsed.cleared) {
            if (existing) {
                const cleared = { ...existing, val: '', textPrefixQuote: false };
                delete cleared.formula;
                onCommitCellChanges({ [coord]: cleared });
            }
        } else if (parsed.formula) {
            onCommitCellChanges({ [coord]: { formula: parsed.formula, textPrefixQuote: false } });
        } else {
            onCommitCellChanges({ [coord]: parsed });
        }
        setEditingCoord(null);
    };

    const renderSlotContent = (rawTemplate, pageNumber) => {
        const resolved = resolveHeaderFooterToken(rawTemplate || '', {
            pageNumber,
            totalPages,
            pageNumberFormat: hf.pageNumberFormat || '1',
            dateFormat: hf.dateFormat,
            timeFormat: hf.timeFormat,
            title,
            fileName: hf.fileName || title,
            folderPath: hf.folderPath,
            sheetName: activeSheet?.name || 'Sheet1',
            schoolName,
            authorName
        });

        if (!resolved.includes('&[Logo]')) {
            return resolved;
        }
        const parts = resolved.split(/(&\[Logo\])/i);
        return parts.map((part, idx) => {
            if (part.toLowerCase() === '&[logo]') {
                return schoolLogoUrl ? (
                    <img
                        key={idx}
                        src={schoolLogoUrl}
                        alt="Logo"
                        style={{ height: `${Math.min(28, Number(hf.logoHeightPt) || 18)}px` }}
                        className="inline-block object-contain align-middle mx-0.5"
                    />
                ) : (
                    <span key={idx} className="inline-flex items-center px-1 py-0.5 rounded bg-slate-200 text-slate-700 text-[9px] font-bold">
                        {schoolName}
                    </span>
                );
            }
            return <React.Fragment key={idx}>{part}</React.Fragment>;
        });
    };

    const STEP_SLOTS = [
        { band: 'header', section: 'left' },
        { band: 'header', section: 'center' },
        { band: 'header', section: 'right' },
        { band: 'footer', section: 'left' },
        { band: 'footer', section: 'center' },
        { band: 'footer', section: 'right' }
    ];

    const stepFocusedSlot = (delta, pageNumber) => {
        const pn = pageNumber || focusedSlot?.pageNumber || 1;
        const bandNames = resolveBandKeysForPage(pn);
        const curIdx = focusedSlot
            ? STEP_SLOTS.findIndex((s) => s.band === focusedSlot.band && s.section === focusedSlot.section)
            : 0;
        const nextIdx = (curIdx + delta + STEP_SLOTS.length) % STEP_SLOTS.length;
        const target = STEP_SLOTS[nextIdx];
        setFocusedSlot({
            band: target.band,
            section: target.section,
            bandKey: target.band === 'header' ? bandNames.hKey : bandNames.fKey,
            pageNumber: pn
        });
    };

    const pageColsGridStyle = {
        gridTemplateColumns: `repeat(${Math.max(1, colChunks.length)}, max-content)`
    };

    const resolvedScaleMode = (!printSettings?.scaleExplicit && printSettings?.scaleMode === 'fitCols')
        ? 'actual'
        : (printSettings?.scaleMode || 'actual');

    return (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {/* Page Layout View Controls + Contextual Header/Footer Ribbon */}
            <div className={`px-3 py-2 border-b flex flex-col gap-2 shrink-0 text-xs ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-700'
            }`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold text-[11px] flex items-center gap-1.5">
                            <LayoutTemplate size={13} />
                            Page Layout View ({totalPages} {totalPages === 1 ? 'Page' : 'Pages'})
                        </span>

                        <select
                            value={printSettings?.pageSize || 'A4'}
                            onChange={(e) => onUpdatePrintSettings?.({
                                pageSize: e.target.value,
                                rulerUnit: e.target.value === 'A4' ? 'cm' : 'in'
                            })}
                            className={`px-2 py-1 rounded-lg border text-[11px] font-medium ${isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                        >
                            <option value="A4">A4</option>
                            <option value="Letter">Letter</option>
                            <option value="Legal">Legal</option>
                        </select>

                        <select
                            value={printSettings?.orientation || 'landscape'}
                            onChange={(e) => onUpdatePrintSettings?.({ orientation: e.target.value })}
                            className={`px-2 py-1 rounded-lg border text-[11px] font-medium ${isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                        >
                            <option value="landscape">Landscape</option>
                            <option value="portrait">Portrait</option>
                        </select>

                        <select
                            value={printSettings?.margins || 'normal'}
                            onChange={(e) => onUpdatePrintSettings?.({ margins: e.target.value })}
                            className={`px-2 py-1 rounded-lg border text-[11px] font-medium ${isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                        >
                            <option value="normal">Normal Margins</option>
                            <option value="narrow">Narrow Margins</option>
                            <option value="wide">Wide Margins</option>
                            <option value="custom">Custom ({Math.round(marginsMm.leftMm)}/{Math.round(marginsMm.topMm)}mm)</option>
                        </select>

                        <select
                            value={resolvedScaleMode}
                            onChange={(e) => onUpdatePrintSettings?.({
                                scaleMode: e.target.value,
                                scaleExplicit: true
                            })}
                            title="Page print scale"
                            className={`px-2 py-1 rounded-lg border text-[11px] font-medium ${isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-50 border-slate-300'}`}
                        >
                            <option value="actual">Scale: 100% (Normal)</option>
                            <option value="fitCols">Fit All Columns</option>
                            <option value="fitRows">Fit All Rows</option>
                            <option value="fitPage">Fit Sheet on 1 Page</option>
                        </select>

                        {layoutPlan.effectiveScale < 0.99 && (
                            <button
                                type="button"
                                onClick={() => onUpdatePrintSettings?.({ scaleMode: 'actual', scaleExplicit: true })}
                                className="px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-600 dark:text-amber-300 text-[11px] font-semibold"
                                title="Reset sheet print scale back to 100%"
                            >
                                {Math.round(layoutPlan.effectiveScale * 100)}% • Reset 100%
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={onToggleRulers}
                            aria-pressed={showRulers}
                            className={`px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition ${
                                showRulers
                                    ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-600 dark:text-indigo-300'
                                    : isDark ? 'border-slate-700 text-slate-400' : 'border-slate-300 text-slate-600'
                            }`}
                        >
                            <Ruler size={12} /> Rulers
                        </button>

                        <button
                            type="button"
                            onClick={() => setShowMarginGuides((v) => !v)}
                            aria-pressed={showMarginGuides}
                            className={`px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition ${
                                showMarginGuides
                                    ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-600 dark:text-indigo-300'
                                    : isDark ? 'border-slate-700 text-slate-400' : 'border-slate-300 text-slate-600'
                            }`}
                        >
                            <Sliders size={12} /> Margin Guides
                        </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => onOpenHeaderFooterModal?.()}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition ${
                                isDark ? 'bg-slate-800 border-slate-700 hover:bg-slate-700' : 'bg-slate-50 border-slate-300 hover:bg-slate-100'
                            }`}
                        >
                            <LayoutTemplate size={12} className="text-indigo-500" /> Header &amp; Footer Setup
                        </button>
                        <button
                            type="button"
                            onClick={() => onOpenPrintPreview?.()}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-xs"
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

                {/* Contextual Header & Footer Tools Bar (appears when clicking any inline header/footer box) */}
                {focusedSlot && (
                    <div className={`px-3 py-2 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                        isDark ? 'bg-indigo-950/35 border-indigo-800/60' : 'bg-indigo-50/80 border-indigo-200'
                    }`}>
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-indigo-600 dark:text-indigo-300 uppercase tracking-wider text-[10px] mr-1 flex items-center gap-1">
                                <Sparkles size={11} /> Header &amp; Footer Design ({focusedSlot.band} • {focusedSlot.section}):
                            </span>
                            {HEADER_TOKENS.map((tok) => {
                                const Icon = tok.icon;
                                return (
                                    <button
                                        key={tok.token}
                                        type="button"
                                        onMouseDown={(e) => {
                                            e.preventDefault();
                                            insertTokenIntoFocused(tok.token);
                                        }}
                                        className={`px-2 py-1 rounded-md border font-semibold transition flex items-center gap-1 ${
                                            isDark
                                                ? 'bg-slate-900 border-slate-700 hover:border-indigo-400 text-slate-200'
                                                : 'bg-white border-indigo-200 hover:border-indigo-500 text-slate-700'
                                        }`}
                                    >
                                        {Icon && <Icon size={10} />}
                                        + {tok.label}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <select
                                value=""
                                onChange={(e) => {
                                    const preset = EXCEL_HF_PRESETS.find((p) => p.id === e.target.value);
                                    if (!preset) return;
                                    onChangeHeaderFooter?.({
                                        ...hf,
                                        enabled: preset.id !== 'none',
                                        header: { ...preset.header },
                                        footer: { ...preset.footer }
                                    });
                                }}
                                className={`px-2 py-1 rounded-md border text-[11px] ${isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-300'}`}
                            >
                                <option value="">Apply Preset...</option>
                                {EXCEL_HF_PRESETS.map((p) => (
                                    <option key={p.id} value={p.id}>{p.label}</option>
                                ))}
                            </select>

                            <label className="flex items-center gap-1 font-medium cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={Boolean(hf.differentFirstPage)}
                                    onChange={(e) => onChangeHeaderFooter?.({ ...hf, differentFirstPage: e.target.checked })}
                                    className="rounded text-indigo-600"
                                />
                                Different First Page
                            </label>

                            <label className="flex items-center gap-1 font-medium cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={Boolean(hf.differentOddEven)}
                                    onChange={(e) => onChangeHeaderFooter?.({ ...hf, differentOddEven: e.target.checked })}
                                    className="rounded text-indigo-600"
                                />
                                Odd &amp; Even
                            </label>

                            <label
                                onMouseDown={(e) => e.stopPropagation()}
                                className={`px-2 py-1 rounded-md border font-semibold cursor-pointer flex items-center gap-1 ${
                                    isDark ? 'bg-slate-900 border-slate-700 hover:border-indigo-400' : 'bg-white border-indigo-200 hover:border-indigo-500 text-indigo-700'
                                }`}
                                title="Upload picture/logo for &[Logo]"
                            >
                                <ImageIcon size={11} />
                                Upload Logo
                                <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (!file || !file.type.startsWith('image/')) return;
                                        const reader = new FileReader();
                                        reader.onload = () => {
                                            if (typeof reader.result === 'string') {
                                                const curText = hf[focusedSlot.bandKey]?.[focusedSlot.section] || '';
                                                const withTok = curText.includes('&[Logo]') ? curText : `${curText}${curText ? ' ' : ''}&[Logo]`;
                                                onChangeHeaderFooter?.({
                                                    ...hf,
                                                    enabled: true,
                                                    logoUrl: reader.result,
                                                    [focusedSlot.bandKey]: {
                                                        ...(hf[focusedSlot.bandKey] || {}),
                                                        [focusedSlot.section]: withTok
                                                    }
                                                });
                                            }
                                        };
                                        reader.readAsDataURL(file);
                                    }}
                                />
                            </label>

                            <div className="h-3.5 w-px bg-indigo-300/60 dark:bg-indigo-700/60" />

                            {[
                                {
                                    label: 'Page #s',
                                    checked: `${hf.footer?.left || ''}${hf.footer?.center || ''}${hf.footer?.right || ''}`.includes('&[Page]'),
                                    onToggle: (on) => onChangeHeaderFooter?.({
                                        ...hf,
                                        enabled: true,
                                        footer: { ...hf.footer, right: on ? 'Page &[Page] of &[Pages]' : '' }
                                    })
                                },
                                {
                                    label: 'Title',
                                    checked: `${hf.header?.left || ''}${hf.header?.center || ''}${hf.header?.right || ''}`.includes('&[File]') || `${hf.header?.left || ''}${hf.header?.center || ''}${hf.header?.right || ''}`.includes('&[Title]'),
                                    onToggle: (on) => onChangeHeaderFooter?.({
                                        ...hf,
                                        enabled: true,
                                        header: { ...hf.header, left: on ? '&[File]' : '' }
                                    })
                                },
                                {
                                    label: 'Sheet Name',
                                    checked: `${hf.header?.left || ''}${hf.header?.center || ''}${hf.header?.right || ''}`.includes('&[Sheet]'),
                                    onToggle: (on) => onChangeHeaderFooter?.({
                                        ...hf,
                                        enabled: true,
                                        header: { ...hf.header, center: on ? '&[Sheet]' : '' }
                                    })
                                },
                                {
                                    label: 'Date',
                                    checked: `${hf.header?.left || ''}${hf.header?.center || ''}${hf.header?.right || ''}${hf.footer?.left || ''}${hf.footer?.center || ''}${hf.footer?.right || ''}`.includes('&[Date]'),
                                    onToggle: (on) => onChangeHeaderFooter?.({
                                        ...hf,
                                        enabled: true,
                                        header: { ...hf.header, right: on ? '&[Date]' : '' }
                                    })
                                }
                            ].map((qg) => (
                                <label key={qg.label} className="flex items-center gap-1 font-medium cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={qg.checked}
                                        onChange={(e) => qg.onToggle(e.target.checked)}
                                        className="rounded text-emerald-600"
                                    />
                                    {qg.label}
                                </label>
                            ))}

                            <button
                                type="button"
                                onMouseDown={(e) => {
                                    e.preventDefault();
                                    const isHdr = focusedSlot.band === 'header';
                                    const bandNames = resolveBandKeysForPage(focusedSlot.pageNumber || 1);
                                    setFocusedSlot({
                                        ...focusedSlot,
                                        band: isHdr ? 'footer' : 'header',
                                        bandKey: isHdr ? bandNames.fKey : bandNames.hKey
                                    });
                                }}
                                className={`px-2 py-1 rounded-md border font-semibold flex items-center gap-1 ${
                                    isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-indigo-200 text-indigo-700'
                                }`}
                            >
                                <ArrowUpDown size={11} />
                                {focusedSlot.band === 'header' ? 'Go to Footer' : 'Go to Header'}
                            </button>

                            <button
                                type="button"
                                onClick={() => setFocusedSlot(null)}
                                className="px-2 py-1 rounded-md bg-indigo-600 text-white font-semibold flex items-center gap-1"
                            >
                                <Check size={11} /> Done
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Scrollable Multi-Page Desk */}
            <div className={`flex-1 overflow-auto p-6 ${isDark ? 'bg-slate-950' : 'bg-slate-200/90'}`}>
                <div className="inline-flex flex-col items-start min-w-full">
                    {/* Top Horizontal Ruler (aligned to Page 1 column) */}
                    {showRulers && (
                        <PageLayoutRulers
                            paperWidthPx={paper.widthPx}
                            paperHeightPx={paper.heightPx}
                            marginsMm={marginsMm}
                            unit={unit}
                            scale={scale}
                            isDark={isDark}
                            onToggleUnit={() => onUpdatePrintSettings?.({ rulerUnit: unit === 'cm' ? 'in' : 'cm' })}
                            onChangeMargins={(nextMargins) => onUpdatePrintSettings?.({ margins: 'custom', customMargins: nextMargins })}
                        />
                    )}

                    {/* Multi-Page Grid */}
                    <div style={pageColsGridStyle} className="grid gap-8 items-start">
                        {pages.map((page) => {
                            const { hKey, fKey } = resolveBandKeysForPage(page.pageNumber);
                            const rawH = hf[hKey] || {};
                            const rawF = hf[fKey] || {};
                            const scaledW = paper.widthPx * scale;
                            const scaledH = paper.heightPx * scale;

                            const hfZoneStyle = {
                                fontFamily: hf.style?.fontFamily || 'system-ui, sans-serif',
                                fontSize: `${Math.max(10, (Number(hf.style?.fontSizePt) || 10) * (hf.scaleWithDoc !== false ? page.effectiveScale : 1)) * 1.15}px`,
                                fontWeight: hf.style?.bold ? 700 : 400,
                                fontStyle: hf.style?.italic ? 'italic' : 'normal',
                                textDecoration: hf.style?.underline ? 'underline' : 'none',
                                color: hf.style?.color || '#334155'
                            };

                            const tableTotalW = (printSettings?.printRowColHeaders ? 34 : 0) + page.colIndices.reduce((acc, cIdx) => acc + getColW(cIdx), 0);

                            return (
                                <div key={`pl_${page.pageNumber}`} className="flex items-start">
                                    {/* Left Vertical Ruler on first column pages */}
                                    {showRulers && page.colGridIndex === 0 && (
                                        <SheetVerticalRuler
                                            paperHeightPx={paper.heightPx}
                                            marginsMm={marginsMm}
                                            unit={unit}
                                            scale={scale}
                                            isDark={isDark}
                                            onChangeMargins={(nextMargins) => onUpdatePrintSettings?.({ margins: 'custom', customMargins: nextMargins })}
                                        />
                                    )}

                                    <div className="flex flex-col items-center gap-1.5">
                                        <div className={`text-[10px] font-semibold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                            Page {page.pageNumber} of {totalPages} • {colToLetter(page.colStart)}{page.rowStart}:{colToLetter(page.colEnd)}{page.rowEnd}
                                        </div>

                                        {/* Physical Scaled Paper Tile */}
                                        <div
                                            style={{ width: `${scaledW}px`, height: `${scaledH}px` }}
                                            className="relative shrink-0"
                                        >
                                            <div
                                                style={{
                                                    width: `${paper.widthPx}px`,
                                                    height: `${paper.heightPx}px`,
                                                    transform: `scale(${scale})`,
                                                    transformOrigin: 'top left'
                                                }}
                                                className={`relative bg-white text-slate-900 shadow-2xl border border-slate-300 rounded-xs overflow-hidden flex flex-col justify-between ${
                                                    printSettings?.blackAndWhite ? 'grayscale' : ''
                                                }`}
                                            >
                                                {showMarginGuides && (
                                                    <InteractiveMarginsOverlay
                                                        paperWidthPx={paper.widthPx}
                                                        paperHeightPx={paper.heightPx}
                                                        marginsMm={marginsMm}
                                                        unit={unit}
                                                        scale={scale}
                                                        onChangeMargins={(nextMargins) => onUpdatePrintSettings?.({ margins: 'custom', customMargins: nextMargins })}
                                                    />
                                                )}

                                                {/* Top Interactive 3-Zone Header Band */}
                                                <div
                                                    style={{
                                                        height: `${marginsPx.top}px`,
                                                        paddingTop: `${marginsPx.header}px`,
                                                        paddingLeft: hf.alignWithMargins !== false ? `${marginsPx.left}px` : '14px',
                                                        paddingRight: hf.alignWithMargins !== false ? `${marginsPx.right}px` : '14px'
                                                    }}
                                                    className="relative z-10 grid grid-cols-3 gap-2 items-start shrink-0 group/hdr"
                                                >
                                                    {['left', 'center', 'right'].map((sec) => {
                                                        const isEditingSlot = focusedSlot?.band === 'header' && focusedSlot?.section === sec && focusedSlot?.pageNumber === page.pageNumber;
                                                        const rawText = rawH[sec] || '';
                                                        const alignCls = sec === 'left' ? 'text-left' : sec === 'right' ? 'text-right' : 'text-center';

                                                        return (
                                                            <div
                                                                key={`h_${sec}`}
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    if (!canEdit) return;
                                                                    setEditingCoord(null);
                                                                    setFocusedSlot({ band: 'header', section: sec, bandKey: hKey, pageNumber: page.pageNumber });
                                                                }}
                                                                style={hfZoneStyle}
                                                                className={`min-h-[28px] px-2 py-1 rounded border transition cursor-text ${alignCls} ${
                                                                    isEditingSlot
                                                                        ? 'border-indigo-500 bg-indigo-50/75 ring-2 ring-indigo-500/20'
                                                                        : rawText
                                                                            ? 'border-transparent hover:border-dashed hover:border-slate-400'
                                                                            : 'border-dashed border-slate-300/80 hover:border-indigo-400 bg-slate-50/50'
                                                                }`}
                                                            >
                                                                {isEditingSlot ? (
                                                                    <textarea
                                                                        ref={slotInputRef}
                                                                        autoFocus
                                                                        rows={Math.max(1, rawText.split('\n').length)}
                                                                        value={rawText}
                                                                        onChange={(e) => updateHfSlot(hKey, sec, e.target.value)}
                                                                        onKeyDown={(e) => {
                                                                            if (e.key === 'Tab') {
                                                                                e.preventDefault();
                                                                                stepFocusedSlot(e.shiftKey ? -1 : 1, page.pageNumber);
                                                                            } else if (e.key === 'Escape') {
                                                                                setFocusedSlot(null);
                                                                            }
                                                                        }}
                                                                        placeholder="Click to add header"
                                                                        className={`w-full bg-transparent outline-none resize-none text-[11px] leading-tight text-slate-900 ${alignCls}`}
                                                                    />
                                                                ) : rawText ? (
                                                                    <div className="whitespace-pre-wrap break-words leading-tight">
                                                                        {renderSlotContent(rawText, page.pageNumber)}
                                                                    </div>
                                                                ) : (
                                                                    <span className="text-[10px] text-slate-400 italic select-none">
                                                                        Click to add header
                                                                    </span>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>

                                                {/* Printable Content Body Area */}
                                                <div
                                                    style={{
                                                        paddingLeft: `${marginsPx.left}px`,
                                                        paddingRight: `${marginsPx.right}px`
                                                    }}
                                                    className={`flex-1 overflow-hidden flex ${
                                                        printSettings?.centerHorizontally ? 'justify-center' : 'justify-start'
                                                    } ${
                                                        printSettings?.centerVertically ? 'items-center' : 'items-start'
                                                    }`}
                                                >
                                                    <div
                                                        style={{
                                                            transform: page.effectiveScale !== 1 ? `scale(${page.effectiveScale})` : undefined,
                                                            transformOrigin: 'top left'
                                                        }}
                                                    >
                                                        <table
                                                            style={{ width: `${tableTotalW}px` }}
                                                            className="border-collapse table-fixed text-[12px]"
                                                        >
                                                            <colgroup>
                                                                {printSettings?.printRowColHeaders && <col style={{ width: '34px' }} />}
                                                                {page.colIndices.map((cIdx) => (
                                                                    <col key={`cg_${cIdx}`} style={{ width: `${getColW(cIdx)}px` }} />
                                                                ))}
                                                            </colgroup>
                                                            {printSettings?.printRowColHeaders && (
                                                                <thead>
                                                                    <tr className="bg-slate-100 text-slate-600">
                                                                        <th className="h-[22px] border border-slate-300 text-[10px]" />
                                                                        {page.colIndices.map((cIdx) => (
                                                                            <th
                                                                                key={`hc_${cIdx}`}
                                                                                className="h-[22px] border border-slate-300 font-semibold text-[10px]"
                                                                            >
                                                                                {colToLetter(cIdx)}
                                                                            </th>
                                                                        ))}
                                                                    </tr>
                                                                </thead>
                                                            )}
                                                            <tbody>
                                                                {page.rowNumbers.map((rNum, rPos) => {
                                                                    const isRepeatRow = rPos < page.repeatRows.length;
                                                                    return (
                                                                        <tr key={`pr_${rNum}_${rPos}`} style={{ height: `${getRowH(rNum)}px` }}>
                                                                            {printSettings?.printRowColHeaders && (
                                                                                <td className="w-8 border border-slate-300 bg-slate-100 text-center text-[10px] font-semibold text-slate-600">
                                                                                    {rNum}
                                                                                </td>
                                                                            )}
                                                                            {page.colIndices.map((cIdx, cPos) => {
                                                                                const coord = `${colToLetter(cIdx)}${rNum}`;
                                                                                const cell = activeSheet?.cells?.[coord];
                                                                                if (cell?.isMergedChild) return null;
                                                                                const isSelected = selectedCell === coord && !isRepeatRow;
                                                                                const isEditingThis = editingCoord === coord && !isRepeatRow;
                                                                                const showGrid = printSettings?.printGridlines !== false;
                                                                                const dispVal = formatCellDisplayValue(cell);

                                                                                return (
                                                                                    <td
                                                                                        key={`${coord}_${cPos}`}
                                                                                        colSpan={cell?.colSpan > 1 ? Math.min(cell.colSpan, page.colIndices.length - cPos) : undefined}
                                                                                        rowSpan={cell?.rowSpan > 1 ? Math.min(cell.rowSpan, page.rowNumbers.length - rPos) : undefined}
                                                                                        onClick={() => {
                                                                                            setFocusedSlot(null);
                                                                                            onSelectCell?.(coord);
                                                                                        }}
                                                                                        onDoubleClick={() => {
                                                                                            if (!canEdit || isRepeatRow) return;
                                                                                            setEditingCoord(coord);
                                                                                            setDraftVal(cell?.formula ? String(cell.formula) : String(cell?.val ?? ''));
                                                                                        }}
                                                                                        style={{
                                                                                            backgroundColor: cell?.bg || '#ffffff',
                                                                                            color: cell?.color || '#0f172a',
                                                                                            fontWeight: cell?.bold ? 700 : 400,
                                                                                            fontStyle: cell?.italic ? 'italic' : 'normal',
                                                                                            fontFamily: cell?.fontFamily || undefined,
                                                                                            fontSize: cell?.fontSize ? `${cell.fontSize}px` : '12px',
                                                                                            textAlign: cell?.align || (typeof cell?.val === 'number' ? 'right' : 'left'),
                                                                                            borderTop: typeof cell?.borders?.top === 'string' ? cell.borders.top : undefined,
                                                                                            borderRight: typeof cell?.borders?.right === 'string' ? cell.borders.right : undefined,
                                                                                            borderBottom: typeof cell?.borders?.bottom === 'string' ? cell.borders.bottom : undefined,
                                                                                            borderLeft: typeof cell?.borders?.left === 'string' ? cell.borders.left : undefined
                                                                                        }}
                                                                                        className={`px-2 py-1 truncate relative cursor-cell ${
                                                                                            showGrid ? 'border border-slate-300' : ''
                                                                                        } ${isSelected ? 'outline outline-2 outline-emerald-600 z-10' : ''}`}
                                                                                    >
                                                                                        {isEditingThis ? (
                                                                                            <input
                                                                                                autoFocus
                                                                                                type="text"
                                                                                                value={draftVal}
                                                                                                onChange={(e) => setDraftVal(e.target.value)}
                                                                                                onBlur={() => commitInlineCell(coord)}
                                                                                                onKeyDown={(e) => {
                                                                                                    if (e.key === 'Enter') {
                                                                                                        e.preventDefault();
                                                                                                        commitInlineCell(coord);
                                                                                                    } else if (e.key === 'Escape') {
                                                                                                        setEditingCoord(null);
                                                                                                    }
                                                                                                }}
                                                                                                className="w-full h-full bg-white text-slate-900 outline-none text-[11px]"
                                                                                            />
                                                                                        ) : dispVal}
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

                                                {/* Static Embedded Chart Indicator on Page 1 */}
                                                {page.pageNumber === 1 && Array.isArray(activeSheet?.charts) && activeSheet.charts.length > 0 && (
                                                    <div className="mx-6 mb-1 px-2.5 py-1 rounded border border-indigo-200 bg-indigo-50/60 text-[10px] text-indigo-700 flex items-center justify-between gap-2 z-10">
                                                        <span className="flex items-center gap-1 font-medium">
                                                            <Layers size={11} /> {activeSheet.charts.length} embedded chart{activeSheet.charts.length > 1 ? 's' : ''} anchored on sheet
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => onInspectChart?.(activeSheet.charts[0])}
                                                            className="underline font-bold hover:text-indigo-900"
                                                        >
                                                            Switch to Normal View to move/edit
                                                        </button>
                                                    </div>
                                                )}

                                                {/* Bottom Interactive 3-Zone Footer Band */}
                                                <div
                                                    style={{
                                                        height: `${marginsPx.bottom}px`,
                                                        paddingBottom: `${marginsPx.footer}px`,
                                                        paddingLeft: hf.alignWithMargins !== false ? `${marginsPx.left}px` : '14px',
                                                        paddingRight: hf.alignWithMargins !== false ? `${marginsPx.right}px` : '14px'
                                                    }}
                                                    className="relative z-10 grid grid-cols-3 gap-2 items-end shrink-0 group/ftr"
                                                >
                                                    {['left', 'center', 'right'].map((sec) => {
                                                        const isEditingSlot = focusedSlot?.band === 'footer' && focusedSlot?.section === sec && focusedSlot?.pageNumber === page.pageNumber;
                                                        const rawText = rawF[sec] || '';
                                                        const alignCls = sec === 'left' ? 'text-left' : sec === 'right' ? 'text-right' : 'text-center';

                                                        return (
                                                            <div
                                                                key={`f_${sec}`}
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    if (!canEdit) return;
                                                                    setEditingCoord(null);
                                                                    setFocusedSlot({ band: 'footer', section: sec, bandKey: fKey, pageNumber: page.pageNumber });
                                                                }}
                                                                style={hfZoneStyle}
                                                                className={`min-h-[28px] px-2 py-1 rounded border transition cursor-text ${alignCls} ${
                                                                    isEditingSlot
                                                                        ? 'border-indigo-500 bg-indigo-50/75 ring-2 ring-indigo-500/20'
                                                                        : rawText
                                                                            ? 'border-transparent hover:border-dashed hover:border-slate-400'
                                                                            : 'border-dashed border-slate-300/80 hover:border-indigo-400 bg-slate-50/50'
                                                                }`}
                                                            >
                                                                {isEditingSlot ? (
                                                                    <textarea
                                                                        ref={slotInputRef}
                                                                        autoFocus
                                                                        rows={Math.max(1, rawText.split('\n').length)}
                                                                        value={rawText}
                                                                        onChange={(e) => updateHfSlot(fKey, sec, e.target.value)}
                                                                        onKeyDown={(e) => {
                                                                            if (e.key === 'Tab') {
                                                                                e.preventDefault();
                                                                                stepFocusedSlot(e.shiftKey ? -1 : 1, page.pageNumber);
                                                                            } else if (e.key === 'Escape') {
                                                                                setFocusedSlot(null);
                                                                            }
                                                                        }}
                                                                        placeholder="Click to add footer"
                                                                        className={`w-full bg-transparent outline-none resize-none text-[11px] leading-tight text-slate-900 ${alignCls}`}
                                                                    />
                                                                ) : rawText ? (
                                                                    <div className="whitespace-pre-wrap break-words leading-tight">
                                                                        {renderSlotContent(rawText, page.pageNumber)}
                                                                    </div>
                                                                ) : (
                                                                    <span className="text-[10px] text-slate-400 italic select-none">
                                                                        Click to add footer
                                                                    </span>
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
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
}
