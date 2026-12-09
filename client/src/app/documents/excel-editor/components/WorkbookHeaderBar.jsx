'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
    Sparkles, Save, Download, Share2, MessageSquare, Clock,
    Database, BarChart2, Copy, Globe, Lock,
    Sun, Moon, ChevronDown, Printer, FileSpreadsheet, FileText, Search,
    Camera, Check, Cloud
} from 'lucide-react';
import { FluentExcelDocIcon } from '@/components/FluentAppIcons';
import OfficeTitleBarControl from '@/components/OfficeTitleBarControl';

/**
 * Single compact workbook header bar sitting directly beneath the top-most OfficeTabBar.
 * Displays workbook title popover + inline rename, AutoSave ON/OFF pill, permission pill,
 * live sync state, collaborator avatars, Tell Me launcher, comments toggle, school data,
 * share, LabIntel AI, and export menu.
 */
export default function WorkbookHeaderBar({
    isDark,
    onToggleTheme,
    title,
    onTitleChange,
    onCommitRename,
    canEdit,
    canDownload,
    permission,
    shareToken,
    isDriveFile,
    mediaDocId,
    isDirty,
    autoSaveEnabled,
    onToggleAutoSave,
    openRenameSignal,
    onOpenSaveAs,
    onOpenCommandPalette,
    saving,
    syncStatus,
    isOnline,
    offlineDraftInfo,
    onRestoreOfflineDraft,
    onDismissOfflineDraft,
    onMakeCopy,
    remoteCollaborators = [],
    followingSocketId,
    onToggleFollow,
    unresolvedCommentCount = 0,
    showCommentsDrawer,
    onToggleComments,
    hasDocId,
    isAuthenticated,
    onOpenRevisions,
    onOpenSchoolData,
    onOpenShare,
    onToggleOfficeIntel,
    onToggleLabIntel,
    showChartBuilder,
    onToggleChartBuilder,
    onSave,
    onExportXlsx,
    onExportCsv,
    onOpenPrintPreview,
    onCaptureSheetScreenshot,
    screenshotBusy = false
}) {
    const [exportMenuOpen, setExportMenuOpen] = useState(false);
    const [shotMenuOpen, setShotMenuOpen] = useState(false);
    const [shotScope, setShotScope] = useState('selected');
    const [shotAutoSaveCloud, setShotAutoSaveCloud] = useState(true);
    const [shotCopied, setShotCopied] = useState(false);
    const exportRef = useRef(null);
    const shotRef = useRef(null);

    useEffect(() => {
        if (!exportMenuOpen && !shotMenuOpen) return undefined;
        const onDocDown = (e) => {
            if (exportMenuOpen && exportRef.current && !exportRef.current.contains(e.target)) {
                setExportMenuOpen(false);
            }
            if (shotMenuOpen && shotRef.current && !shotRef.current.contains(e.target)) {
                setShotMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', onDocDown);
        return () => document.removeEventListener('mousedown', onDocDown);
    }, [exportMenuOpen, shotMenuOpen]);

    return (
        <header
            className={`px-3 py-1.5 border-b flex items-center justify-between gap-2 relative z-[65] shrink-0 ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
            }`}
        >
            {/* Left cluster: Workbook Identity, Rename Popover, AutoSave Switch & Live Sync */}
            <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-emerald-600/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                    <FluentExcelDocIcon size={18} />
                </div>

                <OfficeTitleBarControl
                    isDark={isDark}
                    title={title}
                    defaultTitle="Untitled Spreadsheet"
                    canEdit={canEdit}
                    hasDocId={hasDocId}
                    isDriveFile={isDriveFile}
                    mediaDocId={mediaDocId}
                    isDirty={isDirty}
                    saving={saving}
                    syncStatus={syncStatus}
                    isOnline={isOnline}
                    autoSaveEnabled={autoSaveEnabled}
                    openRenameSignal={openRenameSignal}
                    onTitleDraftChange={onTitleChange}
                    onCommitRename={onCommitRename}
                    onToggleAutoSave={onToggleAutoSave}
                    onOpenSaveAs={onOpenSaveAs}
                    onOpenVersionHistory={hasDocId && isAuthenticated ? onOpenRevisions : undefined}
                />

                {isDriveFile && (
                    <span className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[10px] font-bold">
                        Drive
                    </span>
                )}

                {!canEdit && (
                    <div className="flex items-center gap-1.5 shrink-0">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 text-[10px] font-bold">
                            {shareToken ? <Globe size={10} /> : <Lock size={10} />}
                            {permission === 'download' ? 'View + Download' : 'View Only'}
                        </span>
                        <button
                            type="button"
                            onClick={onMakeCopy}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition"
                            title="Clone into your own editable workbook tab"
                        >
                            <Copy size={11} />
                            Make a Copy
                        </button>
                    </div>
                )}

                {offlineDraftInfo && canEdit && (
                    <div className="hidden lg:flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-[10px] font-semibold text-amber-500">
                        <span>Local draft ready</span>
                        <button type="button" onClick={onRestoreOfflineDraft} className="underline hover:text-amber-400">
                            Recover
                        </button>
                        <button type="button" onClick={onDismissOfflineDraft} className="opacity-70 hover:opacity-100 ml-0.5">
                            ×
                        </button>
                    </div>
                )}
            </div>

            {/* Right cluster: Collaborator Stack + Action Controls */}
            <div className="flex items-center gap-1.5 shrink-0">
                {/* Active Remote Collaborators */}
                {remoteCollaborators.length > 0 && (
                    <div className="hidden md:flex items-center -space-x-1.5 mr-1" aria-label="Active collaborators">
                        {remoteCollaborators.slice(0, 4).map((p) => {
                            const isFollowing = followingSocketId === p.socketId;
                            const initials = String(p.name || 'G')
                                .split(/\s+/)
                                .map((part) => part[0])
                                .join('')
                                .slice(0, 2)
                                .toUpperCase();
                            return (
                                <button
                                    key={p.socketId}
                                    type="button"
                                    onClick={() => onToggleFollow(p)}
                                    style={{ backgroundColor: p.color || '#2563eb' }}
                                    className={`w-6 h-6 rounded-full text-[10px] font-bold text-white flex items-center justify-center ring-2 transition transform hover:scale-110 ${
                                        isFollowing
                                            ? 'ring-emerald-400 scale-110 z-10'
                                            : isDark ? 'ring-slate-900' : 'ring-white'
                                    }`}
                                    title={`${p.name} on ${p.sheetName}!${p.selectedCell} — Click to ${isFollowing ? 'stop following' : 'follow'}`}
                                >
                                    {initials}
                                </button>
                            );
                        })}
                        {remoteCollaborators.length > 4 && (
                            <span className={`w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center ring-2 ${
                                isDark ? 'bg-slate-800 text-slate-200 ring-slate-900' : 'bg-slate-200 text-slate-700 ring-white'
                            }`}>
                                +{remoteCollaborators.length - 4}
                            </span>
                        )}
                    </div>
                )}

                {canEdit && (
                    <button
                        type="button"
                        onClick={onSave}
                        disabled={saving}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 transition"
                        title="Save workbook (Ctrl/Cmd+S)"
                    >
                        <Save size={13} />
                        <span className="hidden sm:inline">{saving ? 'Saving...' : 'Save'}</span>
                    </button>
                )}

                {hasDocId && (
                    <button
                        type="button"
                        onClick={onToggleComments}
                        className={`relative px-2 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1 transition ${
                            showCommentsDrawer
                                ? 'bg-indigo-600 text-white border-indigo-500'
                                : isDark ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200' : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                        }`}
                        title="Cell Comments & Discussions"
                    >
                        <MessageSquare size={13} />
                        {unresolvedCommentCount > 0 && (
                            <span className="px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold leading-tight">
                                {unresolvedCommentCount}
                            </span>
                        )}
                    </button>
                )}

                {onOpenRevisions && (
                    <button
                        type="button"
                        onClick={onOpenRevisions}
                        className={`p-1.5 rounded-lg border transition ${
                            isDark ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200' : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                        }`}
                        title="Version History"
                        aria-label="Version History"
                    >
                        <Clock size={14} />
                    </button>
                )}

                {isAuthenticated && canEdit && (
                    <button
                        type="button"
                        onClick={onOpenSchoolData}
                        className={`hidden md:flex items-center gap-1 px-2 py-1 rounded-lg border text-xs font-semibold transition ${
                            isDark ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200' : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                        }`}
                        title="Import live Institution / Lab records"
                    >
                        <Database size={13} />
                        <span className="hidden xl:inline">Data</span>
                    </button>
                )}

                {isAuthenticated && (
                    <button
                        type="button"
                        onClick={onOpenShare}
                        className={`px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition ${
                            isDark ? 'border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-400' : 'border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-700'
                        }`}
                        title="Share & Collaborator Permissions"
                    >
                        <Share2 size={13} />
                        <span className="hidden sm:inline">Share</span>
                    </button>
                )}

                <button
                    type="button"
                    onClick={onToggleChartBuilder}
                    className={`p-1.5 rounded-lg border transition ${
                        showChartBuilder
                            ? 'bg-indigo-600 text-white border-indigo-500'
                            : isDark ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200' : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                    }`}
                    title="Chart & OfficeIntel Inspector"
                    aria-label="Chart & OfficeIntel Inspector"
                >
                    <BarChart2 size={14} />
                </button>

                {onOpenCommandPalette && (
                    <button
                        type="button"
                        onClick={onOpenCommandPalette}
                        className={`hidden md:inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs transition ${
                            isDark ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-300' : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600'
                        }`}
                        title="Tell Me what you want to do (Alt+Q)"
                    >
                        <Search size={12} className="text-emerald-500" />
                        <span className="hidden xl:inline text-[11px]">Tell Me</span>
                        <span className="text-[10px] font-mono opacity-60 hidden lg:inline">Alt+Q</span>
                    </button>
                )}

                {canEdit && (
                    <button
                        type="button"
                        onClick={onToggleOfficeIntel || onToggleLabIntel}
                        className="px-2 py-1 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-xs font-semibold flex items-center gap-1 shadow-xs transition"
                        title="OfficeIntel AI Assistant (Ctrl/Cmd+K)"
                    >
                        <Sparkles size={13} />
                        <span className="hidden lg:inline">OfficeIntel</span>
                    </button>
                )}

                {/* Sheet Screenshot Capture (Selected / Active / All Sheets + Office Cloud Auto-Save + Icon Copy/Download) */}
                {onCaptureSheetScreenshot && (
                    <div className="relative" ref={shotRef}>
                        <button
                            type="button"
                            aria-expanded={shotMenuOpen}
                            disabled={screenshotBusy}
                            onClick={() => setShotMenuOpen((v) => !v)}
                            className={`p-1.5 rounded-lg border transition ${
                                shotMenuOpen
                                    ? 'bg-emerald-600 text-white border-emerald-500'
                                    : isDark ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200' : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                            } ${screenshotBusy ? 'opacity-50 cursor-wait' : ''}`}
                            title="Capture Sheet Screenshot"
                            aria-label="Capture Sheet Screenshot"
                        >
                            <Camera size={14} />
                        </button>
                        {shotMenuOpen && (
                            <div
                                className={`absolute right-0 top-full mt-1 w-60 rounded-xl border shadow-2xl z-50 p-2.5 text-xs space-y-2.5 ${
                                    isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                                }`}
                            >
                                <div className="text-[10px] font-bold uppercase tracking-wider opacity-60">Sheet Screenshot</div>
                                <div className="grid grid-cols-3 gap-1">
                                    {[
                                        { id: 'selected', label: 'Selected' },
                                        { id: 'active', label: 'Active' },
                                        { id: 'all', label: 'All Sheets' }
                                    ].map((opt) => (
                                        <button
                                            key={opt.id}
                                            type="button"
                                            onClick={() => setShotScope(opt.id)}
                                            className={`py-1 px-1.5 rounded-md text-[10px] font-semibold border transition ${
                                                shotScope === opt.id
                                                    ? 'bg-emerald-600 text-white border-emerald-500'
                                                    : isDark ? 'bg-slate-950 border-slate-700 text-slate-300' : 'bg-slate-50 border-slate-300 text-slate-700'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                                <label className="flex items-center gap-2 text-[11px] cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={shotAutoSaveCloud}
                                        onChange={(e) => setShotAutoSaveCloud(e.target.checked)}
                                        className="rounded accent-emerald-600"
                                    />
                                    <Cloud size={12} className="text-sky-500 shrink-0" />
                                    <span>Auto-save to Office Cloud</span>
                                </label>
                                <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                                    <button
                                        type="button"
                                        disabled={screenshotBusy}
                                        onClick={async () => {
                                            const ok = await onCaptureSheetScreenshot({
                                                scope: shotScope,
                                                action: 'copy',
                                                autoSaveCloud: shotAutoSaveCloud
                                            });
                                            if (ok) {
                                                setShotCopied(true);
                                                setTimeout(() => setShotCopied(false), 1800);
                                            }
                                        }}
                                        title="Copy screenshot to clipboard"
                                        aria-label="Copy screenshot"
                                        className={`p-1.5 rounded-lg border transition ${
                                            shotCopied
                                                ? 'bg-emerald-600 text-white border-emerald-500'
                                                : isDark ? 'border-slate-700 bg-slate-800 hover:bg-slate-700' : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                                        }`}
                                    >
                                        {shotCopied ? <Check size={14} /> : <Copy size={14} />}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={screenshotBusy}
                                        onClick={async () => {
                                            await onCaptureSheetScreenshot({
                                                scope: shotScope,
                                                action: 'download',
                                                autoSaveCloud: shotAutoSaveCloud
                                            });
                                            setShotMenuOpen(false);
                                        }}
                                        title="Download PNG"
                                        aria-label="Download screenshot"
                                        className={`p-1.5 rounded-lg border transition ${
                                            isDark ? 'border-slate-700 bg-slate-800 hover:bg-slate-700' : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                                        }`}
                                    >
                                        <Download size={14} />
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Unified Export / Print Dropdown */}
                <div className="relative" ref={exportRef}>
                    <button
                        type="button"
                        aria-expanded={exportMenuOpen}
                        onClick={() => setExportMenuOpen((v) => !v)}
                        className={`px-2 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1 transition ${
                            isDark ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200' : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                        }`}
                        title="Export or Print"
                    >
                        <Download size={13} />
                        <ChevronDown size={11} />
                    </button>
                    {exportMenuOpen && (
                        <div
                            className={`absolute right-0 top-full mt-1 w-48 rounded-xl border shadow-xl z-50 py-1 text-xs ${
                                isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                            }`}
                        >
                            {canDownload && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => { setExportMenuOpen(false); onExportXlsx(); }}
                                        className={`w-full px-3 py-2 text-left flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`}
                                    >
                                        <FileSpreadsheet size={13} className="text-emerald-500" /> Export Workbook (.xlsx)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { setExportMenuOpen(false); onExportCsv(); }}
                                        className={`w-full px-3 py-2 text-left flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`}
                                    >
                                        <FileText size={13} className="text-sky-500" /> Export Active Sheet (.csv)
                                    </button>
                                </>
                            )}
                            <button
                                type="button"
                                onClick={() => { setExportMenuOpen(false); onOpenPrintPreview(); }}
                                className={`w-full px-3 py-2 text-left flex items-center gap-2 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`}
                            >
                                <Printer size={13} className="text-indigo-500" /> Print Preview &amp; Setup
                            </button>
                        </div>
                    )}
                </div>

                <button
                    type="button"
                    onClick={onToggleTheme}
                    className={`p-1.5 rounded-lg border transition ${
                        isDark ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-amber-300' : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600'
                    }`}
                    title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                    aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                >
                    {isDark ? <Sun size={14} /> : <Moon size={14} />}
                </button>
            </div>
        </header>
    );
}
