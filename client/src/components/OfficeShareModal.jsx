'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
    X, Share2, Users, GraduationCap, Link2, HardDrive, Copy, Check,
    Trash2, Search, RefreshCw, ExternalLink, Lock, ShieldCheck
} from 'lucide-react';
import { formatDate } from '@/lib/dateUtils';
import api from '@/lib/api';
import toast from 'react-hot-toast';

export default function OfficeShareModal({
    isOpen,
    onClose,
    docType = 'word', // 'word' | 'excel' | 'presentation'
    docId,
    mediaDocId,
    title = 'Untitled Document',
    onEnsureSaved,
    onShareToClassSuccess,
    isDark = false,
    onOpenDriveImport
}) {
    const { t } = useTranslation(['office', 'common']);
    const [activeTab, setActiveTab] = useState('class'); // 'class' | 'people' | 'link' | 'cloud'
    const [classes, setClasses] = useState([]);
    const [selectedClassId, setSelectedClassId] = useState('');
    const [classGroups, setClassGroups] = useState([]);
    const [selectedGroupId, setSelectedGroupId] = useState('');
    const [sharePermission, setSharePermission] = useState('download'); // 'view' | 'download' | 'edit'
    const [shareMessage, setShareMessage] = useState('');
    const [expiresDays, setExpiresDays] = useState('');
    const [submitting, setSubmitting] = useState(false);

    // People tab
    const [usersList, setUsersList] = useState([]);
    const [userQuery, setUserQuery] = useState('');
    const [selectedUserIds, setSelectedUserIds] = useState([]);
    const [activeShares, setActiveShares] = useState([]);

    // Share Links tab
    const [shareLinks, setShareLinks] = useState([]);
    const [linkPermission, setLinkPermission] = useState('view');
    const [linkAccessScope, setLinkAccessScope] = useState('institution');
    const [linkExpiresDays, setLinkExpiresDays] = useState('7');
    const [copiedToken, setCopiedToken] = useState('');

    // CloudVault / Google Drive tab
    const [driveStatus, setDriveStatus] = useState(null);
    const [pushingDrive, setPushingDrive] = useState(false);
    const [savingCloud, setSavingCloud] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        setShareMessage(`Shared "${title}" from LabSuite for class/team review.`);

        api.get('/classes').then((res) => {
            if (res.data?.success) {
                const list = res.data.data?.classes || res.data.data || [];
                setClasses(list);
                if (list.length > 0) {
                    setSelectedClassId((prev) => prev || list[0].id);
                }
            }
        }).catch(() => {});

        api.get('/users', { params: { limit: 100 } }).then((res) => {
            const list = res.data?.data?.users || res.data?.data || [];
            if (Array.isArray(list)) setUsersList(list);
        }).catch(() => {});

        api.get('/drive/status').then((res) => {
            setDriveStatus(res.data?.data || res.data || null);
        }).catch(() => setDriveStatus(null));
    }, [isOpen, title]);

    useEffect(() => {
        if (!isOpen || !selectedClassId) {
            setClassGroups([]);
            setSelectedGroupId('');
            return;
        }
        api.get(`/classes/${selectedClassId}/groups`).then((res) => {
            const groups = res.data?.data?.groups || res.data?.data || [];
            setClassGroups(Array.isArray(groups) ? groups : []);
        }).catch(() => setClassGroups([]));
    }, [isOpen, selectedClassId]);

    const loadSharesAndLinks = async (activeOfficeId) => {
        if (!activeOfficeId) return;
        try {
            const res = await api.get(`/office/documents/${activeOfficeId}/shares`);
            if (res.data?.success) {
                setActiveShares(res.data.data?.userShares || []);
                setShareLinks(res.data.data?.shareLinks || []);
            }
        } catch {
            // Optional endpoint tolerance
        }
    };

    useEffect(() => {
        if (isOpen && docId) {
            loadSharesAndLinks(docId);
        }
    }, [isOpen, docId]);

    if (!isOpen) return null;

    const surfaceCls = isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900';
    const subCardCls = isDark ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200';
    const inputCls = isDark ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder-slate-500' : 'bg-white border-slate-300 text-slate-900 placeholder-slate-400';
    const mutedCls = isDark ? 'text-slate-400' : 'text-slate-500';

    const ensureIds = async (saveToMedia = false) => {
        if (onEnsureSaved) {
            const res = await onEnsureSaved({ saveToMedia });
            if (res && typeof res === 'object') {
                return {
                    docId: res.docId ?? docId ?? null,
                    mediaDocId: res.mediaDocId ?? mediaDocId ?? null
                };
            }
            if (typeof res === 'string' && res) {
                return { docId: res, mediaDocId };
            }
            return { docId: docId || null, mediaDocId: mediaDocId || null };
        }
        return { docId, mediaDocId };
    };

    const getEditorRoutePrefix = () => {
        if (docType === 'excel') return '/documents/excel-editor';
        if (docType === 'presentation') return '/documents/slides-editor';
        return '/documents/word-editor';
    };

    const handleShareToClassOrGroup = async () => {
        if (!selectedClassId) {
            toast.error('Please select a class');
            return;
        }
        setSubmitting(true);
        try {
            const { docId: activeId, mediaDocId: ensuredMediaId } = await ensureIds(true);
            const expiresAt = expiresDays ? new Date(Date.now() + Number(expiresDays) * 86400000).toISOString() : null;

            if (selectedGroupId && ensuredMediaId) {
                const res = await api.post(`/documents/${ensuredMediaId}/share`, {
                    targets: [{ type: 'group', id: selectedGroupId }],
                    permission: sharePermission === 'edit' ? 'download' : sharePermission,
                    message: shareMessage,
                    expiresAt
                });
                if (res.data?.success) {
                    toast.success('Shared with selected Lab Group!');
                    onShareToClassSuccess?.();
                    onClose?.();
                }
            } else {
                const targetId = activeId || 'new';
                const res = await api.post(`/office/documents/${targetId}/share-to-class`, {
                    classId: selectedClassId,
                    title,
                    docType,
                    permission: sharePermission === 'view' ? 'view' : 'download',
                    expiresAt,
                    message: shareMessage
                });
                if (res.data?.success) {
                    toast.success(res.data.message || 'Published to Class!');
                    onShareToClassSuccess?.();
                    onClose?.();
                }
            }
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to share with class');
        } finally {
            setSubmitting(false);
        }
    };

    const handleShareWithUsers = async () => {
        if (selectedUserIds.length === 0) {
            toast.error('Select at least one teacher or student');
            return;
        }
        setSubmitting(true);
        try {
            const { docId: activeId } = await ensureIds(true);
            if (!activeId) throw new Error('Document could not be initialized');
            const expiresAt = expiresDays ? new Date(Date.now() + Number(expiresDays) * 86400000).toISOString() : null;
            const res = await api.post(`/office/documents/${activeId}/share-users`, {
                userIds: selectedUserIds,
                permission: sharePermission,
                message: shareMessage,
                expiresAt
            });
            if (res.data?.success) {
                toast.success(`Shared with ${selectedUserIds.length} user(s)!`);
                setSelectedUserIds([]);
                await loadSharesAndLinks(activeId);
            }
        } catch (err) {
            toast.error(err.response?.data?.message || err.message || 'Failed to share with selected users');
        } finally {
            setSubmitting(false);
        }
    };

    const handleCreateShareLink = async () => {
        setSubmitting(true);
        try {
            const { docId: activeId } = await ensureIds(false);
            if (!activeId) throw new Error('Document could not be initialized');
            const res = await api.post(`/office/documents/${activeId}/share-link`, {
                permission: linkPermission,
                accessScope: linkAccessScope,
                expiresInDays: linkExpiresDays ? Number(linkExpiresDays) : null
            });
            if (res.data?.success) {
                const token = res.data.data?.token;
                const url = `${window.location.origin}${getEditorRoutePrefix()}?shareToken=${token}`;
                navigator.clipboard?.writeText(url).catch(() => {});
                setCopiedToken(token);
                toast.success('Share link created & copied to clipboard!');
                await loadSharesAndLinks(activeId);
            }
        } catch (err) {
            toast.error(err.response?.data?.message || err.message || 'Failed to create share link');
        } finally {
            setSubmitting(false);
        }
    };

    const handleRevokeGrant = async (grantId, isLink = false) => {
        if (!docId) return;
        try {
            await api.delete(`/office/documents/${docId}/shares/${grantId}`, {
                params: { type: isLink ? 'link' : 'user' }
            });
            toast.success('Access revoked');
            loadSharesAndLinks(docId);
        } catch {
            toast.error('Failed to revoke share');
        }
    };

    const handleSaveToMediaVault = async () => {
        setSavingCloud(true);
        try {
            const { mediaDocId: savedMedia } = await ensureIds(true);
            if (savedMedia) {
                toast.success('Snapshot synced to Office Media Files!');
            }
        } catch {
            toast.error('Failed to save to Office Media Files');
        } finally {
            setSavingCloud(false);
        }
    };

    const handlePushToDrive = async () => {
        setPushingDrive(true);
        try {
            const { mediaDocId: ensuredMediaId } = await ensureIds(true);
            if (!ensuredMediaId) {
                throw new Error('Could not prepare Office Media File for Drive export');
            }
            const res = await api.post('/drive/export-from-documents', {
                documentIds: [ensuredMediaId]
            });
            if (res.data?.success) {
                toast.success('Exported to your connected Cloud Drive!');
            } else {
                toast.error(res.data?.message || 'Drive upload failed');
            }
        } catch (err) {
            toast.error(err.response?.data?.message || err.message || 'Could not export to Drive');
        } finally {
            setPushingDrive(false);
        }
    };

    const filteredUsers = usersList.filter((u) => {
        const q = userQuery.trim().toLowerCase();
        if (!q) return true;
        const full = `${u.firstName || ''} ${u.lastName || ''} ${u.email || ''} ${u.role || ''}`.toLowerCase();
        return full.includes(q);
    });

    return (
        <div className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className={`w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${surfaceCls}`}>
                {/* Header */}
                <div className={`px-5 py-3.5 border-b flex items-center justify-between ${isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
                            <Share2 size={16} />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm font-bold truncate">{t('share.title', { ns: 'office', defaultValue: 'Share & Distribute' })} — {title}</h3>
                            <p className={`text-[11px] truncate ${mutedCls}`}>
                                Classroom distribution, teacher collaboration, share links, and Cloud Drive sync
                            </p>
                        </div>
                    </div>
                    <button type="button" onClick={onClose} className={`p-1.5 rounded-lg ${isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200'}`}>
                        <X size={16} />
                    </button>
                </div>

                {/* Tabs */}
                <div className={`px-5 pt-3 border-b flex gap-1.5 overflow-x-auto ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                    {[
                        { id: 'class', label: 'Class / Group', icon: GraduationCap },
                        { id: 'people', label: 'Teachers & Students', icon: Users },
                        { id: 'link', label: 'Share Link', icon: Link2 },
                        { id: 'cloud', label: 'CloudVault & Drive', icon: HardDrive }
                    ].map(({ id, label, icon: Icon }) => (
                        <button
                            key={id}
                            type="button"
                            onClick={() => setActiveTab(id)}
                            className={`px-3 py-2 text-xs font-semibold rounded-t-xl border-b-2 flex items-center gap-1.5 whitespace-nowrap transition ${
                                activeTab === id
                                    ? 'border-sky-500 text-sky-500'
                                    : `border-transparent ${mutedCls} hover:opacity-80`
                            }`}
                        >
                            <Icon size={13} />
                            {label}
                        </button>
                    ))}
                </div>

                {/* Content */}
                <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
                    {activeTab === 'class' && (
                        <div className="space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className={`block font-semibold mb-1 ${mutedCls}`}>Target Class</label>
                                    <select value={selectedClassId} onChange={(e) => setSelectedClassId(e.target.value)} className={`w-full px-3 py-2 rounded-xl border ${inputCls}`}>
                                        {classes.length === 0 && <option value="">No classes available</option>}
                                        {classes.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {c.name} {c.section ? `(${c.section})` : ''}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className={`block font-semibold mb-1 ${mutedCls}`}>Lab Group (Optional)</label>
                                    <select value={selectedGroupId} onChange={(e) => setSelectedGroupId(e.target.value)} className={`w-full px-3 py-2 rounded-xl border ${inputCls}`}>
                                        <option value="">Entire Selected Class</option>
                                        {classGroups.map((g) => (
                                            <option key={g.id} value={g.id}>{g.name || `Group ${g.groupNumber || ''}`}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className={`block font-semibold mb-1 ${mutedCls}`}>Access Permission</label>
                                    <select value={sharePermission} onChange={(e) => setSharePermission(e.target.value)} className={`w-full px-3 py-2 rounded-xl border ${inputCls}`}>
                                        <option value="download">View &amp; Download Copy</option>
                                        <option value="view">View Only (No Download)</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={`block font-semibold mb-1 ${mutedCls}`}>Auto-Expire (Days, Optional)</label>
                                    <input
                                        type="number"
                                        min={1}
                                        max={365}
                                        placeholder="Never expires"
                                        value={expiresDays}
                                        onChange={(e) => setExpiresDays(e.target.value)}
                                        className={`w-full px-3 py-2 rounded-xl border ${inputCls}`}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className={`block font-semibold mb-1 ${mutedCls}`}>Notification Message</label>
                                <textarea
                                    rows={2}
                                    value={shareMessage}
                                    onChange={(e) => setShareMessage(e.target.value)}
                                    className={`w-full px-3 py-2 rounded-xl border ${inputCls}`}
                                />
                            </div>

                            <div className="flex justify-end pt-2">
                                <button
                                    type="button"
                                    disabled={submitting || !selectedClassId}
                                    onClick={handleShareToClassOrGroup}
                                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold flex items-center gap-1.5 transition"
                                >
                                    <Share2 size={14} />
                                    {submitting ? 'Publishing...' : selectedGroupId ? 'Share with Lab Group' : 'Publish & Notify Class'}
                                </button>
                            </div>
                        </div>
                    )}

                    {activeTab === 'people' && (
                        <div className="space-y-3">
                            <div className="flex flex-wrap gap-2 items-center">
                                <div className="relative flex-1 min-w-[180px]">
                                    <Search size={13} className="absolute left-3 top-2.5 text-slate-400" />
                                    <input
                                        type="text"
                                        value={userQuery}
                                        onChange={(e) => setUserQuery(e.target.value)}
                                        placeholder="Search instructors, lab assistants, or students..."
                                        className={`w-full pl-8 pr-3 py-2 rounded-xl border ${inputCls}`}
                                    />
                                </div>
                                <select value={sharePermission} onChange={(e) => setSharePermission(e.target.value)} className={`px-3 py-2 rounded-xl border ${inputCls}`}>
                                    <option value="view">Can View</option>
                                    <option value="download">Can Download</option>
                                    <option value="edit">Can Co-Edit Live</option>
                                </select>
                            </div>

                            <div className={`max-h-44 overflow-y-auto rounded-xl border divide-y ${isDark ? 'border-slate-800 divide-slate-800/80' : 'border-slate-200 divide-slate-200'}`}>
                                {filteredUsers.length === 0 ? (
                                    <div className={`p-4 text-center ${mutedCls}`}>No matching school users found.</div>
                                ) : (
                                    filteredUsers.slice(0, 35).map((u) => {
                                        const checked = selectedUserIds.includes(u.id);
                                        return (
                                            <label key={u.id} className={`px-3 py-2 flex items-center justify-between cursor-pointer ${isDark ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50'}`}>
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        onChange={(e) => setSelectedUserIds((prev) => e.target.checked ? [...prev, u.id] : prev.filter((id) => id !== u.id))}
                                                        className="rounded text-sky-600"
                                                    />
                                                    <span className="font-semibold truncate">{u.firstName} {u.lastName}</span>
                                                    <span className={`text-[10px] truncate ${mutedCls}`}>{u.email}</span>
                                                </div>
                                                <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold uppercase ${isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-200 text-slate-700'}`}>
                                                    {u.role}
                                                </span>
                                            </label>
                                        );
                                    })
                                )}
                            </div>

                            <div className="flex justify-end">
                                <button
                                    type="button"
                                    disabled={submitting || selectedUserIds.length === 0}
                                    onClick={handleShareWithUsers}
                                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold"
                                >
                                    {submitting ? 'Granting...' : `Share with ${selectedUserIds.length || ''} Selected`}
                                </button>
                            </div>

                            {activeShares.length > 0 && (
                                <div className={`p-3 rounded-xl border space-y-2 ${subCardCls}`}>
                                    <div className={`text-[10px] font-bold uppercase tracking-wider ${mutedCls}`}>Active Collaborator Grants</div>
                                    {activeShares.map((s) => (
                                        <div key={s.id} className="flex items-center justify-between text-xs">
                                            <div>
                                                <span className="font-semibold">{s.userName || s.userId}</span>
                                                <span className={`ml-2 text-[10px] px-1.5 py-0.5 rounded ${isDark ? 'bg-slate-800 text-sky-400' : 'bg-sky-50 text-sky-700'}`}>{s.permission}</span>
                                            </div>
                                            <button type="button" onClick={() => handleRevokeGrant(s.id, false)} className="text-rose-500 hover:underline flex items-center gap-1 text-[11px]">
                                                <Trash2 size={11} /> Revoke
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === 'link' && (
                        <div className="space-y-3">
                            <div className={`p-3.5 rounded-xl border space-y-3 ${subCardCls}`}>
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 font-semibold">
                                        <ShieldCheck size={14} className="text-emerald-500" />
                                        Generate Web Share Link
                                    </div>
                                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                                        linkAccessScope === 'public'
                                            ? 'bg-emerald-500/15 text-emerald-500'
                                            : isDark ? 'bg-slate-800 text-sky-400' : 'bg-sky-100 text-sky-700'
                                    }`}>
                                        {linkAccessScope === 'public' ? 'Anyone with link' : 'Institution only'}
                                    </span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                    <div>
                                        <label className={`block text-[10px] font-semibold mb-1 ${mutedCls}`}>Who Has Access</label>
                                        <select value={linkAccessScope} onChange={(e) => setLinkAccessScope(e.target.value)} className={`w-full px-2.5 py-1.5 rounded-lg border ${inputCls}`}>
                                            <option value="institution">Institution Only (Sign-in)</option>
                                            <option value="public">Anyone with Link (Public Web)</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className={`block text-[10px] font-semibold mb-1 ${mutedCls}`}>Link Permission</label>
                                        <select value={linkPermission} onChange={(e) => setLinkPermission(e.target.value)} className={`w-full px-2.5 py-1.5 rounded-lg border ${inputCls}`}>
                                            <option value="view">Viewer (Read Only)</option>
                                            <option value="download">Viewer + Download</option>
                                            <option value="edit">Editor (Live Co-Edit)</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className={`block text-[10px] font-semibold mb-1 ${mutedCls}`}>Expires In</label>
                                        <select value={linkExpiresDays} onChange={(e) => setLinkExpiresDays(e.target.value)} className={`w-full px-2.5 py-1.5 rounded-lg border ${inputCls}`}>
                                            <option value="1">24 Hours</option>
                                            <option value="7">7 Days</option>
                                            <option value="30">30 Days</option>
                                            <option value="">No Expiry</option>
                                        </select>
                                    </div>
                                </div>
                                <p className={`text-[11px] ${mutedCls}`}>
                                    {linkAccessScope === 'public'
                                        ? 'Public links work like Google Sheets: anyone with the URL can open this document without signing in.'
                                        : 'Restricted links require recipients to sign into the same institution workspace.'}
                                </p>
                                <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={handleCreateShareLink}
                                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold flex items-center gap-1.5"
                                >
                                    <Link2 size={14} /> Create &amp; Copy Share Link
                                </button>
                            </div>

                            {shareLinks.length > 0 && (
                                <div className={`p-3 rounded-xl border space-y-2 ${subCardCls}`}>
                                    <div className={`text-[10px] font-bold uppercase tracking-wider ${mutedCls}`}>Active Share Links</div>
                                    {shareLinks.map((lnk) => {
                                        const scope = lnk.accessScope || lnk.access_scope || 'institution';
                                        const exp = lnk.expiresAt || lnk.expires_at;
                                        const url = typeof window !== 'undefined'
                                            ? `${window.location.origin}${getEditorRoutePrefix()}?shareToken=${lnk.token}`
                                            : `?shareToken=${lnk.token}`;
                                        return (
                                            <div key={lnk.id || lnk.token} className="flex items-center justify-between gap-2 text-[11px]">
                                                <div className="min-w-0 flex-1">
                                                    <div className="font-mono truncate text-sky-500">{url}</div>
                                                    <div className={`text-[10px] flex flex-wrap items-center gap-1.5 ${mutedCls}`}>
                                                        <span className={`px-1.5 py-0.5 rounded font-semibold ${
                                                            scope === 'public'
                                                                ? 'bg-emerald-500/15 text-emerald-500'
                                                                : isDark ? 'bg-slate-800 text-sky-300' : 'bg-sky-100 text-sky-700'
                                                        }`}>
                                                            {scope === 'public' ? 'Anyone with link' : 'Institution only'}
                                                        </span>
                                                        <span>Permission: <strong>{lnk.permission}</strong></span>
                                                        <span>{exp ? `• Expires ${formatDate(exp)}` : '• Never expires'}</span>
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        navigator.clipboard?.writeText(url).catch(() => {});
                                                        setCopiedToken(lnk.token);
                                                        toast.success('Copied link!');
                                                    }}
                                                    className={`px-2 py-1 rounded border text-[10px] font-semibold flex items-center gap-1 ${inputCls}`}
                                                >
                                                    {copiedToken === lnk.token ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                                                    Copy
                                                </button>
                                                <button type="button" onClick={() => handleRevokeGrant(lnk.id || lnk.token, true)} className="text-rose-500 p-1 hover:opacity-75" title="Revoke Link">
                                                    <Trash2 size={12} />
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === 'cloud' && (
                        <div className="space-y-3">
                            <div className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${subCardCls}`}>
                                <div>
                                    <div className="font-bold">CloudVault Office Media Files</div>
                                    <p className={`text-[11px] ${mutedCls}`}>
                                        Saves an export-ready snapshot inside your school Office Media Files folder.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    disabled={savingCloud}
                                    onClick={handleSaveToMediaVault}
                                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold shrink-0 flex items-center gap-1.5"
                                >
                                    <RefreshCw size={13} className={savingCloud ? 'animate-spin' : ''} />
                                    {savingCloud ? 'Syncing...' : 'Save Snapshot'}
                                </button>
                            </div>

                            <div className={`p-3.5 rounded-xl border space-y-2.5 ${subCardCls}`}>
                                <div className="flex items-center justify-between gap-2">
                                    <div>
                                        <div className="font-bold flex items-center gap-1.5">
                                            <HardDrive size={14} className="text-emerald-500" />
                                            Google Drive / External Cloud Sync
                                        </div>
                                        <p className={`text-[11px] ${mutedCls}`}>
                                            {driveStatus?.connected
                                                ? `Connected account ready (${driveStatus.email || driveStatus.provider || 'Cloud Drive'})`
                                                : 'Connect Google Drive, OneDrive, or Dropbox in Documents to upload directly.'}
                                        </p>
                                    </div>
                                    {driveStatus?.connected ? (
                                        <button
                                            type="button"
                                            disabled={pushingDrive}
                                            onClick={handlePushToDrive}
                                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold shrink-0"
                                        >
                                            {pushingDrive ? 'Uploading...' : 'Push to Drive'}
                                        </button>
                                    ) : (
                                        onOpenDriveImport && (
                                            <button
                                                type="button"
                                                onClick={() => { onClose?.(); onOpenDriveImport(); }}
                                                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 ${inputCls}`}
                                            >
                                                <ExternalLink size={12} /> Configure Drive
                                            </button>
                                        )
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                <div className={`px-5 py-3 border-t flex justify-between items-center text-[11px] ${isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'} ${mutedCls}`}>
                    <span className="flex items-center gap-1"><Lock size={11} /> Document &amp; share-link permissions enforced server-side</span>
                    <button type="button" onClick={onClose} className="px-3 py-1 rounded-lg font-semibold hover:underline">Close</button>
                </div>
            </div>
        </div>
    );
}
