'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import io from 'socket.io-client';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';

function getSocketBaseUrl() {
    if (typeof window === 'undefined') return 'http://localhost:5001';
    const raw = process.env.NEXT_PUBLIC_SOCKET_URL || process.env.NEXT_PUBLIC_API_URL || window.location.origin;
    return String(raw).replace(/\/api\/?$/, '');
}

function getDraftStorageKey(docId) {
    return docId ? `labsheets_offline_draft_${docId}` : null;
}

/**
 * Real-time Socket.IO presence/cursor/delta collaboration + transactional PATCH persistence
 * + offline localStorage draft queue + threaded cell comments hook.
 */
export function useSpreadsheetCollab({
    docId,
    shareToken = null,
    permission = 'edit',
    version = 1,
    activeSheetName = 'Sheet1',
    selectedCell = 'A1',
    title = 'Untitled Spreadsheet',
    onVersionUpdate,
    onDocIdResolved,
    onRemoteOps,
    onRemoteSync,
    onNavigateToTarget,
    onRevisionCreated
}) {
    const user = useAuthStore((s) => s.user);
    const [participants, setParticipants] = useState([]);
    const [editingLocks, setEditingLocks] = useState({});
    const [comments, setComments] = useState([]);
    const [commentsLoading, setCommentsLoading] = useState(false);
    const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
    const [syncStatus, setSyncStatus] = useState('idle'); // 'idle' | 'syncing' | 'saved' | 'offline-draft' | 'conflict' | 'error'
    const [followingSocketId, setFollowingSocketId] = useState(null);
    const [offlineDraftInfo, setOfflineDraftInfo] = useState(null);

    const socketRef = useRef(null);
    const mySocketIdRef = useRef(null);
    const pendingOpsRef = useRef([]);
    const flushTimerRef = useRef(null);
    const lastCursorEmitRef = useRef(0);
    const inflightRef = useRef(false);
    const retryCountRef = useRef(0);
    const lastErrorStatusRef = useRef(null);

    const versionRef = useRef(version);
    versionRef.current = version;
    const titleRef = useRef(title);
    titleRef.current = title;
    const docIdRef = useRef(docId);
    docIdRef.current = docId;
    const shareTokenRef = useRef(shareToken);
    shareTokenRef.current = shareToken;
    const permissionRef = useRef(permission);
    permissionRef.current = permission;
    const followRef = useRef(followingSocketId);
    followRef.current = followingSocketId;

    const getCollabHeaders = useCallback((tokenOverride) => {
        const tok = tokenOverride !== undefined ? tokenOverride : shareTokenRef.current;
        return tok ? { 'x-office-share-token': tok } : {};
    }, []);

    // Track browser online/offline status
    useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const handleOnline = () => setIsOnline(true);
        const handleOffline = () => {
            setIsOnline(false);
            setSyncStatus('offline-draft');
        };
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    // Check existing offline draft when docId changes
    useEffect(() => {
        if (typeof window === 'undefined' || !docId) {
            setOfflineDraftInfo(null);
            return;
        }
        try {
            const raw = localStorage.getItem(getDraftStorageKey(docId));
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.ops) && parsed.ops.length > 0) {
                    setOfflineDraftInfo(parsed);
                } else {
                    setOfflineDraftInfo(null);
                }
            } else {
                setOfflineDraftInfo(null);
            }
        } catch {
            setOfflineDraftInfo(null);
        }
    }, [docId]);

    const clearOfflineDraft = useCallback((targetDocId) => {
        const key = getDraftStorageKey(targetDocId || docIdRef.current);
        if (!key || typeof window === 'undefined') return;
        try {
            localStorage.removeItem(key);
        } catch {}
        setOfflineDraftInfo(null);
    }, []);

    const saveDraftLocally = useCallback((targetDocId, ops) => {
        const key = getDraftStorageKey(targetDocId);
        if (!key || typeof window === 'undefined' || !ops?.length) return;
        try {
            localStorage.setItem(key, JSON.stringify({
                docId: targetDocId,
                title: titleRef.current,
                baseVersion: versionRef.current,
                updatedAt: Date.now(),
                ops
            }));
        } catch {}
    }, []);

    // Load comments when docId or shareToken changes
    const loadComments = useCallback(async (targetDocId = docIdRef.current, tokenOverride = shareTokenRef.current) => {
        if (!targetDocId) {
            setComments([]);
            return;
        }
        setCommentsLoading(true);
        try {
            const res = await api.get(`/office/documents/${targetDocId}/comments`, {
                headers: tokenOverride ? { 'x-office-share-token': tokenOverride } : {}
            });
            if (res.data?.success && Array.isArray(res.data.data)) {
                setComments(res.data.data);
            }
        } catch (err) {
            // Guests on view/download links or unprovisioned files might encounter 401/403/404; fail softly
            if (![401, 403, 404].includes(err.response?.status)) {
                console.warn('[LabSheets] Failed to load comments:', err.message);
            }
        } finally {
            setCommentsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadComments(docId, shareToken);
    }, [docId, shareToken, loadComments]);

    // Flush queued delta patches to PATCH /api/office/documents/:id/cells
    const flushPendingOpsNow = useCallback(async () => {
        if (flushTimerRef.current) {
            clearTimeout(flushTimerRef.current);
            flushTimerRef.current = null;
        }
        const targetDocId = docIdRef.current;
        if (!targetDocId || permissionRef.current !== 'edit') return false;
        if (pendingOpsRef.current.length === 0) return true;
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            setSyncStatus('offline-draft');
            return false;
        }
        if (inflightRef.current) return false;

        const opsBatch = pendingOpsRef.current.splice(0, pendingOpsRef.current.length);
        const clientOpId = `op_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

        inflightRef.current = true;
        let nextBackoffMs = null;

        // Avoid rapid flicker by only switching visible status cleanly when transitioning
        setSyncStatus((prev) => (prev === 'syncing' ? prev : 'syncing'));

        try {
            const res = await api.patch(`/office/documents/${targetDocId}/cells`, {
                baseVersion: versionRef.current,
                title: titleRef.current,
                sheetPatches: opsBatch,
                clientOpId
            }, {
                headers: getCollabHeaders()
            });

            if (res.data?.success) {
                retryCountRef.current = 0;
                lastErrorStatusRef.current = null;
                const returnedId = res.data.data?.id || targetDocId;
                const returnedMediaId = res.data.data?.mediaDocId || null;
                const nextVersion = Number(res.data.data?.version) || versionRef.current + 1;
                versionRef.current = nextVersion;
                if (returnedId !== targetDocId) {
                    clearOfflineDraft(targetDocId);
                    docIdRef.current = returnedId;
                    onDocIdResolved?.({
                        oldDocId: targetDocId,
                        docId: returnedId,
                        mediaDocId: returnedMediaId,
                        version: nextVersion
                    });
                }
                onVersionUpdate?.(nextVersion, returnedId);
                if (pendingOpsRef.current.length === 0) {
                    clearOfflineDraft(returnedId);
                    setSyncStatus('saved');
                } else {
                    saveDraftLocally(returnedId, pendingOpsRef.current);
                    nextBackoffMs = 350;
                }
                return true;
            }
            return false;
        } catch (err) {
            const status = err.response?.status;
            lastErrorStatusRef.current = status || 'network';
            if (status === 409 && err.response?.data?.data) {
                retryCountRef.current = 0;
                const serverData = err.response.data.data;
                setSyncStatus('conflict');
                onRemoteSync?.({
                    docId: targetDocId,
                    version: Number(serverData.version) || versionRef.current + 1,
                    title: serverData.title,
                    current_content: serverData.current_content,
                    conflict: true
                });
                clearOfflineDraft(targetDocId);
                toast.error('Sheet updated by a collaborator — synced latest server version.');
                return false;
            }

            // Re-queue failed ops safely to retry / preserve offline draft
            pendingOpsRef.current = [...opsBatch, ...pendingOpsRef.current];
            saveDraftLocally(targetDocId, pendingOpsRef.current);

            const offline = typeof navigator !== 'undefined' && !navigator.onLine;
            if (offline) {
                retryCountRef.current = 0;
                setSyncStatus('offline-draft');
            } else {
                const isPermanentClientErr = status && status >= 400 && status < 500 && status !== 429;
                if (isPermanentClientErr) {
                    // Stop automatic retry loop on 401/403/404/400 so syncStatus never flickers infinitely
                    setSyncStatus('error');
                } else {
                    retryCountRef.current += 1;
                    if (retryCountRef.current <= 5) {
                        const schedule = [1500, 3000, 6000, 12000, 25000];
                        nextBackoffMs = schedule[Math.min(retryCountRef.current - 1, schedule.length - 1)];
                        setSyncStatus('offline-draft');
                    } else {
                        setSyncStatus('error');
                    }
                }
            }
            return false;
        } finally {
            inflightRef.current = false;
            if (nextBackoffMs !== null && pendingOpsRef.current.length > 0 && typeof navigator !== 'undefined' && navigator.onLine) {
                flushTimerRef.current = setTimeout(() => {
                    flushPendingOpsNow();
                }, nextBackoffMs);
            }
        }
    }, [clearOfflineDraft, getCollabHeaders, onDocIdResolved, onRemoteSync, onVersionUpdate, saveDraftLocally]);

    // Flush queued offline ops as soon as connectivity returns
    useEffect(() => {
        if (isOnline && docId && pendingOpsRef.current.length > 0) {
            retryCountRef.current = 0;
            flushPendingOpsNow();
        }
    }, [isOnline, docId, flushPendingOpsNow]);

    // Queue delta operations + emit over Socket.IO
    const queueOps = useCallback((targetDocId, ops = []) => {
        const activeId = targetDocId || docIdRef.current;
        if (!activeId || !Array.isArray(ops) || ops.length === 0 || permissionRef.current !== 'edit') return;

        retryCountRef.current = 0;
        const clientOpId = `op_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        if (socketRef.current?.connected) {
            socketRef.current.emit('sheet:ops', {
                docId: activeId,
                clientOpId,
                ops
            });
        }

        pendingOpsRef.current.push(...ops);
        saveDraftLocally(activeId, pendingOpsRef.current);

        if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
        flushTimerRef.current = setTimeout(() => {
            flushPendingOpsNow();
        }, 420);
    }, [flushPendingOpsNow, saveDraftLocally]);

    const retrySync = useCallback(() => {
        retryCountRef.current = 0;
        lastErrorStatusRef.current = null;
        return flushPendingOpsNow();
    }, [flushPendingOpsNow]);

    // Socket.IO connection lifecycle for real-time sheet collaboration
    useEffect(() => {
        if (!docId || typeof window === 'undefined') {
            setParticipants([]);
            setEditingLocks({});
            return undefined;
        }

        const socketUrl = getSocketBaseUrl();
        const socket = io(socketUrl, {
            path: '/socket.io',
            transports: ['websocket', 'polling'],
            auth: (cb) => cb({ token: useAuthStore.getState().accessToken || null })
        });
        socketRef.current = socket;

        const joinRoom = () => {
            mySocketIdRef.current = socket.id;
            const guestLabel = !useAuthStore.getState().user ? 'Guest Viewer' : null;
            socket.emit('sheet:join', {
                docId,
                shareToken: shareTokenRef.current || null,
                sheetName: activeSheetName,
                selectedCell,
                guestName: guestLabel
            });
        };

        socket.on('connect', joinRoom);

        socket.on('sheet:presence-update', (payload) => {
            if (!payload || payload.docId !== docId) return;
            const list = Array.isArray(payload.participants) ? payload.participants : [];
            setParticipants(list);

            // Rebuild editing locks map from participants snapshot
            const nextLocks = {};
            list.forEach((p) => {
                if (p.socketId !== socket.id && p.editingCell && p.sheetName) {
                    nextLocks[`${p.sheetName}::${p.editingCell}`] = {
                        socketId: p.socketId,
                        userId: p.userId,
                        name: p.name,
                        color: p.color
                    };
                }
            });
            setEditingLocks(nextLocks);
        });

        socket.on('sheet:cursor-update', (payload) => {
            if (!payload || payload.docId !== docId || payload.socketId === socket.id) return;
            setParticipants((prev) => prev.map((p) => (
                p.socketId === payload.socketId
                    ? {
                        ...p,
                        sheetName: payload.sheetName,
                        selectedCell: payload.selectedCell,
                        selectionRange: payload.selectionRange
                    }
                    : p
            )));

            if (followRef.current && followRef.current === payload.socketId) {
                onNavigateToTarget?.(payload.sheetName, payload.selectedCell);
            }
        });

        socket.on('sheet:editing-update', (payload) => {
            if (!payload || payload.docId !== docId || payload.socketId === socket.id) return;
            setEditingLocks((prev) => {
                const next = { ...prev };
                Object.keys(next).forEach((k) => {
                    if (next[k]?.socketId === payload.socketId) delete next[k];
                });
                if (payload.editingCell && payload.sheetName) {
                    next[`${payload.sheetName}::${payload.editingCell}`] = {
                        socketId: payload.socketId,
                        userId: payload.userId,
                        name: payload.name,
                        color: payload.color
                    };
                }
                return next;
            });
        });

        socket.on('sheet:ops', (payload) => {
            if (!payload || payload.docId !== docId || payload.authorSocketId === socket.id) return;
            onRemoteOps?.(payload.ops || [], payload);
        });

        socket.on('sheet:ops-committed', (payload) => {
            if (!payload || payload.docId !== docId) return;
            if (typeof payload.version === 'number') {
                versionRef.current = Math.max(versionRef.current, payload.version);
                onVersionUpdate?.(versionRef.current, docId);
            }
            if (payload.authorId && payload.authorId !== user?.id && Array.isArray(payload.ops)) {
                onRemoteOps?.(payload.ops, payload);
            }
        });

        socket.on('sheet:comment-added', (payload) => {
            if (!payload || payload.docId !== docId || !payload.comment) return;
            setComments((prev) => {
                if (prev.some((c) => c.id === payload.comment.id)) return prev;
                return [...prev, payload.comment];
            });
        });

        socket.on('sheet:comment-updated', (payload) => {
            if (!payload || payload.docId !== docId || !payload.comment) return;
            setComments((prev) => prev.map((c) => (c.id === payload.comment.id ? payload.comment : c)));
        });

        socket.on('sheet:comment-deleted', (payload) => {
            if (!payload || payload.docId !== docId || !payload.commentId) return;
            setComments((prev) => prev.filter((c) => c.id !== payload.commentId && c.parent_id !== payload.commentId));
        });

        socket.on('doc:revision-created', (payload) => {
            if (!payload || payload.docId !== docId) return;
            onRevisionCreated?.(payload);
        });

        return () => {
            if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
            socket.emit('sheet:leave', { docId });
            socket.disconnect();
            socketRef.current = null;
        };
    // Only re-connect when docId or shareToken changes; cursor updates use emitCursorMove
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [docId, shareToken]);

    const emitCursorMove = useCallback((sheetName, cellKey, selectionRange = null) => {
        const socket = socketRef.current;
        const targetDocId = docIdRef.current;
        if (!socket?.connected || !targetDocId) return;
        const now = Date.now();
        if (now - lastCursorEmitRef.current < 55) return;
        lastCursorEmitRef.current = now;
        socket.emit('sheet:cursor-move', {
            docId: targetDocId,
            sheetName,
            selectedCell: cellKey,
            selectionRange
        });
    }, []);

    const emitCellEditing = useCallback((sheetName, cellKey, isEditing) => {
        const socket = socketRef.current;
        const targetDocId = docIdRef.current;
        if (!socket?.connected || !targetDocId || permissionRef.current !== 'edit') return;
        socket.emit('sheet:cell-editing', {
            docId: targetDocId,
            sheetName,
            cellKey,
            isEditing
        });
    }, []);

    // Comment CRUD
    const addComment = useCallback(async ({ sheetName, cellKey, parentId = null, body, mentions = [] }) => {
        const targetDocId = docIdRef.current;
        if (!targetDocId || !body?.trim()) return null;
        const res = await api.post(`/office/documents/${targetDocId}/comments`, {
            sheetName,
            cellKey,
            parentId,
            body: body.trim(),
            mentions
        }, {
            headers: getCollabHeaders()
        });
        const created = res.data?.data;
        if (created) {
            setComments((prev) => (prev.some((c) => c.id === created.id) ? prev : [...prev, created]));
        }
        return created;
    }, [getCollabHeaders]);

    const updateComment = useCallback(async (commentId, patch) => {
        const targetDocId = docIdRef.current;
        if (!targetDocId || !commentId) return null;
        const res = await api.patch(`/office/documents/${targetDocId}/comments/${commentId}`, patch, {
            headers: getCollabHeaders()
        });
        const updated = res.data?.data;
        if (updated) {
            setComments((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        }
        return updated;
    }, [getCollabHeaders]);

    const deleteComment = useCallback(async (commentId) => {
        const targetDocId = docIdRef.current;
        if (!targetDocId || !commentId) return false;
        await api.delete(`/office/documents/${targetDocId}/comments/${commentId}`, {
            headers: getCollabHeaders()
        });
        setComments((prev) => prev.filter((c) => c.id !== commentId && c.parent_id !== commentId));
        return true;
    }, [getCollabHeaders]);

    const remoteCollaborators = useMemo(() => {
        return participants.filter((p) => p.socketId !== mySocketIdRef.current);
    }, [participants]);

    // Map of cellKey -> collaborator info for the active sheet
    const activeSheetRemoteCursors = useMemo(() => {
        const map = {};
        remoteCollaborators.forEach((p) => {
            if (p.sheetName === activeSheetName && p.selectedCell) {
                const k = String(p.selectedCell).toUpperCase();
                if (!map[k]) map[k] = [];
                map[k].push(p);
            }
        });
        return map;
    }, [remoteCollaborators, activeSheetName]);

    // Map of cellKey -> unresolved comment count on active sheet
    const activeSheetCommentCounts = useMemo(() => {
        const map = {};
        comments.forEach((c) => {
            if (!c.resolved && c.sheet_name === activeSheetName && c.cell_key) {
                const k = String(c.cell_key).toUpperCase();
                map[k] = (map[k] || 0) + 1;
            }
        });
        return map;
    }, [comments, activeSheetName]);

    return {
        participants,
        remoteCollaborators,
        activeSheetRemoteCursors,
        editingLocks,
        comments,
        activeSheetCommentCounts,
        commentsLoading,
        isOnline,
        syncStatus,
        setSyncStatus,
        followingSocketId,
        setFollowingSocketId,
        offlineDraftInfo,
        clearOfflineDraft,
        getCollabHeaders,
        queueOps,
        flushPendingOpsNow,
        retrySync,
        emitCursorMove,
        emitCellEditing,
        loadComments,
        addComment,
        updateComment,
        deleteComment
    };
}
