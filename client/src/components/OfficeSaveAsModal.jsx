'use client';

import React, { useState, useEffect } from 'react';
import { Copy, Folder, Download, Cloud, X } from 'lucide-react';
import { foldersAPI } from '@/lib/api';

/**
 * Shared MS 365 `File > Save As...` / `Save a Copy` dialog across LabSheet, LabDocs, and LabSlides.
 * Supports:
 *  1) Save Copy as New Cloud Document
 *  2) Save Copy into a CloudVault / Documents Folder
 *  3) Download Copy Locally in chosen file format
 */
export default function OfficeSaveAsModal({
    isOpen,
    isDark,
    appType = 'excel', // 'excel' | 'word' | 'slides'
    currentTitle = 'Untitled Document',
    hasDocId = false,
    isAuthenticated = true,
    downloadFormats = [],
    onSaveCloudCopy,
    onSaveToFolder,
    onDownloadCopy,
    onClose
}) {
    const defaultFolder = appType === 'excel'
        ? 'Excel Spreadsheets'
        : appType === 'slides'
            ? 'Presentations (Slides)'
            : 'Word Documents';

    const [mode, setMode] = useState('cloud'); // 'cloud' | 'folder' | 'download'
    const [newTitle, setNewTitle] = useState('');
    const [openInNewTab, setOpenInNewTab] = useState(true);
    const [enableAutoSave, setEnableAutoSave] = useState(true);
    const [folderList, setFolderList] = useState([]);
    const [selectedSubfolder, setSelectedSubfolder] = useState(defaultFolder);
    const [customSubfolder, setCustomSubfolder] = useState('');
    const [downloadFmt, setDownloadFmt] = useState(downloadFormats[0]?.id || 'xlsx');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        const base = String(currentTitle || 'Untitled').trim();
        setNewTitle(hasDocId ? `Copy of ${base}` : base);
        setSelectedSubfolder(defaultFolder);
        setCustomSubfolder('');
        setDownloadFmt(downloadFormats[0]?.id || (appType === 'excel' ? 'xlsx' : appType === 'slides' ? 'pptx' : 'docx'));
        setMode(isAuthenticated ? 'cloud' : 'download');

        if (isAuthenticated) {
            foldersAPI.getAll().then((res) => {
                const raw = res?.data?.data || res?.data || [];
                if (Array.isArray(raw)) setFolderList(raw);
            }).catch(() => {});
        }
    }, [isOpen, currentTitle, hasDocId, defaultFolder, appType, isAuthenticated, downloadFormats]);

    if (!isOpen) return null;

    const handleConfirm = async (e) => {
        e?.preventDefault();
        const cleanTitle = String(newTitle || '').trim() || currentTitle || 'Untitled';
        setBusy(true);
        try {
            if (mode === 'cloud') {
                await onSaveCloudCopy?.({ title: cleanTitle, openInNewTab, enableAutoSave });
            } else if (mode === 'folder') {
                const folderName = customSubfolder.trim() || selectedSubfolder || defaultFolder;
                const matchedFolder = folderList.find((f) => f.name === folderName);
                await onSaveToFolder?.({
                    title: cleanTitle,
                    subfolderName: folderName,
                    folderId: matchedFolder?.id || null
                });
            } else {
                await onDownloadCopy?.({ title: cleanTitle, format: downloadFmt });
            }
            onClose?.();
        } finally {
            setBusy(false);
        }
    };

    const suggestedFolders = Array.from(new Set([
        defaultFolder,
        'Office Media Files',
        ...folderList.map((f) => f.name).filter(Boolean)
    ])).slice(0, 12);

    return (
        <div className="fixed inset-0 z-[130] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4" onClick={onClose}>
            <form
                onSubmit={handleConfirm}
                onClick={(e) => e.stopPropagation()}
                className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden text-xs ${
                    isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
                }`}
            >
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="font-bold text-sm flex items-center gap-2">
                        <Copy size={16} className="text-emerald-500" />
                        Save As / Save a Copy
                    </span>
                    <button type="button" onClick={onClose}><X size={15} /></button>
                </div>

                <div className="p-4 space-y-4">
                    {/* Destination Tabs */}
                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950">
                        <button
                            type="button"
                            disabled={!isAuthenticated}
                            onClick={() => isAuthenticated && setMode('cloud')}
                            className={`py-2 px-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-40 ${
                                mode === 'cloud'
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            <Cloud size={13} /> Cloud Copy
                        </button>
                        <button
                            type="button"
                            disabled={!isAuthenticated}
                            onClick={() => isAuthenticated && setMode('folder')}
                            className={`py-2 px-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-40 ${
                                mode === 'folder'
                                    ? 'bg-sky-600 text-white shadow-xs'
                                    : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            <Folder size={13} /> Media Folder
                        </button>
                        <button
                            type="button"
                            onClick={() => setMode('download')}
                            className={`py-2 px-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition ${
                                mode === 'download'
                                    ? 'bg-indigo-600 text-white shadow-xs'
                                    : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            <Download size={13} /> This Device
                        </button>
                    </div>

                    <div className="space-y-1">
                        <label className="text-[11px] font-bold uppercase tracking-wider opacity-70 block">New File Name</label>
                        <input
                            type="text"
                            autoFocus
                            value={newTitle}
                            onChange={(e) => setNewTitle(e.target.value)}
                            className={`w-full px-3 py-2 rounded-lg border text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                                isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                            }`}
                        />
                    </div>

                    {mode === 'cloud' && (
                        <div className="space-y-2 text-[11px]">
                            {appType === 'excel' && (
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={openInNewTab}
                                        onChange={(e) => setOpenInNewTab(e.target.checked)}
                                        className="accent-emerald-600"
                                    />
                                    <span>Open saved copy in a new workbook tab</span>
                                </label>
                            )}
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={enableAutoSave}
                                    onChange={(e) => setEnableAutoSave(e.target.checked)}
                                    className="accent-emerald-600"
                                />
                                <span>Turn AutoSave ON for the new copy</span>
                            </label>
                        </div>
                    )}

                    {mode === 'folder' && (
                        <div className="space-y-2.5">
                            <div>
                                <label className="text-[11px] font-bold uppercase tracking-wider opacity-70 block mb-1">
                                    Target Folder
                                </label>
                                <select
                                    value={selectedSubfolder}
                                    onChange={(e) => setSelectedSubfolder(e.target.value)}
                                    className={`w-full px-3 py-2 rounded-lg border text-xs ${
                                        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                                    }`}
                                >
                                    {suggestedFolders.map((fn) => (
                                        <option key={fn} value={fn}>{fn}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="text-[11px] opacity-70 block mb-1">Or create/type custom subfolder name (optional)</label>
                                <input
                                    type="text"
                                    placeholder="e.g. Lab Practical Evaluations 2026"
                                    value={customSubfolder}
                                    onChange={(e) => setCustomSubfolder(e.target.value)}
                                    className={`w-full px-3 py-1.5 rounded-lg border text-xs ${
                                        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                                    }`}
                                />
                            </div>
                        </div>
                    )}

                    {mode === 'download' && downloadFormats.length > 0 && (
                        <div>
                            <label className="text-[11px] font-bold uppercase tracking-wider opacity-70 block mb-1">
                                File Format
                            </label>
                            <select
                                value={downloadFmt}
                                onChange={(e) => setDownloadFmt(e.target.value)}
                                className={`w-full px-3 py-2 rounded-lg border text-xs ${
                                    isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                                }`}
                            >
                                {downloadFormats.map((f) => (
                                    <option key={f.id} value={f.id}>{f.label}</option>
                                ))}
                            </select>
                        </div>
                    )}
                </div>

                <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className={`px-3 py-1.5 rounded-lg border font-semibold ${
                            isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
                        }`}
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={busy}
                        className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold"
                    >
                        {busy ? 'Saving...' : mode === 'download' ? 'Download Copy' : 'Save Copy'}
                    </button>
                </div>
            </form>
        </div>
    );
}
