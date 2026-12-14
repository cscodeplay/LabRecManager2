'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
    ChevronDown, Cloud, CloudOff, RefreshCw, CheckCircle2,
    HardDrive, Folder, Clock, Copy, Pencil, Check
} from 'lucide-react';

/**
 * Shared Google-Docs/Sheets-style Title + Location Popover + Online/Offline Auto-Sync Status Pill.
 * Used across LabSheet (WorkbookHeaderBar), LabDocs, and LabSlides.
 */
export default function OfficeTitleBarControl({
    isDark,
    title,
    defaultTitle = 'Untitled Document',
    canEdit = true,
    hasDocId = false,
    isDriveFile = false,
    mediaDocId = null,
    isDirty = false,
    saving = false,
    syncStatus = 'idle', // 'saved' | 'saving' | 'syncing' | 'offline' | 'offline-draft' | 'conflict' | 'error' | 'idle'
    isOnline = true,
    canCloudSync = true,
    offlineSavedLocal = false,
    lastSavedAt = null,
    openRenameSignal = 0,
    onTitleDraftChange,
    onCommitRename,
    onRetrySync,
    onOpenSaveAs,
    onOpenVersionHistory
}) {
    const [popoverOpen, setPopoverOpen] = useState(false);
    const [popoverNameDraft, setPopoverNameDraft] = useState(title || '');
    const inputRef = useRef(null);
    const popRef = useRef(null);
    const triggerRef = useRef(null);

    useEffect(() => {
        setPopoverNameDraft(title || '');
    }, [title]);

    // Allow `File > Rename...` menu command to focus & highlight title input
    useEffect(() => {
        if (!openRenameSignal || !canEdit) return;
        requestAnimationFrame(() => {
            inputRef.current?.focus();
            inputRef.current?.select();
        });
    }, [openRenameSignal, canEdit]);

    useEffect(() => {
        if (!popoverOpen) return undefined;
        const onDocDown = (e) => {
            if (
                popRef.current && !popRef.current.contains(e.target) &&
                (!triggerRef.current || !triggerRef.current.contains(e.target))
            ) {
                setPopoverOpen(false);
            }
        };
        document.addEventListener('mousedown', onDocDown);
        return () => document.removeEventListener('mousedown', onDocDown);
    }, [popoverOpen]);

    const commitTitle = (raw) => {
        if (!canEdit) return;
        const clean = String(raw ?? '').trim() || defaultTitle;
        onTitleDraftChange?.(clean);
        onCommitRename?.(clean);
    };

    const savedAtLabel = (() => {
        if (!lastSavedAt) return '';
        try {
            const d = lastSavedAt instanceof Date ? lastSavedAt : new Date(lastSavedAt);
            if (!Number.isNaN(d.getTime())) {
                return ` at ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
            }
        } catch {}
        return '';
    })();

    const statusUi = (() => {
        if (!isOnline || syncStatus === 'offline' || syncStatus === 'offline-draft') {
            return {
                icon: CloudOff,
                text: 'Saved offline',
                cls: 'text-amber-500',
                pillCls: isDark ? 'bg-amber-950/50 border-amber-500/30 text-amber-300' : 'bg-amber-50 border-amber-200 text-amber-700',
                title: 'Offline — changes are saved locally on this device and will sync automatically when connected'
            };
        }
        if (saving || syncStatus === 'saving' || syncStatus === 'syncing') {
            return {
                icon: RefreshCw,
                text: 'Saving...',
                cls: 'text-sky-500 animate-spin',
                pillCls: isDark ? 'bg-sky-950/40 border-sky-500/30 text-sky-300' : 'bg-sky-50 border-sky-200 text-sky-700',
                title: 'Syncing latest changes to Cloud & local offline backup'
            };
        }
        if (syncStatus === 'error') {
            return {
                icon: CloudOff,
                text: 'Sync issue — Retry',
                cls: 'text-rose-500',
                pillCls: isDark ? 'bg-rose-950/40 border-rose-500/40 text-rose-300 hover:bg-rose-900/50' : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100',
                title: 'Cloud sync paused — local copy is safe. Click to retry sync.',
                clickable: Boolean(onRetrySync)
            };
        }
        if (syncStatus === 'conflict') {
            return {
                icon: CheckCircle2,
                text: 'Merged',
                cls: 'text-emerald-500',
                pillCls: isDark ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-700',
                title: 'Merged latest collaborator changes cleanly'
            };
        }
        if (isDirty) {
            if (!canCloudSync) {
                return {
                    icon: CheckCircle2,
                    text: 'Saved locally',
                    cls: 'text-emerald-500',
                    pillCls: isDark ? 'bg-emerald-950/35 border-emerald-500/25 text-emerald-300' : 'bg-emerald-50/80 border-emerald-200 text-emerald-700',
                    title: 'Saved locally in offline storage — sign in to sync across devices'
                };
            }
            return {
                icon: offlineSavedLocal ? CheckCircle2 : RefreshCw,
                text: offlineSavedLocal ? 'Saved locally • Syncing...' : 'Syncing...',
                cls: offlineSavedLocal ? 'text-sky-500' : 'text-sky-500 animate-spin',
                pillCls: isDark ? 'bg-slate-800/80 border-slate-700 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-700',
                title: 'Saved locally on device — syncing to Cloud'
            };
        }
        if (hasDocId) {
            return {
                icon: CheckCircle2,
                text: 'Saved to Cloud',
                cls: 'text-emerald-500',
                pillCls: isDark ? 'bg-emerald-950/35 border-emerald-500/25 text-emerald-300' : 'bg-emerald-50/80 border-emerald-200 text-emerald-700',
                title: `All changes saved to Cloud${savedAtLabel}`
            };
        }
        return {
            icon: Cloud,
            text: offlineSavedLocal ? 'Saved locally (Auto-sync)' : 'Ready • Auto-sync',
            cls: 'text-emerald-500',
            pillCls: isDark ? 'bg-slate-800/70 border-slate-700 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-600',
            title: 'Auto-saves locally & to Cloud automatically as you edit'
        };
    })();

    const locationLabel = isDriveFile
        ? 'Google Drive (Auto-sync)'
        : mediaDocId
            ? 'Cloud + Office Media Folder (Auto-sync)'
            : hasDocId
                ? 'LabRec Cloud Document (Auto-sync)'
                : 'Device Offline Cache (Auto-syncs Online)';

    const StatusIcon = statusUi.icon;

    return (
        <div className="flex items-center gap-1.5 min-w-0">
            {/* Inline Document Title + MS 365 Info Popover */}
            <div className="relative flex items-center gap-0.5 min-w-0">
                <input
                    ref={inputRef}
                    type="text"
                    value={title}
                    readOnly={!canEdit}
                    aria-label="Document title"
                    title={canEdit ? 'Click to rename file (Enter to save)' : 'Read-only file'}
                    onChange={(e) => canEdit && onTitleDraftChange?.(e.target.value)}
                    onBlur={(e) => commitTitle(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            commitTitle(e.currentTarget.value);
                            e.currentTarget.blur();
                        } else if (e.key === 'Escape') {
                            e.currentTarget.blur();
                        }
                    }}
                    className={`min-w-[120px] max-w-[230px] px-2 py-1 text-xs sm:text-sm font-bold rounded-md border border-transparent focus:outline-none truncate transition ${
                        canEdit
                            ? isDark
                                ? 'bg-slate-950/60 hover:border-slate-700 focus:border-emerald-500 text-white'
                                : 'bg-slate-50 hover:border-slate-300 focus:border-emerald-500 text-slate-900'
                            : 'bg-transparent opacity-90 cursor-default'
                    }`}
                />

                <button
                    ref={triggerRef}
                    type="button"
                    aria-label="Document file info & rename options"
                    aria-expanded={popoverOpen}
                    onClick={() => setPopoverOpen((v) => !v)}
                    className={`p-1 rounded-md transition ${
                        isDark ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-100 text-slate-500'
                    }`}
                >
                    <ChevronDown size={13} />
                </button>

                {popoverOpen && (
                    <div
                        ref={popRef}
                        className={`absolute left-0 top-full mt-1.5 w-72 rounded-xl border shadow-2xl p-3 z-[95] space-y-2.5 text-xs ${
                            isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
                        }`}
                    >
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider opacity-60 block">
                                File Name
                            </label>
                            <div className="flex items-center gap-1.5">
                                <input
                                    type="text"
                                    value={popoverNameDraft}
                                    readOnly={!canEdit}
                                    onChange={(e) => setPopoverNameDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            commitTitle(popoverNameDraft);
                                            setPopoverOpen(false);
                                        }
                                    }}
                                    className={`flex-1 px-2.5 py-1.5 rounded-lg border text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                                        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                                    }`}
                                />
                                {canEdit && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            commitTitle(popoverNameDraft);
                                            setPopoverOpen(false);
                                        }}
                                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1"
                                    >
                                        <Check size={12} /> Apply
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className={`px-2.5 py-2 rounded-lg border text-[11px] flex items-center gap-2 ${
                            isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                        }`}>
                            {isDriveFile ? (
                                <HardDrive size={13} className="text-emerald-500 shrink-0" />
                            ) : (
                                <Folder size={13} className="text-sky-500 shrink-0" />
                            )}
                            <div className="min-w-0">
                                <div className="text-[10px] uppercase opacity-60 font-semibold">Storage Location</div>
                                <div className="font-semibold truncate">{locationLabel}</div>
                            </div>
                        </div>

                        <div className="flex items-center justify-between pt-1 border-t border-slate-200 dark:border-slate-800 gap-1.5">
                            {onOpenSaveAs && (
                                <button
                                    type="button"
                                    onClick={() => { setPopoverOpen(false); onOpenSaveAs(); }}
                                    className={`flex-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 ${
                                        isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'
                                    }`}
                                >
                                    <Copy size={12} /> Save As...
                                </button>
                            )}
                            {hasDocId && onOpenVersionHistory && (
                                <button
                                    type="button"
                                    onClick={() => { setPopoverOpen(false); onOpenVersionHistory(); }}
                                    className={`flex-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 ${
                                        isDark ? 'bg-slate-800 hover:bg-slate-700' : 'bg-slate-100 hover:bg-slate-200'
                                    }`}
                                >
                                    <Clock size={12} /> History
                                </button>
                            )}
                            {canEdit && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setPopoverOpen(false);
                                        requestAnimationFrame(() => {
                                            inputRef.current?.focus();
                                            inputRef.current?.select();
                                        });
                                    }}
                                    className="px-2 py-1.5 rounded-lg text-[11px] font-semibold text-emerald-500 hover:bg-emerald-500/10 flex items-center gap-1"
                                >
                                    <Pencil size={11} /> Edit
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Google Docs/Sheets-style Always-On Online/Offline Sync Pill */}
            {statusUi.clickable ? (
                <button
                    type="button"
                    onClick={() => onRetrySync?.()}
                    title={statusUi.title}
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium transition shrink-0 ${statusUi.pillCls}`}
                >
                    <StatusIcon size={12} className={statusUi.cls} />
                    <span className="hidden sm:inline">{statusUi.text}</span>
                </button>
            ) : (
                <span
                    title={statusUi.title}
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium shrink-0 ${statusUi.pillCls}`}
                >
                    <StatusIcon size={12} className={statusUi.cls} />
                    <span className="hidden sm:inline">{statusUi.text}</span>
                </span>
            )}
        </div>
    );
}
