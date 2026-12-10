'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    Folder, FolderOpen, FileText, FileSpreadsheet, Presentation, File,
    Image as ImageIcon, Music, Video, Search, X, ChevronRight, ArrowLeft,
    LayoutGrid, List, RefreshCw, Cloud, Check, HardDrive, ArrowUpDown, ExternalLink
} from 'lucide-react';
import api, { documentsAPI, foldersAPI } from '@/lib/api';
import { formatDate } from '@/lib/dateUtils';

const APP_EXTENSION_MAP = {
    excel: new Set(['xlsx', 'xls', 'csv', 'excel']),
    word: new Set(['docx', 'doc', 'txt', 'html', 'htm', 'rtf', 'word']),
    presentation: new Set(['pptx', 'ppt', 'presentation']),
    slides: new Set(['pptx', 'ppt', 'presentation']),
    pdf: new Set(['pdf', 'png', 'jpg', 'jpeg', 'webp']),
    pdf_only: new Set(['pdf'])
};

function inferExtAndType(rawItem, defaultSource = 'cloud') {
    const rawName = String(rawItem.title || rawItem.name || rawItem.fileName || 'Untitled');
    const docType = String(rawItem.doc_type || rawItem.docType || '').toLowerCase();
    let ext = String(rawItem.fileType || '').replace(/^\./, '').toLowerCase();
    if (!ext && rawName.includes('.')) {
        ext = rawName.split('.').pop().toLowerCase();
    }
    if (!ext && docType) {
        if (docType === 'excel') ext = 'xlsx';
        else if (docType === 'word') ext = 'docx';
        else if (docType === 'presentation' || docType === 'slides') ext = 'pptx';
        else ext = docType;
    }

    let viewerUrl = `/view-document/${rawItem.id}`;
    if (ext === 'xlsx' || ext === 'xls' || ext === 'csv' || docType === 'excel') {
        viewerUrl = `/documents/excel-editor?docId=${rawItem.id}`;
    } else if (ext === 'docx' || ext === 'doc' || docType === 'word') {
        viewerUrl = `/documents/word-editor?docId=${rawItem.id}`;
    } else if (ext === 'pptx' || ext === 'ppt' || docType === 'presentation' || docType === 'slides') {
        viewerUrl = `/documents/slides-editor?docId=${rawItem.id}`;
    } else if (ext === 'pdf' || docType === 'pdf') {
        viewerUrl = `/documents/pdf-studio?docId=${rawItem.id}`;
    }

    return {
        id: rawItem.id,
        name: rawName,
        title: rawName,
        fileType: ext || 'file',
        docType: docType || (['xlsx', 'xls', 'csv'].includes(ext) ? 'excel' : ['docx', 'doc'].includes(ext) ? 'word' : ['pptx', 'ppt'].includes(ext) ? 'presentation' : ext),
        source: rawItem.source || defaultSource,
        fileSize: Number(rawItem.fileSize || rawItem.size || 0),
        updatedAt: rawItem.updatedAt || rawItem.updated_at || rawItem.createdAt || rawItem.created_at || null,
        folderName: rawItem.folder?.name || (defaultSource === 'office' ? 'Office Cloud' : 'CloudVault'),
        url: rawItem.url || rawItem.fileUrl || `${(api.defaults.baseURL || '/api').replace(/\/$/, '')}/documents/${rawItem.id}/download`,
        viewerUrl
    };
}

function getFileVisualIcon(fileType, sizeCls = 'w-4 h-4') {
    const ext = String(fileType || '').toLowerCase();
    if (ext === 'pdf') return <File className={`${sizeCls} text-rose-500 shrink-0`} />;
    if (['doc', 'docx', 'word', 'txt', 'html'].includes(ext)) return <FileText className={`${sizeCls} text-blue-500 shrink-0`} />;
    if (['xls', 'xlsx', 'csv', 'excel'].includes(ext)) return <FileSpreadsheet className={`${sizeCls} text-emerald-500 shrink-0`} />;
    if (['ppt', 'pptx', 'presentation', 'slides'].includes(ext)) return <Presentation className={`${sizeCls} text-amber-500 shrink-0`} />;
    if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext)) return <ImageIcon className={`${sizeCls} text-purple-500 shrink-0`} />;
    if (['mp3', 'wav', 'm4a', 'ogg'].includes(ext)) return <Music className={`${sizeCls} text-cyan-500 shrink-0`} />;
    if (['mp4', 'webm'].includes(ext)) return <Video className={`${sizeCls} text-indigo-500 shrink-0`} />;
    return <File className={`${sizeCls} text-slate-400 shrink-0`} />;
}

export default function OfficeCloudFileBrowserModal({
    isOpen,
    onClose,
    mode = 'open', // 'open' | 'link'
    appType = 'all', // 'all' | 'excel' | 'word' | 'presentation' | 'slides' | 'pdf'
    multiple = false,
    title = null,
    selectedIds = [],
    onSelectFile,
    onConfirmLinks
}) {
    const [location, setLocation] = useState('all'); // 'all' | 'folders' | 'office' | 'excel' | 'word' | 'presentation' | 'pdf' | 'image'
    const [folderPath, setFolderPath] = useState([]); // [{ id, name }]
    const [folders, setFolders] = useState([]);
    const [files, setFiles] = useState([]);
    const [loading, setLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [viewStyle, setViewStyle] = useState('list'); // 'list' | 'grid'
    const [sortBy, setSortBy] = useState('date'); // 'name' | 'date' | 'size'
    const [onlySupported, setOnlySupported] = useState(mode === 'open' && appType !== 'all');
    const [selectedMap, setSelectedMap] = useState(() => new Map());

    const activeFolderId = folderPath.length > 0 ? folderPath[folderPath.length - 1].id : null;
    const isMulti = mode === 'link' || multiple;

    useEffect(() => {
        if (!isOpen) return;
        setOnlySupported(mode === 'open' && appType !== 'all');
        setSelectedMap(new Map());
    }, [isOpen, mode, appType]);

    const loadDirectory = useCallback(async () => {
        if (!isOpen) return;
        setLoading(true);
        try {
            const q = searchQuery.trim();
            const isSearching = q.length > 0;
            const folderParams = isSearching ? { search: q } : (activeFolderId ? { parentId: activeFolderId } : {});
            const docParams = {
                limit: 80,
                ...(isSearching ? { search: q } : activeFolderId ? { folderId: activeFolderId } : {})
            };

            const [foldersRes, docsRes, officeRes, mediaRes] = await Promise.all([
                location === 'office' ? Promise.resolve(null) : foldersAPI.getAll(folderParams).catch(() => null),
                location === 'office' ? Promise.resolve(null) : documentsAPI.getAll(docParams).catch(() => null),
                (!activeFolderId && (location === 'all' || location === 'office' || ['excel', 'word', 'presentation'].includes(location)))
                    ? api.get('/office/documents?limit=60').catch(() => null)
                    : Promise.resolve(null),
                (!activeFolderId && location === 'all')
                    ? api.get('/office/documents/media-files').catch(() => null)
                    : Promise.resolve(null)
            ]);

            const rawFolders = Array.isArray(foldersRes?.data?.data?.folders)
                ? foldersRes.data.data.folders
                : Array.isArray(foldersRes?.data?.data) ? foldersRes.data.data : [];
            setFolders(rawFolders);

            const docsList = (Array.isArray(docsRes?.data?.data?.documents)
                ? docsRes.data.data.documents
                : Array.isArray(docsRes?.data?.data) ? docsRes.data.data : []
            ).map((d) => inferExtAndType(d, 'cloud'));

            const mediaList = (Array.isArray(mediaRes?.data?.data?.files)
                ? mediaRes.data.data.files
                : []
            ).map((d) => inferExtAndType(d, 'cloud'));

            const officeList = (Array.isArray(officeRes?.data?.data)
                ? officeRes.data.data
                : []
            ).map((d) => inferExtAndType(d, 'office'));

            // Deduplicate by id while preserving richer office/cloud metadata
            const mergedMap = new Map();
            [...docsList, ...mediaList, ...officeList].forEach((item) => {
                if (!item?.id) return;
                if (!mergedMap.has(item.id) || item.source === 'office') {
                    mergedMap.set(item.id, item);
                }
            });
            setFiles(Array.from(mergedMap.values()));
        } catch (err) {
            console.error('[UniversalFileBrowser] Load error:', err);
        } finally {
            setLoading(false);
        }
    }, [isOpen, location, activeFolderId, searchQuery]);

    useEffect(() => {
        if (!isOpen) return;
        const timer = setTimeout(() => {
            loadDirectory();
        }, searchQuery ? 180 : 0);
        return () => clearTimeout(timer);
    }, [isOpen, loadDirectory, searchQuery]);

    const visibleFiles = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const allowedExts = APP_EXTENSION_MAP[appType] || null;
        return files
            .filter((f) => {
                if (q && !f.name.toLowerCase().includes(q) && !String(f.folderName || '').toLowerCase().includes(q)) {
                    return false;
                }
                const ext = f.fileType;
                if (onlySupported && allowedExts && !allowedExts.has(ext) && !allowedExts.has(f.docType)) {
                    return false;
                }
                if (location === 'office' && f.source !== 'office') return false;
                if (location === 'excel' && !['xlsx', 'xls', 'csv', 'excel'].includes(ext)) return false;
                if (location === 'word' && !['docx', 'doc', 'txt', 'word'].includes(ext)) return false;
                if (location === 'presentation' && !['pptx', 'ppt', 'presentation'].includes(ext)) return false;
                if (location === 'pdf' && ext !== 'pdf') return false;
                if (location === 'image' && !['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext)) return false;
                return true;
            })
            .sort((a, b) => {
                if (sortBy === 'name') return a.name.localeCompare(b.name);
                if (sortBy === 'size') return (b.fileSize || 0) - (a.fileSize || 0);
                return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();
            });
    }, [files, searchQuery, onlySupported, appType, location, sortBy]);

    if (!isOpen) return null;

    const handleToggleItem = (item) => {
        if (!isMulti) {
            const next = new Map();
            next.set(item.id, item);
            setSelectedMap(next);
            return;
        }
        setSelectedMap((prev) => {
            const next = new Map(prev);
            if (next.has(item.id)) next.delete(item.id);
            else next.set(item.id, item);
            return next;
        });
    };

    const handlePrimaryConfirm = (explicitItem = null) => {
        const list = explicitItem ? [explicitItem] : Array.from(selectedMap.values());
        if (list.length === 0) return;
        if (mode === 'link' || isMulti) {
            onConfirmLinks?.(list);
            onClose?.();
        } else {
            onSelectFile?.(list[0]);
            onClose?.();
        }
    };

    const existingSet = new Set(selectedIds || []);

    return (
        <div
            className="fixed inset-0 z-[10050] flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-4"
            onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
        >
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-4xl h-[min(88dvh,680px)] flex flex-col overflow-hidden text-xs">
                {/* Top OS-Style Titlebar */}
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/60 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center shrink-0">
                            <HardDrive className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                {title || (mode === 'link' ? 'Link Office / Cloud Files' : 'Browse Office & Cloud Files')}
                            </h3>
                            <p className="text-[11px] text-slate-500 truncate">
                                {mode === 'link'
                                    ? 'Browse folders, search & select files to link without duplicating storage'
                                    : 'OS-style Explorer across Office Cloud & CloudVault folders'}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-2 min-w-[36px] min-h-[36px] rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 flex items-center justify-center"
                        aria-label="Close file browser"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Explorer Toolbar: Breadcrumbs + Search + Supported Toggle + View Switch */}
                <div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 shrink-0">
                    <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto no-scrollbar">
                        {folderPath.length > 0 && (
                            <button
                                type="button"
                                onClick={() => setFolderPath((p) => p.slice(0, -1))}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                                title="Up one folder"
                            >
                                <ArrowLeft className="w-3.5 h-3.5" />
                            </button>
                        )}
                        <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-[11px] font-medium min-w-0">
                            <button
                                type="button"
                                onClick={() => setFolderPath([])}
                                className="hover:text-indigo-500 font-semibold shrink-0"
                            >
                                Cloud Root
                            </button>
                            {folderPath.map((seg, idx) => (
                                <React.Fragment key={seg.id}>
                                    <ChevronRight className="w-3 h-3 opacity-50 shrink-0" />
                                    <button
                                        type="button"
                                        onClick={() => setFolderPath((p) => p.slice(0, idx + 1))}
                                        className="hover:text-indigo-500 truncate max-w-[140px]"
                                    >
                                        {seg.name}
                                    </button>
                                </React.Fragment>
                            ))}
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 w-full sm:w-auto">
                        <div className="relative flex-1 sm:w-56">
                            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search files or folders..."
                                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 outline-none focus:ring-1 focus:ring-indigo-500"
                            />
                        </div>

                        {mode === 'open' && appType !== 'all' && (
                            <button
                                type="button"
                                onClick={() => setOnlySupported((v) => !v)}
                                className={`px-2.5 py-1.5 rounded-lg border font-semibold whitespace-nowrap transition ${
                                    onlySupported
                                        ? 'bg-indigo-600 text-white border-indigo-500'
                                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                            >
                                {onlySupported ? `${appType.toUpperCase()} Only` : 'All Formats'}
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={() => setSortBy((s) => (s === 'date' ? 'name' : s === 'name' ? 'size' : 'date'))}
                            title={`Sorted by ${sortBy}`}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 text-[11px]"
                        >
                            <ArrowUpDown className="w-3.5 h-3.5" />
                            <span className="hidden md:inline capitalize">{sortBy}</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setViewStyle((v) => (v === 'list' ? 'grid' : 'list'))}
                            title="Toggle Grid / List view"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                            {viewStyle === 'list' ? <LayoutGrid className="w-3.5 h-3.5" /> : <List className="w-3.5 h-3.5" />}
                        </button>
                    </div>
                </div>

                {/* Explorer Body: Locations Sidebar + Directory Grid/List */}
                <div className="flex-1 min-h-0 flex flex-col sm:flex-row">
                    {/* Sidebar Locations */}
                    <div className="sm:w-44 border-b sm:border-b-0 sm:border-r border-slate-200 dark:border-slate-800 p-2 flex sm:flex-col gap-1 overflow-x-auto sm:overflow-y-auto shrink-0 bg-slate-50/70 dark:bg-slate-950/40">
                        {[
                            { id: 'all', label: 'All Cloud Files', icon: <HardDrive className="w-3.5 h-3.5 text-indigo-500" /> },
                            { id: 'office', label: 'Office Cloud', icon: <Cloud className="w-3.5 h-3.5 text-sky-500" /> },
                            { id: 'pdf', label: 'PDF Documents', icon: <File className="w-3.5 h-3.5 text-rose-500" /> },
                            { id: 'excel', label: 'Spreadsheets', icon: <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" /> },
                            { id: 'word', label: 'Word Docs', icon: <FileText className="w-3.5 h-3.5 text-blue-500" /> },
                            { id: 'presentation', label: 'Slides', icon: <Presentation className="w-3.5 h-3.5 text-amber-500" /> },
                            { id: 'image', label: 'Images', icon: <ImageIcon className="w-3.5 h-3.5 text-purple-500" /> }
                        ].map((loc) => (
                            <button
                                key={loc.id}
                                type="button"
                                onClick={() => {
                                    setLocation(loc.id);
                                    if (loc.id !== 'all') setFolderPath([]);
                                }}
                                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-left font-medium whitespace-nowrap transition min-h-[36px] ${
                                    location === loc.id
                                        ? 'bg-indigo-600 text-white shadow-xs'
                                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                                }`}
                            >
                                {loc.icon}
                                <span className="truncate">{loc.label}</span>
                            </button>
                        ))}
                    </div>

                    {/* Directory Contents */}
                    <div className="flex-1 min-h-0 overflow-y-auto p-3 overscroll-contain">
                        {loading ? (
                            <div className="h-48 flex flex-col items-center justify-center gap-2 text-slate-400">
                                <RefreshCw className="w-5 h-5 animate-spin text-indigo-500" />
                                <span>Loading files and folders...</span>
                            </div>
                        ) : folders.length === 0 && visibleFiles.length === 0 ? (
                            <div className="h-48 flex flex-col items-center justify-center gap-2 text-slate-400">
                                <FolderOpen className="w-9 h-9 opacity-35" />
                                <span>No matching files or folders here.</span>
                            </div>
                        ) : viewStyle === 'grid' ? (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                                {folders.map((fld) => (
                                    <button
                                        key={`fld-${fld.id}`}
                                        type="button"
                                        onClick={() => setFolderPath((p) => [...p, { id: fld.id, name: fld.name }])}
                                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-indigo-400 text-left flex flex-col gap-2 transition min-h-[76px]"
                                    >
                                        <Folder className="w-6 h-6 text-amber-500 fill-amber-100 dark:fill-amber-950" />
                                        <span className="font-semibold text-slate-800 dark:text-slate-100 truncate w-full">{fld.name}</span>
                                    </button>
                                ))}
                                {visibleFiles.map((f) => {
                                    const isSel = selectedMap.has(f.id);
                                    const alreadyLinked = existingSet.has(f.id);
                                    return (
                                        <button
                                            key={`${f.source}-${f.id}`}
                                            type="button"
                                            onClick={() => handleToggleItem(f)}
                                            onDoubleClick={() => handlePrimaryConfirm(f)}
                                            className={`p-3 rounded-xl border text-left flex flex-col justify-between gap-2 transition min-h-[84px] ${
                                                isSel
                                                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 ring-1 ring-indigo-500'
                                                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 hover:border-indigo-400'
                                            }`}
                                        >
                                            <div className="flex items-start justify-between gap-2 w-full">
                                                {getFileVisualIcon(f.fileType, 'w-6 h-6')}
                                                {(isSel || alreadyLinked) && (
                                                    <span className="w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0">
                                                        <Check className="w-2.5 h-2.5" />
                                                    </span>
                                                )}
                                            </div>
                                            <div className="w-full min-w-0">
                                                <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">{f.name}</div>
                                                <div className="text-[10px] text-slate-400 truncate uppercase">{f.fileType}</div>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="space-y-1">
                                {folders.map((fld) => (
                                    <button
                                        key={`fld-${fld.id}`}
                                        type="button"
                                        onClick={() => setFolderPath((p) => [...p, { id: fld.id, name: fld.name }])}
                                        className="w-full px-3 py-2 rounded-xl border border-transparent hover:border-slate-200 dark:hover:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 flex items-center justify-between gap-3 text-left transition min-h-[42px]"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                            <Folder className="w-4 h-4 text-amber-500 fill-amber-100 dark:fill-amber-950 shrink-0" />
                                            <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">{fld.name}</span>
                                        </div>
                                        <span className="text-[10px] text-slate-400 shrink-0">Folder</span>
                                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                    </button>
                                ))}

                                {visibleFiles.map((f) => {
                                    const isSel = selectedMap.has(f.id);
                                    const alreadyLinked = existingSet.has(f.id);
                                    return (
                                        <div
                                            key={`${f.source}-${f.id}`}
                                            onClick={() => handleToggleItem(f)}
                                            onDoubleClick={() => handlePrimaryConfirm(f)}
                                            role="button"
                                            tabIndex={0}
                                            className={`w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition min-h-[44px] ${
                                                isSel
                                                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40'
                                                    : 'border-slate-200/70 dark:border-slate-800/80 hover:border-indigo-400 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                                {getFileVisualIcon(f.fileType, 'w-4 h-4')}
                                                <div className="min-w-0 flex-1">
                                                    <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">{f.name}</div>
                                                    <div className="text-[10px] text-slate-400 flex items-center gap-1.5 truncate">
                                                        <span>{f.folderName}</span>
                                                        {f.fileSize > 0 && <span>• {(f.fileSize / 1024).toFixed(1)} KB</span>}
                                                        {f.updatedAt && <span>• {formatDate(f.updatedAt)}</span>}
                                                    </div>
                                                </div>
                                            </div>
                                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono uppercase text-slate-500 shrink-0">
                                                {f.fileType}
                                            </span>
                                            {(isSel || alreadyLinked) && (
                                                <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0">
                                                    <Check className="w-3 h-3" />
                                                </span>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                {/* Bottom Action Footer */}
                <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-3 shrink-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
                    <span className="text-[11px] text-slate-500 truncate">
                        {selectedMap.size > 0
                            ? `${selectedMap.size} selected (${Array.from(selectedMap.values()).map((x) => x.name).join(', ')})`
                            : `${folders.length} folder(s) • ${visibleFiles.length} file(s)`}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[38px]"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={selectedMap.size === 0}
                            onClick={() => handlePrimaryConfirm()}
                            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-semibold flex items-center gap-1.5 min-h-[38px] shadow-sm"
                        >
                            {mode === 'link' ? (
                                <>
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    Link Selected ({selectedMap.size})
                                </>
                            ) : (
                                <>Open Selected</>
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
