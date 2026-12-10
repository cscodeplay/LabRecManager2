'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FileText, Upload, Search, Eye, Edit2, Trash2, X, Share2, Download, File, QrCode, ExternalLink, Clock, User, Copy, Check, CheckCheck, Grid3X3, List, Calendar, Users, UsersRound, Inbox, GraduationCap, ChevronUp, ChevronDown, RotateCcw, Trash, HardDrive, HardDriveUpload, Folder, FolderPlus, ChevronRight, FolderInput, CornerUpLeft, Clipboard, ClipboardCopy, Scissors, Wand2, Plus, BarChart2, Maximize, Minimize, ArchiveRestore, Archive, Bot, Film, Video, Play, RefreshCw, Pencil, Grid, ArrowUpDown, Sparkles, Presentation, Layers, Cloud, Info, ShoppingCart } from 'lucide-react';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { useAuthStore } from '@/lib/store';
import { documentsAPI, classesAPI, storageAPI, foldersAPI } from '@/lib/api';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import ConfirmDialog, { useConfirm } from '@/components/ConfirmDialog';
import { formatDate, formatDateTime } from '@/lib/dateUtils';
import FileViewer from '@/components/FileViewer';
import PdfViewer from '@/components/PdfViewer';
import HtmlPreview from '@/components/HtmlPreview';
import GoogleDriveBrowser from '@/components/GoogleDriveBrowser';
import MediaPreviewModal from '@/components/MediaPreviewModal';
import MoveCopyToDriveModal from '@/components/MoveCopyToDriveModal';
import RecordingShareModal from '@/components/RecordingShareModal';
import QRCode from 'qrcode';
import OfficeThemeToggle from '@/components/OfficeThemeToggle';
import {
    FluentWordDocIcon,
    FluentExcelDocIcon,
    FluentPdfDocIcon,
    FluentSlidesDocIcon
} from '@/components/FluentAppIcons';

const CATEGORIES = [
    { value: '', label: 'All Categories' },
    { value: 'manual', label: 'Manuals' },
    { value: 'agreement', label: 'Agreements' },
    { value: 'report', label: 'Reports' },
    { value: 'policy', label: 'Policies' },
    { value: 'audio', label: 'Audio & Lectures' },
    { value: 'other', label: 'Other' }
];

const FILE_ICONS = {
    pdf: '📄',
    doc: '📝',
    docx: '📝',
    xls: '📊',
    xlsx: '📊',
    csv: '📊',
    txt: '📝',
    jpg: '🖼️',
    jpeg: '🖼️',
    png: '🖼️',
    gif: '🖼️',
    webp: '🖼️',
    mp3: '🎵',
    wav: '🎵',
    m4a: '🎵',
    ogg: '🎵',
    aac: '🎵',
    audio: '🎵',
    file: '📁'
};

const getFolderIcon = (name, size = 'lg') => {
    const dim = size === 'lg' ? 40 : 24;
    const sizeCls = size === 'lg' ? 'w-10 h-10' : 'w-6 h-6';
    let iconElement;
    switch (name) {
        case 'Office Media Files':
            iconElement = <Cloud style={{ width: dim, height: dim }} className={`${sizeCls} text-rose-500 fill-rose-100 shrink-0`} />;
            break;
        case 'Word Documents':
            iconElement = <FluentWordDocIcon size={dim} className={`${sizeCls} shrink-0`} />;
            break;
        case 'Excel Spreadsheets':
            iconElement = <FluentExcelDocIcon size={dim} className={`${sizeCls} shrink-0`} />;
            break;
        case 'Presentations (Slides)':
            iconElement = <FluentSlidesDocIcon size={dim} className={`${sizeCls} shrink-0`} />;
            break;
        case 'PDF Documents':
            iconElement = <FluentPdfDocIcon size={dim} className={`${sizeCls} shrink-0`} />;
            break;
        case 'Procurement Files':
        case 'Procurement Dockets':
            iconElement = <ShoppingCart style={{ width: dim, height: dim }} className={`${sizeCls} text-emerald-600 fill-emerald-100 shrink-0`} />;
            break;
        case 'Images':
            iconElement = <Sparkles style={{ width: dim, height: dim }} className={`${sizeCls} text-purple-500 fill-purple-100 shrink-0`} />;
            break;
        case 'Audio':
            iconElement = <Film style={{ width: dim, height: dim }} className={`${sizeCls} text-pink-500 fill-pink-100 shrink-0`} />;
            break;
        case 'Video':
            iconElement = <Video style={{ width: dim, height: dim }} className={`${sizeCls} text-indigo-500 fill-indigo-100 shrink-0`} />;
            break;
        case 'Whiteboard Recordings':
        case 'Recordings':
            iconElement = <Film style={{ width: dim, height: dim }} className={`${sizeCls} text-indigo-500 fill-indigo-100 shrink-0`} />;
            break;
        default:
            iconElement = <Folder style={{ width: dim, height: dim }} className={`${sizeCls} text-yellow-400 fill-yellow-100 shrink-0`} />;
            break;
    }
    return (
        <div
            style={{ width: `${dim}px`, height: `${dim}px`, minWidth: `${dim}px`, minHeight: `${dim}px` }}
            className={`${sizeCls} shrink-0 flex items-center justify-center`}
        >
            {iconElement}
        </div>
    );
};

const openDocumentInApp = (doc, router) => {
    if (!doc) return;
    const type = (doc.fileType || doc.fileName?.split('.').pop() || doc.name?.split('.').pop() || '').toLowerCase();
    const docId = doc.id;
    const fileUrl = doc.url || '';
    const title = doc.name || doc.fileName || 'Document';
    const qs = new URLSearchParams({
        ...(docId ? { docId, id: docId } : {}),
        ...(fileUrl ? { fileUrl } : {}),
        title
    }).toString();

    const isCode = doc.category === 'code' ||
        ['py', 'sql'].includes(type) ||
        doc.fileName?.endsWith('.py') ||
        doc.fileName?.endsWith('.sql') ||
        doc.name?.endsWith('.py') ||
        doc.name?.endsWith('.sql');

    if (isCode) {
        router.push(`/practice-ide?${qs}`);
    } else if (type === 'pdf') {
        router.push(`/documents/pdf-studio?${qs}`);
    } else if (['docx', 'doc', 'txt', 'rtf', 'odt'].includes(type)) {
        router.push(`/documents/word-editor?${qs}`);
    } else if (['xlsx', 'xls', 'csv', 'ods', 'sheet'].includes(type)) {
        router.push(`/documents/excel-editor?${qs}`);
    } else if (['pptx', 'ppt', 'odp'].includes(type)) {
        router.push(`/documents/slides-editor?${qs}`);
    } else if (['mp4', 'mov', 'webm', 'mkv', 'avi', 'mp3', 'wav', 'aac', 'ogg', 'm4a', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(type)) {
        router.push(`/documents/media-studio?${qs}`);
    } else {
        router.push(`/documents/converter?${qs}`);
    }
};

const getCleanDocDescription = (desc) => {
    if (!desc) return '';
    if (typeof desc === 'string' && desc.startsWith('{') && (desc.includes('"summary"') || desc.includes('"problemTitle"'))) {
        try {
            const parsed = JSON.parse(desc);
            return parsed.summary || parsed.problemTitle || '';
        } catch (_) {}
    }
    return desc;
};

export default function DocumentsPage() {
    const router = useRouter();
    const confirm = useConfirm();
    const { user, isAuthenticated, _hasHydrated } = useAuthStore();

    const [documents, setDocuments] = useState([]);
    const [sharedDocuments, setSharedDocuments] = useState([]);
    const [trashDocuments, setTrashDocuments] = useState([]);
    const [folders, setFolders] = useState([]);
    const [currentFolder, setCurrentFolder] = useState(null); // null = root
    const [folderBreadcrumbs, setFolderBreadcrumbs] = useState([]);
    const [storageInfo, setStorageInfo] = useState(null);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [viewMode, setViewMode] = useState('list'); // 'grid' or 'list' - default to list
    const [activeTab, setActiveTab] = useState('my'); // 'my', 'shared', 'trash', 'drive', or 'recordings'
    const searchParams = useSearchParams();

    // Whiteboard Recordings State (merged into Documents page)
    const [recordings, setRecordings] = useState([]);
    const [recordingsLoading, setRecordingsLoading] = useState(false);
    const [recordingsSearch, setRecordingsSearch] = useState('');
    const [recordingsViewMode, setRecordingsViewMode] = useState('list');
    const [previewRecording, setPreviewRecording] = useState(null);
    const [recordingShareModalOpen, setRecordingShareModalOpen] = useState(false);
    const [selectedRecordingId, setSelectedRecordingId] = useState(null);
    const [copiedRecordingId, setCopiedRecordingId] = useState(null);
    const [deleteRecordingConfirm, setDeleteRecordingConfirm] = useState(null);
    const [selectedRecordings, setSelectedRecordings] = useState(new Set());
    const [recordingsSortField, setRecordingsSortField] = useState('createdAt'); // 'title' | 'duration' | 'createdAt' | 'fileSize' | 'isPublic'
    const [recordingsSortDirection, setRecordingsSortDirection] = useState('desc'); // 'asc' | 'desc'
    const [editingRecording, setEditingRecording] = useState(null);
    const [editRecordingTitle, setEditRecordingTitle] = useState('');
    const [editRecordingDescription, setEditRecordingDescription] = useState('');
    const [editRecordingIsPublic, setEditRecordingIsPublic] = useState(false);
    const [editRecordingSaving, setEditRecordingSaving] = useState(false);

    // Sync active tab with URL query parameter ?tab=recordings
    useEffect(() => {
        if (!searchParams) return;
        const tab = searchParams.get('tab');
        if (['recordings', 'drive', 'trash', 'shared', 'my'].includes(tab)) {
            setActiveTab(tab);
        }
    }, [searchParams]);

    const [sortField, setSortField] = useState('createdAt'); // 'name', 'fileType', 'fileSize', 'createdAt'
    const [sortDirection, setSortDirection] = useState('desc'); // 'asc' or 'desc'
    const [expandedMobileDocId, setExpandedMobileDocId] = useState(null); // Tracks open action tray on mobile

    // Upload modal state
    const [showUpload, setShowUpload] = useState(false);
    const [uploadFile, setUploadFile] = useState(null);
    const [uploadFiles, setUploadFiles] = useState([]); // For folder upload (multiple files)
    const [uploadMode, setUploadMode] = useState('file'); // 'file' or 'folder'
    const [uploadData, setUploadData] = useState({ name: '', description: '', category: '', isPublic: false });
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploadStartTime, setUploadStartTime] = useState(null);
    const [uploadCurrentFile, setUploadCurrentFile] = useState('');

    // Create Folder modal
    const [showCreateFolder, setShowCreateFolder] = useState(false);
    const [newFolderName, setNewFolderName] = useState('');

    // Move Document modal
    const [moveDialog, setMoveDialog] = useState({ open: false, doc: null, folder: null });
    const [moveCurrentFolder, setMoveCurrentFolder] = useState(null); // navigation inside modal
    const [moveFolders, setMoveFolders] = useState([]); // list of folders in modal

    // View/Preview modal
    const [viewingDoc, setViewingDoc] = useState(null);

    // Edit modal
    const [editingDoc, setEditingDoc] = useState(null);
    const [editData, setEditData] = useState({ name: '', description: '', category: '', isPublic: false });
    const [editFile, setEditFile] = useState(null); // New file for replacing document

    // Share info popup for list view
    const [shareInfoModal, setShareInfoModal] = useState(null); // { doc, anchorEl }

    // Share modal - advanced
    const [sharingDoc, setSharingDoc] = useState(null);
    const [sharingFolder, setSharingFolder] = useState(null); // For folder sharing
    const [qrCodeUrl, setQrCodeUrl] = useState('');
    const [copied, setCopied] = useState(false);
    const [shareMode, setShareMode] = useState('link'); // 'link' or 'target'
    const [shareTargetType, setShareTargetType] = useState(''); // 'class', 'group', 'instructor', 'student'
    const [shareTargets, setShareTargets] = useState([]);
    const [shareMessage, setShareMessage] = useState('');
    const [shareExpiresAt, setShareExpiresAt] = useState('');
    const [sharePermission, setSharePermission] = useState('download');
    const [trashSearch, setTrashSearch] = useState('');
    const [isPreviewFullscreen, setIsPreviewFullscreen] = useState(false);
    const [availableClasses, setAvailableClasses] = useState([]);
    const [availableGroups, setAvailableGroups] = useState([]);
    const [availableInstructors, setAvailableInstructors] = useState([]);
    const [availableStudents, setAvailableStudents] = useState([]);
    const [sharingLoading, setSharingLoading] = useState(false);

    // Delete dialog
    const [deleteDialog, setDeleteDialog] = useState({ open: false, doc: null });

    // Bulk Actions & Clipboard
    const [selectedDocs, setSelectedDocs] = useState(new Set());
    const [selectedFolders, setSelectedFolders] = useState(new Set());
    const [clipboard, setClipboard] = useState(null); // { mode: 'copy' | 'cut', documents: [], folders: [] }

    // Google Drive Transfer Modal
    const [showMoveToDriveModal, setShowMoveToDriveModal] = useState(false);
    const [docsForDriveTransfer, setDocsForDriveTransfer] = useState([]);

    const handleOpenBulkTransferToDrive = () => {
        const docs = documents.filter(d => selectedDocs.has(d.id));
        if (docs.length === 0) {
            toast.error('Please select at least one document to transfer');
            return;
        }
        setDocsForDriveTransfer(docs);
        setShowMoveToDriveModal(true);
    };

    const handleOpenSingleTransferToDrive = (doc) => {
        setDocsForDriveTransfer([doc]);
        setShowMoveToDriveModal(true);
    };

    // Folder Preview Modal
    const [folderPreview, setFolderPreview] = useState(null); // { folder, documents: [], subfolders: [] }

    // AI Extraction Modal
    const [aiExtracting, setAiExtracting] = useState(false);
    const [aiExtractDoc, setAiExtractDoc] = useState(null);
    const [aiExtractData, setAiExtractData] = useState(null);
    const [aiEngine, setAiEngine] = useState('gemini');

    // Analytics
    const [analyticsDoc, setAnalyticsDoc] = useState(null);
    const [analyticsData, setAnalyticsData] = useState(null);
    const [analyticsLoading, setAnalyticsLoading] = useState(false);

    useEffect(() => {
        if (!_hasHydrated) return;
        if (!isAuthenticated) { router.push('/login'); return; }
        loadDocuments();
        loadSharedDocuments();
        loadTrash();
        loadShareOptions();
    }, [_hasHydrated, isAuthenticated]);

    useEffect(() => {
        const handleRefresh = () => {
            loadDocuments();
            loadSharedDocuments();
            loadFolders();
            loadStorageInfo();
        };
        const handleFolderCreated = () => {
            loadFolders();
        };
        window.addEventListener('documents:refresh', handleRefresh);
        window.addEventListener('drive-import-completed', handleRefresh);
        window.addEventListener('drive-local-folder-created', handleFolderCreated);
        return () => {
            window.removeEventListener('documents:refresh', handleRefresh);
            window.removeEventListener('drive-import-completed', handleRefresh);
            window.removeEventListener('drive-local-folder-created', handleFolderCreated);
        };
    }, []);

    const loadDocuments = async () => {
        try {
            setLoading(true);
            setLoading(true);
            const params = {};
            if (searchQuery) params.search = searchQuery;
            if (categoryFilter) params.category = categoryFilter;
            // Only filter by folder if we are in 'my' documents tab and not searching globally
            // (If searching, we might want to search all folders? For now, let's stick to current folder behavior or all if implemented server side)
            // But typical behavior is search current folder or all. Let's assume current folder for now.
            if (activeTab === 'my') {
                params.folderId = currentFolder ? currentFolder.id : 'root';
            }

            const res = await documentsAPI.getAll(params);
            setDocuments(res.data.data.documents || []);
        } catch (err) {
            toast.error('Failed to load documents');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (_hasHydrated && isAuthenticated) {
            if (activeTab === 'my') {
                loadDocuments();
                loadFolders();
            } else {
                loadSharedDocuments();
            }
        }
    }, [searchQuery, categoryFilter, dateFrom, dateTo, activeTab, currentFolder]);

    const loadFolders = async () => {
        try {
            // Guarantee Office Media Files and subfolders exist
            api.post('/office/documents/ensure-media-folders').catch(() => {});

            const params = {};
            if (searchQuery) {
                params.search = searchQuery;
            } else {
                params.parentId = currentFolder ? currentFolder.id : null;
            }
            const res = await foldersAPI.getAll(params);
            setFolders(res.data.data.folders || []);
        } catch (err) {
            console.error('Failed to load folders:', err);
        }
    };

    const loadRecordings = async () => {
        try {
            setRecordingsLoading(true);
            const res = await api.get('/recordings?limit=200');
            if (res.data?.success) {
                setRecordings(res.data.data || []);
            }
        } catch (err) {
            console.error('Failed to load recordings:', err);
        } finally {
            setRecordingsLoading(false);
        }
    };

    useEffect(() => {
        if (_hasHydrated && isAuthenticated) {
            loadRecordings();
        }
    }, [_hasHydrated, isAuthenticated]);

    const handleCopyRecordingLink = async (recording) => {
        try {
            const shareUrl = `${(process.env.NEXT_PUBLIC_BASE_URL || window.location.origin)}/recordings/watch/${recording.shareToken}`;
            await navigator.clipboard.writeText(shareUrl);
            setCopiedRecordingId(recording.id);
            toast.success('Share link copied!');
            setTimeout(() => setCopiedRecordingId(null), 2000);
        } catch (e) {
            toast.error('Failed to copy link');
        }
    };

    const handleOpenEditRecording = (rec) => {
        setEditingRecording(rec);
        setEditRecordingTitle(rec.title || '');
        setEditRecordingDescription(rec.description || '');
        setEditRecordingIsPublic(!!rec.isPublic);
    };

    const handleSaveRecordingEdit = async (e) => {
        e.preventDefault();
        if (!editingRecording) return;
        if (!editRecordingTitle.trim()) {
            toast.error('Recording title is required');
            return;
        }
        setEditRecordingSaving(true);
        try {
            const res = await api.patch(`/recordings/${editingRecording.id}`, {
                title: editRecordingTitle.trim(),
                description: editRecordingDescription.trim(),
                isPublic: editRecordingIsPublic
            });
            if (res.data?.success) {
                const updated = res.data.data;
                setRecordings(prev => prev.map(r => r.id === updated.id ? { ...r, ...updated } : r));
                setEditingRecording(null);
                toast.success('Recording updated successfully');
            }
        } catch (error) {
            console.error('Failed to update recording:', error);
            toast.error(error.response?.data?.error || 'Failed to update recording');
        } finally {
            setEditRecordingSaving(false);
        }
    };

    const handleDeleteRecording = async (target) => {
        try {
            if (target === 'BULK' || Array.isArray(target)) {
                const ids = Array.isArray(target) ? target : Array.from(selectedRecordings);
                if (ids.length === 0) return;
                try {
                    await api.post('/recordings/bulk-delete', { ids });
                } catch {
                    await Promise.all(ids.map(id => api.delete(`/recordings/${id}`)));
                }
                setRecordings(prev => prev.filter(r => !ids.includes(r.id)));
                setSelectedRecordings(prev => {
                    const next = new Set(prev);
                    ids.forEach(id => next.delete(id));
                    return next;
                });
                setDeleteRecordingConfirm(null);
                toast.success(`${ids.length} recording${ids.length > 1 ? 's' : ''} deleted`);
            } else {
                await api.delete(`/recordings/${target}`);
                setRecordings(prev => prev.filter(r => r.id !== target));
                setSelectedRecordings(prev => {
                    const next = new Set(prev);
                    next.delete(target);
                    return next;
                });
                setDeleteRecordingConfirm(null);
                toast.success('Recording deleted');
            }
        } catch (error) {
            console.error('Failed to delete recording:', error);
            toast.error('Failed to delete recording');
        }
    };

    const handleSortRecordings = (field) => {
        if (recordingsSortField === field) {
            setRecordingsSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
        } else {
            setRecordingsSortField(field);
            setRecordingsSortDirection('asc');
        }
    };

    const handleToggleRecordingSelect = (id, e) => {
        if (e) e.stopPropagation();
        setSelectedRecordings(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleShareRecording = async (targetsPayload) => {
        try {
            const res = await api.post(`/recordings/${selectedRecordingId}/share`, { targets: targetsPayload });
            if (res.data.success) {
                toast.success('Recording shared successfully!');
                setRecordingShareModalOpen(false);
                setSelectedRecordingId(null);
            }
        } catch (error) {
            console.error('Failed to share recording:', error);
            toast.error('Failed to share recording');
        }
    };

    const handleCreateFolder = async (e) => {
        e.preventDefault();
        if (!newFolderName.trim()) return;

        try {
            await foldersAPI.create({
                name: newFolderName,
                parentId: currentFolder ? currentFolder.id : null
            });
            toast.success('Folder created successfully');
            setNewFolderName('');
            setShowCreateFolder(false);
            loadFolders();
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to create folder');
        }
    };

    const handleFolderClick = (folder) => {
        setCurrentFolder(folder);
        // Update breadcrumbs
        if (folder) {
            // If we are navigating down, add to breadcrumbs (or rebuild if we jumped)
            // ideally we fetch breadcrumbs from server but local is faster for simple navigation
            // For now let's just use what we have, but server does provide breadcrumbs on getById
            // Let's implement full breadcrumb loading on folder click
            loadFolderDetails(folder.id);
        } else {
            setFolderBreadcrumbs([]);
        }
        setSearchQuery(''); // Clear search on navigation
        setSelectedDocs(new Set());
        setSelectedFolders(new Set());
    };

    const loadFolderDetails = async (folderId) => {
        try {
            const res = await foldersAPI.getById(folderId);
            setFolderBreadcrumbs(res.data.data.breadcrumbs || []);
        } catch (err) {
            console.error('Failed to load folder details:', err);
            // If failed, maybe revert navigation?
        }
    };

    const handleNavigateBreadcrumb = (folder) => {
        setCurrentFolder(folder);
        // When clicking a breadcrumb, we need to rebuild the breadcrumb trail up to that point
        // But since we just set currentFolder, the next render + loadFolderDetails checks might be needed or 
        // we can slice the current breadcrumbs.
        if (!folder) {
            setFolderBreadcrumbs([]);
        } else {
            const index = folderBreadcrumbs.findIndex(b => b.id === folder.id);
            if (index !== -1) {
                setFolderBreadcrumbs(folderBreadcrumbs.slice(0, index + 1));
            }
        }
    };

    const loadSharedDocuments = async () => {
        try {
            const res = await documentsAPI.getShared();
            setSharedDocuments(res.data.data.documents || []);
        } catch (err) {
            console.error('Failed to load shared documents:', err);
        }
    };

    const loadTrash = async () => {
        try {
            const res = await documentsAPI.getTrash();
            setTrashDocuments(res.data.data.documents || []);
        } catch (err) {
            console.error('Failed to load trash:', err);
        }
    };

    const [isCompressing, setIsCompressing] = useState(false);

    const handleBulkDownload = async () => {
        if (selectedDocs.size === 0) return;
        setIsCompressing(true);
        const toastId = toast.loading('Compressing files...');
        try {
            const zip = new JSZip();
            const docsToDownload = sortedDocuments
                .map(item => activeTab === 'my' ? item : activeTab === 'shared' ? item.document : item)
                .filter(d => d && selectedDocs.has(d.id));

            for (const doc of docsToDownload) {
                const response = await fetch(doc.url);
                const blob = await response.blob();
                zip.file(doc.name, blob);
            }
            
            const zipContent = await zip.generateAsync({ type: 'blob' });
            saveAs(zipContent, `documents-${Date.now()}.zip`);
            toast.success('Download complete!', { id: toastId });
            setSelectedDocs(new Set());
        } catch (err) {
            console.error(err);
            toast.error('Failed to compress and download files. Ensure CORS is allowed.', { id: toastId });
        } finally {
            setIsCompressing(false);
        }
    };

    const handleRestore = async (doc) => {
        try {
            await documentsAPI.restore(doc.id);
            toast.success('Document restored successfully');
            loadTrash();
            loadDocuments();
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to restore document');
        }
    };

    const handlePermanentDelete = async (doc) => {
        const ok = await confirm({
            title: `Permanently Delete "${doc.name}"?`,
            message: 'This document will be permanently destroyed. This action cannot be undone.',
            confirmText: 'Delete Permanently',
            cancelText: 'Cancel',
            type: 'danger',
        });
        if (!ok) return;

        try {
            await documentsAPI.permanentDelete(doc.id);
            toast.success('Document permanently deleted');
            loadTrash();
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to delete document');
        }
    };

    const loadStorage = async () => {
        try {
            const res = await storageAPI.getUsage();
            setStorageInfo(res.data.data);
        } catch (err) {
            console.error('Failed to load storage info:', err);
        }
    };

    const loadShareOptions = async () => {
        try {
            const [classRes, userRes, adminRes, principalRes, studentRes] = await Promise.allSettled([
                api.get('/classes', { params: { all: true } }),
                api.get('/users', { params: { role: 'instructor', limit: 500 } }),
                api.get('/users', { params: { role: 'admin', limit: 100 } }),
                api.get('/users', { params: { role: 'principal', limit: 20 } }),
                api.get('/users', { params: { role: 'student', limit: 1000 } })
            ]);

            const classes = (classRes.status === 'fulfilled' && classRes.value?.data?.data?.classes) || [];
            setAvailableClasses(classes);

            const allInstructors = [
                ...((userRes.status === 'fulfilled' && userRes.value?.data?.data?.users) || []),
                ...((adminRes.status === 'fulfilled' && adminRes.value?.data?.data?.users) || []),
                ...((principalRes.status === 'fulfilled' && principalRes.value?.data?.data?.users) || [])
            ];
            setAvailableInstructors(allInstructors);

            const students = (studentRes.status === 'fulfilled' && studentRes.value?.data?.data?.users) || [];
            setAvailableStudents(students);

            // Fetch groups for classes in parallel
            if (classes.length > 0) {
                const groupPromises = classes.map(cls =>
                    api.get(`/classes/${cls.id}/groups`)
                        .then(res => ({ cls, groups: res?.data?.data?.groups || [] }))
                        .catch(() => ({ cls, groups: [] }))
                );
                const groupResults = await Promise.all(groupPromises);
                const allGroups = [];
                const seenGroupIds = new Set();
                groupResults.forEach(({ cls, groups }) => {
                    groups.forEach(g => {
                        if (g && g.id && !seenGroupIds.has(g.id)) {
                            seenGroupIds.add(g.id);
                            allGroups.push({ ...g, className: cls.name || `Grade ${cls.gradeLevel}-${cls.section}` });
                        }
                    });
                });
                setAvailableGroups(allGroups);
            }
        } catch (err) {
            console.error('Failed to load share options:', err);
        }
    };

    const handleFileSelect = (e) => {
        const file = e.target.files[0];
        if (file) {
            setUploadFile(file);
            setUploadData(prev => ({ ...prev, name: file.name.replace(/\.[^.]+$/, '') }));
        }
    };

    const handleUpload = async () => {
        if (uploadMode === 'file') {
            // Single file upload
            if (!uploadFile) { toast.error('Select a file'); return; }
            if (!uploadData.name) { toast.error('Name is required'); return; }

            setUploading(true);
            setUploadProgress(0);
            setUploadStartTime(Date.now());

            try {
                const dataWithFolder = {
                    ...uploadData,
                    folderId: (currentFolder && currentFolder.id !== 'recordings') ? currentFolder.id : null
                };

                await documentsAPI.upload(uploadFile, dataWithFolder, (percent, loaded, total) => {
                    setUploadProgress(percent);
                });

                toast.success('Document uploaded!');
                setShowUpload(false);
                setUploadFile(null);
                setUploadData({ name: '', description: '', category: '', isPublic: false });
                setUploadProgress(0);
                setUploadStartTime(null);
                loadDocuments();
                loadStorage();
            } catch (err) {
                toast.error(err.response?.data?.message || 'Upload failed');
            } finally {
                setUploading(false);
                setUploadProgress(0);
                setUploadStartTime(null);
            }
        } else {
            // Folder upload - multiple files with paths
            if (uploadFiles.length === 0) { toast.error('Select a folder'); return; }

            setUploading(true);
            setUploadProgress(0);
            setUploadStartTime(Date.now());

            try {
                // Get folder name from first file's path
                const firstPath = uploadFiles[0].webkitRelativePath || uploadFiles[0].name;
                const folderName = firstPath.split('/')[0];

                // Create the root folder for this upload
                const createRes = await foldersAPI.create({
                    name: folderName,
                    parentId: currentFolder ? currentFolder.id : null
                });
                const rootFolderId = createRes.data.data.folder.id;

                // Map to track created subfolders: { 'path/to/folder': folderId }
                const createdFolders = { '': rootFolderId };

                // Upload each file
                for (let i = 0; i < uploadFiles.length; i++) {
                    const file = uploadFiles[i];
                    const relativePath = file.webkitRelativePath || file.name;
                    const pathParts = relativePath.split('/');
                    const fileName = pathParts.pop(); // File name
                    pathParts.shift(); // Remove root folder name (already created)

                    // Get or create parent folder
                    let parentFolderId = rootFolderId;
                    let currentPath = '';

                    for (const part of pathParts) {
                        currentPath = currentPath ? `${currentPath}/${part}` : part;
                        if (!createdFolders[currentPath]) {
                            // Create this subfolder
                            const subRes = await foldersAPI.create({
                                name: part,
                                parentId: parentFolderId
                            });
                            createdFolders[currentPath] = subRes.data.data.folder.id;
                        }
                        parentFolderId = createdFolders[currentPath];
                    }

                    // Upload the file to the correct folder
                    setUploadCurrentFile(fileName);
                    setUploadProgress(Math.round(((i + 1) / uploadFiles.length) * 100));

                    const fileData = {
                        name: fileName.replace(/\.[^.]+$/, ''),
                        folderId: parentFolderId,
                        category: uploadData.category || null,
                        isPublic: uploadData.isPublic
                    };

                    await documentsAPI.upload(file, fileData);
                }

                toast.success(`Uploaded ${uploadFiles.length} files!`);
                setShowUpload(false);
                setUploadFiles([]);
                setUploadMode('file');
                setUploadData({ name: '', description: '', category: '', isPublic: false });
                setUploadCurrentFile('');
                loadDocuments();
                loadFolders();
                loadStorage();
            } catch (err) {
                console.error(err);
                toast.error(err.response?.data?.message || 'Folder upload failed');
            } finally {
                setUploading(false);
                setUploadProgress(0);
                setUploadStartTime(null);
                setUploadCurrentFile('');
            }
        }
    };

    // Calculate time remaining for upload
    const getUploadTimeRemaining = () => {
        if (!uploadStartTime || uploadProgress === 0) return '';
        const elapsed = Date.now() - uploadStartTime;
        const totalEstimated = (elapsed / uploadProgress) * 100;
        const remaining = totalEstimated - elapsed;
        if (remaining < 1000) return 'Almost done...';
        if (remaining < 60000) return `${Math.ceil(remaining / 1000)}s remaining`;
        return `${Math.ceil(remaining / 60000)}m remaining`;
    };

    // Handle folder selection
    const handleFolderSelect = (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length > 0) {
            setUploadFiles(files);
            setUploadMode('folder');
        }
    };

    const handleEdit = (doc) => {
        setEditingDoc(doc);
        setEditData({ name: doc.name, description: doc.description || '', category: doc.category || '', isPublic: doc.isPublic });
        setEditFile(null); // Reset file selection
    };

    const handleSaveEdit = async () => {
        try {
            // If there's a new file, upload it first
            if (editFile) {
                const formData = new FormData();
                formData.append('file', editFile);
                formData.append('name', editData.name);
                formData.append('description', editData.description);
                formData.append('category', editData.category);
                formData.append('isPublic', editData.isPublic);

                await documentsAPI.update(editingDoc.id, formData);
                toast.success('Document replaced successfully');
            } else {
                await documentsAPI.update(editingDoc.id, editData);
                toast.success('Document updated');
            }
            setEditingDoc(null);
            setEditFile(null);
            loadDocuments();
        } catch (err) {
            toast.error('Update failed');
        }
    };

    const handleDelete = async () => {
        try {
            await documentsAPI.delete(deleteDialog.doc.id);
            toast.success('Document deleted');
            setDeleteDialog({ open: false, doc: null });
            loadDocuments();
        } catch (err) {
            toast.error('Delete failed');
        }
    };

    const handleShare = async (doc) => {
        setSharingDoc(doc);
        setSharingFolder(null);
        setShareMode('target'); // Default to target sharing mode
        setShareTargetType('');
        setShareMessage('');
        setShareExpiresAt('');
        setSharePermission('download');

        // Preload existing shares as selected targets from shareInfo
        const existingTargets = (doc.shareInfo || []).map(share => ({
            type: share.type,
            id: share.targetId // Use targetId directly from backend
        })).filter(t => t.id); // Filter out any with undefined IDs

        setShareTargets(existingTargets);

        const shareUrl = `${window.location.origin}/view-document/${doc.id}`;
        try {
            const qr = await QRCode.toDataURL(shareUrl, { width: 200 });
            setQrCodeUrl(qr);
        } catch { }
    };

    const handleMakePublic = async (isPublic) => {
        try {
            await documentsAPI.update(sharingDoc.id, { isPublic });
            setSharingDoc({ ...sharingDoc, isPublic });
            loadDocuments();
            toast.success(isPublic ? 'Document is now public' : 'Document is now private');
        } catch (err) {
            toast.error('Failed to update document privacy');
        }
    };

    // Share folder handler
    const handleShareFolder = async (folder) => {
        setSharingFolder(folder);
        setSharingDoc(null);
        setShareMode('target');
        setShareTargetType('');
        setShareMessage('');
        setShareExpiresAt('');
        setSharePermission('download');
        setQrCodeUrl('');

        // Load existing folder shares
        try {
            const sharesRes = await foldersAPI.getShares(folder.id);
            const existingShares = (sharesRes.data.data.shares || []).map(share => {
                // Determine the type and id based on which target field is populated
                if (share.targetClassId) {
                    return { type: 'class', id: share.targetClassId };
                } else if (share.targetGroupId) {
                    return { type: 'group', id: share.targetGroupId };
                } else if (share.targetUserId) {
                    // Determine user type from targetUser.role or targetType
                    const userType = share.targetUser?.role || share.targetType;
                    return { type: userType, id: share.targetUserId };
                }
                return null;
            }).filter(t => t && t.id);
            setShareTargets(existingShares);
        } catch (err) {
            console.error('Failed to load folder shares:', err);
            setShareTargets([]);
        }
    };

    const handleShareSubmit = async () => {
        setSharingLoading(true);
        try {
            if (sharingDoc) {
                // Document sharing
                await documentsAPI.share(sharingDoc.id, {
                    targets: shareTargets,
                    message: shareMessage,
                    expiresAt: shareExpiresAt || null,
                    permission: sharePermission
                });
                toast.success('Document shared successfully!');
                setSharingDoc(null);
            } else if (sharingFolder) {
                // Folder sharing
                await foldersAPI.share(sharingFolder.id, shareTargets, shareMessage, shareExpiresAt || null, sharePermission);
                toast.success('Folder shared successfully!');
                setSharingFolder(null);
            }
            setShareTargets([]);
            setShareMessage('');
            setShareExpiresAt('');
            setSharePermission('download');
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to share');
        } finally {
            setSharingLoading(false);
        }
    };

    const toggleShareTarget = (type, id) => {
        if (!type || !id) return;
        const exists = shareTargets.find(t => t.type === type && t.id === id);
        if (exists) {
            setShareTargets(shareTargets.filter(t => !(t.type === type && t.id === id)));
        } else {
            setShareTargets([...shareTargets, { type, id }]);
            // If it's a class, load its groups
            if (type === 'class' && typeof loadGroupsForClass === 'function') {
                loadGroupsForClass(id);
            }
        }
    };

    const getCurrentTypeVisibleItems = () => {
        if (shareTargetType === 'class') {
            return (availableClasses || [])
                .filter(cls => {
                    const name = cls?.name || `Grade ${cls?.gradeLevel || ''}-${cls?.section || ''}`;
                    return name.toLowerCase().includes((shareSearch || '').toLowerCase());
                })
                .map(cls => ({ type: 'class', id: cls.id }));
        }
        if (shareTargetType === 'group') {
            return (availableGroups || [])
                .filter(grp => (grp?.name || '').toLowerCase().includes((shareSearch || '').toLowerCase()))
                .map(grp => ({ type: 'group', id: grp.id }));
        }
        if (shareTargetType === 'instructor') {
            return (availableInstructors || [])
                .filter(usr => `${usr?.firstName || ''} ${usr?.lastName || ''}`.toLowerCase().includes((shareSearch || '').toLowerCase()))
                .map(usr => ({
                    type: (usr?.role === 'admin' || usr?.role === 'principal') ? 'admin' : 'instructor',
                    id: usr.id
                }));
        }
        if (shareTargetType === 'student') {
            return (availableStudents || [])
                .filter(stu => `${stu?.firstName || ''} ${stu?.lastName || ''} ${stu?.email || ''} ${stu?.studentId || stu?.admissionNumber || ''}`.toLowerCase().includes((shareSearch || '').toLowerCase()))
                .map(stu => ({ type: 'student', id: stu.id }));
        }
        return [];
    };

    const isAllCurrentTypeSelected = () => {
        const visible = getCurrentTypeVisibleItems();
        if (visible.length === 0) return false;
        return visible.every(item => shareTargets.some(t => t.type === item.type && t.id === item.id));
    };

    const toggleSelectAllCurrentType = () => {
        const visible = getCurrentTypeVisibleItems();
        if (visible.length === 0) return;
        const allSelected = isAllCurrentTypeSelected();
        if (allSelected) {
            const visibleSet = new Set(visible.map(v => `${v.type}_${v.id}`));
            setShareTargets(shareTargets.filter(t => !visibleSet.has(`${t.type}_${t.id}`)));
        } else {
            const existingKeys = new Set(shareTargets.map(t => `${t.type}_${t.id}`));
            const toAdd = visible.filter(v => !existingKeys.has(`${v.type}_${v.id}`));
            setShareTargets([...shareTargets, ...toAdd]);
        }
    };

    const copyShareLink = () => {
        const shareUrl = `${window.location.origin}/view-document/${sharingDoc.id}`;
        navigator.clipboard.writeText(shareUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        toast.success('Link copied!');

    };

    // --- Move Document Logic ---
    const handleOpenMoveDialog = (doc) => {
        setMoveDialog({ open: true, doc });
        setMoveCurrentFolder(null); // Start at root
        loadMoveFolders(null);
    };

    const loadMoveFolders = async (parentId) => {
        try {
            const res = await foldersAPI.getAll(parentId);
            setMoveFolders(res.data.data.folders || []);
        } catch (err) {
            console.error('Failed to load move folders:', err);
        }
    };

    const handleMoveNavigate = (folder) => {
        setMoveCurrentFolder(folder);
        loadMoveFolders(folder ? folder.id : null);
    };

    const handleMoveUp = async () => {
        if (!moveCurrentFolder) return; // Already at root
        if (!moveCurrentFolder.parentId) {
            handleMoveNavigate(null); // Go to root
        } else {
            // We need to find the parent object. Since we don't have it easily available,
            // we can fetch the current folder details to get parent.
            // Or we could have maintained a breadcrumb stack for the modal.
            // For simplicity, let's just fetch parent.
            try {
                const res = await foldersAPI.getById(moveCurrentFolder.id);
                // The API returns parent object if exists
                const parent = res.data.data.folder.parent;
                handleMoveNavigate(parent || null); // parent might be null if root is parent
            } catch (err) {
                handleMoveNavigate(null); // Fallback to root
            }
        }
    };

    const handleMoveSubmit = async () => {
        if (!moveDialog.doc && !moveDialog.folder) return;
        try {
            if (moveDialog.doc) {
                // Moving a document
                await foldersAPI.moveDocuments(moveCurrentFolder ? moveCurrentFolder.id : 'root', [moveDialog.doc.id]);
                toast.success('Document moved successfully');
            } else if (moveDialog.folder) {
                // Moving a folder
                const targetId = moveCurrentFolder ? moveCurrentFolder.id : null;
                if (moveDialog.folder.id === targetId) {
                    toast.error("Cannot move folder into itself");
                    return;
                }
                await foldersAPI.update(moveDialog.folder.id, { parentId: targetId });
                toast.success('Folder moved successfully');
            }
            setMoveDialog({ open: false, doc: null, folder: null });
            loadDocuments();
            loadFolders();
        } catch (err) {
            toast.error('Failed to move item');
        }
    };

    // Open move dialog for folder
    const handleOpenFolderMoveDialog = (folder) => {
        setMoveDialog({ open: true, doc: null, folder });
        setMoveCurrentFolder(null);
        loadMoveFolders(null);
    };

    // Delete folder
    const handleDeleteFolder = async (folder) => {
        const ok = await confirm({
            title: `Delete Folder "${folder.name}"?`,
            message: `Are you sure you want to delete folder "${folder.name}" and all documents inside it?`,
            confirmText: 'Delete Folder',
            cancelText: 'Cancel',
            type: 'danger',
        });
        if (!ok) return;

        try {
            await foldersAPI.delete(folder.id);
            toast.success('Folder deleted');
            loadFolders();
            loadDocuments();
        } catch (err) {
            toast.error('Failed to delete folder');
        }
    };

    // Preview folder contents
    const handlePreviewFolder = async (folder) => {
        try {
            // Load documents in this folder
            const docsRes = await documentsAPI.getAll({ folderId: folder.id });
            const docs = docsRes.data.data.documents || [];

            // Load subfolders
            const foldersRes = await foldersAPI.getAll(folder.id);
            const subfolders = foldersRes.data.data.folders || [];

            setFolderPreview({
                folder,
                documents: docs,
                subfolders
            });
        } catch (err) {
            console.error('Failed to load folder contents:', err);
            toast.error('Failed to load folder contents');
        }
    };

    // --- Bulk & Clipboard Logic ---
    const toggleDocSelection = (id) => {
        const newSet = new Set(selectedDocs);
        if (newSet.has(id)) newSet.delete(id);
        else newSet.add(id);
        setSelectedDocs(newSet);
    };

    const toggleFolderSelection = (id) => {
        const newSet = new Set(selectedFolders);
        if (newSet.has(id)) newSet.delete(id);
        else newSet.add(id);
        setSelectedFolders(newSet);
    };

    const handleSelectAll = (e) => {
        if (e.target.checked) {
            if (activeTab === 'trash') {
                setSelectedDocs(new Set(trashDocuments.map(d => d.id)));
            } else {
                const allDocIds = sortedDocuments.map(d => activeTab === 'my' ? d.id : (activeTab === 'shared' ? d.document?.id : d.id)).filter(Boolean);
                setSelectedDocs(new Set(allDocIds));
                if (activeTab === 'my') {
                    setSelectedFolders(new Set(folders.map(f => f.id)));
                }
            }
        } else {
            setSelectedDocs(new Set());
            setSelectedFolders(new Set());
        }
    };

    // Check if all items are selected
    const isAllSelected = () => {
        let expectedDocIds;
        if (activeTab === 'trash') {
            expectedDocIds = new Set(trashDocuments.map(d => d.id));
        } else {
            expectedDocIds = new Set(sortedDocuments.map(d => activeTab === 'my' ? d.id : (activeTab === 'shared' ? d.document?.id : d.id)).filter(Boolean));
        }
        
        const expectedFoldersCount = activeTab === 'trash' || activeTab === 'shared' ? 0 : folders.length;
        
        if (expectedDocIds.size === 0 && expectedFoldersCount === 0) return false;
        
        return selectedDocs.size === expectedDocIds.size && selectedFolders.size === expectedFoldersCount;
    };

    const handleBulkCopy = (mode) => {
        // mode: 'copy' or 'cut'
        setClipboard({
            mode,
            documents: Array.from(selectedDocs),
            folders: Array.from(selectedFolders)
        });
        toast.success(`${selectedDocs.size + selectedFolders.size} items ${mode === 'copy' ? 'copied' : 'cut'} to clipboard`);
        // Clear selection
        setSelectedDocs(new Set());
        setSelectedFolders(new Set());
    };

    // Attach document to Floating AI Copilot
    const handleAttachFileToBot = (doc, customPrompt = '') => {
        if (!doc) return;
        window.dispatchEvent(new CustomEvent('attach-to-bot', {
            detail: {
                file: {
                    id: doc.id,
                    name: doc.fileName || doc.name,
                    fileName: doc.fileName || doc.name,
                    fileType: doc.fileType || doc.mimeType || 'pdf',
                    mimeType: doc.mimeType,
                    url: doc.url,
                    isGoogleDrive: Boolean(doc.isGoogleDrive),
                    driveFileId: doc.driveFileId
                },
                prompt: customPrompt || `I have attached "${doc.fileName || doc.name}". Please summarize its key concepts and suggest 3 teaching ideas.`
            }
        }));
    };

    // Attach all selected documents to Floating AI Copilot
    const handleAttachSelectedToBot = () => {
        if (selectedDocs.size === 0) return;
        const selectedDocObjects = documents.filter(d => selectedDocs.has(d.id));
        selectedDocObjects.forEach(doc => {
            window.dispatchEvent(new CustomEvent('attach-to-bot', {
                detail: {
                    file: {
                        id: doc.id,
                        name: doc.fileName || doc.name,
                        fileName: doc.fileName || doc.name,
                        fileType: doc.fileType || doc.mimeType || 'pdf',
                        mimeType: doc.mimeType,
                        url: doc.url,
                        isGoogleDrive: Boolean(doc.isGoogleDrive),
                        driveFileId: doc.driveFileId
                    },
                    prompt: `I have attached ${selectedDocObjects.length} documents. Please analyze them.`
                }
            }));
        });
        setSelectedDocs(new Set());
        setSelectedFolders(new Set());
    };

    const handlePaste = async () => {
        if (!clipboard) return;
        const targetFolderId = currentFolder ? currentFolder.id : 'root';
        const { mode, documents: docIds, folders: folderIds } = clipboard;

        try {
            // Handle Documents
            if (docIds.length > 0) {
                if (mode === 'copy') {
                    await documentsAPI.bulkCopy(docIds, targetFolderId);
                } else {
                    // Move (cut)
                    await foldersAPI.moveDocuments(targetFolderId, docIds);
                }
            }

            // Handle Folders
            if (folderIds.length > 0) {
                if (mode === 'copy') {
                    // Copy each folder recursively
                    for (const fid of folderIds) {
                        if (fid === targetFolderId) continue; // Can't copy into self
                        await foldersAPI.copy(fid, targetFolderId);
                    }
                } else {
                    // Move (cut) using bulk move
                    await foldersAPI.bulkMove(folderIds, targetFolderId);
                }
            }

            toast.success(`Items ${mode === 'copy' ? 'copied' : 'moved'} successfully`);
            setClipboard(null);
            loadDocuments();
            loadFolders();
            loadStorage(); // Refresh storage after copy
        } catch (err) {
            console.error(err);
            toast.error('Failed to paste items');
        }
    };

    const handleBulkDelete = async () => {
        const isTrash = activeTab === 'trash';
        const ok = await confirm({
            title: isTrash ? 'Permanently Delete Selected Items?' : `Delete Selected Items?`,
            message: isTrash 
                ? `Are you sure you want to permanently delete ${selectedDocs.size} documents? This cannot be undone.` 
                : `Are you sure you want to delete ${selectedDocs.size} documents and ${selectedFolders.size} folders?`,
            confirmText: isTrash ? 'Delete Permanently' : 'Delete All Selected',
            cancelText: 'Cancel',
            type: 'danger',
        });
        if (!ok) return;

        try {
            if (isTrash) {
                // Permanent bulk delete not available via single API, so we loop
                for (const docId of selectedDocs) {
                    await documentsAPI.permanentDelete(docId);
                }
            } else {
                if (selectedDocs.size > 0) {
                    await documentsAPI.bulkDelete(Array.from(selectedDocs));
                }
                if (selectedFolders.size > 0) {
                    for (const fid of selectedFolders) {
                        await foldersAPI.delete(fid);
                    }
                }
            }
            toast.success('Items deleted');
            setSelectedDocs(new Set());
            setSelectedFolders(new Set());
            loadDocuments();
            loadFolders();
            if (isTrash) loadTrash();
        } catch (err) {
            toast.error('Failed to delete items');
        }
    };

    const handleBulkRestore = async () => {
        const ok = await confirm({
            title: `Restore Selected Items?`,
            message: `Are you sure you want to restore ${selectedDocs.size} documents?`,
            confirmText: 'Restore All',
            cancelText: 'Cancel',
            type: 'info',
        });
        if (!ok) return;

        try {
            for (const docId of selectedDocs) {
                await documentsAPI.restore(docId);
            }
            toast.success('Items restored');
            setSelectedDocs(new Set());
            loadTrash();
            loadDocuments();
        } catch (err) {
            toast.error('Failed to restore items');
        }
    };
    // ---------------------------

    // --- AI Extraction Logic ---
    const handleExtractAI = async (doc) => {
        setAiExtractDoc(doc);
        setAiExtracting(true);
        setAiExtractData(null);
        try {
            const res = await api.post(`/documents/${doc.id}/extract-ai-inventory?engine=${aiEngine}`);
            setAiExtractData(res.data.data.items);
        } catch (err) {
            toast.error(err.response?.data?.message || 'AI Extraction failed');
        } finally {
            setAiExtracting(false);
        }
    };

    const handleOpenAnalytics = async (doc) => {
        setAnalyticsDoc(doc);
        setAnalyticsLoading(true);
        try {
            const res = await documentsAPI.getAnalytics(doc.id);
            setAnalyticsData(res.data.data);
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to load analytics');
            setAnalyticsDoc(null);
        } finally {
            setAnalyticsLoading(false);
        }
    };

    const handleReExtractAI = async () => {
        if (!aiExtractDoc) return;
        setAiExtracting(true);
        setAiExtractData(null);
        try {
            const res = await api.post(`/documents/${aiExtractDoc.id}/extract-ai-inventory?engine=${aiEngine}`);
            setAiExtractData(res.data.data.items);
        } catch (err) {
            toast.error(err.response?.data?.message || 'AI Extraction failed');
        } finally {
            setAiExtracting(false);
        }
    };

    const handleSaveAIExtraction = async () => {
        if (!aiExtractData || aiExtractData.length === 0) return;
        try {
            const res = await api.post('/labs/inventory/bulk-create', { items: aiExtractData });
            toast.success(res.data.message || 'Items saved successfully');
            setAiExtractDoc(null);
            setAiExtractData(null);
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to save items');
        }
    };

    const formatDate = (date) => formatDateTime(date);

    // Filter documents by date range
    const filteredDocuments = (activeTab === 'my' ? documents : sharedDocuments).filter(item => {
        const doc = activeTab === 'my' ? item : item.document;
        if (!doc) return false;
        if (dateFrom && new Date(doc.createdAt) < new Date(dateFrom)) return false;
        if (dateTo) {
            const toDate = new Date(dateTo);
            toDate.setHours(23, 59, 59, 999);
            if (new Date(doc.createdAt) > toDate) return false;
        }
        return true;
    });

    // Sort documents
    const sortedDocuments = [...filteredDocuments].sort((a, b) => {
        const docA = activeTab === 'my' ? a : a.document;
        const docB = activeTab === 'my' ? b : b.document;
        if (!docA || !docB) return 0;

        let valueA, valueB;
        switch (sortField) {
            case 'name':
                valueA = docA.name?.toLowerCase() || '';
                valueB = docB.name?.toLowerCase() || '';
                break;
            case 'fileType':
                valueA = docA.fileType?.toLowerCase() || '';
                valueB = docB.fileType?.toLowerCase() || '';
                break;
            case 'fileSize':
                valueA = docA.fileSize || 0;
                valueB = docB.fileSize || 0;
                break;
            case 'createdAt':
            default:
                valueA = new Date(activeTab === 'shared' ? a.sharedAt : docA.createdAt).getTime();
                valueB = new Date(activeTab === 'shared' ? b.sharedAt : docB.createdAt).getTime();
                break;
        }

        if (valueA < valueB) return sortDirection === 'asc' ? -1 : 1;
        if (valueA > valueB) return sortDirection === 'asc' ? 1 : -1;
        return 0;
    });

    // Whiteboard Recordings Sorting & Filtering
    const sortedAndFilteredRecordings = [...recordings]
        .filter(r => {
            if (!recordingsSearch) return true;
            const q = recordingsSearch.toLowerCase();
            return (
                (r.title && r.title.toLowerCase().includes(q)) ||
                (r.description && r.description.toLowerCase().includes(q))
            );
        })
        .sort((a, b) => {
            let comparison = 0;
            if (recordingsSortField === 'title') {
                comparison = (a.title || '').localeCompare(b.title || '');
            } else if (recordingsSortField === 'duration') {
                comparison = (a.duration || 0) - (b.duration || 0);
            } else if (recordingsSortField === 'fileSize') {
                comparison = (a.fileSize || 0) - (b.fileSize || 0);
            } else if (recordingsSortField === 'isPublic') {
                comparison = (a.isPublic ? 1 : 0) - (b.isPublic ? 1 : 0);
            } else {
                comparison = new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
            }
            return recordingsSortDirection === 'asc' ? comparison : -comparison;
        });

    const isAllRecordingsSelected = sortedAndFilteredRecordings.length > 0 &&
        sortedAndFilteredRecordings.every(r => selectedRecordings.has(r.id));

    const handleToggleSelectAllRecordings = () => {
        if (isAllRecordingsSelected) {
            setSelectedRecordings(prev => {
                const next = new Set(prev);
                sortedAndFilteredRecordings.forEach(r => next.delete(r.id));
                return next;
            });
        } else {
            setSelectedRecordings(prev => {
                const next = new Set(prev);
                sortedAndFilteredRecordings.forEach(r => next.add(r.id));
                return next;
            });
        }
    };

    // Check if user is navigating inside Office and Media folder
    const isInsideOfficeMediaFolder = Boolean(
        currentFolder && (
            currentFolder.name?.toLowerCase().includes('office') ||
            currentFolder.name?.toLowerCase().includes('media')
        )
    );

    // Handle column header click for sorting
    const handleSort = (field) => {
        if (sortField === field) {
            setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
        } else {
            setSortField(field);
            setSortDirection('asc');
        }
    };

    // Sort indicator component
    const SortIndicator = ({ field }) => {
        if (sortField !== field) return null;
        return sortDirection === 'asc'
            ? <ChevronUp className="w-4 h-4 inline ml-1" />
            : <ChevronDown className="w-4 h-4 inline ml-1" />;
    };

    // Check if user can upload (admin, principal, lab_assistant, instructor)
    const canUpload = ['admin', 'principal', 'lab_assistant', 'instructor', 'student'].includes(user?.role);

    return (
        <div className="flex h-full min-h-[calc(100vh-4rem)] overflow-hidden">
            <div className="flex-1 p-6 max-w-7xl mx-auto pb-24 relative overflow-y-auto">
            {/* Bulk Action Toolbar */}
            {(selectedDocs.size > 0 || selectedFolders.size > 0 || (activeTab === 'recordings' && selectedRecordings.size > 0)) && (
                <div className="fixed bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-white dark:bg-slate-900 shadow-2xl rounded-full px-4 sm:px-6 py-2.5 sm:py-3 flex items-center gap-2 sm:gap-3 border border-slate-200 dark:border-slate-700 animate-in slide-in-from-bottom-5 fade-in duration-300 max-w-[95vw] overflow-x-auto">
                    {activeTab === 'recordings' ? (
                        <>
                            <span className="font-semibold text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-nowrap px-1">
                                {selectedRecordings.size} recording{selectedRecordings.size > 1 ? 's' : ''} selected
                            </span>
                            <button
                                type="button"
                                onClick={() => setSelectedRecordings(new Set())}
                                className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline ml-1"
                            >
                                Clear
                            </button>
                            <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 flex-shrink-0" />
                            <button
                                type="button"
                                onClick={() => setDeleteRecordingConfirm('BULK')}
                                title="Delete Selected Recordings"
                                className="h-9 px-3 flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition"
                            >
                                <Trash2 className="w-4 h-4" />
                                <span>Delete ({selectedRecordings.size})</span>
                            </button>
                        </>
                    ) : (
                        <>
                            <span className="font-semibold text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-nowrap px-1">
                                {selectedDocs.size + selectedFolders.size} selected
                            </span>
                            <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 flex-shrink-0" />
                            
                            {activeTab === 'my' && (
                                <>
                                    <button onClick={() => handleBulkCopy('copy')} title="Copy to Clipboard" className="h-9 w-9 flex items-center justify-center text-slate-600 hover:text-primary-600 p-2 rounded-lg hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition">
                                        <ClipboardCopy className="w-5 h-5" />
                                    </button>
                            <button onClick={() => handleBulkCopy('cut')} title="Cut to Clipboard" className="h-9 w-9 flex items-center justify-center text-slate-600 hover:text-orange-600 p-2 rounded-lg hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition">
                                <Scissors className="w-5 h-5" />
                            </button>
                            {selectedDocs.size > 0 && (
                                <button onClick={handleOpenBulkTransferToDrive} title="Copy or Move to Google Drive" className="h-9 w-9 flex items-center justify-center text-emerald-600 hover:text-emerald-700 p-2 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition">
                                    <HardDriveUpload className="w-5 h-5" />
                                </button>
                            )}
                            {selectedDocs.size > 0 && (
                                <button onClick={handleAttachSelectedToBot} title="Attach Selected to AI Copilot" className="h-9 w-9 flex items-center justify-center text-indigo-600 hover:text-indigo-700 p-2 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition">
                                    <Bot className="w-5 h-5" />
                                </button>
                            )}
                            <button onClick={handleBulkDelete} title="Delete Selected" className="h-9 w-9 flex items-center justify-center text-slate-600 hover:text-red-600 p-2 rounded-lg hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition">
                                <Trash2 className="w-5 h-5" />
                            </button>
                        </>
                    )}

                    {(activeTab === 'my' || activeTab === 'shared') && (
                        <button onClick={handleBulkDownload} disabled={isCompressing} title="Compress & Download (ZIP)" className="h-9 w-9 flex items-center justify-center text-slate-600 hover:text-blue-600 p-2 rounded-lg hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition disabled:opacity-50">
                            <Archive className="w-5 h-5" />
                        </button>
                    )}

                    {activeTab === 'trash' && (
                        <>
                            <button onClick={handleBulkRestore} title="Restore Selected" className="h-9 w-9 flex items-center justify-center text-slate-600 hover:text-emerald-600 p-2 rounded-lg hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition">
                                <ArchiveRestore className="w-5 h-5" />
                            </button>
                            <button onClick={handleBulkDelete} title="Delete Permanently" className="h-9 w-9 flex items-center justify-center text-slate-600 hover:text-red-600 p-2 rounded-lg hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition">
                                <Trash className="w-5 h-5" />
                            </button>
                        </>
                    )}

                    <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 flex-shrink-0" />
                    <button onClick={() => { setSelectedDocs(new Set()); setSelectedFolders(new Set()); }} title="Clear Selection" className="h-9 w-9 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-2 rounded-lg transition">
                        <X className="w-5 h-5" />
                    </button>
                        </>
                    )}
                </div>
            )}

            {/* Clean CloudVault Documents Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                    <div className="flex items-center gap-2.5">
                        <Cloud className="w-6 h-6 text-indigo-500" />
                        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">CloudVault Documents</h1>
                        <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            Storage & Vault
                        </span>
                    </div>
                    <p className="text-slate-500 text-xs sm:text-sm mt-0.5">
                        Securely organize, store, share, and manage institutional documents and whiteboard recordings
                    </p>
                </div>

                <div className="flex items-center flex-wrap gap-2 w-full sm:w-auto">
                    {canUpload && (
                        <>
                            <button
                                onClick={() => setShowCreateFolder(true)}
                                className="h-9 px-3 rounded-xl flex items-center gap-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-300 dark:border-slate-700 transition"
                                title="Create New Folder"
                            >
                                <FolderPlus className="w-4 h-4 text-slate-500" />
                                <span>New Folder</span>
                            </button>
                            <button
                                onClick={() => setShowUpload(true)}
                                className="h-9 px-3.5 rounded-xl flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold shadow-sm transition"
                                title="Upload File"
                            >
                                <Upload className="w-4 h-4" />
                                <span>Upload File</span>
                            </button>
                        </>
                    )}

                    {/* 5. Storage Indicator */}
                    {storageInfo && canUpload && (
                        <div className="hidden xl:flex items-center gap-2 bg-slate-100 dark:bg-slate-800/80 rounded-xl px-3 py-1.5 border border-slate-200 dark:border-slate-700">
                            <HardDrive className="w-4 h-4 text-slate-500" />
                            <div className="flex flex-col">
                                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                    {storageInfo.usedFormatted} / {storageInfo.quotaFormatted}
                                </span>
                                <div className="w-20 h-1 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                                    <div
                                        className={`h-full rounded-full transition-all ${
                                            storageInfo.percentUsed >= 90 ? 'bg-red-500' :
                                            storageInfo.percentUsed >= 70 ? 'bg-yellow-500' : 'bg-emerald-500'
                                        }`}
                                        style={{ width: `${Math.min(100, storageInfo.percentUsed)}%` }}
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {clipboard && canUpload && (
                        <button
                            onClick={handlePaste}
                            className="h-9 w-9 rounded-xl flex items-center justify-center bg-blue-100 text-blue-700 hover:bg-blue-200 transition"
                            title={`Paste items (${clipboard.documents.length + clipboard.folders.length})`}
                        >
                            <Clipboard className="w-4 h-4" />
                        </button>
                    )}
                </div>
            </div>
            {/* Tabs (Icon-Only with Tooltips) */}
            <div className="flex items-center gap-2 mb-4">
                <button
                    onClick={() => setActiveTab('my')}
                    className={`h-10 w-10 rounded-xl flex items-center justify-center transition shadow-2xs ${activeTab === 'my'
                        ? 'bg-primary-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'}`}
                    title="My Documents"
                >
                    <FileText className="w-5 h-5" />
                </button>
                <button
                    onClick={() => setActiveTab('shared')}
                    className={`h-10 w-10 rounded-xl relative flex items-center justify-center transition shadow-2xs ${activeTab === 'shared'
                        ? 'bg-primary-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'}`}
                    title={`Shared with Me${sharedDocuments.length > 0 ? ` (${sharedDocuments.length})` : ''}`}
                >
                    <Share2 className="w-5 h-5" />
                    {sharedDocuments.length > 0 && (
                        <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full ring-2 ring-white dark:ring-slate-900">
                            {sharedDocuments.length}
                        </span>
                    )}
                </button>
                {
                    canUpload && (
                        <button
                            onClick={() => setActiveTab('trash')}
                            className={`h-10 w-10 rounded-xl relative flex items-center justify-center transition shadow-2xs ${activeTab === 'trash'
                                ? 'bg-red-600 text-white shadow-xs'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'}`}
                            title={`Trash${trashDocuments.length > 0 ? ` (${trashDocuments.length})` : ''}`}
                        >
                            <Trash2 className="w-5 h-5" />
                            {trashDocuments.length > 0 && (
                                <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full ring-2 ring-white dark:ring-slate-900">
                                    {trashDocuments.length}
                                </span>
                            )}
                        </button>
                    )
                }
                <button
                    onClick={() => setActiveTab('drive')}
                    className={`h-10 w-10 rounded-xl flex items-center justify-center transition shadow-2xs ${activeTab === 'drive'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'}`}
                    title="Cloud Storage & Drives (Google Drive, Apple iCloud, OneDrive)"
                >
                    <HardDrive className="w-5 h-5" />
                </button>
            </div>

            {/* Filters */}
            {activeTab !== 'drive' && activeTab !== 'recordings' && (
                <div className="flex flex-col gap-3 mb-6">
                    <div className="flex flex-col sm:flex-row gap-3">
                        <div className="relative flex-1">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="input pl-10 w-full"
                                placeholder="Search documents..."
                            />
                        </div>
                        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="input w-full sm:w-48">
                            {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                        </select>
                    </div>

                    {/* Date Filter & View Toggle */}
                    <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
                        <div className="flex flex-wrap gap-2 items-center">
                            <div className="flex items-center gap-2">
                                <Calendar className="w-4 h-4 text-slate-400" />
                                <span className="text-sm text-slate-500">From:</span>
                                <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="input py-1.5 text-sm" />
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-sm text-slate-500">To:</span>
                                <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="input py-1.5 text-sm" />
                            </div>
                            {(dateFrom || dateTo) && (
                                <button onClick={() => { setDateFrom(''); setDateTo(''); }} className="text-sm text-red-500 hover:underline">Clear</button>
                            )}
                        </div>

                        {/* Actions & View Toggle */}
                        <div className="flex items-center gap-2">
                            {canUpload && activeTab === 'my' && (
                                <div className="flex items-center gap-1.5 mr-1">
                                    <button
                                        onClick={() => setShowCreateFolder(true)}
                                        className="h-8 w-8 rounded-lg flex items-center justify-center bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 transition"
                                        title="Create New Folder"
                                    >
                                        <FolderPlus className="w-4 h-4" />
                                    </button>
                                    <button
                                        onClick={() => setShowUpload(true)}
                                        className="h-8 w-8 rounded-lg flex items-center justify-center bg-primary-600 hover:bg-primary-700 text-white shadow-2xs transition"
                                        title="Upload Document"
                                    >
                                        <Upload className="w-4 h-4" />
                                    </button>
                                </div>
                            )}

                            {/* View Toggle */}
                            <div className="flex bg-slate-100 rounded-lg p-1">
                                <button
                                    onClick={() => setViewMode('grid')}
                                    className={`p-1.5 rounded ${viewMode === 'grid' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}
                                    title="Grid View"
                                >
                                    <Grid3X3 className="w-4 h-4" />
                                </button>
                                <button
                                    onClick={() => setViewMode('list')}
                                    className={`p-1.5 rounded ${viewMode === 'list' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}
                                    title="List View"
                                >
                                    <List className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Breadcrumbs */}
            {
                activeTab === 'my' && (
                    <div className="flex items-center gap-2 mb-4 text-sm text-slate-600 overflow-x-auto pb-2">
                        <button
                            onClick={() => handleFolderClick(null)}
                            className={`flex items-center gap-1 hover:text-primary-600 ${!currentFolder ? 'font-bold text-slate-900' : ''}`}
                        >
                            <HardDrive className="w-4 h-4" />
                            My Documents
                        </button>
                        {folderBreadcrumbs.map((crumb, index) => (
                            <div key={crumb.id} className="flex items-center gap-2 shrink-0">
                                <ChevronRight className="w-4 h-4 text-slate-400" />
                                <button
                                    onClick={() => handleNavigateBreadcrumb(crumb)}
                                    className={`hover:text-primary-600 ${index === folderBreadcrumbs.length - 1 ? 'font-bold text-slate-900' : ''}`}
                                >
                                    {crumb.name}
                                </button>
                            </div>
                        ))}
                        {currentFolder && !folderBreadcrumbs.find(b => b.id === currentFolder.id) && (
                            <div className="flex items-center gap-2 shrink-0">
                                <ChevronRight className="w-4 h-4 text-slate-400" />
                                <span className="font-bold text-slate-900">{currentFolder.name}</span>
                            </div>
                        )}
                    </div>
                )
            }

            {/* Breadcrumbs for Whiteboard Recordings */}
            {
                activeTab === 'recordings' && (
                    <div className="flex items-center gap-2 mb-4 text-sm text-slate-600 dark:text-slate-300 overflow-x-auto pb-2">
                        <button
                            onClick={() => { setActiveTab('my'); handleFolderClick(null); }}
                            className="flex items-center gap-1 hover:text-primary-600 text-slate-600 dark:text-slate-300"
                        >
                            <HardDrive className="w-4 h-4" />
                            My Documents
                        </button>
                        {currentFolder && (
                            <div className="flex items-center gap-2 shrink-0">
                                <ChevronRight className="w-4 h-4 text-slate-400" />
                                <button
                                    onClick={() => setActiveTab('my')}
                                    className="hover:text-primary-600 text-slate-600 dark:text-slate-300"
                                >
                                    {currentFolder.name}
                                </button>
                            </div>
                        )}
                        <div className="flex items-center gap-2 shrink-0">
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                            <span className="font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                                <Film className="w-3.5 h-3.5" />
                                Whiteboard Recordings
                            </span>
                        </div>
                    </div>
                )
            }

            {/* Documents Grid */}
            {
                loading ? (
                    <div className="text-center py-12 text-slate-500">Loading...</div>
                ) : activeTab === 'drive' ? (
                    <GoogleDriveBrowser
                        availableFolders={folders}
                        onLocalFolderCreated={loadFolders}
                        onImportSuccess={() => {
                            loadDocuments();
                            loadFolders();
                            loadStorageInfo();
                        }}
                    />
                ) : activeTab === 'trash' ? (
                    /* Trash View */
                    trashDocuments.length === 0 ? (
                        <div className="text-center py-12">
                            <Trash className="w-12 h-12 mx-auto text-slate-300 mb-3" />
                            <p className="text-slate-500">Trash is empty</p>
                            <p className="text-sm text-slate-400 mt-2">Deleted documents will appear here for 30 days</p>
                        </div>
                    ) : (
                        <div className="card overflow-hidden">
                            {/* Desktop Table */}
                            <div className="hidden md:block overflow-x-auto">
                                <table className="w-full min-w-[650px]">
                                    <thead className="bg-red-50 border-b border-red-200">
                                        <tr>
                                            <th className="w-10 p-3">
                                                <input
                                                    type="checkbox"
                                                    onChange={handleSelectAll}
                                                    checked={isAllSelected()}
                                                    className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                                                />
                                            </th>
                                            <th className="text-left p-3 text-sm font-semibold text-slate-700">Name</th>
                                            <th className="text-left p-3 text-sm font-semibold text-slate-700">Type</th>
                                            <th className="text-left p-3 text-sm font-semibold text-slate-700">Size</th>
                                            <th className="text-left p-3 text-sm font-semibold text-slate-700">Deleted</th>
                                            <th className="text-left p-3 text-sm font-semibold text-slate-700">Deleted By</th>
                                            <th className="text-left p-3 text-sm font-semibold text-slate-700">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {trashDocuments.map(doc => (
                                            <tr key={doc.id} className={`border-b border-slate-100 hover:bg-slate-50 group ${selectedDocs.has(doc.id) ? 'bg-primary-50' : ''}`}>
                                                <td className="p-3">
                                                    <input
                                                        type="checkbox"
                                                        checked={selectedDocs.has(doc.id)}
                                                        onChange={() => toggleDocSelection(doc.id)}
                                                        className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                                                    />
                                                </td>
                                                <td className="p-3">
                                                    <div className="flex items-center gap-3">
                                                        {['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(doc.fileType?.toLowerCase()) && doc.url ? (
                                                            <div className="w-8 h-8 rounded-md bg-slate-100 flex-shrink-0 overflow-hidden border border-slate-200">
                                                                <img
                                                                    src={doc.url}
                                                                    alt={doc.name}
                                                                    className="w-full h-full object-cover rounded-md"
                                                                    loading="lazy"
                                                                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                                                />
                                                            </div>
                                                        ) : (
                                                            <span className="text-xl opacity-50">{FILE_ICONS[doc.fileType] || FILE_ICONS.file}</span>
                                                        )}
                                                        <div>
                                                            <p className="font-medium text-slate-700">{doc.name}</p>
                                                            {getCleanDocDescription(doc.description) && <p className="text-xs text-slate-500 truncate max-w-xs">{getCleanDocDescription(doc.description)}</p>}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="p-3 text-sm text-slate-600">{doc.fileType?.toUpperCase()}</td>
                                                <td className="p-3 text-sm text-slate-600">{doc.fileSizeFormatted || ''}</td>
                                                <td className="p-3 text-sm text-slate-500">{formatDate(doc.deletedAt)}</td>
                                                <td className="p-3 text-sm text-slate-600">
                                                    {doc.deletedBy ? `${doc.deletedBy.firstName} ${doc.deletedBy.lastName}` : '-'}
                                                </td>
                                                <td className="p-3">
                                                    <div className="flex gap-1">
                                                        <button
                                                            onClick={() => handleRestore(doc)}
                                                            className="p-1.5 text-green-600 hover:bg-green-50 rounded"
                                                            title="Restore"
                                                        >
                                                            <RotateCcw className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            onClick={() => handlePermanentDelete(doc)}
                                                            className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                                                            title="Delete Permanently"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            {/* Mobile Responsive Cards */}
                            <div className="md:hidden divide-y divide-slate-100">
                                {trashDocuments.map(doc => (
                                    <div key={`mob-trash-${doc.id}`} className={`p-4 ${selectedDocs.has(doc.id) ? 'bg-red-50/50' : 'bg-white'}`}>
                                        <div className="flex items-start gap-3">
                                            <input
                                                type="checkbox"
                                                checked={selectedDocs.has(doc.id)}
                                                onChange={() => toggleDocSelection(doc.id)}
                                                className="mt-1 rounded border-slate-300 text-primary-600 focus:ring-primary-500 shrink-0"
                                            />
                                            {['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(doc.fileType?.toLowerCase()) && doc.url ? (
                                                <div className="w-10 h-10 rounded-lg bg-slate-100 shrink-0 overflow-hidden border border-slate-200">
                                                    <img
                                                        src={doc.url}
                                                        alt={doc.name}
                                                        className="w-full h-full object-cover rounded-lg"
                                                        loading="lazy"
                                                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                                    />
                                                </div>
                                            ) : (
                                                <span className="text-2xl opacity-60 shrink-0">{FILE_ICONS[doc.fileType] || FILE_ICONS.file}</span>
                                            )}
                                            <div className="min-w-0 flex-1">
                                                <p className="font-semibold text-slate-900 truncate">{doc.name}</p>
                                                <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500 flex-wrap">
                                                    <span className="font-mono uppercase bg-slate-100 px-1.5 py-0.5 rounded text-[10px]">{doc.fileType}</span>
                                                    <span>{doc.fileSizeFormatted || ''}</span>
                                                    <span>•</span>
                                                    <span>Deleted {formatDate(doc.deletedAt)}</span>
                                                </div>
                                                {doc.deletedBy && (
                                                    <p className="text-xs text-slate-500 mt-1">
                                                        By: {doc.deletedBy.firstName} {doc.deletedBy.lastName}
                                                    </p>
                                                )}
                                                <div className="flex items-center gap-2 mt-3 pt-2 border-t border-slate-100">
                                                    <button
                                                        onClick={() => handleRestore(doc)}
                                                        className="flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 flex items-center justify-center gap-1.5"
                                                    >
                                                        <RotateCcw className="w-3.5 h-3.5" /> Restore
                                                    </button>
                                                    <button
                                                        onClick={() => handlePermanentDelete(doc)}
                                                        className="flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100 flex items-center justify-center gap-1.5"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" /> Delete Forever
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )
                ) : activeTab === 'recordings' ? (
                    /* Whiteboard Recordings Management View */
                    <div className="space-y-4">
                        {/* Recordings Header & Toolbar */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-850 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
                            <div>
                                <div className="flex items-center gap-2">
                                    <Film className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                                    <h2 className="text-base font-bold text-slate-900 dark:text-white">Whiteboard Recordings</h2>
                                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                                        {recordings.length}
                                    </span>
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    Browse, preview, manage, and share canvas recording sessions.
                                </p>
                            </div>
                            <div className="flex items-center flex-wrap gap-2">
                                <div className="relative">
                                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="text"
                                        placeholder="Search recordings..."
                                        value={recordingsSearch}
                                        onChange={(e) => setRecordingsSearch(e.target.value)}
                                        className="pl-9 pr-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 w-40 sm:w-52"
                                    />
                                </div>
                                <select
                                    value={`${recordingsSortField}-${recordingsSortDirection}`}
                                    onChange={(e) => {
                                        const [f, d] = e.target.value.split('-');
                                        setRecordingsSortField(f);
                                        setRecordingsSortDirection(d);
                                    }}
                                    className="px-2.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                                    title="Sort Column"
                                >
                                    <option value="createdAt-desc">Date (Newest)</option>
                                    <option value="createdAt-asc">Date (Oldest)</option>
                                    <option value="title-asc">Title (A-Z)</option>
                                    <option value="title-desc">Title (Z-A)</option>
                                    <option value="duration-desc">Duration (Longest)</option>
                                    <option value="duration-asc">Duration (Shortest)</option>
                                    <option value="fileSize-desc">Size (Largest)</option>
                                    <option value="fileSize-asc">Size (Smallest)</option>
                                    <option value="isPublic-desc">Status (Public First)</option>
                                    <option value="isPublic-asc">Status (Private First)</option>
                                </select>
                                <button
                                    type="button"
                                    onClick={handleToggleSelectAllRecordings}
                                    className={`px-2.5 py-1.5 text-xs font-medium rounded-xl border transition flex items-center gap-1.5 ${
                                        isAllRecordingsSelected
                                            ? 'bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                                            : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                                    }`}
                                    title={isAllRecordingsSelected ? "Deselect All" : "Select All"}
                                >
                                    <input
                                        type="checkbox"
                                        checked={isAllRecordingsSelected}
                                        onChange={handleToggleSelectAllRecordings}
                                        className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                    />
                                    <span className="hidden sm:inline">{isAllRecordingsSelected ? 'Deselect All' : 'Select All'}</span>
                                </button>
                                <div className="flex bg-slate-100 dark:bg-slate-800 rounded-xl p-1">
                                    <button
                                        type="button"
                                        onClick={() => setRecordingsViewMode('grid')}
                                        className={`p-1.5 rounded-lg transition ${recordingsViewMode === 'grid' ? 'bg-white dark:bg-slate-700 shadow-2xs text-indigo-600 dark:text-white' : 'text-slate-400 hover:text-slate-600'}`}
                                        title="Grid View"
                                    >
                                        <Grid3X3 className="w-4 h-4" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setRecordingsViewMode('list')}
                                        className={`p-1.5 rounded-lg transition ${recordingsViewMode === 'list' ? 'bg-white dark:bg-slate-700 shadow-2xs text-indigo-600 dark:text-white' : 'text-slate-400 hover:text-slate-600'}`}
                                        title="List View"
                                    >
                                        <List className="w-4 h-4" />
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    onClick={loadRecordings}
                                    className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                                    title="Refresh Recordings"
                                >
                                    <RefreshCw className={`w-4 h-4 ${recordingsLoading ? 'animate-spin' : ''}`} />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => router.push('/whiteboard')}
                                    className="btn btn-primary text-xs flex items-center gap-1.5 py-1.5 px-3 rounded-xl"
                                >
                                    <Pencil className="w-3.5 h-3.5" />
                                    <span>New Recording</span>
                                </button>
                            </div>
                        </div>

                        {/* Content Area */}
                        {recordingsLoading ? (
                            <div className="py-20 text-center text-slate-500 flex flex-col items-center justify-center gap-3">
                                <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                                <span className="text-sm">Loading recordings...</span>
                            </div>
                        ) : sortedAndFilteredRecordings.length === 0 ? (
                            <div className="text-center py-20 bg-white dark:bg-slate-850 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                                <Video className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
                                <h3 className="text-base font-semibold text-slate-700 dark:text-slate-300">
                                    {recordingsSearch ? 'No matching recordings found' : 'No whiteboard recordings yet'}
                                </h3>
                                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                                    Record your whiteboard sessions using the recorder button on the whiteboard toolbar to save lectures, solutions, and demonstrations.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => router.push('/whiteboard')}
                                    className="btn btn-primary mt-4 text-xs"
                                >
                                    Open Whiteboard to Record
                                </button>
                            </div>
                        ) : recordingsViewMode === 'grid' ? (
                            /* Grid View */
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {sortedAndFilteredRecordings.map(rec => (
                                    <div
                                        key={rec.id}
                                        className={`card overflow-hidden bg-white dark:bg-slate-850 border rounded-2xl hover:shadow-lg transition-all duration-200 flex flex-col group relative ${
                                            selectedRecordings.has(rec.id)
                                                ? 'ring-2 ring-indigo-500 border-indigo-400 dark:border-indigo-500'
                                                : 'border-slate-200/80 dark:border-slate-800'
                                        }`}
                                    >
                                        {/* Checkbox overlay in top-left */}
                                        <div
                                            className="absolute top-2.5 left-2.5 z-20"
                                            onClick={(e) => e.stopPropagation()}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={selectedRecordings.has(rec.id)}
                                                onChange={(e) => handleToggleRecordingSelect(rec.id, e)}
                                                className="w-4 h-4 rounded border-white/60 bg-black/40 text-indigo-600 focus:ring-indigo-500 focus:ring-offset-0 cursor-pointer backdrop-blur-xs transition shadow-xs"
                                                title={selectedRecordings.has(rec.id) ? "Deselect" : "Select"}
                                            />
                                        </div>

                                        {/* Video Thumbnail / Preview Poster */}
                                        <div
                                            onClick={() => setPreviewRecording(rec)}
                                            className="relative aspect-video bg-slate-900 overflow-hidden cursor-pointer flex items-center justify-center group-hover:brightness-105"
                                        >
                                            {rec.thumbnailUrl ? (
                                                <img src={rec.thumbnailUrl} alt={rec.title} className="w-full h-full object-cover" />
                                            ) : (
                                                <div className="w-full h-full bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950 flex items-center justify-center">
                                                    <Film className="w-12 h-12 text-indigo-500/40" />
                                                </div>
                                            )}
                                            <div className="absolute inset-0 bg-black/30 group-hover:bg-black/10 transition-colors flex items-center justify-center">
                                                <div className="w-12 h-12 rounded-full bg-indigo-600/90 text-white flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                                                    <Play className="w-5 h-5 ml-0.5 fill-white" />
                                                </div>
                                            </div>
                                            {rec.duration && (
                                                <span className="absolute bottom-2 right-2 bg-black/80 backdrop-blur-xs text-white text-[10px] font-mono px-2 py-0.5 rounded-md font-semibold">
                                                    {Math.floor(rec.duration / 60)}:{(rec.duration % 60).toString().padStart(2, '0')}
                                                </span>
                                            )}
                                            {rec.isPublic && (
                                                <span className="absolute top-2 right-2 bg-emerald-500/90 text-white text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                                                    Public
                                                </span>
                                            )}
                                        </div>

                                        {/* Details & Meta */}
                                        <div className="p-4 flex-1 flex flex-col justify-between">
                                            <div>
                                                <h3 className="font-semibold text-slate-800 dark:text-white truncate text-sm" title={rec.title}>
                                                    {rec.title}
                                                </h3>
                                                {rec.description && (
                                                    <p className="text-xs text-slate-400 mt-1 line-clamp-2">{rec.description}</p>
                                                )}
                                                <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 mt-2">
                                                    <span className="flex items-center gap-1">
                                                        <Calendar className="w-3.5 h-3.5" />
                                                        {formatDate(rec.createdAt)}
                                                    </span>
                                                    {rec.fileSize && (
                                                        <span>• {(rec.fileSize / (1024 * 1024)).toFixed(1)} MB</span>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Actions: Embed removed, Edit and Delete available */}
                                            <div className="flex items-center justify-between gap-1.5 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenEditRecording(rec)}
                                                    className="flex-1 py-1.5 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                                                    title="Edit Recording"
                                                >
                                                    <Edit2 className="w-3.5 h-3.5" />
                                                    <span>Edit</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => { setSelectedRecordingId(rec.id); setRecordingShareModalOpen(true); }}
                                                    className="p-2 rounded-xl text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                                                    title="Share Recording"
                                                >
                                                    <Share2 className="w-4 h-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleCopyRecordingLink(rec)}
                                                    className="p-2 rounded-xl text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                                                    title="Copy Share Link"
                                                >
                                                    {copiedRecordingId === rec.id ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                                                </button>
                                                {(rec.cloudinaryUrl || rec.videoUrl) && (
                                                    <a
                                                        href={rec.cloudinaryUrl || rec.videoUrl}
                                                        download={`recording-${rec.id}.mp4`}
                                                        className="p-2 rounded-xl text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                                                        title="Download MP4"
                                                    >
                                                        <Download className="w-4 h-4" />
                                                    </a>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => setDeleteRecordingConfirm(rec.id)}
                                                    className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                                                    title="Delete Recording"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            /* List View */
                            <div className="card overflow-hidden bg-white dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 rounded-2xl">
                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[700px]">
                                        <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                                            <tr>
                                                <th className="p-3.5 w-12 text-center">
                                                    <input
                                                        type="checkbox"
                                                        checked={isAllRecordingsSelected}
                                                        onChange={handleToggleSelectAllRecordings}
                                                        className="rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                                        title={isAllRecordingsSelected ? "Deselect All" : "Select All"}
                                                    />
                                                </th>
                                                <th
                                                    onClick={() => handleSortRecordings('title')}
                                                    className="text-left p-3.5 text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400 transition select-none group"
                                                >
                                                    <div className="flex items-center gap-1.5">
                                                        <span>Recording</span>
                                                        {recordingsSortField === 'title' ? (
                                                            recordingsSortDirection === 'asc' ? (
                                                                <ChevronUp className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                                            ) : (
                                                                <ChevronDown className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                                            )
                                                        ) : (
                                                            <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-60 group-hover:opacity-100" />
                                                        )}
                                                    </div>
                                                </th>
                                                <th
                                                    onClick={() => handleSortRecordings('duration')}
                                                    className="text-left p-3.5 text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400 transition select-none group"
                                                >
                                                    <div className="flex items-center gap-1.5">
                                                        <span>Duration</span>
                                                        {recordingsSortField === 'duration' ? (
                                                            recordingsSortDirection === 'asc' ? (
                                                                <ChevronUp className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                                            ) : (
                                                                <ChevronDown className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                                            )
                                                        ) : (
                                                            <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-60 group-hover:opacity-100" />
                                                        )}
                                                    </div>
                                                </th>
                                                <th
                                                    onClick={() => handleSortRecordings('createdAt')}
                                                    className="text-left p-3.5 text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400 transition select-none group"
                                                >
                                                    <div className="flex items-center gap-1.5">
                                                        <span>Date</span>
                                                        {recordingsSortField === 'createdAt' ? (
                                                            recordingsSortDirection === 'asc' ? (
                                                                <ChevronUp className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                                            ) : (
                                                                <ChevronDown className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                                            )
                                                        ) : (
                                                            <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-60 group-hover:opacity-100" />
                                                        )}
                                                    </div>
                                                </th>
                                                <th
                                                    onClick={() => handleSortRecordings('fileSize')}
                                                    className="text-left p-3.5 text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400 transition select-none group"
                                                >
                                                    <div className="flex items-center gap-1.5">
                                                        <span>Size</span>
                                                        {recordingsSortField === 'fileSize' ? (
                                                            recordingsSortDirection === 'asc' ? (
                                                                <ChevronUp className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                                            ) : (
                                                                <ChevronDown className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                                            )
                                                        ) : (
                                                            <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-60 group-hover:opacity-100" />
                                                        )}
                                                    </div>
                                                </th>
                                                <th
                                                    onClick={() => handleSortRecordings('isPublic')}
                                                    className="text-left p-3.5 text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400 transition select-none group"
                                                >
                                                    <div className="flex items-center gap-1.5">
                                                        <span>Status</span>
                                                        {recordingsSortField === 'isPublic' ? (
                                                            recordingsSortDirection === 'asc' ? (
                                                                <ChevronUp className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                                            ) : (
                                                                <ChevronDown className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                                            )
                                                        ) : (
                                                            <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-60 group-hover:opacity-100" />
                                                        )}
                                                    </div>
                                                </th>
                                                <th className="text-right p-3.5 text-xs font-semibold text-slate-600 dark:text-slate-400">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                            {sortedAndFilteredRecordings.map(rec => (
                                                <tr
                                                    key={rec.id}
                                                    className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition ${
                                                        selectedRecordings.has(rec.id) ? 'bg-indigo-50/50 dark:bg-indigo-950/30' : ''
                                                    }`}
                                                >
                                                    <td className="p-3.5 text-center" onClick={(e) => e.stopPropagation()}>
                                                        <input
                                                            type="checkbox"
                                                            checked={selectedRecordings.has(rec.id)}
                                                            onChange={(e) => handleToggleRecordingSelect(rec.id, e)}
                                                            className="rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                                        />
                                                    </td>
                                                    <td className="p-3.5">
                                                        <div className="flex items-center gap-3">
                                                            <button
                                                                type="button"
                                                                onClick={() => setPreviewRecording(rec)}
                                                                className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 hover:scale-105 transition-transform"
                                                                title="Play Preview"
                                                            >
                                                                <Play className="w-4 h-4 ml-0.5 fill-current" />
                                                            </button>
                                                            <div className="min-w-0">
                                                                <p className="font-semibold text-slate-900 dark:text-white text-sm truncate max-w-xs">{rec.title}</p>
                                                                {rec.description && <p className="text-xs text-slate-400 truncate max-w-xs">{rec.description}</p>}
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="p-3.5 text-xs text-slate-600 dark:text-slate-300 font-mono">
                                                        {rec.duration ? `${Math.floor(rec.duration / 60)}m ${rec.duration % 60}s` : '--'}
                                                    </td>
                                                    <td className="p-3.5 text-xs text-slate-600 dark:text-slate-300">
                                                        {formatDate(rec.createdAt)}
                                                    </td>
                                                    <td className="p-3.5 text-xs text-slate-600 dark:text-slate-300">
                                                        {rec.fileSize ? `${(rec.fileSize / (1024 * 1024)).toFixed(1)} MB` : '--'}
                                                    </td>
                                                    <td className="p-3.5">
                                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${rec.isPublic ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>
                                                            {rec.isPublic ? 'Public' : 'Private'}
                                                        </span>
                                                    </td>
                                                    <td className="p-3.5 text-right">
                                                        <div className="flex items-center justify-end gap-1.5">
                                                            {/* Embed button removed; Edit and Delete provided */}
                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenEditRecording(rec)}
                                                                className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition"
                                                                title="Edit Recording"
                                                            >
                                                                <Edit2 className="w-4 h-4" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => { setSelectedRecordingId(rec.id); setRecordingShareModalOpen(true); }}
                                                                className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition"
                                                                title="Share"
                                                            >
                                                                <Share2 className="w-4 h-4" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleCopyRecordingLink(rec)}
                                                                className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition"
                                                                title="Copy Link"
                                                            >
                                                                {copiedRecordingId === rec.id ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                                                            </button>
                                                            {(rec.cloudinaryUrl || rec.videoUrl) && (
                                                                <a
                                                                    href={rec.cloudinaryUrl || rec.videoUrl}
                                                                    download={`recording-${rec.id}.mp4`}
                                                                    className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition"
                                                                    title="Download MP4"
                                                                >
                                                                    <Download className="w-4 h-4" />
                                                                </a>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={() => setDeleteRecordingConfirm(rec.id)}
                                                                className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition"
                                                                title="Delete"
                                                            >
                                                                <Trash2 className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>
                ) : filteredDocuments.length === 0 && (activeTab !== 'my' || folders.length === 0) ? (
                    <div className="text-center py-12">
                        <FileText className="w-12 h-12 mx-auto text-slate-300 mb-3" />
                        <p className="text-slate-500">{activeTab === 'shared' ? 'No documents shared with you' : 'No documents found'}</p>
                        {activeTab === 'my' && canUpload && (
                            <button onClick={() => setShowUpload(true)} className="btn btn-primary mt-4">Upload your first document</button>
                        )}
                    </div>
                ) : viewMode === 'grid' ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {/* Select All Bar for Grid View */}
                        <div className="col-span-full flex items-center justify-between px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                            <label className="flex items-center gap-2 cursor-pointer text-slate-700 font-semibold select-none">
                                <input
                                    type="checkbox"
                                    checked={isAllSelected()}
                                    onChange={handleSelectAll}
                                    className="w-4 h-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500 cursor-pointer"
                                />
                                <span>Select All ({sortedDocuments.length + (activeTab === 'my' ? folders.length : 0)} items)</span>
                            </label>
                            {(selectedDocs.size > 0 || selectedFolders.size > 0) && (
                                <button
                                    type="button"
                                    onClick={() => { setSelectedDocs(new Set()); setSelectedFolders(new Set()); }}
                                    className="text-xs text-slate-500 hover:text-slate-800 underline"
                                >
                                    Clear selection ({selectedDocs.size + selectedFolders.size})
                                </button>
                            )}
                        </div>

                        {/* Whiteboard Recordings Folder (Grid) - Nested inside Office Media Files */}
                        {activeTab === 'my' && isInsideOfficeMediaFolder && (
                            <div
                                className={`card p-4 hover:shadow-md transition-all border border-slate-100 bg-slate-50/50 relative ${selectedFolders.has('recordings') ? 'ring-2 ring-primary-500' : ''}`}
                            >
                                <input
                                    type="checkbox"
                                    checked={selectedFolders.has('recordings')}
                                    onChange={() => toggleFolderSelection('recordings')}
                                    className="absolute top-3 right-3 z-10 w-4 h-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500 cursor-pointer"
                                    aria-label="Select Whiteboard Recordings Folder"
                                />
                                <div
                                    className="flex items-start justify-between cursor-pointer"
                                    onClick={() => setActiveTab('recordings')}
                                >
                                    <div className="flex items-center gap-3">
                                        <div
                                            style={{ width: '40px', height: '40px', minWidth: '40px', minHeight: '40px' }}
                                            className="w-10 h-10 shrink-0 flex items-center justify-center"
                                        >
                                            <Folder style={{ width: 40, height: 40 }} className="w-10 h-10 text-yellow-400 fill-yellow-100 shrink-0" />
                                        </div>
                                        <div className="overflow-hidden">
                                            <div className="flex items-center gap-1.5">
                                                <h3 className="font-semibold text-slate-800 truncate" title="Whiteboard Recordings">🎥 Whiteboard Recordings</h3>
                                                {/* Additional information in i tag for future extension */}
                                                <span
                                                    title={`${recordings.length} recordings • Recorded canvas sessions`}
                                                    className="inline-flex items-center text-slate-400 hover:text-indigo-600 transition-colors cursor-help"
                                                >
                                                    <Info className="w-3.5 h-3.5" />
                                                </span>
                                            </div>
                                            <p className="text-xs text-slate-500 mt-0.5">
                                                {formatDate(currentFolder?.createdAt || (recordings[0]?.createdAt || new Date()))}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex gap-1 mt-3 pt-3 border-t border-slate-100">
                                    <button
                                        onClick={(e) => { e.stopPropagation(); setActiveTab('recordings'); }}
                                        className="flex-1 p-1.5 text-xs text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded flex items-center justify-center gap-1"
                                        title="View Contents"
                                    >
                                        <Eye className="w-4 h-4" />
                                    </button>
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            if (recordings.length > 0) {
                                                setShareModal(recordings[0]);
                                            } else {
                                                toast('No recordings to share yet');
                                            }
                                        }}
                                        className="p-1.5 text-slate-500 hover:text-primary-600 hover:bg-primary-50 rounded flex items-center justify-center"
                                        title="Share"
                                    >
                                        <Share2 className="w-4 h-4" />
                                    </button>
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            toast('Whiteboard Recordings is integrated into Office Media Files');
                                        }}
                                        className="p-1.5 text-slate-500 hover:text-orange-600 hover:bg-orange-50 rounded flex items-center justify-center"
                                        title="Move"
                                    >
                                        <FolderInput className="w-4 h-4" />
                                    </button>
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            toast('Whiteboard Recordings folder is managed by whiteboard sessions');
                                        }}
                                        className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded flex items-center justify-center"
                                        title="Delete"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Folders (Grid) */}
                        {activeTab === 'my' && folders.map(folder => (
                            <div
                                key={folder.id}
                                className={`card p-4 hover:shadow-md transition-all border border-slate-100 bg-slate-50/50 relative ${selectedFolders.has(folder.id) ? 'ring-2 ring-primary-500' : ''}`}
                            >
                                <input
                                    type="checkbox"
                                    checked={selectedFolders.has(folder.id)}
                                    onChange={() => toggleFolderSelection(folder.id)}
                                    className="absolute top-3 right-3 z-10 w-4 h-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                                />
                                <div className="flex items-start justify-between cursor-pointer" onClick={() => handleFolderClick(folder)}>
                                    <div className="flex items-center gap-3">
                                        {getFolderIcon(folder.name, 'lg')}
                                        <div className="overflow-hidden">
                                            <h3 className="font-semibold text-slate-800 truncate" title={folder.name}>{folder.name}</h3>
                                            <p className="text-xs text-slate-500">
                                                {folder.documentCount || 0} files • {folder.subfolderCount || 0} folders
                                                {folder.totalSizeFormatted && folder.totalSizeFormatted !== '-' && ` • ${folder.totalSizeFormatted}`}
                                            </p>
                                            {/* Share info count */}
                                            {folder.shareInfo && folder.shareInfo.length > 0 && (
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); setShareInfoModal(folder); }}
                                                    className="mt-1 inline-flex items-center gap-1 text-xs text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 px-1.5 py-0.5 rounded transition"
                                                >
                                                    <Users className="w-3 h-3" />
                                                    Shared with {folder.shareInfo.length}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                {/* Folder Actions */}
                                <div className="flex gap-1 mt-3 pt-3 border-t border-slate-100">
                                    <button
                                        onClick={(e) => { e.stopPropagation(); handlePreviewFolder(folder); }}
                                        className="flex-1 p-1.5 text-xs text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded flex items-center justify-center gap-1"
                                    >
                                        <Eye className="w-4 h-4" />
                                    </button>
                                    <button
                                        onClick={(e) => { e.stopPropagation(); handleShareFolder(folder); }}
                                        className="p-1.5 text-slate-500 hover:text-primary-600 hover:bg-primary-50 rounded flex items-center justify-center"
                                        title="Share"
                                    >
                                        <Share2 className="w-4 h-4" />
                                    </button>
                                    <button
                                        onClick={(e) => { e.stopPropagation(); handleOpenFolderMoveDialog(folder); }}
                                        className="p-1.5 text-slate-500 hover:text-orange-600 hover:bg-orange-50 rounded flex items-center justify-center"
                                        title="Move"
                                    >
                                        <FolderInput className="w-4 h-4" />
                                    </button>
                                    <button
                                        onClick={(e) => { e.stopPropagation(); handleDeleteFolder(folder); }}
                                        className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded flex items-center justify-center"
                                        title="Delete"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        ))}
                        {sortedDocuments.map(item => {
                            const doc = activeTab === 'my' ? item : item.document;
                            const shareInfo = activeTab === 'shared' ? item : null;
                            if (!doc) return null;
                            return (
                                <div key={doc.id + (shareInfo?.shareId || '')} className={`card p-4 hover:shadow-lg transition-shadow relative ${selectedDocs.has(doc.id) ? 'ring-2 ring-primary-500' : ''}`}>
                                    <input
                                        type="checkbox"
                                        checked={selectedDocs.has(doc.id)}
                                        onChange={() => toggleDocSelection(doc.id)}
                                        className="absolute top-3 right-3 z-10 w-4 h-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                                    />
                                    <div className="flex items-start gap-3">
                                        {['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(doc.fileType?.toLowerCase()) && doc.url ? (
                                            <div onClick={() => openDocumentInApp(doc, router)} className="w-12 h-12 rounded-lg bg-slate-100 flex-shrink-0 overflow-hidden border border-slate-200 cursor-pointer hover:opacity-90 transition" title="Open in Application">
                                                <img
                                                    src={doc.url}
                                                    alt={doc.name}
                                                    className="w-full h-full object-cover rounded-lg"
                                                    loading="lazy"
                                                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                                />
                                            </div>
                                        ) : (
                                            <div onClick={() => openDocumentInApp(doc, router)} className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center text-2xl flex-shrink-0 cursor-pointer hover:bg-slate-200 transition" title="Open in Application">
                                                {FILE_ICONS[doc.fileType] || FILE_ICONS.file}
                                            </div>
                                        )}
                                        <div className="flex-1 min-w-0">
                                            <h3 onClick={() => openDocumentInApp(doc, router)} className="font-semibold text-slate-900 truncate cursor-pointer hover:text-primary-600 transition" title="Open in Application">{doc.name}</h3>
                                            <p className="text-sm text-slate-500">{doc.fileType?.toUpperCase()} • {doc.fileSizeFormatted || ''}</p>
                                            {doc.category && (
                                                <span className="inline-block mt-1 px-2 py-0.5 text-xs rounded-full bg-primary-100 text-primary-700 capitalize">{doc.category}</span>
                                            )}
                                        </div>
                                    </div>

                                    {getCleanDocDescription(doc.description) && (
                                        <p className="text-sm text-slate-600 mt-3 line-clamp-2">{getCleanDocDescription(doc.description)}</p>
                                    )}

                                    {/* Share info for my documents */}
                                    {activeTab === 'my' && doc.shareCount > 0 && (
                                        <div className="mt-3 p-2 bg-emerald-50 rounded-lg text-xs">
                                            <div className="flex items-center gap-1 text-emerald-700 font-medium">
                                                <Share2 className="w-3 h-3" />
                                                Shared with {doc.shareCount} recipient{doc.shareCount > 1 ? 's' : ''}
                                            </div>
                                            <div className="mt-1 text-emerald-600 flex flex-wrap gap-1">
                                                {doc.shareInfo?.slice(0, 3).map((share, i) => (
                                                    <span key={share.id} className="inline-flex items-center px-1.5 py-0.5 bg-emerald-100 rounded text-emerald-700">
                                                        {share.type === 'class' ? '📚' : share.type === 'group' ? '👥' : '👤'} {share.targetName}
                                                    </span>
                                                ))}
                                                {doc.shareInfo?.length > 3 && (
                                                    <span className="text-emerald-500">+{doc.shareInfo.length - 3} more</span>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    {/* Shared info for shared tab */}
                                    {shareInfo && (
                                        <div className="mt-3 p-2 bg-blue-50 rounded-lg text-xs text-blue-700">
                                            <div className="flex items-center gap-1">
                                                <User className="w-3 h-3" />
                                                Shared by {shareInfo.sharedBy?.firstName} {shareInfo.sharedBy?.lastName}
                                            </div>
                                            {shareInfo.message && (
                                                <p className="mt-1 text-blue-600 italic">"{shareInfo.message}"</p>
                                            )}
                                        </div>
                                    )}

                                    <div className="flex items-center gap-2 mt-3 text-xs text-slate-400">
                                        <Clock className="w-3 h-3" />
                                        {formatDate(shareInfo ? shareInfo.sharedAt : doc.createdAt)}
                                    </div>

                                    {/* Actions */}
                                    <div className="flex flex-wrap items-center gap-1.5 mt-4 pt-3 border-t border-slate-100">
                                        <button title="Open in Application Editor" onClick={() => openDocumentInApp(doc, router)} className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition" aria-label="Open in App">
                                            <ExternalLink className="w-4 h-4" />
                                        </button>
                                        <button title="View Preview" onClick={() => setViewingDoc(doc)} className="p-1.5 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition" aria-label="View">
                                            <Eye className="w-4 h-4" />
                                        </button>
                                        <button title="Attach to AI Copilot" onClick={() => handleAttachFileToBot(doc)} className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition" aria-label="Attach to AI Copilot">
                                            <Bot className="w-4 h-4" />
                                        </button>
                                        {activeTab === 'my' && canUpload && (
                                            <>
                                                <button onClick={() => handleEdit(doc)} className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition" title="Edit Document" aria-label="Edit">
                                                    <Edit2 className="w-4 h-4" />
                                                </button>
                                                <button onClick={() => handleOpenMoveDialog(doc)} className="p-1.5 text-slate-500 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition" title="Move to Local Folder" aria-label="Move locally">
                                                    <FolderInput className="w-4 h-4" />
                                                </button>
                                                <button onClick={() => handleOpenSingleTransferToDrive(doc)} className="p-1.5 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition" title="Copy / Move to Google Drive" aria-label="Transfer to Google Drive">
                                                    <HardDriveUpload className="w-4 h-4" />
                                                </button>
                                                {doc.isPublic && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            navigator.clipboard?.writeText(`${window.location.origin}/view-document/${doc.id}`);
                                                            toast.success('Public link copied!');
                                                        }}
                                                        className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition"
                                                        title="Copy Public Link"
                                                        aria-label="Copy Public Link"
                                                    >
                                                        <Copy className="w-4 h-4" />
                                                    </button>
                                                )}
                                                <button onClick={() => handleShare(doc)} className="p-1.5 text-slate-500 hover:text-green-600 hover:bg-green-50 rounded-lg transition" title="Share Document" aria-label="Share">
                                                    <Share2 className="w-4 h-4" />
                                                </button>
                                                <button onClick={() => setDeleteDialog({ open: true, doc })} className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition" title="Delete Document" aria-label="Delete">
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                                {['pdf', 'jpg', 'jpeg', 'png', 'webp'].includes(doc.fileType?.toLowerCase()) && (
                                                    <button onClick={() => handleExtractAI(doc)} className="p-1.5 text-slate-500 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition" title="Extract AI Inventory" aria-label="Extract AI Inventory">
                                                        <Wand2 className="w-4 h-4" />
                                                    </button>
                                                )}
                                                <button onClick={() => handleOpenAnalytics(doc)} className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition" title="View Analytics" aria-label="Analytics">
                                                    <BarChart2 className="w-4 h-4" />
                                                </button>
                                            </>
                                        )}
                                        {activeTab === 'shared' && (
                                            <a title="Download Document" href={doc.url} download={doc.fileName || doc.name} target="_blank" rel="noopener noreferrer" className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition" aria-label="Download">
                                                <Download className="w-4 h-4" />
                                            </a>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    /* List View */
                    <div className="card overflow-hidden">
                        {/* Desktop Table View */}
                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full min-w-[700px]">
                                <thead className="bg-slate-50 border-b border-slate-200">
                                    <tr>
                                        <th className="w-10 p-3">
                                            <input
                                                type="checkbox"
                                                onChange={handleSelectAll}
                                                checked={isAllSelected()}
                                                className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                                            />
                                        </th>
                                        <th
                                            onClick={() => handleSort('name')}
                                            className="text-left p-3 text-sm font-semibold text-slate-700 cursor-pointer hover:bg-slate-100 select-none"
                                        >
                                            Name<SortIndicator field="name" />
                                        </th>
                                        <th
                                            onClick={() => handleSort('fileType')}
                                            className="text-left p-3 text-sm font-semibold text-slate-700 hidden md:table-cell cursor-pointer hover:bg-slate-100 select-none"
                                        >
                                            Type<SortIndicator field="fileType" />
                                        </th>
                                        <th
                                            onClick={() => handleSort('fileSize')}
                                            className="text-left p-3 text-sm font-semibold text-slate-700 hidden md:table-cell cursor-pointer hover:bg-slate-100 select-none"
                                        >
                                            Size<SortIndicator field="fileSize" />
                                        </th>
                                        {activeTab === 'my' ? (
                                            <>
                                                <th className="text-left p-3 text-sm font-semibold text-slate-700 hidden lg:table-cell">Category</th>
                                                <th className="text-left p-3 text-sm font-semibold text-slate-700 hidden lg:table-cell">Shared With</th>
                                            </>
                                        ) : (
                                            <th className="text-left p-3 text-sm font-semibold text-slate-700 hidden lg:table-cell">Shared By</th>
                                        )}
                                        <th
                                            onClick={() => handleSort('createdAt')}
                                            className="text-left p-3 text-sm font-semibold text-slate-700 hidden lg:table-cell cursor-pointer hover:bg-slate-100 select-none"
                                        >
                                            {activeTab === 'my' ? 'Uploaded' : 'Shared On'}<SortIndicator field="createdAt" />
                                        </th>
                                        <th className="text-left p-3 text-sm font-semibold text-slate-700">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {/* Whiteboard Recordings Folder (List) - Nested inside Office Media Files */}
                                    {activeTab === 'my' && isInsideOfficeMediaFolder && (
                                        <tr
                                            onClick={() => setActiveTab('recordings')}
                                            className={`border-b border-slate-100 hover:bg-slate-50 cursor-pointer group ${selectedFolders.has('recordings') ? 'bg-primary-50' : ''}`}
                                        >
                                            <td className="p-3">
                                                <input
                                                    type="checkbox"
                                                    checked={selectedFolders.has('recordings')}
                                                    onChange={() => toggleFolderSelection('recordings')}
                                                    className="rounded border-slate-300 text-primary-600 focus:ring-primary-500 cursor-pointer"
                                                    aria-label="Select Whiteboard Recordings Folder"
                                                    onClick={(e) => e.stopPropagation()}
                                                />
                                            </td>
                                            <td className="p-3">
                                                <div className="flex items-center gap-3">
                                                    <Folder className="w-6 h-6 text-yellow-400 fill-yellow-100 shrink-0" />
                                                    <div className="flex items-center gap-1.5">
                                                        <p className="font-medium text-slate-900 group-hover:text-primary-600 transition-colors">
                                                            🎥 Whiteboard Recordings
                                                        </p>
                                                        {/* Additional information in i tag for future extension */}
                                                        <span
                                                            title={`${recordings.length} recordings • Recorded canvas sessions`}
                                                            className="inline-flex items-center text-slate-400 hover:text-indigo-600 transition-colors cursor-help"
                                                        >
                                                            <Info className="w-3.5 h-3.5" />
                                                        </span>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="p-3 text-sm text-slate-600 hidden md:table-cell">Folder</td>
                                            <td className="p-3 text-sm text-slate-600 hidden md:table-cell">{recordings.length} items</td>
                                            {activeTab === 'my' && (
                                                <>
                                                    <td className="p-3 hidden lg:table-cell">
                                                        <span className="px-2 py-1 text-xs font-medium bg-slate-100 text-slate-600 rounded-full">
                                                            Folder
                                                        </span>
                                                    </td>
                                                    <td className="p-3 hidden lg:table-cell">
                                                        <span className="text-xs text-slate-400">—</span>
                                                    </td>
                                                </>
                                            )}
                                            <td className="p-3 text-sm text-slate-600 hidden lg:table-cell">
                                                {formatDate(currentFolder?.createdAt || (recordings[0]?.createdAt || new Date()))}
                                            </td>
                                            <td className="p-3">
                                                <div className="flex gap-1">
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); setActiveTab('recordings'); }}
                                                        className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded"
                                                        title="View Contents"
                                                    >
                                                        <Eye className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            if (recordings.length > 0) {
                                                                setShareModal(recordings[0]);
                                                            } else {
                                                                toast('No recordings to share yet');
                                                            }
                                                        }}
                                                        className="p-1.5 text-slate-400 hover:text-primary-600 hover:bg-primary-50 rounded"
                                                        title="Share"
                                                    >
                                                        <Share2 className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            toast('Whiteboard Recordings is integrated into Office Media Files');
                                                        }}
                                                        className="p-1.5 text-slate-400 hover:text-orange-600 hover:bg-orange-50 rounded"
                                                        title="Move"
                                                    >
                                                        <FolderInput className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            toast('Whiteboard Recordings folder is managed by whiteboard sessions');
                                                        }}
                                                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                                                        title="Delete"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    )}

                                    {/* Folders (List) */}
                                    {activeTab === 'my' && folders.map(folder => (
                                        <tr key={folder.id}
                                            className={`border-b border-slate-100 hover:bg-slate-50 cursor-pointer group ${selectedFolders.has(folder.id) ? 'bg-primary-50' : ''}`}
                                        >
                                            <td className="p-3">
                                                <input
                                                    type="checkbox"
                                                    checked={selectedFolders.has(folder.id)}
                                                    onChange={() => toggleFolderSelection(folder.id)}
                                                    className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                                                    onClick={(e) => e.stopPropagation()}
                                                />
                                            </td>
                                            <td className="p-3" onClick={() => handleFolderClick(folder)}>
                                                <div className="flex items-center gap-3">
                                                    {getFolderIcon(folder.name, 'sm')}
                                                    <div>
                                                        <p className="font-medium text-slate-900 group-hover:text-primary-600 transition-colors">{folder.name}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="p-3 text-sm text-slate-600 hidden md:table-cell">Folder</td>
                                            <td className="p-3 text-sm text-slate-600 hidden md:table-cell">{folder.totalSizeFormatted || '-'}</td>
                                            {activeTab === 'my' && (
                                                <>
                                                    <td className="p-3 hidden lg:table-cell">
                                                        <span className="px-2 py-1 text-xs font-medium bg-slate-100 text-slate-600 rounded-full">
                                                            Folder
                                                        </span>
                                                    </td>
                                                    <td className="p-3 hidden lg:table-cell">
                                                        {folder.shareInfo && folder.shareInfo.length > 0 ? (
                                                            <button
                                                                onClick={(e) => { e.stopPropagation(); setShareInfoModal(folder); }}
                                                                className="inline-flex items-center gap-1 text-xs text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 px-2 py-1 rounded transition"
                                                            >
                                                                <Users className="w-3 h-3" />
                                                                {folder.shareInfo.length}
                                                            </button>
                                                        ) : (
                                                            <span className="text-xs text-slate-400">—</span>
                                                        )}
                                                    </td>
                                                </>
                                            )}
                                            <td className="p-3 text-sm text-slate-600 hidden lg:table-cell">{formatDate(folder.createdAt)}</td>
                                            <td className="p-3">
                                                <div className="flex gap-1">
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); handlePreviewFolder(folder); }}
                                                        className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded"
                                                        title="View Contents"
                                                    >
                                                        <Eye className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); handleShareFolder(folder); }}
                                                        className="p-1.5 text-slate-400 hover:text-primary-600 hover:bg-primary-50 rounded"
                                                        title="Share"
                                                    >
                                                        <Share2 className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); handleOpenFolderMoveDialog(folder); }}
                                                        className="p-1.5 text-slate-400 hover:text-orange-600 hover:bg-orange-50 rounded"
                                                        title="Move"
                                                    >
                                                        <FolderInput className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); handleDeleteFolder(folder); }}
                                                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                                                        title="Delete"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}

                                    {sortedDocuments.map(item => {
                                        const doc = activeTab === 'my' ? item : item.document;
                                        const shareInfo = activeTab === 'shared' ? item : null;
                                        if (!doc) return null;
                                        return (
                                            <tr key={doc.id + (shareInfo?.shareId || '')} className={`border-b border-slate-100 hover:bg-slate-50 ${selectedDocs.has(doc.id) ? 'bg-primary-50' : ''}`}>
                                                <td className="p-3" onClick={(e) => e.stopPropagation()}>
                                                    <input
                                                        type="checkbox"
                                                        checked={selectedDocs.has(doc.id)}
                                                        onChange={() => toggleDocSelection(doc.id)}
                                                        className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                                                    />
                                                </td>
                                                <td className="p-3">
                                                    <div className="flex items-center gap-3">
                                                        {['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(doc.fileType?.toLowerCase()) && doc.url ? (
                                                            <div onClick={() => openDocumentInApp(doc, router)} className="w-8 h-8 rounded-md bg-slate-100 flex-shrink-0 overflow-hidden border border-slate-200 cursor-pointer hover:opacity-90 transition" title="Open in Application">
                                                                <img
                                                                    src={doc.url}
                                                                    alt={doc.name}
                                                                    className="w-full h-full object-cover rounded-md"
                                                                    loading="lazy"
                                                                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                                                />
                                                            </div>
                                                        ) : (
                                                            <span onClick={() => openDocumentInApp(doc, router)} className="text-xl cursor-pointer hover:scale-110 transition inline-block" title="Open in Application">{FILE_ICONS[doc.fileType] || FILE_ICONS.file}</span>
                                                        )}
                                                        <div>
                                                            <p onClick={() => openDocumentInApp(doc, router)} className="font-medium text-slate-900 cursor-pointer hover:text-primary-600 transition" title="Open in Application">{doc.name}</p>
                                                            {getCleanDocDescription(doc.description) && <p className="text-xs text-slate-500 truncate max-w-xs">{getCleanDocDescription(doc.description)}</p>}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="p-3 text-sm text-slate-600 hidden md:table-cell">{doc.fileType?.toUpperCase()}</td>
                                                <td className="p-3 text-sm text-slate-600 hidden md:table-cell">{doc.fileSizeFormatted || ''}</td>
                                                {activeTab === 'my' ? (
                                                    <>
                                                        <td className="p-3 hidden lg:table-cell">
                                                            {doc.category && <span className="px-2 py-0.5 text-xs rounded-full bg-primary-100 text-primary-700 capitalize">{doc.category}</span>}
                                                        </td>
                                                        <td className="p-3 hidden lg:table-cell">
                                                            {doc.shareCount > 0 ? (
                                                                <button
                                                                    onClick={() => setShareInfoModal(doc)}
                                                                    className="inline-flex items-center gap-1 text-xs text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 px-2 py-1 rounded transition"
                                                                >
                                                                    <Users className="w-3 h-3" />
                                                                    {doc.shareCount}
                                                                </button>
                                                            ) : (
                                                                <span className="text-xs text-slate-400">—</span>
                                                            )}
                                                        </td>
                                                    </>
                                                ) : (
                                                    <td className="p-3 text-sm text-slate-600 hidden lg:table-cell">
                                                        {shareInfo?.sharedBy?.firstName} {shareInfo?.sharedBy?.lastName}
                                                    </td>
                                                )}
                                                <td className="p-3 text-sm text-slate-500 hidden lg:table-cell">{formatDate(shareInfo ? shareInfo.sharedAt : doc.createdAt)}</td>
                                                <td className="p-3">
                                                    <div className="flex items-center gap-1">
                                                        <button onClick={() => openDocumentInApp(doc, router)} className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition" title="Open in Application Editor" aria-label="Open in App">
                                                            <ExternalLink className="w-4 h-4" />
                                                        </button>
                                                        <button onClick={() => setViewingDoc(doc)} className="p-1.5 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition" title="View Preview" aria-label="View">
                                                            <Eye className="w-4 h-4" />
                                                        </button>
                                                        <button onClick={() => handleAttachFileToBot(doc)} className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition" title="Attach to AI Copilot" aria-label="Attach to AI Copilot">
                                                            <Bot className="w-4 h-4" />
                                                        </button>
                                                        {activeTab === 'my' && canUpload && (
                                                            <>
                                                                <button onClick={() => handleEdit(doc)} className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition" title="Edit Document" aria-label="Edit">
                                                                    <Edit2 className="w-4 h-4" />
                                                                </button>
                                                                <button onClick={() => handleOpenMoveDialog(doc)} className="p-1.5 text-slate-500 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition" title="Move to Local Folder" aria-label="Move locally">
                                                                    <FolderInput className="w-4 h-4" />
                                                                </button>
                                                                <button onClick={() => handleOpenSingleTransferToDrive(doc)} className="p-1.5 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition" title="Copy / Move to Google Drive" aria-label="Transfer to Google Drive">
                                                                    <HardDriveUpload className="w-4 h-4" />
                                                                </button>
                                                                {doc.isPublic && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            navigator.clipboard?.writeText(`${window.location.origin}/view-document/${doc.id}`);
                                                                            toast.success('Public link copied!');
                                                                        }}
                                                                        className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition"
                                                                        title="Copy Public Link"
                                                                        aria-label="Copy Public Link"
                                                                    >
                                                                        <Copy className="w-4 h-4" />
                                                                    </button>
                                                                )}
                                                                <button onClick={() => handleShare(doc)} className="p-1.5 text-slate-500 hover:text-green-600 hover:bg-green-50 rounded-lg transition" title="Share Document" aria-label="Share">
                                                                    <Share2 className="w-4 h-4" />
                                                                </button>
                                                                <button onClick={() => setDeleteDialog({ open: true, doc })} className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition" title="Delete Document" aria-label="Delete">
                                                                    <Trash2 className="w-4 h-4" />
                                                                </button>
                                                                {['pdf', 'jpg', 'jpeg', 'png', 'webp'].includes(doc.fileType?.toLowerCase()) && (
                                                                    <button onClick={() => handleExtractAI(doc)} className="p-1.5 text-slate-500 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition" title="Extract AI Inventory" aria-label="Extract AI Inventory">
                                                                        <Wand2 className="w-4 h-4" />
                                                                    </button>
                                                                )}
                                                                <button onClick={() => handleOpenAnalytics(doc)} className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition" title="View Analytics" aria-label="Analytics">
                                                                    <BarChart2 className="w-4 h-4" />
                                                                </button>
                                                            </>
                                                        )}
                                                        {activeTab === 'shared' && (
                                                            <a href={doc.url} download={doc.fileName || doc.name} target="_blank" rel="noopener noreferrer" className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition" title="Download Document" aria-label="Download">
                                                                <Download className="w-4 h-4" />
                                                            </a>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* Mobile Collapsible Records View */}
                        <div className="md:hidden divide-y divide-slate-100">
                            {/* Whiteboard Recordings Folder (Mobile Collapsible Records) - Nested inside Office Media Files */}
                            {activeTab === 'my' && isInsideOfficeMediaFolder && (() => {
                                const isExpanded = expandedMobileDocId === 'folder-recordings';
                                return (
                                    <div key="mob-folder-recordings" className={`p-4 bg-white hover:bg-slate-50 transition ${selectedFolders.has('recordings') ? 'bg-primary-50/60' : ''}`}>
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex items-start gap-3 flex-1 min-w-0" onClick={() => setActiveTab('recordings')}>
                                                <input
                                                    type="checkbox"
                                                    checked={selectedFolders.has('recordings')}
                                                    onChange={() => toggleFolderSelection('recordings')}
                                                    onClick={(e) => e.stopPropagation()}
                                                    className="mt-1 rounded border-slate-300 text-primary-600 focus:ring-primary-500 shrink-0"
                                                    aria-label="Select Whiteboard Recordings"
                                                />
                                                <Folder className="w-8 h-8 text-yellow-500 fill-yellow-100 shrink-0 mt-0.5" />
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center gap-1.5">
                                                        <p className="font-semibold text-slate-900 truncate">🎥 Whiteboard Recordings</p>
                                                        {/* Additional information in i tag for future extension */}
                                                        <span
                                                            title={`${recordings.length} recordings • Recorded canvas sessions`}
                                                            className="inline-flex items-center text-slate-400 hover:text-indigo-600 transition-colors cursor-help"
                                                        >
                                                            <Info className="w-3.5 h-3.5" />
                                                        </span>
                                                    </div>
                                                    <p className="text-xs text-slate-500 mt-0.5">
                                                        {formatDate(currentFolder?.createdAt || (recordings[0]?.createdAt || new Date()))}
                                                    </p>
                                                </div>
                                            </div>
                                            <button
                                                onClick={() => setExpandedMobileDocId(isExpanded ? null : 'folder-recordings')}
                                                className={`py-1.5 px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition ${isExpanded ? 'bg-primary-100 text-primary-700' : 'bg-slate-100 text-slate-700'}`}
                                            >
                                                Options
                                                {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                            </button>
                                        </div>

                                        {/* Collapsible Action Tray */}
                                        {isExpanded && (
                                            <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2">
                                                <button
                                                    onClick={() => setActiveTab('recordings')}
                                                    className="flex items-center justify-center gap-1.5 p-2 rounded-xl text-xs font-medium bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                                >
                                                    <Eye className="w-3.5 h-3.5" /> View Contents
                                                </button>
                                                <button
                                                    onClick={() => {
                                                        if (recordings.length > 0) {
                                                            setShareModal(recordings[0]);
                                                        } else {
                                                            toast('No recordings to share yet');
                                                        }
                                                    }}
                                                    className="flex items-center justify-center gap-1.5 p-2 rounded-xl text-xs font-medium bg-blue-50 text-blue-700 hover:bg-blue-100"
                                                >
                                                    <Share2 className="w-3.5 h-3.5" /> Share
                                                </button>
                                                <button
                                                    onClick={() => toast('Whiteboard Recordings is integrated into Office Media Files')}
                                                    className="flex items-center justify-center gap-1.5 p-2 rounded-xl text-xs font-medium bg-orange-50 text-orange-700 hover:bg-orange-100"
                                                >
                                                    <FolderInput className="w-3.5 h-3.5" /> Move
                                                </button>
                                                <button
                                                    onClick={() => toast('Whiteboard Recordings folder is managed by whiteboard sessions')}
                                                    className="flex items-center justify-center gap-1.5 p-2 rounded-xl text-xs font-medium bg-rose-50 text-rose-700 hover:bg-rose-100"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" /> Delete
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                );
                            })()}

                            {/* Folders (Mobile Collapsible Records) */}
                            {activeTab === 'my' && folders.map(folder => {
                                const isExpanded = expandedMobileDocId === `folder-${folder.id}`;
                                return (
                                    <div key={`mob-folder-${folder.id}`} className={`p-4 bg-white hover:bg-slate-50 transition ${selectedFolders.has(folder.id) ? 'bg-primary-50/60' : ''}`}>
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex items-start gap-3 flex-1 min-w-0" onClick={() => handleFolderClick(folder)}>
                                                <input
                                                    type="checkbox"
                                                    checked={selectedFolders.has(folder.id)}
                                                    onChange={() => toggleFolderSelection(folder.id)}
                                                    onClick={(e) => e.stopPropagation()}
                                                    className="mt-1 rounded border-slate-300 text-primary-600 focus:ring-primary-500 shrink-0"
                                                />
                                                {getFolderIcon(folder.name, 'sm')}
                                                <div className="min-w-0 flex-1">
                                                    <p className="font-semibold text-slate-900 truncate">{folder.name}</p>
                                                    <p className="text-xs text-slate-500 mt-0.5">
                                                        {folder.documentCount || 0} files • {folder.totalSizeFormatted || '-'}
                                                    </p>
                                                </div>
                                            </div>
                                            <button
                                                onClick={() => setExpandedMobileDocId(isExpanded ? null : `folder-${folder.id}`)}
                                                className={`py-1.5 px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition ${isExpanded ? 'bg-primary-100 text-primary-700' : 'bg-slate-100 text-slate-700'}`}
                                            >
                                                Options
                                                {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                            </button>
                                        </div>

                                        {/* Collapsible Action Tray */}
                                        {isExpanded && (
                                            <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2">
                                                <button
                                                    onClick={() => handlePreviewFolder(folder)}
                                                    className="flex items-center justify-center gap-1.5 p-2 rounded-xl text-xs font-medium bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                                >
                                                    <Eye className="w-3.5 h-3.5" /> View Contents
                                                </button>
                                                <button
                                                    onClick={() => handleShareFolder(folder)}
                                                    className="flex items-center justify-center gap-1.5 p-2 rounded-xl text-xs font-medium bg-blue-50 text-blue-700 hover:bg-blue-100"
                                                >
                                                    <Share2 className="w-3.5 h-3.5" /> Share
                                                </button>
                                                <button
                                                    onClick={() => handleOpenFolderMoveDialog(folder)}
                                                    className="flex items-center justify-center gap-1.5 p-2 rounded-xl text-xs font-medium bg-orange-50 text-orange-700 hover:bg-orange-100"
                                                >
                                                    <FolderInput className="w-3.5 h-3.5" /> Move
                                                </button>
                                                <button
                                                    onClick={() => handleDeleteFolder(folder)}
                                                    className="flex items-center justify-center gap-1.5 p-2 rounded-xl text-xs font-medium bg-rose-50 text-rose-700 hover:bg-rose-100"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" /> Delete
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}

                            {/* Documents (Mobile Collapsible Records) */}
                            {sortedDocuments.map(item => {
                                const doc = activeTab === 'my' ? item : item.document;
                                const shareInfo = activeTab === 'shared' ? item : null;
                                if (!doc) return null;
                                const isExpanded = expandedMobileDocId === `doc-${doc.id}`;

                                return (
                                    <div key={`mob-doc-${doc.id}`} className={`p-4 bg-white hover:bg-slate-50 transition ${selectedDocs.has(doc.id) ? 'bg-primary-50/60' : ''}`}>
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex items-start gap-3 flex-1 min-w-0">
                                                <input
                                                    type="checkbox"
                                                    checked={selectedDocs.has(doc.id)}
                                                    onChange={() => toggleDocSelection(doc.id)}
                                                    className="mt-1 rounded border-slate-300 text-primary-600 focus:ring-primary-500 shrink-0"
                                                />
                                                {['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(doc.fileType?.toLowerCase()) && doc.url ? (
                                                    <div className="w-10 h-10 rounded-lg bg-slate-100 shrink-0 overflow-hidden border border-slate-200">
                                                        <img
                                                            src={doc.url}
                                                            alt={doc.name}
                                                            className="w-full h-full object-cover rounded-lg"
                                                            loading="lazy"
                                                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                                        />
                                                    </div>
                                                ) : (
                                                    <span className="text-2xl shrink-0">{FILE_ICONS[doc.fileType] || FILE_ICONS.file}</span>
                                                )}
                                                <div className="min-w-0 flex-1">
                                                    <p className="font-semibold text-slate-900 truncate" title={doc.name}>{doc.name}</p>
                                                    <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500 flex-wrap">
                                                        <span className="font-mono uppercase bg-slate-100 px-1.5 py-0.5 rounded text-[10px]">{doc.fileType}</span>
                                                        <span>{doc.fileSizeFormatted || ''}</span>
                                                        <span>•</span>
                                                        <span>{formatDate(shareInfo ? shareInfo.sharedAt : doc.createdAt)}</span>
                                                    </div>
                                                    {getCleanDocDescription(doc.description) && <p className="text-xs text-slate-500 truncate mt-1">{getCleanDocDescription(doc.description)}</p>}
                                                </div>
                                            </div>

                                            <button
                                                onClick={() => setExpandedMobileDocId(isExpanded ? null : `doc-${doc.id}`)}
                                                className={`py-1.5 px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition shrink-0 ${isExpanded ? 'bg-primary-100 text-primary-700' : 'bg-slate-100 text-slate-700'}`}
                                            >
                                                Options
                                                {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                            </button>
                                        </div>

                                        {/* Collapsible Action Tray */}
                                        {isExpanded && (
                                            <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap gap-2">
                                                <button
                                                    onClick={() => openDocumentInApp(doc, router)}
                                                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 flex-1 min-w-[90px]"
                                                >
                                                    <ExternalLink className="w-3.5 h-3.5" /> Open in App
                                                </button>
                                                <button
                                                    onClick={() => setViewingDoc(doc)}
                                                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 flex-1 min-w-[90px]"
                                                >
                                                    <Eye className="w-3.5 h-3.5" /> View
                                                </button>
                                                <button
                                                    onClick={() => handleAttachFileToBot(doc)}
                                                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 flex-1 min-w-[90px]"
                                                >
                                                    <Bot className="w-3.5 h-3.5" /> Attach to Bot
                                                </button>
                                                {activeTab === 'my' && canUpload && (
                                                    <>
                                                        <button
                                                            onClick={() => handleEdit(doc)}
                                                            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 flex-1 min-w-[90px]"
                                                        >
                                                            <Edit2 className="w-3.5 h-3.5" /> Edit
                                                        </button>
                                                        <button
                                                            onClick={() => handleOpenMoveDialog(doc)}
                                                            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-orange-50 text-orange-700 hover:bg-orange-100 flex-1 min-w-[90px]"
                                                        >
                                                            <FolderInput className="w-3.5 h-3.5" /> Move
                                                        </button>
                                                        <button
                                                            onClick={() => handleOpenSingleTransferToDrive(doc)}
                                                            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 flex-1 min-w-[90px]"
                                                        >
                                                            <HardDriveUpload className="w-3.5 h-3.5" /> To Drive
                                                        </button>
                                                        {doc.isPublic && (
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    navigator.clipboard?.writeText(`${window.location.origin}/view-document/${doc.id}`);
                                                                    toast.success('Public link copied!');
                                                                }}
                                                                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                                                title="Copy Public Link"
                                                            >
                                                                <Copy className="w-3.5 h-3.5" />
                                                            </button>
                                                        )}
                                                        <button
                                                            onClick={() => handleShare(doc)}
                                                            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-green-50 text-green-700 hover:bg-green-100 flex-1 min-w-[90px]"
                                                        >
                                                            <Share2 className="w-3.5 h-3.5" /> Share
                                                        </button>
                                                        <button
                                                            onClick={() => setDeleteDialog({ open: true, doc })}
                                                            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100 flex-1 min-w-[90px]"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" /> Delete
                                                        </button>
                                                        {['pdf', 'jpg', 'jpeg', 'png', 'webp'].includes(doc.fileType?.toLowerCase()) && (
                                                            <button
                                                                onClick={() => handleExtractAI(doc)}
                                                                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-purple-50 text-purple-700 hover:bg-purple-100 flex-1 min-w-[110px]"
                                                            >
                                                                <Wand2 className="w-3.5 h-3.5" /> AI Extract
                                                            </button>
                                                        )}
                                                        <button
                                                            onClick={() => handleOpenAnalytics(doc)}
                                                            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 flex-1 min-w-[90px]"
                                                        >
                                                            <BarChart2 className="w-3.5 h-3.5" /> Analytics
                                                        </button>
                                                    </>
                                                )}
                                                {activeTab === 'shared' && (
                                                    <a
                                                        href={doc.url}
                                                        download={doc.fileName || doc.name}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-primary-50 text-primary-700 hover:bg-primary-100 flex-1 min-w-[100px]"
                                                    >
                                                        <Download className="w-3.5 h-3.5" /> Download
                                                    </a>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )
            }

            {/* Upload Modal */}
            {
                showUpload && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                        <div className="bg-white rounded-2xl max-w-md w-full">
                            <div className="p-6 border-b border-slate-200 flex items-center justify-between">
                                <h3 className="text-xl font-semibold">Upload {uploadMode === 'folder' ? 'Folder' : 'Document'}</h3>
                                <button onClick={() => { setShowUpload(false); setUploadMode('file'); setUploadFiles([]); setUploadFile(null); }} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
                            </div>
                            <div className="p-6 space-y-4">
                                {/* Mode Toggle */}
                                <div className="flex gap-2 p-1 bg-slate-100 rounded-lg">
                                    <button
                                        onClick={() => { setUploadMode('file'); setUploadFiles([]); }}
                                        className={`flex-1 py-2 px-3 rounded-md text-sm font-medium transition-all ${uploadMode === 'file' ? 'bg-white shadow text-primary-600' : 'text-slate-600 hover:text-slate-900'}`}
                                    >
                                        <FileText className="w-4 h-4 inline mr-1" /> File
                                    </button>
                                    <button
                                        onClick={() => { setUploadMode('folder'); setUploadFile(null); }}
                                        className={`flex-1 py-2 px-3 rounded-md text-sm font-medium transition-all ${uploadMode === 'folder' ? 'bg-white shadow text-primary-600' : 'text-slate-600 hover:text-slate-900'}`}
                                    >
                                        <Folder className="w-4 h-4 inline mr-1" /> Folder
                                    </button>
                                </div>

                                {/* File/Folder Drop Zone */}
                                {uploadMode === 'file' ? (
                                    <div
                                        className={`border-2 border-dashed rounded-xl p-6 text-center ${uploadFile ? 'border-emerald-300 bg-emerald-50' : 'border-slate-300'}`}
                                        onDragOver={(e) => e.preventDefault()}
                                        onDrop={(e) => { e.preventDefault(); handleFileSelect({ target: { files: e.dataTransfer.files } }); }}
                                    >
                                        {uploadFile ? (
                                            <div className="flex items-center gap-3 min-w-0">
                                                <span className="text-3xl shrink-0">{FILE_ICONS[uploadFile.name.split('.').pop()] || FILE_ICONS.file}</span>
                                                <div className="text-left flex-1 min-w-0">
                                                    <p className="font-medium truncate" title={uploadFile.name}>{uploadFile.name}</p>
                                                    <p className="text-sm text-slate-500">{(uploadFile.size / 1024 / 1024).toFixed(2)} MB</p>
                                                </div>
                                                <button onClick={() => setUploadFile(null)} className="text-red-500 shrink-0"><X className="w-5 h-5" /></button>
                                            </div>
                                        ) : (
                                            <label className="cursor-pointer">
                                                <Upload className="w-10 h-10 mx-auto text-slate-400 mb-2" />
                                                <p className="text-slate-600">Drag & drop or click to select</p>
                                                <p className="text-xs text-slate-400 mt-1">PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, CSV, TXT, Images, Audio/Video • Max 100MB</p>
                                                <input type="file" className="hidden" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.jpg,.jpeg,.png,.gif,.webp,.svg,.mp3,.wav,.mp4,.webm,.zip" onChange={handleFileSelect} />
                                            </label>
                                        )}
                                    </div>
                                ) : (
                                    <div
                                        className={`border-2 border-dashed rounded-xl p-6 text-center ${uploadFiles.length > 0 ? 'border-emerald-300 bg-emerald-50' : 'border-slate-300'}`}
                                    >
                                        {uploadFiles.length > 0 ? (
                                            <div className="flex items-center gap-3 min-w-0">
                                                <Folder className="w-10 h-10 text-yellow-500 fill-yellow-100 shrink-0" />
                                                <div className="text-left flex-1 min-w-0">
                                                    <p className="font-medium truncate">{(uploadFiles[0].webkitRelativePath || '').split('/')[0] || 'Folder'}</p>
                                                    <p className="text-sm text-slate-500">{uploadFiles.length} files</p>
                                                </div>
                                                <button onClick={() => setUploadFiles([])} className="text-red-500 shrink-0"><X className="w-5 h-5" /></button>
                                            </div>
                                        ) : (
                                            <label className="cursor-pointer">
                                                <FolderPlus className="w-10 h-10 mx-auto text-slate-400 mb-2" />
                                                <p className="text-slate-600">Click to select a folder</p>
                                                <p className="text-xs text-slate-400 mt-1">All files in the folder will be uploaded</p>
                                                <input
                                                    type="file"
                                                    className="hidden"
                                                    webkitdirectory=""
                                                    directory=""
                                                    multiple
                                                    onChange={handleFolderSelect}
                                                />
                                            </label>
                                        )}
                                    </div>
                                )}

                                {/* Form fields - only show name for file mode */}
                                {uploadMode === 'file' && (
                                    <div>
                                        <label className="label">Name</label>
                                        <input type="text" value={uploadData.name} onChange={(e) => setUploadData({ ...uploadData, name: e.target.value })} className="input" placeholder="Document name" />
                                    </div>
                                )}
                                {uploadMode === 'file' && (
                                    <div>
                                        <label className="label">Description</label>
                                        <textarea value={uploadData.description} onChange={(e) => setUploadData({ ...uploadData, description: e.target.value })} className="input" rows={2} placeholder="Optional description" />
                                    </div>
                                )}
                                <div>
                                    <label className="label">Category</label>
                                    <select value={uploadData.category} onChange={(e) => setUploadData({ ...uploadData, category: e.target.value })} className="input">
                                        <option value="">Select category</option>
                                        {CATEGORIES.slice(1).map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                                    </select>
                                </div>
                                <label className="flex items-center gap-2">
                                    <input type="checkbox" checked={uploadData.isPublic} onChange={(e) => setUploadData({ ...uploadData, isPublic: e.target.checked })} className="rounded" />
                                    <span className="text-sm text-slate-700">Make publicly shareable</span>
                                </label>

                                <div className="flex gap-3 pt-2">
                                    <button onClick={() => { setShowUpload(false); setUploadMode('file'); setUploadFiles([]); setUploadFile(null); }} disabled={uploading} className="btn btn-secondary flex-1">Cancel</button>
                                    <button
                                        onClick={handleUpload}
                                        disabled={uploading || (uploadMode === 'file' ? !uploadFile : uploadFiles.length === 0)}
                                        className="btn btn-primary flex-1 relative overflow-hidden"
                                    >
                                        {uploading ? (
                                            <div className="flex items-center justify-center gap-2">
                                                {/* Circular Progress */}
                                                <div className="relative w-5 h-5">
                                                    <svg className="w-5 h-5 transform -rotate-90" viewBox="0 0 20 20">
                                                        <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-20" />
                                                        <circle
                                                            cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="2"
                                                            strokeDasharray={`${uploadProgress * 0.5} 50`}
                                                            className="transition-all duration-300"
                                                        />
                                                    </svg>
                                                </div>
                                                <span>{uploadProgress}%</span>
                                                {getUploadTimeRemaining() && (
                                                    <span className="text-xs opacity-75">• {getUploadTimeRemaining()}</span>
                                                )}
                                            </div>
                                        ) : 'Upload'}
                                    </button>
                                </div>

                                {/* Progress Bar */}
                                {uploading && (
                                    <div className="mt-2">
                                        <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-primary-600 transition-all duration-300 ease-out"
                                                style={{ width: `${uploadProgress}%` }}
                                            />
                                        </div>
                                        <p className="text-xs text-slate-500 mt-1 text-center">
                                            {uploadMode === 'folder' && uploadCurrentFile ? `Uploading: ${uploadCurrentFile}` : 'Uploading...'} {uploadProgress}% {getUploadTimeRemaining()}
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )
            }

            {/* View/Preview Modal */}
            {viewingDoc && (
                <MediaPreviewModal
                    file={{
                        ...viewingDoc,
                        name: viewingDoc.fileName || viewingDoc.name,
                        fileSize: viewingDoc.fileSize || viewingDoc.size
                    }}
                    onClose={() => setViewingDoc(null)}
                    onAttachToBot={(f, text) => handleAttachFileToBot(f || viewingDoc, text)}
                    onDownload={async (f) => {
                        const dlUrl = f?.url || viewingDoc?.url;
                        const dlName = f?.fileName || f?.name || viewingDoc?.fileName || viewingDoc?.name || 'download';
                        if (dlUrl) {
                            try {
                                const res = await fetch(dlUrl);
                                if (!res.ok) throw new Error('Download request failed');
                                const blob = await res.blob();
                                const url = window.URL.createObjectURL(blob);
                                const link = document.createElement('a');
                                link.href = url;
                                link.download = dlName;
                                document.body.appendChild(link);
                                link.click();
                                document.body.removeChild(link);
                                window.URL.revokeObjectURL(url);
                            } catch (_) {
                                const link = document.createElement('a');
                                link.href = dlUrl;
                                link.download = dlName;
                                document.body.appendChild(link);
                                link.click();
                                document.body.removeChild(link);
                            }
                        }
                    }}
                />
            )}

            {/* Edit Modal */}
            {
                editingDoc && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                        <div className="bg-white rounded-2xl max-w-md w-full">
                            <div className="p-6 border-b border-slate-200 flex items-center justify-between">
                                <h3 className="text-xl font-semibold">Edit Document</h3>
                                <button onClick={() => setEditingDoc(null)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
                            </div>
                            <div className="p-6 space-y-4">
                                <div>
                                    <label className="label">Name</label>
                                    <input type="text" value={editData.name} onChange={(e) => setEditData({ ...editData, name: e.target.value })} className="input" />
                                </div>
                                <div>
                                    <label className="label">Description</label>
                                    <textarea value={editData.description} onChange={(e) => setEditData({ ...editData, description: e.target.value })} className="input" rows={3} />
                                </div>
                                <div>
                                    <label className="label">Category</label>
                                    <select value={editData.category} onChange={(e) => setEditData({ ...editData, category: e.target.value })} className="input">
                                        <option value="">No category</option>
                                        {CATEGORIES.slice(1).map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                                    </select>
                                </div>

                                {/* File replacement */}
                                <div>
                                    <label className="label">Replace File (optional)</label>
                                    <div className="border-2 border-dashed border-slate-200 rounded-lg p-3 text-center">
                                        {editFile ? (
                                            <div className="flex items-center justify-between">
                                                <span className="text-sm text-slate-700">{editFile.name}</span>
                                                <button onClick={() => setEditFile(null)} className="text-red-500 hover:text-red-700">
                                                    <X className="w-4 h-4" />
                                                </button>
                                            </div>
                                        ) : (
                                            <label className="cursor-pointer">
                                                <input
                                                    type="file"
                                                    className="hidden"
                                                    onChange={(e) => setEditFile(e.target.files[0])}
                                                />
                                                <div className="text-slate-500 text-sm">
                                                    <Upload className="w-5 h-5 mx-auto mb-1" />
                                                    Click to select new file
                                                </div>
                                            </label>
                                        )}
                                    </div>
                                    <p className="text-xs text-slate-400 mt-1">Current: {editingDoc?.fileName}</p>
                                </div>

                                <label className="flex items-center gap-2">
                                    <input type="checkbox" checked={editData.isPublic} onChange={(e) => setEditData({ ...editData, isPublic: e.target.checked })} className="rounded" />
                                    <span className="text-sm text-slate-700">Make publicly shareable</span>
                                </label>
                                <div className="flex gap-3 pt-2">
                                    <button onClick={() => setEditingDoc(null)} className="btn btn-secondary flex-1">Cancel</button>
                                    <button onClick={handleSaveEdit} className="btn btn-primary flex-1">{editFile ? 'Replace & Save' : 'Save Changes'}</button>
                                </div>
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Share Modal */}
            {
                (sharingDoc || sharingFolder) && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                        <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col">
                            <div className="p-6 border-b border-slate-200 flex items-center justify-between flex-shrink-0">
                                <h3 className="text-xl font-semibold">Share {sharingFolder ? 'Folder' : 'Document'}</h3>
                                <button onClick={() => { setSharingDoc(null); setSharingFolder(null); }} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
                            </div>

                            {/* Share Mode Tabs - Only show link tab for documents */}
                            <div className="flex border-b border-slate-200 px-6">
                                {sharingDoc && (
                                    <button
                                        onClick={() => setShareMode('link')}
                                        className={`py-3 px-4 text-sm font-medium border-b-2 transition ${shareMode === 'link' ? 'border-primary-600 text-primary-600' : 'border-transparent text-slate-500'}`}
                                    >
                                        <QrCode className="w-4 h-4 inline mr-2" />Public Link
                                    </button>
                                )}
                                <button
                                    onClick={() => { setShareMode('target'); setShareTargetType(''); setShareSearch(''); }}
                                    className={`py-3 px-4 text-sm font-medium border-b-2 transition ${shareMode === 'target' ? 'border-primary-600 text-primary-600' : 'border-transparent text-slate-500'}`}
                                >
                                    <Users className="w-4 h-4 inline mr-2" />Share with...
                                </button>
                            </div>

                            <div className="p-6 space-y-4 overflow-y-auto flex-1">
                                {shareMode === 'link' && sharingDoc ? (
                                    <>
                                        {!sharingDoc?.isPublic ? (
                                            <div className="text-center py-6 text-slate-600 bg-slate-50 rounded-lg">
                                                <div className="mb-3">
                                                    <QrCode className="w-10 h-10 mx-auto text-slate-400" />
                                                </div>
                                                <p className="font-medium text-slate-800">Restricted Access</p>
                                                <p className="text-sm mt-1 mb-4">This document is not accessible via a public link.</p>
                                                <button 
                                                    onClick={() => handleMakePublic(true)}
                                                    className="btn btn-primary"
                                                >
                                                    <Check className="w-4 h-4 inline mr-2" /> Anyone with link
                                                </button>
                                            </div>
                                        ) : (
                                            <>
                                                {qrCodeUrl && (
                                                    <div className="text-center mb-4">
                                                        <img src={qrCodeUrl} alt="QR Code" className="mx-auto rounded-lg shadow-sm border border-slate-100" />
                                                    </div>
                                                )}
                                                <div className="flex gap-2">
                                                    <input
                                                        type="text"
                                                        value={`${window.location.origin}/view-document/${sharingDoc?.id}`}
                                                        readOnly
                                                        className="input flex-1 text-sm"
                                                    />
                                                    <button title="Direct Download Link" onClick={copyShareLink} className="btn btn-primary">
                                                        {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                                                    </button>
                                                </div>
                                                <a
                                                    href={sharingDoc?.url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="btn btn-secondary w-full"
                                                >
                                                    <Download className="w-5 h-5 mr-2" /> Download Document
                                                </a>
                                                <div className="mt-4 pt-4 border-t border-slate-100 flex justify-between items-center">
                                                    <span className="text-sm text-slate-500">Public access is turned on</span>
                                                    <button 
                                                        onClick={() => handleMakePublic(false)}
                                                        className="text-sm text-red-600 hover:text-red-700 font-medium"
                                                    >
                                                        Remove public access
                                                    </button>
                                                </div>
                                            </>
                                        )}
                                    </>
                                ) : (
                                    <>
                                        {/* Step 1: Select Type */}
                                        {!shareTargetType ? (
                                            <div className="space-y-3">
                                                <p className="text-sm text-slate-500">Select who you want to share with:</p>
                                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                                    <button
                                                        onClick={() => setShareTargetType('class')}
                                                        className="p-4 border-2 border-slate-200 rounded-xl hover:border-primary-400 hover:bg-primary-50 transition text-center"
                                                    >
                                                        <UsersRound className="w-8 h-8 mx-auto text-primary-600 mb-2" />
                                                        <span className="text-sm font-medium">Classes</span>
                                                        <p className="text-xs text-slate-500 mt-1">{availableClasses.length} available</p>
                                                    </button>
                                                    <button
                                                        onClick={() => setShareTargetType('group')}
                                                        className="p-4 border-2 border-slate-200 rounded-xl hover:border-primary-400 hover:bg-primary-50 transition text-center"
                                                    >
                                                        <Users className="w-8 h-8 mx-auto text-emerald-600 mb-2" />
                                                        <span className="text-sm font-medium">Groups</span>
                                                        <p className="text-xs text-slate-500 mt-1">{availableGroups.length} available</p>
                                                    </button>
                                                    <button
                                                        onClick={() => setShareTargetType('student')}
                                                        className="p-4 border-2 border-slate-200 rounded-xl hover:border-primary-400 hover:bg-primary-50 transition text-center"
                                                    >
                                                        <GraduationCap className="w-8 h-8 mx-auto text-blue-600 mb-2" />
                                                        <span className="text-sm font-medium">Students</span>
                                                        <p className="text-xs text-slate-500 mt-1">{availableStudents.length} available</p>
                                                    </button>
                                                    <button
                                                        onClick={() => setShareTargetType('instructor')}
                                                        className="p-4 border-2 border-slate-200 rounded-xl hover:border-primary-400 hover:bg-primary-50 transition text-center"
                                                    >
                                                        <User className="w-8 h-8 mx-auto text-amber-600 mb-2" />
                                                        <span className="text-sm font-medium">Instructors</span>
                                                        <p className="text-xs text-slate-500 mt-1">{availableInstructors.length} available</p>
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            /* Step 2: Show list with search */
                                            <div className="space-y-3">
                                                <div className="flex items-center justify-between gap-2">
                                                    <button
                                                        onClick={() => { setShareTargetType(''); setShareSearch(''); }}
                                                        className="text-sm text-primary-600 hover:underline flex items-center gap-1 flex-shrink-0"
                                                    >
                                                        ← Back
                                                    </button>
                                                    <span className="text-sm font-semibold capitalize truncate">
                                                        {shareTargetType === 'class' ? 'Classes' : shareTargetType === 'group' ? 'Groups' : shareTargetType === 'student' ? 'Students' : 'Instructors/Admins'}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={toggleSelectAllCurrentType}
                                                        className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium flex items-center gap-1.5 transition flex-shrink-0 border border-slate-200"
                                                        title={isAllCurrentTypeSelected() ? 'Deselect All visible' : 'Select All visible'}
                                                    >
                                                        <CheckCheck className="w-3.5 h-3.5 text-primary-600" />
                                                        <span>{isAllCurrentTypeSelected() ? 'Deselect All' : 'Select All'}</span>
                                                    </button>
                                                </div>

                                                {/* Search Box */}
                                                <div className="relative">
                                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                                    <input
                                                        type="text"
                                                        value={shareSearch}
                                                        onChange={(e) => setShareSearch(e.target.value)}
                                                        placeholder={`Search ${shareTargetType}s...`}
                                                        className="input pl-9 w-full text-sm"
                                                    />
                                                </div>

                                                {/* List based on type */}
                                                <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg">
                                                    {shareTargetType === 'class' && (
                                                        availableClasses
                                                            .filter(cls => {
                                                                const name = cls?.name || `Grade ${cls?.gradeLevel || ''}-${cls?.section || ''}`;
                                                                return name.toLowerCase().includes((shareSearch || '').toLowerCase());
                                                            })
                                                            .map(cls => (
                                                                <label key={cls.id} className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-0">
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={shareTargets.some(t => t.type === 'class' && t.id === cls.id)}
                                                                        onChange={() => toggleShareTarget('class', cls.id)}
                                                                        className="rounded text-primary-600"
                                                                    />
                                                                    <span className="text-sm">{cls?.name || `Grade ${cls?.gradeLevel || ''}-${cls?.section || ''}`}</span>
                                                                </label>
                                                            ))
                                                    )}
                                                    {shareTargetType === 'group' && (
                                                        availableGroups.length === 0 ? (
                                                            <div className="p-4 text-center text-slate-500 text-sm">
                                                                No groups found. Create groups in class settings first.
                                                            </div>
                                                        ) : (
                                                            availableGroups
                                                                .filter(grp => (grp?.name || '').toLowerCase().includes((shareSearch || '').toLowerCase()))
                                                                .map(grp => (
                                                                    <label key={grp.id} className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-0">
                                                                        <input
                                                                            type="checkbox"
                                                                            checked={shareTargets.some(t => t.type === 'group' && t.id === grp.id)}
                                                                            onChange={() => toggleShareTarget('group', grp.id)}
                                                                            className="rounded text-primary-600"
                                                                        />
                                                                        <div>
                                                                            <span className="text-sm">{grp?.name || 'Group'}</span>
                                                                            <span className="text-xs text-slate-400 ml-2">({grp?.className || 'Group'})</span>
                                                                        </div>
                                                                    </label>
                                                                ))
                                                        )
                                                    )}
                                                    {shareTargetType === 'instructor' && (
                                                        availableInstructors
                                                            .filter(usr => `${usr?.firstName || ''} ${usr?.lastName || ''}`.toLowerCase().includes((shareSearch || '').toLowerCase()))
                                                            .map(usr => (
                                                                <label key={usr.id} className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-0">
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={shareTargets.some(t => (t.type === 'instructor' || t.type === 'admin') && t.id === usr.id)}
                                                                        onChange={() => toggleShareTarget((usr?.role === 'admin' || usr?.role === 'principal') ? 'admin' : 'instructor', usr.id)}
                                                                        className="rounded text-primary-600"
                                                                    />
                                                                    <span className="text-sm">{usr?.firstName || ''} {usr?.lastName || ''}</span>
                                                                    <span className="text-xs text-slate-400 capitalize">({usr?.role || 'instructor'})</span>
                                                                </label>
                                                            ))
                                                    )}
                                                    {shareTargetType === 'student' && (
                                                        availableStudents.length === 0 ? (
                                                            <div className="p-4 text-center text-slate-500 text-sm">
                                                                No students found.
                                                            </div>
                                                        ) : (
                                                            availableStudents
                                                                .filter(stu => `${stu?.firstName || ''} ${stu?.lastName || ''} ${stu?.email || ''} ${stu?.studentId || stu?.admissionNumber || ''}`.toLowerCase().includes((shareSearch || '').toLowerCase()))
                                                                .map(stu => (
                                                                    <label key={stu.id} className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-0">
                                                                        <input
                                                                            type="checkbox"
                                                                            checked={shareTargets.some(t => t.type === 'student' && t.id === stu.id)}
                                                                            onChange={() => toggleShareTarget('student', stu.id)}
                                                                            className="rounded text-primary-600"
                                                                        />
                                                                        <div className="flex-1">
                                                                            <span className="text-sm">{stu?.firstName || ''} {stu?.lastName || ''}</span>
                                                                            {(stu?.studentId || stu?.admissionNumber) && (
                                                                                <span className="text-xs text-slate-400 ml-2">({stu?.studentId || stu?.admissionNumber})</span>
                                                                            )}
                                                                        </div>
                                                                    </label>
                                                                ))
                                                        )
                                                    )}
                                                </div>
                                            </div>
                                        )}

                                        {/* Message */}
                                        {shareTargetType && (
                                            <div>
                                                <label className="label">Message (optional)</label>
                                                <textarea
                                                    value={shareMessage}
                                                    onChange={(e) => setShareMessage(e.target.value)}
                                                    placeholder="Add a note to recipients..."
                                                    className="input w-full"
                                                    rows={2}
                                                />
                                            </div>
                                        )}

                                        {/* Permission & Expiry */}
                                        {shareTargetType && (
                                            <div className="grid grid-cols-2 gap-4 mt-4 mb-4">
                                                <div>
                                                    <label className="label">Permission</label>
                                                    <select
                                                        value={sharePermission}
                                                        onChange={(e) => setSharePermission(e.target.value)}
                                                        className="input w-full"
                                                    >
                                                        <option value="view">View Only</option>
                                                        <option value="download">View & Download</option>
                                                    </select>
                                                </div>
                                                <div>
                                                    <label className="label">Expires At (Optional)</label>
                                                    <input
                                                        type="datetime-local"
                                                        value={shareExpiresAt}
                                                        onChange={(e) => setShareExpiresAt(e.target.value)}
                                                        className="input w-full"
                                                    />
                                                </div>
                                            </div>
                                        )}

                                        {/* Selected Count Summary */}
                                        {shareTargets.length > 0 && (
                                            <div className="bg-slate-50 rounded-lg p-3">
                                                <p className="text-sm font-medium text-slate-700 mb-2">Selected Recipients ({shareTargets.length}):</p>
                                                <div className="flex flex-wrap gap-2">
                                                    {/* Count by type */}
                                                    {['class', 'group', 'student', 'instructor', 'admin'].map(type => {
                                                        const count = shareTargets.filter(t => t.type === type).length;
                                                        if (count === 0) return null;
                                                        const labels = { class: 'Classes', group: 'Groups', student: 'Students', instructor: 'Instructors', admin: 'Admins' };
                                                        const colors = { class: 'bg-primary-100 text-primary-700', group: 'bg-emerald-100 text-emerald-700', student: 'bg-blue-100 text-blue-700', instructor: 'bg-amber-100 text-amber-700', admin: 'bg-purple-100 text-purple-700' };
                                                        return (
                                                            <span key={type} className={`px-2 py-1 text-xs rounded-full font-medium ${colors[type]}`}>
                                                                {count} {labels[type]}
                                                            </span>
                                                        );
                                                    })}
                                                </div>
                                                {/* List selected names */}
                                                <div className="mt-2 text-xs text-slate-500 max-h-20 overflow-y-auto">
                                                    {shareTargets.map((t, i) => {
                                                        let name = '';
                                                        // First check shareInfo for already-shared items (has the name already)
                                                        const existingShare = sharingDoc?.shareInfo?.find(s => s.type === t.type && s.targetId === t.id);
                                                        if (existingShare) {
                                                            name = existingShare.targetName || t.id;
                                                        } else if (t.type === 'class') {
                                                            const cls = (availableClasses || []).find(c => c.id === t.id);
                                                            name = cls ? (cls.name || `Grade ${cls.gradeLevel}-${cls.section}`) : t.id;
                                                        } else if (t.type === 'group') {
                                                            const grp = (availableGroups || []).find(g => g.id === t.id);
                                                            name = grp ? `${grp.name || 'Group'} (${grp.className || ''})` : t.id;
                                                        } else if (t.type === 'student') {
                                                            const stu = (availableStudents || []).find(s => s.id === t.id);
                                                            name = stu ? `${stu.firstName || ''} ${stu.lastName || ''}`.trim() || t.id : t.id;
                                                        } else {
                                                            const usr = (availableInstructors || []).find(u => u.id === t.id);
                                                            name = usr ? `${usr.firstName || ''} ${usr.lastName || ''}`.trim() || t.id : t.id;
                                                        }
                                                        return <span key={i}>{i > 0 ? ', ' : ''}{name}</span>;
                                                    })}
                                                </div>
                                            </div>
                                        )}

                                        {/* Share Button */}
                                        <button
                                            onClick={handleShareSubmit}
                                            disabled={shareTargets.length === 0 || sharingLoading}
                                            className="btn btn-primary w-full"
                                        >
                                            {sharingLoading ? 'Sharing...' : `Share with ${shareTargets.length} recipient(s)`}
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                )
            }


            {/* Share Info Popup Modal */}
            {
                shareInfoModal && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShareInfoModal(null)}>
                        <div className="bg-white rounded-2xl max-w-md w-full max-h-[85vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
                            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                                <h3 className="text-lg font-semibold">Shared With</h3>
                                <button onClick={() => setShareInfoModal(null)} className="text-slate-400 hover:text-slate-600">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                            <div className="p-4 overflow-y-auto flex-1 min-h-0">
                                <p className="text-sm text-slate-600 mb-3">"{shareInfoModal.name}" is shared with:</p>
                                <div className="space-y-2">
                                    {shareInfoModal.shareInfo?.map((share, i) => (
                                        <div key={share.id || i} className="flex items-center gap-3 p-2 bg-slate-50 rounded-lg">
                                            <span className="text-lg">
                                                {share.type === 'class' ? '📚' : share.type === 'group' ? '👥' : '👤'}
                                            </span>
                                            <div className="flex-1">
                                                <p className="text-sm font-medium text-slate-900">{share.name || share.targetName}</p>
                                                <div className="flex gap-2 items-center flex-wrap mt-1">
                                                    <span className="text-xs text-slate-500 capitalize">{share.type}</span>
                                                    <span className="text-xs px-2 py-0.5 bg-slate-100 rounded-full text-slate-600 capitalize">
                                                        {share.permission || 'download'}
                                                    </span>
                                                    {share.expiresAt && (
                                                        <span className="text-xs px-2 py-0.5 bg-amber-100 rounded-full text-amber-700">
                                                            Expires: {formatDateTime(share.expiresAt)}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                    {(!shareInfoModal.shareInfo || shareInfoModal.shareInfo.length === 0) && (
                                        <p className="text-sm text-slate-400 text-center py-4">No shares found</p>
                                    )}
                                </div>
                            </div>
                            <div className="p-4 border-t border-slate-200 bg-slate-50">
                                <button title="Edit Sharing" onClick={() => {
                                    setShareInfoModal(null);
                                    // Check if this is a folder (has shareInfo array directly from folder query) or document
                                    if (shareInfoModal.documentCount !== undefined || shareInfoModal.subfolderCount !== undefined) {
                                        handleShareFolder(shareInfoModal);
                                    } else {
                                        handleShare(shareInfoModal);
                                    }
                                }} className="btn btn-primary w-full text-sm">
                                    <Share2 className="w-4 h-4" /> Edit Sharing
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Folder Preview Modal */}
            {
                folderPreview && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setFolderPreview(null)}>
                        <div className="bg-white rounded-2xl max-w-lg w-full max-h-[70vh] overflow-hidden" onClick={(e) => e.stopPropagation()}>
                            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                                <div className="flex items-center gap-3">
                                    <Folder className="w-6 h-6 text-yellow-400 fill-yellow-100" />
                                    <div>
                                        <h3 className="text-lg font-semibold">{folderPreview.folder.name}</h3>
                                        <p className="text-xs text-slate-500">
                                            {folderPreview.documents.length} files • {folderPreview.subfolders.length} folders
                                        </p>
                                    </div>
                                </div>
                                <button onClick={() => setFolderPreview(null)} className="text-slate-400 hover:text-slate-600">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                            <div className="p-4 overflow-y-auto max-h-[calc(70vh-140px)]">
                                {/* Subfolders */}
                                {folderPreview.subfolders.length > 0 && (
                                    <div className="mb-4">
                                        <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Folders</p>
                                        <div className="space-y-1">
                                            {folderPreview.subfolders.map(subfolder => (
                                                <div key={subfolder.id} className="flex items-center gap-3 p-2 bg-slate-50 rounded-lg hover:bg-slate-100 cursor-pointer"
                                                    onClick={() => { setFolderPreview(null); handleFolderClick(subfolder); }}
                                                >
                                                    <Folder className="w-5 h-5 text-yellow-400 fill-yellow-100" />
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-sm font-medium text-slate-900 truncate">{subfolder.name}</p>
                                                        <p className="text-xs text-slate-500">{subfolder.documentCount || 0} files</p>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                {/* Documents */}
                                {folderPreview.documents.length > 0 && (
                                    <div>
                                        <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Files</p>
                                        <div className="space-y-1">
                                            {folderPreview.documents.map(doc => (
                                                <div key={doc.id} className="flex items-center justify-between gap-3 p-2 bg-slate-50 rounded-lg hover:bg-slate-100 cursor-pointer"
                                                    onClick={() => { setFolderPreview(null); setViewingDoc(doc); }}
                                                >
                                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                                        <span className="text-xl shrink-0">{FILE_ICONS[doc.fileType] || FILE_ICONS.file}</span>
                                                        <div className="flex-1 min-w-0">
                                                            <p className="text-sm font-medium text-slate-900 truncate">{doc.name}</p>
                                                            <p className="text-xs text-slate-500">{doc.fileType?.toUpperCase()} • {doc.fileSizeFormatted || ''}</p>
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => { e.stopPropagation(); setFolderPreview(null); openDocumentInApp(doc, router); }}
                                                        className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-white rounded-lg transition shrink-0"
                                                        title="Open in Application Editor"
                                                    >
                                                        <ExternalLink className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                {/* Empty state */}
                                {folderPreview.subfolders.length === 0 && folderPreview.documents.length === 0 && (
                                    <p className="text-sm text-slate-400 text-center py-8">This folder is empty</p>
                                )}
                            </div>
                            <div className="p-4 border-t border-slate-200 bg-slate-50">
                                <button onClick={() => { setFolderPreview(null); handleFolderClick(folderPreview.folder); }} className="btn btn-primary w-full text-sm">
                                    <Folder className="w-4 h-4" /> Open Folder
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Create Folder Modal */}
            {
                showCreateFolder && (
                    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                        <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
                            <div className="p-4 border-b flex justify-between items-center bg-slate-50">
                                <h3 className="font-bold text-lg">Create New Folder</h3>
                                <button onClick={() => setShowCreateFolder(false)} className="text-slate-400 hover:text-slate-600">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                            <form onSubmit={handleCreateFolder} className="p-4 space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Folder Name *</label>
                                    <input
                                        type="text"
                                        value={newFolderName}
                                        onChange={(e) => setNewFolderName(e.target.value)}
                                        className="input w-full"
                                        placeholder="e.g. Project Docs"
                                        autoFocus
                                    />
                                </div>
                                <div className="flex justify-end gap-3 pt-2">
                                    <button
                                        type="button"
                                        onClick={() => setShowCreateFolder(false)}
                                        className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium"
                                        disabled={!newFolderName.trim()}
                                    >
                                        Create Folder
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )
            }



            {/* Move Modal */}
            {
                moveDialog.open && (
                    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                        <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden flex flex-col max-h-[80vh]">
                            <div className="p-4 border-b flex justify-between items-center bg-slate-50">
                                <h3 className="font-bold text-lg">Move {moveDialog.folder ? 'Folder' : 'Document'}</h3>
                                <button onClick={() => setMoveDialog({ open: false, doc: null, folder: null })} className="text-slate-400 hover:text-slate-600">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                            <div className="p-4 bg-slate-50 border-b flex items-center justify-between">
                                <div className="flex items-center gap-2 text-sm text-slate-600 font-medium">
                                    <Folder className="w-4 h-4" />
                                    {moveCurrentFolder ? moveCurrentFolder.name : 'My Documents'}
                                </div>
                                {moveCurrentFolder && (
                                    <button title="Up" onClick={handleMoveUp} className="text-sm bg-white border px-2 py-1 rounded hover:bg-slate-50 flex items-center justify-center gap-1">
                                        <CornerUpLeft className="w-4 h-4" />
                                    </button>
                                )}
                            </div>
                            <div className="flex-1 overflow-y-auto p-2">
                                {moveFolders.filter(f => f.id !== moveDialog.folder?.id).length === 0 ? (
                                    <div className="text-center py-8 text-slate-500 text-sm">No folders here</div>
                                ) : (
                                    <div className="space-y-1">
                                        {moveFolders.filter(f => f.id !== moveDialog.folder?.id).map(folder => (
                                            <div
                                                key={folder.id}
                                                onClick={() => handleMoveNavigate(folder)}
                                                className="flex items-center gap-3 p-3 rounded-lg hover:bg-slate-100 cursor-pointer"
                                            >
                                                <Folder className="w-5 h-5 text-yellow-500 fill-yellow-100" />
                                                <span className="text-sm font-medium text-slate-700">{folder.name}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <div className="p-4 border-t flex justify-end gap-3">
                                <button
                                    onClick={() => setMoveDialog({ open: false, doc: null, folder: null })}
                                    className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleMoveSubmit}
                                    className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium disabled:opacity-50"
                                    disabled={
                                        (moveDialog.doc && moveDialog.doc.folderId === (moveCurrentFolder ? moveCurrentFolder.id : null)) ||
                                        (moveDialog.folder && moveDialog.folder.parentId === (moveCurrentFolder ? moveCurrentFolder.id : null))
                                    }
                                >
                                    Move Here
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Delete Confirm */}
            <ConfirmDialog
                isOpen={deleteDialog.open}
                onClose={() => setDeleteDialog({ open: false, doc: null })}
                onConfirm={handleDelete}
                title="Delete Document"
                message={`Are you sure you want to delete "${deleteDialog.doc?.name}"? This cannot be undone.`}
                confirmText="Delete"
                type="danger"
            />
            {/* AI Extraction Modal */}
            {aiExtractDoc && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col">
                        <div className="p-6 border-b border-slate-200 flex items-center justify-between flex-shrink-0">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-purple-100 text-purple-600 rounded-lg">
                                    <Wand2 className="w-6 h-6" />
                                </div>
                                <div>
                                    <h3 className="text-xl font-semibold">AI Inventory Extraction</h3>
                                    <p className="text-sm text-slate-500">Extracting from: {aiExtractDoc.name}</p>
                                </div>
                            </div>
                            <button onClick={() => setAiExtractDoc(null)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
                        </div>
                        
                        <div className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between gap-4">
                            <div className="flex items-center gap-3">
                                <label className="text-sm font-medium text-slate-700 whitespace-nowrap">Extraction Engine:</label>
                                <select 
                                    value={aiEngine} 
                                    onChange={(e) => setAiEngine(e.target.value)}
                                    disabled={aiExtracting}
                                    className="input text-sm py-1.5"
                                >
                                    <option value="gemini">Gemini 2.0 Flash (Recommended)</option>
                                    <option value="ocr">OCR.space (Text Parser)</option>
                                    <option value="groq">Groq (Llama 3.2 Vision)</option>
                                </select>
                            </div>
                            {aiExtractData && !aiExtracting && (
                                <button title="Re-extract" onClick={handleReExtractAI} className="btn btn-secondary text-sm py-1.5 flex items-center justify-center gap-2">
                                    <RotateCcw className="w-5 h-5" />
                                </button>
                            )}
                        </div>

                        <div className="p-6 overflow-auto flex-1 bg-slate-50">
                            {aiExtracting ? (
                                <div className="flex flex-col items-center justify-center h-64 text-center">
                                    <div className="w-12 h-12 border-4 border-purple-200 border-t-purple-600 rounded-full animate-spin mb-4"></div>
                                    <h4 className="text-lg font-medium text-slate-800">Extracting Data...</h4>
                                    <p className="text-slate-500 mt-2 max-w-sm">Gemini AI is analyzing the document to extract computer systems, monitors, and UPS serial numbers.</p>
                                </div>
                            ) : aiExtractData ? (
                                <div className="space-y-4">
                                    <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-slate-200">
                                        <p className="text-slate-700">Successfully extracted <span className="font-bold text-primary-600">{aiExtractData.length}</span> items.</p>
                                        <p className="text-sm text-slate-500">Please review the extracted items before saving.</p>
                                    </div>
                                    <div className="overflow-x-auto bg-white rounded-xl border border-slate-200 shadow-sm">
                                        <table className="w-full text-left">
                                            <thead className="bg-slate-50 border-b border-slate-200">
                                                <tr>
                                                    <th className="p-3 text-sm font-semibold text-slate-700">Serial No. (System)</th>
                                                    <th className="p-3 text-sm font-semibold text-slate-700">Monitor Serial</th>
                                                    <th className="p-3 text-sm font-semibold text-slate-700">UPS Serial</th>
                                                    <th className="p-3 text-sm font-semibold text-slate-700">Lab</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {aiExtractData.map((item, index) => (
                                                    <tr key={index} className="border-b border-slate-100 hover:bg-slate-50">
                                                        <td className="p-3 text-slate-800 font-medium">{item.serialNumber || '-'}</td>
                                                        <td className="p-3 text-slate-600">{item.monitorSerial || '-'}</td>
                                                        <td className="p-3 text-slate-600">{item.upsSerial || '-'}</td>
                                                        <td className="p-3">
                                                            <span className="px-2 py-1 bg-slate-100 text-slate-700 rounded text-sm">
                                                                {item.labName || 'Unknown'}
                                                            </span>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                        {aiExtractData.length === 0 && (
                                            <div className="p-8 text-center text-slate-500">No items could be extracted from this document.</div>
                                        )}
                                    </div>
                                </div>
                            ) : null}
                        </div>

                        {!aiExtracting && aiExtractData && (
                            <div className="p-4 border-t border-slate-200 bg-white flex justify-end gap-3 flex-shrink-0">
                                <button onClick={() => setAiExtractDoc(null)} className="btn btn-secondary">Cancel</button>
                                <button title="Save Inventory" onClick={handleSaveAIExtraction} className="btn btn-primary bg-purple-600 hover:bg-purple-700 flex items-center justify-center gap-2">
                                    <Check className="w-5 h-5" />
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}
            {/* Analytics Modal */}
            {
                analyticsDoc && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setAnalyticsDoc(null)}>
                        <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
                            <div className="p-6 border-b border-slate-200 flex items-center justify-between">
                                <div>
                                    <h3 className="text-xl font-semibold">Document Analytics</h3>
                                    <p className="text-sm text-slate-500">Analytics for: {analyticsDoc.name}</p>
                                </div>
                                <button onClick={() => setAnalyticsDoc(null)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
                            </div>
                            <div className="p-6 overflow-y-auto flex-1 bg-slate-50">
                                {analyticsLoading ? (
                                    <div className="text-center py-12 text-slate-500">Loading analytics...</div>
                                ) : analyticsData ? (
                                    <div className="space-y-6">
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                            <div className="bg-white p-4 rounded-xl border border-slate-200">
                                                <p className="text-sm text-slate-500 mb-1">Total Views</p>
                                                <p className="text-3xl font-bold text-slate-900">{analyticsData.totalViews}</p>
                                            </div>
                                            <div className="bg-white p-4 rounded-xl border border-slate-200">
                                                <p className="text-sm text-slate-500 mb-1">Unique Viewers</p>
                                                <p className="text-3xl font-bold text-slate-900">{analyticsData.uniqueViewers}</p>
                                            </div>
                                            <div className="bg-white p-4 rounded-xl border border-slate-200">
                                                <p className="text-sm text-slate-500 mb-1">Avg Watch Time</p>
                                                <p className="text-3xl font-bold text-slate-900">{Math.round(analyticsData.averageWatchTime || 0)}s</p>
                                            </div>
                                        </div>
                                        
                                        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                                            <div className="p-4 border-b border-slate-200 font-semibold">Recent Views</div>
                                            <div className="overflow-x-auto">
                                                <table className="w-full text-left text-sm">
                                                    <thead className="bg-slate-50 text-slate-500">
                                                        <tr>
                                                            <th className="p-3">Viewer</th>
                                                            <th className="p-3">Viewed At</th>
                                                            <th className="p-3">IP Address</th>
                                                            <th className="p-3">Device</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {analyticsData.recentViews?.length > 0 ? (
                                                            analyticsData.recentViews.map(view => (
                                                                <tr key={view.id} className="border-b border-slate-100 last:border-0">
                                                                    <td className="p-3">
                                                                        {view.user ? `${view.user.firstName} ${view.user.lastName}` : 'Anonymous'}
                                                                    </td>
                                                                    <td className="p-3">{formatDate(view.viewedAt)}</td>
                                                                    <td className="p-3 font-mono text-xs">{view.ipAddress || '-'}</td>
                                                                    <td className="p-3">{view.userAgent ? view.userAgent.split(' ')[0] : '-'}</td>
                                                                </tr>
                                                            ))
                                                        ) : (
                                                            <tr>
                                                                <td colSpan="4" className="p-4 text-center text-slate-500">No views recorded yet</td>
                                                            </tr>
                                                        )}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="text-center py-12 text-slate-500">Failed to load data</div>
                                )}
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Move/Copy to Google Drive Modal */}
            <MoveCopyToDriveModal
                isOpen={showMoveToDriveModal}
                onClose={() => setShowMoveToDriveModal(false)}
                selectedDocuments={docsForDriveTransfer}
                onSuccess={() => {
                    loadDocuments();
                    setSelectedDocs(new Set());
                }}
            />

            {/* Whiteboard Recording Share Modal */}
            <RecordingShareModal
                isOpen={recordingShareModalOpen}
                onClose={() => {
                    setRecordingShareModalOpen(false);
                    setSelectedRecordingId(null);
                }}
                onShare={handleShareRecording}
                recordingId={selectedRecordingId}
            />

            {/* Whiteboard Recording Preview Player Modal */}
            {previewRecording && (
                <div 
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200"
                    onClick={() => setPreviewRecording(null)}
                >
                    <div 
                        className="bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden max-w-3xl w-full flex flex-col"
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between p-4 border-b border-slate-800 text-white">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <Film className="w-5 h-5 text-indigo-400 shrink-0" />
                                <h3 className="font-bold text-sm truncate">{previewRecording.title}</h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setPreviewRecording(null)}
                                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Player */}
                        <div className="bg-black flex items-center justify-center max-h-[65vh]">
                            <video
                                src={previewRecording.cloudinaryUrl || previewRecording.videoUrl}
                                controls
                                autoPlay
                                className="w-full max-h-[65vh] object-contain"
                            />
                        </div>

                        {/* Footer Actions */}
                        <div className="p-3.5 bg-slate-850 flex items-center justify-between border-t border-slate-800 gap-2">
                            <div className="text-xs text-slate-400">
                                {previewRecording.duration ? `${Math.floor(previewRecording.duration / 60)}m ${previewRecording.duration % 60}s` : ''} • {formatDate(previewRecording.createdAt)}
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        const rec = previewRecording;
                                        setPreviewRecording(null);
                                        handleOpenEditRecording(rec);
                                    }}
                                    className="btn btn-primary text-xs flex items-center gap-1.5 py-1.5 px-3 rounded-xl"
                                    title="Edit Recording Details"
                                >
                                    <Edit2 className="w-3.5 h-3.5" />
                                    <span>Edit</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleCopyRecordingLink(previewRecording)}
                                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs flex items-center gap-1.5 transition"
                                >
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Copy Link</span>
                                </button>
                                {(previewRecording.cloudinaryUrl || previewRecording.videoUrl) && (
                                    <a
                                        href={previewRecording.cloudinaryUrl || previewRecording.videoUrl}
                                        download={`recording-${previewRecording.id}.mp4`}
                                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs flex items-center gap-1.5 transition"
                                    >
                                        <Download className="w-3.5 h-3.5" />
                                        <span>Download</span>
                                    </a>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Recording Confirmation Modal (Supports Single & Bulk) */}
            {deleteRecordingConfirm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="bg-white dark:bg-slate-850 p-6 rounded-2xl max-w-sm w-full border border-slate-200 dark:border-slate-800 shadow-2xl">
                        <div className="flex items-center gap-3 text-rose-600 mb-3">
                            <Trash2 className="w-6 h-6" />
                            <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                {deleteRecordingConfirm === 'BULK' || Array.isArray(deleteRecordingConfirm)
                                    ? `Delete ${Array.isArray(deleteRecordingConfirm) ? deleteRecordingConfirm.length : selectedRecordings.size} Recordings?`
                                    : 'Delete Recording?'}
                            </h3>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
                            {deleteRecordingConfirm === 'BULK' || Array.isArray(deleteRecordingConfirm)
                                ? `Are you sure you want to permanently delete these ${Array.isArray(deleteRecordingConfirm) ? deleteRecordingConfirm.length : selectedRecordings.size} selected recordings? This action cannot be undone.`
                                : 'Are you sure you want to permanently delete this whiteboard recording? This action cannot be undone.'}
                        </p>
                        <div className="flex justify-end gap-2.5">
                            <button
                                type="button"
                                onClick={() => setDeleteRecordingConfirm(null)}
                                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => handleDeleteRecording(deleteRecordingConfirm)}
                                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition shadow-xs"
                            >
                                Delete
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Edit Recording Modal */}
            {editingRecording && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
                    <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
                        <div className="flex items-center justify-between p-4 border-b border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-2">
                                <Edit2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                                <h3 className="text-base font-bold text-slate-900 dark:text-white">Edit Recording</h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEditingRecording(null)}
                                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <form onSubmit={handleSaveRecordingEdit} className="p-4 space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                    Recording Title <span className="text-rose-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={editRecordingTitle}
                                    onChange={(e) => setEditRecordingTitle(e.target.value)}
                                    placeholder="e.g. Physics Chapter 3 Lecture"
                                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                    Description
                                </label>
                                <textarea
                                    rows={3}
                                    value={editRecordingDescription}
                                    onChange={(e) => setEditRecordingDescription(e.target.value)}
                                    placeholder="Optional notes or description about this session..."
                                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                                />
                            </div>
                            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                                <div>
                                    <p className="text-xs font-semibold text-slate-800 dark:text-white">Public Visibility</p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        {editRecordingIsPublic ? 'Anyone with the share link can watch' : 'Private (only invited or school users)'}
                                    </p>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={editRecordingIsPublic}
                                        onChange={(e) => setEditRecordingIsPublic(e.target.checked)}
                                        className="sr-only peer"
                                    />
                                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:bg-indigo-600"></div>
                                </label>
                            </div>
                            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                                <button
                                    type="button"
                                    onClick={() => setEditingRecording(null)}
                                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={editRecordingSaving}
                                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition shadow-xs disabled:opacity-50 flex items-center gap-1.5"
                                >
                                    {editRecordingSaving ? (
                                        <>
                                            <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                            <span>Saving...</span>
                                        </>
                                    ) : (
                                        <span>Save Changes</span>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            </div>
        </div>
    );
}
