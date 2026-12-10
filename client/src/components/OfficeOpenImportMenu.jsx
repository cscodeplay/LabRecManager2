'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
    FolderOpen, Upload, HardDrive, FileText, FileSpreadsheet, Presentation,
    File, Image as ImageIcon, Music, Video, RefreshCw, X, Search, Check,
    ExternalLink, Clock, Sparkles, ChevronDown, ChevronRight
} from 'lucide-react';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/dateUtils';
import OfficeCloudFileBrowserModal from '@/components/OfficeCloudFileBrowserModal';

export default function OfficeOpenImportMenu({
    currentApp = 'pdf', // 'pdf' | 'word' | 'excel' | 'presentation' | 'media' | 'converter'
    accept = '.pdf,application/pdf',
    onFileSelected,
    onOpenOfficeDoc,
    className = '',
    iconOnly = false,
    align = 'left'
}) {
    const router = useRouter();
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [modalOpen, setModalOpen] = useState(false);
    const [mediaFiles, setMediaFiles] = useState([]);
    const [loadingFiles, setLoadingFiles] = useState(false);
    const [filterCategory, setFilterCategory] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const fileInputRef = useRef(null);
    const menuRef = useRef(null);

    // Close dropdown on outside click
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (menuRef.current && !menuRef.current.contains(e.target)) {
                setDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const fetchMediaFiles = async () => {
        try {
            setLoadingFiles(true);
            const res = await api.get('/office/documents/media-files');
            if (res.data?.success && res.data.data?.files) {
                setMediaFiles(res.data.data.files);
            }
        } catch (err) {
            console.error('Failed to fetch office media files:', err);
            toast.error('Could not load Office Media Files');
        } finally {
            setLoadingFiles(false);
        }
    };

    const handleOpenModal = () => {
        setDropdownOpen(false);
        setModalOpen(true);
        fetchMediaFiles();
    };

    const handleNativeFileChange = (e) => {
        const file = e.target.files?.[0];
        if (file) {
            if (onFileSelected) {
                onFileSelected(file);
            }
            toast.success(`Selected "${file.name}"`);
        }
        e.target.value = '';
        setDropdownOpen(false);
    };

    const handleSelectMediaFile = (fileItem) => {
        if (onOpenOfficeDoc) {
            onOpenOfficeDoc(fileItem);
            setModalOpen(false);
            return;
        }

        // Default navigation based on file type
        const ext = String(fileItem.fileType || '').toLowerCase();
        if (ext === 'pdf') {
            router.push(`/documents/pdf-studio?fileUrl=${encodeURIComponent(fileItem.url)}&title=${encodeURIComponent(fileItem.name)}`);
        } else if (['doc', 'docx'].includes(ext)) {
            router.push(`/documents/word-editor?docId=${fileItem.id}`);
        } else if (['xls', 'xlsx', 'csv'].includes(ext)) {
            router.push(`/documents/excel-editor?docId=${fileItem.id}`);
        } else if (['ppt', 'pptx'].includes(ext)) {
            router.push(`/documents/slides-editor?docId=${fileItem.id}`);
        } else {
            window.open(fileItem.url, '_blank');
        }
        setModalOpen(false);
    };

    // Filtered files
    const filteredFiles = mediaFiles.filter((f) => {
        const ext = String(f.fileType || '').toLowerCase();
        const matchesSearch = f.name?.toLowerCase().includes(searchQuery.toLowerCase());
        if (!matchesSearch) return false;

        if (filterCategory === 'all') return true;
        if (filterCategory === 'pdf') return ext === 'pdf';
        if (filterCategory === 'word') return ['doc', 'docx'].includes(ext);
        if (filterCategory === 'excel') return ['xls', 'xlsx', 'csv'].includes(ext);
        if (filterCategory === 'presentation') return ['ppt', 'pptx'].includes(ext);
        if (filterCategory === 'image') return ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext);
        if (filterCategory === 'audio') return ['mp3', 'wav', 'm4a', 'ogg'].includes(ext);
        if (filterCategory === 'video') return ['mp4', 'webm'].includes(ext);
        return true;
    });

    const getFileIcon = (fileType) => {
        const ext = String(fileType || '').toLowerCase();
        if (ext === 'pdf') return <File className="w-4 h-4 text-rose-500" />;
        if (['doc', 'docx'].includes(ext)) return <FileText className="w-4 h-4 text-blue-500" />;
        if (['xls', 'xlsx', 'csv'].includes(ext)) return <FileSpreadsheet className="w-4 h-4 text-emerald-500" />;
        if (['ppt', 'pptx'].includes(ext)) return <Presentation className="w-4 h-4 text-amber-500" />;
        if (['png', 'jpg', 'jpeg'].includes(ext)) return <ImageIcon className="w-4 h-4 text-purple-500" />;
        if (['mp3', 'wav', 'm4a'].includes(ext)) return <Music className="w-4 h-4 text-sky-500" />;
        if (['mp4', 'webm'].includes(ext)) return <Video className="w-4 h-4 text-indigo-500" />;
        return <File className="w-4 h-4 text-slate-400" />;
    };

    return (
        <div className={`relative inline-block ${className}`} ref={menuRef}>
            {/* Native Hidden File Input */}
            <input
                ref={fileInputRef}
                type="file"
                accept={accept}
                onChange={handleNativeFileChange}
                className="hidden"
            />

            {/* Menu Trigger Button */}
            <button
                type="button"
                onClick={() => setDropdownOpen(!dropdownOpen)}
                className={`h-8 ${iconOnly ? 'w-8 px-0 justify-center' : 'px-2.5'} rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium text-xs flex items-center gap-1.5 shadow-xs transition-colors`}
                title="Open or Import Documents"
                aria-label="Open or Import Documents"
            >
                <FolderOpen className="w-3.5 h-3.5 text-rose-500" />
                {!iconOnly && (
                    <>
                        <span>Open / Import</span>
                        <ChevronDown className="w-3 h-3 text-slate-400" />
                    </>
                )}
            </button>

            {/* Dropdown Popover */}
            {dropdownOpen && (
                <div className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} top-full mt-1.5 w-64 bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150`}>
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2.5 py-1">
                        Open & Import Files
                    </div>

                    {/* Option 1: Open from Office Media Files */}
                    <button
                        type="button"
                        onClick={handleOpenModal}
                        className="w-full px-2.5 py-2 text-left rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 transition-colors text-xs text-slate-800 dark:text-slate-200"
                    >
                        <div className="w-7 h-7 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center shrink-0">
                            <FolderOpen className="w-4 h-4" />
                        </div>
                        <div>
                            <div className="font-semibold">Office Media Files</div>
                            <div className="text-[10px] text-slate-500">Access saved Office Suite documents</div>
                        </div>
                    </button>

                    {/* Option 2: Open from Device */}
                    <button
                        type="button"
                        onClick={() => {
                            setDropdownOpen(false);
                            fileInputRef.current?.click();
                        }}
                        className="w-full px-2.5 py-2 text-left rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 transition-colors text-xs text-slate-800 dark:text-slate-200"
                    >
                        <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 flex items-center justify-center shrink-0">
                            <Upload className="w-4 h-4" />
                        </div>
                        <div>
                            <div className="font-semibold">Open from Device</div>
                            <div className="text-[10px] text-slate-500">Upload local files from computer</div>
                        </div>
                    </button>

                    {/* Option 3: Import from Google Drive / CloudVault */}
                    <button
                        type="button"
                        onClick={() => {
                            setDropdownOpen(false);
                            router.push('/documents?tab=drive');
                        }}
                        className="w-full px-2.5 py-2 text-left rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 transition-colors text-xs text-slate-800 dark:text-slate-200"
                    >
                        <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center shrink-0">
                            <HardDrive className="w-4 h-4" />
                        </div>
                        <div>
                            <div className="font-semibold">Google Drive / CloudVault</div>
                            <div className="text-[10px] text-slate-500">Import connected cloud documents</div>
                        </div>
                    </button>
                </div>
            )}

            {/* Universal OS-Style Cloud & Office File Browser */}
            <OfficeCloudFileBrowserModal
                isOpen={modalOpen}
                onClose={() => setModalOpen(false)}
                mode="open"
                appType={currentApp}
                title="Open from Office & Cloud Files"
                onSelectFile={handleSelectMediaFile}
            />
        </div>
    );
}
