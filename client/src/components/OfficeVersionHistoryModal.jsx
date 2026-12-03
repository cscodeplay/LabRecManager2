'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    Clock, X, RotateCcw, Copy, BookmarkPlus, Pencil, Check,
    Users, ChevronDown, ChevronRight, RefreshCw, GitCompare,
    FileSpreadsheet, Sparkles, AlertCircle
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/lib/api';

function colIdxToLetter(idx) {
    let n = idx + 1;
    let str = '';
    while (n > 0) {
        const rem = (n - 1) % 26;
        str = String.fromCharCode(65 + rem) + str;
        n = Math.floor((n - 1) / 26);
    }
    return str || 'A';
}

function letterToColIdx(letters) {
    const clean = String(letters || '').toUpperCase().replace(/[^A-Z]/g, '');
    let res = 0;
    for (let i = 0; i < clean.length; i++) {
        res = res * 26 + (clean.charCodeAt(i) - 64);
    }
    return Math.max(0, res - 1);
}

function parseCoord(coord) {
    const m = /^([A-Z]+)(\d+)$/i.exec(String(coord || '').trim());
    if (!m) return null;
    return { col: letterToColIdx(m[1]), row: parseInt(m[2], 10) };
}

function computeClientSheetHighlightMap(prevSheets = [], targetSheets = [], sheetName = 'Sheet1', fallbackAuthor = {}) {
    const prevSheet = (prevSheets || []).find((s) => s?.name === sheetName) || (prevSheets || [])[0] || {};
    const targetSheet = (targetSheets || []).find((s) => s?.name === sheetName) || (targetSheets || [])[0] || {};
    const prevCells = prevSheet.cells || {};
    const targetCells = targetSheet.cells || {};
    const allCoords = new Set([...Object.keys(prevCells), ...Object.keys(targetCells)]);
    const map = {};

    allCoords.forEach((coord) => {
        const a = prevCells[coord];
        const b = targetCells[coord];
        const aVal = a?.formula || a?.val || '';
        const bVal = b?.formula || b?.val || '';
        if (String(aVal) !== String(bVal)) {
            map[coord] = {
                type: !aVal && bVal ? 'add' : aVal && !bVal ? 'delete' : 'update',
                beforeVal: a?.val ?? a?.formula ?? '',
                afterVal: b?.val ?? b?.formula ?? '',
                authorName: fallbackAuthor.name || 'Collaborator',
                authorColor: fallbackAuthor.color || '#2563eb'
            };
        }
    });
    return map;
}

function formatRelativeTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diffSec < 45) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/**
 * Google Sheets / MS Excel-parity Collaborative Version History Split-Pane Modal.
 * Features live timeline auto-sync, collaborator attribution badges, named milestones,
 * cell-level highlighted diff preview, restore with safety backup, and make-a-copy branching.
 */
export default function OfficeVersionHistoryModal({
    isOpen,
    onClose,
    isDark,
    canEdit = false,
    isAuthenticated = false,
    docId = null,
    docTitle = 'Untitled Workbook',
    shareHeaders = {},
    liveSheets = [],
    initialCreateNamed = false,
    refreshSignal = 0,
    onRestoreSuccess,
    onMakeCopySuccess
}) {
    const [revisions, setRevisions] = useState([]);
    const [loadingList, setLoadingList] = useState(false);
    const [selectedRevId, setSelectedRevId] = useState(null);
    const [detailData, setDetailData] = useState(null);
    const [loadingDetail, setLoadingDetail] = useState(false);

    const [namedOnly, setNamedOnly] = useState(false);
    const [filterAuthorId, setFilterAuthorId] = useState('');
    const [activeSheetIdx, setActiveSheetIdx] = useState(0);
    const [showHighlights, setShowHighlights] = useState(true);
    const [compareMode, setCompareMode] = useState('previous'); // 'previous' | 'current'

    const [showNameForm, setShowNameForm] = useState(Boolean(initialCreateNamed));
    const [newVersionName, setNewVersionName] = useState('');
    const [savingNamed, setSavingNamed] = useState(false);

    const [renamingId, setRenamingId] = useState(null);
    const [renameDraft, setRenameDraft] = useState('');

    const [expandedRevIds, setExpandedRevIds] = useState({});
    const [restoring, setRestoring] = useState(false);
    const [confirmRestore, setConfirmRestore] = useState(false);
    const [copying, setCopying] = useState(false);

    useEffect(() => {
        if (isOpen && initialCreateNamed) {
            setShowNameForm(true);
        }
    }, [isOpen, initialCreateNamed]);

    const shareTokenHeaderVal = shareHeaders?.['x-office-share-token'] || '';
    const stableShareHeaders = useMemo(
        () => (shareTokenHeaderVal ? { 'x-office-share-token': shareTokenHeaderVal } : {}),
        [shareTokenHeaderVal]
    );

    const fetchRevisions = useCallback(async () => {
        if (!isOpen || !docId) return;
        setLoadingList(true);
        try {
            const params = new URLSearchParams();
            if (namedOnly) params.set('namedOnly', 'true');
            if (filterAuthorId) params.set('authorId', filterAuthorId);
            const qs = params.toString() ? `?${params.toString()}` : '';
            const res = await api.get(`/office/documents/${docId}/revisions${qs}`, {
                headers: stableShareHeaders
            });
            const list = Array.isArray(res.data?.data) ? res.data.data : [];
            setRevisions(list);
            setSelectedRevId((prev) => {
                if (prev && list.some((r) => r.id === prev)) return prev;
                return list[0]?.id || null;
            });
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to load version history');
        } finally {
            setLoadingList(false);
        }
    }, [isOpen, docId, namedOnly, filterAuthorId, stableShareHeaders]);

    useEffect(() => {
        fetchRevisions();
    }, [fetchRevisions, refreshSignal]);

    useEffect(() => {
        if (!isOpen || !docId || !selectedRevId) {
            setDetailData(null);
            return;
        }
        let cancelled = false;
        setLoadingDetail(true);
        setConfirmRestore(false);
        api.get(`/office/documents/${docId}/revisions/${selectedRevId}`, { headers: stableShareHeaders })
            .then((res) => {
                if (!cancelled && res.data?.success) {
                    setDetailData(res.data.data);
                    setActiveSheetIdx(0);
                }
            })
            .catch(() => {
                if (!cancelled) setDetailData(null);
            })
            .finally(() => {
                if (!cancelled) setLoadingDetail(false);
            });
        return () => {
            cancelled = true;
        };
    }, [isOpen, docId, selectedRevId, stableShareHeaders]);

    // Collect distinct authors for filter dropdown
    const allAuthors = useMemo(() => {
        const map = new Map();
        revisions.forEach((rev) => {
            if (rev.author_id && rev.author_name) {
                map.set(String(rev.author_id), { id: String(rev.author_id), name: rev.author_name, color: rev.author_color });
            }
            if (Array.isArray(rev.collaborator_ids)) {
                rev.collaborator_ids.forEach((c) => {
                    if (c?.id && c?.name) map.set(String(c.id), { id: String(c.id), name: c.name, color: c.color });
                });
            }
        });
        return Array.from(map.values());
    }, [revisions]);

    const snapshotSheets = useMemo(() => {
        const snap = detailData?.snapshot;
        return Array.isArray(snap?.sheets) ? snap.sheets : [];
    }, [detailData]);

    const previewSheet = snapshotSheets[activeSheetIdx] || snapshotSheets[0] || null;

    // Build cell highlight map from diffFromPrevious or compare vs liveSheets
    const highlightMap = useMemo(() => {
        if (!showHighlights || !previewSheet) return {};
        const sheetName = previewSheet.name || 'Sheet1';
        if (compareMode === 'current') {
            return computeClientSheetHighlightMap(
                snapshotSheets,
                liveSheets,
                sheetName,
                { name: 'Current Live', color: '#059669' }
            );
        }
        const serverMap = detailData?.diffFromPrevious?.highlightsBySheet?.[sheetName];
        if (serverMap && typeof serverMap === 'object') return serverMap;
        // Fallback to sampleChanges in diff_meta
        const samples = Array.isArray(detailData?.diff_meta?.sampleChanges) ? detailData.diff_meta.sampleChanges : [];
        const fallback = {};
        samples.forEach((c) => {
            if (c.sheetName === sheetName && c.coord) {
                fallback[c.coord] = c;
            }
        });
        return fallback;
    }, [showHighlights, previewSheet, compareMode, snapshotSheets, liveSheets, detailData]);

    // Compute visible preview bounds (at least 12 rows x 8 cols, expanded to fit data + highlighted diffs)
    const gridBounds = useMemo(() => {
        if (!previewSheet) return { maxRow: 10, maxCol: 6 };
        let maxR = 12;
        let maxC = 8;
        const coords = [...Object.keys(previewSheet.cells || {}), ...Object.keys(highlightMap || {})];
        coords.forEach((k) => {
            const p = parseCoord(k);
            if (!p) return;
            maxR = Math.max(maxR, p.row);
            maxC = Math.max(maxC, p.col + 1);
        });
        return {
            maxRow: Math.min(80, maxR),
            maxCol: Math.min(30, maxC)
        };
    }, [previewSheet, highlightMap]);

    const handleSaveNamedVersion = async (e) => {
        e.preventDefault();
        if (!docId || !canEdit || savingNamed) return;
        const clean = newVersionName.trim();
        if (!clean) {
            toast.error('Enter a milestone version name');
            return;
        }
        setSavingNamed(true);
        try {
            const res = await api.post(`/office/documents/${docId}/revisions`, {
                name: clean,
                summary: clean,
                is_named: true
            }, { headers: shareHeaders });
            if (res.data?.success) {
                toast.success(`Saved named version "${clean}"`);
                setNewVersionName('');
                setShowNameForm(false);
                setSelectedRevId(res.data.data?.id || null);
                fetchRevisions();
            }
        } catch (err) {
            toast.error(err.response?.data?.message || 'Could not save named version');
        } finally {
            setSavingNamed(false);
        }
    };

    const handleCommitRename = async (revId) => {
        const clean = renameDraft.trim();
        setRenamingId(null);
        if (!docId || !revId) return;
        try {
            const res = await api.patch(`/office/documents/${docId}/revisions/${revId}`, {
                name: clean
            }, { headers: shareHeaders });
            if (res.data?.success) {
                toast.success(clean ? `Named version "${clean}"` : 'Removed custom version name');
                fetchRevisions();
                if (detailData?.id === revId) {
                    setDetailData((prev) => (prev ? { ...prev, version_name: clean || null, is_named: Boolean(clean) } : prev));
                }
            }
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to rename version');
        }
    };

    const handleRestore = async () => {
        if (!docId || !selectedRevId || !canEdit || restoring) return;
        setRestoring(true);
        try {
            const res = await api.post(`/office/documents/${docId}/revisions/${selectedRevId}/restore`, {}, {
                headers: shareHeaders
            });
            if (res.data?.success) {
                const payload = res.data.data;
                toast.success(`Restored ${docTitle} to ${detailData?.version_name || `Version ${detailData?.version_number}`}`);
                setConfirmRestore(false);
                onRestoreSuccess?.(payload);
                onClose();
            }
        } catch (err) {
            toast.error(err.response?.data?.message || 'Restore failed');
        } finally {
            setRestoring(false);
        }
    };

    const handleMakeCopy = async () => {
        if (!docId || !selectedRevId || copying) return;
        setCopying(true);
        try {
            const res = await api.post(`/office/documents/${docId}/revisions/${selectedRevId}/make-copy`, {}, {
                headers: shareHeaders
            });
            if (res.data?.success && res.data.data) {
                toast.success(`Created copy "${res.data.data.title}"`);
                onMakeCopySuccess?.(res.data.data);
                onClose();
            }
        } catch (err) {
            toast.error(err.response?.data?.message || 'Could not create copy from version');
        } finally {
            setCopying(false);
        }
    };

    if (!isOpen) return null;

    const borderCls = isDark ? 'border-slate-800' : 'border-slate-200';
    const subtleBg = isDark ? 'bg-slate-950/70' : 'bg-slate-50';

    return (
        <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
            onClick={(e) => e.target === e.currentTarget && onClose()}
        >
            <div
                role="dialog"
                aria-label="Collaborative Version History"
                className={`w-full max-w-6xl h-[86vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${
                    isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
                }`}
            >
                {/* Top Header */}
                <div className={`px-5 py-3 border-b flex items-center justify-between gap-3 shrink-0 ${borderCls}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center shrink-0">
                            <Clock size={17} />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h2 className="font-bold text-sm truncate">Version History — {docTitle}</h2>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-500">
                                    {revisions.length} {revisions.length === 1 ? 'version' : 'versions'}
                                </span>
                            </div>
                            <p className="text-[11px] opacity-65">
                                Track collaborator edits, inspect cell-level diffs, name milestones, branch copies, or restore safely.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        {docId && isAuthenticated && canEdit && (
                            <button
                                type="button"
                                onClick={() => setShowNameForm((v) => !v)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition"
                            >
                                <BookmarkPlus size={13} />
                                <span>Name Current Version</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={fetchRevisions}
                            title="Refresh versions"
                            className={`p-2 rounded-lg border ${isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'}`}
                        >
                            <RefreshCw size={14} className={loadingList ? 'animate-spin' : ''} />
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close version history"
                            className={`p-2 rounded-lg border ${isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'}`}
                        >
                            <X size={15} />
                        </button>
                    </div>
                </div>

                {/* Unsaved Workbook Banner */}
                {!docId ? (
                    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
                        <AlertCircle size={32} className="text-amber-500" />
                        <div className="text-sm font-bold">Cloud Document Required for Multi-Collaborator History</div>
                        <p className="text-xs opacity-70 max-w-md">
                            Save this workbook to cloud storage first (File → Save Workbook) to record automatic checkpoints, collaborator attributions, and cell-level diff history.
                        </p>
                    </div>
                ) : (
                    <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
                        {/* Left Main Preview Pane */}
                        <div className="flex-1 min-w-0 flex flex-col min-h-0">
                            {/* Version Action & Diff Controls */}
                            <div className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${borderCls} ${subtleBg}`}>
                                <div className="flex items-center gap-2 flex-wrap">
                                    {detailData ? (
                                        <>
                                            <span
                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold"
                                                style={{
                                                    backgroundColor: `${detailData.author_color || '#2563eb'}1A`,
                                                    color: detailData.author_color || '#2563eb'
                                                }}
                                            >
                                                <span
                                                    className="w-2 h-2 rounded-full"
                                                    style={{ backgroundColor: detailData.author_color || '#2563eb' }}
                                                />
                                                {detailData.version_name || `Version ${detailData.version_number}`}
                                            </span>
                                            <span className="text-[11px] opacity-70">
                                                by <strong>{detailData.author_name || 'Collaborator'}</strong> • {formatRelativeTime(detailData.created_at)}
                                            </span>
                                        </>
                                    ) : (
                                        <span className="text-xs opacity-60">Select a version from the timeline →</span>
                                    )}
                                </div>

                                <div className="flex items-center gap-2 flex-wrap">
                                    <button
                                        type="button"
                                        onClick={() => setShowHighlights((v) => !v)}
                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                                            showHighlights
                                                ? 'bg-emerald-600 text-white border-emerald-500'
                                                : isDark ? 'border-slate-700 text-slate-300' : 'border-slate-300 text-slate-700'
                                        }`}
                                    >
                                        <Sparkles size={11} />
                                        <span>Show Changes ({Object.keys(highlightMap).length})</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setCompareMode((m) => (m === 'previous' ? 'current' : 'previous'))}
                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                                            compareMode === 'current'
                                                ? 'bg-amber-600 text-white border-amber-500'
                                                : isDark ? 'border-slate-700 text-slate-300' : 'border-slate-300 text-slate-700'
                                        }`}
                                    >
                                        <GitCompare size={11} />
                                        <span>{compareMode === 'current' ? 'Comparing vs Live' : 'Comparing vs Prev'}</span>
                                    </button>
                                    {detailData && isAuthenticated && (
                                        <button
                                            type="button"
                                            disabled={copying}
                                            onClick={handleMakeCopy}
                                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                                                isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'
                                            }`}
                                        >
                                            <Copy size={11} />
                                            <span>{copying ? 'Copying...' : 'Make a Copy'}</span>
                                        </button>
                                    )}
                                    {detailData && isAuthenticated && canEdit && (
                                        confirmRestore ? (
                                            <div className="flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    disabled={restoring}
                                                    onClick={handleRestore}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 text-white"
                                                >
                                                    <Check size={11} />
                                                    <span>{restoring ? 'Restoring...' : 'Confirm Restore'}</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConfirmRestore(false)}
                                                    className="px-2 py-1 rounded-lg text-[11px] opacity-70 hover:opacity-100"
                                                >
                                                    Cancel
                                                </button>
                                            </div>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => setConfirmRestore(true)}
                                                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition"
                                            >
                                                <RotateCcw size={11} />
                                                <span>Restore Version</span>
                                            </button>
                                        )
                                    )}
                                </div>
                            </div>

                            {/* Read-Only Grid / Content Snapshot Viewer */}
                            <div className="flex-1 min-h-0 overflow-auto p-3">
                                {loadingDetail ? (
                                    <div className="h-full flex items-center justify-center text-xs opacity-60">
                                        Loading version snapshot...
                                    </div>
                                ) : !detailData ? (
                                    <div className="h-full flex items-center justify-center text-xs opacity-60">
                                        No snapshot selected.
                                    </div>
                                ) : previewSheet ? (
                                    <table className={`border-collapse text-[11px] w-max min-w-full ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                                        <thead>
                                            <tr>
                                                <th className={`sticky top-0 left-0 z-20 w-9 px-1.5 py-1 border text-center font-mono text-[10px] ${
                                                    isDark ? 'bg-slate-900 border-slate-700 text-slate-400' : 'bg-slate-100 border-slate-300 text-slate-500'
                                                }`}>
                                                    #
                                                </th>
                                                {Array.from({ length: gridBounds.maxCol }, (_, cIdx) => (
                                                    <th
                                                        key={cIdx}
                                                        className={`sticky top-0 z-10 min-w-[92px] px-2 py-1 border text-center font-mono text-[10px] ${
                                                            isDark ? 'bg-slate-900 border-slate-700 text-slate-400' : 'bg-slate-100 border-slate-300 text-slate-600'
                                                        }`}
                                                    >
                                                        {colIdxToLetter(cIdx)}
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {Array.from({ length: gridBounds.maxRow }, (_, rIdx) => {
                                                const rowNum = rIdx + 1;
                                                return (
                                                    <tr key={rowNum}>
                                                        <td className={`sticky left-0 z-10 px-1.5 py-1 border text-center font-mono text-[10px] ${
                                                            isDark ? 'bg-slate-900 border-slate-700 text-slate-400' : 'bg-slate-100 border-slate-300 text-slate-500'
                                                        }`}>
                                                            {rowNum}
                                                        </td>
                                                        {Array.from({ length: gridBounds.maxCol }, (__, cIdx) => {
                                                            const coord = `${colIdxToLetter(cIdx)}${rowNum}`;
                                                            const cell = previewSheet.cells?.[coord];
                                                            const diff = highlightMap[coord];
                                                            const diffColor = diff?.authorColor || '#10b981';
                                                            const display = cell?.val !== undefined && cell?.val !== null
                                                                ? String(cell.val)
                                                                : (cell?.formula ? String(cell.formula) : '');
                                                            return (
                                                                <td
                                                                    key={coord}
                                                                    title={diff
                                                                        ? `${diff.authorName || 'Collaborator'}: "${diff.beforeVal ?? ''}" → "${diff.afterVal ?? ''}"`
                                                                        : (cell?.formula || display)}
                                                                    className={`px-2 py-1 border max-w-[180px] truncate relative ${
                                                                        isDark ? 'border-slate-800' : 'border-slate-200'
                                                                    }`}
                                                                    style={{
                                                                        backgroundColor: diff
                                                                            ? `${diffColor}24`
                                                                            : (cell?.bg || undefined),
                                                                        color: cell?.color || undefined,
                                                                        fontWeight: cell?.bold ? 700 : undefined,
                                                                        fontStyle: cell?.italic ? 'italic' : undefined,
                                                                        fontFamily: cell?.fontFamily || undefined,
                                                                        outline: diff ? `1.5px solid ${diffColor}` : undefined,
                                                                        outlineOffset: '-1px'
                                                                    }}
                                                                >
                                                                    {diff && (
                                                                        <span
                                                                            className="absolute top-0 right-0 w-1.5 h-1.5 rounded-bl"
                                                                            style={{ backgroundColor: diffColor }}
                                                                        />
                                                                    )}
                                                                    {display}
                                                                </td>
                                                            );
                                                        })}
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                ) : (
                                    <pre className="text-[11px] p-3 rounded-xl border border-slate-700/40 overflow-auto">
                                        {JSON.stringify(detailData.snapshot, null, 2)}
                                    </pre>
                                )}
                            </div>

                            {/* Sheet Switcher Footer */}
                            {snapshotSheets.length > 0 && (
                                <div className={`px-3 py-2 border-t flex items-center gap-1.5 overflow-x-auto ${borderCls} ${subtleBg}`}>
                                    {snapshotSheets.map((sh, idx) => (
                                        <button
                                            key={`${sh.name}_${idx}`}
                                            type="button"
                                            onClick={() => setActiveSheetIdx(idx)}
                                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition ${
                                                idx === activeSheetIdx
                                                    ? 'bg-indigo-600 text-white'
                                                    : isDark ? 'bg-slate-800 text-slate-300 hover:bg-slate-700' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                                            }`}
                                        >
                                            <FileSpreadsheet size={11} />
                                            <span>{sh.name || `Sheet${idx + 1}`}</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Right Timeline Rail */}
                        <div className={`w-full lg:w-96 border-t lg:border-t-0 lg:border-l flex flex-col min-h-0 ${borderCls}`}>
                            {/* Save Named Version Inline Box */}
                            {showNameForm && canEdit && (
                                <form onSubmit={handleSaveNamedVersion} className={`p-3 border-b space-y-2 ${borderCls} bg-indigo-500/5`}>
                                    <label className="block text-[11px] font-bold text-indigo-500">
                                        Name Current Snapshot
                                    </label>
                                    <div className="flex items-center gap-1.5">
                                        <input
                                            type="text"
                                            value={newVersionName}
                                            onChange={(e) => setNewVersionName(e.target.value)}
                                            placeholder="e.g. Pre-audit Approval, Lab Batch #3..."
                                            className={`flex-1 px-2.5 py-1.5 rounded-lg border text-xs ${
                                                isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                                            }`}
                                            autoFocus
                                        />
                                        <button
                                            type="submit"
                                            disabled={savingNamed}
                                            className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500"
                                        >
                                            {savingNamed ? '...' : 'Save'}
                                        </button>
                                    </div>
                                </form>
                            )}

                            {/* Filters */}
                            <div className={`p-3 border-b space-y-2 ${borderCls}`}>
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => setNamedOnly(false)}
                                        className={`flex-1 py-1 rounded-lg text-[11px] font-semibold transition ${
                                            !namedOnly ? 'bg-indigo-600 text-white' : isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'
                                        }`}
                                    >
                                        All Versions
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setNamedOnly(true)}
                                        className={`flex-1 py-1 rounded-lg text-[11px] font-semibold transition ${
                                            namedOnly ? 'bg-indigo-600 text-white' : isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'
                                        }`}
                                    >
                                        Named Only
                                    </button>
                                </div>

                                <div className="flex items-center gap-1.5">
                                    <Users size={13} className="opacity-60 shrink-0" />
                                    <select
                                        aria-label="Filter by collaborator"
                                        value={filterAuthorId}
                                        onChange={(e) => setFilterAuthorId(e.target.value)}
                                        className={`flex-1 px-2 py-1 rounded-lg border text-[11px] ${
                                            isDark ? 'bg-slate-950 border-slate-700 text-slate-200' : 'bg-white border-slate-300 text-slate-800'
                                        }`}
                                    >
                                        <option value="">All collaborators</option>
                                        {allAuthors.map((a) => (
                                            <option key={a.id} value={a.id}>{a.name}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Timeline Items */}
                            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
                                {loadingList ? (
                                    <div className="py-10 text-center text-xs opacity-60">Loading timeline...</div>
                                ) : revisions.length === 0 ? (
                                    <div className="py-10 text-center text-xs opacity-60">
                                        {namedOnly ? 'No named versions recorded yet.' : 'No saved versions found.'}
                                    </div>
                                ) : (
                                    revisions.map((rev) => {
                                        const isSelected = selectedRevId === rev.id;
                                        const isExpanded = Boolean(expandedRevIds[rev.id]);
                                        const collabList = Array.isArray(rev.collaborator_ids) && rev.collaborator_ids.length > 0
                                            ? rev.collaborator_ids
                                            : [{ id: rev.author_id, name: rev.author_name || 'Collaborator', color: rev.author_color || '#2563eb' }];
                                        const stats = rev.diff_meta?.stats || {};
                                        const eventsForSelected = isSelected && Array.isArray(detailData?.events) ? detailData.events : [];

                                        return (
                                            <div
                                                key={rev.id}
                                                onClick={() => setSelectedRevId(rev.id)}
                                                className={`p-3 rounded-xl border cursor-pointer transition space-y-1.5 ${
                                                    isSelected
                                                        ? (isDark ? 'border-indigo-500 bg-indigo-500/10' : 'border-indigo-500 bg-indigo-50')
                                                        : (isDark ? 'border-slate-800 bg-slate-950/60 hover:border-slate-700' : 'border-slate-200 bg-white hover:border-slate-300')
                                                }`}
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0 flex-1">
                                                        {renamingId === rev.id ? (
                                                            <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                                                <input
                                                                    type="text"
                                                                    value={renameDraft}
                                                                    onChange={(e) => setRenameDraft(e.target.value)}
                                                                    onKeyDown={(e) => {
                                                                        if (e.key === 'Enter') handleCommitRename(rev.id);
                                                                        if (e.key === 'Escape') setRenamingId(null);
                                                                    }}
                                                                    className={`w-full px-2 py-0.5 rounded border text-xs ${
                                                                        isDark ? 'bg-slate-900 border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'
                                                                    }`}
                                                                    autoFocus
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleCommitRename(rev.id)}
                                                                    className="p-1 rounded bg-emerald-600 text-white"
                                                                >
                                                                    <Check size={11} />
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                                <span className="font-bold text-xs truncate">
                                                                    {rev.version_name || `Version ${rev.version_number}`}
                                                                </span>
                                                                {rev.is_named ? (
                                                                    <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-indigo-500/20 text-indigo-400">
                                                                        Named • v{rev.version_number}
                                                                    </span>
                                                                ) : (
                                                                    <span className="px-1.5 py-0.2 rounded text-[9px] font-semibold bg-slate-500/15 opacity-70">
                                                                        {rev.is_auto === false ? 'Milestone' : 'Auto'}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        )}
                                                        <div className="text-[10px] opacity-60 mt-0.5">
                                                            {formatRelativeTime(rev.created_at)}
                                                            {rev.created_at ? ` • ${new Date(rev.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
                                                        </div>
                                                    </div>

                                                    {canEdit && isAuthenticated && renamingId !== rev.id && (
                                                        <button
                                                            type="button"
                                                            title="Name or rename version"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setRenamingId(rev.id);
                                                                setRenameDraft(rev.version_name || '');
                                                            }}
                                                            className="p-1 rounded opacity-60 hover:opacity-100 hover:bg-slate-500/15"
                                                        >
                                                            <Pencil size={11} />
                                                        </button>
                                                    )}
                                                </div>

                                                {rev.change_summary && (
                                                    <div className="text-[11px] opacity-80 leading-snug">
                                                        {rev.change_summary}
                                                    </div>
                                                )}

                                                {/* Collaborators & Stats */}
                                                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                                                    <div className="flex flex-wrap items-center gap-1">
                                                        {collabList.map((c, cIdx) => (
                                                            <span
                                                                key={`${c.name}_${cIdx}`}
                                                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium"
                                                                style={{
                                                                    backgroundColor: `${c.color || '#2563eb'}1A`,
                                                                    color: c.color || '#2563eb'
                                                                }}
                                                            >
                                                                <span
                                                                    className="w-1.5 h-1.5 rounded-full"
                                                                    style={{ backgroundColor: c.color || '#2563eb' }}
                                                                />
                                                                {c.name}
                                                            </span>
                                                        ))}
                                                    </div>
                                                    {stats.totalChanged > 0 && (
                                                        <span className="text-[10px] font-mono opacity-65">
                                                            +{stats.added || 0} ~{stats.updated || 0} -{stats.deleted || 0}
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Granular Collaborator Events Toggle */}
                                                {isSelected && eventsForSelected.length > 0 && (
                                                    <div className="pt-1 border-t border-slate-500/15" onClick={(e) => e.stopPropagation()}>
                                                        <button
                                                            type="button"
                                                            onClick={() => setExpandedRevIds((prev) => ({ ...prev, [rev.id]: !prev[rev.id] }))}
                                                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-400 hover:underline"
                                                        >
                                                            {isExpanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                                                            <span>{eventsForSelected.length} collaborator edit event(s)</span>
                                                        </button>
                                                        {isExpanded && (
                                                            <div className="mt-1.5 space-y-1 pl-2 border-l border-indigo-500/30">
                                                                {eventsForSelected.map((ev) => (
                                                                    <div key={ev.id} className="text-[10px] opacity-80">
                                                                        <span className="font-semibold" style={{ color: ev.author_color || '#2563eb' }}>
                                                                            {ev.author_name}
                                                                        </span>
                                                                        {': '}
                                                                        <span>{ev.summary}</span>
                                                                        {ev.cell_range ? <span className="font-mono opacity-70"> [{ev.cell_range}]</span> : null}
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
