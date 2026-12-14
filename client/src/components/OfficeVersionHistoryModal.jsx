'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    Clock, X, RotateCcw, Copy, BookmarkPlus, Pencil, Check,
    Users, ChevronDown, ChevronRight, RefreshCw, GitCompare,
    FileSpreadsheet, Sparkles, ArrowLeft, Cloud, Undo2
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
 * Shared state/API controller backing Google Sheets-style right sidebar + main canvas preview.
 */
export function useOfficeVersionHistory({
    isOpen,
    docId = null,
    docTitle = 'Untitled Workbook',
    canEdit = false,
    shareToken = null,
    initialCreateNamed = false,
    refreshSignal = 0,
    onRestoreSuccess,
    onMakeCopySuccess,
    onClose
}) {
    const [revisions, setRevisions] = useState([]);
    const [loadingList, setLoadingList] = useState(false);
    const [loadError, setLoadError] = useState('');
    const [selectedRevId, setSelectedRevId] = useState(null);
    const [detailData, setDetailData] = useState(null);
    const [loadingDetail, setLoadingDetail] = useState(false);

    const [namedOnly, setNamedOnly] = useState(false);
    const [filterAuthorId, setFilterAuthorId] = useState('');
    const [showHighlights, setShowHighlights] = useState(true);
    const [compareMode, setCompareMode] = useState('previous'); // 'previous' | 'current'

    const [showNameForm, setShowNameForm] = useState(Boolean(initialCreateNamed));
    const [newVersionName, setNewVersionName] = useState('');
    const [savingNamed, setSavingNamed] = useState(false);

    const [renamingId, setRenamingId] = useState(null);
    const [renameDraft, setRenameDraft] = useState('');
    const [restoring, setRestoring] = useState(false);
    const [confirmRestore, setConfirmRestore] = useState(false);
    const [copying, setCopying] = useState(false);

    useEffect(() => {
        if (isOpen && initialCreateNamed) {
            setShowNameForm(true);
        }
        if (!isOpen) {
            setConfirmRestore(false);
            setRenamingId(null);
        }
    }, [isOpen, initialCreateNamed]);

    const stableShareHeaders = useMemo(
        () => (shareToken ? { 'x-office-share-token': shareToken } : {}),
        [shareToken]
    );

    const fetchRevisions = useCallback(async () => {
        const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        if (!isOpen || !docId || !uuidRe.test(String(docId))) {
            setRevisions([]);
            setLoadError('');
            return;
        }
        setLoadingList(true);
        setLoadError('');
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
            const msg = err.response?.data?.message || 'Could not load version history';
            setLoadError(msg);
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

    const handleSaveNamedVersion = useCallback(async (e) => {
        e?.preventDefault?.();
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
            }, { headers: stableShareHeaders });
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
    }, [docId, canEdit, savingNamed, newVersionName, stableShareHeaders, fetchRevisions]);

    const handleCommitRename = useCallback(async (revId) => {
        const clean = renameDraft.trim();
        setRenamingId(null);
        if (!docId || !revId) return;
        try {
            const res = await api.patch(`/office/documents/${docId}/revisions/${revId}`, {
                name: clean
            }, { headers: stableShareHeaders });
            if (res.data?.success) {
                toast.success(clean ? `Named version "${clean}"` : 'Removed custom version name');
                fetchRevisions();
                setDetailData((prev) => (prev && prev.id === revId ? { ...prev, version_name: clean || null, is_named: Boolean(clean) } : prev));
            }
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to rename version');
        }
    }, [docId, renameDraft, stableShareHeaders, fetchRevisions]);

    const handleRestore = useCallback(async () => {
        if (!docId || !selectedRevId || !canEdit || restoring) return;
        setRestoring(true);
        try {
            const res = await api.post(`/office/documents/${docId}/revisions/${selectedRevId}/restore`, {}, {
                headers: stableShareHeaders
            });
            if (res.data?.success) {
                const payload = res.data.data;
                toast.success(`Restored ${docTitle} to ${detailData?.version_name || `Version ${detailData?.version_number}`}`);
                setConfirmRestore(false);
                onRestoreSuccess?.(payload);
                onClose?.();
            }
        } catch (err) {
            toast.error(err.response?.data?.message || 'Restore failed');
        } finally {
            setRestoring(false);
        }
    }, [docId, selectedRevId, canEdit, restoring, stableShareHeaders, docTitle, detailData, onRestoreSuccess, onClose]);

    const handleMakeCopy = useCallback(async () => {
        if (!docId || !selectedRevId || copying) return;
        setCopying(true);
        try {
            const res = await api.post(`/office/documents/${docId}/revisions/${selectedRevId}/make-copy`, {}, {
                headers: stableShareHeaders
            });
            if (res.data?.success && res.data.data) {
                toast.success(`Created copy "${res.data.data.title}"`);
                onMakeCopySuccess?.(res.data.data);
                onClose?.();
            }
        } catch (err) {
            toast.error(err.response?.data?.message || 'Could not create copy from version');
        } finally {
            setCopying(false);
        }
    }, [docId, selectedRevId, copying, stableShareHeaders, onMakeCopySuccess, onClose]);

    return {
        revisions,
        loadingList,
        loadError,
        selectedRevId,
        setSelectedRevId,
        detailData,
        loadingDetail,
        namedOnly,
        setNamedOnly,
        filterAuthorId,
        setFilterAuthorId,
        showHighlights,
        setShowHighlights,
        compareMode,
        setCompareMode,
        showNameForm,
        setShowNameForm,
        newVersionName,
        setNewVersionName,
        savingNamed,
        renamingId,
        setRenamingId,
        renameDraft,
        setRenameDraft,
        restoring,
        confirmRestore,
        setConfirmRestore,
        copying,
        fetchRevisions,
        handleSaveNamedVersion,
        handleCommitRename,
        handleRestore,
        handleMakeCopy
    };
}

/**
 * Main-canvas Google Sheets-style read-only version diff preview pane displayed
 * on the left while the Version History right sidebar is active.
 */
export function OfficeVersionPreviewCanvas({
    isDark,
    canEdit = false,
    isAuthenticated = false,
    liveSheets = [],
    vh,
    onExit
}) {
    const [activeSheetIdx, setActiveSheetIdx] = useState(0);
    const {
        detailData,
        loadingDetail,
        showHighlights,
        setShowHighlights,
        compareMode,
        setCompareMode,
        confirmRestore,
        setConfirmRestore,
        restoring,
        copying,
        handleRestore,
        handleMakeCopy
    } = vh;

    useEffect(() => {
        setActiveSheetIdx(0);
    }, [detailData?.id]);

    const snapshotSheets = useMemo(() => {
        const snap = detailData?.snapshot;
        return Array.isArray(snap?.sheets) ? snap.sheets : [];
    }, [detailData]);

    const previewSheet = snapshotSheets[activeSheetIdx] || snapshotSheets[0] || null;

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
        const samples = Array.isArray(detailData?.diff_meta?.sampleChanges) ? detailData.diff_meta.sampleChanges : [];
        const fallback = {};
        samples.forEach((c) => {
            if (c.sheetName === sheetName && c.coord) fallback[c.coord] = c;
        });
        return fallback;
    }, [showHighlights, previewSheet, compareMode, snapshotSheets, liveSheets, detailData]);

    const gridBounds = useMemo(() => {
        if (!previewSheet) return { maxRow: 14, maxCol: 8 };
        let maxR = 14;
        let maxC = 8;
        const coords = [...Object.keys(previewSheet.cells || {}), ...Object.keys(highlightMap || {})];
        coords.forEach((k) => {
            const p = parseCoord(k);
            if (!p) return;
            maxR = Math.max(maxR, p.row);
            maxC = Math.max(maxC, p.col + 1);
        });
        return { maxRow: Math.min(80, maxR), maxCol: Math.min(30, maxC) };
    }, [previewSheet, highlightMap]);

    const borderCls = isDark ? 'border-slate-800' : 'border-slate-200';

    return (
        <div className={`flex-1 min-w-0 flex flex-col min-h-0 ${isDark ? 'bg-slate-950 text-slate-100' : 'bg-white text-slate-900'}`}>
            {/* Google Sheets-style Version Preview Action Banner */}
            <div className={`px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0 ${borderCls} ${isDark ? 'bg-slate-900' : 'bg-indigo-50/60'}`}>
                <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                    <button
                        type="button"
                        onClick={onExit}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                            isDark ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100' : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-800'
                        }`}
                    >
                        <ArrowLeft size={13} />
                        <span>Back to Editor</span>
                    </button>

                    {detailData && (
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
                            <span className="text-[11px] opacity-75 truncate">
                                {detailData.author_name || 'Collaborator'} • {formatRelativeTime(detailData.created_at)}
                            </span>
                        </>
                    )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        type="button"
                        onClick={() => setShowHighlights((v) => !v)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                            showHighlights
                                ? 'bg-emerald-600 text-white border-emerald-500'
                                : isDark ? 'border-slate-700 text-slate-300' : 'border-slate-300 text-slate-700 bg-white'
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
                                : isDark ? 'border-slate-700 text-slate-300' : 'border-slate-300 text-slate-700 bg-white'
                        }`}
                    >
                        <GitCompare size={11} />
                        <span>{compareMode === 'current' ? 'Vs Live' : 'Vs Prev'}</span>
                    </button>
                    {detailData && isAuthenticated && (
                        <button
                            type="button"
                            disabled={copying}
                            onClick={handleMakeCopy}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                                isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 bg-white hover:bg-slate-100'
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
                                <span>Restore This Version</span>
                            </button>
                        )
                    )}
                </div>
            </div>

            {/* Read-Only Grid Preview */}
            <div className="flex-1 min-h-0 overflow-auto p-3">
                {loadingDetail ? (
                    <div className="h-full flex items-center justify-center text-xs opacity-60">
                        Loading version snapshot...
                    </div>
                ) : !detailData ? (
                    <div className="h-full flex items-center justify-center text-xs opacity-60">
                        Select a version on the right sidebar to inspect changes.
                    </div>
                ) : previewSheet ? (
                    <table className={`border-collapse text-[11px] w-max min-w-full ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                        <thead>
                            <tr>
                                <th className={`sticky top-0 left-0 z-20 w-10 px-1.5 py-1 border text-center font-mono text-[10px] ${
                                    isDark ? 'bg-slate-900 border-slate-700 text-slate-400' : 'bg-slate-100 border-slate-300 text-slate-500'
                                }`}>
                                    #
                                </th>
                                {Array.from({ length: gridBounds.maxCol }, (_, cIdx) => (
                                    <th
                                        key={cIdx}
                                        className={`sticky top-0 z-10 min-w-[100px] px-2 py-1 border text-center font-mono text-[10px] ${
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
                                                    className={`px-2 py-1 border max-w-[190px] truncate relative ${
                                                        isDark ? 'border-slate-800' : 'border-slate-200'
                                                    }`}
                                                    style={{
                                                        backgroundColor: diff ? `${diffColor}24` : (cell?.bg || undefined),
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

            {/* Preview Sheet Switcher */}
            {snapshotSheets.length > 0 && (
                <div className={`px-3 py-2 border-t flex items-center gap-1.5 overflow-x-auto shrink-0 ${borderCls} ${isDark ? 'bg-slate-900' : 'bg-slate-50'}`}>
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
    );
}

/**
 * Google Sheets-style Right Sidebar Version History Timeline & Collaborator Audit Panel.
 */
export default function OfficeVersionHistorySidebar({
    isOpen,
    onClose,
    isDark,
    canEdit = false,
    isAuthenticated = false,
    docId = null,
    undoStackCount = 0,
    onUndoStep,
    onSaveToCloud,
    vh
}) {
    const [expandedRevIds, setExpandedRevIds] = useState({});

    const {
        revisions,
        loadingList,
        loadError,
        selectedRevId,
        setSelectedRevId,
        detailData,
        namedOnly,
        setNamedOnly,
        filterAuthorId,
        setFilterAuthorId,
        showNameForm,
        setShowNameForm,
        newVersionName,
        setNewVersionName,
        savingNamed,
        renamingId,
        setRenamingId,
        renameDraft,
        setRenameDraft,
        fetchRevisions,
        handleSaveNamedVersion,
        handleCommitRename
    } = vh;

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

    if (!isOpen) return null;

    const borderCls = isDark ? 'border-slate-800' : 'border-slate-200';

    return (
        <aside
            aria-label="Version history sidebar"
            className={`w-80 sm:w-96 border-l flex flex-col shrink-0 h-full ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
            }`}
        >
            {/* Sidebar Header */}
            <div className={`px-3.5 py-2.5 border-b flex items-center justify-between gap-2 shrink-0 ${borderCls}`}>
                <div className="flex items-center gap-2 min-w-0">
                    <Clock size={15} className="text-indigo-500 shrink-0" />
                    <span className="font-bold text-xs truncate">Version History</span>
                    {docId && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/15 text-indigo-400">
                            {revisions.length}
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                    {docId && isAuthenticated && canEdit && (
                        <button
                            type="button"
                            onClick={() => setShowNameForm((v) => !v)}
                            title="Name current version"
                            className={`p-1.5 rounded-lg transition ${
                                showNameForm ? 'bg-indigo-600 text-white' : (isDark ? 'hover:bg-slate-800 text-indigo-400' : 'hover:bg-slate-100 text-indigo-600')
                            }`}
                        >
                            <BookmarkPlus size={14} />
                        </button>
                    )}
                    {docId && (
                        <button
                            type="button"
                            onClick={fetchRevisions}
                            title="Refresh versions"
                            className={`p-1.5 rounded-lg transition ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
                        >
                            <RefreshCw size={13} className={loadingList ? 'animate-spin' : ''} />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close version history sidebar"
                        className={`p-1.5 rounded-lg transition ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
                    >
                        <X size={14} />
                    </button>
                </div>
            </div>

            {!docId ? (
                /* Local Unsaved Draft Guidance (Zero Errors) */
                <div className="p-4 space-y-3 text-xs flex-1 overflow-y-auto">
                    <div className={`p-3.5 rounded-xl border space-y-2 ${isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                        <div className="flex items-center gap-2 font-bold text-indigo-500">
                            <Cloud size={15} />
                            <span>Local &amp; Offline Sync Active</span>
                        </div>
                        <p className="text-[11px] opacity-75 leading-relaxed">
                            Edits are safely stored on this device and automatically sync to Cloud Storage to record permanent collaborator checkpoints, named milestones, and cell-level restore points.
                        </p>
                        {isAuthenticated && canEdit && onSaveToCloud && (
                            <button
                                type="button"
                                onClick={onSaveToCloud}
                                className="w-full py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition"
                            >
                                Sync Workbook Now
                            </button>
                        )}
                    </div>

                    <div className={`p-3 rounded-xl border space-y-2 ${isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200'}`}>
                        <div className="flex items-center justify-between font-semibold text-[11px]">
                            <span>Local Undo Checkpoints</span>
                            <span className="font-mono opacity-70">{undoStackCount} saved</span>
                        </div>
                        {undoStackCount > 0 && canEdit && onUndoStep && (
                            <button
                                type="button"
                                onClick={onUndoStep}
                                className={`w-full py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 ${
                                    isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-50'
                                }`}
                            >
                                <Undo2 size={12} /> Revert Last Local Edit
                            </button>
                        )}
                    </div>
                </div>
            ) : (
                <>
                    {/* Inline Save Named Version Form */}
                    {showNameForm && canEdit && (
                        <form onSubmit={handleSaveNamedVersion} className={`p-3 border-b space-y-2 shrink-0 ${borderCls} bg-indigo-500/5`}>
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

                    {/* Filter Pills & Collaborator Filter */}
                    <div className={`p-3 border-b space-y-2 shrink-0 ${borderCls}`}>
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

                    {/* Timeline Cards */}
                    <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
                        {!docId ? (
                            <div className={`p-4 rounded-xl border text-xs space-y-2.5 text-center ${
                                isDark ? 'border-slate-800 bg-slate-900/60 text-slate-300' : 'border-slate-200 bg-slate-50 text-slate-700'
                            }`}>
                                <div className="font-semibold">Local Offline Session</div>
                                <div className="text-[11px] opacity-75 leading-relaxed">
                                    Your edits are preserved locally. Sync to Cloud to record collaborator history and version checkpoints.
                                </div>
                                {canEdit && isAuthenticated && onSaveToCloud && (
                                    <button
                                        type="button"
                                        onClick={onSaveToCloud}
                                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition"
                                    >
                                        Sync Now
                                    </button>
                                )}
                            </div>
                        ) : loadError ? (
                            <div className={`p-3 rounded-xl border text-xs space-y-2 ${isDark ? 'border-rose-800/60 bg-rose-950/30 text-rose-200' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
                                <div className="font-semibold">Unable to load version timeline</div>
                                <div className="text-[11px] opacity-85">{loadError}</div>
                                <button
                                    type="button"
                                    onClick={fetchRevisions}
                                    className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-semibold"
                                >
                                    Retry
                                </button>
                            </div>
                        ) : loadingList ? (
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
                </>
            )}
        </aside>
    );
}
