'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { X, MessageSquare, Send, CheckCircle2, RotateCcw, Trash2, MapPin } from 'lucide-react';
import api from '@/lib/api';
import { formatDateTime } from '@/lib/dateUtils';

/**
 * Threaded Cell Comments & @Mentions Drawer for collaborative workbook review.
 */
export default function CommentsDrawer({
    isOpen,
    onClose,
    isDark,
    docId,
    activeSheetName,
    selectedCell,
    comments = [],
    commentsLoading = false,
    isAuthenticated = false,
    onAddComment,
    onUpdateComment,
    onDeleteComment,
    onJumpToCell
}) {
    const [filterMode, setFilterMode] = useState('open'); // 'open' | 'resolved' | 'cell' | 'all'
    const [draftBody, setDraftBody] = useState('');
    const [replyingTo, setReplyingTo] = useState(null);
    const [replyBody, setReplyBody] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [mentionUsers, setMentionUsers] = useState([]);
    const [selectedMentions, setSelectedMentions] = useState([]);

    useEffect(() => {
        if (!isOpen || !isAuthenticated || mentionUsers.length > 0) return;
        api.get('/office/documents/users').then((res) => {
            if (res.data?.success && Array.isArray(res.data.data)) {
                setMentionUsers(res.data.data);
            }
        }).catch(() => {});
    }, [isOpen, isAuthenticated, mentionUsers.length]);

    const { rootThreads, repliesByParent } = useMemo(() => {
        const roots = [];
        const replies = {};
        comments.forEach((c) => {
            if (c.parent_id) {
                if (!replies[c.parent_id]) replies[c.parent_id] = [];
                replies[c.parent_id].push(c);
            } else {
                roots.push(c);
            }
        });
        return { rootThreads: roots, repliesByParent: replies };
    }, [comments]);

    const filteredThreads = useMemo(() => {
        return rootThreads.filter((c) => {
            if (filterMode === 'open') return !c.resolved;
            if (filterMode === 'resolved') return Boolean(c.resolved);
            if (filterMode === 'cell') {
                return c.sheet_name === activeSheetName && String(c.cell_key).toUpperCase() === String(selectedCell).toUpperCase();
            }
            return true;
        });
    }, [rootThreads, filterMode, activeSheetName, selectedCell]);

    if (!isOpen) return null;

    // Detect @mention query at tail of draftBody
    const mentionMatch = draftBody.match(/@([A-Za-z0-9._-]{1,24})$/);
    const mentionCandidates = mentionMatch
        ? mentionUsers.filter((u) => {
            const full = `${u.firstName || ''} ${u.lastName || ''} ${u.email || ''}`.toLowerCase();
            return full.includes(mentionMatch[1].toLowerCase());
        }).slice(0, 5)
        : [];

    const insertMention = (u) => {
        const full = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email;
        setDraftBody((prev) => prev.replace(/@([A-Za-z0-9._-]{1,24})$/, `@${full} `));
        if (!selectedMentions.includes(u.id)) {
            setSelectedMentions((prev) => [...prev, u.id]);
        }
    };

    const handleCreateRoot = async (e) => {
        e.preventDefault();
        if (!draftBody.trim() || !docId) return;
        setSubmitting(true);
        try {
            await onAddComment?.({
                sheetName: activeSheetName,
                cellKey: selectedCell,
                body: draftBody.trim(),
                mentions: selectedMentions
            });
            setDraftBody('');
            setSelectedMentions([]);
        } finally {
            setSubmitting(false);
        }
    };

    const handleSendReply = async (rootComment) => {
        if (!replyBody.trim()) return;
        setSubmitting(true);
        try {
            await onAddComment?.({
                sheetName: rootComment.sheet_name,
                cellKey: rootComment.cell_key,
                parentId: rootComment.id,
                body: replyBody.trim()
            });
            setReplyBody('');
            setReplyingTo(null);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <aside
            aria-label="Cell comments and discussions"
            className={`w-80 border-l flex flex-col shrink-0 h-full overflow-hidden ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
            }`}
        >
            <div className={`px-3.5 py-2.5 border-b flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                <div className="flex items-center gap-2 font-bold text-xs">
                    <MessageSquare size={14} className="text-indigo-500" />
                    <span>Comments &amp; Threads</span>
                </div>
                <button type="button" onClick={onClose} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800" aria-label="Close comments">
                    <X size={14} />
                </button>
            </div>

            {/* Filter pills */}
            <div className={`px-3 py-2 border-b flex items-center gap-1 text-[11px] ${isDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-slate-50'}`}>
                {[
                    ['open', 'Open'],
                    ['cell', `Cell ${selectedCell}`],
                    ['resolved', 'Resolved'],
                    ['all', 'All']
                ].map(([k, label]) => (
                    <button
                        key={k}
                        type="button"
                        onClick={() => setFilterMode(k)}
                        className={`px-2 py-1 rounded-md font-semibold transition ${
                            filterMode === k
                                ? 'bg-indigo-600 text-white'
                                : isDark ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-200'
                        }`}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {/* Add New Comment at Selected Cell */}
            <form onSubmit={handleCreateRoot} className={`p-3 border-b space-y-2 relative ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-emerald-500 font-mono">
                        {activeSheetName}!{selectedCell}
                    </span>
                    <span className="opacity-55 text-[10px]">Type @ to mention teammate</span>
                </div>
                <textarea
                    rows={2}
                    value={draftBody}
                    onChange={(e) => setDraftBody(e.target.value)}
                    placeholder={docId ? `Add a note on ${selectedCell}...` : 'Save workbook to enable persistent comments'}
                    disabled={!docId}
                    className={`w-full px-2.5 py-1.5 rounded-lg border text-xs resize-none focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                />

                {mentionCandidates.length > 0 && (
                    <div className={`rounded-lg border shadow-lg py-1 text-xs ${isDark ? 'bg-slate-950 border-slate-700' : 'bg-white border-slate-200'}`}>
                        {mentionCandidates.map((u) => (
                            <button
                                key={u.id}
                                type="button"
                                onClick={() => insertMention(u)}
                                className={`w-full px-2.5 py-1 text-left flex items-center justify-between ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
                            >
                                <span className="font-semibold">{u.firstName} {u.lastName}</span>
                                <span className="text-[10px] opacity-60">{u.role}</span>
                            </button>
                        ))}
                    </div>
                )}

                <div className="flex justify-end">
                    <button
                        type="submit"
                        disabled={!docId || !draftBody.trim() || submitting}
                        className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1"
                    >
                        <Send size={11} /> Comment
                    </button>
                </div>
            </form>

            {/* Thread list */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                {commentsLoading ? (
                    <div className="text-center py-6 text-xs opacity-60">Loading threads...</div>
                ) : filteredThreads.length === 0 ? (
                    <div className="text-center py-8 text-xs opacity-60">
                        No comments matching filter. Click any cell and write a comment above.
                    </div>
                ) : (
                    filteredThreads.map((thread) => {
                        const replies = repliesByParent[thread.id] || [];
                        return (
                            <div
                                key={thread.id}
                                className={`p-2.5 rounded-xl border space-y-2 text-xs ${
                                    thread.resolved
                                        ? isDark ? 'bg-slate-950/40 border-slate-800/70 opacity-65' : 'bg-slate-50 border-slate-200 opacity-70'
                                        : isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50/70 border-slate-200'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <button
                                        type="button"
                                        onClick={() => onJumpToCell?.(thread.sheet_name, thread.cell_key)}
                                        className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-500 hover:underline"
                                        title="Jump to cell"
                                    >
                                        <MapPin size={9} />
                                        {thread.sheet_name}!{thread.cell_key}
                                    </button>
                                    <div className="flex items-center gap-1">
                                        <button
                                            type="button"
                                            onClick={() => onUpdateComment?.(thread.id, { resolved: !thread.resolved })}
                                            title={thread.resolved ? 'Reopen thread' : 'Resolve thread'}
                                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-emerald-500"
                                        >
                                            {thread.resolved ? <RotateCcw size={12} /> : <CheckCircle2 size={12} />}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => onDeleteComment?.(thread.id)}
                                            title="Delete comment"
                                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-rose-500"
                                        >
                                            <Trash2 size={12} />
                                        </button>
                                    </div>
                                </div>

                                <div>
                                    <div className="flex items-center justify-between text-[10px] opacity-65 mb-0.5">
                                        <span className="font-bold">{thread.author_name || 'User'}</span>
                                        <span>{thread.created_at ? formatDateTime(thread.created_at) : ''}</span>
                                    </div>
                                    <p className="whitespace-pre-wrap break-words leading-relaxed">{thread.body}</p>
                                </div>

                                {replies.length > 0 && (
                                    <div className={`pl-2.5 border-l-2 space-y-1.5 ${isDark ? 'border-slate-800' : 'border-slate-300'}`}>
                                        {replies.map((r) => (
                                            <div key={r.id} className="text-[11px]">
                                                <div className="flex items-center justify-between text-[10px] opacity-60">
                                                    <span className="font-semibold">{r.author_name || 'User'}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => onDeleteComment?.(r.id)}
                                                        className="text-rose-500 hover:underline"
                                                    >
                                                        Delete
                                                    </button>
                                                </div>
                                                <p className="whitespace-pre-wrap">{r.body}</p>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {replyingTo === thread.id ? (
                                    <div className="space-y-1 pt-1">
                                        <input
                                            type="text"
                                            value={replyBody}
                                            onChange={(e) => setReplyBody(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') handleSendReply(thread);
                                                if (e.key === 'Escape') setReplyingTo(null);
                                            }}
                                            placeholder="Reply..."
                                            autoFocus
                                            className={`w-full px-2 py-1 rounded border text-xs ${
                                                isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300'
                                            }`}
                                        />
                                        <div className="flex justify-end gap-1.5 text-[10px]">
                                            <button type="button" onClick={() => setReplyingTo(null)} className="opacity-65 hover:underline">Cancel</button>
                                            <button type="button" onClick={() => handleSendReply(thread)} className="font-semibold text-indigo-500 hover:underline">Reply</button>
                                        </div>
                                    </div>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => { setReplyingTo(thread.id); setReplyBody(''); }}
                                        className="text-[11px] font-semibold text-indigo-500 hover:underline"
                                    >
                                        Reply
                                    </button>
                                )}
                            </div>
                        );
                    })
                )}
            </div>
        </aside>
    );
}
