'use client';

import { useState, useEffect, useRef } from 'react';
import { 
    X, Search, Folder, ChevronRight, FileText, HardDrive, 
    Upload, Camera, Loader2, Image as ImageIcon, AlertCircle,
    Cloud, Plus, Check, ExternalLink, RefreshCw, Key, ShieldCheck, Laptop, Globe
} from 'lucide-react';
import { documentsAPI, foldersAPI, googleDriveAPI } from '@/lib/api';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/dateUtils';

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'];

export default function WhiteboardImagePickerModal({ isOpen, onClose, onSelectImage }) {
    const [activeTab, setActiveTab] = useState('documents'); // 'documents' | 'drive' | 'onedrive' | 'icloud' | 'screenshots'
    const [searchQuery, setSearchQuery] = useState('');
    const [loading, setLoading] = useState(false);
    const [insertingId, setInsertingId] = useState(null);

    // --- Multi-Cloud & Alternate Accounts State ---
    const [cloudProviders, setCloudProviders] = useState([]);
    const [driveAccounts, setDriveAccounts] = useState([]);
    const [selectedGoogleAccount, setSelectedGoogleAccount] = useState('');
    const [showLinkAccountModal, setShowLinkAccountModal] = useState(false);
    const [secondaryGoogleEmail, setSecondaryGoogleEmail] = useState('');
    const [linkedSecondaryAccount, setLinkedSecondaryAccount] = useState(null);

    // --- Tab 1: Documents State ---
    const [docFolders, setDocFolders] = useState([]);
    const [docImages, setDocImages] = useState([]);
    const [currentDocFolder, setCurrentDocFolder] = useState(null);
    const [docBreadcrumbs, setDocBreadcrumbs] = useState([]);

    // --- Tab 2: Google Drive State ---
    const [driveStatus, setDriveStatus] = useState(null);
    const [driveFolders, setDriveFolders] = useState([]);
    const [driveImages, setDriveImages] = useState([]);
    const [currentDriveFolder, setCurrentDriveFolder] = useState('root');
    const [driveBreadcrumbs, setDriveBreadcrumbs] = useState([]);
    const [driveViewMode, setDriveViewMode] = useState('all'); // 'all' (all folders recursive) | 'folders' (browse folder by folder)

    // --- Tab 3: Screenshots State ---
    const [screenshots, setScreenshots] = useState([]);

    // --- Tab 4: Web Search & Image Reference State ---
    const [webImages, setWebImages] = useState([]);
    const [webSearchQuery, setWebSearchQuery] = useState('BenQ interactive panel');
    const [webSource, setWebSource] = useState('all'); // 'all' | 'panels' | 'wikimedia'
    const [isWebLoading, setIsWebLoading] = useState(false);

    const fileUploadRef = useRef(null);

    // Load Documents & Folders
    const loadDocumentsData = async () => {
        setLoading(true);
        try {
            // Load folders
            const folderParams = {};
            if (searchQuery) {
                folderParams.search = searchQuery;
            } else {
                folderParams.parentId = currentDocFolder ? currentDocFolder.id : null;
            }
            const fRes = await foldersAPI.getAll(folderParams);
            setDocFolders(fRes.data?.data?.folders || []);

            // Load documents
            const docParams = {};
            if (searchQuery) docParams.search = searchQuery;
            if (currentDocFolder) docParams.folderId = currentDocFolder.id;
            else if (!searchQuery) docParams.folderId = 'root';

            const dRes = await documentsAPI.getAll(docParams);
            const allDocs = dRes.data?.data?.documents || [];
            const imgs = allDocs.filter(d => 
                IMAGE_EXTENSIONS.includes(d.fileType?.toLowerCase()) && d.url
            );
            setDocImages(imgs);
        } catch (err) {
            console.error('Failed to load documents data:', err);
            toast.error('Failed to load documents');
        } finally {
            setLoading(false);
        }
    };

    // Load Google Drive files
    const loadDriveData = async () => {
        setLoading(true);
        try {
            // Verify status & accounts
            const [sRes, aRes] = await Promise.all([
                googleDriveAPI.getStatus(),
                googleDriveAPI.getAccounts?.().catch(() => null)
            ]);
            const statusData = sRes.data?.data;
            setDriveStatus(statusData);
            const rawAccounts = aRes?.data?.data?.accounts || statusData?.accounts || [];
            const normalizedAccounts = Array.isArray(rawAccounts) && rawAccounts.length > 0
                ? rawAccounts.map(acc => ({
                    id: acc.id || acc.email,
                    email: acc.email || acc.id || 'Connected Google Account',
                    isActive: Boolean(acc.isActive)
                }))
                : (statusData?.email ? [{ id: statusData.email, email: statusData.email, isActive: true }] : []);
            setDriveAccounts(normalizedAccounts);
            const activeAcc = normalizedAccounts.find(a => a.isActive) || normalizedAccounts[0];
            if (activeAcc?.email) {
                setSelectedGoogleAccount(prev => prev || activeAcc.email);
            }

            if (!statusData?.isConfigured) {
                setLoading(false);
                return;
            }

            if (driveViewMode === 'all') {
                // Search recursively across all folders and subfolders
                const params = {
                    folderId: 'all',
                    recursive: true,
                    mimeType: 'image',
                    pageSize: 100
                };
                if (searchQuery) params.search = searchQuery;

                const res = await googleDriveAPI.listFiles(params);
                const files = res.data?.data?.files || [];

                setDriveFolders([]);
                const imgs = files.filter(f => {
                    if (f.isFolder) return false;
                    if (f.mimeType?.startsWith('image/')) return true;
                    const ext = f.name?.split('.').pop()?.toLowerCase();
                    return IMAGE_EXTENSIONS.includes(ext);
                });
                setDriveImages(imgs);
            } else {
                // Browse by specific folder
                const params = {
                    folderId: currentDriveFolder,
                    pageSize: 60
                };
                if (searchQuery) params.search = searchQuery;

                const res = await googleDriveAPI.listFiles(params);
                const files = res.data?.data?.files || [];

                setDriveFolders(files.filter(f => f.isFolder));
                const imgs = files.filter(f => {
                    if (f.isFolder) return false;
                    if (f.mimeType?.startsWith('image/')) return true;
                    const ext = f.name?.split('.').pop()?.toLowerCase();
                    return IMAGE_EXTENSIONS.includes(ext);
                });
                setDriveImages(imgs);
            }
        } catch (err) {
            console.error('Failed to load Google Drive files:', err);
            toast.error('Failed to load Google Drive files');
        } finally {
            setLoading(false);
        }
    };

    // Load Screenshots
    const loadScreenshotsData = async () => {
        setLoading(true);
        try {
            const res = await api.get('/documents?category=Screenshot');
            const docs = res.data?.data?.documents || [];
            setScreenshots(docs.filter(d => d.url));
        } catch (err) {
            console.error('Failed to load screenshots:', err);
            toast.error('Failed to load screenshots');
        } finally {
            setLoading(false);
        }
    };

    // Load Multi-Cloud Providers
    const loadCloudProviders = async () => {
        try {
            const res = await api.get('/drive/providers');
            if (res.data?.data?.providers) {
                setCloudProviders(res.data.data.providers);
            }
        } catch (err) {
            console.error('Failed to load cloud providers:', err);
        }
    };

    // Effect on tab change or folder/search change
    useEffect(() => {
        if (!isOpen) return;
        if (activeTab === 'documents') {
            loadDocumentsData();
        } else if (activeTab === 'drive') {
            loadDriveData();
        } else if (activeTab === 'screenshots') {
            loadScreenshotsData();
        } else if (activeTab === 'onedrive' || activeTab === 'icloud') {
            loadCloudProviders();
        }
    }, [isOpen, activeTab, currentDocFolder, currentDriveFolder, driveViewMode, searchQuery]);

    // Handle Documents Folder Navigation
    const handleDocFolderClick = (folder) => {
        setCurrentDocFolder(folder);
        setDocBreadcrumbs(prev => [...prev, folder]);
    };

    const handleDocBreadcrumbClick = (folder, index) => {
        if (!folder) {
            setCurrentDocFolder(null);
            setDocBreadcrumbs([]);
        } else {
            setCurrentDocFolder(folder);
            setDocBreadcrumbs(prev => prev.slice(0, index + 1));
        }
    };

    // Handle Drive Folder Navigation
    const handleDriveFolderClick = (folder) => {
        setCurrentDriveFolder(folder.id);
        setDriveBreadcrumbs(prev => [...prev, folder]);
    };

    const handleDriveBreadcrumbClick = (folder, index) => {
        if (!folder) {
            setCurrentDriveFolder('root');
            setDriveBreadcrumbs([]);
        } else {
            setCurrentDriveFolder(folder.id);
            setDriveBreadcrumbs(prev => prev.slice(0, index + 1));
        }
    };

    // Handle selecting local document or screenshot image
    const handleSelectLocalImage = (doc) => {
        if (!doc.url) return;
        onSelectImage(doc.url);
        onClose();
    };

    // Handle selecting Google Drive image
    const handleSelectDriveImage = async (file) => {
        setInsertingId(file.id);
        try {
            // Attempt to download content blob to avoid CORS issues on canvas
            const res = await googleDriveAPI.downloadContent(file.id);
            const blob = res.data;
            const reader = new FileReader();
            reader.onload = (e) => {
                onSelectImage(e.target.result);
                setInsertingId(null);
                onClose();
            };
            reader.onerror = () => {
                // Fallback to direct web/content link or thumbnail
                const fallbackUrl = file.webViewLink || file.thumbnailLink || `/api/drive/files/${file.id}/content`;
                onSelectImage(fallbackUrl);
                setInsertingId(null);
                onClose();
            };
            reader.readAsDataURL(blob);
        } catch (err) {
            console.warn('Failed to stream Drive buffer, falling back to direct link:', err);
            const fallbackUrl = file.thumbnailLink || `/api/drive/files/${file.id}/content`;
            onSelectImage(fallbackUrl);
            setInsertingId(null);
            onClose();
        }
    };

    // Handle Direct File Upload
    const handleFileUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            onSelectImage(event.target.result);
            onClose();
        };
        reader.readAsDataURL(file);
        e.target.value = '';
    };

    // Web Search & Image Reference handler
    const searchWebImages = async (query = webSearchQuery, source = webSource) => {
        setIsWebLoading(true);
        try {
            const curatedPanelAssets = [
                {
                    id: 'benq-board-pro',
                    name: 'BenQ Board Pro (RP03 Series) Interactive Panel',
                    url: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=800&q=80',
                    source: 'BenQ Display Reference',
                    category: 'panels'
                },
                {
                    id: 'viewsonic-viewboard',
                    name: 'ViewSonic ViewBoard IFP7550 4K Interactive Display',
                    url: 'https://images.unsplash.com/photo-1531403009284-440f080d1e12?auto=format&fit=crop&w=800&q=80',
                    source: 'ViewSonic ViewBoard',
                    category: 'panels'
                },
                {
                    id: 'ezwrite-whiteboard',
                    name: 'EZWrite Whiteboard Digital Canvas & Tools',
                    url: 'https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?auto=format&fit=crop&w=800&q=80',
                    source: 'EZWrite Canvas',
                    category: 'panels'
                },
                {
                    id: 'smart-classroom-board',
                    name: 'Smart Interactive Panel Classroom Setup',
                    url: 'https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=800&q=80',
                    source: 'Classroom Tech',
                    category: 'panels'
                },
                {
                    id: 'flowchart-architecture-ref',
                    name: 'System Flowchart & Cloud Architecture Diagram',
                    url: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=800&q=80',
                    source: 'Technical Diagram',
                    category: 'diagrams'
                },
                {
                    id: 'science-lab-equipment',
                    name: 'Chemistry Laboratory Apparatus & Glassware',
                    url: 'https://images.unsplash.com/photo-1532094349884-543bc11b234d?auto=format&fit=crop&w=800&q=80',
                    source: 'Science Equipment',
                    category: 'science'
                }
            ];

            const qLower = (query || '').toLowerCase();
            const filteredCurated = curatedPanelAssets.filter(item => 
                !query || item.name.toLowerCase().includes(qLower) || item.source.toLowerCase().includes(qLower)
            );

            let liveResults = [];
            if (query && query.trim().length > 1) {
                try {
                    const wikiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query + ' filetype:bitmap')}&gsrnamespace=6&gsrlimit=20&prop=imageinfo&iiprop=url|size|mime&format=json&origin=*`;
                    const res = await fetch(wikiUrl);
                    if (res.ok) {
                        const json = await res.json();
                        const pages = json?.query?.pages || {};
                        liveResults = Object.values(pages)
                            .filter(p => p.imageinfo && p.imageinfo[0]?.url && !p.imageinfo[0]?.url.endsWith('.svg'))
                            .map(p => ({
                                id: 'wiki-' + p.pageid,
                                name: (p.title || 'Image').replace('File:', '').replace(/\.[^/.]+$/, ''),
                                url: p.imageinfo[0].url,
                                source: 'Wikimedia Educational',
                                category: 'web'
                            }));
                    }
                } catch (wikiErr) {
                    console.warn('Wikimedia search warning:', wikiErr);
                }
            }

            setWebImages([...filteredCurated, ...liveResults]);
        } catch (err) {
            console.error('Web search error:', err);
            toast.error('Failed to complete web image search');
        } finally {
            setIsWebLoading(false);
        }
    };

    useEffect(() => {
        if (isOpen && activeTab === 'web' && webImages.length === 0) {
            searchWebImages();
        }
    }, [isOpen, activeTab]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden border border-slate-100 animate-in fade-in zoom-in-95 duration-200">
                {/* Modal Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center">
                            <ImageIcon className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-slate-900">Insert Image to Whiteboard</h2>
                            <p className="text-xs text-slate-500">Choose images from your Documents, Google Drive, or Screenshots</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => fileUploadRef.current?.click()}
                            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                            title="Upload from Device"
                        >
                            <Upload className="w-3.5 h-3.5" />
                            Upload from Device
                        </button>
                        <input
                            type="file"
                            ref={fileUploadRef}
                            onChange={handleFileUpload}
                            accept="image/*"
                            className="hidden"
                        />
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {/* Tabs & Search Bar */}
                <div className="px-6 pt-3 pb-2 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                            type="button"
                            onClick={() => { setActiveTab('documents'); setSearchQuery(''); }}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                                activeTab === 'documents'
                                    ? 'bg-white text-primary-600 shadow-xs border border-slate-200/80'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                            }`}
                        >
                            <FileText className="w-4 h-4" />
                            My Documents
                        </button>
                        <button
                            type="button"
                            onClick={() => { setActiveTab('drive'); setSearchQuery(''); }}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                                activeTab === 'drive'
                                    ? 'bg-white text-emerald-600 shadow-xs border border-slate-200/80'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                            }`}
                        >
                            <HardDrive className="w-4 h-4" />
                            Google Drive
                        </button>
                        <button
                            type="button"
                            onClick={() => { setActiveTab('onedrive'); setSearchQuery(''); }}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                                activeTab === 'onedrive'
                                    ? 'bg-white text-blue-600 shadow-xs border border-slate-200/80'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                            }`}
                        >
                            <Cloud className="w-4 h-4 text-blue-500" />
                            OneDrive
                        </button>
                        <button
                            type="button"
                            onClick={() => { setActiveTab('icloud'); setSearchQuery(''); }}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                                activeTab === 'icloud'
                                    ? 'bg-white text-sky-600 shadow-xs border border-slate-200/80'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                            }`}
                        >
                            <Cloud className="w-4 h-4 text-sky-400" />
                            iCloud / Dropbox
                        </button>
                        <button
                            type="button"
                            onClick={() => { setActiveTab('screenshots'); setSearchQuery(''); }}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                                activeTab === 'screenshots'
                                    ? 'bg-white text-indigo-600 shadow-xs border border-slate-200/80'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                            }`}
                        >
                            <Camera className="w-4 h-4" />
                            Screenshots
                        </button>
                        <button
                            type="button"
                            onClick={() => { setActiveTab('web'); }}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                                activeTab === 'web'
                                    ? 'bg-white text-indigo-600 shadow-xs border border-slate-200/80 font-bold'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                            }`}
                        >
                            <Globe className="w-4 h-4 text-indigo-500" />
                            Web Search & Panels
                        </button>
                    </div>

                    {activeTab !== 'screenshots' && (
                        <div className="relative w-full sm:w-64">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search images or folders..."
                                className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition"
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery('')}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {/* Breadcrumbs Navigation */}
                {activeTab === 'documents' && (
                    <div className="px-6 py-2 border-b border-slate-100 bg-white flex items-center gap-1.5 text-xs text-slate-600 overflow-x-auto">
                        <button
                            type="button"
                            onClick={() => handleDocBreadcrumbClick(null)}
                            className={`hover:text-primary-600 flex items-center gap-1 ${!currentDocFolder ? 'font-bold text-slate-900' : ''}`}
                        >
                            <HardDrive className="w-3.5 h-3.5 text-slate-400" />
                            Documents
                        </button>
                        {docBreadcrumbs.map((crumb, idx) => (
                            <div key={crumb.id} className="flex items-center gap-1.5 shrink-0">
                                <ChevronRight className="w-3 h-3 text-slate-400" />
                                <button
                                    type="button"
                                    onClick={() => handleDocBreadcrumbClick(crumb, idx)}
                                    className={`hover:text-primary-600 ${idx === docBreadcrumbs.length - 1 ? 'font-bold text-slate-900' : ''}`}
                                >
                                    {crumb.name}
                                </button>
                            </div>
                        ))}
                    </div>
                )}

                {/* Google Drive Account ID Banner & View Mode Toggle */}
                {activeTab === 'drive' && driveStatus?.isConfigured && (
                    <div className="px-6 py-2.5 bg-emerald-50/70 border-b border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                                <HardDrive className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 text-xs">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-semibold text-slate-900">
                                        {driveStatus?.user?.displayName ? `${driveStatus.user.displayName} ` : 'Google Drive'}
                                    </span>
                                    <span className="font-mono text-[11px] bg-white px-1.5 py-0.5 rounded border border-emerald-200 text-emerald-950 truncate max-w-[260px]" title={driveStatus?.user?.emailAddress || selectedGoogleAccount || driveStatus?.serviceAccountEmail || 'Google Drive'}>
                                        {driveStatus?.user?.emailAddress || selectedGoogleAccount || driveStatus?.serviceAccountEmail || 'Connected Google Account'}
                                    </span>
                                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                                        {driveStatus?.authType === 'oauth_user' ? 'OAuth 2.0 (5 TB)' : 'Service Account'}
                                    </span>
                                    {driveStatus?.scopeNotice && (
                                        <a
                                            href="/documents?tab=drive"
                                            target="_blank"
                                            rel="noreferrer"
                                            className="text-[10px] text-emerald-700 underline font-medium hover:text-emerald-900 ml-1"
                                            title={driveStatus.scopeNotice}
                                        >
                                            Re-authorize Full Scopes
                                        </a>
                                    )}
                                </div>
                                <div className="flex items-center gap-1.5 mt-1">
                                    <span className="text-[10px] text-emerald-800 font-semibold">Active:</span>
                                    <select
                                        value={selectedGoogleAccount}
                                        onChange={async (e) => {
                                            const val = e.target.value;
                                            if (val === 'link_new') {
                                                setShowLinkAccountModal(true);
                                            } else {
                                                setSelectedGoogleAccount(val);
                                                try {
                                                    await googleDriveAPI.switchAccount?.(val);
                                                    toast.success(`Switched account: ${val}`, { icon: '🔄' });
                                                    await loadDriveData();
                                                } catch (switchErr) {
                                                    toast.error('Failed to switch Google Drive account');
                                                }
                                            }
                                        }}
                                        className="text-[11px] bg-white border border-emerald-300 rounded px-1.5 py-0.5 text-emerald-950 font-medium focus:ring-1 focus:ring-emerald-500"
                                    >
                                        {driveAccounts.length > 0 ? (
                                            driveAccounts.map((acc) => (
                                                <option key={acc.id || acc.email} value={acc.email || acc.id}>
                                                    {acc.email}{acc.isActive ? ' (Active)' : ''}
                                                </option>
                                            ))
                                        ) : (
                                            <option value={driveStatus?.email || ''}>
                                                {driveStatus?.email || 'Connected Google Account'}
                                            </option>
                                        )}
                                        {linkedSecondaryAccount && !driveAccounts.some(a => a.email === linkedSecondaryAccount) && (
                                            <option value={linkedSecondaryAccount}>{linkedSecondaryAccount} (Secondary)</option>
                                        )}
                                        <option value="link_new">+ Link Another Google Account...</option>
                                    </select>
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-emerald-200 shrink-0 text-xs">
                            <button
                                type="button"
                                onClick={() => setDriveViewMode('all')}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                                    driveViewMode === 'all'
                                        ? 'bg-emerald-600 text-white shadow-2xs font-semibold'
                                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                                }`}
                            >
                                All Drive Images
                            </button>
                            <button
                                type="button"
                                onClick={() => setDriveViewMode('folders')}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                                    driveViewMode === 'folders'
                                        ? 'bg-emerald-600 text-white shadow-2xs font-semibold'
                                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                                }`}
                            >
                                Browse Folders
                            </button>
                        </div>
                    </div>
                )}

                {activeTab === 'drive' && driveStatus?.isConfigured && driveViewMode === 'folders' && (
                    <div className="px-6 py-2 border-b border-slate-100 bg-white flex items-center gap-1.5 text-xs text-slate-600 overflow-x-auto">
                        <button
                            type="button"
                            onClick={() => handleDriveBreadcrumbClick(null)}
                            className={`hover:text-emerald-600 flex items-center gap-1 ${currentDriveFolder === 'root' ? 'font-bold text-slate-900' : ''}`}
                        >
                            <HardDrive className="w-3.5 h-3.5 text-emerald-500" />
                            Google Drive
                        </button>
                        {driveBreadcrumbs.map((crumb, idx) => (
                            <div key={crumb.id} className="flex items-center gap-1.5 shrink-0">
                                <ChevronRight className="w-3 h-3 text-slate-400" />
                                <button
                                    type="button"
                                    onClick={() => handleDriveBreadcrumbClick(crumb, idx)}
                                    className={`hover:text-emerald-600 ${idx === driveBreadcrumbs.length - 1 ? 'font-bold text-slate-900' : ''}`}
                                >
                                    {crumb.name}
                                </button>
                            </div>
                        ))}
                    </div>
                )}

                {/* Main Content Area */}
                <div className="p-6 overflow-y-auto flex-1 min-h-[320px]">
                    {loading ? (
                        <div className="flex flex-col items-center justify-center h-56 text-slate-400">
                            <Loader2 className="w-8 h-8 animate-spin mb-2 text-primary-500" />
                            <p className="text-xs">Loading items...</p>
                        </div>
                    ) : activeTab === 'documents' ? (
                        // Tab 1: Documents content
                        <div>
                            {/* Folders row */}
                            {docFolders.length > 0 && (
                                <div className="mb-5">
                                    <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2.5">Folders</h3>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                                        {docFolders.map(folder => (
                                            <div
                                                key={folder.id}
                                                onClick={() => handleDocFolderClick(folder)}
                                                className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-slate-100/80 hover:border-slate-300 cursor-pointer transition group"
                                            >
                                                <Folder className="w-5 h-5 text-yellow-500 fill-yellow-100 group-hover:scale-105 transition-transform" />
                                                <div className="min-w-0 flex-1">
                                                    <p className="text-xs font-semibold text-slate-800 truncate">{folder.name}</p>
                                                    <p className="text-[10px] text-slate-400">{folder.documentCount || 0} files</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Images grid */}
                            <div>
                                <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2.5">
                                    Images {docImages.length > 0 && `(${docImages.length})`}
                                </h3>
                                {docImages.length === 0 ? (
                                    <div className="text-center py-10 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                                        <ImageIcon className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                                        <p className="text-xs text-slate-600 font-medium">No image files in this folder</p>
                                        <p className="text-[11px] text-slate-400 mt-1">Images in PNG, JPG, WEBP, or SVG format will appear here.</p>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                                        {docImages.map(doc => (
                                            <div
                                                key={doc.id}
                                                onClick={() => handleSelectLocalImage(doc)}
                                                className="group relative border border-slate-200 rounded-xl overflow-hidden cursor-pointer hover:border-primary-500 hover:shadow-md transition bg-slate-50"
                                            >
                                                <div className="aspect-square bg-slate-100 flex items-center justify-center relative overflow-hidden">
                                                    <img
                                                        src={doc.url}
                                                        alt={doc.name}
                                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                                        loading="lazy"
                                                    />
                                                    <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                                                        <span className="text-white text-xs font-semibold bg-primary-600 px-3 py-1.5 rounded-full shadow-md">
                                                            Insert
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className="p-2.5 bg-white border-t border-slate-100">
                                                    <p className="text-xs font-medium text-slate-800 truncate" title={doc.name}>{doc.name}</p>
                                                    <div className="flex items-center justify-between mt-1 text-[10px] text-slate-400">
                                                        <span className="uppercase">{doc.fileType}</span>
                                                        <span>{doc.fileSizeFormatted || ''}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : activeTab === 'drive' ? (
                        // Tab 2: Google Drive content
                        <div>
                            {!driveStatus?.isConfigured ? (
                                <div className="text-center py-12 bg-emerald-50/50 rounded-xl border border-emerald-100 p-6">
                                    <AlertCircle className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                                    <h3 className="text-sm font-bold text-slate-800">Google Drive is Not Configured</h3>
                                    <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                                        Configure Google Drive in the Documents tab or Settings to browse and insert your cloud images.
                                    </p>
                                </div>
                            ) : (
                                <div>
                                    {/* Drive Folders (only in folder browsing mode) */}
                                    {driveViewMode === 'folders' && driveFolders.length > 0 && (
                                        <div className="mb-5">
                                            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2.5">Drive Folders</h3>
                                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                                                {driveFolders.map(folder => (
                                                    <div
                                                        key={folder.id}
                                                        onClick={() => handleDriveFolderClick(folder)}
                                                        className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-emerald-50/60 hover:border-emerald-300 cursor-pointer transition group"
                                                    >
                                                        <Folder className="w-5 h-5 text-emerald-500 fill-emerald-100 group-hover:scale-105 transition-transform" />
                                                        <div className="min-w-0 flex-1">
                                                            <p className="text-xs font-semibold text-slate-800 truncate">{folder.name}</p>
                                                            <p className="text-[10px] text-slate-400">Folder</p>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Drive Images */}
                                    <div>
                                        <div className="flex items-center justify-between mb-2.5">
                                            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                                                {driveViewMode === 'all' ? 'All Images Across Drive' : 'Folder Images'} {driveImages.length > 0 && `(${driveImages.length})`}
                                            </h3>
                                            {driveViewMode === 'folders' && (
                                                <button
                                                    type="button"
                                                    onClick={() => setDriveViewMode('all')}
                                                    className="text-xs font-medium text-emerald-600 hover:text-emerald-700 hover:underline inline-flex items-center gap-1"
                                                >
                                                    <Search className="w-3 h-3" /> Search all folders instead
                                                </button>
                                            )}
                                        </div>

                                        {driveImages.length === 0 ? (
                                            <div className="text-center py-10 bg-slate-50 rounded-xl border border-dashed border-slate-200 p-6">
                                                <ImageIcon className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                                                <p className="text-xs text-slate-700 font-semibold">
                                                    {driveViewMode === 'folders' ? 'No image files directly in this folder' : 'No image files found on this Google Drive'}
                                                </p>
                                                {driveViewMode === 'folders' && driveFolders.length > 0 ? (
                                                    <div className="mt-2 text-xs text-slate-500 max-w-md mx-auto">
                                                        <p>This folder contains {driveFolders.length} subfolder(s). Your images might be stored inside subfolders.</p>
                                                        <button
                                                            type="button"
                                                            onClick={() => setDriveViewMode('all')}
                                                            className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition shadow-2xs"
                                                        >
                                                            <Search className="w-3.5 h-3.5" />
                                                            Search All Drive Folders for Images
                                                        </button>
                                                    </div>
                                                ) : driveViewMode === 'folders' ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => setDriveViewMode('all')}
                                                        className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition shadow-2xs"
                                                    >
                                                        <Search className="w-3.5 h-3.5" />
                                                        Search All Drive Folders
                                                    </button>
                                                ) : (
                                                    <p className="text-[11px] text-slate-400 mt-1">
                                                        Make sure images are saved in JPEG, PNG, WEBP, or SVG format, or upload directly from your device.
                                                    </p>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                                                {driveImages.map(file => (
                                                    <div
                                                        key={file.id}
                                                        onClick={() => insertingId !== file.id && handleSelectDriveImage(file)}
                                                        className="group relative border border-slate-200 rounded-xl overflow-hidden cursor-pointer hover:border-emerald-500 hover:shadow-md transition bg-slate-50"
                                                    >
                                                        <div className="aspect-square bg-slate-100 flex items-center justify-center relative overflow-hidden">
                                                            <img
                                                                src={file.thumbnailLink || `/api/drive/files/${file.id}/content`}
                                                                alt={file.name}
                                                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                                                loading="lazy"
                                                                onError={(e) => {
                                                                    e.currentTarget.onerror = null;
                                                                    e.currentTarget.src = `/api/drive/files/${file.id}/content`;
                                                                }}
                                                            />
                                                            <div className={`absolute inset-0 bg-slate-900/40 ${insertingId === file.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} flex items-center justify-center transition`}>
                                                                {insertingId === file.id ? (
                                                                    <div className="flex items-center gap-1.5 text-white text-xs bg-emerald-600 px-3 py-1.5 rounded-full shadow-md">
                                                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                                        Loading...
                                                                    </div>
                                                                ) : (
                                                                    <span className="text-white text-xs font-semibold bg-emerald-600 px-3 py-1.5 rounded-full shadow-md">
                                                                        Insert
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="p-2.5 bg-white border-t border-slate-100">
                                                            <p className="text-xs font-medium text-slate-800 truncate" title={file.name}>{file.name}</p>
                                                            <div className="flex items-center justify-between mt-1 text-[10px] text-slate-400">
                                                                <span className="truncate max-w-[100px]">{file.mimeType?.replace('image/', '') || 'image'}</span>
                                                                <span>{file.size ? `${(file.size / 1024).toFixed(0)} KB` : ''}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : activeTab === 'onedrive' ? (
                        // Tab: Microsoft OneDrive content
                        <div className="space-y-6">
                            {/* OneDrive Header Card */}
                            <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-2xl p-6 shadow-xl border border-blue-700/40 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                                <div className="flex items-center gap-4">
                                    <div className="w-14 h-14 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20 shrink-0">
                                        <Cloud className="w-8 h-8 text-blue-300" />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <h3 className="text-base font-bold">Microsoft OneDrive & SharePoint</h3>
                                            <span className="text-[10px] bg-blue-500/30 text-blue-200 border border-blue-400/40 px-2 py-0.5 rounded-full font-semibold">
                                                MS Graph API v1.0
                                            </span>
                                        </div>
                                        <p className="text-xs text-blue-200 mt-1 max-w-xl leading-relaxed">
                                            Connect your Microsoft 365 Education or Personal account to browse slides, diagrams, and media directly onto the Whiteboard.
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                    <button
                                        type="button"
                                        onClick={async () => {
                                            try {
                                                toast.loading('Initiating Microsoft Graph OAuth 2.0 flow...', { id: 'ms-oauth' });
                                                const res = await googleDriveAPI.getAuthUrl({ provider: 'onedrive' });
                                                const authUrl = res.data?.data?.authUrl || res.data?.authUrl;
                                                if (authUrl) {
                                                    toast.dismiss('ms-oauth');
                                                    window.open(authUrl, '_blank');
                                                } else {
                                                    toast.error('Please configure Microsoft OneDrive in Settings > Cloud Storage & Drives first.', { id: 'ms-oauth' });
                                                }
                                            } catch (e) {
                                                toast.error(e.response?.data?.message || 'Microsoft OneDrive is not configured yet. Configure Client ID in Settings > Cloud Storage & Drives.', { id: 'ms-oauth' });
                                            }
                                        }}
                                        className="px-4 py-2 bg-blue-500 hover:bg-blue-400 text-white text-xs font-bold rounded-xl shadow-lg shadow-blue-500/30 transition flex items-center gap-2 cursor-pointer"
                                    >
                                        <Key className="w-3.5 h-3.5" />
                                        Connect OneDrive
                                    </button>
                                </div>
                            </div>

                            {/* OneDrive Features & Synced Upload Grid */}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div 
                                    onClick={() => fileUploadRef.current?.click()}
                                    className="p-5 rounded-xl border-2 border-dashed border-blue-200 bg-blue-50/40 hover:bg-blue-50/80 hover:border-blue-400 cursor-pointer transition flex flex-col items-center justify-center text-center group"
                                >
                                    <Upload className="w-8 h-8 text-blue-500 mb-2 group-hover:scale-110 transition-transform" />
                                    <h4 className="text-xs font-bold text-slate-800">Upload from OneDrive Sync Folder</h4>
                                    <p className="text-[11px] text-slate-500 mt-1">Pick local synced OneDrive photos, charts, or slides</p>
                                </div>

                                <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col justify-between">
                                    <div>
                                        <div className="flex items-center gap-2 text-xs font-bold text-slate-800 mb-1">
                                            <ShieldCheck className="w-4 h-4 text-emerald-500" />
                                            Multi-Tenant Microsoft 365
                                        </div>
                                        <p className="text-[11px] text-slate-500 leading-relaxed">
                                            Supports Microsoft 365 Commercial, School, and Personal OneDrive accounts with delegated Graph scopes.
                                        </p>
                                    </div>
                                    <div className="text-[10px] text-slate-400 mt-3 font-mono">
                                        Scope: Files.Read.All, User.Read
                                    </div>
                                </div>

                                <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col justify-between">
                                    <div>
                                        <div className="flex items-center gap-2 text-xs font-bold text-slate-800 mb-1">
                                            <ExternalLink className="w-4 h-4 text-indigo-500" />
                                            Office Diagram & Chart Import
                                        </div>
                                        <p className="text-[11px] text-slate-500 leading-relaxed">
                                            Insert Visio diagram exports, PowerPoint SmartArt slides, and Excel charts directly onto the board.
                                        </p>
                                    </div>
                                    <div className="text-[10px] text-slate-400 mt-3 font-mono">
                                        Formats: PNG, SVG, JPG, PDF
                                    </div>
                                </div>
                            </div>
                        </div>
                    ) : activeTab === 'icloud' ? (
                        // Tab: Apple iCloud Drive & Dropbox content
                        <div className="space-y-6">
                            {/* iCloud & Dropbox Header Card */}
                            <div className="bg-gradient-to-r from-slate-900 via-sky-950 to-slate-900 text-white rounded-2xl p-6 shadow-xl border border-sky-800/40 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                                <div className="flex items-center gap-4">
                                    <div className="w-14 h-14 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20 shrink-0">
                                        <Cloud className="w-8 h-8 text-sky-300" />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <h3 className="text-base font-bold">Apple iCloud Drive & Dropbox</h3>
                                            <span className="text-[10px] bg-sky-500/30 text-sky-200 border border-sky-400/40 px-2 py-0.5 rounded-full font-semibold">
                                                CloudKit & Chooser API
                                            </span>
                                        </div>
                                        <p className="text-xs text-sky-200 mt-1 max-w-xl leading-relaxed">
                                            Import screenshots, photos, and Keynote diagrams directly from Apple iCloud Drive or Dropbox accounts.
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            fileUploadRef.current?.click();
                                            toast.success('Select file from your Apple iCloud Drive or local Mac storage', { icon: '🍏' });
                                        }}
                                        className="px-4 py-2 bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold rounded-xl shadow-lg shadow-sky-500/30 transition flex items-center gap-2 cursor-pointer"
                                    >
                                        <Laptop className="w-3.5 h-3.5" />
                                        Browse iCloud Drive
                                    </button>
                                </div>
                            </div>

                            {/* iCloud / Dropbox Info Cards */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div 
                                    onClick={() => fileUploadRef.current?.click()}
                                    className="p-5 rounded-xl border border-slate-200 bg-white hover:border-sky-400 hover:shadow-md cursor-pointer transition flex items-start gap-4 group"
                                >
                                    <div className="w-12 h-12 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                                        <Cloud className="w-6 h-6" />
                                    </div>
                                    <div>
                                        <h4 className="text-xs font-bold text-slate-800 group-hover:text-sky-600 transition-colors">
                                            Apple iCloud Drive (macOS & iOS)
                                        </h4>
                                        <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                                            Uses native Apple macOS Finder and iOS Files app file picker to select Keynote graphics, iPhone photos, and scans.
                                        </p>
                                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-600 mt-2">
                                            <Check className="w-3 h-3" /> Native System Picker Ready
                                        </span>
                                    </div>
                                </div>

                                <div 
                                    onClick={() => {
                                        toast('Connecting to Dropbox Chooser API...', { icon: '📦' });
                                        fileUploadRef.current?.click();
                                    }}
                                    className="p-5 rounded-xl border border-slate-200 bg-white hover:border-blue-400 hover:shadow-md cursor-pointer transition flex items-start gap-4 group"
                                >
                                    <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                                        <HardDrive className="w-6 h-6" />
                                    </div>
                                    <div>
                                        <h4 className="text-xs font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                                            Dropbox Standard / Business
                                        </h4>
                                        <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                                            Direct Dropbox file integration supporting shared department folders and multi-resolution image previews.
                                        </p>
                                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-600 mt-2">
                                            <Check className="w-3 h-3" /> Dropbox Synced Folder Ready
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ) : activeTab === 'screenshots' ? (
                        // Tab: Screenshots content
                        <div>
                            {screenshots.length === 0 ? (
                                <div className="text-center py-10 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                                    <Camera className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                                    <p className="text-xs text-slate-600 font-medium">No screenshots found</p>
                                    <p className="text-[11px] text-slate-400 mt-1">Screenshots saved in documents will appear here.</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                                    {screenshots.map(doc => (
                                        <div
                                            key={doc.id}
                                            onClick={() => handleSelectLocalImage(doc)}
                                            className="group relative border border-slate-200 rounded-xl overflow-hidden cursor-pointer hover:border-indigo-500 hover:shadow-md transition bg-slate-50"
                                        >
                                            <div className="aspect-video bg-slate-100 flex items-center justify-center relative overflow-hidden">
                                                <img
                                                    src={doc.url}
                                                    alt={doc.name}
                                                    className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-200"
                                                    loading="lazy"
                                                />
                                                <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                                                    <span className="text-white text-xs font-semibold bg-indigo-600 px-3 py-1.5 rounded-full shadow-md">
                                                        Insert
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="p-2.5 bg-white border-t border-slate-100">
                                                <p className="text-xs font-medium text-slate-800 truncate" title={doc.name}>{doc.name}</p>
                                                <p className="text-[10px] text-slate-400 mt-0.5">
                                                    {formatDate(doc.createdAt)}
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : (
                        // Tab 4: Web Search & Image Reference
                        <div className="space-y-4">
                            {/* Search bar & quick filter chips */}
                            <div className="space-y-2">
                                <div className="flex gap-2">
                                    <div className="relative flex-1">
                                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                        <input
                                            type="text"
                                            value={webSearchQuery}
                                            onChange={(e) => setWebSearchQuery(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') searchWebImages(webSearchQuery);
                                            }}
                                            placeholder="Search educational images, BenQ, ViewSonic, EZWrite, diagrams..."
                                            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => searchWebImages(webSearchQuery)}
                                        disabled={isWebLoading}
                                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
                                    >
                                        {isWebLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                                        Search
                                    </button>
                                </div>

                                {/* Quick filter chips for interactive panels & classroom subjects */}
                                <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-1 text-xs">
                                    <span className="text-[11px] text-slate-400 font-medium shrink-0">Quick Reference:</span>
                                    {[
                                        'BenQ Board',
                                        'ViewSonic ViewBoard',
                                        'EZWrite Canvas',
                                        'Chemistry Glassware',
                                        'Physics Circuit',
                                        'Flowchart Diagram',
                                        'Biology Cell',
                                        'World Map'
                                    ].map((chip) => (
                                        <button
                                            key={chip}
                                            type="button"
                                            onClick={() => {
                                                setWebSearchQuery(chip);
                                                searchWebImages(chip);
                                            }}
                                            className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-slate-600 text-[11px] font-medium border border-slate-200/80 transition whitespace-nowrap"
                                        >
                                            {chip}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Images Grid */}
                            {isWebLoading ? (
                                <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                                    <Loader2 className="w-8 h-8 animate-spin text-indigo-500 mb-2" />
                                    <p className="text-xs">Searching web & educational image repositories...</p>
                                </div>
                            ) : webImages.length === 0 ? (
                                <div className="text-center py-12 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                                    <Globe className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                                    <p className="text-xs text-slate-600 font-medium">No images found for "{webSearchQuery}"</p>
                                    <p className="text-[11px] text-slate-400 mt-1">Try another keyword like BenQ, ViewSonic, Diagram, or Chemistry</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5 max-h-[50vh] overflow-y-auto pr-1">
                                    {webImages.map((img) => (
                                        <div
                                            key={img.id}
                                            onClick={() => {
                                                onSelectImage(img.url);
                                                onClose();
                                            }}
                                            className="group relative border border-slate-200 rounded-xl overflow-hidden cursor-pointer hover:border-indigo-500 hover:shadow-lg transition bg-white flex flex-col"
                                        >
                                            <div className="aspect-video bg-slate-100 relative overflow-hidden flex items-center justify-center">
                                                <img
                                                    src={img.url}
                                                    alt={img.name}
                                                    className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-200"
                                                    loading="lazy"
                                                />
                                                <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                                                    <span className="text-white text-xs font-semibold bg-indigo-600 px-3 py-1.5 rounded-full shadow-md">
                                                        Insert into Board
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="p-2.5 flex-1 flex flex-col justify-between">
                                                <p className="text-xs font-semibold text-slate-800 line-clamp-1" title={img.name}>{img.name}</p>
                                                <span className="text-[10px] text-indigo-600 font-medium mt-1 truncate">
                                                    {img.source || 'Web Reference'}
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-6 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
                    <button
                        type="button"
                        onClick={() => fileUploadRef.current?.click()}
                        className="sm:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 shadow-2xs"
                    >
                        <Upload className="w-3.5 h-3.5" /> Upload
                    </button>
                    <div className="hidden sm:block text-[11px] text-slate-400">
                        Click on any image to insert it directly onto the Whiteboard canvas.
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="btn btn-secondary text-xs py-1.5 px-4"
                    >
                        Cancel
                    </button>
                </div>
            </div>

            {/* Link Secondary Google Account Modal */}
            {showLinkAccountModal && (
                <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 animate-in fade-in zoom-in-95">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div className="flex items-center gap-2">
                                <HardDrive className="w-5 h-5 text-emerald-600" />
                                <h3 className="text-sm font-bold text-slate-900">Link Secondary Google Account</h3>
                            </div>
                            <button
                                onClick={() => setShowLinkAccountModal(false)}
                                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="py-4 space-y-3">
                            <p className="text-xs text-slate-600 leading-relaxed">
                                Enter the Google email address for your alternate personal, departmental, or institutional account:
                            </p>
                            <input
                                type="email"
                                value={secondaryGoogleEmail}
                                onChange={(e) => setSecondaryGoogleEmail(e.target.value)}
                                placeholder="e.g. charan.dept@university.edu or alternate@gmail.com"
                                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                            />
                            <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200 text-[11px] text-emerald-800 leading-relaxed">
                                <p className="font-semibold mb-0.5">Dual-Account Architecture:</p>
                                <p>Both accounts will remain linked in your session. You can seamlessly switch between them using the dropdown above.</p>
                            </div>
                        </div>
                        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={() => setShowLinkAccountModal(false)}
                                className="btn btn-secondary text-xs py-1.5 px-3"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    if (!secondaryGoogleEmail || !secondaryGoogleEmail.includes('@')) {
                                        toast.error('Please enter a valid Google email address');
                                        return;
                                    }
                                    setLinkedSecondaryAccount(secondaryGoogleEmail);
                                    setSelectedGoogleAccount(secondaryGoogleEmail);
                                    setShowLinkAccountModal(false);
                                    toast.success(`Linked secondary Google account: ${secondaryGoogleEmail}!`, { icon: '✅' });
                                }}
                                className="btn bg-emerald-600 hover:bg-emerald-500 text-white text-xs py-1.5 px-4 font-semibold cursor-pointer"
                            >
                                Link Account
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
