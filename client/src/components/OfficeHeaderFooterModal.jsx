'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
    X, LayoutTemplate, Calendar, Hash, FileText, Sparkles,
    Check, Trash2, AlignLeft, AlignCenter, AlignRight, Image as ImageIcon,
    Bold, Italic, Underline
} from 'lucide-react';
import {
    DEFAULT_HEADER_FOOTER_CONFIG,
    EXCEL_HF_PRESETS,
    normalizeHeaderFooterConfig,
    resolveHeaderFooterToken
} from '@/lib/officePrintShareUtils';

const QUICK_TOKENS = [
    { token: '&[Page]', label: 'Page #', desc: 'Current page or slide number' },
    { token: '&[Pages]', label: 'Total Pages', desc: 'Total page/sheet count' },
    { token: '&[Date]', label: 'Date', desc: 'Current formatted date' },
    { token: '&[Time]', label: 'Time', desc: 'Current time' },
    { token: '&[File]', label: 'File Name', desc: 'Workbook / document file name' },
    { token: '&[Path]', label: 'Cloud Path', desc: 'Office Cloud folder path' },
    { token: '&[Title]', label: 'Doc Title', desc: 'Document/Deck/Workbook title' },
    { token: '&[Sheet]', label: 'Sheet / Tab', desc: 'Active sheet or section name' },
    { token: '&[School]', label: 'School', desc: 'Institution code or name' },
    { token: '&[Author]', label: 'Author', desc: 'Document author name' },
    { token: '&[Logo]', label: 'Logo Crest', desc: 'Insert School or Custom Logo image' }
];

const ACADEMIC_PRESETS = EXCEL_HF_PRESETS;

export default function OfficeHeaderFooterModal({
    isOpen,
    onClose,
    appType = 'word', // 'word' | 'excel' | 'slides'
    value,
    onChange,
    onApplyAll,
    isDark = false,
    title = 'Untitled Document',
    sheetName = 'Sheet1',
    schoolName = 'LabSuite',
    authorName = 'Instructor',
    schoolLogoUrl = ''
}) {
    const { t } = useTranslation(['office', 'common']);
    const [draft, setDraft] = useState(() => normalizeHeaderFooterConfig(value, title));
    const [activeBandTab, setActiveBandTab] = useState('default'); // 'default' | 'first' | 'even'
    const [pptTab, setPptTab] = useState('slide'); // 'slide' | 'handout'
    const [focusedField, setFocusedField] = useState({ zone: 'header', slot: 'right' });
    const [applyScopeExcel, setApplyScopeExcel] = useState('workbook'); // 'sheet' | 'workbook'
    const inputRefs = useRef({});

    useEffect(() => {
        if (isOpen) {
            const norm = normalizeHeaderFooterConfig(value, title);
            setDraft(norm);
            setApplyScopeExcel(norm.applyToAllSheets === false ? 'sheet' : 'workbook');
            setActiveBandTab('default');
            setPptTab('slide');
        }
    }, [isOpen, value, title]);

    if (!isOpen) return null;

    const surfaceCls = isDark
        ? 'bg-slate-900 border-slate-700 text-slate-100'
        : 'bg-white border-slate-200 text-slate-900';
    const subCardCls = isDark
        ? 'bg-slate-950/70 border-slate-800'
        : 'bg-slate-50 border-slate-200';
    const inputCls = isDark
        ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder-slate-500'
        : 'bg-white border-slate-300 text-slate-900 placeholder-slate-400';
    const mutedCls = isDark ? 'text-slate-400' : 'text-slate-500';

    const getZoneKeys = () => {
        if (activeBandTab === 'first') return { hKey: 'firstPageHeader', fKey: 'firstPageFooter' };
        if (activeBandTab === 'even') return { hKey: 'evenPageHeader', fKey: 'evenPageFooter' };
        return { hKey: 'header', fKey: 'footer' };
    };

    const insertToken = (token) => {
        if (appType === 'slides') {
            if (pptTab === 'slide') {
                setDraft((prev) => ({
                    ...prev,
                    showFooterOnSlides: true,
                    slideFooterText: `${prev.slideFooterText || ''}${prev.slideFooterText ? ' ' : ''}${token}`
                }));
            } else {
                const target = focusedField.slot === 'handoutHeader' ? 'handoutHeader' : 'handoutFooter';
                setDraft((prev) => ({
                    ...prev,
                    [target]: `${prev[target] || ''}${prev[target] ? ' ' : ''}${token}`
                }));
            }
            return;
        }
        const { hKey, fKey } = getZoneKeys();
        const bandKey = focusedField.zone === 'footer' ? fKey : hKey;
        const slotKey = focusedField.slot || 'center';
        const refKey = `${bandKey}.${slotKey}`;
        const el = inputRefs.current[refKey];
        setDraft((prev) => {
            const cur = prev[bandKey]?.[slotKey] || '';
            let nextVal = `${cur}${cur ? ' ' : ''}${token}`;
            if (el && typeof el.selectionStart === 'number') {
                const start = el.selectionStart;
                const end = el.selectionEnd;
                nextVal = cur.slice(0, start) + token + cur.slice(end);
            }
            return {
                ...prev,
                enabled: true,
                [bandKey]: { ...(prev[bandKey] || {}), [slotKey]: nextVal }
            };
        });
    };

    const previewCtx = {
        pageNumber: activeBandTab === 'even' ? 2 : 1,
        totalPages: 4,
        pageNumberFormat: draft.pageNumberFormat || '1',
        dateFormat: draft.dateFormat || 'DD MMM YYYY',
        timeFormat: draft.timeFormat || '12h',
        title,
        fileName: draft.fileName || title,
        folderPath: draft.folderPath || '',
        sheetName,
        schoolName,
        authorName
    };

    const { hKey, fKey } = getZoneKeys();
    const curHeader = draft[hKey] || DEFAULT_HEADER_FOOTER_CONFIG.header;
    const curFooter = draft[fKey] || DEFAULT_HEADER_FOOTER_CONFIG.footer;

    const handleSave = (applyScope = 'all') => {
        const finalDraft = normalizeHeaderFooterConfig({
            ...draft,
            applyToAllSheets: appType === 'excel' ? applyScopeExcel === 'workbook' : true
        }, title);
        if (appType === 'slides' && onApplyAll && applyScope === 'all') {
            onApplyAll(finalDraft);
        } else {
            onChange?.(finalDraft, appType === 'excel' ? applyScopeExcel : applyScope);
        }
        onClose?.();
    };

    const handleLogoUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file || !file.type.startsWith('image/')) return;
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                setDraft((p) => ({ ...p, logoUrl: reader.result }));
            }
        };
        reader.readAsDataURL(file);
    };

    return (
        <div className="fixed inset-0 z-[105] flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs">
            <div className={`w-full max-w-3xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] ${surfaceCls}`}>
                {/* Modal Header */}
                <div className={`px-5 py-3.5 border-b flex items-center justify-between ${isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'}`}>
                    <div className="flex items-center gap-2.5">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${appType === 'excel' ? 'bg-emerald-500/15 text-emerald-500' : appType === 'slides' ? 'bg-amber-500/15 text-amber-500' : 'bg-blue-500/15 text-blue-500'}`}>
                            <LayoutTemplate size={16} />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold">
                                {appType === 'slides' ? t('headerFooter.title', { ns: 'office', defaultValue: 'Header & Footer' }) : t('actions.headerFooter', { ns: 'office', defaultValue: 'Headers & Footers Options' })}
                            </h3>
                            <p className={`text-[11px] ${mutedCls}`}>
                                Configure running headers, footers, dynamic tokens, and page numbering rules
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className={`p-1.5 rounded-lg transition ${isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200'}`}
                    >
                        <X size={16} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
                    {appType === 'slides' ? (
                        <>
                            {/* PowerPoint 2007 Slide / Notes & Handouts Tabs */}
                            <div className={`flex items-center gap-1 p-1 rounded-xl border ${subCardCls}`}>
                                {[
                                    { id: 'slide', label: 'Slide' },
                                    { id: 'handout', label: 'Notes and Handouts' }
                                ].map((t) => (
                                    <button
                                        key={t.id}
                                        type="button"
                                        onClick={() => setPptTab(t.id)}
                                        className={`flex-1 py-1.5 rounded-lg font-semibold transition ${
                                            pptTab === t.id
                                                ? 'bg-amber-600 text-white shadow-xs'
                                                : `${mutedCls} hover:opacity-80`
                                        }`}
                                    >
                                        {t.label}
                                    </button>
                                ))}
                            </div>

                            {pptTab === 'slide' ? (
                                <div className="space-y-3">
                                    <div className={`p-3.5 rounded-xl border space-y-2.5 ${subCardCls}`}>
                                        <div className="font-bold text-[11px] uppercase tracking-wider text-amber-500">
                                            Include on Slide
                                        </div>

                                        {/* Date & Time */}
                                        <label className="flex items-center gap-2 font-semibold cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(draft.showDateTime)}
                                                onChange={(e) => setDraft((p) => ({ ...p, showDateTime: e.target.checked }))}
                                                className="rounded border-slate-400 text-amber-600"
                                            />
                                            <Calendar size={13} className="text-amber-500" />
                                            Date and Time
                                        </label>

                                        {draft.showDateTime && (
                                            <div className="pl-6 space-y-2">
                                                <label className="flex items-center gap-2 cursor-pointer">
                                                    <input
                                                        type="radio"
                                                        name="pptDateMode"
                                                        checked={draft.dateTimeMode !== 'fixed'}
                                                        onChange={() => setDraft((p) => ({ ...p, dateTimeMode: 'auto' }))}
                                                    />
                                                    <span>Update automatically ({resolveHeaderFooterToken('&[Date]', previewCtx)})</span>
                                                </label>
                                                <div className="flex items-center gap-2">
                                                    <label className="flex items-center gap-2 cursor-pointer shrink-0">
                                                        <input
                                                            type="radio"
                                                            name="pptDateMode"
                                                            checked={draft.dateTimeMode === 'fixed'}
                                                            onChange={() => setDraft((p) => ({ ...p, dateTimeMode: 'fixed' }))}
                                                        />
                                                        <span>Fixed:</span>
                                                    </label>
                                                    <input
                                                        type="text"
                                                        disabled={draft.dateTimeMode !== 'fixed'}
                                                        value={draft.fixedDateText || ''}
                                                        onChange={(e) => setDraft((p) => ({ ...p, fixedDateText: e.target.value }))}
                                                        placeholder="e.g., Term II • 2026-27"
                                                        className={`flex-1 px-2.5 py-1 rounded-lg border text-xs disabled:opacity-50 ${inputCls}`}
                                                    />
                                                </div>
                                            </div>
                                        )}

                                        {/* Slide Number */}
                                        <label className="flex items-center gap-2 font-semibold cursor-pointer pt-1">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(draft.showSlideNumber)}
                                                onChange={(e) => setDraft((p) => ({ ...p, showSlideNumber: e.target.checked }))}
                                                className="rounded border-slate-400 text-amber-600"
                                            />
                                            <Hash size={13} className="text-amber-500" />
                                            Slide number
                                        </label>

                                        {/* Footer text */}
                                        <div className="space-y-1.5 pt-1">
                                            <label className="flex items-center gap-2 font-semibold cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={Boolean(draft.showFooterOnSlides)}
                                                    onChange={(e) => setDraft((p) => ({ ...p, showFooterOnSlides: e.target.checked }))}
                                                    className="rounded border-slate-400 text-amber-600"
                                                />
                                                <FileText size={13} className="text-amber-500" />
                                                Footer
                                            </label>
                                            <input
                                                type="text"
                                                disabled={!draft.showFooterOnSlides}
                                                value={draft.slideFooterText || ''}
                                                onFocus={() => setFocusedField({ zone: 'slideFooter', slot: 'slideFooterText' })}
                                                onChange={(e) => setDraft((p) => ({ ...p, slideFooterText: e.target.value }))}
                                                placeholder={`${schoolName} • Interactive Classroom Deck`}
                                                className={`w-full px-3 py-1.5 rounded-lg border text-xs disabled:opacity-50 ${inputCls}`}
                                            />
                                        </div>

                                        {/* Don't show on title slide */}
                                        <label className="flex items-center gap-2 font-semibold cursor-pointer pt-1">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(draft.differentFirstPage)}
                                                onChange={(e) => setDraft((p) => ({ ...p, differentFirstPage: e.target.checked }))}
                                                className="rounded border-slate-400 text-amber-600"
                                            />
                                            Don&apos;t show on title slide
                                        </label>
                                    </div>
                                </div>
                            ) : (
                                <div className={`p-3.5 rounded-xl border space-y-3 ${subCardCls}`}>
                                    <div className="font-bold text-[11px] uppercase tracking-wider text-amber-500">
                                        Include on Printed Handouts &amp; Notes Pages
                                    </div>
                                    <label className="flex items-center gap-2 font-semibold cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(draft.handoutShowDate)}
                                            onChange={(e) => setDraft((p) => ({ ...p, handoutShowDate: e.target.checked }))}
                                            className="rounded border-slate-400 text-amber-600"
                                        />
                                        Date and Time
                                    </label>
                                    <div>
                                        <label className={`block text-[11px] font-semibold mb-1 ${mutedCls}`}>Handout Header</label>
                                        <input
                                            type="text"
                                            value={draft.handoutHeader || ''}
                                            onFocus={() => setFocusedField({ zone: 'handout', slot: 'handoutHeader' })}
                                            onChange={(e) => setDraft((p) => ({ ...p, handoutHeader: e.target.value }))}
                                            placeholder="e.g., &[School] — Lecture Handouts"
                                            className={`w-full px-3 py-1.5 rounded-lg border text-xs ${inputCls}`}
                                        />
                                    </div>
                                    <label className="flex items-center gap-2 font-semibold cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(draft.handoutShowPageNumber)}
                                            onChange={(e) => setDraft((p) => ({ ...p, handoutShowPageNumber: e.target.checked }))}
                                            className="rounded border-slate-400 text-amber-600"
                                        />
                                        Page number
                                    </label>
                                    <div>
                                        <label className={`block text-[11px] font-semibold mb-1 ${mutedCls}`}>Handout Footer</label>
                                        <input
                                            type="text"
                                            value={draft.handoutFooter || ''}
                                            onFocus={() => setFocusedField({ zone: 'handout', slot: 'handoutFooter' })}
                                            onChange={(e) => setDraft((p) => ({ ...p, handoutFooter: e.target.value }))}
                                            placeholder="e.g., &[Title] • Page &[Page] of &[Pages]"
                                            className={`w-full px-3 py-1.5 rounded-lg border text-xs ${inputCls}`}
                                        />
                                    </div>
                                </div>
                            )}

                            {/* Token chips for slides */}
                            <div className="flex flex-wrap gap-1.5">
                                {QUICK_TOKENS.filter((t) => ['&[Date]', '&[Title]', '&[School]', '&[Author]', '&[Page]', '&[Pages]'].includes(t.token)).map((tok) => (
                                    <button
                                        key={tok.token}
                                        type="button"
                                        onClick={() => insertToken(tok.token)}
                                        className={`px-2 py-1 rounded-md border text-[11px] font-medium transition ${isDark ? 'bg-slate-800 border-slate-700 hover:border-amber-500 text-slate-200' : 'bg-slate-100 border-slate-300 hover:border-amber-500 text-slate-800'}`}
                                        title={tok.desc}
                                    >
                                        + {tok.label}
                                    </button>
                                ))}
                            </div>
                        </>
                    ) : (
                        <>
                            {/* Quick Google Sheets Style Field Toggles */}
                            <div className={`p-3 rounded-xl border flex flex-wrap items-center gap-3 ${subCardCls}`}>
                                <span className={`text-[10px] font-bold uppercase tracking-wider ${mutedCls}`}>Quick Toggles:</span>
                                {[
                                    {
                                        label: 'Page numbers',
                                        checked: `${curFooter.left}${curFooter.center}${curFooter.right}`.includes('&[Page]'),
                                        onToggle: (on) => setDraft((p) => ({
                                            ...p,
                                            enabled: true,
                                            [fKey]: { ...(p[fKey] || {}), right: on ? 'Page &[Page] of &[Pages]' : '' }
                                        }))
                                    },
                                    {
                                        label: 'Workbook / Doc title',
                                        checked: `${curHeader.left}${curHeader.center}${curHeader.right}`.includes('&[Title]') || `${curHeader.left}${curHeader.center}${curHeader.right}`.includes('&[File]'),
                                        onToggle: (on) => setDraft((p) => ({
                                            ...p,
                                            enabled: true,
                                            [hKey]: { ...(p[hKey] || {}), right: on ? '&[Title]' : '' }
                                        }))
                                    },
                                    {
                                        label: 'Sheet name',
                                        checked: `${curHeader.left}${curHeader.center}${curHeader.right}`.includes('&[Sheet]'),
                                        onToggle: (on) => setDraft((p) => ({
                                            ...p,
                                            enabled: true,
                                            [hKey]: { ...(p[hKey] || {}), center: on ? '&[Sheet]' : '' }
                                        }))
                                    },
                                    {
                                        label: 'Current date',
                                        checked: `${curFooter.left}${curFooter.center}${curFooter.right}`.includes('&[Date]'),
                                        onToggle: (on) => setDraft((p) => ({
                                            ...p,
                                            enabled: true,
                                            [fKey]: { ...(p[fKey] || {}), left: on ? '&[School] • &[Date]' : '' }
                                        }))
                                    },
                                    {
                                        label: 'Current time',
                                        checked: `${curFooter.left}${curFooter.center}${curFooter.right}`.includes('&[Time]'),
                                        onToggle: (on) => setDraft((p) => ({
                                            ...p,
                                            enabled: true,
                                            [fKey]: { ...(p[fKey] || {}), center: on ? '&[Time]' : '' }
                                        }))
                                    }
                                ].map((tog) => (
                                    <label key={tog.label} className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-medium">
                                        <input
                                            type="checkbox"
                                            checked={tog.checked}
                                            onChange={(e) => tog.onToggle(e.target.checked)}
                                            className="rounded text-emerald-600"
                                        />
                                        <span>{tog.label}</span>
                                    </label>
                                ))}
                            </div>

                            {/* Master Enable + Presets */}
                            <div className="flex items-center justify-between flex-wrap gap-2">
                                <label className="flex items-center gap-2 font-bold cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={Boolean(draft.enabled)}
                                        onChange={(e) => setDraft((p) => ({ ...p, enabled: e.target.checked }))}
                                        className="rounded border-slate-400 text-indigo-600"
                                    />
                                    <span>Enable Running Headers &amp; Footers</span>
                                </label>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                    {ACADEMIC_PRESETS.map((preset) => (
                                        <button
                                            key={preset.id}
                                            type="button"
                                            onClick={() => setDraft((p) => ({
                                                ...p,
                                                enabled: preset.id !== 'none',
                                                header: { ...preset.header },
                                                footer: { ...preset.footer }
                                            }))}
                                            className={`px-2 py-1 rounded-md text-[10px] font-semibold border transition ${isDark ? 'bg-slate-800 border-slate-700 hover:border-indigo-500 text-slate-200' : 'bg-slate-100 border-slate-300 hover:border-indigo-500 text-slate-700'}`}
                                        >
                                            <Sparkles size={10} className="inline mr-1 text-indigo-500" />
                                            {preset.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Band Selector: Default / Different First Page / Different Even Page */}
                            <div className={`p-3 rounded-xl border space-y-2.5 ${subCardCls}`}>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-3 flex-wrap">
                                        <label className="flex items-center gap-1.5 cursor-pointer font-semibold">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(draft.differentFirstPage)}
                                                onChange={(e) => {
                                                    const checked = e.target.checked;
                                                    setDraft((p) => ({ ...p, differentFirstPage: checked }));
                                                    if (!checked && activeBandTab === 'first') setActiveBandTab('default');
                                                }}
                                                className="rounded border-slate-400 text-indigo-600"
                                            />
                                            <span>Different First Page</span>
                                        </label>
                                        <label className="flex items-center gap-1.5 cursor-pointer font-semibold">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(draft.differentOddEven)}
                                                onChange={(e) => {
                                                    const checked = e.target.checked;
                                                    setDraft((p) => ({ ...p, differentOddEven: checked }));
                                                    if (!checked && activeBandTab === 'even') setActiveBandTab('default');
                                                }}
                                                className="rounded border-slate-400 text-indigo-600"
                                            />
                                            <span>Different Odd &amp; Even Pages</span>
                                        </label>
                                        {appType === 'excel' && (
                                            <>
                                                <label className="flex items-center gap-1.5 cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={Boolean(draft.scaleWithDoc)}
                                                        onChange={(e) => setDraft((p) => ({ ...p, scaleWithDoc: e.target.checked }))}
                                                        className="rounded border-slate-400 text-emerald-600"
                                                    />
                                                    <span>Scale with doc</span>
                                                </label>
                                                <label className="flex items-center gap-1.5 cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={Boolean(draft.alignWithMargins)}
                                                        onChange={(e) => setDraft((p) => ({ ...p, alignWithMargins: e.target.checked }))}
                                                        className="rounded border-slate-400 text-emerald-600"
                                                    />
                                                    <span>Align with margins</span>
                                                </label>
                                            </>
                                        )}
                                    </div>
                                </div>

                                {(draft.differentFirstPage || draft.differentOddEven) && (
                                    <div className={`flex items-center gap-1 p-1 rounded-lg border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
                                        <button
                                            type="button"
                                            onClick={() => setActiveBandTab('default')}
                                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${activeBandTab === 'default' ? 'bg-indigo-600 text-white' : mutedCls}`}
                                        >
                                            {draft.differentOddEven ? 'Odd / Default Pages' : 'All / Body Pages'}
                                        </button>
                                        {draft.differentFirstPage && (
                                            <button
                                                type="button"
                                                onClick={() => setActiveBandTab('first')}
                                                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${activeBandTab === 'first' ? 'bg-indigo-600 text-white' : mutedCls}`}
                                            >
                                                First Page (Blank Cover by default)
                                            </button>
                                        )}
                                        {draft.differentOddEven && (
                                            <button
                                                type="button"
                                                onClick={() => setActiveBandTab('even')}
                                                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${activeBandTab === 'even' ? 'bg-indigo-600 text-white' : mutedCls}`}
                                            >
                                                Even Pages
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Quick Token Palette */}
                            <div className="space-y-1.5">
                                <div className={`text-[10px] font-bold uppercase tracking-wider ${mutedCls}`}>
                                    Click to Insert Field at Focused Section ({focusedField.zone} &rarr; {focusedField.slot})
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {QUICK_TOKENS.map((tok) => (
                                        <button
                                            key={tok.token}
                                            type="button"
                                            onClick={() => insertToken(tok.token)}
                                            className={`px-2 py-1 rounded-md border text-[11px] font-medium transition ${isDark ? 'bg-slate-800 border-slate-700 hover:border-indigo-500 text-slate-200' : 'bg-slate-100 border-slate-300 hover:border-indigo-500 text-slate-800'}`}
                                            title={tok.desc}
                                        >
                                            + {tok.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* 3-Zone Header Inputs */}
                            <div className={`p-3.5 rounded-xl border space-y-2 ${subCardCls}`}>
                                <div className="flex items-center justify-between">
                                    <span className="font-bold text-[11px] uppercase tracking-wider text-blue-500">
                                        Header Sections
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setDraft((p) => ({ ...p, [hKey]: { left: '', center: '', right: '' } }))}
                                        className="text-[11px] text-rose-500 hover:underline flex items-center gap-1"
                                    >
                                        <Trash2 size={11} /> Remove Header
                                    </button>
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    {[
                                        { slot: 'left', label: 'Left Section', icon: AlignLeft },
                                        { slot: 'center', label: 'Center Section', icon: AlignCenter },
                                        { slot: 'right', label: 'Right Section', icon: AlignRight }
                                    ].map(({ slot, label, icon: Icon }) => (
                                        <div key={slot}>
                                            <label className={`text-[10px] font-semibold flex items-center gap-1 mb-1 ${mutedCls}`}>
                                                <Icon size={10} /> {label}
                                            </label>
                                            <textarea
                                                rows={2}
                                                ref={(el) => { inputRefs.current[`${hKey}.${slot}`] = el; }}
                                                value={curHeader[slot] || ''}
                                                onFocus={() => setFocusedField({ zone: 'header', slot })}
                                                onChange={(e) => setDraft((p) => ({
                                                    ...p,
                                                    enabled: true,
                                                    [hKey]: { ...(p[hKey] || {}), [slot]: e.target.value }
                                                }))}
                                                placeholder="Text or &[Token] (Enter for line 2)"
                                                className={`w-full px-2 py-1 rounded-lg border text-[11px] resize-y ${
                                                    focusedField.zone === 'header' && focusedField.slot === slot ? 'ring-2 ring-indigo-500/30 border-indigo-500' : ''
                                                } ${inputCls}`}
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* 3-Zone Footer Inputs */}
                            <div className={`p-3.5 rounded-xl border space-y-2 ${subCardCls}`}>
                                <div className="flex items-center justify-between">
                                    <span className="font-bold text-[11px] uppercase tracking-wider text-emerald-500">
                                        Footer Sections
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setDraft((p) => ({ ...p, [fKey]: { left: '', center: '', right: '' } }))}
                                        className="text-[11px] text-rose-500 hover:underline flex items-center gap-1"
                                    >
                                        <Trash2 size={11} /> Remove Footer
                                    </button>
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    {[
                                        { slot: 'left', label: 'Left Section', icon: AlignLeft },
                                        { slot: 'center', label: 'Center Section', icon: AlignCenter },
                                        { slot: 'right', label: 'Right Section', icon: AlignRight }
                                    ].map(({ slot, label, icon: Icon }) => (
                                        <div key={slot}>
                                            <label className={`text-[10px] font-semibold flex items-center gap-1 mb-1 ${mutedCls}`}>
                                                <Icon size={10} /> {label}
                                            </label>
                                            <textarea
                                                rows={2}
                                                ref={(el) => { inputRefs.current[`${fKey}.${slot}`] = el; }}
                                                value={curFooter[slot] || ''}
                                                onFocus={() => setFocusedField({ zone: 'footer', slot })}
                                                onChange={(e) => setDraft((p) => ({
                                                    ...p,
                                                    enabled: true,
                                                    [fKey]: { ...(p[fKey] || {}), [slot]: e.target.value }
                                                }))}
                                                placeholder="Text or &[Page] (Enter for line 2)"
                                                className={`w-full px-2 py-1 rounded-lg border text-[11px] resize-y ${
                                                    focusedField.zone === 'footer' && focusedField.slot === slot ? 'ring-2 ring-indigo-500/30 border-indigo-500' : ''
                                                } ${inputCls}`}
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Date/Time Formats, Page Numbers, Margins & Typography + Logo */}
                            <div className={`grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 p-3 rounded-xl border ${subCardCls}`}>
                                <div>
                                    <label className={`block text-[10px] font-semibold mb-1 ${mutedCls}`}>Page # Style</label>
                                    <select
                                        value={draft.pageNumberFormat || '1'}
                                        onChange={(e) => setDraft((p) => ({ ...p, pageNumberFormat: e.target.value }))}
                                        className={`w-full px-2 py-1.5 rounded-lg border text-xs ${inputCls}`}
                                    >
                                        <option value="1">1, 2, 3...</option>
                                        <option value="i">i, ii, iii...</option>
                                        <option value="I">I, II, III...</option>
                                        <option value="a">a, b, c...</option>
                                        <option value="A">A, B, C...</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={`block text-[10px] font-semibold mb-1 ${mutedCls}`}>Start At #</label>
                                    <input
                                        type="number"
                                        min={1}
                                        max={999}
                                        value={draft.startPageNumber || 1}
                                        onChange={(e) => setDraft((p) => ({ ...p, startPageNumber: Math.max(1, Number(e.target.value) || 1) }))}
                                        className={`w-full px-2 py-1.5 rounded-lg border text-xs ${inputCls}`}
                                    />
                                </div>
                                <div>
                                    <label className={`block text-[10px] font-semibold mb-1 ${mutedCls}`}>Date Format</label>
                                    <select
                                        value={draft.dateFormat || 'DD MMM YYYY'}
                                        onChange={(e) => setDraft((p) => ({ ...p, dateFormat: e.target.value }))}
                                        className={`w-full px-2 py-1.5 rounded-lg border text-xs ${inputCls}`}
                                    >
                                        <option value="DD MMM YYYY">10 Dec 2026</option>
                                        <option value="DD/MM/YYYY">10/12/2026</option>
                                        <option value="MM/DD/YYYY">12/10/2026</option>
                                        <option value="YYYY-MM-DD">2026-12-10</option>
                                        <option value="locale">System Locale</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={`block text-[10px] font-semibold mb-1 ${mutedCls}`}>Time Format</label>
                                    <select
                                        value={draft.timeFormat || '12h'}
                                        onChange={(e) => setDraft((p) => ({ ...p, timeFormat: e.target.value }))}
                                        className={`w-full px-2 py-1.5 rounded-lg border text-xs ${inputCls}`}
                                    >
                                        <option value="12h">12-hour (AM/PM)</option>
                                        <option value="24h">24-hour (HH:mm)</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={`block text-[10px] font-semibold mb-1 ${mutedCls}`}>Header Offset (pt)</label>
                                    <input
                                        type="number"
                                        min={10}
                                        max={72}
                                        value={draft.headerMarginPt || 24}
                                        onChange={(e) => setDraft((p) => ({ ...p, headerMarginPt: Math.max(10, Number(e.target.value) || 24) }))}
                                        className={`w-full px-2 py-1.5 rounded-lg border text-xs ${inputCls}`}
                                    />
                                </div>
                                <div>
                                    <label className={`block text-[10px] font-semibold mb-1 ${mutedCls}`}>Footer Offset (pt)</label>
                                    <input
                                        type="number"
                                        min={10}
                                        max={72}
                                        value={draft.footerMarginPt || 24}
                                        onChange={(e) => setDraft((p) => ({ ...p, footerMarginPt: Math.max(10, Number(e.target.value) || 24) }))}
                                        className={`w-full px-2 py-1.5 rounded-lg border text-xs ${inputCls}`}
                                    />
                                </div>
                            </div>

                            {/* Typography & Institutional Logo Picture Controls */}
                            <div className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${subCardCls}`}>
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className={`text-[10px] font-bold uppercase ${mutedCls}`}>Format Text:</span>
                                    <select
                                        value={draft.style?.fontFamily || 'system-ui, sans-serif'}
                                        onChange={(e) => setDraft((p) => ({ ...p, style: { ...(p.style || {}), fontFamily: e.target.value } }))}
                                        className={`px-2 py-1 rounded-md border text-[11px] ${inputCls}`}
                                    >
                                        <option value="system-ui, sans-serif">System Sans</option>
                                        <option value="Georgia, serif">Serif (Georgia)</option>
                                        <option value="'Courier New', monospace">Monospace</option>
                                        <option value="Arial, sans-serif">Arial</option>
                                    </select>
                                    <select
                                        value={draft.style?.fontSizePt || 9}
                                        onChange={(e) => setDraft((p) => ({ ...p, style: { ...(p.style || {}), fontSizePt: Number(e.target.value) } }))}
                                        className={`px-2 py-1 rounded-md border text-[11px] ${inputCls}`}
                                    >
                                        {[7, 8, 9, 10, 11, 12, 14].map((sz) => (
                                            <option key={sz} value={sz}>{sz} pt</option>
                                        ))}
                                    </select>
                                    {[
                                        { key: 'bold', icon: Bold, label: 'Bold' },
                                        { key: 'italic', icon: Italic, label: 'Italic' },
                                        { key: 'underline', icon: Underline, label: 'Underline' }
                                    ].map(({ key, icon: Icon, label }) => (
                                        <button
                                            key={key}
                                            type="button"
                                            title={label}
                                            onClick={() => setDraft((p) => ({ ...p, style: { ...(p.style || {}), [key]: !p.style?.[key] } }))}
                                            className={`p-1.5 rounded-md border transition ${
                                                draft.style?.[key]
                                                    ? 'bg-indigo-600 text-white border-indigo-600'
                                                    : inputCls
                                            }`}
                                        >
                                            <Icon size={12} />
                                        </button>
                                    ))}
                                    <input
                                        type="color"
                                        title="Header/Footer text color"
                                        value={draft.style?.color || '#475569'}
                                        onChange={(e) => setDraft((p) => ({ ...p, style: { ...(p.style || {}), color: e.target.value } }))}
                                        className="w-7 h-7 rounded border border-slate-300 cursor-pointer bg-transparent"
                                    />
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    <label className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer flex items-center gap-1 ${inputCls}`}>
                                        <ImageIcon size={12} className="text-indigo-500" />
                                        {(draft.logoUrl || schoolLogoUrl) ? 'Change Logo Image' : 'Upload Logo (&[Logo])'}
                                        <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                                    </label>
                                    {schoolLogoUrl && !draft.logoUrl && (
                                        <button
                                            type="button"
                                            onClick={() => setDraft((p) => ({ ...p, logoUrl: schoolLogoUrl }))}
                                            className="px-2 py-1 rounded-md text-[11px] bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold"
                                        >
                                            Use School Crest
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* Interactive Clickable 6-Slot Live Resolved Paper Band Preview */}
                            <div className="rounded-xl border border-slate-300 bg-white text-slate-800 p-3 space-y-2 shadow-inner">
                                <div className="grid grid-cols-3 items-center text-[10px] text-slate-500 border-b border-slate-200 pb-1.5 gap-2">
                                    {['left', 'center', 'right'].map((slot) => (
                                        <button
                                            key={`pv_h_${slot}`}
                                            type="button"
                                            onClick={() => {
                                                setFocusedField({ zone: 'header', slot });
                                                inputRefs.current[`${hKey}.${slot}`]?.focus();
                                            }}
                                            className={`px-1.5 py-1 rounded border text-${slot} truncate transition ${
                                                focusedField.zone === 'header' && focusedField.slot === slot
                                                    ? 'border-indigo-400 bg-indigo-50/70 text-slate-900'
                                                    : 'border-dashed border-transparent hover:border-slate-300'
                                            }`}
                                        >
                                            {resolveHeaderFooterToken(curHeader[slot], previewCtx) || `(Header ${slot})`}
                                        </button>
                                    ))}
                                </div>
                                <div className="text-[10px] text-center text-slate-400 italic py-1">
                                    Click any slot above/below to edit ({activeBandTab === 'first' ? 'Page 1' : activeBandTab === 'even' ? 'Page 2' : 'Body Page 1 of 4'})
                                </div>
                                <div className="grid grid-cols-3 items-center text-[10px] text-slate-500 border-t border-slate-200 pt-1.5 gap-2">
                                    {['left', 'center', 'right'].map((slot) => (
                                        <button
                                            key={`pv_f_${slot}`}
                                            type="button"
                                            onClick={() => {
                                                setFocusedField({ zone: 'footer', slot });
                                                inputRefs.current[`${fKey}.${slot}`]?.focus();
                                            }}
                                            className={`px-1.5 py-1 rounded border text-${slot} truncate transition ${
                                                focusedField.zone === 'footer' && focusedField.slot === slot
                                                    ? 'border-indigo-400 bg-indigo-50/70 text-slate-900'
                                                    : 'border-dashed border-transparent hover:border-slate-300'
                                            }`}
                                        >
                                            {resolveHeaderFooterToken(curFooter[slot], previewCtx) || `(Footer ${slot})`}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </>
                    )}
                </div>

                {/* Footer Actions */}
                <div className={`px-5 py-3 border-t flex flex-wrap items-center justify-between gap-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-3 ${isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'}`}>
                    <button
                        type="button"
                        onClick={onClose}
                        className={`px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-200'}`}
                    >
                        Cancel
                    </button>
                    <div className="flex flex-wrap items-center gap-2">
                        {appType === 'excel' && (
                            <select
                                value={applyScopeExcel}
                                onChange={(e) => setApplyScopeExcel(e.target.value)}
                                className={`px-2.5 py-1.5 min-h-[40px] rounded-xl border text-xs font-semibold ${inputCls}`}
                            >
                                <option value="workbook">Apply to Entire Workbook</option>
                                <option value="sheet">Apply to Active Sheet ({sheetName}) Only</option>
                            </select>
                        )}
                        {appType === 'slides' && (
                            <button
                                type="button"
                                onClick={() => handleSave('current')}
                                className={`px-3.5 py-2 min-h-[40px] rounded-xl border text-xs font-semibold transition ${isDark ? 'border-slate-700 hover:bg-slate-800 text-slate-200' : 'border-slate-300 hover:bg-slate-100 text-slate-800'}`}
                            >
                                Apply to Slide
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => handleSave('all')}
                            className={`px-4 py-2 min-h-[40px] rounded-xl text-white text-xs font-semibold flex items-center gap-1.5 transition ${
                                appType === 'excel' ? 'bg-emerald-600 hover:bg-emerald-500' : appType === 'slides' ? 'bg-amber-600 hover:bg-amber-500' : 'bg-blue-600 hover:bg-blue-500'
                            }`}
                        >
                            <Check size={14} />
                            {appType === 'slides' ? 'Apply to All' : 'Save Headers & Footers'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
