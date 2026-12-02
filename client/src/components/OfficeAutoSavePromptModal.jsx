'use client';

import React, { useState, useEffect } from 'react';
import { Cloud, X, Folder, HardDrive } from 'lucide-react';

export const AUTOSAVE_SKIP_PROMPT_KEY = 'labrec_office_autosave_skip_prompt';

/**
 * Dialog displayed before enabling AutoSave on a brand-new / unnamed draft
 * (matches Microsoft 365 prompt to name & choose Cloud destination first).
 */
export default function OfficeAutoSavePromptModal({
    isOpen,
    isDark,
    appType = 'excel', // 'excel' | 'word' | 'slides'
    defaultTitle = 'Untitled Document',
    isAuthenticated = true,
    onConfirmAutoSave,
    onKeepManualSave,
    onClose
}) {
    const [titleDraft, setTitleDraft] = useState(defaultTitle);
    const [destination, setDestination] = useState('cloud'); // 'cloud' | 'media'
    const [rememberChoice, setRememberChoice] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setTitleDraft(defaultTitle || 'Untitled Document');
            setDestination('cloud');
            setRememberChoice(false);
        }
    }, [isOpen, defaultTitle]);

    if (!isOpen) return null;

    const appLabel = appType === 'excel' ? 'Workbook' : appType === 'slides' ? 'Presentation' : 'Document';

    const handleSubmit = (e) => {
        e?.preventDefault();
        const cleanTitle = String(titleDraft || '').trim() || defaultTitle;
        if (rememberChoice && typeof window !== 'undefined') {
            try { localStorage.setItem(AUTOSAVE_SKIP_PROMPT_KEY, '1'); } catch {}
        }
        onConfirmAutoSave?.({ title: cleanTitle, destination, rememberChoice });
    };

    return (
        <div className="fixed inset-0 z-[130] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4" onClick={onClose}>
            <form
                onSubmit={handleSubmit}
                onClick={(e) => e.stopPropagation()}
                className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden text-xs ${
                    isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
                }`}
            >
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="font-bold text-sm flex items-center gap-2">
                        <Cloud size={16} className="text-emerald-500" />
                        Turn On AutoSave for {appLabel}
                    </span>
                    <button type="button" onClick={onClose}><X size={15} /></button>
                </div>

                <div className="p-4 space-y-3.5">
                    <p className="text-xs opacity-80 leading-relaxed">
                        Give your {appLabel.toLowerCase()} a name and pick a Cloud location before AutoSave starts syncing changes automatically.
                    </p>

                    <div className="space-y-1">
                        <label className="text-[11px] font-bold uppercase tracking-wider opacity-70 block">
                            {appLabel} Name
                        </label>
                        <input
                            type="text"
                            autoFocus
                            value={titleDraft}
                            onChange={(e) => setTitleDraft(e.target.value)}
                            className={`w-full px-3 py-2 rounded-lg border text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                                isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                            }`}
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-[11px] font-bold uppercase tracking-wider opacity-70 block">
                            Cloud Storage Destination
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => setDestination('cloud')}
                                className={`p-2.5 rounded-xl border text-left flex items-start gap-2 transition ${
                                    destination === 'cloud'
                                        ? 'border-emerald-500 bg-emerald-500/10'
                                        : isDark ? 'border-slate-800 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-50'
                                }`}
                            >
                                <HardDrive size={15} className="text-emerald-500 shrink-0 mt-0.5" />
                                <div>
                                    <div className="font-bold">LabRec Cloud</div>
                                    <div className="text-[10px] opacity-65">Realtime sync + history</div>
                                </div>
                            </button>

                            <button
                                type="button"
                                disabled={!isAuthenticated}
                                onClick={() => isAuthenticated && setDestination('media')}
                                className={`p-2.5 rounded-xl border text-left flex items-start gap-2 transition disabled:opacity-45 ${
                                    destination === 'media'
                                        ? 'border-sky-500 bg-sky-500/10'
                                        : isDark ? 'border-slate-800 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-50'
                                }`}
                            >
                                <Folder size={15} className="text-sky-500 shrink-0 mt-0.5" />
                                <div>
                                    <div className="font-bold">Office Media Folder</div>
                                    <div className="text-[10px] opacity-65">CloudVault + Cloud sync</div>
                                </div>
                            </button>
                        </div>
                    </div>

                    <label className="flex items-center gap-2 cursor-pointer pt-1 text-[11px] opacity-85">
                        <input
                            type="checkbox"
                            checked={rememberChoice}
                            onChange={(e) => setRememberChoice(e.target.checked)}
                            className="accent-emerald-600"
                        />
                        <span>Always auto-save new drafts as &ldquo;Untitled&rdquo; without prompting next time</span>
                    </label>
                </div>

                <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <button
                        type="button"
                        onClick={onKeepManualSave}
                        className={`px-3 py-1.5 rounded-lg border font-semibold ${
                            isDark ? 'border-slate-700 hover:bg-slate-800 text-slate-300' : 'border-slate-300 hover:bg-slate-100 text-slate-700'
                        }`}
                    >
                        Keep Manual Save (Ctrl+S)
                    </button>
                    <button
                        type="submit"
                        disabled={!isAuthenticated}
                        className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold"
                    >
                        Save &amp; Enable AutoSave
                    </button>
                </div>
            </form>
        </div>
    );
}
