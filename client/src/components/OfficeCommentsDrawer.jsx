'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    MessageSquare, X, Send, CheckCircle2, RotateCcw, Trash2,
    Reply, RefreshCw, Bookmark
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import api from '@/lib/api';

/**
 * Reusable MS 365 Online Threaded Comments Drawer connected to `/api/office/documents/:id/comments`.
 * Used by LabDocs (Word) and LabSlides (PowerPoint) with contextual anchor labels (e.g. Slide # or excerpt).
 */
export default function OfficeCommentsDrawer({
    isOpen,
    isDark,
    docId,
    canComment = true,
    contextLabel = 'Document',
    defaultAnchorKey = 'GENERAL',
    initialAnchorDraft = '',
    onEnsureSavedDoc,
    onJumpToAnchor,
    onCountChange,
    onClose
}) {
    const [comments, setComments] = useState([]);
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [filterMode, setFilterMode] = useState('open'); // 'open' | 'resolved' | 'all'
    const [onlyCurrentContext, setOnlyCurrentContext] = useState(false);
    const [newBody, setNewBody] = useState('');
    const [quoteLabel, setQuoteLabel] = useState(initialAnchorDraft || '');
    const [replyingToId, setReplyingToId] = useState(null);
    const [replyBody, setReplyBody] = useState('');

    useEffect(() => {
        if (initialAnchorDraft) {
            setQuoteLabel(initialAnchorDraft);
        }
    }, [initialAnchorDraft]);

    const loadComments = useCallback(async () => {
        if (!docId) {
            setComments([]);
            onCountChange?.(0);
            return;
        }
        setLoading(true);
        try {
            const res = await api.get(`/office/documents/${docId}/comments`);
            const list = Array.isArray(res?.data?.data) ? res.data.data : [];
            setComments(list);
            const openCount = list.filter((c) => !c.parent_id && !c.resolved).length;
            onCountChange?.(openCount);
        } catch (err) {
            console.error('Failed to load office comments:', err);
        } finally {
            setLoading(false);
        }
    }, [docId, onCountChange]);

    useEffect(() => {
        if (isOpen) {
            loadComments();
        }
    }, [isOpen, loadComments]);

    // Keep open count synchronized even when drawer was opened previously
    useEffect(() => {
        if (docId) {
            loadComments();
        } else {
            onCountChange?.(0);
        }
    }, [docId, loadComments, onCountChange]);

    const threads = useMemo(() => {
        const repliesByParent = new Map();
        const roots = [];
        for (const c of comments) {
            if (c.parent_id) {
                const arr = repliesByParent.get(c.parent_id) || [];
                arr.push(c);
                repliesByParent.set(c.parent_id, arr);
            } else {
                roots.push(c);
            }
        }
        return roots
            .filter((root) => {
                if (filterMode === 'open' && root.resolved) return false;
                if (filterMode === 'resolved' && !root.resolved) return false;
                if (onlyCurrentContext && contextLabel) {
                    const sheetMatch = String(root.sheet_name || '').toLowerCase() === String(contextLabel).toLowerCase();
                    const keyMatch = String(root.cell_key || '').toUpperCase() === String(defaultAnchorKey).toUpperCase();
                    return sheetMatch || keyMatch;
                }
                return true;
            })
            .map((root) => ({
                root,
                replies: repliesByParent.get(root.id) || []
            }));
    }, [comments, filterMode, onlyCurrentContext, contextLabel, defaultAnchorKey]);

    if (!isOpen) return null;

    const handlePostComment = async (parentId = null) => {
        const raw = parentId ? replyBody : newBody;
        const text = String(raw || '').trim();
        if (!text) return;

        let targetDocId = docId;
        if (!targetDocId && typeof onEnsureSavedDoc === 'function') {
            setSubmitting(true);
            try {
                targetDocId = await onEnsureSavedDoc();
            } finally {
                setSubmitting(false);
            }
        }
        if (!targetDocId) {
            toast.error('Please save the file first before adding comments.');
            return;
        }

        const sheetTag = quoteLabel
            ? `${contextLabel}: "${quoteLabel.slice(0, 70)}"`.slice(0, 120)
            : String(contextLabel || 'Document').slice(0, 120);

        setSubmitting(true);
        try {
            const res = await api.post(`/office/documents/${targetDocId}/comments`, {
                sheetName: sheetTag,
                cellKey: String(defaultAnchorKey || 'GENERAL').toUpperCase(),
                parentId: parentId || null,
                body: text
            });
            const created = res?.data?.data;
            if (created) {
                setComments((prev) => {
                    const next = [...prev, created];
                    const openCount = next.filter((c) => !c.parent_id && !c.resolved).length;
                    onCountChange?.(openCount);
                    return next;
                });
            }
            if (parentId) {
                setReplyBody('');
                setReplyingToId(null);
            } else {
                setNewBody('');
                setQuoteLabel('');
            }
            toast.success(parentId ? 'Reply added' : 'Comment added');
        } catch (err) {
            toast.error(err?.response?.data?.message || 'Could not post comment');
        } finally {
            setSubmitting(false);
        }
    };

    const handleToggleResolved = async (comment) => {
        if (!docId) return;
        try {
            const res = await api.patch(`/office/documents/${docId}/comments/${comment.id}`, {
                resolved: !comment.resolved
            });
            const updated = res?.data?.data;
            if (updated) {
                setComments((prev) => {
                    const next = prev.map((c) => (c.id === updated.id ? updated : c));
                    const openCount = next.filter((c) => !c.parent_id && !c.resolved).length;
                    onCountChange?.(openCount);
                    return next;
                });
            }
        } catch (err) {
            toast.error(err?.response?.data?.message || 'Failed to update comment status');
        }
    };

    const handleDeleteComment = async (commentId) => {
        if (!docId) return;
        try {
            await api.delete(`/office/documents/${docId}/comments/${commentId}`);
            setComments((prev) => {
                const next = prev.filter((c) => c.id !== commentId && c.parent_id !== commentId);
                const openCount = next.filter((c) => !c.parent_id && !c.resolved).length;
                onCountChange?.(openCount);
                return next;
            });
            toast.success('Comment deleted');
        } catch (err) {
            toast.error(err?.response?.data?.message || 'Failed to delete comment');
        }
    };

    return (
        <aside
            className={`print:hidden w-80 max-w-full border-l flex flex-col shrink-0 z-30 text-xs shadow-xl ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
            }`}
            aria-label="Comments drawer"
        >
            {/* Header */}
            <div className={`px-3.5 py-2.5 border-b flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                <div className="flex items-center gap-2 font-bold">
                    <MessageSquare size={15} className="text-emerald-500" />
                    <span>Comments</span>
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-emerald-500/15 text-emerald-500 font-semibold">
                        {comments.filter((c) => !c.parent_id && !c.resolved).length} open
                    </span>
                </div>
                <div className="flex items-center gap-1">
                    {docId && (
                        <button
                            type="button"
                            onClick={loadComments}
                            disabled={loading}
                            title="Refresh comments"
                            className={`p-1 rounded-md transition ${isDark ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-100 text-slate-500'}`}
                        >
                            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onClose}
                        title="Close Comments"
                        className={`p-1 rounded-md transition ${isDark ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-100 text-slate-500'}`}
                    >
                        <X size={14} />
                    </button>
                </div>
            </div>

            {/* Filter Strip */}
            <div className={`px-3 py-2 border-b flex items-center justify-between gap-2 ${isDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-100 bg-slate-50/70'}`}>
                <div className="flex items-center gap-1">
                    {['open', 'resolved', 'all'].map((m) => (
                        <button
                            key={m}
                            type="button"
                            onClick={() => setFilterMode(m)}
                            className={`px-2 py-0.5 rounded-md capitalize font-semibold transition ${
                                filterMode === m
                                    ? 'bg-emerald-600 text-white'
                                    : isDark ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-200/70'
                            }`}
                        >
                            {m}
                        </button>
                    ))}
                </div>
                <label className="flex items-center gap-1 cursor-pointer text-[11px] opacity-80">
                    <input
                        type="checkbox"
                        checked={onlyCurrentContext}
                        onChange={(e) => setOnlyCurrentContext(e.target.checked)}
                        className="accent-emerald-600"
                    />
                    <span>Current only</span>
                </label>
            </div>

            {/* Composer */}
            {canComment && (
                <div className={`p-3 border-b space-y-2 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                    <div className="flex items-center justify-between text-[11px] opacity-75">
                        <span className="font-semibold flex items-center gap-1 truncate">
                            <Bookmark size={11} className="text-emerald-500 shrink-0" />
                            Target: {contextLabel}
                        </span>
                        {quoteLabel && (
                            <button
                                type="button"
                                onClick={() => setQuoteLabel('')}
                                className="text-[10px] underline hover:opacity-100"
                            >
                                Clear quote
                            </button>
                        )}
                    </div>
                    {quoteLabel && (
                        <div className={`px-2 py-1 rounded border-l-2 border-emerald-500 text-[11px] italic truncate ${
                            isDark ? 'bg-slate-950 text-slate-300' : 'bg-emerald-50/70 text-slate-700'
                        }`}>
                            &ldquo;{quoteLabel}&rdquo;
                        </div>
                    )}
                    <textarea
                        rows={2}
                        value={newBody}
                        onChange={(e) => setNewBody(e.target.value)}
                        onKeyDown={(e) => {
                            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                                e.preventDefault();
                                handlePostComment(null);
                            }
                        }}
                        placeholder="Add a comment (Ctrl+Enter to post)..."
                        className={`w-full rounded-lg border px-2.5 py-1.5 text-xs resize-none focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                            isDark ? 'bg-slate-950 border-slate-700 text-white placeholder:text-slate-500' : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400'
                        }`}
                    />
                    <div className="flex items-center justify-between">
                        {!docId ? (
                            <span className="text-[10px] opacity-65">Posting will save draft to cloud first</span>
                        ) : (
                            <span className="text-[10px] opacity-55">Visible to collaborators</span>
                        )}
                        <button
                            type="button"
                            disabled={submitting || !newBody.trim()}
                            onClick={() => handlePostComment(null)}
                            className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white font-semibold flex items-center gap-1 transition"
                        >
                            <Send size={11} />
                            <span>Post</span>
                        </button>
                    </div>
                </div>
            )}

            {/* Threads */}
            <div className="flex-1 overflow-y-auto p-3 space-y-3">
                {loading && comments.length === 0 ? (
                    <div className="py-10 text-center opacity-60">Loading comments...</div>
                ) : threads.length === 0 ? (
                    <div className="py-10 text-center opacity-60 space-y-1">
                        <MessageSquare size={22} className="mx-auto opacity-50" />
                        <p>No {filterMode === 'all' ? '' : `${filterMode} `}comments yet.</p>
                    </div>
                ) : (
                    threads.map(({ root, replies }) => (
                        <div
                            key={root.id}
                            className={`rounded-xl border p-2.5 space-y-2 transition ${
                                root.resolved
                                    ? isDark ? 'bg-slate-950/40 border-slate-800/70 opacity-70' : 'bg-slate-50/70 border-slate-200 opacity-75'
                                    : isDark ? 'bg-slate-950/70 border-slate-700' : 'bg-white border-slate-200 shadow-xs'
                            }`}
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="font-bold truncate">{root.author_name || 'User'}</div>
                                    <div className="text-[10px] opacity-55">
                                        {root.created_at ? new Date(root.created_at).toLocaleString() : ''}
                                    </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => handleToggleResolved(root)}
                                        title={root.resolved ? 'Reopen thread' : 'Resolve thread'}
                                        className={`p-1 rounded transition ${
                                            root.resolved
                                                ? 'text-amber-500 hover:bg-amber-500/10'
                                                : 'text-emerald-500 hover:bg-emerald-500/10'
                                        }`}
                                    >
                                        {root.resolved ? <RotateCcw size={13} /> : <CheckCircle2 size={13} />}
                                    </button>
                                    {canComment && (
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteComment(root.id)}
                                            title="Delete thread"
                                            className="p-1 rounded text-rose-500/80 hover:text-rose-500 hover:bg-rose-500/10 transition"
                                        >
                                            <Trash2 size={13} />
                                        </button>
                                    )}
                                </div>
                            </div>

                            {root.sheet_name && (
                                <button
                                    type="button"
                                    onClick={() => onJumpToAnchor?.(root)}
                                    className={`inline-block max-w-full truncate px-2 py-0.5 rounded text-[10px] font-semibold ${
                                        isDark ? 'bg-slate-800 text-sky-300 hover:bg-slate-700' : 'bg-sky-50 text-sky-700 hover:bg-sky-100'
                                    }`}
                                >
                                    {root.sheet_name}
                                </button>
                            )}

                            <p className="text-xs leading-relaxed whitespace-pre-wrap break-words">{root.body}</p>

                            {/* Replies */}
                            {replies.length > 0 && (
                                <div className={`pl-2.5 border-l-2 space-y-2 pt-1 ${isDark ? 'border-slate-700' : 'border-slate-200'}`}>
                                    {replies.map((rep) => (
                                        <div key={rep.id} className="space-y-0.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-semibold text-[11px]">{rep.author_name || 'User'}</span>
                                                {canComment && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteComment(rep.id)}
                                                        className="text-rose-500/70 hover:text-rose-500"
                                                        title="Delete reply"
                                                    >
                                                        <Trash2 size={11} />
                                                    </button>
                                                )}
                                            </div>
                                            <p className="text-[11px] leading-relaxed opacity-90 whitespace-pre-wrap break-words">{rep.body}</p>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* Reply trigger */}
                            {canComment && !root.resolved && (
                                replyingToId === root.id ? (
                                    <div className="flex items-center gap-1.5 pt-1">
                                        <input
                                            type="text"
                                            autoFocus
                                            value={replyBody}
                                            onChange={(e) => setReplyBody(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    handlePostComment(root.id);
                                                } else if (e.key === 'Escape') {
                                                    setReplyingToId(null);
                                                    setReplyBody('');
                                                }
                                            }}
                                            placeholder="Write a reply..."
                                            className={`flex-1 rounded border px-2 py-1 text-[11px] focus:outline-none focus:border-emerald-500 ${
                                                isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                                            }`}
                                        />
                                        <button
                                            type="button"
                                            disabled={submitting || !replyBody.trim()}
                                            onClick={() => handlePostComment(root.id)}
                                            className="px-2 py-1 rounded bg-emerald-600 text-white font-semibold text-[11px]"
                                        >
                                            Reply
                                        </button>
                                    </div>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => { setReplyingToId(root.id); setReplyBody(''); }}
                                        className="flex items-center gap-1 text-[11px] opacity-65 hover:opacity-100 transition pt-0.5"
                                    >
                                        <Reply size={11} /> Reply
                                    </button>
                                )
                            )}
                        </div>
                    ))
                )}
            </div>
        </aside>
    );
}
