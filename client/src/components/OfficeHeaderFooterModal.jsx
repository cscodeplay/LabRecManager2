'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
    X, LayoutTemplate, Calendar, Hash, FileText, Sparkles,
    Check, Trash2, Copy, AlignLeft, AlignCenter, AlignRight
} from 'lucide-react';
import {
    DEFAULT_HEADER_FOOTER_CONFIG,
    normalizeHeaderFooterConfig,
    resolveHeaderFooterToken
} from '@/lib/officePrintShareUtils';

const QUICK_TOKENS = [
    { token: '&[Page]', label: 'Page #', desc: 'Current page or slide number' },
    { token: '&[Pages]', label: 'Total Pages', desc: 'Total page/sheet count' },
    { token: '&[Date]', label: 'Date', desc: 'Current formatted date' },
    { token: '&[Time]', label: 'Time', desc: 'Current time' },
    { token: '&[Title]', label: 'Doc Title', desc: 'Document/Deck/Workbook title' },
    { token: '&[Sheet]', label: 'Sheet / Tab', desc: 'Active sheet or section name' },
    { token: '&[School]', label: 'School', desc: 'Institution code or name' },
    { token: '&[Author]', label: 'Author', desc: 'Document author name' }
];

const ACADEMIC_PRESETS = [
    {
        id: 'classic',
        label: 'Academic Standard',
        header: { left: '&[School]', center: '', right: '&[Title]' },
        footer: { left: 'Prepared by &[Author] • &[Date]', center: '', right: 'Page &[Page] of &[Pages]' }
    },
    {
        id: 'exam',
        label: 'Exam / Question Paper',
        header: { left: '&[School] Practical Examination', center: '&[Sheet]', right: 'Max Marks: ___' },
        footer: { left: 'Confidential — Instructor Copy', center: '&[Date]', right: 'Page &[Page] / &[Pages]' }
    },
    {
        id: 'clean_num',
        label: 'Centered Page Numbers Only',
        header: { left: '', center: '', right: '' },
        footer: { left: '', center: '— &[Page] —', right: '' }
    },
    {
        id: 'letterhead',
        label: 'Official School Letterhead',
        header: { left: '', center: '&[School] • Department of Computer Science', right: '' },
        footer: { left: '&[Title]', center: '&[Date]', right: 'Page &[Page] of &[Pages]' }
    }
];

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
    authorName = 'Instructor'
}) {
    const { t } = useTranslation(['office', 'common']);
    const [draft, setDraft] = useState(() => normalizeHeaderFooterConfig(value, title));
    const [activeBandTab, setActiveBandTab] = useState('default'); // 'default' | 'first' | 'even'
    const [pptTab, setPptTab] = useState('slide'); // 'slide' | 'handout'
    const [focusedField, setFocusedField] = useState({ zone: 'header', slot: 'right' });
    const inputRefs = useRef({});

    useEffect(() => {
        if (isOpen) {
            setDraft(normalizeHeaderFooterConfig(value, title));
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
        title,
        sheetName,
        schoolName,
        authorName
    };

    const { hKey, fKey } = getZoneKeys();
    const curHeader = draft[hKey] || DEFAULT_HEADER_FOOTER_CONFIG.header;
    const curFooter = draft[fKey] || DEFAULT_HEADER_FOOTER_CONFIG.footer;

    const handleSave = (applyScope = 'all') => {
        if (appType === 'slides' && onApplyAll && applyScope === 'all') {
            onApplyAll(draft);
        } else {
            onChange?.(draft, applyScope);
        }
        onClose?.();
    };

    return (
        <div className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className={`w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${surfaceCls}`}>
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
                                                enabled: true,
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
                                            <input
                                                ref={(el) => { inputRefs.current[`${hKey}.${slot}`] = el; }}
                                                type="text"
                                                value={curHeader[slot] || ''}
                                                onFocus={() => setFocusedField({ zone: 'header', slot })}
                                                onChange={(e) => setDraft((p) => ({
                                                    ...p,
                                                    enabled: true,
                                                    [hKey]: { ...(p[hKey] || {}), [slot]: e.target.value }
                                                }))}
                                                placeholder="Optional text or &[Token]"
                                                className={`w-full px-2 py-1.5 rounded-lg border text-[11px] ${inputCls}`}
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
                                            <input
                                                ref={(el) => { inputRefs.current[`${fKey}.${slot}`] = el; }}
                                                type="text"
                                                value={curFooter[slot] || ''}
                                                onFocus={() => setFocusedField({ zone: 'footer', slot })}
                                                onChange={(e) => setDraft((p) => ({
                                                    ...p,
                                                    enabled: true,
                                                    [fKey]: { ...(p[fKey] || {}), [slot]: e.target.value }
                                                }))}
                                                placeholder="Optional text or &[Page]"
                                                className={`w-full px-2 py-1.5 rounded-lg border text-[11px] ${inputCls}`}
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Page Number Format, Start At & Margins */}
                            <div className={`grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-xl border ${subCardCls}`}>
                                <div>
                                    <label className={`block text-[10px] font-semibold mb-1 ${mutedCls}`}>Page Number Style</label>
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
                                    <label className={`block text-[10px] font-semibold mb-1 ${mutedCls}`}>Start Numbering At</label>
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

                            {/* Live Resolved Paper Band Preview */}
                            <div className="rounded-xl border border-slate-300 bg-white text-slate-800 p-3 space-y-2 shadow-inner">
                                <div className="flex justify-between items-center text-[10px] text-slate-500 border-b border-slate-200 pb-1.5 gap-2">
                                    <span className="truncate flex-1 text-left">{resolveHeaderFooterToken(curHeader.left, previewCtx) || ' '}</span>
                                    <span className="truncate flex-1 text-center font-medium">{resolveHeaderFooterToken(curHeader.center, previewCtx) || ' '}</span>
                                    <span className="truncate flex-1 text-right">{resolveHeaderFooterToken(curHeader.right, previewCtx) || ' '}</span>
                                </div>
                                <div className="text-[10px] text-center text-slate-400 italic py-1">
                                    Live Rendered Preview ({activeBandTab === 'first' ? 'Page 1' : activeBandTab === 'even' ? 'Page 2' : 'Body Page 1 of 4'})
                                </div>
                                <div className="flex justify-between items-center text-[10px] text-slate-500 border-t border-slate-200 pt-1.5 gap-2">
                                    <span className="truncate flex-1 text-left">{resolveHeaderFooterToken(curFooter.left, previewCtx) || ' '}</span>
                                    <span className="truncate flex-1 text-center font-medium">{resolveHeaderFooterToken(curFooter.center, previewCtx) || ' '}</span>
                                    <span className="truncate flex-1 text-right">{resolveHeaderFooterToken(curFooter.right, previewCtx) || ' '}</span>
                                </div>
                            </div>
                        </>
                    )}
                </div>

                {/* Footer Actions */}
                <div className={`px-5 py-3 border-t flex items-center justify-between gap-2 ${isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'}`}>
                    <button
                        type="button"
                        onClick={onClose}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium ${isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-200'}`}
                    >
                        Cancel
                    </button>
                    <div className="flex items-center gap-2">
                        {appType === 'slides' && (
                            <button
                                type="button"
                                onClick={() => handleSave('current')}
                                className={`px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition ${isDark ? 'border-slate-700 hover:bg-slate-800 text-slate-200' : 'border-slate-300 hover:bg-slate-100 text-slate-800'}`}
                            >
                                Apply to Slide
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => handleSave('all')}
                            className={`px-4 py-1.5 rounded-xl text-white text-xs font-semibold flex items-center gap-1.5 transition ${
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
