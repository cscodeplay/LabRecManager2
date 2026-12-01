'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
    ArrowLeft, Plus, FileText, Users, ShoppingCart, Package,
    Check, X, Printer, Edit2, Trash2, ChevronDown, ChevronUp,
    Building, Calculator, ClipboardList, UserPlus, Eye,
    Truck, CreditCard, Receipt, ScanLine, Video, CheckCircle2,
    Calendar, Lock, Save, ChevronLeft, ChevronRight, Download,
    CloudUpload, Mail, Pencil, LayoutGrid, List, TrendingUp,
    Building2, Upload, Cloud, RefreshCw, FileCheck, Layers,
    EyeOff, CheckCircle, ExternalLink, Sparkles, AlertCircle, Clock,
    Wrench, Camera, Image as ImageIcon
} from 'lucide-react';
import { useAuthStore, useLanguageStore } from '@/lib/store';
import { procurementAPI, uploadAPI, labsAPI, default as api } from '@/lib/api';
import MultiSourcePdfPickerModal from '@/components/MultiSourcePdfPickerModal';
import ScanningItemModal from '@/components/ScanningItemModal';
import VoiceInputButton from '@/components/VoiceInputButton';
import LabInfrastructureTabs from '@/components/LabInfrastructureTabs';
import EditorFormatBar from '@/components/EditorFormatBar';
import InlineRichWordEditor from '@/components/InlineRichWordEditor';
import GemGoldenParametersEditor, { ITEM_TYPE_CONFIG } from '@/components/GemGoldenParametersEditor';
import LabInventoryPickerModal from '@/components/LabInventoryPickerModal';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/dateUtils';
import { formatDateTimeLocale, formatNumberLocale, formatCurrencyLocale, getCurrencySymbol } from '@/lib/localeUtils';

const STATUS_COLORS = {
    draft: 'bg-slate-100 text-slate-700',
    quotation_requested: 'bg-blue-100 text-blue-700',
    quotes_received: 'bg-purple-100 text-purple-700',
    approved: 'bg-green-100 text-green-700',
    ordered: 'bg-indigo-100 text-indigo-700',
    billed: 'bg-amber-100 text-amber-700',
    paid: 'bg-teal-100 text-teal-700',
    received: 'bg-cyan-100 text-cyan-700',
    completed: 'bg-emerald-100 text-emerald-700',
    cancelled: 'bg-red-100 text-red-700'
};

const STATUS_LABELS = {
    draft: 'Draft',
    quotation_requested: 'Quotation Requested',
    quotes_received: 'Quotes Received',
    approved: 'Approved',
    ordered: 'Ordered',
    billed: 'Billed',
    paid: 'Paid',
    received: 'Received',
    completed: 'Completed',
    cancelled: 'Cancelled'
};

export default function ProcurementPage() {
    const router = useRouter();
    const { user, isAuthenticated, _hasHydrated, selectedSessionId, selectedSession, isReadOnlyMode } = useAuthStore();
    const { currency, locale, numberSystem } = useLanguageStore();
    const currencySymbol = getCurrencySymbol(currency, locale);
    const fmtNum = (val, decimals) => formatNumberLocale(val, typeof decimals === 'number' ? { decimals } : {}, { numberSystem, locale });
    const fmtMoney = (val, decimals = 0) => formatCurrencyLocale(val, { currency, locale, decimals }, { numberSystem });
    const [loading, setLoading] = useState(true);
    const [requests, setRequests] = useState([]);
    const [vendors, setVendors] = useState([]);
    const [staffList, setStaffList] = useState([]);
    const [activeTab, setActiveTab] = useState('requests'); // requests, vendors
    const [showCommitteeModal, setShowCommitteeModal] = useState(false);
    const [selectedStaffId, setSelectedStaffId] = useState('');
    const [committeeRole, setCommitteeRole] = useState('member');

    // Create Request Modal
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [requestForm, setRequestForm] = useState({
        title: '', description: '', purpose: '', department: '', budgetCode: '',
        items: [{ itemName: '', specifications: '', quantity: 1, unit: 'pcs', estimatedUnitPrice: '' }]
    });

    // Vendor Modal
    const [showVendorModal, setShowVendorModal] = useState(false);
    const [vendorForm, setVendorForm] = useState({ name: '', contactPerson: '', email: '', phone: '', address: '', gstin: '', isLocal: false });
    const [editingVendor, setEditingVendor] = useState(null);

    // Request Detail Modal
    const [selectedRequest, setSelectedRequest] = useState(null);
    const [requestDetail, setRequestDetail] = useState(null);
    const [showQuotationModal, setShowQuotationModal] = useState(false);
    const [quotationForm, setQuotationForm] = useState({
        vendorId: '', quotationNumber: '', quotationDate: '', validUntil: '', terms: '', remarks: '',
        items: []
    });

    // Flow state
    const [labs, setLabs] = useState([]);
    const [orderForm, setOrderForm] = useState({ poNumber: '', poUrl: '' });
    const [billForm, setBillForm] = useState({ billNumber: '', billDate: '', billAmount: '', billUrl: '' });
    const [paymentForm, setPaymentForm] = useState({ paymentMethod: 'bank_transfer', chequeNumber: '', chequeUrl: '', paymentDate: '', paymentReference: '' });
    const [receiveForm, setReceiveForm] = useState({ receivingVideoUrl: '', receivingNotes: '' });
    const [selectedLabId, setSelectedLabId] = useState('');

    // Workflow step state (0=Request Info for new, 1-10 for existing)
    const [workflowStep, setWorkflowStep] = useState(0);
    const [isCreatingNew, setIsCreatingNew] = useState(false);
    const [selectedVendorIds, setSelectedVendorIds] = useState([]);

    // Save progress indicator state
    const [saveProgress, setSaveProgress] = useState({ active: false, percent: 0, statusText: '' });

    // Step 5-7 state
    const [vendorQuotationPrices, setVendorQuotationPrices] = useState({}); // { vendorId: { itemId: price } }
    const [vendorQuotationNumbers, setVendorQuotationNumbers] = useState({}); // { vendorId: string }
    const [vendorItemGst, setVendorItemGst] = useState({}); // { vendorId: { itemId: number } }
    const [vendorGlobalGst, setVendorGlobalGst] = useState({}); // { vendorId: number }
    const [selectedVendorForPurchase, setSelectedVendorForPurchase] = useState(null);
    const [gstRate, setGstRate] = useState(18);

    // Step 5: GST settings per vendor and quotation document URLs
    const [vendorGstSettings, setVendorGstSettings] = useState({}); // { vendorId: { addGst: true, gstRate: 18 } }
    const [vendorQuotationDocs, setVendorQuotationDocs] = useState({}); // { vendorId: 'filename' }

    // Step 7: Editable quantities
    const [editableQuantities, setEditableQuantities] = useState({}); // { itemId: quantity }

    // Step 3: New item form & edit state with GeM Golden Parameters and Lab Inventory Linking
    const [newItemForm, setNewItemForm] = useState({ itemName: '', itemType: 'pc', specifications: '', warranty: '1', quantity: 1, unit: 'pcs', estimatedUnitPrice: '', goldenParameters: {}, inventoryItemId: null });
    const [editingItemId, setEditingItemId] = useState(null);
    const [editingItemForm, setEditingItemForm] = useState({ itemName: '', itemType: 'pc', specifications: '', warranty: '1', quantity: 1, unit: 'pcs', estimatedUnitPrice: '', goldenParameters: {}, inventoryItemId: null });
    const [showInventoryPicker, setShowInventoryPicker] = useState(false);
    const [inventoryPickerTarget, setInventoryPickerTarget] = useState('new'); // 'new' | 'edit'

    // Step 4: Submission deadline & email dispatch state
    const [lastDateToSubmit, setLastDateToSubmit] = useState(new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0]);
    const [emailModal, setEmailModal] = useState({ open: false, vendor: null, email: '', notes: '', sending: false });

    // Step 1: Letter content state
    const [letterContent, setLetterContent] = useState('');
    const [letterUpload, setLetterUpload] = useState(null); // Track uploaded file
    const [memoVideNo, setMemoVideNo] = useState(''); // Memo Vide No for proceedings
    const [proceedingsDate, setProceedingsDate] = useState(new Date().toISOString().split('T')[0]);

    // Step 9: Bill & Payment state
    const [billUpload, setBillUpload] = useState(null);
    const [chequeUpload, setChequeUpload] = useState(null);
    const [chequeNumber, setChequeNumber] = useState('');
    const [billNumber, setBillNumber] = useState('');
    const [billDate, setBillDate] = useState(new Date().toISOString().split('T')[0]);
    const [billAmount, setBillAmount] = useState('');
    const [paymentMethod, setPaymentMethod] = useState('cheque');
    const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);

    // Step 9: Items received state
    const [receivedItems, setReceivedItems] = useState({}); // { itemId: { received: qty, serialNumbers: [] } }

    // Requests Tab View Mode: 'list' | 'grid'
    const [procurementViewMode, setProcurementViewMode] = useState('list');

    // Step 1: 3-way Letter Mode ('upload' | 'cloud' | 'editor')
    const [letterSourceMode, setLetterSourceMode] = useState('editor');
    const [showCloudPicker, setShowCloudPicker] = useState(false);
    const [cloudSelectedDoc, setCloudSelectedDoc] = useState(null);
    const letterTextareaRef = useRef(null);
    const cfqTextareaRef = useRef(null);

    // Step 2: Candidates Filter and Per-Candidate Role State
    const [candidateSearch, setCandidateSearch] = useState('');
    const [candidateRoleFilter, setCandidateRoleFilter] = useState('all');
    const [candidateRoles, setCandidateRoles] = useState({});

    // Step 3: Collapsible Item Form
    const [isItemFormCollapsed, setIsItemFormCollapsed] = useState(true);

    // Step 4: Call for Quotation letter number & extra agreement conditions
    const [cfqLetterNo, setCfqLetterNo] = useState('');
    const [cfqAgreementMode, setCfqAgreementMode] = useState('editor'); // 'editor' | 'upload' | 'cloud'
    const [cfqAgreementText, setCfqAgreementText] = useState('');
    const [cfqAgreementFile, setCfqAgreementFile] = useState(null);
    const [cfqAgreementFileUrl, setCfqAgreementFileUrl] = useState('');
    const [cfqCloudDoc, setCfqCloudDoc] = useState(null);
    const [showCfqCloudPicker, setShowCfqCloudPicker] = useState(false);

    // Step 7: Net Amount (Attachment 2 format)
    const [netAmountGst, setNetAmountGst] = useState(18);
    const [netAmountWarranty, setNetAmountWarranty] = useState('1 Year Standard Warranty');

    // Step 9: Purchase Order PDF settings & 3-Mode options
    const [poNumber, setPoNumber] = useState('');
    const [poDate, setPoDate] = useState(new Date().toISOString().split('T')[0]);
    const [poSourceMode, setPoSourceMode] = useState('editor'); // 'editor' | 'upload' | 'cloud'
    const [poCloudDoc, setPoCloudDoc] = useState(null);
    const [showPoCloudPicker, setShowPoCloudPicker] = useState(false);
    const [poUploadFile, setPoUploadFile] = useState(null);

    // Step 11: Unboxing Media State (Video up to 10s & up to 50MB, or Photos)
    const [unboxingMediaFile, setUnboxingMediaFile] = useState(null);
    const [unboxingMediaUrl, setUnboxingMediaUrl] = useState('');
    const [unboxingMediaType, setUnboxingMediaType] = useState('video'); // 'video' | 'image'
    const [isUploadingUnboxingMedia, setIsUploadingUnboxingMedia] = useState(false);

    // Step 12: Installation & Storage Verification State
    const [installationLocationType, setInstallationLocationType] = useState('Computer Lab');
    const [installationLocationName, setInstallationLocationName] = useState('');
    const [installationRoomNumber, setInstallationRoomNumber] = useState('');
    const [installationRackShelf, setInstallationRackShelf] = useState('');
    const [installationTechnicianName, setInstallationTechnicianName] = useState('');
    const [installationDate, setInstallationDate] = useState(new Date().toISOString().split('T')[0]);
    const [installationPhotoUrl, setInstallationPhotoUrl] = useState('');
    const [installationPhotoFile, setInstallationPhotoFile] = useState(null);
    const [installationNotes, setInstallationNotes] = useState('');
    const [isUploadingInstallationPhoto, setIsUploadingInstallationPhoto] = useState(false);

    // Step 11: Item verification scanning modal
    const [scanningItemModal, setScanningItemModal] = useState({
        isOpen: false,
        item: null,
        expectedQty: 1
    });

    // Step 13: Classroom & Lab Hardware Issuance (Unit-by-Unit)
    const [classroomMappings, setClassroomMappings] = useState([]);
    const [selectedClassroomId, setSelectedClassroomId] = useState('');
    const [selectedClassroomData, setSelectedClassroomData] = useState(null);
    const [classroomIssuances, setClassroomIssuances] = useState([]);
    const [unitIssuances, setUnitIssuances] = useState([]);
    const [liveDateTime, setLiveDateTime] = useState('');
    const [issuingHardware, setIssuingHardware] = useState(false);
    const [hardwareItemSerials, setHardwareItemSerials] = useState({});
    const [hardwareItemRemarks, setHardwareItemRemarks] = useState({});
    const [issuedLoanVouchers, setIssuedLoanVouchers] = useState([]);

    // Step 14: Saving to cloud state
    const [isSavingToCloud, setIsSavingToCloud] = useState(false);

    // Live date-time running clock for Step 11
    useEffect(() => {
        const updateTime = () => {
            const now = new Date();
            setLiveDateTime(formatDateTimeLocale(now, { second: '2-digit' }));
        };
        updateTime();
        const timer = setInterval(updateTime, 1000);
        return () => clearInterval(timer);
    }, []);

    // Synchronize unit-by-unit hardware entries into Step 13 strictly for verified serials without clearing persisted data
    useEffect(() => {
        if (!requestDetail?.request?.items || requestDetail.request.items.length === 0) return;

        setUnitIssuances(prev => {
            const existingMap = new Map();
            (prev || []).forEach(u => {
                if (u.unitKey) existingMap.set(u.unitKey, u);
            });

            const list = [];
            requestDetail.request.items.forEach(item => {
                const itemSerials = (receivedItems[item.id]?.serialNumbers && receivedItems[item.id]?.serialNumbers.length > 0)
                    ? receivedItems[item.id].serialNumbers
                    : (Array.isArray(item.serialNumbers) ? item.serialNumbers : []);

                itemSerials.forEach((sn, idx) => {
                    const unitKey = `${item.id}_${idx}`;
                    const existing = existingMap.get(unitKey);

                    list.push({
                        unitKey,
                        itemId: item.id,
                        itemName: item.itemName,
                        unitIndex: idx + 1,
                        totalUnits: itemSerials.length,
                        serialNumber: existing?.serialNumber || sn,
                        classroomId: existing?.classroomId || '',
                        roomNumber: existing?.roomNumber || '',
                        classSection: existing?.classSection || '',
                        staffName: existing?.staffName || '',
                        staffDesignation: existing?.staffDesignation || '',
                        remarks: existing?.remarks || ''
                    });
                });
            });

            // Prevent wiping persisted unitIssuances if list couldn't be built from current in-memory serials
            if (list.length === 0 && (prev && prev.length > 0)) {
                return prev;
            }

            return list.length > 0 ? list : prev;
        });
    }, [requestDetail?.request?.items, editableQuantities, receivedItems]);

    // Change classroom for a specific unit
    const handleUnitClassroomChange = (unitKey, classroomId) => {
        const room = classroomMappings.find(cm => String(cm.id) === String(classroomId));
        setUnitIssuances(prev => prev.map(u => {
            if (u.unitKey === unitKey) {
                if (!room) {
                    return {
                        ...u,
                        classroomId: '',
                        roomNumber: '',
                        classSection: '',
                        staffName: '',
                        staffDesignation: ''
                    };
                }
                const inchargeName = `${room.firstName || ''} ${room.lastName || ''}`.trim() || 'Class Incharge';
                const roomLabel = room.className ? `${room.className} (${room.section || ''})` : (room.roomName || `Room ${room.roomNumber}`);
                return {
                    ...u,
                    classroomId: room.id,
                    roomNumber: String(room.roomNumber),
                    classSection: roomLabel,
                    staffName: inchargeName,
                    staffDesignation: room.designation || 'Class Incharge / PGT'
                };
            }
            return u;
        }));
    };

    // Bulk apply a classroom to all units
    const handleApplyClassroomToAll = (classroomId) => {
        const room = classroomMappings.find(cm => String(cm.id) === String(classroomId));
        if (!room) return;
        const inchargeName = `${room.firstName || ''} ${room.lastName || ''}`.trim() || 'Class Incharge';
        const roomLabel = room.className ? `${room.className} (${room.section || ''})` : (room.roomName || `Room ${room.roomNumber}`);
        setUnitIssuances(prev => prev.map(u => ({
            ...u,
            classroomId: room.id,
            roomNumber: String(room.roomNumber),
            classSection: roomLabel,
            staffName: inchargeName,
            staffDesignation: room.designation || 'Class Incharge / PGT'
        })));
        toast.success(`Assigned all hardware units to Room ${room.roomNumber}`);
    };

    // Validation functions for each step
    const validateStep = (step) => {
        switch (step) {
            case 1:
                if (!requestDetail?.request?.purchaseLetterUrl && !letterContent.trim() && !letterUpload && !cloudSelectedDoc) {
                    toast.error('Please upload a letter, select from cloud vault, or enter letter content');
                    return false;
                }
                return true;
            case 2:
                if (!requestDetail?.request?.committee?.length || requestDetail.request.committee.length < 3) {
                    toast.error('Please add at least 3 committee members');
                    return false;
                }
                return true;
            case 3:
                if (!requestDetail?.request?.items?.length) {
                    toast.error('Please add at least one item');
                    return false;
                }
                return true;
            case 4:
                const minVendors = (requestDetail?.request?.estimatedTotal || 0) > 100000 ? 5 : 3;
                if (selectedVendorIds.length < minVendors) {
                    toast.error(`Please select at least ${minVendors} vendors`);
                    return false;
                }
                const localVendorsSelected = selectedVendorIds.filter(id => vendors.find(v => v.id === id)?.isLocal).length;
                if (localVendorsSelected < 1) {
                    toast.error('At least 1 local vendor must be selected');
                    return false;
                }
                return true;
            case 5:
                const hasPrices = selectedVendorIds.every(vendorId => {
                    const prices = vendorQuotationPrices[vendorId] || {};
                    return Object.values(prices).some(p => parseFloat(p) > 0) ||
                        requestDetail?.request?.quotations?.find(q => (q.vendor?.id || q.vendorId) === vendorId);
                });

                if (!hasPrices) {
                    toast.error('Please enter quotation prices for all selected vendors');
                    return false;
                }
                return true;
            case 6:
                const lowest = getLowestVendor();
                if (!selectedVendorForPurchase && !lowest.vendorId) {
                    toast.error('Please enter quotation prices in Step 5');
                    return false;
                }
                return true;
            case 7:
                // Step 7: Net Amount & Quantity
                return true;
            case 8:
                // Step 8: Proceedings
                return true;
            case 9:
                // Step 9: Purchase Order
                return true;
            case 10:
                // Step 10: Bill & Payment Remittance
                if (!billUpload && !requestDetail?.request?.billUrl && !billNumber.trim() && !requestDetail?.request?.billNumber) {
                    toast.error('Please enter bill number or upload bill document');
                    return false;
                }
                return true;
            case 11:
                // Step 11: Received Items Verification & Unboxing Inspection (Gatekeeper)
                {
                    const items = requestDetail?.request?.items || [];
                    if (items.length === 0) {
                        toast.error('No procurement items found');
                        return false;
                    }
                    for (const item of items) {
                        const expected = editableQuantities[item.id] || item.quantity || 1;
                        const rec = receivedItems[item.id];
                        const verifiedQty = (rec?.serialNumbers && rec.serialNumbers.length > 0)
                            ? rec.serialNumbers.length
                            : (rec?.received || 0);
                        if (verifiedQty < expected) {
                            toast.error(`Item "${item.itemName}" requires all ${expected} units to be received and verified with serial numbers before proceeding (currently ${verifiedQty}/${expected}).`);
                            return false;
                        }
                    }
                    return true;
                }
            case 12:
                // Step 12: Installation & Storage Verification
                if (!installationLocationName.trim() && !installationRoomNumber.trim() && !installationPhotoUrl) {
                    toast.error('Please specify the installation or storage location/room');
                    return false;
                }
                return true;
            case 13:
                // Step 13: Classroom Hardware Issuance
                return true;
            case 14:
                // Step 14: Process Docket
                return true;
            default:
                return true;
        }
    };

    // Save step data to backend with animated progress bar
    const saveStepData = async (step) => {
        setSaveProgress({ active: true, percent: 25, statusText: 'Saving data...' });
        try {
            switch (step) {
                case 1:
                    if (cloudSelectedDoc?.url) {
                        setSaveProgress({ active: true, percent: 55, statusText: 'Saving cloud vault letter...' });
                        await procurementAPI.uploadPurchaseLetter(selectedRequest.id, {
                            purchaseLetterUrl: cloudSelectedDoc.url,
                            purchaseLetterName: cloudSelectedDoc.name,
                            memoVideNo: memoVideNo.trim()
                        });
                        toast.success('Cloud letter linked successfully!');
                    } else if (letterUpload && letterUpload instanceof File) {
                        setSaveProgress({ active: true, percent: 55, statusText: 'Uploading letter...' });
                        const uploadRes = await uploadAPI.uploadProcurementDoc(
                            selectedRequest.id,
                            'purchaseLetter',
                            letterUpload
                        );
                        if (uploadRes.data?.success) {
                            toast.success('Letter uploaded successfully!');
                        }
                    } else if (letterContent.trim()) {
                        setSaveProgress({ active: true, percent: 55, statusText: 'Saving letter content...' });
                        await procurementAPI.uploadPurchaseLetter(selectedRequest.id, {
                            letterContent: letterContent.trim(),
                            memoVideNo: memoVideNo.trim()
                        });
                    }
                    if (memoVideNo.trim()) {
                        await procurementAPI.updateRequest(selectedRequest.id, {
                            memoVideNo: memoVideNo.trim()
                        });
                    }
                    setSaveProgress({ active: true, percent: 85, statusText: 'Refreshing data...' });
                    await openRequestDetail(selectedRequest, true);
                    break;
                case 2:
                    await openRequestDetail(selectedRequest, true);
                    break;
                case 3:
                    await openRequestDetail(selectedRequest, true);
                    break;
                case 4:
                    // Persist CFQ Letter No & extra agreement settings if any
                    try {
                        let uploadedAgreementUrl = cfqAgreementFileUrl;
                        if (cfqAgreementFile) {
                            setSaveProgress({ active: true, percent: 50, statusText: 'Uploading agreement document...' });
                            const formData = new FormData();
                            formData.append('file', cfqAgreementFile);
                            formData.append('folder', 'procurement-agreements');
                            const upRes = await uploadAPI.uploadFile(formData);
                            uploadedAgreementUrl = upRes.data?.url || upRes.data?.data?.url || '';
                            setCfqAgreementFileUrl(uploadedAgreementUrl);
                        }
                        await procurementAPI.updateRequest(selectedRequest.id, {
                            cfqLetterNo: cfqLetterNo.trim(),
                            cfqAgreementMode,
                            cfqAgreementText: cfqAgreementText.trim(),
                            cfqAgreementFileUrl: cfqCloudDoc?.url || uploadedAgreementUrl || '',
                            cfqCloudDoc: cfqCloudDoc || null
                        });
                    } catch (err) {
                        console.error('Failed to save Step 4 CFQ settings:', err);
                    }
                    await openRequestDetail(selectedRequest, true);
                    break;
                case 5:
                    setSaveProgress({ active: true, percent: 45, statusText: 'Saving vendor quotations...' });
                    for (const vendorId of selectedVendorIds) {
                        const prices = vendorQuotationPrices[vendorId] || {};
                        const items = requestDetail?.request?.items || [];
                        const hasAnyPrice = items.some(item => prices[item.id] && parseFloat(prices[item.id]) > 0);

                        if (hasAnyPrice) {
                            const existingQuotation = requestDetail?.request?.quotations?.find(q => (q.vendor?.id || q.vendorId) === vendorId);
                            const qNumber = vendorQuotationNumbers[vendorId]?.trim() || `QT-${Date.now().toString(36).toUpperCase()}`;

                            if (!existingQuotation) {
                                const newQuotationRes = await procurementAPI.addQuotation(selectedRequest.id, {
                                    vendorId,
                                    quotationNumber: qNumber,
                                    quotationDate: new Date().toISOString().split('T')[0],
                                    items: items.map(item => ({
                                        procurementItemId: item.id,
                                        unitPrice: parseFloat(prices[item.id]) || 0,
                                        quantity: item.quantity
                                    }))
                                });

                                const docFile = vendorQuotationDocs[vendorId];
                                if (docFile && docFile instanceof File && newQuotationRes?.data?.id) {
                                    try {
                                        await uploadAPI.uploadQuotationDoc(newQuotationRes.data.id, docFile);
                                    } catch (uploadErr) {
                                        console.error('Quotation doc upload error:', uploadErr);
                                    }
                                }
                            } else {
                                try {
                                    await procurementAPI.updateQuotation(selectedRequest.id, existingQuotation.id, {
                                        quotationNumber: qNumber,
                                        items: items.map(item => ({
                                            procurementItemId: item.id,
                                            unitPrice: parseFloat(prices[item.id]) || 0,
                                            quantity: item.quantity
                                        }))
                                    });
                                } catch (updateErr) {
                                    console.error('Quotation update error:', updateErr);
                                }
                                const docFile = vendorQuotationDocs[vendorId];
                                if (docFile && docFile instanceof File) {
                                    try {
                                        await uploadAPI.uploadQuotationDoc(existingQuotation.id, docFile);
                                    } catch (uploadErr) {
                                        console.error('Quotation doc upload error:', uploadErr);
                                    }
                                }
                            }
                        }
                    }
                    setSaveProgress({ active: true, percent: 85, statusText: 'Refreshing data...' });
                    await openRequestDetail(selectedRequest, true);
                    break;
                case 6:
                    const lowest = getLowestVendor();
                    const targetVendorId = selectedVendorForPurchase || lowest.vendorId;
                    if (targetVendorId) {
                        setSaveProgress({ active: true, percent: 50, statusText: 'Saving vendor selection...' });
                        const items = requestDetail?.request?.items || [];
                        const prices = vendorQuotationPrices[targetVendorId] || {};

                        const approvedItems = items.map(item => ({
                            itemId: item.id,
                            vendorId: targetVendorId,
                            unitPrice: parseFloat(prices[item.id]) || item.approvedUnitPrice || 0,
                            quantity: editableQuantities[item.id] ?? item.quantity
                        }));

                        await procurementAPI.approveRequest(selectedRequest.id, approvedItems);
                        setSaveProgress({ active: true, percent: 85, statusText: 'Refreshing...' });
                        await openRequestDetail(selectedRequest, true);
                    }
                    break;
                case 7:
                    setSaveProgress({ active: true, percent: 50, statusText: 'Saving Net Amount & Quantities...' });
                    if (selectedVendorForPurchase) {
                        const items = requestDetail?.request?.items || [];
                        const prices = vendorQuotationPrices[selectedVendorForPurchase] || {};
                        const defaultGstRate = vendorGlobalGst[selectedVendorForPurchase] ?? (vendorGstSettings[selectedVendorForPurchase]?.gstRate ?? netAmountGst);

                        let subtotal = 0;
                        let totalGst = 0;

                        const approvedItems = items.map(item => {
                            const price = item.approvedUnitPrice || parseFloat(prices[item.id]) || 0;
                            const qty = editableQuantities[item.id] ?? item.quantity;
                            const itemGstRate = vendorItemGst[selectedVendorForPurchase]?.[item.id] ?? defaultGstRate;

                            subtotal += price * qty;
                            totalGst += (price * itemGstRate / 100) * qty;

                            return {
                                itemId: item.id,
                                vendorId: item.approvedVendorId || selectedVendorForPurchase,
                                unitPrice: price,
                                quantity: qty
                            };
                        });

                        const grandTotal = Math.round(subtotal + totalGst);
                        await procurementAPI.approveRequest(selectedRequest.id, approvedItems, grandTotal);
                    }
                    await openRequestDetail(selectedRequest, true);
                    break;
                case 8:
                    setSaveProgress({ active: true, percent: 50, statusText: 'Saving proceedings...' });
                    if (proceedingsDate) {
                        await procurementAPI.updateRequest(selectedRequest.id, {
                            proceedingsDate: new Date(proceedingsDate)
                        });
                    }
                    await openRequestDetail(selectedRequest, true);
                    break;
                case 9:
                    setSaveProgress({ active: true, percent: 50, statusText: 'Saving Purchase Order...' });
                    const activePoNumber = poNumber?.trim() || orderForm.poNumber?.trim() || `MSLDH/2026/${selectedRequest?.id?.slice(0, 4).toUpperCase()}`;
                    if (poCloudDoc?.url) {
                        try {
                            await procurementAPI.updateRequest(selectedRequest.id, {
                                poUrl: poCloudDoc.url,
                                poNumber: activePoNumber
                            });
                        } catch (e) {
                            console.error('PO Cloud update error:', e);
                        }
                    } else if (poUploadFile && poUploadFile instanceof File) {
                        try {
                            await uploadAPI.uploadProcurementDoc(selectedRequest.id, 'po', poUploadFile);
                        } catch (e) {
                            console.error('PO Upload error:', e);
                        }
                    }
                    if (selectedVendorForPurchase) {
                        const items = requestDetail?.request?.items || [];
                        const prices = vendorQuotationPrices[selectedVendorForPurchase] || {};

                        const approvedItems = items.map(item => ({
                            itemId: item.id,
                            vendorId: item.approvedVendorId || selectedVendorForPurchase,
                            unitPrice: item.approvedUnitPrice || parseFloat(prices[item.id]) || 0,
                            quantity: editableQuantities[item.id] ?? item.quantity
                        }));

                        await procurementAPI.approveRequest(selectedRequest.id, approvedItems);
                        await procurementAPI.markOrdered(selectedRequest.id, {
                            poNumber: activePoNumber
                        });
                    }
                    setSaveProgress({ active: true, percent: 85, statusText: 'Refreshing...' });
                    await openRequestDetail(selectedRequest, true); // Keep step!
                    break;
                case 10:
                    setSaveProgress({ active: true, percent: 40, statusText: 'Saving Bill & Payment...' });
                    if (billUpload && billUpload instanceof File) {
                        try {
                            await uploadAPI.uploadProcurementDoc(selectedRequest.id, 'bill', billUpload);
                        } catch (err) {
                            console.error('Bill upload error:', err);
                        }
                    }
                    if (chequeUpload && chequeUpload instanceof File) {
                        try {
                            await uploadAPI.uploadProcurementDoc(selectedRequest.id, 'cheque', chequeUpload);
                        } catch (err) {
                            console.error('Cheque upload error:', err);
                        }
                    }
                    if (billNumber?.trim() || billAmount) {
                        try {
                            await procurementAPI.addBill(selectedRequest.id, {
                                billNumber: billNumber || (billUpload?.name || 'BILL'),
                                billDate: billDate,
                                billAmount: billAmount
                            });
                        } catch (err) {
                            console.error('Bill details error:', err);
                        }
                    }
                    if (chequeNumber?.trim() || paymentMethod) {
                        try {
                            await procurementAPI.addPayment(selectedRequest.id, {
                                paymentMethod: paymentMethod,
                                chequeNumber: chequeNumber,
                                paymentDate: paymentDate,
                                paymentReference: chequeNumber
                            });
                        } catch (err) {
                            console.error('Payment error:', err);
                        }
                    }
                    setSaveProgress({ active: true, percent: 85, statusText: 'Refreshing...' });
                    await openRequestDetail(selectedRequest, true); // Keep step!
                    break;
                case 11:
                    setSaveProgress({ active: true, percent: 30, statusText: 'Saving item verifications & unboxing media...' });
                    let uploadedUnboxingUrl = unboxingMediaUrl;
                    if (unboxingMediaFile && unboxingMediaFile instanceof File) {
                        try {
                            setIsUploadingUnboxingMedia(true);
                            const uploadRes = await uploadAPI.uploadProcurementDoc(selectedRequest.id, 'receivingVideo', unboxingMediaFile);
                            if (uploadRes.data?.data?.url) {
                                uploadedUnboxingUrl = uploadRes.data.data.url;
                                setUnboxingMediaUrl(uploadedUnboxingUrl);
                            }
                        } catch (mediaErr) {
                            console.error('Unboxing media upload error:', mediaErr);
                            toast.error('Failed to upload unboxing media');
                        } finally {
                            setIsUploadingUnboxingMedia(false);
                        }
                    }

                    // Prepare item inspections map
                    const itemInspections = {};
                    Object.entries(receivedItems).forEach(([itemId, it]) => {
                        itemInspections[itemId] = {
                            condition: it.condition || 'good',
                            remarks: it.remarks || '',
                            verifiedCount: (it.serialNumbers || []).length
                        };
                    });

                    try {
                        await procurementAPI.markReceived(selectedRequest.id, {
                            receivedItems: receivedItems,
                            status: 'received',
                            receivingVideoUrl: uploadedUnboxingUrl || undefined,
                            receivingNotes: {
                                itemInspections,
                                unboxingMedia: uploadedUnboxingUrl ? {
                                    url: uploadedUnboxingUrl,
                                    type: unboxingMediaType
                                } : undefined
                            }
                        });
                    } catch (err) {
                        console.error('Mark received error:', err);
                    }
                    setSaveProgress({ active: true, percent: 85, statusText: 'Refreshing...' });
                    await openRequestDetail(selectedRequest, true);
                    break;
                case 12:
                    setSaveProgress({ active: true, percent: 35, statusText: 'Saving installation & storage verification...' });
                    let uploadedInstallPhotoUrl = installationPhotoUrl;
                    if (installationPhotoFile && installationPhotoFile instanceof File) {
                        try {
                            setIsUploadingInstallationPhoto(true);
                            const photoRes = await uploadAPI.uploadProcurementDoc(selectedRequest.id, 'installationPhoto', installationPhotoFile);
                            if (photoRes.data?.data?.url) {
                                uploadedInstallPhotoUrl = photoRes.data.data.url;
                                setInstallationPhotoUrl(uploadedInstallPhotoUrl);
                            }
                        } catch (pErr) {
                            console.error('Installation photo upload error:', pErr);
                            toast.error('Failed to upload installation photo');
                        } finally {
                            setIsUploadingInstallationPhoto(false);
                        }
                    }

                    try {
                        await procurementAPI.updateRequest(selectedRequest.id, {
                            receivingNotes: {
                                installation: {
                                    locationType: installationLocationType,
                                    locationName: installationLocationName,
                                    roomNumber: installationRoomNumber,
                                    rackShelf: installationRackShelf,
                                    technicianName: installationTechnicianName,
                                    installationDate: installationDate,
                                    photoUrl: uploadedInstallPhotoUrl || undefined,
                                    notes: installationNotes
                                }
                            }
                        });
                    } catch (instErr) {
                        console.error('Installation details save error:', instErr);
                    }
                    setSaveProgress({ active: true, percent: 85, statusText: 'Refreshing...' });
                    await openRequestDetail(selectedRequest, true);
                    break;
                case 13:
                    setSaveProgress({ active: true, percent: 30, statusText: 'Issuing hardware to classrooms & generating loan vouchers...' });
                    try {
                        const unitsToIssue = unitIssuances && unitIssuances.length > 0 ? unitIssuances : [];
                        const grouped = {};
                        unitsToIssue.forEach(u => {
                            const roomNum = u.roomNumber || (selectedClassroomData?.roomNumber ? String(selectedClassroomData.roomNumber) : '1');
                            if (!grouped[roomNum]) {
                                grouped[roomNum] = {
                                    roomNumber: roomNum,
                                    classSection: u.classSection || `Room ${roomNum}`,
                                    staffName: u.staffName || 'Class Incharge',
                                    staffDesignation: u.staffDesignation || 'Class Incharge / PGT',
                                    items: []
                                };
                            }
                            grouped[roomNum].items.push({
                                nomenclature: u.itemName,
                                serialNo: u.serialNumber || '-',
                                quantity: 1,
                                remarks: u.remarks || `Procured via ${requestDetail?.request?.title}`
                            });
                        });

                        const issuancesPayload = Object.values(grouped);
                        if (issuancesPayload.length > 0) {
                            const res = await procurementAPI.issueClassroomHardware(selectedRequest.id, {
                                issuances: issuancesPayload,
                                classroomAssignments: unitsToIssue
                            });
                            if (res.data?.success && Array.isArray(res.data.data?.vouchers)) {
                                setIssuedLoanVouchers(res.data.data.vouchers);
                                toast.success(`Generated ${res.data.data.vouchers.length} Classroom Loan Voucher(s)`);
                            }
                        }
                    } catch (issueErr) {
                        console.error('Issuance in saveStepData error:', issueErr);
                    }
                    setSaveProgress({ active: true, percent: 85, statusText: 'Refreshing data...' });
                    await openRequestDetail(selectedRequest, true);
                    break;
                case 14:
                    setSaveProgress({ active: true, percent: 50, statusText: 'Finalizing procurement...' });
                    await procurementAPI.updateRequest(selectedRequest.id, { status: 'completed' });
                    await openRequestDetail(selectedRequest, true);
                    break;
            }
            setSaveProgress({ active: true, percent: 100, statusText: 'Saved successfully!' });
            setTimeout(() => setSaveProgress({ active: false, percent: 0, statusText: '' }), 400);
            toast.success(`Step ${step} data saved`);
            return true;
        } catch (error) {
            console.error(`Step ${step} save error:`, error);
            setSaveProgress({ active: false, percent: 0, statusText: '' });
            toast.error(`Failed to save Step ${step} data`);
            return false;
        }
    };

    // Save and proceed to next step
    const saveAndNext = async (currentStep) => {
        if (!validateStep(currentStep)) return;
        const saved = await saveStepData(currentStep);
        if (saved) {
            const nextStep = currentStep + 1;
            setWorkflowStep(nextStep);
            try {
                await procurementAPI.saveStep(selectedRequest.id, nextStep);
            } catch (e) {
                console.error('Failed to persist step:', e);
            }
        }
    };

    // Check if step is complete (without showing toast errors)
    const isStepComplete = (step) => {
        switch (step) {
            case 1:
                return !!(requestDetail?.request?.purchaseLetterUrl || letterUpload || letterContent.trim() || cloudSelectedDoc);
            case 2:
                return (requestDetail?.request?.committee?.length || 0) >= 3;
            case 3:
                return (requestDetail?.request?.items?.length || 0) >= 1;
            case 4:
                const localCount = selectedVendorIds.filter(id => vendors.find(v => v.id === id)?.isLocal).length;
                return selectedVendorIds.length >= 3 && localCount >= 1;
            case 5:
                if (selectedVendorIds.length === 0) return false;
                for (const vendorId of selectedVendorIds) {
                    const prices = vendorQuotationPrices[vendorId] || {};
                    for (const item of requestDetail?.request?.items || []) {
                        if (!prices[item.id] || parseFloat(prices[item.id]) <= 0) return false;
                    }
                }
                return true;
            case 6:
                return !!(selectedVendorForPurchase || getLowestVendor().vendorId);
            case 7:
                return !!(selectedVendorForPurchase || getLowestVendor().vendorId);
            case 8:
                return !!(requestDetail?.request?.proceedingsDate || proceedingsDate);
            case 9:
                return !!(requestDetail?.request?.poNumber || orderForm.poNumber || poNumber || poCloudDoc || poUploadFile);
            case 10:
                return !!(billUpload || billNumber.trim() || requestDetail?.request?.billNumber || requestDetail?.request?.billUrl);
            case 11:
                {
                    const items = requestDetail?.request?.items || [];
                    if (items.length === 0) return false;
                    return items.every(item => {
                        const expected = editableQuantities[item.id] || item.quantity || 1;
                        const rec = receivedItems[item.id];
                        const verifiedQty = (rec?.serialNumbers && rec.serialNumbers.length > 0)
                            ? rec.serialNumbers.length
                            : (rec?.received || 0);
                        return verifiedQty >= expected;
                    });
                }
            case 12:
                return !!(installationLocationName.trim() || installationRoomNumber.trim() || installationPhotoUrl);
            case 13:
                return (classroomIssuances.length > 0 || issuedLoanVouchers.length > 0 || unitIssuances.length > 0 || requestDetail?.request?.status === 'completed');
            case 14:
                return requestDetail?.request?.status === 'completed';
            default:
                return false;
        }
    };

    // Get highest completed step (for tab navigation)
    const getHighestAccessibleStep = () => {
        for (let i = 1; i <= 14; i++) {
            if (!isStepComplete(i)) return i;
        }
        return 14;
    };

    // Number to words helper
    const numberToWords = (num) => {
        const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
        const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
        if (num === 0) return 'Zero';
        if (num < 20) return ones[num];
        if (num < 100) return tens[Math.floor(num / 10)] + (num % 10 ? ' ' + ones[num % 10] : '');
        if (num < 1000) return ones[Math.floor(num / 100)] + ' Hundred' + (num % 100 ? ' ' + numberToWords(num % 100) : '');
        if (num < 100000) return numberToWords(Math.floor(num / 1000)) + ' Thousand' + (num % 1000 ? ' ' + numberToWords(num % 1000) : '');
        if (num < 10000000) return numberToWords(Math.floor(num / 100000)) + ' Lakh' + (num % 100000 ? ' ' + numberToWords(num % 100000) : '');
        return numberToWords(Math.floor(num / 10000000)) + ' Crore' + (num % 10000000 ? ' ' + numberToWords(num % 10000000) : '');
    };

    // Calculate vendor total from prices map (per-unit rates; includes item GST or global GST)
    const calculateVendorTotal = (vendorId, includeGst = true) => {
        const prices = vendorQuotationPrices[vendorId] || {};
        const defaultGst = vendorGlobalGst[vendorId] ?? (vendorGstSettings[vendorId]?.gstRate ?? 18);
        const itemGsts = vendorItemGst[vendorId] || {};

        let subtotal = 0;
        let totalGst = 0;

        requestDetail?.request?.items?.forEach(item => {
            const price = parseFloat(prices[item.id]) || 0;
            const base = price; // Per-unit item rate
            const rate = itemGsts[item.id] !== undefined ? itemGsts[item.id] : defaultGst;
            subtotal += base;
            totalGst += base * (rate / 100);
        });

        if (includeGst) {
            return subtotal + totalGst;
        }
        return subtotal;
    };

    // Calculate total GST amount for vendor based on per-unit rates
    const calculateVendorGstTotal = (vendorId) => {
        const prices = vendorQuotationPrices[vendorId] || {};
        const defaultGst = vendorGlobalGst[vendorId] ?? (vendorGstSettings[vendorId]?.gstRate ?? 18);
        const itemGsts = vendorItemGst[vendorId] || {};

        let totalGst = 0;
        requestDetail?.request?.items?.forEach(item => {
            const price = parseFloat(prices[item.id]) || 0;
            const base = price; // Per-unit item rate
            const rate = itemGsts[item.id] !== undefined ? itemGsts[item.id] : defaultGst;
            totalGst += base * (rate / 100);
        });
        return totalGst;
    };

    // Calculate total with editable quantities for Purchase Order
    const calculatePOTotal = () => {
        return requestDetail?.request?.items?.reduce((sum, item) => {
            const price = parseFloat(vendorQuotationPrices[selectedVendorForPurchase]?.[item.id]) || 0;
            const qty = editableQuantities[item.id] ?? item.quantity;
            return sum + (price * qty);
        }, 0) || 0;
    };

    // Find vendor with lowest total
    const getLowestVendor = () => {
        let lowestVendor = null;
        let lowestTotal = Infinity;
        selectedVendorIds.forEach(vid => {
            const total = calculateVendorTotal(vid);
            if (total > 0 && total < lowestTotal) {
                lowestTotal = total;
                lowestVendor = vid;
            }
        });
        return { vendorId: lowestVendor, total: lowestTotal };
    };

    // Automatically auto-select lowest bidder (L1) when quotations are updated
    useEffect(() => {
        if (selectedVendorIds.length > 0) {
            const lowest = getLowestVendor();
            if (lowest.vendorId && lowest.vendorId !== selectedVendorForPurchase) {
                setSelectedVendorForPurchase(lowest.vendorId);
            }
        }
    }, [vendorQuotationPrices, vendorItemGst, vendorGlobalGst, selectedVendorIds]);

    useEffect(() => {
        if (_hasHydrated && !isAuthenticated) router.push('/login');
    }, [_hasHydrated, isAuthenticated, router]);

    useEffect(() => {
        if (_hasHydrated && isAuthenticated) {
            loadData();
        }
    }, [_hasHydrated, isAuthenticated, selectedSessionId]);

    const loadData = async () => {
        try {
            console.log('Loading procurement data...');
            const reqQuery = {};
            if (selectedSessionId && selectedSessionId !== 'all') {
                reqQuery.academicYearId = selectedSessionId;
            }

            const [reqRes, vendorRes, staffRes, classMappingRes] = await Promise.all([
                procurementAPI.getRequests(reqQuery).catch(e => {
                    console.error('Requests error:', e);
                    return { data: { data: [] } };
                }),
                procurementAPI.getVendors().catch(e => {
                    console.error('Vendors error:', e);
                    toast.error(e.response?.data?.message || 'Failed to load vendors');
                    return { data: { data: [] } };
                }),
                procurementAPI.getStaff().catch(e => {
                    console.error('Staff error:', e);
                    return { data: { data: [] } };
                }),
                labsAPI.getClassroomMappings().catch(e => {
                    console.error('Classrooms load error:', e);
                    return { data: { data: { classrooms: [] } } };
                })
            ]);
            setRequests(Array.isArray(reqRes.data?.data) ? reqRes.data.data : []);
            setVendors(Array.isArray(vendorRes.data?.data) ? vendorRes.data.data : []);
            setStaffList(Array.isArray(staffRes.data?.data) ? staffRes.data.data : []);
            const rooms = classMappingRes.data?.data?.rooms || classMappingRes.data?.data?.classrooms || [];
            setClassroomMappings(rooms);
        } catch (error) {
            console.error('Load data error:', error);
            toast.error('Failed to load data: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleAddCommitteeMember = async () => {
        if (!selectedStaffId) return;

        // Check for duplicate
        if (requestDetail?.request?.committee?.some(m => m.userId === selectedStaffId)) {
            toast.error('This member is already in the committee');
            return;
        }

        try {
            await procurementAPI.addCommitteeMember(selectedRequest.id, { userId: selectedStaffId, role: committeeRole });
            toast.success('Committee member added');
            setSelectedStaffId('');
            setCommitteeRole('member');
            await openRequestDetail(selectedRequest, true);
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to add member');
        }
    };

    const handleAddCandidate = async (candidateUserId, role = 'member') => {
        if (!candidateUserId) return;
        if (requestDetail?.request?.committee?.some(m => m.userId === candidateUserId)) {
            toast.error('This member is already in the committee');
            return;
        }
        if ((requestDetail?.request?.committee?.length || 0) >= 5) {
            toast.error('Maximum 5 committee members allowed');
            return;
        }
        try {
            await procurementAPI.addCommitteeMember(selectedRequest.id, { userId: candidateUserId, role });
            toast.success('Committee member appointed');
            await openRequestDetail(selectedRequest, true);
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to add member');
        }
    };

    const handleSelectInventoryDevice = (device) => {
        if (!device) return;
        const brandModel = `${device.brand || ''} ${device.modelNo || ''}`.trim();
        const generatedName = brandModel ? `${brandModel} (${device.itemNumber})` : device.itemNumber;
        
        let initialSpecs = '';
        if (device.specs && typeof device.specs === 'object') {
            initialSpecs = Object.entries(device.specs)
                .map(([k, v]) => `• ${k.toUpperCase()}: ${v}`)
                .join('\n');
        }

        const deviceGoldenParams = (device.goldenParameters && typeof device.goldenParameters === 'object')
            ? device.goldenParameters
            : {};

        if (inventoryPickerTarget === 'edit') {
            setEditingItemForm(prev => ({
                ...prev,
                itemName: prev.itemName || generatedName,
                itemType: device.itemType || prev.itemType || 'pc',
                specifications: prev.specifications ? `${prev.specifications}\n${initialSpecs}`.trim() : initialSpecs,
                goldenParameters: { ...deviceGoldenParams, ...prev.goldenParameters },
                inventoryItemId: device.id
            }));
        } else {
            setNewItemForm(prev => ({
                ...prev,
                itemName: generatedName,
                itemType: device.itemType || 'pc',
                specifications: initialSpecs,
                goldenParameters: deviceGoldenParams,
                inventoryItemId: device.id
            }));
        }

        toast.success(`Selected "${device.itemNumber}" from Lab Inventory`);
    };

    const handleAddNewItem = async () => {
        if (!newItemForm.itemName.trim()) {
            toast.error('Item name is required');
            return;
        }
        try {
            await procurementAPI.addItem(selectedRequest.id, {
                itemName: newItemForm.itemName.trim(),
                itemType: newItemForm.itemType || 'pc',
                specifications: newItemForm.specifications?.trim() || null,
                goldenParameters: Object.keys(newItemForm.goldenParameters || {}).length > 0 ? newItemForm.goldenParameters : null,
                inventoryItemId: newItemForm.inventoryItemId || null,
                warranty: newItemForm.warranty?.trim() || null,
                quantity: 1, // Quantity is per-unit; final total quantities are decided at Step 7 Net Amount
                unit: newItemForm.unit,
                estimatedUnitPrice: parseFloat(newItemForm.estimatedUnitPrice) || null
            });
            toast.success('Item added');
            setNewItemForm({ itemName: '', itemType: 'pc', specifications: '', warranty: '1', quantity: 1, unit: 'pcs', estimatedUnitPrice: '', goldenParameters: {}, inventoryItemId: null });
            await openRequestDetail(selectedRequest, true);
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to add item');
        }
    };

    const handleStartEditItem = (item) => {
        setEditingItemId(item.id);
        setEditingItemForm({
            itemName: item.itemName,
            itemType: item.itemType || 'pc',
            specifications: item.specifications || '',
            warranty: item.warranty || '1',
            quantity: item.quantity || 1,
            unit: item.unit || 'pcs',
            estimatedUnitPrice: item.estimatedUnitPrice || '',
            goldenParameters: item.goldenParameters && typeof item.goldenParameters === 'object' ? item.goldenParameters : {},
            inventoryItemId: item.inventoryItemId || null
        });
    };

    const handleSaveEditItem = async (itemId) => {
        if (!editingItemForm.itemName.trim()) {
            toast.error('Item name is required');
            return;
        }
        try {
            await procurementAPI.updateItem(selectedRequest.id, itemId, {
                itemName: editingItemForm.itemName.trim(),
                itemType: editingItemForm.itemType || 'pc',
                specifications: editingItemForm.specifications?.trim() || null,
                goldenParameters: Object.keys(editingItemForm.goldenParameters || {}).length > 0 ? editingItemForm.goldenParameters : null,
                inventoryItemId: editingItemForm.inventoryItemId || null,
                warranty: editingItemForm.warranty?.trim() || null,
                quantity: parseInt(editingItemForm.quantity) || 1,
                unit: editingItemForm.unit,
                estimatedUnitPrice: parseFloat(editingItemForm.estimatedUnitPrice) || null
            });
            toast.success('Item updated');
            setEditingItemId(null);
            await openRequestDetail(selectedRequest, true);
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to update item');
        }
    };

    const handleDeleteItem = async (itemId) => {
        if (!confirm('Are you sure you want to remove this item?')) return;
        try {
            await procurementAPI.deleteItem(selectedRequest.id, itemId);
            toast.success('Item removed');
            await openRequestDetail(selectedRequest, true);
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to delete item');
        }
    };

    const handleRemoveCommitteeMember = async (memberId) => {
        try {
            await procurementAPI.removeCommitteeMember(selectedRequest.id, memberId);
            toast.success('Member removed');
            await openRequestDetail(selectedRequest, true);
        } catch (error) {
            toast.error('Failed to remove member');
        }
    };

    const [docketHtml, setDocketHtml] = useState('');

    const buildProcurementDocketHtml = (previewData) => {
        if (!previewData) return '';
        const { school, request, comparison, vendors, totalApproved, committee } = previewData;
        const vendorNames = (vendors || []).map(v => v.name);
        const today = formatDate(new Date());
        const isComplete = request.status === 'received' || request.status === 'completed';

        // Helper to render letterhead at the top of every generated institutional A4 page
        const letterheadSrc = school?.letterheadUrl || '/letterhead.png';
        const renderLetterhead = (sectionTitle) => `
            <div class="letterhead-container">
                ${letterheadSrc ? `
                    <div class="letterhead-img-wrapper" style="text-align: center; margin-bottom: 12px; border-bottom: 2px solid #1e3a8a; padding-bottom: 8px;">
                        <img src="${letterheadSrc}" alt="${school?.name || 'Senior Secondary Residential School for Meritorious Students'}" style="width: 100%; max-height: 125px; object-fit: contain;" />
                    </div>
                ` : `
                    <div class="letterhead-header">
                        ${school?.logoUrl ? `<img src="${school.logoUrl}" alt="Logo" style="max-height: 60px; margin-bottom: 4px;" />` : ''}
                        <h1 style="margin: 0; font-size: 22px; font-weight: bold; color: #1e3a8a; text-transform: uppercase;">${school?.name || 'INSTITUTION NAME'}</h1>
                        <p style="margin: 2px 0; font-size: 13px; color: #475569;">${school?.address || ''}${school?.pinCode ? ', PIN: ' + school.pinCode : ''}</p>
                        <p style="margin: 1px 0; font-size: 12px; color: #64748b;">
                            ${school?.email ? 'Email: ' + school.email : ''}
                            ${school?.phone1 ? ' | Tel: ' + school.phone1 : ''}
                            ${school?.phone2 ? ' / ' + school.phone2 : ''}
                        </p>
                        <div style="height: 2px; background: #1e3a8a; margin: 8px 0 14px 0;"></div>
                    </div>
                `}
                ${sectionTitle ? `<div class="section-title">${sectionTitle}</div>` : ''}
            </div>
        `;

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8" />
            <title>Procurement Process Docket - ${request.title}</title>
            <style>
                @page { size: A4 portrait; margin: 15mm; }
                * { box-sizing: border-box; }
                html, body {
                    margin: 0;
                    padding: 0;
                    background-color: #525659;
                    font-family: Arial, Helvetica, sans-serif;
                    font-size: 14px;
                    line-height: 1.5;
                    color: #0f172a;
                    -webkit-font-smoothing: antialiased;
                }
                .page {
                    width: 210mm;
                    min-height: 297mm;
                    margin: 25px auto;
                    padding: 20mm;
                    background: #ffffff;
                    box-shadow: 0 4px 18px rgba(0, 0, 0, 0.45);
                    border-radius: 2px;
                    page-break-after: always;
                    position: relative;
                }
                .page:last-child {
                    page-break-after: avoid;
                    margin-bottom: 25px;
                }
                .letterhead-container {
                    text-align: center;
                    margin-bottom: 14px;
                }
                .section-title {
                    background: #1e3a8a;
                    color: #ffffff;
                    padding: 8px 14px;
                    font-size: 14px;
                    font-weight: bold;
                    letter-spacing: 0.5px;
                    border-radius: 4px;
                    margin: 10px 0 14px 0;
                    text-transform: uppercase;
                    text-align: left;
                }
                table {
                    width: 100%;
                    border-collapse: collapse;
                    margin: 14px 0;
                    font-size: 13px;
                }
                th, td {
                    border: 1px solid #cbd5e1;
                    padding: 7px 9px;
                    text-align: left;
                }
                th {
                    background: #f1f5f9;
                    color: #0f172a;
                    font-weight: bold;
                }
                .lowest {
                    background: #dcfce7;
                    font-weight: bold;
                    color: #166534;
                }
                .total-row {
                    font-weight: bold;
                    background: #f8fafc;
                }
                .summary-box {
                    background: #f8fafc;
                    padding: 12px 16px;
                    border: 1px solid #e2e8f0;
                    border-radius: 6px;
                    margin: 14px 0;
                    font-size: 13.5px;
                }
                .signatures {
                    display: flex;
                    justify-content: space-between;
                    margin-top: 35px;
                    padding-top: 10px;
                }
                .signature {
                    text-align: center;
                    width: 160px;
                }
                .signature-line {
                    border-top: 1.5px solid #0f172a;
                    margin-top: 40px;
                    padding-top: 5px;
                    font-size: 12px;
                    font-weight: 600;
                }
                .meta-info {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 10px;
                    margin: 12px 0;
                    font-size: 13.5px;
                }
                .meta-info p {
                    margin: 3px 0;
                }
                .doc-embed-container {
                    width: 100%;
                    height: 245mm;
                    margin-top: 10px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .doc-embed-frame {
                    width: 100%;
                    height: 100%;
                    border: 1px solid #cbd5e1;
                    border-radius: 4px;
                    background: #f8fafc;
                }
                .doc-embed-img {
                    max-width: 100%;
                    max-height: 100%;
                    object-fit: contain;
                    border: 1px solid #e2e8f0;
                    border-radius: 4px;
                }
                .uploaded-doc-badge {
                    background: #eff6ff;
                    border-left: 4px solid #2563eb;
                    padding: 8px 12px;
                    font-size: 13.5px;
                    font-weight: bold;
                    color: #1e40af;
                    border-radius: 4px;
                    margin-bottom: 10px;
                }

                /* Comparative Statement: Rotated 90deg on portrait screens, printed landscape */
                @media screen {
                    .page.comparative-sheet {
                        width: 210mm;
                        height: 297mm;
                        min-height: 297mm;
                        max-height: 297mm;
                        padding: 0;
                        overflow: hidden;
                        position: relative;
                    }
                    .comparative-content-rotated {
                        width: 265mm;
                        height: 180mm;
                        position: absolute;
                        top: 15mm;
                        left: 15mm;
                        transform-origin: 0 0;
                        transform: translate(180mm, 0) rotate(90deg);
                    }
                }
                @media print {
                    @page {
                        size: A4 portrait;
                        margin: 0;
                    }
                    @page comparative-landscape {
                        size: A4 landscape;
                        margin: 0;
                    }
                    html, body {
                        background: #ffffff !important;
                        padding: 0 !important;
                        margin: 0 !important;
                        width: 100% !important;
                    }
                    .no-print-bar {
                        display: none !important;
                    }
                    .page {
                        width: 100% !important;
                        min-height: 100% !important;
                        margin: 0 !important;
                        padding: 18mm 16mm !important;
                        box-sizing: border-box !important;
                        box-shadow: none !important;
                        border-radius: 0 !important;
                        page-break-after: always !important;
                    }
                    .page.comparative-sheet {
                        page: comparative-landscape !important;
                        width: 100% !important;
                        height: auto !important;
                        max-height: none !important;
                        padding: 14mm 12mm !important;
                        overflow: visible !important;
                    }
                    .comparative-content-rotated {
                        transform: none !important;
                        position: static !important;
                        width: 100% !important;
                        height: auto !important;
                    }
                }
                .no-print-bar {
                    width: 210mm;
                    max-width: 96vw;
                    margin: 16px auto 0 auto;
                    display: flex;
                    justify-content: flex-end;
                    gap: 8px;
                }
                .no-print-bar button {
                    background: #1e293b;
                    color: #ffffff;
                    border: none;
                    padding: 8px 16px;
                    border-radius: 6px;
                    cursor: pointer;
                    font-size: 13px;
                    font-weight: 600;
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    box-shadow: 0 2px 4px rgba(0,0,0,0.15);
                }
                .no-print-bar button:hover { background: #0f172a; }
            </style>
        </head>
        <body>
            <div class="no-print-bar">
                <button type="button" onclick="window.print()">🖨️ Print Complete Docket</button>
                <button type="button" onclick="window.close()" style="background: #64748b;">✕ Close</button>
            </div>
            <!-- PAGE 1: REQUEST FOR NEW PURCHASE -->
            <div class="page">
                ${renderLetterhead('1. Request for New Purchase')}
                
                <div class="meta-info">
                    <p><strong>Reference No:</strong> PR-${request.id?.slice(0, 8).toUpperCase() || 'XXXXXX'}</p>
                    <p><strong>Date:</strong> ${formatDate(request.createdAt)}</p>
                    <p><strong>Department:</strong> ${request.department || 'N/A'}</p>
                    <p><strong>Budget Code:</strong> ${request.budgetCode || 'N/A'}</p>
                </div>
                
                <p style="margin: 8px 0;"><strong>Subject:</strong> ${request.title}</p>
                <p style="margin: 8px 0;"><strong>Purpose:</strong> ${request.purpose || 'Procurement of items as listed below for institutional laboratory requirements.'}</p>
                
                ${request.letterContent ? `
                    <div style="margin: 12px 0; padding: 12px; border: 1px solid #e2e8f0; background: #fafafa; border-radius: 4px;">
                        <pre style="white-space: pre-wrap; font-family: inherit; margin: 0; font-size: 13px;">${request.letterContent}</pre>
                    </div>
                ` : ''}
                
                <table>
                    <thead>
                        <tr>
                            <th style="width: 35px; text-align: center;">#</th>
                            <th>Item Description</th>
                            <th>Specifications</th>
                            <th style="width: 100px; text-align: center;">Warranty</th>
                            <th style="width: 50px; text-align: center;">Qty</th>
                            <th style="width: 50px; text-align: center;">Unit</th>
                            <th style="width: 100px; text-align: right;">Est. Unit Price</th>
                            <th style="width: 105px; text-align: right;">Est. Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${request.items.map((item, i) => `<tr>
                            <td style="text-align: center;">${i + 1}</td>
                            <td><strong>${item.itemName}</strong></td>
                            <td>${item.specifications || '-'}</td>
                            <td style="text-align: center;">${item.warranty || 'Standard'}</td>
                            <td style="text-align: center;"><strong>${item.quantity}</strong></td>
                            <td style="text-align: center;">${item.unit || 'pcs'}</td>
                            <td style="text-align: right;">${fmtMoney(item.estimatedUnitPrice || 0)}</td>
                            <td style="text-align: right;">${fmtMoney((item.estimatedUnitPrice || 0) * item.quantity)}</td>
                        </tr>`).join('')}
                        <tr class="total-row">
                            <td colspan="7" style="text-align: right;">Estimated Grand Total:</td>
                            <td style="text-align: right;">${fmtMoney(request.items.reduce((sum, i) => sum + ((i.estimatedUnitPrice || 0) * i.quantity), 0))}</td>
                        </tr>
                    </tbody>
                </table>
                
                <div class="signatures">
                    <div class="signature"><div class="signature-line">Requested By</div></div>
                    <div class="signature"><div class="signature-line">HOD / Section Head</div></div>
                    <div class="signature"><div class="signature-line">Principal / Director</div></div>
                </div>
            </div>

            <!-- PAGE 2: CALL FOR QUOTATION -->
            <div class="page">
                ${renderLetterhead('2. Call for Quotations')}
                
                <div class="meta-info">
                    <p><strong>Ref No:</strong> CFQ-${request.id?.slice(0, 8).toUpperCase()}</p>
                    <p><strong>Date:</strong> ${today}</p>
                    <p><strong>Subject:</strong> Invitation for Sealed Quotations</p>
                    <p><strong>Submission Deadline:</strong> ${formatDate(lastDateToSubmit || new Date(Date.now() + 7 * 86400000))}</p>
                </div>
                
                <p style="margin: 10px 0;">Dear Vendors / Authorized Dealers,</p>
                <p style="margin: 6px 0 12px 0;">
                    You are invited to submit your competitive signed quotation for the supply of items required for 
                    <strong>${request.purpose || request.department || 'institutional laboratory purposes'}</strong>. 
                    Please quote your rates including applicable GST and state warranty terms.
                </p>
                
                <table>
                    <thead>
                        <tr>
                            <th style="width: 35px; text-align: center;">#</th>
                            <th>Item Description</th>
                            <th>Specifications</th>
                            <th style="width: 110px; text-align: center;">Warranty Required</th>
                            <th style="width: 50px; text-align: center;">Qty</th>
                            <th style="width: 50px; text-align: center;">Unit</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${request.items.map((item, i) => `<tr>
                            <td style="text-align: center;">${i + 1}</td>
                            <td><strong>${item.itemName}</strong></td>
                            <td>${item.specifications || '-'}</td>
                            <td style="text-align: center;">${item.warranty || '1 Year Standard'}</td>
                            <td style="text-align: center;"><strong>1</strong></td>
                            <td style="text-align: center;">${item.unit || 'pcs'}</td>
                        </tr>`).join('')}
                    </tbody>
                </table>
                
                <div class="summary-box">
                    <strong>Terms & Conditions:</strong>
                    <ul style="margin: 6px 0; padding-left: 20px;">
                        <li><strong>Kindly quote Per-Unit Item Rate only</strong> (inclusive of all applicable taxes, GST, packing, and forwarding).</li>
                        <li>Quotations must be valid for at least 30 days from submission date.</li>
                        <li>Warranty terms and post-sales technical support must be clearly stated.</li>
                        <li>Submission must be received on or before ${formatDate(lastDateToSubmit || new Date(Date.now() + 7 * 86400000))}.</li>
                    </ul>
                </div>
                
                <div style="margin-top: 10px; font-size: 13px;">
                    <strong>Vendors Invited:</strong>
                    <ol style="margin: 6px 0; padding-left: 24px;">
                        ${vendors.map(v => `<li>${v.name} ${v.contactPerson ? '(' + v.contactPerson + ')' : ''} - ${v.phone || v.email || ''}</li>`).join('')}
                    </ol>
                </div>

                <div class="signatures" style="display: flex; justify-content: space-between; align-items: flex-end; margin-top: 35px;">
                    <div class="signature"><div class="signature-line">Prepared By</div></div>
                    <div class="signature"><div class="signature-line">Committee Chairperson</div></div>
                    <div style="text-align: left; min-width: 200px; font-family: 'Times New Roman', Georgia, serif;">
                        <div style="color: #15803d; font-family: 'Playfair Display', Georgia, 'Times New Roman', serif; font-style: italic; font-weight: bold; font-size: 24px; line-height: 1.1; margin-bottom: 4px;">Principal</div>
                        <div style="font-size: 14px; line-height: 1.35; color: #000; font-family: 'Times New Roman', Georgia, serif;">
                            Principal<br/>
                            Senior Secondary Residential<br/>
                            School for Meritorious Students,<br/>
                            ${school?.district || 'Ludhiana'}
                        </div>
                    </div>
                </div>
            </div>

            <!-- PAGES: VENDOR QUOTATIONS RECEIVED (Preview of Uploaded Files) -->
            ${request.quotations && request.quotations.length > 0 ? request.quotations.map((q, idx) => `
                <div class="page">
                    <div class="uploaded-doc-badge">
                        📄 Quotation ${idx + 1}: <strong>${q.vendor?.name}</strong> ${q.quotationNumber ? `(Quotation Ref: ${q.quotationNumber})` : ''}
                    </div>
                    ${q.documentUrl ? `
                        <div class="doc-embed-container">
                            ${q.documentUrl.includes('.pdf') ? `
                                <iframe src="${q.documentUrl}" class="doc-embed-frame" title="Quotation from ${q.vendor?.name}"></iframe>
                            ` : `
                                <img src="${q.documentUrl}" alt="Quotation from ${q.vendor?.name}" class="doc-embed-img" />
                            `}
                        </div>
                    ` : `
                        <div style="flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; border: 2px dashed #cbd5e1; border-radius: 8px; padding: 40px; margin-top: 20px; text-align: center;">
                            <div style="font-size: 36px; margin-bottom: 12px;">📄</div>
                            <h3 style="margin: 0 0 6px 0; color: #1e3a8a;">Quotation from ${q.vendor?.name}</h3>
                            <p style="color: #64748b; font-size: 13px; margin: 0 0 16px 0;">Physical quotation document has not been uploaded yet.</p>
                            <div style="font-size: 12.5px; background: #f8fafc; padding: 12px 20px; border-radius: 6px; border: 1px solid #e2e8f0; text-align: left; min-width: 300px;">
                                <div><strong>Quotation No:</strong> ${q.quotationNumber || 'Recorded in Step 5'}</div>
                                <div><strong>Quotation Date:</strong> ${q.quotationDate ? formatDate(q.quotationDate) : today}</div>
                                <div><strong>Vendor Contact:</strong> ${q.vendor?.phone || q.vendor?.email || 'N/A'}</div>
                            </div>
                        </div>
                    `}
                </div>
            `).join('') : ''}

            <!-- PAGE 4: COMPARATIVE STATEMENT OF QUOTATIONS (Rotated to fit Portrait on screen, Landscape in print) -->
            <div class="page comparative-sheet">
                <div class="comparative-content-rotated">
                    ${renderLetterhead('4. Comparative Statement of Rates')}
                    
                    <div style="display: flex; justify-content: space-between; font-size: 12.5px; margin-bottom: 8px;">
                        <div><strong>Purpose:</strong> ${request.title}</div>
                        <div><strong>Evaluation Date:</strong> ${today}</div>
                    </div>
                    
                    <table style="font-size: 12px;">
                        <thead>
                            <tr>
                                <th style="width: 30px; text-align: center;">#</th>
                                <th>Item Description</th>
                                <th style="width: 80px; text-align: center;">Warranty</th>
                                ${vendorNames.map(v => `<th style="text-align: right; background: #e0e7ff;">${v}<br/><span style="font-size: 10px; font-weight: normal;">(Unit Price)</span></th>`).join('')}
                                <th style="text-align: right; background: #dcfce7; width: 90px;">L1 Price</th>
                                <th style="background: #dcfce7; width: 110px;">L1 Vendor</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${comparison.map((item, i) => {
                                const lowestVendor = Object.values(item.vendorPrices).find(vp => vp.unitPrice === item.lowestPrice);
                                return `<tr>
                                    <td style="text-align: center;">${i + 1}</td>
                                    <td><strong>${item.itemName}</strong></td>
                                    <td style="text-align: center;">${item.specifications || '-'}</td>
                                    ${vendorNames.map(vName => {
                                        const vData = Object.values(item.vendorPrices).find(vp => vp.vendorName === vName);
                                        const isLowest = vData && item.lowestPrice === vData.unitPrice;
                                        return `<td style="text-align: right;" class="${isLowest ? 'lowest' : ''}">${vData?.unitPrice != null ? fmtMoney(vData.unitPrice) : '-'}</td>`;
                                    }).join('')}
                                    <td style="text-align: right;" class="lowest">${item.lowestPrice != null ? fmtMoney(item.lowestPrice) : '-'}</td>
                                    <td class="lowest">${lowestVendor?.vendorName || '-'}</td>
                                </tr>`;
                            }).join('')}
                            <tr class="total-row">
                                <td colspan="3" style="text-align: right;"><strong>Total Base Unit Rates:</strong></td>
                                ${vendorNames.map(vName => {
                                    const total = comparison.reduce((sum, item) => sum + (Object.values(item.vendorPrices).find(vp => vp.vendorName === vName)?.unitPrice || 0), 0);
                                    return `<td style="text-align: right;">${fmtMoney(total)}</td>`;
                                }).join('')}
                                <td class="lowest" colspan="2" style="text-align: right;">${fmtMoney(comparison.reduce((sum, item) => sum + (item.lowestPrice || 0), 0))}</td>
                            </tr>
                        </tbody>
                    </table>
                    
                    <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-top: 15px;">
                        <div style="font-size: 11.5px; color: #475569;">
                            * Rates evaluated and verified by the authorized Procurement Committee.
                        </div>
                        <div style="display: flex; gap: 30px;">
                            ${committee?.slice(0, 3).map(m => `
                                <div style="text-align: center; width: 120px;">
                                    <div style="border-top: 1px solid #0f172a; padding-top: 3px; font-size: 11px; font-weight: bold;">
                                        ${m.user?.firstName || ''} ${m.user?.lastName || ''}
                                    </div>
                                    <div style="font-size: 10px; color: #64748b;">${m.role}</div>
                                </div>
                            `).join('') || ''}
                        </div>
                    </div>
                </div>
            </div>

            <!-- PAGE: NET AMOUNT INCLUDING TAXES AND FORWARDING CHARGES (Attachment 2 PDF format) -->
            <div class="page">
                ${renderLetterhead('Net Amount Including Taxes and Forwarding Charges')}
                <div style="text-align: center; font-weight: 800; font-size: 15px; text-decoration: underline; margin: 18px 0; text-transform: uppercase;">
                    NET AMOUNT INCLUDING TAXES AND FORWARDING CHARGES
                </div>
                <table>
                    <thead>
                        <tr>
                            <th style="width: 40px; text-align: center;">Sr.</th>
                            <th>Item Name</th>
                            <th style="width: 220px; text-align: center;">${vendors[0]?.name || 'APPROVED VENDOR'} (WITH GST@18%)</th>
                            <th style="width: 80px; text-align: center;">QUANTITY</th>
                            <th style="width: 110px; text-align: right;">TOTAL (${currencySymbol})</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${request.items.map((item, idx) => {
                            const compItem = comparison.find(c => c.itemId === item.id);
                            const unitPriceWithGst = compItem?.lowestPrice ? Math.round(compItem.lowestPrice * 1.18) : (item.estimatedUnitPrice || 0);
                            const lineTotal = unitPriceWithGst * item.quantity;
                            return `
                                <tr>
                                    <td style="text-align: center;">${idx + 1}</td>
                                    <td><strong>${item.itemName}</strong></td>
                                    <td style="text-align: right; font-family: monospace;">${fmtMoney(unitPriceWithGst)}</td>
                                    <td style="text-align: center; font-weight: bold;">${item.quantity}</td>
                                    <td style="text-align: right; font-family: monospace; font-weight: bold;">${fmtMoney(lineTotal)}</td>
                                </tr>
                            `;
                        }).join('')}
                        <tr class="total-row">
                            <td colspan="4" style="text-align: right;"><strong>TOTAL:</strong></td>
                            <td style="text-align: right;"><strong>${fmtMoney(request.items.reduce((sum, it) => {
                                const compItem = comparison.find(c => c.itemId === it.id);
                                const unitPriceWithGst = compItem?.lowestPrice ? Math.round(compItem.lowestPrice * 1.18) : (it.estimatedUnitPrice || 0);
                                return sum + (unitPriceWithGst * it.quantity);
                            }, 0))}</strong></td>
                        </tr>
                    </tbody>
                </table>
                <div class="summary-box" style="margin-top: 25px; font-weight: bold; font-size: 13.5px; text-transform: uppercase; line-height: 1.8;">
                    TOTAL AMOUNT REQUIRED FOR HARDWARE PURCHASE IS ${currency} ${fmtNum(request.items.reduce((sum, it) => {
                        const compItem = comparison.find(c => c.itemId === it.id);
                        const unitPriceWithGst = compItem?.lowestPrice ? Math.round(compItem.lowestPrice * 1.18) : (it.estimatedUnitPrice || 0);
                        return sum + (unitPriceWithGst * it.quantity);
                    }, 0))}<br/>
                    (${numberToWords(request.items.reduce((sum, it) => {
                        const compItem = comparison.find(c => c.itemId === it.id);
                        const unitPriceWithGst = compItem?.lowestPrice ? Math.round(compItem.lowestPrice * 1.18) : (it.estimatedUnitPrice || 0);
                        return sum + (unitPriceWithGst * it.quantity);
                    }, 0)).toUpperCase()} ONLY)
                </div>
                <div class="signatures" style="display: flex; justify-content: space-between; align-items: flex-end; margin-top: 40px;">
                    <div class="signature"><div class="signature-line">Store Keeper</div></div>
                    <div class="signature"><div class="signature-line">Committee Members</div></div>
                    <div style="text-align: left; min-width: 190px; font-family: 'Times New Roman', Georgia, serif;">
                        <div style="color: #15803d; font-family: 'Playfair Display', Georgia, 'Times New Roman', serif; font-style: italic; font-weight: bold; font-size: 22px; line-height: 1.1; margin-bottom: 4px;">Principal</div>
                        <div style="font-size: 13.5px; line-height: 1.35; color: #000; font-family: 'Times New Roman', Georgia, serif;">
                            Principal<br/>
                            Senior Secondary Residential<br/>
                            School for Meritorious Students,<br/>
                            ${school?.district || 'Ludhiana'}
                        </div>
                    </div>
                </div>
            </div>

            <!-- PAGE 5: PROCEEDINGS OF COMMITTEE -->
            <div class="page">
                ${renderLetterhead('5. Proceedings of Committee')}
                
                <table style="margin-bottom: 14px;">
                    <tbody>
                        <tr><td style="width: 160px; font-weight: bold;">Proceeding of:</td><td>Committee to Recommend ${request.title}</td></tr>
                        <tr><td style="font-weight: bold;">Assembled at:</td><td>${school?.name || 'Institution Name'}${school?.district ? ', ' + school.district : ''}</td></tr>
                        <tr><td style="font-weight: bold;">Meeting Date:</td><td>${request.proceedingsDate ? formatDate(request.proceedingsDate) : today}</td></tr>
                        <tr><td style="font-weight: bold;">For the Purpose of:</td><td>To Examine Quotations and Recommend Purchase of ${request.title}</td></tr>
                        <tr><td style="font-weight: bold;">By Order of:</td><td>Vide Memo No. <strong>${request.memoVideNo || '________'}</strong></td></tr>
                    </tbody>
                </table>
                
                <p style="margin: 12px 0; text-align: justify;">
                    The Board having reassembled in pursuance of the above order proceeded to examine the quotations 
                    received from the following dealers invited to supply <strong>${request.title}</strong>:
                </p>
                
                <div style="margin: 10px 0;">
                    <strong>1. Dealers Contacted (Step 4):</strong>
                    <ol style="margin: 4px 0 10px 0; padding-left: 24px;">
                        ${vendors.map(v => `<li>${v.name}</li>`).join('')}
                    </ol>
                </div>
                
                <div style="margin: 10px 0;">
                    <strong>2. Sealed Quotations Received and Examined (Step 5):</strong>
                    <ol style="margin: 4px 0 10px 0; padding-left: 24px;">
                        ${request.quotations && request.quotations.length > 0 ? request.quotations.map(q => 
                            `<li>${q.vendor?.name} - Quote Ref: ${q.quotationNumber || 'N/A'}</li>`
                        ).join('') : '<li>No quotations recorded</li>'}
                    </ol>
                </div>
                
                <p style="margin: 10px 0;"><strong>3. Comparative Statement of Rates:</strong> Placed at Appendix A.</p>
                
                <div style="margin: 16px 0; padding: 14px; border: 1.5px solid #1e3a8a; background: #f0fdf4; border-radius: 6px;">
                    <p style="font-weight: bold; text-decoration: underline; margin: 0 0 6px 0; color: #166534; font-size: 14px;">Recommendation:</p>
                    <p style="margin: 0; color: #14532d; font-size: 13.5px;">
                        The committee unanimously recommends that the order be awarded to 
                        <strong>${vendors[0]?.name || '________________'}</strong> having quoted the lowest responsive rate (L1) 
                        complying with all required specifications and warranty terms.
                    </p>
                </div>
                
                <div style="margin-top: 30px;">
                    <p style="margin-bottom: 25px; font-weight: bold;">Committee Signatures:</p>
                    <div style="display: flex; justify-content: space-between; flex-wrap: wrap;">
                        ${committee?.map((member, idx) => `
                            <div style="text-align: center; width: 160px; margin-bottom: 20px;">
                                <div style="border-top: 1.5px solid #0f172a; margin-top: 40px; padding-top: 5px; font-size: 11px;">
                                     ${member.role === 'chairperson' ? 'Presiding Officer' : 'Member ' + (idx + 1)}
                                </div>
                                <div style="font-weight: bold; font-size: 12.5px;">${member.user?.firstName || ''} ${member.user?.lastName || ''}</div>
                            </div>
                        `).join('') || '<div style="text-align: center; width: 100%;">No committee members assigned</div>'}
                    </div>
                </div>

                <div style="margin-top: 30px; float: right; text-align: left; font-family: 'Times New Roman', Georgia, serif;">
                    <div style="font-size: 11px; font-weight: bold; color: #64748b; text-transform: uppercase; margin-bottom: 3px;">Approved & Counter-Signed:</div>
                    <div style="color: #15803d; font-family: 'Playfair Display', Georgia, 'Times New Roman', serif; font-style: italic; font-weight: bold; font-size: 24px; line-height: 1.1; margin-bottom: 4px;">Principal</div>
                    <div style="font-size: 14px; line-height: 1.35; color: #000; font-family: 'Times New Roman', Georgia, serif;">
                        Principal<br/>
                        Senior Secondary Residential<br/>
                        School for Meritorious Students,<br/>
                        ${school?.district || 'Ludhiana'}
                    </div>
                </div>
                <div style="clear: both;"></div>
            </div>

            <!-- PAGE: PURCHASE ORDER (Matching Official School Format - Attachment 1) -->
            <div class="page">
                ${renderLetterhead('')}
                <div style="margin: 25px 0 15px 0; line-height: 1.5; font-size: 14px;">
                    To<br/><br/>
                    <strong>${vendors[0]?.name || '________________'}</strong><br/>
                    ${vendors[0]?.address ? vendors[0].address.replace(/\n/g, '<br/>') : ''}<br/>
                    ${vendors[0]?.phone ? 'Phone: ' + vendors[0].phone : ''}
                </div>
                <div style="font-weight: bold; text-decoration: underline; margin-bottom: 12px; font-size: 15px;">
                    Subject: Purchase order
                </div>
                <div style="margin-bottom: 20px; font-size: 14px;">
                    Letter No: <strong>${request.poNumber || 'MSLDH/2026/' + (request.id?.slice(0, 4).toUpperCase() || 'PO-1')}</strong><br/>
                    Date: <strong>${request.orderedAt ? formatDate(request.orderedAt) : today}</strong>
                </div>
                <div style="line-height: 1.7; font-size: 14.5px;">
                    <p>Sir,</p>
                    <p style="padding-left: 25px; text-indent: -25px;">
                        1. Reference your quotation.
                    </p>
                    <p style="padding-left: 25px; text-indent: -25px;">
                        2. You are requested to supply ${request.items.map(it => {
                            const qtyStr = it.quantity < 10 ? `0${it.quantity}` : `${it.quantity}`;
                            return `${qtyStr} ${it.itemName}`;
                        }).join(', ')} to this school as per rate quoted in your quotation.
                    </p>
                    <p style="padding-left: 25px; text-indent: -25px;">
                        3. An early action is requested please.
                    </p>
                </div>
                <div style="margin-top: 60px; float: right; text-align: left; font-size: 14px; line-height: 1.35; font-family: 'Times New Roman', Georgia, serif;">
                    <div style="color: #15803d; font-family: 'Playfair Display', Georgia, 'Times New Roman', serif; font-style: italic; font-weight: bold; font-size: 24px; line-height: 1.1; margin-bottom: 4px;">Principal</div>
                    Principal<br/>
                    Senior Secondary Residential<br/>
                    School for Meritorious Students,<br/>
                    Ludhiana
                </div>
                <div style="clear: both;"></div>
            </div>

            <!-- PAGE: SIGNED PURCHASE ORDER DOCUMENT (Uploaded PDF / Image with signatures of both parties) -->
            ${request.poUrl ? `
                <div class="page">
                    <div class="uploaded-doc-badge">
                        📝 Signed Purchase Order (Executed with Signatures of Both Parties)
                    </div>
                    <div class="doc-embed-container">
                        ${request.poUrl.includes('.pdf') ? `
                            <iframe src="${request.poUrl}" class="doc-embed-frame" title="Signed Purchase Order"></iframe>
                        ` : `
                            <img src="${request.poUrl}" alt="Signed Purchase Order" class="doc-embed-img" />
                        `}
                    </div>
                </div>
            ` : ''}

            <!-- PAGE: VENDOR BILL / INVOICE (Uploaded PDF / Image) -->
            ${request.billUrl ? `
                <div class="page">
                    <div class="uploaded-doc-badge">
                        🧾 Vendor Invoice / Bill: <strong>${request.billNumber || 'INVOICE'}</strong> ${request.billDate ? `(${formatDate(request.billDate)})` : ''}
                    </div>
                    <div class="doc-embed-container">
                        ${request.billUrl.includes('.pdf') ? `
                            <iframe src="${request.billUrl}" class="doc-embed-frame" title="Vendor Bill"></iframe>
                        ` : `
                            <img src="${request.billUrl}" alt="Vendor Bill" class="doc-embed-img" />
                        `}
                    </div>
                </div>
            ` : ''}

            <!-- PAGE: SCANNED CHEQUE / PAYMENT PROOF (Uploaded PDF / Image) -->
            ${request.chequeUrl ? `
                <div class="page">
                    <div class="uploaded-doc-badge">
                        💳 Payment Cheque / Remittance Advice ${request.chequeNumber ? `(Cheque No: ${request.chequeNumber})` : ''}
                    </div>
                    <div class="doc-embed-container">
                        ${request.chequeUrl.includes('.pdf') ? `
                            <iframe src="${request.chequeUrl}" class="doc-embed-frame" title="Cheque Copy"></iframe>
                        ` : `
                            <img src="${request.chequeUrl}" alt="Cheque Copy" class="doc-embed-img" />
                        `}
                    </div>
                </div>
            ` : ''}

            <!-- PAGE: HARDWARE INSTALLATION & COMMISSIONING CERTIFICATE -->
            ${(() => {
                let inst = null;
                if (request.receivingNotes) {
                    try {
                        const parsed = typeof request.receivingNotes === 'string' ? JSON.parse(request.receivingNotes) : request.receivingNotes;
                        inst = parsed?.installation;
                    } catch (e) {}
                }
                if (!inst && !installationLocationName && !installationPhotoUrl) return '';
                const locType = inst?.locationType || installationLocationType || 'Computer Lab';
                const locName = inst?.locationName || installationLocationName || 'Central Lab';
                const roomNum = inst?.roomNumber || installationRoomNumber || '-';
                const rack = inst?.rackShelf || installationRackShelf || '-';
                const tech = inst?.technicianName || installationTechnicianName || 'Lab Technician';
                const instDate = inst?.installationDate || installationDate || today;
                const photo = inst?.photoUrl || installationPhotoUrl;
                const notes = inst?.notes || installationNotes;

                return `
                    <div class="page">
                        ${renderLetterhead('Hardware Installation & Commissioning Certificate')}
                        <div class="meta-info">
                            <p><strong>Procurement Reference:</strong> ${request.title}</p>
                            <p><strong>Commissioning Date:</strong> ${instDate}</p>
                            <p><strong>Installation Facility:</strong> ${locType} - ${locName}</p>
                            <p><strong>Room / Hall:</strong> ${roomNum} | <strong>Rack/Shelf:</strong> ${rack}</p>
                        </div>

                        <div style="margin: 12px 0; padding: 10px; border: 1.5px solid #0f172a; border-radius: 6px; background-color: #f8fafc; font-size: 13px;">
                            <p style="margin: 0 0 6px 0;"><strong>Verified Hardware Units Installed:</strong></p>
                            <ul style="margin: 0; padding-left: 20px;">
                                ${request.items.map(it => `<li><strong>${it.itemName}</strong> - ${it.quantity} ${it.unit || 'units'} (Serials: ${it.serialNumbers?.join(', ') || 'Recorded in inventory'})</li>`).join('')}
                            </ul>
                            ${notes ? `<p style="margin: 8px 0 0 0; color: #475569;"><strong>Commissioning Notes:</strong> ${notes}</p>` : ''}
                        </div>

                        ${photo ? `
                            <div style="margin: 15px 0; text-align: center;">
                                <div style="font-size: 12px; font-weight: bold; color: #475569; margin-bottom: 6px; text-transform: uppercase;">Installation & Commissioning Site Photo</div>
                                <div style="width: 100%; max-height: 280px; border: 1.5px solid #cbd5e1; border-radius: 8px; overflow: hidden; background: #f1f5f9;">
                                    <img src="${photo}" alt="Installation Site Photo" style="width: 100%; max-height: 275px; object-fit: contain;" />
                                </div>
                            </div>
                        ` : ''}

                        <div style="margin-top: 30px; display: flex; justify-content: space-between;">
                            <div style="text-align: center; width: 180px;">
                                <div style="border-top: 1.5px solid #0f172a; padding-top: 5px; font-size: 12px; font-weight: bold;">
                                    ${tech}
                                </div>
                                <div style="font-size: 11px; color: #64748b;">Installation Technician / Custodian</div>
                            </div>
                            <div style="text-align: center; width: 180px;">
                                <div style="border-top: 1.5px solid #0f172a; padding-top: 5px; font-size: 12px; font-weight: bold;">
                                    Lab In-Charge / IT Head
                                </div>
                                <div style="font-size: 11px; color: #64748b;">Verified & Commissioned</div>
                            </div>
                            <div style="text-align: center; width: 180px;">
                                <div style="border-top: 1.5px solid #0f172a; padding-top: 5px; font-size: 12px; font-weight: bold;">
                                    Principal / Director
                                </div>
                                <div style="font-size: 11px; color: #64748b;">Meritorious School</div>
                            </div>
                        </div>
                    </div>
                `;
            })()}

            <!-- PAGE: STOCK REGISTER / NEW INVENTORY ENTRY (if completed) -->
            ${isComplete ? `
                <div class="page">
                    ${renderLetterhead('Stock Register / Inventory Entry')}
                    
                    <div class="meta-info">
                        <p><strong>Reference:</strong> ${request.title}</p>
                        <p><strong>Date of Entry:</strong> ${today}</p>
                        <p><strong>PO Number:</strong> ${request.poNumber || 'N/A'}</p>
                        <p><strong>Supplier:</strong> ${vendors[0]?.name || '-'}</p>
                    </div>
                    
                    <table>
                        <thead>
                            <tr>
                                <th style="width: 35px; text-align: center;">#</th>
                                <th>Item Description</th>
                                <th>Specifications</th>
                                <th style="width: 80px; text-align: center;">Qty Added</th>
                                <th style="width: 50px; text-align: center;">Unit</th>
                                <th>Recorded Serial Numbers</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${request.items.map((item, i) => `<tr>
                                <td style="text-align: center;">${i + 1}</td>
                                <td><strong>${item.itemName}</strong></td>
                                <td>${item.specifications || '-'}</td>
                                <td style="text-align: center;"><strong>${item.receivedQty || item.quantity}</strong></td>
                                <td style="text-align: center;">${item.unit || 'pcs'}</td>
                                <td>${item.serialNumbers?.join(', ') || 'Recorded in inventory system'}</td>
                            </tr>`).join('')}
                        </tbody>
                    </table>
                    
                    <div class="summary-box">
                        <p style="margin: 3px 0;"><strong>Total Items Verified & Added:</strong> ${request.items.length} product lines</p>
                        <p style="margin: 3px 0;"><strong>Status:</strong> Successfully verified and accessioned into institutional inventory ledger.</p>
                    </div>
                    
                    <div class="signatures">
                        <div class="signature"><div class="signature-line">Store Keeper</div></div>
                        <div class="signature"><div class="signature-line">Lab In-charge</div></div>
                        <div class="signature"><div class="signature-line">Principal / Director</div></div>
                    </div>
                </div>
            ` : ''}

            <!-- CLASSROOM / LAB LOAN VOUCHERS (Official Format) -->
            ${(() => {
                const voucherDataList = (previewData.vouchers && previewData.vouchers.length > 0)
                    ? previewData.vouchers
                    : (issuedLoanVouchers.length > 0 ? issuedLoanVouchers : []);

                if (!voucherDataList || voucherDataList.length === 0) return '';

                return voucherDataList.map((v) => {
                    const itemsRows = (v.items || []).map((it, idx) => `
                        <tr>
                            <td style="text-align: center; font-weight: bold; width: 6%; border: 1.5px solid #000; padding: 5px 8px;">${idx + 1}</td>
                            <td style="font-weight: 600; width: 38%; border: 1.5px solid #000; padding: 5px 8px;">${it.nomenclature || it.itemName || ''}</td>
                            <td style="font-family: monospace; width: 24%; border: 1.5px solid #000; padding: 5px 8px;">${it.serialNo && it.serialNo !== '-' ? it.serialNo : '-'}</td>
                            <td style="text-align: center; font-weight: 600; width: 8%; border: 1.5px solid #000; padding: 5px 8px;">${it.quantity !== undefined && it.quantity !== null && it.quantity !== '' ? it.quantity : 1}</td>
                            <td style="width: 24%; border: 1.5px solid #000; padding: 5px 8px;">${it.remarks || ''}</td>
                        </tr>
                    `).join('');

                    return `
                        <div class="page" style="page-break-before: always; page-break-inside: avoid; background: #fff; padding: 0;">
                            ${renderLetterhead('')}
                            <div style="font-size: 19px; font-weight: 800; letter-spacing: 1.5px; text-align: center; margin: 8px 0 14px 0; text-transform: uppercase; color: #000;">
                                CLASSROOM / LAB LOAN VOUCHER
                            </div>

                            <table style="width: 100%; border-collapse: collapse; margin-bottom: 12px; border: 1.5px solid #000;">
                                <tr>
                                    <td style="border: 1.5px solid #000; padding: 5px 8px; font-size: 12px; font-weight: 700; background-color: #f8fafc; width: 18%;">Date & Time:</td>
                                    <td style="border: 1.5px solid #000; padding: 5px 8px; font-size: 12px; font-weight: 600; width: 32%;">${v.dateStr || today}</td>
                                    <td style="border: 1.5px solid #000; padding: 5px 8px; font-size: 12px; font-weight: 700; background-color: #f8fafc; text-align: center; width: 18%;">Room No.:</td>
                                    <td style="border: 1.5px solid #000; padding: 5px 8px; font-size: 14px; font-weight: 800; text-align: center; width: 32%;">${v.roomNumber || ''}</td>
                                </tr>
                                <tr>
                                    <td style="border: 1.5px solid #000; padding: 5px 8px; font-size: 12px; font-weight: 700; background-color: #f8fafc;">Issued To:</td>
                                    <td style="border: 1.5px solid #000; padding: 5px 8px; font-size: 12px; font-weight: 600;">
                                        ${v.staffName || 'Class Incharge'} ${v.staffDesignation ? `(${v.staffDesignation})` : ''}
                                    </td>
                                    <td style="border: 1.5px solid #000; padding: 5px 8px; font-size: 12px; font-weight: 700; background-color: #f8fafc; text-align: center;">Class / Session:</td>
                                    <td style="border: 1.5px solid #000; padding: 5px 8px; font-size: 12px; text-align: center; font-weight: 600;">
                                        ${v.classSection ? `${v.classSection} • ` : ''}${v.academicSession || '2026-27'}
                                    </td>
                                </tr>
                            </table>

                            <table style="width: 100%; border-collapse: collapse; margin-bottom: 14px; border: 1.5px solid #000;">
                                <thead>
                                    <tr style="background-color: #f1f5f9;">
                                        <th style="border: 1.5px solid #000; padding: 6px 8px; font-size: 12px; font-weight: 800; width: 6%; text-align: center;">S. No.</th>
                                        <th style="border: 1.5px solid #000; padding: 6px 8px; font-size: 12px; font-weight: 800; width: 38%; text-align: left;">Item Nomenclature</th>
                                        <th style="border: 1.5px solid #000; padding: 6px 8px; font-size: 12px; font-weight: 800; width: 24%; text-align: left;">Serial No.</th>
                                        <th style="border: 1.5px solid #000; padding: 6px 8px; font-size: 12px; font-weight: 800; width: 8%; text-align: center;">Qty</th>
                                        <th style="border: 1.5px solid #000; padding: 6px 8px; font-size: 12px; font-weight: 800; width: 24%; text-align: left;">Remarks</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${itemsRows}
                                </tbody>
                            </table>

                            <div style="border: 1.5px solid #000; padding: 8px 12px; margin-bottom: 14px; background: #fafafa; font-size: 11px; line-height: 1.45;">
                                <strong style="display: block; margin-bottom: 4px;">Terms & Conditions of Issue:</strong>
                                <ol style="margin: 0; padding-left: 18px;">
                                    <li>The Receiver is fully responsible for the physical safety and proper operation of the issued hardware.</li>
                                    <li>Any loss, damage, or technical fault must be reported to the issuing authority immediately.</li>
                                    <li>The hardware must be used solely for the official or stated purpose of this loan.</li>
                                    <li>The item must be returned on the due date or upon immediate demand by the issuing authority.</li>
                                </ol>
                            </div>

                            <table style="width: 100%; border-collapse: collapse; margin-top: 15px; border: 1.5px solid #000;">
                                <tr style="background-color: #f8fafc;">
                                    <th style="border: 1.5px solid #000; padding: 6px 8px; font-size: 11.5px; font-weight: 700; width: 33.3%; text-align: center;">Issuer's Sign with Designation</th>
                                    <th style="border: 1.5px solid #000; padding: 6px 8px; font-size: 11.5px; font-weight: 700; width: 33.4%; text-align: center;">Seal & Sign (Head of School)</th>
                                    <th style="border: 1.5px solid #000; padding: 6px 8px; font-size: 11.5px; font-weight: 700; width: 33.3%; text-align: center;">Receiver's Sign with Designation</th>
                                </tr>
                                <tr>
                                    <td style="border: 1.5px solid #000; height: 55px; vertical-align: bottom; text-align: center; padding: 4px;">
                                        <div style="font-size: 11px; color: #334155; font-weight: 600;">${v.issuerSign || 'Lab Incharge'}</div>
                                    </td>
                                    <td style="border: 1.5px solid #000; height: 55px; vertical-align: bottom; text-align: center; padding: 4px;">
                                        <div style="font-size: 11px; color: #334155; font-weight: 600;">${v.headOfSchoolSign || 'Principal'}</div>
                                    </td>
                                    <td style="border: 1.5px solid #000; height: 55px; vertical-align: bottom; text-align: center; padding: 4px;">
                                        <div style="font-size: 11px; color: #334155; font-weight: 600;">${v.staffName || 'Class Incharge'}</div>
                                    </td>
                                </tr>
                            </table>
                        </div>
                    `;
                }).join('');
            })()}
        </body>
        </html>
        `;
    };

    const openCombinedPdfPreview = async () => {
        try {
            const res = await procurementAPI.getPreviewData(selectedRequest.id);
            const html = buildProcurementDocketHtml(res.data.data);
            setDocketHtml(html);
            const printWindow = window.open('', '_blank');
            printWindow.document.write(html);
            printWindow.document.close();
        } catch (error) {
            console.error('PDF Preview error:', error);
            toast.error('Failed to generate preview');
        }
    };

    // Load combined docket when Step 14 is opened
    useEffect(() => {
        if (workflowStep === 14 && selectedRequest?.id) {
            procurementAPI.getPreviewData(selectedRequest.id)
                .then(res => {
                    if (res.data?.data) {
                        setDocketHtml(buildProcurementDocketHtml(res.data.data));
                    }
                })
                .catch(err => console.error('Docket preview load error:', err));
        }
    }, [workflowStep, selectedRequest?.id]);

    const handlePrintDocket = () => {
        if (!docketHtml) {
            toast.error('Process docket preview is loading, please wait');
            return;
        }
        const printWindow = window.open('', '_blank');
        printWindow.document.write(docketHtml);
        printWindow.document.close();
    };

    const handleDownloadPdf = () => {
        handlePrintDocket();
    };

    const handleSaveToCloud = async () => {
        if (!selectedRequest?.id) return;
        setIsSavingToCloud(true);
        try {
            const previewRes = await procurementAPI.getPreviewData(selectedRequest.id);
            const html = buildProcurementDocketHtml(previewRes.data.data);
            const cleanTitle = `Procurement_Docket_${(selectedRequest.title || 'Docket').replace(/[^a-zA-Z0-9_-]/g, '_')}_${selectedRequest.id.slice(0, 6).toUpperCase()}`;

            const res = await api.post('/office/documents/save-to-media-files', {
                docType: 'procurement',
                subfolderName: 'Procurement Files',
                folderName: 'Procurement Files',
                title: cleanTitle,
                format: 'pdf',
                content: html
            });

            if (res.data?.success) {
                toast.success('Procurement process docket saved to Office Media Files / Procurement Files!');
            } else {
                toast.success('Procurement docket saved to Cloud!');
            }
        } catch (err) {
            console.error('Cloud save error:', err);
            toast.error(err.response?.data?.message || 'Failed to save docket to cloud');
        } finally {
            setIsSavingToCloud(false);
        }
    };

    const handlePrintRequirementLetter = () => {
        const school = requestDetail?.request?.school || {};
        const letterheadSrc = school?.letterheadUrl || (typeof window !== 'undefined' ? `${window.location.origin}/letterhead.png` : '/letterhead.png');
        const request = requestDetail?.request || {};
        const dateFormatted = formatDate(proceedingsDate || request.createdAt || new Date());
        const letterNo = memoVideNo || request.memoVideNo || `MSLDH/2026/PROC/${request.id?.slice(0, 4).toUpperCase() || '___'}`;
        const items = request.items || [];

        const defaultContent = `To,\nThe Principal,\n${school?.name || 'Senior Secondary Residential School for Meritorious Students'},\n${school?.district || 'Ludhiana'}.\n\nSubject: Requisition for ${request.title || 'Institutional Hardware/Supplies'}\n\nRespected Sir/Madam,\n\nIt is respectfully submitted that the following items are urgently required for the laboratory / institutional operations:\n\n${items.map((it, idx) => `${idx + 1}. ${it.itemName} - Qty: ${it.quantity} ${it.unit || 'pcs'}${it.specifications ? ` (${it.specifications})` : ''}`).join('\n')}\n\nKindly accord administrative and financial sanction to initiate the quotation procurement process for the above.\n\nThanking you,\nYours faithfully,\nRequisition Authority / Lab Incharge`;

        const contentToPrint = letterContent || request.letterContent || defaultContent;
        const isHtml = /<(p|div|h[1-6]|table|ul|ol|br|strong|b)[^>]*>/i.test(contentToPrint);
        const renderedBody = isHtml ? contentToPrint : `<div style="white-space: pre-line;">${contentToPrint}</div>`;

        const html = `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8" />
                <title>Requirement Letter - ${letterNo}</title>
                <style>
                    @page { size: A4 portrait; margin: 0; }
                    * { box-sizing: border-box; }
                    html, body {
                        margin: 0;
                        padding: 0;
                        background-color: #f1f5f9;
                        font-family: Arial, Helvetica, sans-serif;
                        font-size: 13.5px;
                        line-height: 1.6;
                        color: #0f172a;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                    .no-print-bar {
                        width: 210mm;
                        max-width: 96vw;
                        margin: 14px auto 0 auto;
                        display: flex;
                        justify-content: flex-end;
                        gap: 8px;
                    }
                    .no-print-bar button {
                        background: #1e293b;
                        color: #ffffff;
                        border: none;
                        padding: 8px 16px;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 13px;
                        font-weight: 600;
                        display: inline-flex;
                        align-items: center;
                        gap: 6px;
                    }
                    .no-print-bar button:hover { background: #0f172a; }
                    .print-sheet {
                        width: 210mm;
                        max-width: 96vw;
                        min-height: 297mm;
                        margin: 14px auto 30px auto;
                        padding: 22mm 20mm;
                        background: #ffffff;
                        box-shadow: 0 4px 20px rgba(0,0,0,0.12);
                        border: 1px solid #cbd5e1;
                        border-radius: 4px;
                    }
                    .letterhead { text-align: center; margin-bottom: 22px; }
                    .meta-bar {
                        display: flex;
                        justify-content: space-between;
                        margin-bottom: 20px;
                        font-size: 13px;
                        font-weight: 600;
                        border-bottom: 1px solid #cbd5e1;
                        padding-bottom: 10px;
                    }
                    .content {
                        font-size: 13.5px;
                        line-height: 1.7;
                        margin-bottom: 40px;
                    }
                    .content table {
                        width: 100%;
                        border-collapse: collapse;
                        margin: 14px 0;
                    }
                    .content th, .content td {
                        border: 1px solid #cbd5e1;
                        padding: 8px 12px;
                        font-size: 13px;
                    }
                    .content th {
                        background-color: #f8fafc;
                        font-weight: bold;
                        text-align: left;
                    }
                    .content ul, .content ol {
                        margin: 10px 0 10px 24px;
                        padding: 0;
                    }
                    .content li {
                        margin-bottom: 4px;
                    }
                    .content h1, .content h2, .content h3 {
                        margin: 16px 0 8px 0;
                        color: #0f172a;
                    }
                    .content p {
                        margin: 0 0 10px 0;
                    }
                    .signatures {
                        margin-top: 50px;
                        display: flex;
                        justify-content: space-between;
                    }
                    .sig-box {
                        text-align: center;
                        width: 180px;
                    }
                    .sig-line {
                        border-top: 1.5px solid #0f172a;
                        margin-top: 45px;
                        padding-top: 6px;
                        font-size: 12px;
                        font-weight: bold;
                    }
                    @media print {
                        html, body { background: #ffffff !important; padding: 0 !important; margin: 0 !important; width: 100% !important; }
                        .no-print-bar { display: none !important; }
                        .print-sheet {
                            width: 100% !important;
                            max-width: none !important;
                            min-height: 100% !important;
                            margin: 0 !important;
                            padding: 18mm 16mm !important;
                            box-sizing: border-box !important;
                            border: none !important;
                            box-shadow: none !important;
                        }
                    }
                </style>
            </head>
            <body>
                <div class="no-print-bar">
                    <button type="button" onclick="window.print()">🖨️ Print Letter</button>
                    <button type="button" onclick="window.close()" style="background: #64748b;">✕ Close</button>
                </div>
                <div class="print-sheet">
                    <div class="letterhead">
                        <img src="${letterheadSrc}" style="width: 100%; max-height: 120px; object-fit: contain;" alt="Letterhead" />
                    </div>
                    <div class="meta-bar">
                        <div>Letter No: <strong>${letterNo}</strong></div>
                        <div>Date: <strong>${dateFormatted}</strong></div>
                    </div>
                    <div class="content">${renderedBody}</div>
                    <div class="signatures" style="display: flex; justify-content: space-between; align-items: flex-end; margin-top: 50px;">
                        <div class="sig-box">
                            <div class="sig-line">Requisition Authority<br/><span style="font-size: 11px; font-weight: normal;">Lab / IT Incharge</span></div>
                        </div>
                        <div style="text-align: left; min-width: 200px; font-family: 'Times New Roman', Georgia, serif;">
                            <div style="font-size: 11px; font-weight: bold; color: #64748b; text-transform: uppercase; margin-bottom: 3px;">Sanctioned By:</div>
                            <div style="color: #15803d; font-family: 'Playfair Display', Georgia, 'Times New Roman', serif; font-style: italic; font-weight: bold; font-size: 24px; line-height: 1.1; margin-bottom: 4px;">
                                Principal
                            </div>
                            <div style="font-size: 14px; line-height: 1.35; color: #000; font-family: 'Times New Roman', Georgia, serif;">
                                Principal<br/>
                                Senior Secondary Residential<br/>
                                School for Meritorious Students,<br/>
                                ${school?.district || 'Ludhiana'}
                            </div>
                        </div>
                    </div>
                </div>
            </body>
            </html>
        `;
        const printWindow = window.open('', '_blank');
        printWindow.document.write(html);
        printWindow.document.close();
    };

    const handlePrintNetAmount = () => {
        const school = requestDetail?.request?.school || {};
        const letterheadSrc = school?.letterheadUrl || (typeof window !== 'undefined' ? `${window.location.origin}/letterhead.png` : '/letterhead.png');
        const vendor = vendors.find(v => v.id === selectedVendorForPurchase) || vendors[0];
        const items = requestDetail?.request?.items || [];
        const prices = vendorQuotationPrices[selectedVendorForPurchase] || {};
        const defaultGstRate = vendorGlobalGst[selectedVendorForPurchase] ?? (vendorGstSettings[selectedVendorForPurchase]?.gstRate ?? netAmountGst);

        let subtotal = 0;
        let totalGst = 0;
        const tableRows = items.map((item, idx) => {
            const price = parseFloat(prices[item.id]) || item.approvedUnitPrice || 0;
            const qty = editableQuantities[item.id] ?? item.quantity;
            const itemGstRate = vendorItemGst[selectedVendorForPurchase]?.[item.id] ?? defaultGstRate;
            const unitWithGst = price * (1 + itemGstRate / 100);
            const itemTotal = unitWithGst * qty;
            subtotal += price * qty;
            totalGst += (price * itemGstRate / 100) * qty;
            return `
                <tr>
                    <td style="text-align: center; border: 1px solid #000; padding: 7px;">${idx + 1}</td>
                    <td style="border: 1px solid #000; padding: 7px; font-weight: bold; text-transform: uppercase;">${item.itemName}</td>
                    <td style="text-align: right; border: 1px solid #000; padding: 7px; font-family: monospace;">${fmtMoney(Math.round(unitWithGst))}</td>
                    <td style="text-align: center; border: 1px solid #000; padding: 7px; font-weight: bold;">${qty}</td>
                    <td style="text-align: right; border: 1px solid #000; padding: 7px; font-weight: bold; font-family: monospace;">${fmtMoney(Math.round(itemTotal))}</td>
                </tr>
            `;
        }).join('');

        const grandTotal = Math.round(subtotal + totalGst);
        const words = numberToWords(grandTotal).toUpperCase();

        const html = `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8" />
                <title>Net Amount - ${requestDetail?.request?.title}</title>
                <style>
                    @page { size: A4 portrait; margin: 0; }
                    * { box-sizing: border-box; }
                    html, body {
                        margin: 0;
                        padding: 0;
                        background-color: #f1f5f9;
                        font-family: Arial, Helvetica, sans-serif;
                        font-size: 13.5px;
                        line-height: 1.5;
                        color: #000;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                    .no-print-bar {
                        width: 210mm;
                        max-width: 96vw;
                        margin: 14px auto 0 auto;
                        display: flex;
                        justify-content: flex-end;
                        gap: 8px;
                    }
                    .no-print-bar button {
                        background: #1e293b;
                        color: #ffffff;
                        border: none;
                        padding: 8px 16px;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 13px;
                        font-weight: 600;
                        display: inline-flex;
                        align-items: center;
                        gap: 6px;
                    }
                    .no-print-bar button:hover { background: #0f172a; }
                    .print-sheet {
                        width: 210mm;
                        max-width: 96vw;
                        min-height: 297mm;
                        margin: 14px auto 30px auto;
                        padding: 22mm 20mm;
                        background: #ffffff;
                        box-shadow: 0 4px 20px rgba(0,0,0,0.12);
                        border: 1px solid #cbd5e1;
                        border-radius: 4px;
                    }
                    .letterhead { text-align: center; margin-bottom: 20px; }
                    .title { text-align: center; font-weight: 800; font-size: 15px; text-decoration: underline; margin-bottom: 22px; text-transform: uppercase; }
                    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 13px; }
                    th { border: 1px solid #000; padding: 8px; font-weight: 800; text-align: center; background: #fff; }
                    .summary { margin-top: 25px; font-size: 13px; font-weight: bold; text-transform: uppercase; line-height: 1.8; }
                    .signatures { display: flex; justify-content: space-between; margin-top: 60px; }
                    .sig-box { text-align: center; width: 160px; border-top: 1px solid #000; padding-top: 5px; font-size: 12px; font-weight: bold; }
                    @media print {
                        html, body { background: #ffffff !important; padding: 0 !important; margin: 0 !important; width: 100% !important; }
                        .no-print-bar { display: none !important; }
                        .print-sheet {
                            width: 100% !important;
                            max-width: none !important;
                            min-height: 100% !important;
                            margin: 0 !important;
                            padding: 18mm 16mm !important;
                            box-sizing: border-box !important;
                            border: none !important;
                            box-shadow: none !important;
                        }
                    }
                </style>
            </head>
            <body>
                <div class="no-print-bar">
                    <button type="button" onclick="window.print()">🖨️ Print Net Amount</button>
                    <button type="button" onclick="window.close()" style="background: #64748b;">✕ Close</button>
                </div>
                <div class="print-sheet">
                    <div class="letterhead">
                        <img src="${letterheadSrc}" style="width: 100%; max-height: 120px; object-fit: contain;" alt="Letterhead" />
                    </div>
                    <div class="title">NET AMOUNT INCLUDING TAXES AND FORWARDING CHARGES</div>
                    <table>
                        <thead>
                            <tr>
                                <th style="width: 40px;">Sr.</th>
                                <th>Item Name</th>
                                <th style="width: 220px;">${vendor?.name || 'APPROVED VENDOR'} (WITH GST@${defaultGstRate}%)</th>
                                <th style="width: 80px;">QUANTITY</th>
                                <th style="width: 110px;">TOTAL (${currencySymbol})</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${tableRows}
                            <tr>
                                <td colspan="4" style="text-align: right; border: 1px solid #000; padding: 8px; font-weight: bold;">TOTAL</td>
                                <td style="text-align: right; border: 1px solid #000; padding: 8px; font-weight: bold; font-size: 14px;">${fmtNum(grandTotal)}</td>
                            </tr>
                        </tbody>
                    </table>
                    <div class="summary">
                        TOTAL AMOUNT REQUIRED FOR HARDWARE PURCHASE IS ${currency} ${fmtNum(grandTotal)}<br/>
                        (${words} ONLY)
                    </div>
                    <div class="signatures" style="display: flex; justify-content: space-between; align-items: flex-end; margin-top: 60px;">
                        <div class="sig-box" style="text-align: center; width: 150px; border-top: 1px solid #000; padding-top: 5px; font-size: 12px; font-weight: bold;">Store Keeper</div>
                        <div class="sig-box" style="text-align: center; width: 150px; border-top: 1px solid #000; padding-top: 5px; font-size: 12px; font-weight: bold;">Committee Members</div>
                        <div style="text-align: left; min-width: 190px; font-family: 'Times New Roman', Georgia, serif;">
                            <div style="color: #15803d; font-family: 'Playfair Display', Georgia, 'Times New Roman', serif; font-style: italic; font-weight: bold; font-size: 24px; line-height: 1.1; margin-bottom: 4px;">
                                Principal
                            </div>
                            <div style="font-size: 14px; line-height: 1.35; color: #000; font-family: 'Times New Roman', Georgia, serif;">
                                Principal<br/>
                                Senior Secondary Residential<br/>
                                School for Meritorious Students,<br/>
                                ${school?.district || 'Ludhiana'}
                            </div>
                        </div>
                    </div>
                </div>
            </body>
            </html>
        `;
        const printWindow = window.open('', '_blank');
        printWindow.document.write(html);
        printWindow.document.close();
    };

    const handlePrintProceedings = () => {
        const school = requestDetail?.request?.school || {};
        const letterheadSrc = school?.letterheadUrl || (typeof window !== 'undefined' ? `${window.location.origin}/letterhead.png` : '/letterhead.png');
        const request = requestDetail?.request || {};
        const committee = request?.committee || [];
        const dateFormatted = proceedingsDate ? formatDate(proceedingsDate) : formatDate(new Date());
        const memoNum = request?.memoVideNo || memoVideNo || 'MSLDH/2026/PROC/___';
        const selectedVendor = vendors.find(v => v.id === selectedVendorForPurchase) || vendors[0];

        const html = `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8" />
                <title>Proceedings of Committee - ${request.title || 'Procurement'}</title>
                <style>
                    @page { size: A4 portrait; margin: 0; }
                    * { box-sizing: border-box; }
                    html, body {
                        margin: 0;
                        padding: 0;
                        background-color: #f1f5f9;
                        font-family: Arial, Helvetica, sans-serif;
                        font-size: 13.5px;
                        line-height: 1.6;
                        color: #0f172a;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                    .no-print-bar {
                        width: 210mm;
                        max-width: 96vw;
                        margin: 14px auto 0 auto;
                        display: flex;
                        justify-content: flex-end;
                        gap: 8px;
                    }
                    .no-print-bar button {
                        background: #1e293b;
                        color: #ffffff;
                        border: none;
                        padding: 8px 16px;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 13px;
                        font-weight: 600;
                        display: inline-flex;
                        align-items: center;
                        gap: 6px;
                    }
                    .no-print-bar button:hover { background: #0f172a; }
                    .print-sheet {
                        width: 210mm;
                        max-width: 96vw;
                        min-height: 297mm;
                        margin: 14px auto 30px auto;
                        padding: 22mm 20mm;
                        background: #ffffff;
                        box-shadow: 0 4px 20px rgba(0,0,0,0.12);
                        border: 1px solid #cbd5e1;
                        border-radius: 4px;
                    }
                    .letterhead { text-align: center; margin-bottom: 18px; }
                    .title-banner {
                        text-align: center;
                        font-weight: 800;
                        font-size: 15px;
                        text-decoration: underline;
                        margin: 18px 0;
                        text-transform: uppercase;
                        letter-spacing: 0.5px;
                    }
                    table.meta-table {
                        width: 100%;
                        border-collapse: collapse;
                        margin-bottom: 16px;
                    }
                    table.meta-table td {
                        padding: 6px 8px;
                        border: 1px solid #cbd5e1;
                        font-size: 13px;
                    }
                    table.meta-table td.label {
                        width: 170px;
                        font-weight: bold;
                        background: #f8fafc;
                        color: #334155;
                    }
                    .recom-box {
                        margin: 18px 0;
                        padding: 14px;
                        border: 1.5px solid #1e3a8a;
                        background: #f0fdf4;
                        border-radius: 6px;
                    }
                    .signatures {
                        margin-top: 36px;
                        display: flex;
                        justify-content: space-between;
                        flex-wrap: wrap;
                    }
                    .sig-box {
                        text-align: center;
                        width: 170px;
                        margin-bottom: 20px;
                    }
                    .sig-line {
                        border-top: 1.5px solid #0f172a;
                        margin-top: 40px;
                        padding-top: 5px;
                        font-size: 11px;
                        font-weight: bold;
                    }
                    @media print {
                        html, body { background: #ffffff !important; padding: 0 !important; margin: 0 !important; width: 100% !important; }
                        .no-print-bar { display: none !important; }
                        .print-sheet {
                            width: 100% !important;
                            max-width: none !important;
                            min-height: 100% !important;
                            margin: 0 !important;
                            padding: 18mm 16mm !important;
                            box-sizing: border-box !important;
                            border: none !important;
                            box-shadow: none !important;
                        }
                    }
                </style>
            </head>
            <body>
                <div class="no-print-bar">
                    <button type="button" onclick="window.print()">🖨️ Print Proceedings</button>
                    <button type="button" onclick="window.close()" style="background: #64748b;">✕ Close</button>
                </div>
                <div class="print-sheet">
                    <div class="letterhead">
                        <img src="${letterheadSrc}" style="width: 100%; max-height: 120px; object-fit: contain;" alt="Letterhead" />
                    </div>
                    <div class="title-banner">PROCEEDINGS OF COMMITTEE</div>

                    <table class="meta-table">
                        <tbody>
                            <tr><td class="label">Proceeding of:</td><td>Committee to Recommend ${request.title || 'Procurement'}</td></tr>
                            <tr><td class="label">Assembled at:</td><td>${school?.name || 'Institution Name'}${school?.district ? ', ' + school.district : ''}</td></tr>
                            <tr><td class="label">Meeting Date:</td><td>${dateFormatted}</td></tr>
                            <tr><td class="label">For the Purpose of:</td><td>To Examine Quotations and Recommend Purchase of ${request.title || 'Procurement'}</td></tr>
                            <tr><td class="label">By Order of:</td><td>Vide Memo No. <strong>${memoNum}</strong></td></tr>
                        </tbody>
                    </table>

                    <p style="margin: 12px 0; text-align: justify;">
                        The Board having reassembled in pursuance of the above order proceeded to examine the quotations 
                        received from the following dealers invited to supply <strong>${request.title || 'items'}</strong>:
                    </p>

                    <div style="margin: 12px 0;">
                        <strong>1. Dealers Contacted (Step 4):</strong>
                        <ol style="margin: 6px 0 12px 0; padding-left: 24px;">
                            ${selectedVendorIds.length > 0 ? selectedVendorIds.map(vid => {
                                const v = vendors.find(item => item.id === vid);
                                return `<li>${v?.name || 'Vendor'}</li>`;
                            }).join('') : vendors.map(v => `<li>${v.name}</li>`).join('')}
                        </ol>
                    </div>

                    <div style="margin: 12px 0;">
                        <strong>2. Sealed Quotations Received and Examined (Step 5):</strong>
                        <ol style="margin: 6px 0 12px 0; padding-left: 24px;">
                            ${selectedVendorIds.length > 0 ? selectedVendorIds.map(vid => {
                                const v = vendors.find(item => item.id === vid);
                                const qNum = vendorQuotationNumbers[vid];
                                return `<li>${v?.name || 'Vendor'} - Quotation Ref: ${qNum || 'Received'}</li>`;
                            }).join('') : '<li>No quotations recorded</li>'}
                        </ol>
                    </div>

                    <p style="margin: 12px 0;"><strong>3. Comparative Statement of Rates:</strong> Placed at Appendix A.</p>

                    <div class="recom-box">
                        <p style="font-weight: bold; text-decoration: underline; margin: 0 0 6px 0; color: #166534; font-size: 13.5px;">Recommendation:</p>
                        <p style="margin: 0; color: #14532d; font-size: 13px;">
                            The committee unanimously recommends that the order be awarded to 
                            <strong>${selectedVendor?.name || '________________'}</strong> having quoted the lowest responsive rate (L1) 
                            complying with all required specifications and warranty terms.
                        </p>
                    </div>

                    <div style="margin-top: 30px;">
                        <p style="margin-bottom: 20px; font-weight: bold;">Committee Signatures:</p>
                        <div class="signatures">
                            ${(committee && committee.length > 0 ? committee : [
                                { role: 'chairperson', user: { firstName: 'Presiding', lastName: 'Officer' } },
                                { role: 'member', user: { firstName: 'Committee', lastName: 'Member 1' } },
                                { role: 'member', user: { firstName: 'Committee', lastName: 'Member 2' } }
                            ]).map((member, idx) => `
                                <div class="sig-box">
                                    <div class="sig-line">
                                        ${member.role === 'chairperson' ? 'Presiding Officer' : 'Member ' + (idx + 1)}
                                    </div>
                                    <div style="font-weight: bold; font-size: 12px; margin-top: 3px;">
                                        ${member.user?.firstName || ''} ${member.user?.lastName || ''}
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    </div>

                    <div style="margin-top: 36px; float: right; text-align: left; font-family: 'Times New Roman', Georgia, serif;">
                        <div style="font-size: 11px; font-weight: bold; color: #64748b; text-transform: uppercase; margin-bottom: 4px;">Approved & Counter-Signed:</div>
                        <div style="color: #15803d; font-family: 'Playfair Display', Georgia, 'Times New Roman', serif; font-style: italic; font-weight: bold; font-size: 24px; line-height: 1.1; margin-bottom: 4px;">
                            Principal
                        </div>
                        <div style="font-size: 14px; line-height: 1.35; color: #000; font-family: 'Times New Roman', Georgia, serif;">
                            Principal<br/>
                            Senior Secondary Residential<br/>
                            School for Meritorious Students,<br/>
                            Ludhiana
                        </div>
                    </div>
                    <div style="clear: both;"></div>
                </div>
            </body>
            </html>
        `;
        const printWindow = window.open('', '_blank');
        printWindow.document.write(html);
        printWindow.document.close();
    };

    const handlePrintPurchaseOrder = () => {
        const school = requestDetail?.request?.school || {};
        const letterheadSrc = school?.letterheadUrl || (typeof window !== 'undefined' ? `${window.location.origin}/letterhead.png` : '/letterhead.png');
        const vendor = vendors.find(v => v.id === selectedVendorForPurchase) || vendors[0];
        const items = requestDetail?.request?.items || [];
        const activePoNum = poNumber || orderForm.poNumber || `MSLDH/2026/${selectedRequest?.id?.slice(0, 4).toUpperCase()}`;
        const dateFormatted = poDate ? formatDate(poDate) : formatDate(new Date());
        const qNum = vendorQuotationNumbers[selectedVendorForPurchase];

        const html = `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8" />
                <title>Purchase Order - ${activePoNum}</title>
                <style>
                    @page { size: A4 portrait; margin: 0; }
                    * { box-sizing: border-box; }
                    html, body {
                        margin: 0;
                        padding: 0;
                        background-color: #f1f5f9;
                        font-family: 'Times New Roman', Times, serif;
                        font-size: 15px;
                        line-height: 1.6;
                        color: #000;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                    .no-print-bar {
                        width: 210mm;
                        max-width: 96vw;
                        margin: 14px auto 0 auto;
                        display: flex;
                        justify-content: flex-end;
                        gap: 8px;
                    }
                    .no-print-bar button {
                        background: #1e293b;
                        color: #ffffff;
                        border: none;
                        padding: 8px 16px;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 13px;
                        font-weight: 600;
                        font-family: Arial, sans-serif;
                        display: inline-flex;
                        align-items: center;
                        gap: 6px;
                    }
                    .no-print-bar button:hover { background: #0f172a; }
                    .print-sheet {
                        width: 210mm;
                        max-width: 96vw;
                        min-height: 297mm;
                        margin: 14px auto 30px auto;
                        padding: 22mm 20mm;
                        background: #ffffff;
                        box-shadow: 0 4px 20px rgba(0,0,0,0.12);
                        border: 1px solid #cbd5e1;
                        border-radius: 4px;
                    }
                    .letterhead { text-align: center; margin-bottom: 25px; }
                    .to-block { margin-bottom: 22px; line-height: 1.45; }
                    .subject-line { font-weight: bold; margin-bottom: 14px; }
                    .ref-date { margin-bottom: 20px; }
                    .body-content p { margin: 10px 0; }
                    .sign-block { margin-top: 50px; float: right; text-align: left; }
                    .clear { clear: both; }
                    @media print {
                        html, body { background: #ffffff !important; padding: 0 !important; margin: 0 !important; width: 100% !important; }
                        .no-print-bar { display: none !important; }
                        .print-sheet {
                            width: 100% !important;
                            max-width: none !important;
                            min-height: 100% !important;
                            margin: 0 !important;
                            padding: 18mm 16mm !important;
                            box-sizing: border-box !important;
                            border: none !important;
                            box-shadow: none !important;
                        }
                    }
                </style>
            </head>
            <body>
                <div class="no-print-bar">
                    <button type="button" onclick="window.print()">🖨️ Print Purchase Order</button>
                    <button type="button" onclick="window.close()" style="background: #64748b;">✕ Close</button>
                </div>
                <div class="print-sheet">
                    <div class="letterhead">
                        <img src="${letterheadSrc}" style="width: 100%; max-height: 125px; object-fit: contain;" alt="Letterhead" />
                    </div>
                    <div class="to-block">
                        To<br/><br/>
                        <strong style="font-size: 16px;">${vendor?.name || 'Vendor Name'}</strong><br/>
                        ${vendor?.address ? `${vendor.address.replace(/\n/g, '<br/>')}<br/>` : ''}
                        ${vendor?.phone ? `Phone: ${vendor.phone}<br/>` : ''}
                        ${vendor?.gstin ? `GSTIN: ${vendor.gstin}` : ''}
                    </div>
                    <div class="subject-line">
                        <u>Subject: Purchase order</u>
                    </div>
                    <div class="ref-date">
                        Letter No: <strong>${activePoNum}</strong><br/>
                        Date: <strong>${dateFormatted}</strong>
                    </div>
                    <div class="body-content">
                        <p>Sir,</p>
                        <p style="padding-left: 28px; text-indent: -28px;">
                            1. Reference your quotation${qNum ? ` no. ${qNum}` : ''}.
                        </p>
                        <p style="padding-left: 28px; text-indent: -28px;">
                            2. You are requested to supply ${items.map(item => {
                                const qty = editableQuantities[item.id] ?? item.quantity;
                                const qtyStr = qty < 10 ? `0${qty}` : `${qty}`;
                                return `${qtyStr} ${item.itemName}${item.specifications ? ` (${item.specifications})` : ''}`;
                            }).join(', ')} to this school as per rate quoted in your quotation.
                        </p>
                        <p style="padding-left: 28px; text-indent: -28px;">
                            3. An early action is requested please.
                        </p>
                    </div>
                    <div class="sign-block" style="font-family: 'Times New Roman', Georgia, serif;">
                        <div style="color: #15803d; font-family: 'Playfair Display', Georgia, 'Times New Roman', serif; font-style: italic; font-weight: bold; font-size: 26px; line-height: 1.1; margin-bottom: 4px;">
                            Principal
                        </div>
                        <div style="font-size: 14px; line-height: 1.35; color: #000; font-family: 'Times New Roman', Georgia, serif;">
                            Principal<br/>
                            Senior Secondary Residential<br/>
                            School for Meritorious Students,<br/>
                            Ludhiana
                        </div>
                    </div>
                    <div class="clear"></div>
                </div>
            </body>
            </html>
        `;
        const printWindow = window.open('', '_blank');
        printWindow.document.write(html);
        printWindow.document.close();
    };

    const handlePrintLoanVoucher = (v) => {
        const school = requestDetail?.request?.school || {};
        const letterheadSrc = school?.letterheadUrl || (typeof window !== 'undefined' ? `${window.location.origin}/letterhead.png` : '/letterhead.png');

        const html = `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8" />
                <title>Loan Voucher - Room ${v.roomNumber}</title>
                <style>
                    @page { size: A4 portrait; margin: 0; }
                    * { box-sizing: border-box; }
                    html, body {
                        margin: 0;
                        padding: 0;
                        background-color: #f1f5f9;
                        font-family: Arial, Helvetica, sans-serif;
                        font-size: 13px;
                        line-height: 1.5;
                        color: #0f172a;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                    .no-print-bar {
                        width: 210mm;
                        max-width: 96vw;
                        margin: 14px auto 0 auto;
                        display: flex;
                        justify-content: flex-end;
                        gap: 8px;
                    }
                    .no-print-bar button {
                        background: #1e293b;
                        color: #ffffff;
                        border: none;
                        padding: 8px 16px;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 13px;
                        font-weight: 600;
                        display: inline-flex;
                        align-items: center;
                        gap: 6px;
                    }
                    .no-print-bar button:hover { background: #0f172a; }
                    .print-sheet {
                        width: 210mm;
                        max-width: 96vw;
                        min-height: 297mm;
                        margin: 14px auto 30px auto;
                        padding: 22mm 20mm;
                        background: #ffffff;
                        box-shadow: 0 4px 20px rgba(0,0,0,0.12);
                        border: 1px solid #cbd5e1;
                        border-radius: 4px;
                    }
                    .letterhead { text-align: center; margin-bottom: 16px; }
                    .title { text-align: center; font-weight: 800; font-size: 16px; text-decoration: underline; margin-bottom: 16px; text-transform: uppercase; }
                    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12.5px; }
                    th, td { border: 1px solid #000; padding: 7px 9px; text-align: left; }
                    th { background: #f2f2f2; font-weight: bold; }
                    .signatures { display: flex; justify-content: space-between; margin-top: 50px; font-weight: bold; }
                    .sig-box { text-align: center; width: 180px; border-top: 1.5px solid #000; padding-top: 5px; font-size: 11px; }
                    @media print {
                        html, body { background: #ffffff !important; padding: 0 !important; margin: 0 !important; width: 100% !important; }
                        .no-print-bar { display: none !important; }
                        .print-sheet {
                            width: 100% !important;
                            max-width: none !important;
                            min-height: 100% !important;
                            margin: 0 !important;
                            padding: 18mm 16mm !important;
                            box-sizing: border-box !important;
                            border: none !important;
                            box-shadow: none !important;
                        }
                    }
                </style>
            </head>
            <body>
                <div class="no-print-bar">
                    <button type="button" onclick="window.print()">🖨️ Print Voucher</button>
                    <button type="button" onclick="window.close()" style="background: #64748b;">✕ Close</button>
                </div>
                <div class="print-sheet">
                    <div class="letterhead">
                        <img src="${letterheadSrc}" style="width: 100%; max-height: 115px; object-fit: contain;" alt="Letterhead" />
                    </div>
                    <div class="title">LOAN VOUCHER</div>
                    <table>
                        <tr>
                            <td style="width: 18%; font-weight: bold; background: #fafafa;">Date & Time:</td>
                            <td style="width: 32%;">${v.voucherDate ? formatDate(v.voucherDate) : formatDate(new Date())}</td>
                            <td style="width: 18%; font-weight: bold; background: #fafafa;">Room / Lab No.:</td>
                            <td style="width: 32%; font-weight: bold;">${v.roomNumber}</td>
                        </tr>
                        <tr>
                            <td style="font-weight: bold; background: #fafafa;">Issued To:</td>
                            <td>${v.staffName} (${v.staffDesignation})</td>
                            <td style="font-weight: bold; background: #fafafa;">Class Section:</td>
                            <td>${v.classSection}</td>
                        </tr>
                    </table>
                    <table>
                        <thead>
                            <tr>
                                <th style="width: 45px; text-align: center;">S. No.</th>
                                <th>Item Nomenclature</th>
                                <th style="width: 180px;">Serial No.</th>
                                <th style="width: 200px;">Remarks</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${(v.items || []).map((it, idx) => `
                                <tr>
                                    <td style="text-align: center;">${idx + 1}</td>
                                    <td><strong>${it.nomenclature}</strong></td>
                                    <td style="font-family: monospace;">${it.serialNo || '-'}</td>
                                    <td>${it.remarks || '-'}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                    <div class="signatures">
                        <div class="sig-box">Issuer's Sign with Designation<br/><br/><span style="font-size: 12px;">Lab Incharge</span></div>
                        <div class="sig-box">Seal & Sign (Head of School)<br/><br/><span style="font-size: 12px;">Principal</span></div>
                        <div class="sig-box">Receiver's Sign with Designation<br/><br/><span style="font-size: 12px;">${v.staffName}</span></div>
                    </div>
                </div>
            </body>
            </html>
        `;
        const w = window.open('', '_blank');
        w.document.write(html);
        w.document.close();
    };

    const handleIssueHardwareToClassroom = async () => {
        if (!selectedClassroomData?.roomNumber) {
            toast.error('Please select a target classroom');
            return;
        }

        setIssuingHardware(true);
        try {
            const issuanceItems = (requestDetail?.request?.items || []).map((item, idx) => ({
                nomenclature: item.itemName,
                serialNo: hardwareItemSerials[item.id] || `SN-${item.itemName.slice(0, 3).toUpperCase()}-${(idx + 1).toString().padStart(3, '0')}`,
                quantity: editableQuantities[item.id] ?? item.quantity,
                remarks: hardwareItemRemarks[item.id] || `Issued from procurement ${requestDetail.request.title}`
            }));

            const payload = {
                issuances: [
                    {
                        roomNumber: String(selectedClassroomData.roomNumber),
                        classSection: selectedClassroomData.className ? `${selectedClassroomData.className} (${selectedClassroomData.section || ''})` : `Room ${selectedClassroomData.roomNumber}`,
                        staffName: `${selectedClassroomData.firstName || ''} ${selectedClassroomData.lastName || ''}`.trim() || 'Class Incharge',
                        staffDesignation: selectedClassroomData.designation || 'Class Incharge / PGT',
                        items: issuanceItems
                    }
                ]
            };

            const res = await procurementAPI.issueClassroomHardware(selectedRequest.id, payload);
            if (res.data?.success) {
                toast.success(`Hardware successfully issued to Room ${selectedClassroomData.roomNumber} & Loan Voucher created!`);
                if (Array.isArray(res.data.data?.vouchers)) {
                    setIssuedLoanVouchers(prev => [...prev, ...res.data.data.vouchers]);
                }
                await openRequestDetail(selectedRequest, true);
            }
        } catch (error) {
            console.error('Issuance error:', error);
            toast.error(error.response?.data?.message || 'Failed to issue hardware to classroom');
        } finally {
            setIssuingHardware(false);
        }
    };

    // Generate Call Quotation for a single vendor (A4 formatted, without rate column, with warranty & deadline)
    const generateCallQuotation = async (vendorId) => {
        try {
            const res = await procurementAPI.getPreviewData(selectedRequest.id);
            const { school, request, committee } = res.data.data;
            const vendor = vendors.find(v => v.id === vendorId);
            if (!vendor) {
                toast.error('Vendor not found');
                return;
            }
            const today = formatDate(new Date());
            const deadlineStr = formatDate(lastDateToSubmit);
            const letterheadSrc = school?.letterheadUrl || (typeof window !== 'undefined' ? `${window.location.origin}/letterhead.png` : '/letterhead.png');

            const html = `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8" />
                <title>Call for Quotation - ${vendor.name}</title>
                <style>
                    @page { size: A4 portrait; margin: 0; }
                    * { box-sizing: border-box; }
                    html, body {
                        margin: 0;
                        padding: 0;
                        background-color: #f1f5f9;
                        font-family: Arial, Helvetica, sans-serif;
                        font-size: 13.5px;
                        line-height: 1.5;
                        color: #1e293b;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                    .no-print-bar {
                        width: 210mm;
                        max-width: 96vw;
                        margin: 14px auto 0 auto;
                        display: flex;
                        justify-content: flex-end;
                        gap: 8px;
                    }
                    .no-print-bar button {
                        background: #1e293b;
                        color: #ffffff;
                        border: none;
                        padding: 8px 16px;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 13px;
                        font-weight: 600;
                        display: inline-flex;
                        align-items: center;
                        gap: 6px;
                    }
                    .no-print-bar button:hover { background: #0f172a; }
                    .print-sheet {
                        width: 210mm;
                        max-width: 96vw;
                        min-height: 297mm;
                        margin: 14px auto 30px auto;
                        padding: 20mm 18mm;
                        background: #ffffff;
                        box-shadow: 0 4px 20px rgba(0,0,0,0.12);
                        border: 1px solid #cbd5e1;
                        border-radius: 4px;
                        display: flex;
                        flex-direction: column;
                        justify-content: space-between;
                    }
                    .letterhead { text-align: center; margin-bottom: 16px; border-bottom: 2px solid #1e3a8a; padding-bottom: 10px; }
                    .vendor-address { background: #f8fafc; padding: 12px 16px; margin: 14px 0; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; }
                    .meta-bar { display: flex; justify-content: space-between; margin-bottom: 14px; font-size: 13px; font-weight: 600; }
                    .section-title { font-weight: bold; color: #1e3a8a; margin-bottom: 8px; font-size: 13.5px; text-transform: uppercase; }
                    .deadline-box { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; padding: 10px 14px; border-radius: 6px; font-weight: bold; margin: 14px 0; font-size: 13px; }
                    table { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 12.5px; }
                    th, td { border: 1px solid #cbd5e1; padding: 7px 9px; text-align: left; }
                    th { background: #f1f5f9; color: #0f172a; font-weight: bold; }
                    .text-center { text-align: center; }
                    .signatures { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 40px; }
                    .signature { text-align: center; width: 170px; }
                    .signature-line { border-top: 1.5px solid #0f172a; padding-top: 5px; font-size: 11px; font-weight: bold; margin-top: 45px; }
                    @media print {
                        html, body { background: #ffffff !important; padding: 0 !important; margin: 0 !important; width: 100% !important; }
                        .no-print-bar { display: none !important; }
                        .print-sheet {
                            width: 100% !important;
                            max-width: none !important;
                            min-height: 100% !important;
                            margin: 0 !important;
                            padding: 18mm 16mm !important;
                            box-sizing: border-box !important;
                            border: none !important;
                            box-shadow: none !important;
                        }
                    }
                </style>
            </head>
            <body>
                <div class="no-print-bar">
                    <button type="button" onclick="window.print()">🖨️ Print Call Quotation</button>
                    <button type="button" onclick="window.close()" style="background: #64748b;">✕ Close</button>
                </div>
                <div class="print-sheet">
                    <div>
                        <div class="letterhead">
                            <img src="${letterheadSrc}" style="width: 100%; max-height: 120px; object-fit: contain;" alt="Letterhead" />
                        </div>
                        
                        <div class="meta-bar">
                            <div><strong>Letter No:</strong> ${cfqLetterNo || `CFQ-${request.id?.slice(0, 8).toUpperCase()}`}</div>
                            <div><strong>Date:</strong> ${today}</div>
                        </div>

                        <div class="vendor-address">
                            <div style="font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: bold;">To,</div>
                            <strong style="font-size: 14px; color: #0f172a;">${vendor.name}</strong><br/>
                            ${vendor.contactPerson ? `Attn: ${vendor.contactPerson}<br/>` : ''}
                            ${vendor.address || ''}<br/>
                            ${vendor.phone ? `Phone: ${vendor.phone}` : ''} ${vendor.email ? `| Email: ${vendor.email}` : ''}<br/>
                            ${vendor.gstin ? `GSTIN: ${vendor.gstin}` : ''}
                        </div>

                        <div style="background: #eff6ff; border-left: 4px solid #2563eb; padding: 8px 12px; margin-bottom: 14px; font-weight: 600; color: #1e40af; font-size: 13.5px;">
                            Subject: Request for Quotation - ${request.title}
                        </div>

                        <div class="deadline-box">
                            ⏰ Quotation Submission Deadline: Please submit your sealed / signed quotation on or before <strong>${deadlineStr}</strong>.
                        </div>

                        <p style="margin: 10px 0;">Dear Sir / Madam,</p>
                        <p style="margin: 6px 0 12px 0;">
                            We invite you to submit your competitive sealed / signed quotation for the supply of items required for 
                            <strong>${request.purpose || request.department || 'institutional laboratory purposes'}</strong>. 
                            <strong>Please quote your Per-Unit Item Rate only (inclusive of GST, forwarding charges and freight)</strong> and state warranty coverage.
                        </p>

                        <div class="section-title">Items Required & Rate Quotation (Per-Unit Basis)</div>
                        <table>
                            <thead>
                                <tr>
                                    <th class="text-center" style="width: 35px;">#</th>
                                    <th>Item Name</th>
                                    <th>Specifications</th>
                                    <th class="text-center" style="width: 110px;">Warranty Required</th>
                                    <th class="text-center" style="width: 50px;">Qty</th>
                                    <th class="text-center" style="width: 50px;">Unit</th>
                                    <th class="text-center" style="width: 140px;">Quoted Per-Unit Rate (${currencySymbol} - with GST & Freight)</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${request.items.map((item, i) => `
                                    <tr>
                                        <td class="text-center">${i + 1}</td>
                                        <td><strong>${item.itemName}</strong></td>
                                        <td>${item.specifications || '-'}</td>
                                        <td class="text-center">${item.warranty || '1 Year Standard'}</td>
                                        <td class="text-center"><strong>1</strong></td>
                                        <td class="text-center">${item.unit || 'pcs'}</td>
                                        <td style="border: 1px dashed #64748b; background: #fafafa;"></td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>

                        <div style="font-size: 12px; color: #475569; margin-top: 14px;">
                            <strong>Terms & Conditions:</strong>
                            <ul style="margin: 6px 0; padding-left: 20px;">
                                <li><strong>Kindly quote Per-Unit Item Rate only</strong> (inclusive of all applicable taxes, GST, packing, and freight).</li>
                                <li>Quotation must be valid for minimum 30 days from submission.</li>
                                <li>Warranty terms and post-sales support must be clearly stated.</li>
                                <li>Late submissions after ${deadlineStr} will not be considered.</li>
                                ${cfqAgreementText ? `<li style="color: #0f172a; font-weight: 500;"><strong>Special Condition / Agreement:</strong> ${cfqAgreementText.replace(/\n/g, '<br/>')}</li>` : ''}
                                ${cfqCloudDoc?.url || cfqAgreementFileUrl ? `<li style="color: #1e40af; font-weight: 500;"><strong>Attached Conditions Document:</strong> See annexed specifications / terms document (${cfqCloudDoc?.name || cfqAgreementFile?.name || 'Attached Agreement Document'}).</li>` : ''}
                            </ul>
                        </div>
                    </div>

                    <div class="signatures">
                        <div class="signature">
                            <div class="signature-line">Prepared By</div>
                        </div>
                        <div class="signature">
                            <div class="signature-line">Committee Chairperson</div>
                        </div>
                        <div style="text-align: left; min-width: 200px; font-family: 'Times New Roman', Georgia, serif;">
                            <div style="color: #15803d; font-family: 'Playfair Display', Georgia, 'Times New Roman', serif; font-style: italic; font-weight: bold; font-size: 24px; line-height: 1.1; margin-bottom: 4px;">
                                Principal
                            </div>
                            <div style="font-size: 14px; line-height: 1.35; color: #000; font-family: 'Times New Roman', Georgia, serif;">
                                Principal<br/>
                                Senior Secondary Residential<br/>
                                School for Meritorious Students,<br/>
                                Ludhiana
                            </div>
                        </div>
                    </div>
                </div>
            </body>
            </html>`;

            const printWindow = window.open('', '_blank');
            printWindow.document.write(html);
            printWindow.document.close();
            toast.success(`Call Quotation preview generated for ${vendor.name}`);
        } catch (error) {
            console.error('Generate quotation error:', error);
            toast.error('Failed to generate call quotation');
        }
    };

    // Club all selected vendors into a SINGLE multi-page printable document (One A4 page per vendor)
    const generateClubbedCallQuotations = async () => {
        if (selectedVendorIds.length === 0) {
            toast.error('Please select at least one vendor');
            return;
        }
        try {
            const res = await procurementAPI.getPreviewData(selectedRequest.id);
            const { school, request, committee } = res.data.data;
            const selectedVendors = vendors.filter(v => selectedVendorIds.includes(v.id));
            const today = formatDate(new Date());
            const deadlineStr = formatDate(lastDateToSubmit);
            const letterheadSrc = school?.letterheadUrl || (typeof window !== 'undefined' ? `${window.location.origin}/letterhead.png` : '/letterhead.png');

            const html = `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8" />
                <title>Call for Quotations - ${request.title}</title>
                <style>
                    @page { size: A4 portrait; margin: 0; }
                    * { box-sizing: border-box; }
                    html, body {
                        margin: 0;
                        padding: 0;
                        background-color: #f1f5f9;
                        font-family: Arial, Helvetica, sans-serif;
                        font-size: 13.5px;
                        line-height: 1.5;
                        color: #1e293b;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                    .no-print-bar {
                        width: 210mm;
                        max-width: 96vw;
                        margin: 14px auto 0 auto;
                        display: flex;
                        justify-content: flex-end;
                        gap: 8px;
                    }
                    .no-print-bar button {
                        background: #1e293b;
                        color: #ffffff;
                        border: none;
                        padding: 8px 16px;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 13px;
                        font-weight: 600;
                        display: inline-flex;
                        align-items: center;
                        gap: 6px;
                    }
                    .no-print-bar button:hover { background: #0f172a; }
                    .print-sheet {
                        width: 210mm;
                        max-width: 96vw;
                        min-height: 297mm;
                        margin: 14px auto 30px auto;
                        padding: 20mm 18mm;
                        background: #ffffff;
                        box-shadow: 0 4px 20px rgba(0,0,0,0.12);
                        border: 1px solid #cbd5e1;
                        border-radius: 4px;
                        display: flex;
                        flex-direction: column;
                        justify-content: space-between;
                        page-break-after: always;
                    }
                    .print-sheet:last-child { page-break-after: avoid; }
                    .letterhead { text-align: center; border-bottom: 2px solid #1e3a8a; padding-bottom: 10px; margin-bottom: 14px; }
                    .call-banner { display: flex; justify-content: space-between; margin-bottom: 14px; font-size: 13px; border-bottom: 1px dashed #cbd5e1; padding-bottom: 8px; font-weight: 600; }
                    .vendor-box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px 14px; margin-bottom: 14px; background: #f8fafc; font-size: 13px; }
                    .vendor-box strong { font-size: 14px; color: #0f172a; }
                    .subject-box { background: #eff6ff; border-left: 4px solid #2563eb; padding: 8px 12px; margin-bottom: 14px; font-weight: 600; color: #1e40af; font-size: 13.5px; }
                    .deadline-badge { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; padding: 10px 14px; border-radius: 6px; font-weight: bold; margin-bottom: 14px; font-size: 13px; }
                    table { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 12.5px; }
                    th, td { border: 1px solid #334155; padding: 7px 9px; }
                    th { background: #f1f5f9; color: #0f172a; font-weight: bold; text-align: left; }
                    .text-center { text-align: center; }
                    .terms { font-size: 12px; color: #334155; margin-top: 12px; }
                    .terms ul { margin: 6px 0; padding-left: 20px; }
                    .sig-container { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 40px; }
                    .sig-box { width: 170px; text-align: center; font-size: 12px; }
                    .sig-line { border-top: 1.5px solid #0f172a; margin-top: 40px; padding-top: 5px; font-weight: bold; }
                    @media print {
                        html, body { background: #ffffff !important; padding: 0 !important; margin: 0 !important; width: 100% !important; }
                        .no-print-bar { display: none !important; }
                        .print-sheet {
                            width: 100% !important;
                            max-width: none !important;
                            min-height: 100% !important;
                            margin: 0 !important;
                            padding: 18mm 16mm !important;
                            box-sizing: border-box !important;
                            border: none !important;
                            box-shadow: none !important;
                            page-break-after: always !important;
                        }
                        .print-sheet:last-child { page-break-after: avoid !important; }
                    }
                </style>
            </head>
            <body>
                <div class="no-print-bar">
                    <button type="button" onclick="window.print()">🖨️ Print All Call Quotations</button>
                    <button type="button" onclick="window.close()" style="background: #64748b;">✕ Close</button>
                </div>
                ${selectedVendors.map((vendor, vIdx) => `
                <div class="print-sheet">
                    <div>
                        <div class="letterhead">
                            <img src="${letterheadSrc}" style="width: 100%; max-height: 120px; object-fit: contain;" alt="Letterhead" />
                        </div>

                        <div class="call-banner">
                            <div><strong>Letter No:</strong> ${cfqLetterNo ? `${cfqLetterNo}/${vIdx + 1}` : `CFQ-${request.id?.slice(0, 8).toUpperCase()}-${vIdx + 1}`}</div>
                            <div><strong>Date:</strong> ${today}</div>
                        </div>

                        <div class="vendor-box">
                            <div style="font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: bold;">To,</div>
                            <strong>${vendor.name}</strong><br/>
                            ${vendor.contactPerson ? 'Attn: ' + vendor.contactPerson + '<br/>' : ''}
                            ${vendor.address || ''}<br/>
                            ${vendor.phone ? 'Phone: ' + vendor.phone : ''} ${vendor.email ? '| Email: ' + vendor.email : ''}<br/>
                            ${vendor.gstin ? 'GSTIN: ' + vendor.gstin : ''}
                        </div>

                        <div class="subject-box">
                            Subject: Request for Quotation - ${request.title}
                        </div>

                        <div class="deadline-badge">
                            ⏰ Quotation Submission Deadline: Please submit your sealed / signed quotation on or before ${deadlineStr}.
                        </div>

                        <p style="margin: 8px 0;">Dear Sir / Madam,</p>
                        <p style="margin: 6px 0 12px 0;">
                            You are requested to submit your competitive quotation for the supply of following items required for 
                            <strong>${request.purpose || request.department || 'institutional laboratory purposes'}</strong>. 
                            <strong>Please quote your Per-Unit Item Rate only (inclusive of GST, forwarding charges and freight)</strong> and mention warranty coverage.
                        </p>

                        <table>
                            <thead>
                                <tr>
                                    <th class="text-center" style="width: 35px;">#</th>
                                    <th>Item Description</th>
                                    <th>Specifications Required</th>
                                    <th class="text-center" style="width: 110px;">Warranty Required</th>
                                    <th class="text-center" style="width: 50px;">Qty</th>
                                    <th class="text-center" style="width: 50px;">Unit</th>
                                    <th class="text-center" style="width: 140px;">Quoted Per-Unit Rate (${currencySymbol} - with GST & Freight)</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${request.items.map((item, i) => `
                                <tr>
                                    <td class="text-center">${i + 1}</td>
                                    <td><strong>${item.itemName}</strong></td>
                                    <td>${item.specifications || 'Standard specifications'}</td>
                                    <td class="text-center">${item.warranty || '1 Year Standard'}</td>
                                    <td class="text-center"><strong>1</strong></td>
                                    <td class="text-center">${item.unit || 'pcs'}</td>
                                    <td style="border: 1px dashed #64748b; background: #fafafa;"></td>
                                </tr>
                                `).join('')}
                            </tbody>
                        </table>

                        <div class="terms">
                            <strong>Terms & Conditions:</strong>
                            <ul>
                                <li><strong>Kindly quote Per-Unit Item Rate only</strong> (inclusive of all applicable taxes, GST, packing, and freight).</li>
                                <li>Quotation must be valid for a minimum of 30 days from submission date.</li>
                                <li>Warranty and after-sales support details must be clearly specified.</li>
                                <li>Late submissions past the deadline (${deadlineStr}) will not be entertained.</li>
                                ${cfqAgreementText ? `<li style="color: #0f172a; font-weight: 500;"><strong>Special Condition / Agreement:</strong> ${cfqAgreementText.replace(/\n/g, '<br/>')}</li>` : ''}
                                ${cfqCloudDoc?.url || cfqAgreementFileUrl ? `<li style="color: #1e40af; font-weight: 500;"><strong>Attached Conditions Document:</strong> See annexed specifications / terms document (${cfqCloudDoc?.name || cfqAgreementFile?.name || 'Attached Agreement Document'}).</li>` : ''}
                            </ul>
                        </div>
                    </div>

                    <div class="sig-container" style="display: flex; justify-content: space-between; align-items: flex-end; margin-top: 40px;">
                        <div class="sig-box">
                            <div class="sig-line">Prepared By</div>
                        </div>
                        <div class="sig-box">
                            <div class="sig-line">Committee Convener</div>
                        </div>
                        <div style="text-align: left; min-width: 200px; font-family: 'Times New Roman', Georgia, serif;">
                            <div style="color: #15803d; font-family: 'Playfair Display', Georgia, 'Times New Roman', serif; font-style: italic; font-weight: bold; font-size: 24px; line-height: 1.1; margin-bottom: 4px;">
                                Principal
                            </div>
                            <div style="font-size: 14px; line-height: 1.35; color: #000; font-family: 'Times New Roman', Georgia, serif;">
                                Principal<br/>
                                Senior Secondary Residential<br/>
                                School for Meritorious Students,<br/>
                                Ludhiana
                            </div>
                        </div>
                    </div>
                </div>
                `).join('')}
            </body>
            </html>
            `;

            const printWindow = window.open('', '_blank');
            printWindow.document.write(html);
            printWindow.document.close();
            toast.success(`Generated Call for Quotations for ${selectedVendors.length} vendors in single document`);
        } catch (err) {
            console.error('Call quotation error:', err);
            toast.error('Failed to generate call quotations');
        }
    };

    // Dispatch Call Quotation via backend email API with mailto fallback
    const handleSendCallQuotationEmail = async () => {
        if (!emailModal.vendor || !emailModal.email?.trim()) {
            toast.error('Valid recipient email address is required');
            return;
        }
        setEmailModal(prev => ({ ...prev, sending: true }));
        try {
            await procurementAPI.emailCallQuotation(selectedRequest.id, {
                vendorId: emailModal.vendor.id,
                recipientEmail: emailModal.email.trim(),
                lastDateToSubmit: lastDateToSubmit,
                notes: emailModal.notes?.trim()
            });
            toast.success(`Call quotation emailed to ${emailModal.email}`);
            setEmailModal({ open: false, vendor: null, email: '', notes: '', sending: false });
        } catch (err) {
            console.error('Email send notice:', err);
            toast.error('Direct email dispatch unavailable. Opening mail client fallback...');
            const subject = encodeURIComponent(`Request for Quotation: ${selectedRequest.title}`);
            const body = encodeURIComponent(
                `Dear ${emailModal.vendor.name},\n\nYou are invited to submit quotation for: ${selectedRequest.title}.\nSubmission Deadline: ${formatDate(lastDateToSubmit)}\n\nItems Required:\n` +
                (requestDetail?.request?.items || []).map((it, idx) => `${idx + 1}. ${it.itemName} - Qty: ${it.quantity} ${it.unit || 'pcs'} - Warranty: ${it.warranty || 'Standard'}`).join('\n') +
                `\n\nPlease submit your sealed quotation on or before ${formatDate(lastDateToSubmit)}.\n\nRegards,\nProcurement Committee`
            );
            window.open(`mailto:${emailModal.email}?subject=${subject}&body=${body}`, '_blank');
            setEmailModal({ open: false, vendor: null, email: '', notes: '', sending: false });
        }
    };

    // Generate standalone space-efficient A4 Purchase Order referencing selected quotation (does NOT append other documents)
    const generateStandalonePO = async () => {
        if (!selectedVendorForPurchase) {
            toast.error('Please select a vendor first');
            return;
        }
        try {
            const res = await procurementAPI.getPreviewData(selectedRequest.id);
            const { school, request, comparison, vendors } = res.data.data;
            const vendor = vendors.find(v => v.id === selectedVendorForPurchase) || vendors[0];
            const quoteObj = request.quotations?.find(q => (q.vendor?.id || q.vendorId) === selectedVendorForPurchase);
            const quoteNumber = vendorQuotationNumbers[selectedVendorForPurchase] || quoteObj?.quotationNumber || 'QT-' + request.id?.slice(0, 6).toUpperCase();
            const quoteDate = quoteObj?.quotationDate ? formatDate(quoteObj.quotationDate) : formatDate(new Date());
            const today = formatDate(new Date());
            const letterheadSrc = school?.letterheadUrl || '/letterhead.png';

            const grandTotal = calculatePOTotal();
            const defaultGstRate = vendorGlobalGst[selectedVendorForPurchase] ?? (vendorGstSettings[selectedVendorForPurchase]?.gstRate ?? 18);
            const gstAmount = calculateVendorGstTotal(selectedVendorForPurchase) || (grandTotal * defaultGstRate / 100);
            const totalWithGst = grandTotal + gstAmount;

            const html = `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8" />
                <title>Purchase Order - ${orderForm.poNumber || request.poNumber || 'PO-' + request.id?.slice(0, 8).toUpperCase()}</title>
                <style>
                    @page { size: A4 portrait; margin: 12mm 15mm; }
                    * { box-sizing: border-box; }
                    body { font-family: Arial, Helvetica, sans-serif; font-size: 14px; line-height: 1.45; color: #1e293b; margin: 0; padding: 10px; }
                    .po-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 14px; }
                    .org-info h1 { margin: 0 0 4px 0; font-size: 20px; color: #0f172a; text-transform: uppercase; letter-spacing: 0.5px; font-weight: bold; }
                    .org-info p { margin: 2px 0; font-size: 12px; color: #475569; }
                    .po-title-badge { text-align: right; }
                    .po-title-badge h2 { margin: 0; font-size: 19px; color: #2563eb; letter-spacing: 1px; font-weight: bold; }
                    .po-meta { font-size: 13px; color: #334155; margin-top: 4px; }
                    .vendor-box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px 14px; margin-bottom: 14px; background: #f8fafc; display: flex; justify-content: space-between; font-size: 13.5px; }
                    .vendor-box h3 { margin: 0 0 4px 0; font-size: 15px; color: #0f172a; font-weight: bold; }
                    .ref-banner { background: #eff6ff; border-left: 4px solid #2563eb; padding: 8px 12px; margin-bottom: 14px; font-size: 13.5px; font-weight: 500; color: #1e40af; }
                    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 13px; }
                    th, td { border: 1px solid #cbd5e1; padding: 7px 9px; }
                    th { background: #f1f5f9; color: #334155; font-weight: bold; text-align: left; }
                    .text-right { text-align: right; }
                    .text-center { text-align: center; }
                    .total-row { background: #f8fafc; font-weight: bold; }
                    .grand-total-row { background: #ecfdf5; font-weight: bold; font-size: 14.5px; color: #065f46; }
                    .amount-words { background: #f8fafc; border: 1px dashed #cbd5e1; padding: 8px 12px; font-size: 13px; margin-bottom: 14px; border-radius: 4px; }
                    .terms { font-size: 12.5px; color: #475569; margin-bottom: 18px; }
                    .terms h4 { margin: 0 0 6px 0; color: #0f172a; font-size: 13.5px; font-weight: bold; }
                    .terms ol { margin: 0; padding-left: 20px; }
                    .terms li { margin-bottom: 3px; }
                    .sig-grid { display: flex; justify-content: space-between; margin-top: 40px; }
                    .sig-box { width: 190px; text-align: center; }
                    .sig-line { border-top: 1.5px solid #0f172a; margin-top: 45px; padding-top: 5px; font-size: 12px; font-weight: bold; }
                    @media print {
                        body { padding: 0; }
                    }
                </style>
            </head>
            <body>
                ${letterheadSrc ? `
                    <div style="text-align: center; margin-bottom: 14px; border-bottom: 2px solid #0f172a; padding-bottom: 10px;">
                        <img src="${letterheadSrc}" style="width: 100%; max-height: 125px; object-fit: contain; margin-bottom: 6px;" alt="Letterhead" />
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 6px; padding: 0 8px;">
                            <span style="font-size: 18px; font-weight: bold; color: #2563eb; letter-spacing: 1px;">PURCHASE ORDER</span>
                            <span style="font-size: 13.5px; color: #334155;"><strong>PO No:</strong> ${orderForm.poNumber || request.poNumber || 'PO-' + request.id?.slice(0, 8).toUpperCase()} | <strong>Date:</strong> ${today}</span>
                        </div>
                    </div>
                ` : `
                    <div class="po-header">
                        <div class="org-info">
                            <h1>${school?.name || 'Institution Name'}</h1>
                            <p>${school?.address || ''}${school?.pinCode ? ' - ' + school.pinCode : ''}</p>
                            <p>${school?.email ? 'Email: ' + school.email : ''} ${school?.phone1 ? ' | Tel: ' + school.phone1 : ''}</p>
                        </div>
                        <div class="po-title-badge">
                            <h2>PURCHASE ORDER</h2>
                            <div class="po-meta">
                                <div><strong>PO No:</strong> ${orderForm.poNumber || request.poNumber || 'PO-' + request.id?.slice(0, 8).toUpperCase()}</div>
                                <div><strong>Date:</strong> ${today}</div>
                            </div>
                        </div>
                    </div>
                `}

                <div class="ref-banner">
                    Ref: Vendor Quotation No. <strong>${quoteNumber}</strong> dated <strong>${quoteDate}</strong>
                </div>

                <div class="vendor-box">
                    <div>
                        <div style="font-size: 9px; text-transform: uppercase; color: #64748b; font-weight: 600;">Vendor Details</div>
                        <h3>${vendor?.name}</h3>
                        <div style="font-size: 10px; color: #475569;">
                            ${vendor?.contactPerson ? 'Attn: ' + vendor.contactPerson + '<br/>' : ''}
                            ${vendor?.address || ''}<br/>
                            ${vendor?.phone ? 'Phone: ' + vendor.phone : ''} ${vendor?.email ? ' | Email: ' + vendor.email : ''}
                        </div>
                    </div>
                    <div style="text-align: right; font-size: 10px; color: #475569;">
                        <div><strong>GSTIN:</strong> ${vendor?.gstin || 'N/A'}</div>
                        <div><strong>Department:</strong> ${request.department || 'General'}</div>
                        <div><strong>Budget Code:</strong> ${request.budgetCode || 'N/A'}</div>
                    </div>
                </div>

                <table>
                    <thead>
                        <tr>
                            <th class="text-center" style="width: 30px;">#</th>
                            <th>Item Description & Specifications</th>
                            <th class="text-center" style="width: 75px;">Warranty</th>
                            <th class="text-center" style="width: 45px;">Qty</th>
                            <th class="text-center" style="width: 45px;">Unit</th>
                            <th class="text-right" style="width: 80px;">Rate (${currencySymbol})</th>
                            <th class="text-right" style="width: 90px;">Amount (${currencySymbol})</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${request.items.map((item, idx) => {
                            const price = parseFloat(vendorQuotationPrices[selectedVendorForPurchase]?.[item.id]) || 0;
                            const qty = editableQuantities[item.id] ?? item.quantity;
                            const amt = price * qty;
                            return `
                            <tr>
                                <td class="text-center">${idx + 1}</td>
                                <td>
                                    <strong>${item.itemName}</strong>
                                    ${item.specifications ? '<div style="font-size: 9.5px; color: #64748b;">' + item.specifications + '</div>' : ''}
                                </td>
                                <td class="text-center" style="font-size: 9.5px;">${item.warranty || '1 Year Standard'}</td>
                                <td class="text-center">${qty}</td>
                                <td class="text-center">${item.unit || 'pcs'}</td>
                                <td class="text-right">${fmtMoney(price)}</td>
                                <td class="text-right">${fmtMoney(amt)}</td>
                            </tr>
                            `;
                        }).join('')}
                        <tr class="total-row">
                            <td colspan="6" class="text-right">Subtotal:</td>
                            <td class="text-right">${fmtMoney(grandTotal)}</td>
                        </tr>
                        <tr class="total-row">
                            <td colspan="6" class="text-right">Applicable Taxes / GST:</td>
                            <td class="text-right">${fmtMoney(gstAmount)}</td>
                        </tr>
                        <tr class="grand-total-row">
                            <td colspan="6" class="text-right">Grand Total (Inclusive of Taxes):</td>
                            <td class="text-right">${fmtMoney(Math.round(totalWithGst))}</td>
                        </tr>
                    </tbody>
                </table>

                <div class="amount-words">
                    <strong>Amount in Words:</strong> Rupees ${numberToWords(Math.round(totalWithGst))} Only
                </div>

                <div class="terms">
                    <h4>Terms & Conditions:</h4>
                    <ol>
                        <li>Material must be delivered within 15 days of this Purchase Order.</li>
                        <li>Items must strictly comply with specifications and warranty stated above.</li>
                        <li>Bill must be submitted in duplicate mentioning this Purchase Order number and GSTIN.</li>
                        <li>Payment will be released after physical verification and testing of items by the lab committee.</li>
                    </ol>
                </div>

                <div class="sig-grid">
                    <div class="sig-box">
                        <div class="sig-line">Prepared / Verified By</div>
                    </div>
                    <div class="sig-box">
                        <div class="sig-line">Committee Chairperson</div>
                    </div>
                    <div class="sig-box">
                        <div class="sig-line">Authorized Signatory<br/><span style="font-size: 9px; font-weight: normal;">${school?.name || ''}</span></div>
                    </div>
                </div>
            </body>
            </html>
            `;

            const printWindow = window.open('', '_blank');
            printWindow.document.write(html);
            printWindow.document.close();
            toast.success('Purchase Order generated successfully');
        } catch (err) {
            console.error('PO generation error:', err);
            toast.error('Failed to generate Purchase Order');
        }
    };

    // Load labs for inventory
    const loadLabs = async () => {
        try {
            const res = await procurementAPI.getLabs();
            setLabs(res.data.data || []);
        } catch (error) { }
    };

    // Flow handlers
    const handleMarkOrdered = async () => {
        try {
            await procurementAPI.markOrdered(selectedRequest.id, orderForm);
            toast.success('Marked as ordered');
            openRequestDetail(selectedRequest);
            loadData();
        } catch (error) {
            toast.error('Failed to mark as ordered');
        }
    };

    const handleAddBill = async () => {
        try {
            await procurementAPI.addBill(selectedRequest.id, billForm);
            toast.success('Bill added');
            openRequestDetail(selectedRequest);
            loadData();
        } catch (error) {
            toast.error('Failed to add bill');
        }
    };

    const handleAddPayment = async () => {
        try {
            await procurementAPI.addPayment(selectedRequest.id, paymentForm);
            toast.success('Payment recorded');
            openRequestDetail(selectedRequest);
            loadData();
        } catch (error) {
            toast.error('Failed to record payment');
        }
    };

    const handleMarkReceived = async () => {
        try {
            await procurementAPI.markReceived(selectedRequest.id, receiveForm);
            toast.success('Marked as received');
            openRequestDetail(selectedRequest);
            loadData();
        } catch (error) {
            toast.error('Failed to mark as received');
        }
    };

    const handleReceiveItem = async (itemId, addToInventory, serialNo) => {
        try {
            await procurementAPI.receiveItem(selectedRequest.id, itemId, {
                addToInventory,
                labId: selectedLabId,
                serialNo
            });
            toast.success(addToInventory ? 'Item received and added to inventory' : 'Item received');
            openRequestDetail(selectedRequest);
        } catch (error) {
            toast.error('Failed to receive item');
        }
    };

    // Get current stage index
    const getStageIndex = (status) => {
        const stages = ['draft', 'quotation_requested', 'quotes_received', 'approved', 'ordered', 'billed', 'paid', 'received', 'completed'];
        return stages.indexOf(status);
    };

    // Start new request workflow
    const startNewRequest = () => {
        if (isReadOnlyMode) {
            toast.error('Cannot create procurement requests in historical / read-only session mode');
            return;
        }
        setIsCreatingNew(true);
        setRequestForm({ title: '', description: '', purpose: '', department: '', budgetCode: '', items: [] });
        setSelectedRequest(null);
        setRequestDetail(null);
        setWorkflowStep(0);
        setSelectedVendorIds([]);
        setLetterContent('');
        setLetterUpload(null);
        setLetterSourceMode('editor');
    };

    const handleCreateRequest = async () => {
        if (isReadOnlyMode) {
            toast.error('Cannot create procurement requests in historical / read-only session mode');
            return false;
        }
        if (!requestForm.title.trim()) {
            toast.error('Title is required');
            return false;
        }
        try {
            const res = await procurementAPI.createRequest({
                ...requestForm,
                academicYearId: (selectedSessionId && selectedSessionId !== 'all') ? selectedSessionId : undefined
            });
            toast.success('Request created! Proceeding to next steps...');
            // After creation, load the new request and continue with the flow
            const newRequest = res.data.data;
            setSelectedRequest(newRequest);
            setIsCreatingNew(false);
            await openRequestDetail(newRequest);
            setWorkflowStep(1);
            loadData();
            return true;
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to create request');
            return false;
        }
    };

    const addItemRow = () => {
        setRequestForm({
            ...requestForm,
            items: [...requestForm.items, { itemName: '', specifications: '', quantity: 1, unit: 'pcs', estimatedUnitPrice: '' }]
        });
    };

    const updateItem = (idx, field, value) => {
        const newItems = [...requestForm.items];
        newItems[idx][field] = value;
        setRequestForm({ ...requestForm, items: newItems });
    };

    const removeItem = (idx) => {
        if (requestForm.items.length > 1) {
            setRequestForm({ ...requestForm, items: requestForm.items.filter((_, i) => i !== idx) });
        }
    };

    const handleCreateVendor = async (e) => {
        e.preventDefault();
        if (!vendorForm.name || !vendorForm.name.trim()) {
            toast.error('Vendor name is required');
            return;
        }
        try {
            const payload = {
                name: vendorForm.name.trim(),
                contactPerson: vendorForm.contactPerson?.trim() || null,
                email: vendorForm.email?.trim() || null,
                phone: vendorForm.phone?.trim() || null,
                address: vendorForm.address?.trim() || null,
                gstin: vendorForm.gstin?.trim() || null,
                isLocal: Boolean(vendorForm.isLocal)
            };

            if (editingVendor) {
                await procurementAPI.updateVendor(editingVendor.id, payload);
                toast.success('Vendor updated successfully');
            } else {
                await procurementAPI.createVendor(payload);
                toast.success('Vendor created successfully');
            }
            setShowVendorModal(false);
            setVendorForm({ name: '', contactPerson: '', email: '', phone: '', address: '', gstin: '', isLocal: false });
            setEditingVendor(null);
            await loadData();
        } catch (error) {
            const errMsg = error.response?.data?.message || error.response?.data?.error || error.message || 'Failed to save vendor';
            toast.error(`Failed to save vendor: ${errMsg}`);
            console.error('Vendor save error:', error.response?.data);
        }
    };

    const openRequestDetail = async (request, keepCurrentStep = false) => {
        setSelectedRequest(request);
        try {
            const res = await procurementAPI.getRequest(request.id);
            const data = res.data.data;
            setRequestDetail(data);

            // Restore local state from server data
            if (data.request?.letterContent) {
                setLetterContent(data.request.letterContent);
                setLetterSourceMode('editor');
            } else if (data.request?.purchaseLetterUrl) {
                setLetterUpload({ name: data.request.purchaseLetterName || 'Uploaded Document' });
                setLetterSourceMode('upload');
            } else {
                setLetterSourceMode('editor');
            }
            if (data.request?.memoVideNo) {
                setMemoVideNo(data.request.memoVideNo);
            }
            if (data.request?.proceedingsDate) {
                setProceedingsDate(new Date(data.request.proceedingsDate).toISOString().split('T')[0]);
            }

            // Restore selected vendors and quotations
            if (data.request?.quotations?.length > 0) {
                const vendorIds = [...new Set(data.request.quotations.map(q => q.vendor?.id || q.vendorId).filter(Boolean))];
                setSelectedVendorIds(vendorIds);

                const prices = {};
                const qNumbers = {};
                data.request.quotations.forEach(q => {
                    const vid = q.vendor?.id || q.vendorId;
                    if (vid) {
                        if (q.quotationNumber) {
                            qNumbers[vid] = q.quotationNumber;
                        }
                        prices[vid] = {};
                        (q.items || []).forEach(item => {
                            prices[vid][item.procurementItemId] = item.unitPrice;
                        });
                    }
                });
                setVendorQuotationPrices(prices);
                setVendorQuotationNumbers(prev => ({ ...prev, ...qNumbers }));
            }

            // Restore selected vendor for purchase (from approved items)
            if (data.request?.items?.[0]?.approvedVendorId) {
                setSelectedVendorForPurchase(data.request.items[0].approvedVendorId);
            }

            // Restore editable quantities
            if (data.request?.items?.length > 0) {
                const qtys = {};
                data.request.items.forEach(item => {
                    qtys[item.id] = item.quantity;
                });
                setEditableQuantities(qtys);
            }

            // Restore received items strictly from recorded serial numbers & inspections
            const initialReceived = {};
            if (data.request?.items?.length > 0) {
                data.request.items.forEach(item => {
                    const sns = item.serialNumbers || [];
                    initialReceived[item.id] = {
                        received: sns.length || item.receivedQuantity || 0,
                        serialNumbers: sns,
                        condition: 'good',
                        remarks: ''
                    };
                });
            }

            // Restore structured receiving notes, unboxing media, installation, & classroom assignments
            if (data.request?.receivingNotes) {
                try {
                    const parsedNotes = typeof data.request.receivingNotes === 'string'
                        ? JSON.parse(data.request.receivingNotes)
                        : data.request.receivingNotes;

                    // Restore item condition & remarks
                    if (parsedNotes?.itemInspections) {
                        Object.entries(parsedNotes.itemInspections).forEach(([itemId, insp]) => {
                            if (initialReceived[itemId]) {
                                initialReceived[itemId].condition = insp.condition || 'good';
                                initialReceived[itemId].remarks = insp.remarks || '';
                            }
                        });
                    }

                    // Restore unboxing media
                    if (parsedNotes?.unboxingMedia?.url) {
                        setUnboxingMediaUrl(parsedNotes.unboxingMedia.url);
                        setUnboxingMediaType(parsedNotes.unboxingMedia.type || 'video');
                    } else if (data.request?.receivingVideoUrl) {
                        setUnboxingMediaUrl(data.request.receivingVideoUrl);
                        setUnboxingMediaType('video');
                    }

                    // Restore installation details
                    if (parsedNotes?.installation) {
                        const inst = parsedNotes.installation;
                        if (inst.locationType) setInstallationLocationType(inst.locationType);
                        if (inst.locationName) setInstallationLocationName(inst.locationName);
                        if (inst.roomNumber) setInstallationRoomNumber(inst.roomNumber);
                        if (inst.rackShelf) setInstallationRackShelf(inst.rackShelf);
                        if (inst.technicianName) setInstallationTechnicianName(inst.technicianName);
                        if (inst.installationDate) setInstallationDate(inst.installationDate);
                        if (inst.photoUrl) setInstallationPhotoUrl(inst.photoUrl);
                        if (inst.notes) setInstallationNotes(inst.notes);
                    }

                    // Restore classroom assignments & vouchers (prevents disappearing on reload)
                    if (Array.isArray(parsedNotes?.classroomAssignments) && parsedNotes.classroomAssignments.length > 0) {
                        setUnitIssuances(parsedNotes.classroomAssignments);
                    }
                    if (Array.isArray(parsedNotes?.issuedVouchers) && parsedNotes.issuedVouchers.length > 0) {
                        setIssuedLoanVouchers(parsedNotes.issuedVouchers);
                    }
                } catch (notesErr) {
                    console.error('Error parsing receivingNotes:', notesErr);
                }
            } else if (data.request?.receivingVideoUrl) {
                setUnboxingMediaUrl(data.request.receivingVideoUrl);
                setUnboxingMediaType('video');
            }

            setReceivedItems(initialReceived);

            // Restore bill/cheque info
            if (data.request?.billUrl) {
                setBillUpload({ name: 'Bill Document' });
            }
            if (data.request?.billNumber) {
                setBillNumber(data.request.billNumber);
            }
            if (data.request?.billDate) {
                setBillDate(new Date(data.request.billDate).toISOString().split('T')[0]);
            }
            // Pre-populate bill amount from approved total
            if (data.request?.approvedTotal && !data.request?.billAmount) {
                setBillAmount(parseFloat(data.request.approvedTotal).toFixed(2));
            } else if (data.request?.billAmount) {
                setBillAmount(parseFloat(data.request.billAmount).toFixed(2));
            }
            if (data.request?.chequeNumber) {
                setChequeNumber(data.request.chequeNumber);
            }
            if (data.request?.chequeUrl) {
                setChequeUpload({ name: 'Cheque Image' });
            }
            if (data.request?.paymentMethod) {
                setPaymentMethod(data.request.paymentMethod);
            }
            if (data.request?.paymentDate) {
                setPaymentDate(new Date(data.request.paymentDate).toISOString().split('T')[0]);
            }

            // Restore PO Number and URL
            if (data.request?.poNumber || data.request?.poUrl) {
                setOrderForm({
                    poNumber: data.request.poNumber || '',
                    poUrl: data.request.poUrl || ''
                });
                setPoNumber(data.request.poNumber || '');
            }

            // Restore cloud vault letter doc if purchaseLetterUrl is a cloud document
            if (data.request?.purchaseLetterUrl && (data.request.purchaseLetterUrl.includes('/uploads/office-media') || data.request.purchaseLetterUrl.includes('drive.google.com'))) {
                setCloudSelectedDoc({
                    url: data.request.purchaseLetterUrl,
                    name: data.request.purchaseLetterName || 'Cloud Vault Document'
                });
            }

            // Restore Step 4 Call for Quotation Letter No & Agreement settings
            setCfqLetterNo(data.request?.cfqLetterNo || `MSLDH/2026/CFQ/${data.request?.id?.slice(0, 4).toUpperCase() || '001'}`);
            setCfqAgreementMode(data.request?.cfqAgreementMode || 'editor');
            setCfqAgreementText(data.request?.cfqAgreementText || '');
            setCfqAgreementFileUrl(data.request?.cfqAgreementFileUrl || '');
            if (data.request?.cfqCloudDoc) {
                setCfqCloudDoc(data.request.cfqCloudDoc);
            } else {
                setCfqCloudDoc(null);
            }

            // Ensure classroom mappings are loaded for Step 11
            if (classroomMappings.length === 0) {
                labsAPI.getClassroomMappings().then(r => {
                    const rooms = r.data?.data?.rooms || r.data?.data?.classrooms || [];
                    if (rooms.length > 0) setClassroomMappings(rooms);
                }).catch(() => {});
            }

            // Restore quotation document names
            if (data.request?.quotations?.length > 0) {
                const docs = {};
                data.request.quotations.forEach(q => {
                    const vid = q.vendor?.id || q.vendorId;
                    if (q.documentUrl && vid) {
                        docs[vid] = 'Quotation Document';
                    }
                });
                setVendorQuotationDocs(docs);
            }

            // Only update workflowStep if keepCurrentStep is false
            if (!keepCurrentStep) {
                if (data.request?.currentStep) {
                    setWorkflowStep(data.request.currentStep);
                } else {
                    const calcHighestStep = (r, vIds) => {
                        if (r.status === 'completed') return 14;
                        if (r.status === 'received' || r.status === 'paid') return 13;
                        if (r.billNumber || r.billUrl) return 11;
                        if (r.poNumber || r.poUrl) return 9;
                        if (r.proceedingsDate) return 8;
                        if (r.items?.[0]?.approvedVendorId && r.items?.[0]?.approvedUnitPrice) return 7;
                        if (r.items?.[0]?.approvedVendorId) return 6;
                        if (r.quotations?.length >= 3) return 5;
                        if (vIds.length >= 3) return 4;
                        if (r.items?.length >= 1) return 3;
                        if ((r.committee?.length || 0) >= 3) return 2;
                        if (r.purchaseLetterUrl || r.letterContent) return 1;
                        return 1;
                    };
                    const vendorIds = data.request?.quotations?.length > 0
                        ? [...new Set(data.request.quotations.map(q => q.vendor?.id || q.vendorId).filter(Boolean))]
                        : [];
                    const highestStep = calcHighestStep(data.request, vendorIds);
                    setWorkflowStep(highestStep);
                }
            }
        } catch (error) {
            toast.error('Failed to load request details');
        }
    };

    const openQuotationModal = () => {
        setQuotationForm({
            vendorId: '',
            quotationNumber: '',
            quotationDate: '',
            validUntil: '',
            terms: '',
            remarks: '',
            items: requestDetail?.request?.items?.map(item => ({
                procurementItemId: item.id,
                itemName: item.itemName,
                unitPrice: '',
                quantity: item.quantity
            })) || []
        });
        setShowQuotationModal(true);
    };

    const handleAddQuotation = async (e) => {
        e.preventDefault();
        try {
            const payload = {
                ...quotationForm,
                items: quotationForm.items.map(item => ({
                    procurementItemId: item.procurementItemId,
                    unitPrice: parseFloat(item.unitPrice) || 0,
                    quantity: item.quantity
                }))
            };
            await procurementAPI.addQuotation(selectedRequest.id, payload);
            toast.success('Quotation added');
            setShowQuotationModal(false);
            openRequestDetail(selectedRequest);
        } catch (error) {
            toast.error('Failed to add quotation');
        }
    };

    const approveWithLowestPrices = async () => {
        if (!requestDetail?.comparison) return;
        const approvedItems = requestDetail.comparison.map(item => ({
            itemId: item.itemId,
            vendorId: item.lowestVendorId,
            unitPrice: item.lowestPrice,
            quantity: item.quantity
        })).filter(item => item.vendorId);

        if (approvedItems.length === 0) {
            toast.error('No items with vendor prices to approve');
            return;
        }

        try {
            await procurementAPI.approveRequest(selectedRequest.id, approvedItems);
            toast.success('Procurement approved with lowest prices');
            openRequestDetail(selectedRequest);
            loadData();
        } catch (error) {
            toast.error('Failed to approve');
        }
    };

    const printComparison = () => {
        if (!requestDetail) return;
        const { school, request, comparison } = requestDetail;
        const letterheadSrc = school?.letterheadUrl || (typeof window !== 'undefined' ? `${window.location.origin}/letterhead.png` : '/letterhead.png');
        const vendorNames = [...new Set((request.quotations || []).map(q => q.vendor?.name || 'Vendor'))];
        const today = formatDate(new Date());
        const committee = request?.committee || [];

        const html = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8" />
            <title>Comparative Statement - ${request.title}</title>
            <style>
                @page { size: A4 landscape; margin: 0; }
                * { box-sizing: border-box; }
                html, body {
                    margin: 0;
                    padding: 0;
                    background-color: #f1f5f9;
                    font-family: Arial, Helvetica, sans-serif;
                    font-size: 12.5px;
                    line-height: 1.4;
                    color: #0f172a;
                    -webkit-print-color-adjust: exact;
                    print-color-adjust: exact;
                }
                .no-print-bar {
                    width: 297mm;
                    max-width: 96vw;
                    margin: 14px auto 0 auto;
                    display: flex;
                    justify-content: flex-end;
                    gap: 8px;
                }
                .no-print-bar button {
                    background: #1e293b;
                    color: #ffffff;
                    border: none;
                    padding: 8px 16px;
                    border-radius: 6px;
                    cursor: pointer;
                    font-size: 13px;
                    font-weight: 600;
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                }
                .no-print-bar button:hover { background: #0f172a; }
                .print-sheet {
                    width: 297mm;
                    max-width: 96vw;
                    min-height: 210mm;
                    margin: 14px auto 30px auto;
                    padding: 16mm 14mm;
                    background: #ffffff;
                    box-shadow: 0 4px 20px rgba(0,0,0,0.12);
                    border: 1px solid #cbd5e1;
                    border-radius: 4px;
                }
                .letterhead { text-align: center; margin-bottom: 12px; }
                .title { text-align: center; font-size: 16px; font-weight: bold; text-decoration: underline; margin-bottom: 8px; text-transform: uppercase; }
                .meta-bar { display: flex; justify-content: space-between; margin-bottom: 12px; font-size: 12.5px; }
                table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12px; }
                th, td { border: 1px solid #334155; padding: 6px 8px; text-align: left; }
                th { background: #f1f5f9; font-weight: bold; }
                .text-center { text-align: center; }
                .text-right { text-align: right; }
                .lowest { background: #dcfce7 !important; font-weight: bold; color: #166534; }
                .total-row { font-weight: bold; background: #f8f9fa; }
                .signatures { display: flex; justify-content: space-between; margin-top: 35px; }
                .sig-box { text-align: center; width: 160px; }
                .sig-line { border-top: 1.5px solid #0f172a; margin-top: 35px; padding-top: 5px; font-size: 11px; font-weight: bold; }
                @media print {
                    html, body { background: #ffffff !important; padding: 0 !important; margin: 0 !important; width: 100% !important; }
                    .no-print-bar { display: none !important; }
                    .print-sheet {
                        width: 100% !important;
                        max-width: none !important;
                        min-height: 100% !important;
                        margin: 0 !important;
                        padding: 14mm 12mm !important;
                        box-sizing: border-box !important;
                        border: none !important;
                        box-shadow: none !important;
                    }
                }
            </style>
        </head>
        <body>
            <div class="no-print-bar">
                <button type="button" onclick="window.print()">🖨️ Print Statement</button>
                <button type="button" onclick="window.close()" style="background: #64748b;">✕ Close</button>
            </div>
            <div class="print-sheet">
                <div class="letterhead">
                    <img src="${letterheadSrc}" style="width: 100%; max-height: 110px; object-fit: contain;" alt="Letterhead" />
                </div>
                <div class="title">Comparative Statement of Rates (Appendix A)</div>
                <div class="meta-bar">
                    <div><strong>Purpose:</strong> ${request.title} | ${request.department || 'General'}</div>
                    <div><strong>Evaluation Date:</strong> ${today}</div>
                </div>
                <table>
                    <thead>
                        <tr>
                            <th class="text-center" style="width: 40px;">S.No</th>
                            <th>Item Description & Specifications</th>
                            ${vendorNames.map(v => `<th class="text-right">${v} (${currencySymbol})</th>`).join('')}
                            <th class="text-right" style="width: 140px;">Lowest Quoted Rate (${currencySymbol})</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${comparison.map((item, idx) => `
                            <tr>
                                <td class="text-center">${idx + 1}</td>
                                <td><strong>${item.itemName}</strong>${item.specifications ? `<br/><small style="color: #64748b;">${item.specifications}</small>` : ''}</td>
                                ${vendorNames.map(vName => {
                                    const vData = Object.values(item.vendorPrices).find(vp => vp.vendorName === vName);
                                    const isLowest = vData && item.lowestPrice === vData.unitPrice;
                                    return `<td class="text-right ${isLowest ? 'lowest' : ''}">${vData?.unitPrice != null ? fmtMoney(vData.unitPrice) : '-'}</td>`;
                                }).join('')}
                                <td class="text-right lowest">${item.lowestPrice != null ? fmtMoney(item.lowestPrice) : '-'}</td>
                            </tr>
                        `).join('')}
                        <tr class="total-row">
                            <td colspan="2" class="text-right">Total Quoted Unit Rates:</td>
                            ${vendorNames.map(vName => {
                                const total = comparison.reduce((sum, item) => {
                                    const vData = Object.values(item.vendorPrices).find(vp => vp.vendorName === vName);
                                    return sum + (vData?.unitPrice || 0);
                                }, 0);
                                return `<td class="text-right">${fmtMoney(total)}</td>`;
                            }).join('')}
                            <td class="text-right lowest">${fmtMoney(comparison.reduce((sum, item) => sum + (item.lowestPrice || 0), 0))}</td>
                        </tr>
                    </tbody>
                </table>
                <div class="signatures">
                    ${(committee && committee.length > 0 ? committee : [
                        { role: 'chairperson', user: { firstName: 'Presiding', lastName: 'Officer' } },
                        { role: 'member', user: { firstName: 'Committee', lastName: 'Member 1' } },
                        { role: 'member', user: { firstName: 'Committee', lastName: 'Member 2' } }
                    ]).map((member, idx) => `
                        <div class="sig-box">
                            <div class="sig-line">
                                ${member.role === 'chairperson' ? 'Presiding Officer' : 'Member ' + (idx + 1)}
                            </div>
                            <div style="font-weight: bold; font-size: 11px; margin-top: 3px;">
                                ${member.user?.firstName || ''} ${member.user?.lastName || ''}
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        </body>
        </html>`;

        const printWindow = window.open('', '_blank');
        printWindow.document.write(html);
        printWindow.document.close();
    };

    const currentCommittee = requestDetail?.request?.committee || [];
    const filteredCandidates = staffList.filter(s => {
        if (candidateRoleFilter !== 'all' && s.role !== candidateRoleFilter) return false;
        if (candidateSearch.trim()) {
            const q = candidateSearch.toLowerCase();
            const fullName = `${s.firstName || ''} ${s.lastName || ''}`.toLowerCase();
            const role = (s.role || '').toLowerCase();
            const email = (s.email || '').toLowerCase();
            if (!fullName.includes(q) && !role.includes(q) && !email.includes(q)) return false;
        }
        return true;
    });

    const step1DefaultTemplates = [
        {
            name: 'Smart Classroom & IT Hardware Requisition',
            description: 'Interactive panels, desktop units, webcams, audio setup & networking',
            content: `To: The Principal,
Senior Secondary Residential School for Meritorious Students, Ludhiana.

Subject: Requisition for Procurement of Smart Classroom & Computer Lab Hardware

Respected Sir/Madam,
It is respectfully submitted that for the smooth conduct of smart classes, digital demonstrations, and computer laboratory sessions, the following hardware equipment and peripherals are urgently required for the academic session 2026-27:

1. Interactive Display Systems / Touch Panels
2. High-performance Computing Units with UPS backup
3. High-definition interactive webcams, digital microphones, and allied audio hardware
4. Gigabit network switches, Cat6 structured cabling, and power distribution units

The detailed specifications and estimated costs have been prepared in accordance with institutional norms. Administrative approval and financial sanction may kindly be accorded to initiate the purchase proceedings through the duly constituted committee.

Thanking you.
Yours obediently,
Laboratory / IT Incharge`
        },
        {
            name: 'Science Laboratory Equipment & Glassware',
            description: 'Physics & Chemistry lab apparatus, glassware, chemicals and consumables',
            content: `To: The Principal,
Senior Secondary Residential School for Meritorious Students, Ludhiana.

Subject: Requisition for Procurement of Physics & Chemistry Lab Equipment and Consumables

Respected Sir/Madam,
It is respectfully submitted that practical laboratory experiments for Classes 11 and 12 are scheduled to commence. In order to facilitate curriculum experiments and board examinations, the following scientific instruments and chemical reagents are urgently required:

1. Optical Benches, Galvanometers, and Resistance Boxes
2. Digital Weighing Scales, Burettes, and Borosilicate Glassware
3. Standard Chemical Reagents and Analytical Grade Salts
4. Safety goggles, eyewash stations, and acid-resistant personal protective equipment

Administrative approval and sanction of funds may kindly be granted to proceed with inviting competitive sealed quotations.

Thanking you.
Yours obediently,
Science Department Incharge`
        },
        {
            name: 'Library Infrastructure & Reference Books',
            description: 'Racks, study furniture, accession registers and reference materials',
            content: `To: The Principal,
Senior Secondary Residential School for Meritorious Students, Ludhiana.

Subject: Requisition for Procurement of Library Furniture and Storage Fixtures

Respected Sir/Madam,
It is respectfully submitted that to accommodate newly accessioned books, reference periodicals, and student study desks, additional reading room furniture and secure storage units are required:

1. Dual-sided steel book racks with powder-coated finish
2. Ergonomic wooden reading tables and high-density study chairs
3. Digital barcode inventory scanner and thermal receipt printer

Kindly grant necessary approval to convene the procurement committee and issue call for quotations.

Thanking you.
Yours obediently,
Librarian / Office Superintendent`
        },
        {
            name: 'Sports Goods & Physical Training Equipment',
            description: 'Badminton, basketball, football, volleyball & fitness gear',
            content: `To: The Principal,
Senior Secondary Residential School for Meritorious Students, Ludhiana.

Subject: Requisition for Procurement of Sports Goods and Physical Training Equipment

Respected Sir/Madam,
It is respectfully submitted that for the upcoming inter-school sports tournaments and daily physical education periods for residential students, the following sports goods and tournament kits are required:

1. Standard tournament-grade footballs, volleyballs, and basketballs
2. Badminton racquets, tournament shuttlecocks, and court nets
3. Table tennis tables, paddles, and post sets
4. First-aid emergency kits and physical fitness testing apparatus

Sanction may kindly be accorded to initiate procurement through the committee.

Thanking you.
Yours obediently,
Physical Education Department`
        },
        {
            name: 'Campus Repair & Electrical Infrastructure',
            description: 'LED fixtures, UPS batteries, circuit breakers & electrical wiring',
            content: `To: The Principal,
Senior Secondary Residential School for Meritorious Students, Ludhiana.

Subject: Requisition for Procurement of Electrical Maintenance & Campus Repair Materials

Respected Sir/Madam,
It is respectfully submitted that preventive maintenance and electrical repairs are urgently required across classroom blocks and residential hostels:

1. Energy-efficient commercial LED tube fittings and floodlights
2. Industrial MCBs, copper conduit wiring, and switchboards
3. Replacement deep-cycle inverter batteries for emergency lighting

Administrative and financial sanction is requested for procurement as per committee guidelines.

Thanking you.
Yours obediently,
Campus Maintenance Incharge`
        }
    ];

    const step1Variables = [
        { label: 'Current Date', value: formatDate(proceedingsDate || new Date()), hint: 'Date' },
        { label: 'Letter No.', value: memoVideNo || requestDetail?.request?.memoVideNo || 'MSLDH/2026/PROC/104', hint: 'Letter No.' },
        { label: 'School Name', value: requestDetail?.request?.school?.name || 'Senior Secondary Residential School for Meritorious Students, Ludhiana', hint: 'Institute' },
        { label: 'Department', value: requestDetail?.request?.department || 'Computer Science & IT', hint: 'Requisition Dept' },
        { label: 'Recipient (Principal)', value: 'To: The Principal,\nSenior Secondary Residential School for Meritorious Students, Ludhiana.', hint: 'Recipient' },
        { label: 'Signatures Block', value: '\n\nThanking you.\nYours obediently,\nLaboratory / IT Incharge\n\nApproved & Sanctioned:\nPrincipal', hint: 'Sign-off' }
    ];

    const step4DefaultTemplates = [
        {
            name: 'Standard Institutional Commercial Terms',
            description: 'Per-unit rates, inclusive of GST/freight, 30-day validity, PFMS payment',
            content: `1. Rates must be quoted strictly per unit, all-inclusive of GST, freight, packing, and on-site delivery.
2. The rates quoted shall remain firm and valid for a minimum period of 30 days from the submission deadline.
3. Delivery of all ordered goods must be completed within 10 days of the issuance of the Purchase Order.
4. Comprehensive on-site warranty of minimum 1 year is mandatory with replacement within 48 hours for any manufacturing defects.
5. 100% payment will be disbursed via PFMS / direct bank transfer upon successful physical inspection and stock verification.`
        },
        {
            name: 'Technical Hardware OEM & Warranty Clause',
            description: 'OEM partner authorization, barcode tagging, unboxing inspection, 0.5% delay penalty',
            content: `1. The bidder must provide OEM authorization and genuine manufacturer warranty certificate for all supplied hardware.
2. Each hardware unit must have distinct, legible serial numbers and manufacturer barcodes matching the packing list.
3. Liquidated Damages: A delay in delivery will incur a penalty of 0.5% per week, up to a maximum of 5% of order value.
4. On-site installation, driver setup, and operational demonstration must be provided by the vendor at no extra charge.
5. In case of dead-on-arrival (DOA) units, brand-new replacement must be provided within 3 working days.`
        },
        {
            name: 'Consumables & Laboratory Reagents Clauses',
            description: 'Analytical purity grade, minimum 80% shelf life, zero breakage transit liability',
            content: `1. All chemical reagents must be of Analytical Reagent (AR) or Guaranteed Reagent (GR) purity grade.
2. Glassware must be Class-A borosilicate with standard calibration markings and thermal shock resistance.
3. Transit Risk & Breakage: Any breakage, leakage, or spillage during transit shall be replaced immediately by the vendor at zero institutional cost.
4. Chemical consumables must carry a minimum remaining shelf life of 80% from date of dispatch.`
        },
        {
            name: 'Annual Maintenance & Support Service Terms',
            description: '24h response time, quarterly preventive servicing, critical spare parts',
            content: `1. Comprehensive Annual Maintenance Support for 12 months with a guaranteed response time of under 24 hours.
2. Mandatory quarterly preventive maintenance visits and cleaning by certified technicians.
3. Genuine original spare parts must be provided during all maintenance servicing.`
        }
    ];

    const step4Variables = [
        { label: 'CFQ Letter No.', value: cfqLetterNo || `MSLDH/2026/CFQ/${selectedRequest?.id?.slice(0, 4).toUpperCase() || '001'}`, hint: 'Quotation Ref' },
        { label: 'Submission Due Date', value: formatDate(lastDateToSubmit || new Date()), hint: 'Deadline' },
        { label: 'Delivery Period', value: '10 working days from date of purchase order', hint: 'Timeline' },
        { label: 'Warranty Clause', value: 'Minimum 1-year comprehensive on-site manufacturer warranty', hint: 'Warranty' },
        { label: 'Payment Terms', value: '100% payment after physical verification and successful commissioning', hint: 'Payment' }
    ];

    if (!_hasHydrated || !isAuthenticated) return null;

    return (
        <div className="min-h-screen bg-gray-50">
            <header className="bg-white shadow-sm border-b sticky top-0 z-10">
                <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Link href="/dashboard" className="text-slate-500 hover:text-slate-700">
                            <ArrowLeft className="w-5 h-5" />
                        </Link>
                        <div className="flex items-center gap-2">
                            <ClipboardList className="w-6 h-6 text-indigo-600" />
                            <h1 className="text-xl font-semibold text-slate-900">Procurement Management</h1>
                        </div>
                    </div>
                </div>
            </header>
            <LabInfrastructureTabs activeTab="procurement" />

            <main className="max-w-7xl mx-auto px-4 py-6">
                {/* Tabs */}
                <div className="flex gap-2 mb-6">
                    <button
                        onClick={() => setActiveTab('requests')}
                        className={`btn ${activeTab === 'requests' ? 'btn-primary' : 'btn-secondary'}`}
                    >
                        <FileText className="w-4 h-4" /> Requests ({requests.length})
                    </button>
                    <button
                        onClick={() => setActiveTab('vendors')}
                        className={`btn ${activeTab === 'vendors' ? 'btn-primary' : 'btn-secondary'}`}
                    >
                        <Users className="w-4 h-4" /> Vendors ({vendors.length})
                    </button>
                </div>

                {/* Requests Tab */}
                {activeTab === 'requests' && (
                    <div className="space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-xl shadow-xs border border-slate-100 dark:border-slate-800">
                            <div>
                                <h3 className="font-semibold text-slate-800 dark:text-slate-100">Procurement Requests</h3>
                                <p className="text-xs text-slate-500">Track and manage institution purchase workflows</p>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                                    <button
                                        type="button"
                                        onClick={() => setProcurementViewMode('list')}
                                        title="List (Table) View"
                                        className={`p-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${procurementViewMode === 'list' ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'}`}
                                    >
                                        <List className="w-4 h-4" />
                                        <span className="hidden sm:inline">List</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setProcurementViewMode('grid')}
                                        title="Grid (Cards) View"
                                        className={`p-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${procurementViewMode === 'grid' ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'}`}
                                    >
                                        <LayoutGrid className="w-4 h-4" />
                                        <span className="hidden sm:inline">Grid</span>
                                    </button>
                                </div>
                                <button 
                                    onClick={startNewRequest} 
                                    className={`btn ${isReadOnlyMode ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'btn-primary'}`}
                                    title={isReadOnlyMode ? 'Procurement requests are locked in historical session' : 'New Request'}
                                >
                                    <Plus className="w-4 h-4" /> New Request
                                </button>
                            </div>
                        </div>

                        {loading ? (
                            <div className="text-center py-8 text-slate-500">Loading...</div>
                        ) : requests.length === 0 ? (
                            <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800">
                                <ShoppingCart className="w-12 h-12 mx-auto text-slate-300 mb-3" />
                                <p className="text-slate-500">No procurement requests yet</p>
                                <button onClick={startNewRequest} className="btn btn-primary mt-4">
                                    <Plus className="w-4 h-4" /> Create First Request
                                </button>
                            </div>
                        ) : procurementViewMode === 'list' ? (
                            <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-x-auto">
                                <table className="w-full text-xs text-left">
                                    <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                                        <tr>
                                            <th className="p-3 w-10 text-center">#</th>
                                            <th className="p-3">Request & Purpose</th>
                                            <th className="p-3">Status & Stage</th>
                                            <th className="p-3">Session</th>
                                            <th className="p-3">Items & Qty</th>
                                            <th className="p-3">Quotes</th>
                                            <th className="p-3">Selected Vendor & PO</th>
                                            <th className="p-3 text-right">Net Amount</th>
                                            <th className="p-3">Created By</th>
                                            <th className="p-3 text-center w-16">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {requests.map((req, rIdx) => {
                                            const getCompletedSteps = (r) => {
                                                if (r.status === 'completed') return 12;
                                                let completed = 0;
                                                if (r.purchaseLetterUrl || r.letterContent) completed = Math.max(completed, 1);
                                                if ((r.committee?.length || 0) >= 3) completed = Math.max(completed, 2);
                                                if ((r.items?.length || 0) >= 1) completed = Math.max(completed, 3);
                                                const uniqueVendors = [...new Set((r.quotations || []).map(q => q.vendor?.id || q.vendorId))];
                                                if (uniqueVendors.length >= 3) completed = Math.max(completed, 4);
                                                if ((r.quotations?.length || 0) >= 3 && r.quotations?.some(q => q.quotationNumber)) completed = Math.max(completed, 5);
                                                if (r.items?.[0]?.approvedVendorId) completed = Math.max(completed, 6);
                                                if (r.items?.[0]?.approvedUnitPrice) completed = Math.max(completed, 7);
                                                if (r.proceedingsDate) completed = Math.max(completed, 8);
                                                if (r.poNumber) completed = Math.max(completed, 9);
                                                if (r.billNumber || r.billUrl || r.status === 'received' || r.status === 'paid') completed = Math.max(completed, 10);
                                                if (r.status === 'received' || r.status === 'completed') completed = Math.max(completed, 11);
                                                if (r.currentStep && r.currentStep > 1) {
                                                    completed = Math.max(completed, r.currentStep - 1);
                                                }
                                                return Math.min(completed, 12);
                                            };
                                            const completedSteps = getCompletedSteps(req);
                                            const totalUnits = (req.items || []).reduce((acc, it) => acc + (parseInt(it.quantity) || 1), 0);
                                            const quotesCount = (req.quotations || []).length;
                                            const approvedVendorName = req.items?.[0]?.approvedVendor?.name || vendors.find(v => v.id === req.items?.[0]?.approvedVendorId)?.name;
                                            const hasApprovedNetAmount = Boolean(req.approvedTotal && parseFloat(req.approvedTotal) > 0);
                                            const netAmount = hasApprovedNetAmount ? parseFloat(req.approvedTotal) : null;

                                            return (
                                                <tr key={req.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition">
                                                    <td className="p-3 text-center text-slate-400 font-mono text-[11px]">{rIdx + 1}</td>
                                                    <td className="p-3">
                                                        <div className="font-bold text-slate-900 dark:text-slate-100 text-sm hover:text-indigo-600 cursor-pointer" onClick={() => openRequestDetail(req)}>
                                                            {req.title}
                                                        </div>
                                                        <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">{req.purpose || req.description || req.department || 'No description'}</p>
                                                        {req.memoVideNo && (
                                                            <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-mono">Ref: {req.memoVideNo}</span>
                                                        )}
                                                    </td>
                                                    <td className="p-3">
                                                        <div className="flex flex-col gap-1 items-start">
                                                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${STATUS_COLORS[req.status] || 'bg-slate-100 text-slate-700'}`}>
                                                                {STATUS_LABELS[req.status] || req.status}
                                                            </span>
                                                            <span className="text-[10px] text-slate-500 font-medium">
                                                                Step {completedSteps}/12 ({Math.round((completedSteps / 12) * 100)}%)
                                                            </span>
                                                        </div>
                                                    </td>
                                                    <td className="p-3">
                                                        {req.academicYear ? (
                                                            <span className="inline-flex items-center gap-1 text-primary-700 bg-primary-50 px-2 py-0.5 rounded text-[10px] font-bold border border-primary-200">
                                                                <Calendar className="w-3 h-3" />
                                                                {req.academicYear.yearLabel}
                                                            </span>
                                                        ) : (
                                                            <span className="text-slate-400 text-[11px]">—</span>
                                                        )}
                                                    </td>
                                                    <td className="p-3">
                                                        <span className="font-semibold text-slate-800 dark:text-slate-200">{req.items?.length || 0} items</span>
                                                        <span className="text-slate-500 text-[11px] block">{totalUnits} units total</span>
                                                    </td>
                                                    <td className="p-3">
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 font-semibold text-[11px] border border-purple-200 dark:border-purple-800">
                                                            <Receipt className="w-3 h-3" /> {quotesCount}
                                                        </span>
                                                    </td>
                                                    <td className="p-3">
                                                        {approvedVendorName ? (
                                                            <div>
                                                                <div className="font-semibold text-slate-900 dark:text-slate-100">{approvedVendorName}</div>
                                                                {req.poNumber && <div className="text-[10px] text-slate-500 font-mono">PO: {req.poNumber}</div>}
                                                            </div>
                                                        ) : (
                                                            <span className="text-slate-400 italic text-[11px]">Pending selection</span>
                                                        )}
                                                    </td>
                                                    <td className="p-3 text-right">
                                                        <div className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">
                                                            {netAmount !== null ? fmtMoney(Math.round(netAmount)) : '—'}
                                                        </div>
                                                        {hasApprovedNetAmount ? (
                                                            <div className="text-[10px] text-emerald-600 font-medium">Net Total (Step 7)</div>
                                                        ) : (
                                                            <div className="text-[10px] text-slate-400 italic">Pending Step 7</div>
                                                        )}
                                                    </td>
                                                    <td className="p-3 text-slate-600 dark:text-slate-400 text-[11px]">
                                                        <div>{req.createdBy?.firstName || '-'}</div>
                                                        <div className="text-[10px] text-slate-400">{formatDate(req.createdAt)}</div>
                                                    </td>
                                                    <td className="p-3 text-center">
                                                        <button
                                                            onClick={() => openRequestDetail(req)}
                                                            title="View Workflow & Actions"
                                                            className="p-2 rounded-xl text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 transition"
                                                        >
                                                            <Eye className="w-4 h-4" />
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {requests.map(req => {
                                    const getCompletedSteps = (r) => {
                                        if (r.status === 'completed') return 12;
                                        let completed = 0;
                                        if (r.purchaseLetterUrl || r.letterContent) completed = Math.max(completed, 1);
                                        if ((r.committee?.length || 0) >= 3) completed = Math.max(completed, 2);
                                        if ((r.items?.length || 0) >= 1) completed = Math.max(completed, 3);
                                        const uniqueVendors = [...new Set((r.quotations || []).map(q => q.vendor?.id || q.vendorId))];
                                        if (uniqueVendors.length >= 3) completed = Math.max(completed, 4);
                                        if ((r.quotations?.length || 0) >= 3 && r.quotations?.some(q => q.quotationNumber)) completed = Math.max(completed, 5);
                                        if (r.items?.[0]?.approvedVendorId) completed = Math.max(completed, 6);
                                        if (r.items?.[0]?.approvedUnitPrice) completed = Math.max(completed, 7);
                                        if (r.proceedingsDate) completed = Math.max(completed, 8);
                                        if (r.poNumber) completed = Math.max(completed, 9);
                                        if (r.billNumber || r.billUrl || r.status === 'received' || r.status === 'paid') completed = Math.max(completed, 10);
                                        if (r.status === 'received' || r.status === 'completed') completed = Math.max(completed, 11);
                                        if (r.currentStep && r.currentStep > 1) {
                                            completed = Math.max(completed, r.currentStep - 1);
                                        }
                                        return Math.min(completed, 12);
                                    };
                                    const completedSteps = getCompletedSteps(req);
                                    const progressPercent = Math.round((completedSteps / 12) * 100);

                                    return (
                                        <div key={req.id} className="bg-white dark:bg-slate-900 rounded-xl shadow-sm p-4 hover:shadow-md transition-shadow border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
                                            <div>
                                                <div className="flex items-start justify-between mb-3 gap-2">
                                                    <div className="flex-1">
                                                        <div className="flex items-center gap-2 mb-1">
                                                            <h3 className="font-semibold text-base text-slate-900 dark:text-slate-100">{req.title}</h3>
                                                            {req.academicYear && (
                                                                <span className="flex items-center gap-1 text-primary-700 bg-primary-50 px-2 py-0.5 rounded text-[10px] font-bold border border-primary-200">
                                                                    <Calendar className="w-3 h-3" />
                                                                    {req.academicYear.yearLabel}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="text-xs text-slate-500 line-clamp-1">{req.purpose || req.description || 'No description'}</p>
                                                    </div>
                                                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${STATUS_COLORS[req.status] || 'bg-slate-100 text-slate-700'}`}>
                                                        {STATUS_LABELS[req.status] || req.status}
                                                    </span>
                                                </div>

                                                {/* Progress Bar */}
                                                <div className="mb-3">
                                                    <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                                                        <span>Step {completedSteps}/12 completed</span>
                                                        <span className="font-semibold">{progressPercent}%</span>
                                                    </div>
                                                    <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                                        <div
                                                            className={`h-full transition-all ${progressPercent === 100 ? 'bg-green-500' : progressPercent >= 50 ? 'bg-blue-500' : 'bg-amber-500'}`}
                                                            style={{ width: `${progressPercent}%` }}
                                                        />
                                                    </div>
                                                </div>

                                                {/* Stats Row */}
                                                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400 mb-2.5">
                                                    <span className="flex items-center gap-1">
                                                        <Package className="w-3 h-3" /> {req.items?.length || 0} items
                                                    </span>
                                                    <span className="flex items-center gap-1">
                                                        <Receipt className="w-3 h-3" /> {req.quotations?.length || 0} quotes
                                                    </span>
                                                    <span className="flex items-center gap-1">
                                                        <Users className="w-3 h-3" /> {req.createdBy?.firstName}
                                                    </span>
                                                </div>

                                                {/* Net Amount Badge */}
                                                <div className="flex items-center justify-between text-xs py-1.5 px-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-lg mb-3">
                                                    <span className="text-slate-500 font-medium">Net Amount:</span>
                                                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                                                        {req.approvedTotal && parseFloat(req.approvedTotal) > 0 ? (
                                                            fmtMoney(Math.round(parseFloat(req.approvedTotal)))
                                                        ) : (
                                                            <span className="text-slate-400 font-normal italic">Pending Step 7</span>
                                                        )}
                                                    </span>
                                                </div>
                                            </div>

                                            <div>
                                                {/* Dates */}
                                                <div className="flex items-center justify-between text-[10px] text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2">
                                                    <span>Created: {formatDate(req.createdAt)}</span>
                                                    <span>Updated: {formatDate(req.updatedAt)}</span>
                                                </div>

                                                {/* View Button */}
                                                <button
                                                    onClick={() => openRequestDetail(req)}
                                                    className="btn btn-primary text-xs w-full mt-3 flex items-center justify-center gap-1.5"
                                                >
                                                    <Eye className="w-3.5 h-3.5" /> View Workflow (Step {completedSteps}/12) →
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* Vendors Tab */}
                {activeTab === 'vendors' && (() => {
                    const vendorsWithCosts = (vendors || []).map(vendor => {
                        let cost = parseFloat(vendor?.totalCost || 0) || 0;
                        if (cost === 0 && requests?.length > 0) {
                            requests.forEach(r => {
                                (r.items || []).forEach(item => {
                                    if (item?.approvedVendorId === vendor?.id) {
                                        const price = parseFloat(item?.approvedUnitPrice || 0) || 0;
                                        const qty = parseInt(item?.quantity || 1) || 1;
                                        cost += (price * qty);
                                    }
                                });
                            });
                        }
                        return {
                            ...vendor,
                            computedCost: isNaN(cost) ? 0 : cost
                        };
                    });
                    const grandTotalCost = vendorsWithCosts.reduce((sum, v) => sum + (v.computedCost || 0), 0);
                    const safeGrandTotal = isNaN(grandTotalCost) ? 0 : grandTotalCost;

                    return (
                        <div className="space-y-4">
                            {/* Vendor action bar */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-xl shadow-xs border border-slate-100">
                                <div>
                                    <h3 className="font-semibold text-slate-800">Vendors & Suppliers</h3>
                                    <p className="text-xs text-slate-500">Manage suppliers, rate contracts, and procurement costs</p>
                                </div>
                                <button
                                    onClick={() => {
                                        setEditingVendor(null);
                                        setVendorForm({ name: '', contactPerson: '', email: '', phone: '', address: '', gstin: '', isLocal: false });
                                        setShowVendorModal(true);
                                    }}
                                    className="btn btn-primary"
                                >
                                    <Building className="w-4 h-4" /> Add Vendor
                                </button>
                            </div>

                            {/* Financial Summary KPI Cards */}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-2">
                                <div className="bg-gradient-to-br from-indigo-600 to-indigo-800 text-white p-5 rounded-xl shadow-sm">
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-xs uppercase tracking-wider font-semibold text-indigo-100">Grand Total Procurement Cost</span>
                                        <Receipt className="w-5 h-5 text-indigo-200" />
                                    </div>
                                    <div className="text-2xl font-bold tracking-tight">
                                        {fmtMoney(safeGrandTotal, 2)}
                                    </div>
                                    <p className="text-xs text-indigo-200 mt-1">Total financial cost across all registered vendors</p>
                                </div>
                                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-xs uppercase tracking-wider font-semibold text-slate-500">Registered Vendors</span>
                                        <Users className="w-5 h-5 text-blue-500" />
                                    </div>
                                    <div className="text-2xl font-bold text-slate-800">{vendors?.length || 0}</div>
                                    <p className="text-xs text-slate-400 mt-1">Active vendors in supplier directory</p>
                                </div>
                                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-xs uppercase tracking-wider font-semibold text-slate-500">Average Spend / Vendor</span>
                                        <CreditCard className="w-5 h-5 text-emerald-500" />
                                    </div>
                                    <div className="text-2xl font-bold text-slate-800">
                                        {fmtMoney(vendors?.length > 0 ? safeGrandTotal / vendors.length : 0, 2)}
                                    </div>
                                    <p className="text-xs text-slate-400 mt-1">Average procurement spend per supplier</p>
                                </div>
                            </div>

                            {/* Vendors Grid */}
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {vendorsWithCosts.length === 0 ? (
                                    <div className="col-span-full text-center py-12 bg-white rounded-xl shadow-sm">
                                        <Building className="w-12 h-12 mx-auto text-slate-300 mb-3" />
                                        <p className="text-slate-500">No vendors added yet</p>
                                        <button
                                            onClick={() => {
                                                setEditingVendor(null);
                                                setVendorForm({ name: '', contactPerson: '', email: '', phone: '', address: '', gstin: '', isLocal: false });
                                                setShowVendorModal(true);
                                            }}
                                            className="btn btn-primary mt-3"
                                        >
                                            <Building className="w-4 h-4" /> Add First Vendor
                                        </button>
                                    </div>
                                ) : (
                                    vendorsWithCosts.map(vendor => (
                                        <div key={vendor.id} className="bg-white rounded-xl shadow-sm p-4 border border-slate-100 hover:shadow-md transition">
                                            <div className="flex items-start justify-between">
                                                <div>
                                                    <h3 className="font-semibold text-slate-900">{vendor.name || 'Unnamed Vendor'}</h3>
                                                    {vendor.isLocal && (
                                                        <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                            Local Vendor
                                                        </span>
                                                    )}
                                                </div>
                                                <button
                                                    onClick={() => {
                                                        setEditingVendor(vendor);
                                                        setVendorForm({
                                                            name: vendor.name || '',
                                                            contactPerson: vendor.contactPerson || '',
                                                            email: vendor.email || '',
                                                            phone: vendor.phone || '',
                                                            address: vendor.address || '',
                                                            gstin: vendor.gstin || '',
                                                            isLocal: Boolean(vendor.isLocal)
                                                        });
                                                        setShowVendorModal(true);
                                                    }}
                                                    className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
                                                    title="Edit Vendor"
                                                >
                                                    <Edit2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                            <div className="mt-2 space-y-1 text-sm text-slate-500">
                                                {vendor.contactPerson && <p className="flex items-center gap-1.5 text-xs"><span className="text-slate-400">Contact:</span> {vendor.contactPerson}</p>}
                                                {vendor.email && <p className="text-xs truncate">{vendor.email}</p>}
                                                {vendor.phone && <p className="text-xs">{vendor.phone}</p>}
                                                {vendor.gstin && <p className="text-[11px] text-slate-400 font-mono">GSTIN: {vendor.gstin}</p>}
                                            </div>
                                            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
                                                <span className="text-xs text-slate-500 font-medium">Financial Cost:</span>
                                                <span className="text-sm font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-100">
                                                    {fmtMoney(vendor.computedCost || 0, 2)}
                                                </span>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    );
                })()}
            </main>

            {/* Create Request Modal */}
            {showCreateModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                        <div className="p-6 border-b flex items-center justify-between">
                            <h2 className="text-lg font-semibold">New Procurement Request</h2>
                            <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-600">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <form onSubmit={handleCreateRequest} className="p-6 space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="col-span-2">
                                    <label className="label">Title *</label>
                                    <input
                                        type="text"
                                        value={requestForm.title}
                                        onChange={(e) => setRequestForm({ ...requestForm, title: e.target.value })}
                                        className="input"
                                        required
                                        placeholder="e.g., Computer Lab Hardware Upgrade"
                                    />
                                </div>
                                <div className="col-span-2">
                                    <label className="label">Purpose</label>
                                    <textarea
                                        value={requestForm.purpose}
                                        onChange={(e) => setRequestForm({ ...requestForm, purpose: e.target.value })}
                                        className="input"
                                        rows={2}
                                        placeholder="Reason for procurement..."
                                    />
                                </div>
                                <div>
                                    <label className="label">Department</label>
                                    <input
                                        type="text"
                                        value={requestForm.department}
                                        onChange={(e) => setRequestForm({ ...requestForm, department: e.target.value })}
                                        className="input"
                                        placeholder="e.g., Computer Science"
                                    />
                                </div>
                                <div>
                                    <label className="label">Budget Code</label>
                                    <input
                                        type="text"
                                        value={requestForm.budgetCode}
                                        onChange={(e) => setRequestForm({ ...requestForm, budgetCode: e.target.value })}
                                        className="input"
                                        placeholder="e.g., IT-2024-001"
                                    />
                                </div>
                            </div>

                            {/* Items */}
                            <div>
                                <label className="label">Items to Procure</label>
                                <div className="space-y-3">
                                    {requestForm.items.map((item, idx) => (
                                        <div key={idx} className="p-3 bg-slate-50 rounded-lg">
                                            <div className="grid grid-cols-12 gap-2">
                                                <div className="col-span-5">
                                                    <input
                                                        type="text"
                                                        value={item.itemName}
                                                        onChange={(e) => updateItem(idx, 'itemName', e.target.value)}
                                                        className="input text-sm"
                                                        placeholder="Item name *"
                                                        required
                                                    />
                                                </div>
                                                <div className="col-span-3">
                                                    <input
                                                        type="text"
                                                        value={item.specifications}
                                                        onChange={(e) => updateItem(idx, 'specifications', e.target.value)}
                                                        className="input text-sm"
                                                        placeholder="Specs"
                                                    />
                                                </div>
                                                <div className="col-span-2">
                                                    <input
                                                        type="number"
                                                        value={item.quantity}
                                                        onChange={(e) => updateItem(idx, 'quantity', parseInt(e.target.value) || 1)}
                                                        className="input text-sm"
                                                        min="1"
                                                        placeholder="Qty"
                                                    />
                                                </div>
                                                <div className="col-span-2 flex items-center gap-1">
                                                    <input
                                                        type="number"
                                                        value={item.estimatedUnitPrice}
                                                        onChange={(e) => updateItem(idx, 'estimatedUnitPrice', e.target.value)}
                                                        className="input text-sm"
                                                        placeholder={`Est. ${currencySymbol}`}
                                                    />
                                                    {requestForm.items.length > 1 && (
                                                        <button type="button" onClick={() => removeItem(idx)} className="text-red-500">
                                                            <X className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <button type="button" onClick={addItemRow} className="btn btn-secondary mt-2 text-sm">
                                    <Plus className="w-4 h-4" /> Add Item
                                </button>
                            </div>

                            <div className="flex justify-end gap-2 pt-4">
                                <button type="button" onClick={() => setShowCreateModal(false)} className="btn btn-secondary">
                                    Cancel
                                </button>
                                <button type="submit" className="btn btn-primary">
                                    Create Request
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Vendor Modal */}
            {showVendorModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-xl max-w-md w-full">
                        <div className="p-6 border-b flex items-center justify-between">
                            <h2 className="text-lg font-semibold">{editingVendor ? 'Edit Vendor' : 'Add Vendor'}</h2>
                            <button onClick={() => { setShowVendorModal(false); setEditingVendor(null); }} className="text-slate-400 hover:text-slate-600">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <form onSubmit={handleCreateVendor} className="p-6 space-y-4">
                            <div>
                                <label className="label">Vendor Name *</label>
                                <input
                                    type="text"
                                    value={vendorForm?.name || ''}
                                    onChange={(e) => setVendorForm(prev => ({ ...prev, name: e.target.value }))}
                                    className="input"
                                    placeholder="e.g. Acme Tech Solutions"
                                    required
                                />
                            </div>
                            <div>
                                <label className="label">Contact Person</label>
                                <input
                                    type="text"
                                    value={vendorForm?.contactPerson || ''}
                                    onChange={(e) => setVendorForm(prev => ({ ...prev, contactPerson: e.target.value }))}
                                    className="input"
                                    placeholder="e.g. Ramesh Kumar"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="label">Email</label>
                                    <input
                                        type="email"
                                        value={vendorForm?.email || ''}
                                        onChange={(e) => setVendorForm(prev => ({ ...prev, email: e.target.value }))}
                                        className="input"
                                        placeholder="vendor@example.com"
                                    />
                                </div>
                                <div>
                                    <label className="label">Phone</label>
                                    <input
                                        type="text"
                                        value={vendorForm?.phone || ''}
                                        onChange={(e) => setVendorForm(prev => ({ ...prev, phone: e.target.value }))}
                                        className="input"
                                        placeholder="9876543210"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="label">GSTIN</label>
                                <input
                                    type="text"
                                    value={vendorForm?.gstin || ''}
                                    onChange={(e) => setVendorForm(prev => ({ ...prev, gstin: e.target.value.toUpperCase() }))}
                                    className="input uppercase"
                                    placeholder="22AAAAA0000A1Z5"
                                />
                            </div>
                            <div>
                                <label className="label">Address</label>
                                <textarea
                                    value={vendorForm?.address || ''}
                                    onChange={(e) => setVendorForm(prev => ({ ...prev, address: e.target.value }))}
                                    className="input min-h-[80px]"
                                    placeholder="Full address of vendor"
                                />
                            </div>
                            <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                                <input
                                    type="checkbox"
                                    id="isLocal"
                                    checked={Boolean(vendorForm?.isLocal)}
                                    onChange={(e) => setVendorForm(prev => ({ ...prev, isLocal: e.target.checked }))}
                                    className="w-5 h-5 accent-amber-600 cursor-pointer"
                                />
                                <label htmlFor="isLocal" className="text-amber-800 font-medium cursor-pointer">
                                    Local Vendor (Required for quotation compliance)
                                </label>
                            </div>
                            <div className="flex justify-end gap-2 pt-4">
                                <button type="button" onClick={() => { setShowVendorModal(false); setEditingVendor(null); }} className="btn btn-secondary">Cancel</button>
                                <button type="submit" className="btn btn-primary">{editingVendor ? 'Update' : 'Create'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Request Detail Modal with Comparison */}
            {(selectedRequest && requestDetail) || isCreatingNew ? (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto border border-slate-200 dark:border-slate-800">
                        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white dark:bg-slate-900 z-20">
                            <div>
                                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                                    {isCreatingNew ? 'New Procurement Request' : requestDetail?.request?.title}
                                </h2>
                            </div>
                            <div className="flex items-center gap-2">
                                <button onClick={() => { setSelectedRequest(null); setIsCreatingNew(false); setWorkflowStep(1); }} className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                        </div>

                        {/* Real-time saving progress bar */}
                        {saveProgress.active && (
                            <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 overflow-hidden sticky top-[69px] z-20">
                                <div
                                    className="bg-indigo-600 h-full transition-all duration-300 ease-out"
                                    style={{ width: `${saveProgress.percent}%` }}
                                />
                            </div>
                        )}

                        <div className="p-6">
                            {!isCreatingNew && requestDetail?.request?.purpose && (
                                <p className="text-slate-600 dark:text-slate-400 text-sm mb-4 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                                    {requestDetail.request.purpose}
                                </p>
                            )}

                            {/* Workflow Steps Tabs */}
                            <div className="mb-6">
                                <div className="flex flex-wrap border-b border-slate-200 dark:border-slate-800 gap-1">
                                    {[
                                        { step: 0, label: 'Request Info', icon: ClipboardList, showOnlyNew: true },
                                        { step: 1, label: 'Letter', icon: FileText },
                                        { step: 2, label: 'Committee', icon: Users },
                                        { step: 3, label: 'Items & Specs', icon: Package },
                                        { step: 4, label: 'Call Quotations', icon: Building },
                                        { step: 5, label: 'Quotations', icon: Receipt },
                                        { step: 6, label: 'Comparative', icon: Calculator },
                                        { step: 7, label: 'Net Amount', icon: TrendingUp },
                                        { step: 8, label: 'Proceedings', icon: FileText },
                                        { step: 9, label: 'PO', icon: ClipboardList },
                                        { step: 10, label: 'Bill & Payment', icon: CreditCard },
                                        { step: 11, label: 'Item Verification', icon: CheckCircle2 },
                                        { step: 12, label: 'Installation & Storage', icon: Wrench },
                                        { step: 13, label: 'Classroom Issuance', icon: Building2 },
                                        { step: 14, label: 'Process Docket', icon: Eye }
                                    ].filter(t => !t.showOnlyNew || isCreatingNew).map(({ step, label, icon: Icon }) => {
                                        const maxAccessible = isCreatingNew ? 0 : getHighestAccessibleStep();
                                        const isAccessible = isCreatingNew ? step === 0 : step <= maxAccessible;
                                        const isComplete = isCreatingNew ? false : (step < maxAccessible || (step === maxAccessible && isStepComplete(step)));
                                        return (
                                            <button
                                                key={step}
                                                onClick={() => isAccessible && setWorkflowStep(step)}
                                                disabled={!isAccessible}
                                                className={`flex items-center gap-1.5 px-3 py-2 border-b-2 font-medium transition-all text-xs rounded-t-lg ${workflowStep === step
                                                    ? 'border-indigo-600 text-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 dark:text-indigo-400'
                                                    : isComplete
                                                        ? 'border-emerald-500 text-emerald-600 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20'
                                                        : isAccessible
                                                            ? 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 hover:bg-slate-100/50'
                                                            : 'border-transparent text-slate-300 dark:text-slate-600 cursor-not-allowed'
                                                    }`}
                                            >
                                                {isComplete && step !== workflowStep ? (
                                                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                                                ) : (
                                                    <Icon className="w-3.5 h-3.5" />
                                                )}
                                                <span>{isCreatingNew && step === 0 ? '' : `${step}. `}{label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Step 0: Request Info (Create New) */}
                            {workflowStep === 0 && isCreatingNew && (
                                <div className="mb-6 p-4 bg-gradient-to-r from-indigo-50 to-purple-50 rounded-lg border border-indigo-200">
                                    <h3 className="font-semibold mb-3 flex items-center gap-2 text-indigo-800">
                                        <ClipboardList className="w-5 h-5" /> Create New Procurement Request
                                    </h3>
                                    <p className="text-slate-600 text-sm mb-4">Enter the basic information for your procurement request.</p>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                                        <div className="md:col-span-2">
                                            <label className="label">Title *</label>
                                            <input
                                                type="text"
                                                value={requestForm.title}
                                                onChange={e => setRequestForm({ ...requestForm, title: e.target.value })}
                                                className="input"
                                                placeholder="e.g., Computer Lab Hardware Upgrade"
                                            />
                                        </div>
                                        <div className="md:col-span-2">
                                            <label className="label">Purpose / Description</label>
                                            <textarea
                                                value={requestForm.purpose}
                                                onChange={e => setRequestForm({ ...requestForm, purpose: e.target.value })}
                                                className="input min-h-[80px]"
                                                placeholder="Reason for procurement..."
                                            />
                                        </div>
                                        <div>
                                            <label className="label">Department</label>
                                            <input
                                                type="text"
                                                value={requestForm.department}
                                                onChange={e => setRequestForm({ ...requestForm, department: e.target.value })}
                                                className="input"
                                                placeholder="e.g., Computer Science"
                                            />
                                        </div>
                                        <div>
                                            <label className="label">Budget Code</label>
                                            <input
                                                type="text"
                                                value={requestForm.budgetCode}
                                                onChange={e => setRequestForm({ ...requestForm, budgetCode: e.target.value })}
                                                className="input"
                                                placeholder="e.g., IT-2024-001"
                                            />
                                        </div>
                                    </div>

                                    <div className="flex gap-2">
                                        <button
                                            onClick={() => { setIsCreatingNew(false); setSelectedRequest(null); }}
                                            className="btn btn-secondary"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            onClick={handleCreateRequest}
                                            disabled={!requestForm.title.trim()}
                                            className="btn btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            Create & Continue →
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Step 1: Requirement Letter */}
                            {workflowStep === 1 && (
                                <div className="mb-6 p-5 bg-blue-50/70 dark:bg-blue-950/20 rounded-2xl border border-blue-200 dark:border-blue-800">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 pb-3 border-b border-blue-200 dark:border-blue-800">
                                        <div>
                                            <h3 className="font-bold text-sm flex items-center gap-2 text-blue-900 dark:text-blue-300">
                                                <FileText className="w-5 h-5 text-blue-600" /> Step 1: Requirement Letter
                                            </h3>
                                            <p className="text-slate-600 dark:text-slate-400 text-xs mt-0.5">
                                                Select how you wish to attach the official requirement / sanction letter for this procurement.
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={handlePrintRequirementLetter}
                                                title="Print Official Requirement Letter"
                                                className="p-2.5 rounded-xl border border-blue-200 dark:border-blue-700 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 text-blue-700 dark:text-blue-300 transition shadow-xs flex items-center gap-1.5 text-xs font-semibold"
                                            >
                                                <Printer className="w-4 h-4" /> Print / Preview
                                            </button>
                                        </div>
                                    </div>

                                    {/* 3-Option Mode Switcher */}
                                    <div className="flex flex-wrap items-center gap-2 mb-4 p-1.5 bg-white dark:bg-slate-900 rounded-xl border border-blue-200 dark:border-blue-900/60 shadow-2xs">
                                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400 px-2 uppercase tracking-wider text-[10px]">Source:</span>
                                        <button
                                            type="button"
                                            onClick={() => setLetterSourceMode('upload')}
                                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${letterSourceMode === 'upload' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                                        >
                                            <Upload className="w-3.5 h-3.5" /> Upload File (PDF/Word)
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setLetterSourceMode('cloud')}
                                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${letterSourceMode === 'cloud' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                                        >
                                            <Cloud className="w-3.5 h-3.5" /> Cloud Vault Stored Doc
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setLetterSourceMode('editor')}
                                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${letterSourceMode === 'editor' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                                        >
                                            <Pencil className="w-3.5 h-3.5" /> Inline Editor & Live Letterhead
                                        </button>
                                    </div>

                                    {/* Memo Vide No Field (Unified across all modes) */}
                                    <div className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 mb-4 shadow-xs">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">Letter No. *</label>
                                                <input
                                                    type="text"
                                                    className="input text-xs w-full"
                                                    placeholder="e.g., MSLDH/2026/PROC/104"
                                                    value={memoVideNo || requestDetail?.request?.memoVideNo || ''}
                                                    onChange={e => setMemoVideNo(e.target.value)}
                                                />
                                                <p className="text-[10px] text-slate-400 mt-0.5">Appears in Proceedings of Committee and official purchase letters.</p>
                                            </div>
                                            <div>
                                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">Letter Date</label>
                                                <input
                                                    type="date"
                                                    className="input text-xs w-full"
                                                    value={proceedingsDate}
                                                    onChange={e => setProceedingsDate(e.target.value)}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* MODE 1: Upload Local File */}
                                    {letterSourceMode === 'upload' && (
                                        <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs">
                                            <div>
                                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                                                    Upload Requirement Letter / Sanction Document (PDF, Word, Images)
                                                </label>
                                                <input
                                                    type="file"
                                                    accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                                                    className="input text-xs w-full"
                                                    onChange={e => {
                                                        const file = e.target.files[0];
                                                        if (file) {
                                                            setLetterUpload(file);
                                                            setCloudSelectedDoc(null);
                                                            toast.success(`Selected file: ${file.name}`);
                                                        }
                                                    }}
                                                />
                                            </div>

                                            {(letterUpload || requestDetail?.request?.purchaseLetterUrl) && (
                                                <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <FileText className="w-5 h-5 text-emerald-600 shrink-0" />
                                                        <span className="font-semibold text-xs text-emerald-900 dark:text-emerald-200 truncate">
                                                            {letterUpload?.name || requestDetail?.request?.purchaseLetterName || 'Requirement Letter Document'}
                                                        </span>
                                                    </div>
                                                    {requestDetail?.request?.purchaseLetterUrl && (
                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                            <a
                                                                href={requestDetail.request.purchaseLetterUrl}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="btn btn-secondary text-xs py-1 px-2.5 flex items-center gap-1"
                                                            >
                                                                <Eye className="w-3.5 h-3.5" /> View
                                                            </a>
                                                            <a
                                                                href={requestDetail.request.purchaseLetterUrl}
                                                                download
                                                                className="btn btn-secondary text-xs py-1 px-2.5 flex items-center gap-1"
                                                            >
                                                                <Download className="w-3.5 h-3.5" /> Download
                                                            </a>
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            {requestDetail?.request?.purchaseLetterUrl && requestDetail.request.purchaseLetterUrl.endsWith('.pdf') && (
                                                <div className="w-full h-80 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100">
                                                    <iframe
                                                        src={requestDetail.request.purchaseLetterUrl}
                                                        title="Uploaded Letter Preview"
                                                        className="w-full h-full"
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* MODE 2: Cloud Vault Document Picker */}
                                    {letterSourceMode === 'cloud' && (
                                        <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs">
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                <div>
                                                    <h4 className="font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300">
                                                        Select Stored PDF / Word Document from Cloud Vault
                                                    </h4>
                                                    <p className="text-slate-500 text-xs">
                                                        Pick an existing requirement or sanction letter stored in Office Media Files or My Documents.
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setShowCloudPicker(true)}
                                                    className="btn bg-blue-600 hover:bg-blue-700 text-white text-xs py-2 px-3 flex items-center gap-1.5 shadow-xs shrink-0"
                                                >
                                                    <Cloud className="w-4 h-4" /> Browse Cloud Vault
                                                </button>
                                            </div>

                                            {cloudSelectedDoc ? (
                                                <div className="space-y-3">
                                                    <div className="p-3 bg-blue-50 dark:bg-blue-950/40 rounded-xl border border-blue-200 dark:border-blue-800 flex items-center justify-between">
                                                        <div className="flex items-center gap-2.5 min-w-0">
                                                            <div className="p-2 bg-blue-600 text-white rounded-lg">
                                                                <FileText className="w-4 h-4" />
                                                            </div>
                                                            <div className="min-w-0">
                                                                <div className="font-bold text-xs text-blue-900 dark:text-blue-200 truncate">
                                                                    {cloudSelectedDoc.name}
                                                                </div>
                                                                <span className="text-[10px] text-blue-600 dark:text-blue-400">Linked from Cloud Repository</span>
                                                            </div>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => setShowCloudPicker(true)}
                                                            className="text-xs text-blue-600 hover:underline font-semibold"
                                                        >
                                                            Change
                                                        </button>
                                                    </div>

                                                    {cloudSelectedDoc.url && (
                                                        <div className="w-full h-80 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100">
                                                            <iframe
                                                                src={cloudSelectedDoc.url}
                                                                title="Cloud Document Preview"
                                                                className="w-full h-full"
                                                            />
                                                        </div>
                                                    )}
                                                </div>
                                            ) : (
                                                <div
                                                    onClick={() => setShowCloudPicker(true)}
                                                    className="p-8 border-2 border-dashed border-blue-300 dark:border-blue-800 rounded-xl text-center hover:bg-blue-50/50 dark:hover:bg-blue-950/20 cursor-pointer transition"
                                                >
                                                    <Cloud className="w-8 h-8 mx-auto text-blue-500 mb-2" />
                                                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Click to Open Cloud Vault Document Selector</p>
                                                    <p className="text-[11px] text-slate-400 mt-0.5">Select any stored PDF, Word document, or requisition letter from Office Media Files</p>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* MODE 3: Inline Editor & Live Letterhead Preview */}
                                    {letterSourceMode === 'editor' && (
                                        <div className="space-y-4">
                                            <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
                                                <div className="flex items-center justify-between">
                                                    <div>
                                                        <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                                                            Requirement Letter Body (Letterhead Formatted)
                                                        </label>
                                                        <span className="text-[11px] text-slate-400">
                                                            Draft in-line using text tools, load institutional templates, or insert dynamic variables.
                                                        </span>
                                                    </div>
                                                    {letterContent && (
                                                        <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                                                            <Check className="w-3.5 h-3.5" /> Letter Drafted
                                                        </span>
                                                    )}
                                                </div>

                                                <InlineRichWordEditor
                                                    value={letterContent}
                                                    onChange={setLetterContent}
                                                    storageKey="requirement_letter"
                                                    defaultTemplates={step1DefaultTemplates}
                                                    variables={step1Variables}
                                                    documentTitle={`Requisition Letter - ${memoVideNo || 'Official Letter'}`}
                                                    placeholder="Enter formal requisition letter body (supports full alignments, headings, bullet points, tables, and colors)..."
                                                    minHeight="220px"
                                                />
                                            </div>

                                            {/* Live A4 Letterhead Preview Card */}
                                            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
                                                <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider mb-3">Live A4 Letterhead Preview:</div>
                                                <div className="max-w-2xl mx-auto bg-white p-6 rounded-lg border border-slate-300 shadow-xs text-slate-900 text-xs">
                                                    {/* Letterhead */}
                                                    <div className="text-center pb-3 border-b-2 border-indigo-900 mb-4">
                                                        <img
                                                            src={requestDetail?.request?.school?.letterheadUrl || '/letterhead.png'}
                                                            alt="Letterhead"
                                                            className="w-full max-h-24 object-contain mx-auto"
                                                        />
                                                    </div>

                                                    {/* Ref & Date */}
                                                    <div className="flex justify-between items-center mb-4 text-[11px] font-semibold text-slate-700">
                                                        <div>Letter No: <span className="font-mono text-indigo-700">{memoVideNo || requestDetail?.request?.memoVideNo || 'MSLDH/2026/PROC/___'}</span></div>
                                                        <div>Date: <span>{formatDate(proceedingsDate || new Date())}</span></div>
                                                    </div>

                                                    {/* Letter Content Preview (WYSIWYG HTML) */}
                                                    <div className="text-xs leading-relaxed text-slate-800 min-h-[120px]
                                                        [&_table]:w-full [&_table]:border-collapse [&_table]:my-2 [&_table]:border [&_table]:border-slate-300
                                                        [&_th]:border [&_th]:border-slate-300 [&_th]:p-1.5 [&_th]:bg-slate-50 [&_th]:font-bold [&_th]:text-left
                                                        [&_td]:border [&_td]:border-slate-300 [&_td]:p-1.5
                                                        [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-2
                                                        [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-2
                                                        [&_p]:my-1.5">
                                                        {letterContent ? (
                                                            <div dangerouslySetInnerHTML={{ __html: letterContent }} />
                                                        ) : (
                                                            <span className="text-slate-400 italic">
                                                                Type letter content above to preview it formatted live onto the school letterhead.
                                                            </span>
                                                        )}
                                                    </div>

                                                    {/* Signatures */}
                                                    <div className="flex justify-between items-end mt-8 pt-4 border-t border-slate-200">
                                                        <div className="text-center">
                                                            <div className="font-bold">Requisition Authority</div>
                                                            <div className="text-[10px] text-slate-500">Lab / IT Incharge</div>
                                                        </div>
                                                        <div className="text-center">
                                                            <div className="font-bold text-emerald-800">Approved</div>
                                                            <div className="text-[10px] text-slate-500">Principal</div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Step 1 Actions */}
                                    <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800 mt-6">
                                        <button
                                            type="button"
                                            onClick={() => saveStepData(1)}
                                            disabled={!isStepComplete(1)}
                                            title="Save Letter"
                                            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <Save className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveAndNext(1)}
                                            disabled={!isStepComplete(1)}
                                            title="Save & Next"
                                            className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <ChevronRight className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Step 2: Committee Formation */}
                            {workflowStep === 2 && (
                                <div className="mb-6 p-5 bg-gradient-to-br from-amber-50/70 to-orange-50/40 dark:from-amber-950/20 dark:to-slate-900 rounded-2xl border border-amber-200 dark:border-amber-900/60 shadow-xs">
                                    {/* Header & Quorum Badge */}
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-4 border-b border-amber-200/80 dark:border-amber-800/80">
                                        <div>
                                            <h3 className="font-bold text-base flex items-center gap-2 text-amber-950 dark:text-amber-200">
                                                <Users className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                                                <span>Step 2: Procurement Committee ({currentCommittee.length}/5)</span>
                                            </h3>
                                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                                                Appoint 3 to 5 verified staff members to supervise quotation comparison and physical hardware verification.
                                            </p>
                                        </div>
                                        <div className="shrink-0">
                                            {currentCommittee.length < 3 ? (
                                                <div className="px-3 py-1.5 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 flex items-center gap-1.5 shadow-2xs">
                                                    <AlertCircle className="w-4 h-4 text-amber-600" />
                                                    <span>Quorum Pending: Need {3 - currentCommittee.length} more member{3 - currentCommittee.length === 1 ? '' : 's'}</span>
                                                </div>
                                            ) : (
                                                <div className="px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 flex items-center gap-1.5 shadow-2xs">
                                                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                                    <span>Quorum Met ({currentCommittee.length} Members Appointed)</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Active Committee Roster */}
                                    <div className="mb-6">
                                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-2.5 flex items-center gap-2">
                                            <span>Active Committee Roster</span>
                                            <span className="px-2 py-0.5 rounded-full bg-amber-200 dark:bg-amber-800/80 text-amber-900 dark:text-amber-100 font-bold text-[11px]">
                                                {currentCommittee.length} / 5
                                            </span>
                                        </div>

                                        {currentCommittee.length > 0 ? (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                                                {currentCommittee.map(member => (
                                                    <div
                                                        key={member.id}
                                                        className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-amber-200 dark:border-amber-800/60 shadow-xs flex items-center justify-between gap-2 transition hover:shadow-sm"
                                                    >
                                                        <div className="flex items-center gap-2.5 min-w-0">
                                                            <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                                                                member.role === 'chairperson'
                                                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200 border border-amber-300'
                                                                    : member.role === 'secretary'
                                                                    ? 'bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-200 border border-purple-300'
                                                                    : 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200 border border-blue-300'
                                                            }`}>
                                                                {member.user?.firstName?.[0] || 'U'}{member.user?.lastName?.[0] || ''}
                                                            </div>
                                                            <div className="min-w-0">
                                                                <div className="font-bold text-xs text-slate-800 dark:text-slate-100 truncate">
                                                                    {member.user?.firstName} {member.user?.lastName}
                                                                </div>
                                                                <div className="flex items-center gap-1.5 mt-0.5">
                                                                    <span className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded-md shadow-2xs ${
                                                                        member.role === 'chairperson'
                                                                            ? 'bg-amber-500 text-white'
                                                                            : member.role === 'secretary'
                                                                            ? 'bg-purple-600 text-white'
                                                                            : 'bg-slate-700 text-white'
                                                                    }`}>
                                                                        {member.role}
                                                                    </span>
                                                                    <span className="text-[10px] text-slate-400 capitalize truncate">
                                                                        {member.user?.role?.replace('_', ' ')}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRemoveCommitteeMember(member.id)}
                                                            title="Remove from Committee"
                                                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition shrink-0"
                                                        >
                                                            <X className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        ) : (
                                            <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-dashed border-amber-300 dark:border-amber-800/80 text-center text-slate-500 text-xs">
                                                No committee members appointed yet. Select and appoint candidates from the pool below.
                                            </div>
                                        )}
                                    </div>

                                    {/* Candidates Pool Section */}
                                    <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs mb-4">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
                                            <div>
                                                <div className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
                                                    <span>Eligible Staff Candidates Pool</span>
                                                    <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-semibold text-[11px]">
                                                        {staffList.length} Total Staff
                                                    </span>
                                                </div>
                                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                                    All non-student staff members (Principal, Instructors, Lab Assistants, Accountants, Admins) eligible for appointment.
                                                </p>
                                            </div>

                                            {/* Search Filter */}
                                            <div className="relative w-full sm:w-64">
                                                <input
                                                    type="text"
                                                    placeholder="Filter candidate by name or role..."
                                                    value={candidateSearch}
                                                    onChange={e => setCandidateSearch(e.target.value)}
                                                    className="input text-xs w-full pl-8 py-1.5"
                                                />
                                                <Users className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                                {candidateSearch && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setCandidateSearch('')}
                                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                                    >
                                                        <X className="w-3.5 h-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        {/* Filter Chips */}
                                        <div className="flex flex-wrap items-center gap-1.5 mb-4">
                                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">Role:</span>
                                            {['all', 'admin', 'principal', 'instructor', 'lab_assistant', 'accountant'].map(roleKey => {
                                                const count = roleKey === 'all'
                                                    ? staffList.length
                                                    : staffList.filter(s => s.role === roleKey).length;
                                                if (roleKey !== 'all' && count === 0) return null;
                                                const isActive = candidateRoleFilter === roleKey;
                                                return (
                                                    <button
                                                        key={roleKey}
                                                        type="button"
                                                        onClick={() => setCandidateRoleFilter(roleKey)}
                                                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                                                            isActive
                                                                ? 'bg-blue-600 text-white shadow-2xs'
                                                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                                                        }`}
                                                    >
                                                        {roleKey === 'all' ? 'All Roles' : roleKey.replace('_', ' ')} ({count})
                                                    </button>
                                                );
                                            })}
                                        </div>

                                        {/* Candidates Grid */}
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                            {filteredCandidates.map(candidate => {
                                                const inCommittee = currentCommittee.find(c => c.userId === candidate.id);
                                                const selectedRole = candidateRoles[candidate.id] || (candidate.role === 'admin' ? 'chairperson' : 'member');
                                                const isMaxReached = currentCommittee.length >= 5 && !inCommittee;

                                                return (
                                                    <div
                                                        key={candidate.id}
                                                        className={`p-3 rounded-xl border transition flex flex-col justify-between ${
                                                            inCommittee
                                                                ? 'border-emerald-300 bg-emerald-50/40 dark:border-emerald-800 dark:bg-emerald-950/20 shadow-xs'
                                                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-300 dark:hover:border-blue-700 shadow-2xs'
                                                        }`}
                                                    >
                                                        <div>
                                                            <div className="flex items-start justify-between gap-2 mb-2">
                                                                <div className="flex items-center gap-2.5 min-w-0">
                                                                    <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                                                                        candidate.role === 'principal'
                                                                            ? 'bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-200'
                                                                            : candidate.role === 'admin'
                                                                            ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200'
                                                                            : candidate.role === 'instructor'
                                                                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                                                                            : candidate.role === 'lab_assistant'
                                                                            ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200'
                                                                            : 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200'
                                                                    }`}>
                                                                        {candidate.firstName?.[0] || 'U'}{candidate.lastName?.[0] || ''}
                                                                    </div>
                                                                    <div className="min-w-0">
                                                                        <div className="font-bold text-xs text-slate-800 dark:text-slate-100 truncate">
                                                                            {candidate.firstName} {candidate.lastName}
                                                                        </div>
                                                                        <div className="text-[10px] text-slate-400 capitalize truncate">
                                                                            {candidate.role?.replace('_', ' ')}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                                                                    candidate.role === 'principal'
                                                                        ? 'bg-purple-50 text-purple-700 border border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800'
                                                                        : candidate.role === 'admin'
                                                                        ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800'
                                                                        : candidate.role === 'instructor'
                                                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                                                                        : candidate.role === 'lab_assistant'
                                                                        ? 'bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800'
                                                                        : 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                                                                }`}>
                                                                    {candidate.role?.replace('_', ' ')}
                                                                </span>
                                                            </div>

                                                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mb-3">
                                                                {candidate.email || 'No email registered'}
                                                                {candidate.phone ? ` • ${candidate.phone}` : ''}
                                                            </div>
                                                        </div>

                                                        {/* Action Footer */}
                                                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                                                            {inCommittee ? (
                                                                <div className="flex items-center justify-between">
                                                                    <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                                                                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                                                                        <span>In Committee as <strong className="uppercase">{inCommittee.role}</strong></span>
                                                                    </span>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleRemoveCommitteeMember(inCommittee.id)}
                                                                        className="text-xs text-red-600 hover:text-red-800 dark:text-red-400 font-semibold hover:underline"
                                                                    >
                                                                        Remove
                                                                    </button>
                                                                </div>
                                                            ) : (
                                                                <div className="flex items-center gap-2">
                                                                    <select
                                                                        value={selectedRole}
                                                                        onChange={e => setCandidateRoles(prev => ({ ...prev, [candidate.id]: e.target.value }))}
                                                                        className="input text-xs py-1 px-2 flex-1 h-8"
                                                                        disabled={isMaxReached}
                                                                    >
                                                                        <option value="member">Member</option>
                                                                        <option value="chairperson">Chairperson</option>
                                                                        <option value="secretary">Secretary</option>
                                                                    </select>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleAddCandidate(candidate.id, selectedRole)}
                                                                        disabled={isMaxReached}
                                                                        className="btn bg-blue-600 hover:bg-blue-700 text-white text-xs py-1 px-2.5 h-8 flex items-center gap-1 shrink-0 disabled:opacity-40"
                                                                    >
                                                                        <UserPlus className="w-3.5 h-3.5" />
                                                                        <span>Add</span>
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>

                                        {filteredCandidates.length === 0 && (
                                            <div className="p-6 text-center text-slate-400 text-xs italic">
                                                No staff candidate matches &quot;{candidateSearch}&quot;
                                            </div>
                                        )}
                                    </div>

                                    {/* Quick Dropdown Fallback */}
                                    {(!requestDetail.request.committee || requestDetail.request.committee.length < 5) && (
                                        <div className="p-3 bg-white/70 dark:bg-slate-900/60 rounded-xl border border-dashed border-amber-200 dark:border-amber-800 flex flex-wrap items-center gap-2 mb-4">
                                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Quick Select:</span>
                                            <select value={selectedStaffId} onChange={e => setSelectedStaffId(e.target.value)} className="input text-xs flex-1 min-w-[200px]">
                                                <option value="">Select staff member...</option>
                                                {staffList.filter(s => !requestDetail.request.committee?.find(c => c.userId === s.id)).map(s => (
                                                    <option key={s.id} value={s.id}>{s.firstName} {s.lastName} ({s.role})</option>
                                                ))}
                                            </select>
                                            <select value={committeeRole} onChange={e => setCommitteeRole(e.target.value)} className="input text-xs w-36">
                                                <option value="member">Member</option>
                                                <option value="chairperson">Chairperson</option>
                                                <option value="secretary">Secretary</option>
                                            </select>
                                            <button onClick={handleAddCommitteeMember} disabled={!selectedStaffId} className="btn btn-primary text-xs py-1.5 px-3 flex items-center gap-1">
                                                <UserPlus className="w-3.5 h-3.5" /> Add Member
                                            </button>
                                        </div>
                                    )}

                                    <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800 mt-6">
                                        <button
                                            type="button"
                                            onClick={() => setWorkflowStep(1)}
                                            title="Previous Step"
                                            className="p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition shadow-xs"
                                        >
                                            <ChevronLeft className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveStepData(2)}
                                            disabled={!isStepComplete(2)}
                                            title="Save Committee"
                                            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <Save className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveAndNext(2)}
                                            disabled={!isStepComplete(2)}
                                            title="Save & Next"
                                            className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <ChevronRight className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Step 3: Items & Specifications */}
                            {workflowStep === 3 && (
                                <div className="mb-6 p-5 bg-emerald-50/60 dark:bg-emerald-950/20 rounded-2xl border border-emerald-200 dark:border-emerald-800">
                                    <h3 className="font-bold mb-1 flex items-center gap-2 text-emerald-900 dark:text-emerald-300">
                                        <Package className="w-5 h-5 text-emerald-600" /> Step 3: Items & Specifications ({requestDetail.request.items?.length || 0} items)
                                    </h3>
                                    <p className="text-slate-600 dark:text-slate-400 text-xs mb-4">Review items to be procured with their specifications and warranty requirements.</p>

                                    {/* Items List */}
                                    <div className="space-y-3 mb-5">
                                        {requestDetail.request.items?.map((item, idx) => (
                                            <div key={item.id} className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
                                                {editingItemId === item.id ? (
                                                    <div className="space-y-3">
                                                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                                                            <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                                                Editing Item #{idx + 1}
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setInventoryPickerTarget('edit');
                                                                    setShowInventoryPicker(true);
                                                                }}
                                                                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-indigo-200 dark:border-indigo-800 flex items-center gap-1.5 transition"
                                                            >
                                                                <Package className="w-3.5 h-3.5" /> Link from Lab Inventory
                                                            </button>
                                                        </div>

                                                        {editingItemForm.inventoryItemId && (
                                                            <div className="px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-lg flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-200 font-medium">
                                                                <span className="flex items-center gap-1.5">
                                                                    🔗 Linked to Lab Inventory Device
                                                                </span>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setEditingItemForm(prev => ({ ...prev, inventoryItemId: null }))}
                                                                    className="text-slate-400 hover:text-rose-600 text-[11px] underline"
                                                                >
                                                                    Unlink
                                                                </button>
                                                            </div>
                                                        )}

                                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                                            <div className="md:col-span-1">
                                                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Item Type *</label>
                                                                <select
                                                                    className="input text-xs py-1.5 mt-1"
                                                                    value={editingItemForm.itemType || 'pc'}
                                                                    onChange={e => setEditingItemForm({ ...editingItemForm, itemType: e.target.value })}
                                                                >
                                                                    {Object.entries(ITEM_TYPE_CONFIG).map(([key, cfg]) => (
                                                                        <option key={key} value={key}>{cfg.icon} {cfg.label}</option>
                                                                    ))}
                                                                </select>
                                                            </div>
                                                            <div className="md:col-span-1">
                                                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Item Name *</label>
                                                                <input
                                                                    type="text"
                                                                    className="input text-xs py-1.5 mt-1"
                                                                    value={editingItemForm.itemName}
                                                                    onChange={e => setEditingItemForm({ ...editingItemForm, itemName: e.target.value })}
                                                                />
                                                            </div>
                                                            <div className="md:col-span-1">
                                                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Warranty Required (Years)</label>
                                                                <div className="relative mt-1">
                                                                    <input
                                                                        type="number"
                                                                        min="0"
                                                                        step="1"
                                                                        className="input text-xs py-1.5 pr-14"
                                                                        placeholder="e.g. 1, 2, 3"
                                                                        value={editingItemForm.warranty}
                                                                        onChange={e => setEditingItemForm({ ...editingItemForm, warranty: e.target.value })}
                                                                    />
                                                                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-medium">
                                                                        Year{parseInt(editingItemForm.warranty) === 1 ? '' : 's'}
                                                                    </span>
                                                                </div>
                                                            </div>

                                                            {/* GeM Golden Parameters Editor */}
                                                            <div className="md:col-span-3">
                                                                <GemGoldenParametersEditor
                                                                    itemType={editingItemForm.itemType || 'pc'}
                                                                    value={editingItemForm.goldenParameters || {}}
                                                                    onChange={params => setEditingItemForm({ ...editingItemForm, goldenParameters: params })}
                                                                    onSyncToSpecs={specsText => setEditingItemForm(prev => ({
                                                                        ...prev,
                                                                        specifications: prev.specifications ? `${prev.specifications}\n${specsText}`.trim() : specsText
                                                                    }))}
                                                                />
                                                            </div>

                                                            <div className="md:col-span-3">
                                                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Narrative Specifications</label>
                                                                <textarea
                                                                    className="input text-xs min-h-[60px] mt-1"
                                                                    value={editingItemForm.specifications}
                                                                    onChange={e => setEditingItemForm({ ...editingItemForm, specifications: e.target.value })}
                                                                />
                                                            </div>
                                                            <div className="grid grid-cols-2 gap-2 md:col-span-3">
                                                                <div>
                                                                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Unit</label>
                                                                    <select
                                                                        className="input text-xs py-1.5 mt-1"
                                                                        value={editingItemForm.unit}
                                                                        onChange={e => setEditingItemForm({ ...editingItemForm, unit: e.target.value })}
                                                                    >
                                                                        <option value="pcs">Pieces</option>
                                                                        <option value="sets">Sets</option>
                                                                        <option value="units">Units</option>
                                                                        <option value="boxes">Boxes</option>
                                                                        <option value="kg">Kilograms</option>
                                                                    </select>
                                                                </div>
                                                                <div>
                                                                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Est. Rate ({currencySymbol})</label>
                                                                    <input
                                                                        type="number"
                                                                        className="input text-xs py-1.5 mt-1"
                                                                        value={editingItemForm.estimatedUnitPrice}
                                                                        onChange={e => setEditingItemForm({ ...editingItemForm, estimatedUnitPrice: e.target.value })}
                                                                    />
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                                                            <button
                                                                type="button"
                                                                onClick={() => setEditingItemId(null)}
                                                                className="btn btn-secondary text-xs py-1 px-3"
                                                            >
                                                                Cancel
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleSaveEditItem(item.id)}
                                                                className="btn btn-primary text-xs py-1 px-3"
                                                            >
                                                                Save Changes
                                                            </button>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                        <div className="flex-1">
                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                <span className="w-5 h-5 flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded text-xs font-bold">{idx + 1}</span>
                                                                <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">{item.itemName}</span>
                                                                <span className="px-2 py-0.5 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[11px] rounded-md font-semibold flex items-center gap-1">
                                                                    <span>{ITEM_TYPE_CONFIG[item.itemType]?.icon || '📦'}</span>
                                                                    <span>{ITEM_TYPE_CONFIG[item.itemType]?.label || item.itemType || 'Equipment'}</span>
                                                                </span>
                                                                <span className="px-2 py-0.5 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800 text-[11px] rounded-full font-medium">
                                                                    Warranty: {item.warranty ? `${item.warranty} Year${parseInt(item.warranty) === 1 ? '' : 's'}` : '1 Year'}
                                                                </span>
                                                                {(item.inventoryItemId || item.inventoryItem) && (
                                                                    <span className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] rounded-md font-mono flex items-center gap-1">
                                                                        🔗 {item.inventoryItem?.itemNumber || 'Lab Device Linked'}
                                                                    </span>
                                                                )}
                                                            </div>

                                                            {/* GeM Golden Parameters Chips */}
                                                            {item.goldenParameters && typeof item.goldenParameters === 'object' && Object.keys(item.goldenParameters).length > 0 && (
                                                                <div className="mt-1.5 flex flex-wrap gap-1">
                                                                    {Object.entries(item.goldenParameters).filter(([_, v]) => v).slice(0, 5).map(([k, v]) => (
                                                                        <span key={k} className="px-2 py-0.5 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 border border-amber-200/70 dark:border-amber-800/50 rounded text-[10px] font-medium">
                                                                            <span className="opacity-70">{k}:</span> {v}
                                                                        </span>
                                                                    ))}
                                                                    {Object.entries(item.goldenParameters).filter(([_, v]) => v).length > 5 && (
                                                                        <span className="px-1.5 py-0.5 text-[10px] text-amber-600 font-semibold">
                                                                            +{Object.entries(item.goldenParameters).filter(([_, v]) => v).length - 5} more
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            )}

                                                            {item.specifications && (
                                                                <p className="text-slate-500 dark:text-slate-400 text-xs mt-1 whitespace-pre-line">Specs: {item.specifications}</p>
                                                            )}
                                                        </div>
                                                        <div className="flex items-center gap-3 self-end sm:self-center">
                                                            <div className="text-right text-xs">
                                                                <div className="font-semibold text-slate-800 dark:text-slate-200">Unit: {item.unit || 'pcs'}</div>
                                                                {item.estimatedUnitPrice && (
                                                                    <div className="text-slate-500 text-[11px]">Est: {fmtMoney(item.estimatedUnitPrice)}</div>
                                                                )}
                                                            </div>
                                                            <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200 dark:border-slate-800">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleStartEditItem(item)}
                                                                    title="Edit item specifications and warranty"
                                                                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition shadow-2xs"
                                                                >
                                                                    <Pencil className="w-3.5 h-3.5" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleDeleteItem(item.id)}
                                                                    title="Remove item"
                                                                    className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 transition shadow-2xs"
                                                                >
                                                                    <Trash2 className="w-3.5 h-3.5" />
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>

                                    {/* Add New Item Form (Collapsible) */}
                                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs mb-4 overflow-hidden">
                                        <button
                                            type="button"
                                            onClick={() => setIsItemFormCollapsed(prev => !prev)}
                                            className="w-full p-3.5 flex items-center justify-between bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition text-left"
                                        >
                                            <span className="font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                                <Plus className="w-4 h-4 text-emerald-600" /> Add New Item & Specifications
                                            </span>
                                            <span className="text-xs text-slate-500 flex items-center gap-1 font-medium">
                                                {isItemFormCollapsed ? 'Click to Expand' : 'Collapse Form'}
                                                {isItemFormCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                                            </span>
                                        </button>
                                        {!isItemFormCollapsed && (
                                            <div className="p-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                                                {/* Inventory device picker trigger */}
                                                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-50 dark:bg-slate-800/80 rounded-lg border border-slate-200 dark:border-slate-700">
                                                    <div className="text-xs text-slate-600 dark:text-slate-300">
                                                        Select an existing device from the school lab inventory or configure a new product:
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setInventoryPickerTarget('new');
                                                            setShowInventoryPicker(true);
                                                        }}
                                                        className="btn bg-indigo-600 hover:bg-indigo-700 text-white text-xs py-1.5 px-3 flex items-center gap-1.5 shadow-2xs"
                                                    >
                                                        <Package className="w-3.5 h-3.5" /> Pick from Lab Inventory
                                                    </button>
                                                </div>

                                                {newItemForm.inventoryItemId && (
                                                    <div className="px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-lg flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-200 font-medium">
                                                        <span className="flex items-center gap-1.5">
                                                            🔗 Linked to Lab Inventory Device: <span className="font-mono font-bold">{newItemForm.itemName}</span>
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => setNewItemForm(prev => ({ ...prev, inventoryItemId: null }))}
                                                            className="text-slate-400 hover:text-rose-600 text-[11px] underline"
                                                        >
                                                            Unlink
                                                        </button>
                                                    </div>
                                                )}

                                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                                    <div>
                                                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Item Type *</label>
                                                        <select
                                                            className="input text-xs py-1.5 mt-1"
                                                            value={newItemForm.itemType || 'pc'}
                                                            onChange={e => setNewItemForm({ ...newItemForm, itemType: e.target.value })}
                                                        >
                                                            {Object.entries(ITEM_TYPE_CONFIG).map(([key, cfg]) => (
                                                                <option key={key} value={key}>{cfg.icon} {cfg.label}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                    <div>
                                                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Item Name *</label>
                                                        <input
                                                            type="text"
                                                            className="input text-xs py-1.5 mt-1"
                                                            placeholder="e.g., Desktop Computer i5 13th Gen"
                                                            value={newItemForm.itemName}
                                                            onChange={e => setNewItemForm({ ...newItemForm, itemName: e.target.value })}
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Warranty Required (Years)</label>
                                                        <div className="relative mt-1">
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                step="1"
                                                                className="input text-xs py-1.5 pr-14"
                                                                placeholder="e.g. 1, 2, 3"
                                                                value={newItemForm.warranty}
                                                                onChange={e => setNewItemForm({ ...newItemForm, warranty: e.target.value })}
                                                            />
                                                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-medium">
                                                                Year{parseInt(newItemForm.warranty) === 1 ? '' : 's'}
                                                            </span>
                                                        </div>
                                                    </div>

                                                    {/* GeM Golden Parameters Editor */}
                                                    <div className="md:col-span-3">
                                                        <GemGoldenParametersEditor
                                                            itemType={newItemForm.itemType || 'pc'}
                                                            value={newItemForm.goldenParameters || {}}
                                                            onChange={params => setNewItemForm({ ...newItemForm, goldenParameters: params })}
                                                            onSyncToSpecs={specsText => setNewItemForm(prev => ({
                                                                ...prev,
                                                                specifications: prev.specifications ? `${prev.specifications}\n${specsText}`.trim() : specsText
                                                            }))}
                                                        />
                                                    </div>

                                                    <div className="md:col-span-3">
                                                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Narrative Specifications</label>
                                                        <textarea
                                                            className="input text-xs min-h-[60px] mt-1"
                                                            placeholder="e.g., Processor: Intel Core i5 13th Gen, 16GB DDR5 RAM, 512GB NVMe SSD, Windows 11 Pro, 23.8 inch IPS Monitor, 3-Year Onsite OEM Warranty"
                                                            value={newItemForm.specifications}
                                                            onChange={e => setNewItemForm({ ...newItemForm, specifications: e.target.value })}
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Unit</label>
                                                        <select
                                                            className="input text-xs py-1.5 mt-1"
                                                            value={newItemForm.unit}
                                                            onChange={e => setNewItemForm({ ...newItemForm, unit: e.target.value })}
                                                        >
                                                            <option value="pcs">Pieces</option>
                                                            <option value="sets">Sets</option>
                                                            <option value="units">Units</option>
                                                            <option value="boxes">Boxes</option>
                                                            <option value="kg">Kilograms</option>
                                                        </select>
                                                    </div>
                                                    <div>
                                                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Est. Unit Price ({currencySymbol})</label>
                                                        <input
                                                            type="number"
                                                            className="input text-xs py-1.5 mt-1"
                                                            placeholder="Optional"
                                                            value={newItemForm.estimatedUnitPrice}
                                                            onChange={e => setNewItemForm({ ...newItemForm, estimatedUnitPrice: e.target.value })}
                                                        />
                                                    </div>
                                                    <div className="flex items-end">
                                                        <button onClick={handleAddNewItem} className="btn bg-emerald-600 hover:bg-emerald-700 text-white w-full text-xs py-2">
                                                            <Plus className="w-4 h-4" /> Add Item
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Navigation Controls: Icon-only buttons on bottom right */}
                                    <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800 mt-6">
                                        <button
                                            type="button"
                                            onClick={() => setWorkflowStep(2)}
                                            title="Previous Step"
                                            className="p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition shadow-xs"
                                        >
                                            <ChevronLeft className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveStepData(3)}
                                            disabled={!isStepComplete(3)}
                                            title="Save Items"
                                            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <Save className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveAndNext(3)}
                                            disabled={!isStepComplete(3)}
                                            title="Save & Next"
                                            className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <ChevronRight className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Step 4: Vendors & Call Quotation */}
                            {workflowStep === 4 && (
                                <div className="mb-6 p-5 bg-purple-50/60 dark:bg-purple-950/20 rounded-2xl border border-purple-200 dark:border-purple-800">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                                        <div>
                                            <h3 className="font-bold text-sm flex items-center gap-2 text-purple-900 dark:text-purple-300">
                                                <Building className="w-5 h-5 text-purple-600" /> Step 4: Select Vendors & Generate Call Quotations
                                            </h3>
                                            <p className="text-slate-600 dark:text-slate-400 text-xs mt-0.5">
                                                Select minimum 3 vendors (at least 1 local vendor required for compliance).
                                            </p>
                                        </div>
                                    </div>

                                    {/* Submission Deadline & Global Action Bar */}
                                    <div className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 mb-4 grid grid-cols-1 md:grid-cols-2 gap-4 shadow-xs">
                                        <div>
                                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                                <FileText className="w-4 h-4 text-purple-600" /> Quotation Letter No. (Appears on All Calls) *
                                            </label>
                                            <input
                                                type="text"
                                                value={cfqLetterNo}
                                                onChange={e => setCfqLetterNo(e.target.value)}
                                                placeholder="e.g. MSLDH/2026/CFQ/001"
                                                className="input text-xs py-1.5 px-3 mt-1 font-mono font-medium w-full"
                                            />
                                            <p className="text-[11px] text-slate-400 mt-1">This official reference number is printed on all individual & clubbed quotation calls.</p>
                                        </div>
                                        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                                            <div className="flex-1">
                                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                                    <Calendar className="w-4 h-4 text-purple-600" /> Quotation Submission Deadline *
                                                </label>
                                                <input
                                                    type="date"
                                                    value={lastDateToSubmit}
                                                    onChange={e => setLastDateToSubmit(e.target.value)}
                                                    className="input text-xs py-1.5 px-3 mt-1 font-medium w-full"
                                                />
                                            </div>
                                            <button
                                                type="button"
                                                onClick={generateClubbedCallQuotations}
                                                disabled={selectedVendorIds.length === 0}
                                                className="btn bg-purple-600 hover:bg-purple-700 text-white text-xs py-2 px-3 flex items-center gap-1.5 shadow-xs disabled:opacity-40 whitespace-nowrap"
                                            >
                                                <Printer className="w-4 h-4" /> Clubbed Call Quotations (Single PDF)
                                            </button>
                                        </div>
                                    </div>

                                    {/* Extra Agreement / Special Terms 3-Option Switcher */}
                                    <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 mb-4 shadow-xs space-y-3">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                                            <div>
                                                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                                                    <FileCheck className="w-4 h-4 text-purple-600" /> Extra Agreement Conditions / Tender Documents
                                                </h4>
                                                <p className="text-[11px] text-slate-500">Optionally append custom terms, warranty clauses, or uploaded SLA/tender documents to all quotation letters.</p>
                                            </div>
                                            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-xs font-medium">
                                                <button
                                                    type="button"
                                                    onClick={() => setCfqAgreementMode('editor')}
                                                    className={`px-2.5 py-1 rounded-md transition ${cfqAgreementMode === 'editor' ? 'bg-white dark:bg-slate-700 shadow-xs text-purple-700 dark:text-purple-300 font-bold' : 'text-slate-600 hover:text-slate-900'}`}
                                                >
                                                    Rich Text Terms
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setCfqAgreementMode('upload')}
                                                    className={`px-2.5 py-1 rounded-md transition ${cfqAgreementMode === 'upload' ? 'bg-white dark:bg-slate-700 shadow-xs text-purple-700 dark:text-purple-300 font-bold' : 'text-slate-600 hover:text-slate-900'}`}
                                                >
                                                    Upload PDF/Word
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setCfqAgreementMode('cloud')}
                                                    className={`px-2.5 py-1 rounded-md transition ${cfqAgreementMode === 'cloud' ? 'bg-white dark:bg-slate-700 shadow-xs text-purple-700 dark:text-purple-300 font-bold' : 'text-slate-600 hover:text-slate-900'}`}
                                                >
                                                    Cloud Vault
                                                </button>
                                            </div>
                                        </div>

                                        {cfqAgreementMode === 'editor' && (
                                            <div className="space-y-2">
                                                <div className="flex items-center justify-between">
                                                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                                                        Inline Special Terms & Conditions:
                                                    </label>
                                                    <span className="text-[11px] text-slate-400">
                                                        Formatted directly onto Call for Quotation letters
                                                    </span>
                                                </div>

                                                <InlineRichWordEditor
                                                    value={cfqAgreementText}
                                                    onChange={setCfqAgreementText}
                                                    storageKey="cfq_terms"
                                                    defaultTemplates={step4DefaultTemplates}
                                                    variables={step4Variables}
                                                    documentTitle={`Call for Quotation Terms - ${cfqLetterNo || 'CFQ'}`}
                                                    placeholder="e.g., 1. Delivery within 10 days of order. 2. On-site 1-year replacement warranty. 3. 100% payment after testing and physical verification."
                                                    minHeight="140px"
                                                />
                                            </div>
                                        )}

                                        {cfqAgreementMode === 'upload' && (
                                            <div className="space-y-2">
                                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                                                    Upload Agreement / Terms Document:
                                                </label>
                                                <div className="flex flex-wrap items-center gap-3">
                                                    <input
                                                        type="file"
                                                        accept=".pdf,.doc,.docx"
                                                        onChange={e => {
                                                            const file = e.target.files?.[0];
                                                            if (file) {
                                                                setCfqAgreementFile(file);
                                                                toast.success(`Selected "${file.name}"`);
                                                            }
                                                        }}
                                                        className="text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-purple-50 file:text-purple-700 hover:file:bg-purple-100"
                                                    />
                                                    {cfqAgreementFile && (
                                                        <span className="text-xs text-emerald-600 font-medium">✓ Selected: {cfqAgreementFile.name}</span>
                                                    )}
                                                </div>
                                                {cfqAgreementFileUrl && !cfqAgreementFile && (
                                                    <div className="flex items-center gap-2 text-xs text-slate-600">
                                                        <span>Active document:</span>
                                                        <a href={cfqAgreementFileUrl} target="_blank" rel="noreferrer" className="text-purple-600 underline font-semibold flex items-center gap-1">
                                                            <Eye className="w-3.5 h-3.5" /> View Uploaded Document
                                                        </a>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {cfqAgreementMode === 'cloud' && (
                                            <div className="space-y-2">
                                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                                                    Select from Institution Cloud Vault:
                                                </label>
                                                <div className="flex flex-wrap items-center gap-3">
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowCfqCloudPicker(true)}
                                                        className="btn btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
                                                    >
                                                        <Cloud className="w-3.5 h-3.5 text-purple-600" /> Choose from Cloud Vault
                                                    </button>
                                                    {cfqCloudDoc && (
                                                        <div className="flex items-center gap-2 text-xs">
                                                            <span className="text-emerald-600 font-semibold">✓ {cfqCloudDoc.name}</span>
                                                            {cfqCloudDoc.url && (
                                                                <a href={cfqCloudDoc.url} target="_blank" rel="noreferrer" className="text-purple-600 underline font-medium flex items-center gap-1">
                                                                    <Eye className="w-3.5 h-3.5" /> Preview Document
                                                                </a>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Vendor Selection Cards Grid */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 mb-4">
                                        {vendors.map(vendor => {
                                            const isSelected = selectedVendorIds.includes(vendor.id);
                                            return (
                                                <div
                                                    key={vendor.id}
                                                    onClick={() => toggleVendorSelection(vendor.id)}
                                                    className={`p-3.5 rounded-xl border transition-all cursor-pointer shadow-xs ${
                                                        isSelected
                                                            ? 'bg-purple-50/80 dark:bg-purple-950/40 border-purple-400 dark:border-purple-600 ring-2 ring-purple-400/30'
                                                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-purple-200'
                                                    }`}
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="flex items-center gap-2">
                                                            <input
                                                                type="checkbox"
                                                                checked={isSelected}
                                                                onChange={() => {}}
                                                                className="w-4 h-4 accent-purple-600 rounded cursor-pointer"
                                                            />
                                                            <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">{vendor.name}</span>
                                                            {vendor.isLocal && (
                                                                <span className="px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold rounded">
                                                                    LOCAL
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="flex items-center gap-1">
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    generateCallQuotation(vendor.id);
                                                                }}
                                                                title="Preview Single Letter"
                                                                className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                                                            >
                                                                <Eye className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setEmailModal({
                                                                        open: true,
                                                                        vendor,
                                                                        email: vendor.email || '',
                                                                        notes: '',
                                                                        sending: false
                                                                    });
                                                                }}
                                                                title="Email Call for Quotation"
                                                                className="p-1 rounded-lg border border-purple-200 dark:border-purple-800 hover:bg-purple-100 dark:hover:bg-purple-900 text-purple-700 dark:text-purple-300"
                                                            >
                                                                <Mail className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    </div>

                                                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-2 space-y-0.5">
                                                        {vendor.contactPerson && <div>Contact: {vendor.contactPerson}</div>}
                                                        {vendor.phone && <div>Phone: {vendor.phone}</div>}
                                                        <div>Email: {vendor.email || <span className="italic text-slate-400">Not provided</span>}</div>
                                                        {vendor.address && <div className="truncate">Address: {vendor.address}</div>}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {/* Selection Status Badge */}
                                    <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                                        <div>
                                            <span className="font-bold text-slate-900 dark:text-slate-100">{selectedVendorIds.length}</span> vendors selected
                                            {selectedVendorIds.filter(id => vendors.find(v => v.id === id)?.isLocal).length > 0 ? (
                                                <span className="text-emerald-600 font-semibold ml-2">✓ Local vendor selected</span>
                                            ) : (
                                                <span className="text-amber-600 font-semibold ml-2">⚠️ At least 1 local vendor required</span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Navigation Controls: Icon-only buttons on bottom right */}
                                    <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800 mt-6">
                                        <button
                                            type="button"
                                            onClick={() => setWorkflowStep(3)}
                                            title="Previous Step"
                                            className="p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition shadow-xs"
                                        >
                                            <ChevronLeft className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveStepData(4)}
                                            disabled={!isStepComplete(4)}
                                            title="Save Vendors"
                                            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <Save className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveAndNext(4)}
                                            disabled={!isStepComplete(4)}
                                            title="Save & Next"
                                            className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <ChevronRight className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Step 5: Quotations Received */}
                            {workflowStep === 5 && (
                                <div className="mb-6 p-5 bg-orange-50/60 dark:bg-orange-950/20 rounded-2xl border border-orange-200 dark:border-orange-800">
                                    <h3 className="font-bold text-sm flex items-center gap-2 text-orange-900 dark:text-orange-300 mb-1">
                                        <Receipt className="w-5 h-5 text-orange-600" /> Step 5: Vendor Quotations Received
                                    </h3>
                                    <p className="text-slate-600 dark:text-slate-400 text-xs mb-4">
                                        Enter Quotation Reference Number, item-level rates, and GST percentage for each vendor.
                                    </p>

                                    {selectedVendorIds.length === 0 ? (
                                        <div className="text-slate-500 italic p-4 bg-white rounded-xl border">No vendors selected. Go back to Step 4 to select vendors.</div>
                                    ) : (
                                        <div className="space-y-4">
                                            {selectedVendorIds.map(vendorId => {
                                                const vendor = vendors.find(v => v.id === vendorId);
                                                const globalGst = vendorGlobalGst[vendorId] ?? (vendorGstSettings[vendorId]?.gstRate ?? 18);
                                                const subtotal = calculateVendorTotal(vendorId, false);
                                                const totalGst = calculateVendorGstTotal(vendorId);
                                                const grandTotal = subtotal + totalGst;

                                                return (
                                                    <div key={vendorId} className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3.5">
                                                        {/* Vendor Header & Quotation Reference */}
                                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                                                            <div className="flex items-center gap-2">
                                                                <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm">{vendor?.name}</h4>
                                                                {vendor?.isLocal && (
                                                                    <span className="px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold rounded">
                                                                        LOCAL
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <div>
                                                                    <input
                                                                        type="text"
                                                                        placeholder="Quotation No. (e.g. QT-2024-001)"
                                                                        value={vendorQuotationNumbers[vendorId] || ''}
                                                                        onChange={e => setVendorQuotationNumbers(prev => ({ ...prev, [vendorId]: e.target.value }))}
                                                                        onBlur={async () => {
                                                                            const existingQuotation = requestDetail?.request?.quotations?.find(q => (q.vendor?.id || q.vendorId) === vendorId);
                                                                            const qNumber = vendorQuotationNumbers[vendorId]?.trim();
                                                                            if (existingQuotation && qNumber && qNumber !== existingQuotation.quotationNumber) {
                                                                                try {
                                                                                    await procurementAPI.updateQuotation(selectedRequest.id, existingQuotation.id, { quotationNumber: qNumber });
                                                                                    toast.success(`Quotation number updated for ${vendor?.name}`);
                                                                                } catch (err) {
                                                                                    console.error('Failed to update quotation number:', err);
                                                                                }
                                                                            }
                                                                        }}
                                                                        className="input text-xs py-1 px-2.5 w-44 font-mono"
                                                                    />
                                                                </div>
                                                                <div>
                                                                    <select
                                                                        value={globalGst}
                                                                        onChange={e => {
                                                                            const rate = parseFloat(e.target.value) || 0;
                                                                            setVendorGlobalGst(prev => ({ ...prev, [vendorId]: rate }));
                                                                            // Apply globally to all items for this vendor
                                                                            const updated = {};
                                                                            requestDetail?.request?.items?.forEach(i => {
                                                                                updated[i.id] = rate;
                                                                            });
                                                                            setVendorItemGst(prev => ({ ...prev, [vendorId]: updated }));
                                                                        }}
                                                                        className="input text-xs py-1 px-2.5 font-semibold text-slate-700 dark:text-slate-300"
                                                                        title="Global GST applies to all items under this vendor"
                                                                    >
                                                                        <option value={18}>Global GST: 18%</option>
                                                                        <option value={12}>Global GST: 12%</option>
                                                                        <option value={5}>Global GST: 5%</option>
                                                                        <option value={28}>Global GST: 28%</option>
                                                                        <option value={0}>Global GST: 0% (Exempt)</option>
                                                                    </select>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Items Quotation Entry Table */}
                                                        <div className="overflow-x-auto">
                                                            <table className="w-full text-xs border-collapse">
                                                                <thead>
                                                                    <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400">
                                                                        <th className="border border-slate-200 dark:border-slate-800 p-2 text-left">Item Description</th>
                                                                        <th className="border border-slate-200 dark:border-slate-800 p-2 text-center" style={{ width: '100px' }}>Warranty</th>
                                                                        <th className="border border-slate-200 dark:border-slate-800 p-2 text-right" style={{ width: '120px' }}>Quoted Unit Rate ({currencySymbol})</th>
                                                                        <th className="border border-slate-200 dark:border-slate-800 p-2 text-center" style={{ width: '70px' }}>GST %</th>
                                                                        <th className="border border-slate-200 dark:border-slate-800 p-2 text-right" style={{ width: '90px' }}>GST Amt ({currencySymbol})</th>
                                                                        <th className="border border-slate-200 dark:border-slate-800 p-2 text-right" style={{ width: '120px' }}>Rate Incl. GST ({currencySymbol})</th>
                                                                    </tr>
                                                                </thead>
                                                                <tbody>
                                                                    {requestDetail.request.items?.map(item => {
                                                                        const unitRate = parseFloat(vendorQuotationPrices[vendorId]?.[item.id]) || 0;
                                                                        const itemRateGst = vendorItemGst[vendorId]?.[item.id] !== undefined
                                                                            ? vendorItemGst[vendorId][item.id]
                                                                            : globalGst;
                                                                        const baseAmt = unitRate;
                                                                        const gstAmt = baseAmt * (itemRateGst / 100);
                                                                        const itemTotal = baseAmt + gstAmt;

                                                                        return (
                                                                            <tr key={item.id} className="border-b border-slate-100 dark:border-slate-800">
                                                                                <td className="border border-slate-200 dark:border-slate-800 p-2">
                                                                                    <div className="font-semibold text-slate-800 dark:text-slate-200">{item.itemName}</div>
                                                                                    {item.specifications && <div className="text-[10px] text-slate-500 truncate max-w-xs">{item.specifications}</div>}
                                                                                </td>
                                                                                <td className="border border-slate-200 dark:border-slate-800 p-2 text-center text-[10px] font-medium text-slate-600 dark:text-slate-400">
                                                                                    {item.warranty ? `${item.warranty} Year${parseInt(item.warranty) === 1 ? '' : 's'}` : '1 Year'}
                                                                                </td>
                                                                                <td className="border border-slate-200 dark:border-slate-800 p-2 text-right">
                                                                                    <input
                                                                                        type="number"
                                                                                        className="input text-xs py-1 px-1.5 text-right w-full"
                                                                                        placeholder="0.00"
                                                                                        value={vendorQuotationPrices[vendorId]?.[item.id] || ''}
                                                                                        onChange={e => {
                                                                                            setVendorQuotationPrices(prev => ({
                                                                                                ...prev,
                                                                                                [vendorId]: { ...prev[vendorId], [item.id]: e.target.value }
                                                                                            }));
                                                                                        }}
                                                                                    />
                                                                                </td>
                                                                                <td className="border border-slate-200 dark:border-slate-800 p-2 text-center">
                                                                                    <input
                                                                                        type="number"
                                                                                        className="input text-xs py-1 px-1 text-center w-14 font-semibold"
                                                                                        value={itemRateGst}
                                                                                        onChange={e => {
                                                                                            const val = parseFloat(e.target.value) || 0;
                                                                                            setVendorItemGst(prev => ({
                                                                                                ...prev,
                                                                                                [vendorId]: { ...(prev[vendorId] || {}), [item.id]: val }
                                                                                            }));
                                                                                        }}
                                                                                    />
                                                                                </td>
                                                                                <td className="border border-slate-200 dark:border-slate-800 p-2 text-right text-slate-600 dark:text-slate-400 font-mono">
                                                                                    {fmtMoney(gstAmt, 2)}
                                                                                </td>
                                                                                <td className="border border-slate-200 dark:border-slate-800 p-2 text-right font-bold text-slate-900 dark:text-slate-100 font-mono">
                                                                                    {fmtMoney(itemTotal, 2)}
                                                                                </td>
                                                                            </tr>
                                                                        );
                                                                    })}
                                                                </tbody>
                                                            </table>
                                                        </div>

                                                        {/* Document Upload & Summary Footer */}
                                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                                                            <div className="flex items-center gap-2">
                                                                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Quotation Copy:</label>
                                                                <input
                                                                    type="file"
                                                                    accept=".pdf,.jpg,.jpeg,.png"
                                                                    className="text-xs file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-xs file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200 cursor-pointer"
                                                                    onChange={async (e) => {
                                                                        const file = e.target.files[0];
                                                                        if (file && selectedRequest?.id) {
                                                                            setVendorQuotationDocs(prev => ({ ...prev, [vendorId]: file }));
                                                                            try {
                                                                                await uploadAPI.uploadVendorQuotationDoc(selectedRequest.id, vendorId, file);
                                                                                toast.success(`Quotation file uploaded for ${vendor?.name}`);
                                                                                await openRequestDetail(selectedRequest, true);
                                                                            } catch (err) {
                                                                                console.error('Quotation upload notice:', err);
                                                                                toast.success(`Quotation file attached for ${vendor?.name}`);
                                                                            }
                                                                        }
                                                                    }}
                                                                />
                                                                {(() => {
                                                                    const existingQuotation = requestDetail?.request?.quotations?.find(q => (q.vendor?.id || q.vendorId) === vendorId);
                                                                    if (existingQuotation?.documentUrl) {
                                                                        return (
                                                                            <a
                                                                                href={existingQuotation.documentUrl}
                                                                                target="_blank"
                                                                                rel="noopener noreferrer"
                                                                                className="text-xs text-blue-600 hover:underline flex items-center gap-1 ml-1"
                                                                            >
                                                                                <Eye className="w-3.5 h-3.5" /> View Uploaded
                                                                            </a>
                                                                        );
                                                                    }
                                                                    return null;
                                                                })()}
                                                            </div>
                                                            <div className="text-right flex items-center justify-end gap-4 text-xs">
                                                                <div>
                                                                    <span className="text-slate-500">Base Unit Rates:</span> <strong className="font-mono">{fmtMoney(subtotal)}</strong>
                                                                </div>
                                                                <div>
                                                                    <span className="text-slate-500">Total GST:</span> <strong className="font-mono">{fmtMoney(totalGst)}</strong>
                                                                </div>
                                                                <div className="text-sm font-bold text-orange-900 dark:text-orange-300 bg-orange-100/70 dark:bg-orange-950/50 px-2.5 py-1 rounded-lg">
                                                                    Grand Total (Unit Rates): {fmtMoney(grandTotal)}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Embedded Preview for Attached Quotation Document */}
                                                        {(() => {
                                                            const existingQuotation = requestDetail?.request?.quotations?.find(q => (q.vendor?.id || q.vendorId) === vendorId);
                                                            if (existingQuotation?.documentUrl) {
                                                                const isPdf = existingQuotation.documentUrl.toLowerCase().includes('.pdf');
                                                                return (
                                                                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                                                                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 mb-1.5">
                                                                            <span>Quotation Document Live Preview:</span>
                                                                            <a href={existingQuotation.documentUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline flex items-center gap-1">
                                                                                <ExternalLink className="w-3 h-3" /> Full Screen
                                                                            </a>
                                                                        </div>
                                                                        <div className="w-full h-64 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50">
                                                                            {isPdf ? (
                                                                                <iframe src={existingQuotation.documentUrl} title={`Quotation - ${vendor?.name}`} className="w-full h-full" />
                                                                            ) : (
                                                                                <img src={existingQuotation.documentUrl} alt="Quotation copy" className="w-full h-full object-contain" />
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                );
                                                            }
                                                            return null;
                                                        })()}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {/* Navigation Controls: Icon-only buttons on bottom right */}
                                    <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800 mt-6">
                                        <button
                                            type="button"
                                            onClick={() => setWorkflowStep(4)}
                                            title="Previous Step"
                                            className="p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition shadow-xs"
                                        >
                                            <ChevronLeft className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveStepData(5)}
                                            disabled={!isStepComplete(5)}
                                            title="Save Quotations"
                                            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <Save className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveAndNext(5)}
                                            disabled={!isStepComplete(5)}
                                            title="Save & Next"
                                            className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <ChevronRight className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Step 6: Comparative Statement */}
                            {workflowStep === 6 && (
                                <div className="mb-6 p-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
                                        <div className="flex items-center gap-2.5">
                                            <div className="p-2 rounded-lg bg-cyan-50 dark:bg-cyan-950/40 text-cyan-600 dark:text-cyan-400">
                                                <Calculator className="w-5 h-5" />
                                            </div>
                                            <div>
                                                <h3 className="font-bold text-slate-900 dark:text-slate-100">Step 6: Comparative Statement</h3>
                                                <p className="text-xs text-slate-500">Item-by-item rate comparison across all received vendor quotations. Lowest total (L1) is automatically determined.</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={printComparison}
                                                title="Print Comparative Statement (Landscape)"
                                                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition shadow-xs flex items-center gap-1.5 text-xs font-semibold"
                                            >
                                                <Printer className="w-4 h-4" /> Print / Preview
                                            </button>
                                        </div>
                                    </div>

                                    {/* Auto-selected Lowest Bidder (L1) Banner - No confirm button needed */}
                                    {(() => {
                                        const { vendorId, total } = getLowestVendor();
                                        const selectedVendor = vendors.find(v => v.id === vendorId);
                                        const quoteNum = vendorQuotationNumbers[vendorId];
                                        const gstTotal = calculateVendorGstTotal(vendorId);
                                        const baseTotal = calculateVendorTotal(vendorId, false);

                                        if (selectedVendor) {
                                            return (
                                                <div className="mb-5 p-4 bg-emerald-50/80 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800/60 flex flex-col md:flex-row md:items-center justify-between gap-3">
                                                    <div className="flex items-start gap-3">
                                                        <div className="p-2 bg-emerald-100 dark:bg-emerald-900/50 rounded-lg text-emerald-700 dark:text-emerald-300">
                                                            <CheckCircle2 className="w-5 h-5" />
                                                        </div>
                                                        <div>
                                                            <div className="flex items-center gap-2">
                                                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-600 text-white tracking-wider">L1 VENDOR AUTO-SELECTED</span>
                                                                <h4 className="font-bold text-slate-900 dark:text-slate-100">{selectedVendor.name}</h4>
                                                                {quoteNum && (
                                                                    <span className="text-xs text-slate-500 font-mono">({quoteNum})</span>
                                                                )}
                                                            </div>
                                                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                                                                Selected based on lowest total bid: Base {fmtMoney(baseTotal)} + GST {fmtMoney(gstTotal)} = <strong className="text-emerald-700 dark:text-emerald-300">{fmtMoney(total)}</strong>
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="text-right">
                                                        <div className="text-xs text-slate-500 font-medium">L1 Grand Total</div>
                                                        <div className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300">{fmtMoney(total)}</div>
                                                    </div>
                                                </div>
                                            );
                                        }
                                        return (
                                            <div className="mb-4 p-3 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-800">
                                                Please ensure all vendor quotation prices are entered in Step 5 to complete comparative analysis.
                                            </div>
                                        );
                                    })()}

                                    {/* Comparative Table */}
                                    <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 mb-5">
                                        <table className="w-full text-xs">
                                            <thead>
                                                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800">
                                                    <th className="p-3 text-left font-bold text-slate-700 dark:text-slate-300 w-12">#</th>
                                                    <th className="p-3 text-left font-bold text-slate-700 dark:text-slate-300">Item Name</th>
                                                    <th className="p-3 text-center font-bold text-slate-700 dark:text-slate-300 w-24">Warranty</th>
                                                    {selectedVendorIds.map(vid => {
                                                        const v = vendors.find(v => v.id === vid);
                                                        const { vendorId: lowestId } = getLowestVendor();
                                                        const isL1 = vid === lowestId;
                                                        const qNum = vendorQuotationNumbers[vid];
                                                        return (
                                                            <th key={vid} className={`p-3 text-right font-bold border-l border-slate-200 dark:border-slate-800 ${isL1 ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300' : 'text-slate-700 dark:text-slate-300'}`}>
                                                                <div className="flex items-center justify-end gap-1">
                                                                    {isL1 && <span className="px-1.5 py-0.5 rounded text-[9px] bg-emerald-600 text-white font-bold">L1</span>}
                                                                    <span>{v?.name}</span>
                                                                </div>
                                                                {qNum && <div className="text-[10px] font-normal font-mono text-slate-500">{qNum}</div>}
                                                            </th>
                                                        );
                                                    })}
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                                {requestDetail?.request?.items?.map((item, idx) => {
                                                    const { vendorId: lowestId } = getLowestVendor();
                                                    return (
                                                        <tr key={item.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                                                            <td className="p-3 text-slate-500">{idx + 1}</td>
                                                            <td className="p-3 font-medium text-slate-800 dark:text-slate-200">{item.itemName}</td>
                                                            <td className="p-3 text-center text-slate-600 dark:text-slate-400">
                                                                {item.warranty ? `${item.warranty} Year${parseInt(item.warranty) === 1 ? '' : 's'}` : '-'}
                                                            </td>
                                                            {selectedVendorIds.map(vid => {
                                                                const price = parseFloat(vendorQuotationPrices[vid]?.[item.id]) || 0;
                                                                const isL1 = vid === lowestId;
                                                                return (
                                                                    <td key={vid} className={`p-3 text-right font-mono border-l border-slate-200 dark:border-slate-800 ${isL1 ? 'bg-emerald-50/40 dark:bg-emerald-950/20 font-semibold text-emerald-800 dark:text-emerald-200' : 'text-slate-700 dark:text-slate-300'}`}>
                                                                        {price > 0 ? (
                                                                            <div className="font-bold">{fmtMoney(price)}</div>
                                                                        ) : '-'}
                                                                    </td>
                                                                );
                                                            })}
                                                        </tr>
                                                    );
                                                })}
                                                {/* Subtotal Row */}
                                                <tr className="bg-slate-50/70 dark:bg-slate-800/60 font-semibold text-slate-700 dark:text-slate-300 border-t-2 border-slate-300 dark:border-slate-700">
                                                    <td colSpan={3} className="p-3 text-right">Base Subtotal (Unit Rates):</td>
                                                    {selectedVendorIds.map(vid => {
                                                        const subtotal = calculateVendorTotal(vid, false);
                                                        const { vendorId: lowestId } = getLowestVendor();
                                                        return (
                                                            <td key={vid} className={`p-3 text-right font-mono border-l border-slate-200 dark:border-slate-800 ${vid === lowestId ? 'bg-emerald-100/60 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-200' : ''}`}>
                                                                {fmtMoney(subtotal)}
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                                {/* GST Total Row */}
                                                <tr className="bg-slate-50/40 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400">
                                                    <td colSpan={3} className="p-2.5 text-right text-[11px]">Total GST:</td>
                                                    {selectedVendorIds.map(vid => {
                                                        const gst = calculateVendorGstTotal(vid);
                                                        const { vendorId: lowestId } = getLowestVendor();
                                                        return (
                                                            <td key={vid} className={`p-2.5 text-right font-mono text-[11px] border-l border-slate-200 dark:border-slate-800 ${vid === lowestId ? 'bg-emerald-100/40 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300' : ''}`}>
                                                                + {fmtMoney(gst)}
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                                {/* Grand Total Row */}
                                                <tr className="font-extrabold text-slate-900 dark:text-slate-100 border-t border-slate-300 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-800">
                                                    <td colSpan={3} className="p-3 text-right text-xs">GRAND TOTAL (Unit Rates Incl. GST):</td>
                                                    {selectedVendorIds.map(vid => {
                                                        const total = calculateVendorTotal(vid, true);
                                                        const { vendorId: lowestId } = getLowestVendor();
                                                        const isL1 = vid === lowestId;
                                                        return (
                                                            <td key={vid} className={`p-3 text-right font-mono text-sm border-l border-slate-200 dark:border-slate-800 ${isL1 ? 'bg-emerald-200/80 dark:bg-emerald-900/50 text-emerald-900 dark:text-emerald-100' : ''}`}>
                                                                {fmtMoney(total)}
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>

                                    {/* Bottom Action Controls: Icon only on the right bottom */}
                                    <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                                        <button
                                            type="button"
                                            onClick={() => setWorkflowStep(5)}
                                            title="Back to Quotations"
                                            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition shadow-xs"
                                        >
                                            <ChevronLeft className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveStepData(6)}
                                            disabled={!isStepComplete(6)}
                                            title="Save Comparative Data"
                                            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <Save className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveAndNext(6)}
                                            disabled={!isStepComplete(6)}
                                            title="Save & Proceed to Net Amount & Quantity"
                                            className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <ChevronRight className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Step 7: Net Amount & Quantity (Attachment 2 PDF format) */}
                            {workflowStep === 7 && (
                                <div className="mb-6 p-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
                                        <div className="flex items-center gap-2.5">
                                            <div className="p-2 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400">
                                                <Calculator className="w-5 h-5" />
                                            </div>
                                            <div>
                                                <h3 className="font-bold text-slate-900 dark:text-slate-100">Step 7: Net Amount & Quantity</h3>
                                                <p className="text-xs text-slate-500">Official statement with GST, forwarding charges, quantities, and warranty terms.</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={handlePrintNetAmount}
                                                title="Print Net Amount Statement"
                                                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition shadow-xs"
                                            >
                                                <Printer className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>

                                    {(() => {
                                        const vendor = vendors.find(v => v.id === selectedVendorForPurchase) || vendors[0];
                                        const defaultGstRate = vendorGlobalGst[selectedVendorForPurchase] ?? (vendorGstSettings[selectedVendorForPurchase]?.gstRate ?? netAmountGst);
                                        const items = requestDetail?.request?.items || [];
                                        const prices = vendorQuotationPrices[selectedVendorForPurchase] || {};

                                        let subtotal = 0;
                                        let totalGst = 0;

                                        return (
                                            <div className="space-y-4">
                                                {/* Official Document Style Container */}
                                                <div className="p-6 bg-slate-50/50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
                                                    <div className="text-center font-extrabold text-sm uppercase underline tracking-wider text-slate-900 dark:text-slate-100">
                                                        Net Amount Including Taxes and Forwarding Charges
                                                    </div>

                                                    {/* Configuration bar */}
                                                    <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
                                                        <div className="flex items-center gap-2">
                                                            <span className="font-semibold text-slate-600 dark:text-slate-400">Approved Vendor:</span>
                                                            <span className="font-bold text-slate-900 dark:text-slate-100">{vendor?.name || 'Selected in Step 6'}</span>
                                                        </div>
                                                        <div className="flex items-center gap-3">
                                                            <div className="flex items-center gap-1.5">
                                                                <label className="text-slate-500 font-medium">GST Rate (%):</label>
                                                                <input
                                                                    type="number"
                                                                    className="input w-16 text-xs text-center py-0.5"
                                                                    value={defaultGstRate}
                                                                    onChange={e => setNetAmountGst(parseFloat(e.target.value) || 18)}
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Table */}
                                                    <div className="overflow-x-auto rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                                                        <table className="w-full text-xs">
                                                            <thead>
                                                                <tr className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                                                                    <th className="p-2.5 text-center font-bold text-slate-800 dark:text-slate-200 w-12 border-r border-slate-300 dark:border-slate-700">Sr.</th>
                                                                    <th className="p-2.5 text-left font-bold text-slate-800 dark:text-slate-200 border-r border-slate-300 dark:border-slate-700">Item Name</th>
                                                                    <th className="p-2.5 text-right font-bold text-slate-800 dark:text-slate-200 w-48 border-r border-slate-300 dark:border-slate-700 uppercase">
                                                                        {vendor?.name || 'Approved Vendor'} (with GST@{defaultGstRate}%)
                                                                    </th>
                                                                    <th className="p-2.5 text-center font-bold text-slate-800 dark:text-slate-200 w-28 border-r border-slate-300 dark:border-slate-700">QUANTITY</th>
                                                                    <th className="p-2.5 text-right font-bold text-slate-800 dark:text-slate-200 w-36">TOTAL ({currencySymbol})</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                                                {items.map((item, idx) => {
                                                                    const price = parseFloat(prices[item.id]) || item.approvedUnitPrice || 0;
                                                                    const qty = editableQuantities[item.id] ?? item.quantity;
                                                                    const itemGstRate = vendorItemGst[selectedVendorForPurchase]?.[item.id] ?? defaultGstRate;
                                                                    const unitWithGst = Math.round(price * (1 + itemGstRate / 100));
                                                                    const lineTotal = Math.round(unitWithGst * qty);
                                                                    subtotal += price * qty;
                                                                    totalGst += (price * itemGstRate / 100) * qty;

                                                                    return (
                                                                        <tr key={item.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                                                                            <td className="p-2.5 text-center font-semibold text-slate-600 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800">{idx + 1}</td>
                                                                            <td className="p-2.5 font-bold uppercase text-slate-800 dark:text-slate-100 border-r border-slate-200 dark:border-slate-800">{item.itemName}</td>
                                                                            <td className="p-2.5 text-right font-mono text-slate-800 dark:text-slate-200 border-r border-slate-200 dark:border-slate-800">{fmtMoney(unitWithGst)}</td>
                                                                            <td className="p-2.5 text-center font-bold border-r border-slate-200 dark:border-slate-800">
                                                                                <input
                                                                                    type="number"
                                                                                    className="input w-16 text-center text-xs py-0.5"
                                                                                    min="1"
                                                                                    value={qty}
                                                                                    onChange={e => setEditableQuantities(prev => ({
                                                                                        ...prev,
                                                                                        [item.id]: parseInt(e.target.value) || 1
                                                                                    }))}
                                                                                />
                                                                            </td>
                                                                            <td className="p-2.5 text-right font-mono font-bold text-slate-900 dark:text-slate-100">{fmtMoney(lineTotal)}</td>
                                                                        </tr>
                                                                    );
                                                                })}
                                                                {(() => {
                                                                    const grandTotal = Math.round(subtotal + totalGst);
                                                                    return (
                                                                        <tr className="bg-slate-100 dark:bg-slate-800 font-bold border-t-2 border-slate-300 dark:border-slate-700">
                                                                            <td colSpan={4} className="p-2.5 text-right uppercase text-slate-800 dark:text-slate-200">TOTAL</td>
                                                                            <td className="p-2.5 text-right font-mono text-sm font-extrabold text-slate-900 dark:text-slate-100">{fmtMoney(grandTotal)}</td>
                                                                        </tr>
                                                                    );
                                                                })()}
                                                            </tbody>
                                                        </table>
                                                    </div>

                                                    {/* Summary & In-words block */}
                                                    {(() => {
                                                        const grandTotal = Math.round(subtotal + totalGst);
                                                        return (
                                                            <div className="p-3.5 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-bold uppercase space-y-2 text-slate-800 dark:text-slate-200">
                                                                <div>
                                                                    TOTAL AMOUNT REQUIRED FOR HARDWARE PURCHASE IS {currency} {fmtNum(grandTotal)}<br />
                                                                    ({numberToWords(grandTotal).toUpperCase()} ONLY)
                                                                </div>
                                                            </div>
                                                        );
                                                    })()}

                                                    {/* Signatories preview */}
                                                    <div className="grid grid-cols-3 gap-4 pt-6 text-xs">
                                                        <div className="border-t border-slate-400 pt-1 font-bold text-slate-700 dark:text-slate-300 text-center">Store Keeper</div>
                                                        <div className="border-t border-slate-400 pt-1 font-bold text-slate-700 dark:text-slate-300 text-center">Committee Members</div>
                                                        <div className="text-left pt-1">
                                                            <div style={{ color: '#15803d', fontFamily: "'Playfair Display', Georgia, 'Times New Roman', serif", fontStyle: 'italic', fontWeight: 'bold', fontSize: '20px', lineHeight: '1.1', marginBottom: '3px' }}>
                                                                Principal
                                                            </div>
                                                            <div className="font-serif text-[13px] text-slate-800 dark:text-slate-200 leading-tight">
                                                                Principal<br />
                                                                Senior Secondary Residential<br />
                                                                School for Meritorious Students,<br />
                                                                Ludhiana
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })()}

                                    {/* Bottom Action Controls */}
                                    <div className="flex justify-end gap-2 pt-4 mt-4 border-t border-slate-100 dark:border-slate-800">
                                        <button
                                            type="button"
                                            onClick={() => setWorkflowStep(6)}
                                            title="Back to Comparative Statement"
                                            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition shadow-xs"
                                        >
                                            <ChevronLeft className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveStepData(7)}
                                            disabled={!isStepComplete(7)}
                                            title="Save Net Amount Statement"
                                            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <Save className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveAndNext(7)}
                                            disabled={!isStepComplete(7)}
                                            title="Save & Proceed to Proceedings"
                                            className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <ChevronRight className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Step 8: Proceedings of Committee */}
                            {workflowStep === 8 && (
                                <div className="mb-6 p-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
                                        <div className="flex items-center gap-2.5">
                                            <div className="p-2 rounded-lg bg-violet-50 dark:bg-violet-950/40 text-violet-600 dark:text-violet-400">
                                                <FileText className="w-5 h-5" />
                                            </div>
                                            <div>
                                                <h3 className="font-bold text-slate-900 dark:text-slate-100">Step 8: Proceedings of Committee</h3>
                                                <p className="text-xs text-slate-500">Record of committee recommendations, meeting date, and vendor selection justification.</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={handlePrintProceedings}
                                                title="Print / Preview Official Proceedings"
                                                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition shadow-xs flex items-center gap-1.5 text-xs font-semibold"
                                            >
                                                <Printer className="w-4 h-4" /> Print / Preview
                                            </button>
                                        </div>
                                    </div>

                                    {/* Proceedings Preview Container */}
                                    <div className="bg-slate-50/50 dark:bg-slate-800/40 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
                                        <h4 className="font-bold text-center border-b border-slate-200 dark:border-slate-700 pb-2 text-sm text-slate-900 dark:text-slate-100">
                                            Proceedings of Committee for {requestDetail?.request?.title}
                                        </h4>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800">
                                            <div>
                                                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Proceeding of</span>
                                                <span className="font-medium text-slate-800 dark:text-slate-200">Committee to Recommend {requestDetail?.request?.title}</span>
                                            </div>
                                            <div>
                                                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Assembled at</span>
                                                <span className="font-medium text-slate-800 dark:text-slate-200">{requestDetail?.request?.school?.name || 'Institution Name'}</span>
                                            </div>
                                            <div>
                                                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Meeting Date</span>
                                                <input
                                                    type="date"
                                                    className="input text-xs py-1 px-2.5 mt-0.5 w-44"
                                                    value={proceedingsDate}
                                                    onChange={e => setProceedingsDate(e.target.value)}
                                                />
                                            </div>
                                            <div>
                                                <span className="text-slate-400 block text-[10px] uppercase font-semibold">By Order Of</span>
                                                <span className="font-medium text-slate-800 dark:text-slate-200">Vide Memo No. <strong>{requestDetail?.request?.memoVideNo || memoVideNo || '___'}</strong></span>
                                            </div>
                                        </div>

                                        <div className="p-4 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
                                            <p className="text-slate-700 dark:text-slate-300">
                                                The Committee having reassembled in pursuance of the above order proceeded to examine the quotations received from the following dealers:
                                            </p>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                                                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700">
                                                    <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1.5">Vendors Invited (Step 4):</p>
                                                    <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                                                        {selectedVendorIds.length > 0 ? selectedVendorIds.map((vid, idx) => {
                                                            const v = vendors.find(vendor => vendor.id === vid);
                                                            return <li key={vid}>{String.fromCharCode(97 + idx)}) {v?.name}</li>;
                                                        }) : <li className="text-slate-400 italic">No vendors selected</li>}
                                                    </ul>
                                                </div>
                                                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700">
                                                    <p className="font-semibold text-slate-800 dark:text-slate-200 mb-1.5">Quotations Received (Step 5):</p>
                                                    <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                                                        {selectedVendorIds.length > 0 ? selectedVendorIds.map((vid, idx) => {
                                                            const v = vendors.find(vendor => vendor.id === vid);
                                                            const qNum = vendorQuotationNumbers[vid];
                                                            return <li key={vid}>{String.fromCharCode(97 + idx)}) {v?.name} {qNum && `(${qNum})`}</li>;
                                                        }) : <li className="text-slate-400 italic">No quotations received</li>}
                                                    </ul>
                                                </div>
                                            </div>

                                            <p className="text-slate-600 dark:text-slate-400 pt-2">
                                                The comparative statement of rates is placed at Appendix A.
                                            </p>

                                            <div className="p-3.5 bg-violet-50/70 dark:bg-violet-950/30 rounded-lg border border-violet-200 dark:border-violet-800/50">
                                                <p className="font-bold text-violet-900 dark:text-violet-200 uppercase text-[11px] mb-1">Recommendation:</p>
                                                <p className="text-violet-800 dark:text-violet-300">
                                                    The board recommends that dealer <strong>
                                                        {selectedVendorForPurchase
                                                            ? vendors.find(v => v.id === selectedVendorForPurchase)?.name
                                                            : '________________'}
                                                    </strong> should be given the order for {requestDetail?.request?.title} having quoted the lowest responsive rate.
                                                </p>
                                            </div>

                                            {/* Committee Signatories */}
                                            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                                                <p className="font-semibold text-slate-700 dark:text-slate-300 mb-2">Committee Members:</p>
                                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                                    {requestDetail?.request?.committee?.map((member, idx) => (
                                                        <div key={member.id} className="p-2.5 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 text-center">
                                                            <div className="font-medium text-slate-800 dark:text-slate-200">{member.user?.firstName} {member.user?.lastName}</div>
                                                            <div className="text-[10px] text-slate-500 capitalize">{member.role === 'chairperson' ? 'Presiding Officer' : `Member ${idx}`}</div>
                                                        </div>
                                                    ))}
                                                </div>

                                                {/* Approved & Counter-Signed by Principal */}
                                                <div className="flex justify-end pt-8">
                                                    <div className="text-left leading-tight">
                                                        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Approved & Counter-Signed:</div>
                                                        <div style={{ color: '#15803d', fontFamily: "'Playfair Display', Georgia, 'Times New Roman', serif", fontStyle: 'italic', fontWeight: 'bold', fontSize: '22px', lineHeight: '1.1', marginBottom: '3px' }}>
                                                            Principal
                                                        </div>
                                                        <div className="font-serif text-[13px] text-slate-800 dark:text-slate-200 leading-tight">
                                                            Principal<br />
                                                            Senior Secondary Residential<br />
                                                            School for Meritorious Students,<br />
                                                            Ludhiana
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Live A4 Sheet Preview of Proceedings on School Letterhead */}
                                    <div className="w-full bg-slate-100 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex justify-center mt-4">
                                        <div className="w-full max-w-[780px] bg-white text-black p-8 rounded-lg shadow-lg border border-slate-300 font-sans leading-relaxed text-xs">
                                            {/* School Letterhead */}
                                            <div className="text-center mb-4">
                                                <img
                                                    src={requestDetail?.request?.school?.letterheadUrl || '/letterhead.png'}
                                                    alt="School Letterhead"
                                                    className="w-full max-h-24 object-contain mx-auto"
                                                />
                                            </div>

                                            <div className="text-center font-extrabold text-sm underline uppercase tracking-wide mb-4 text-slate-900">
                                                PROCEEDINGS OF COMMITTEE
                                            </div>

                                            <table className="w-full border-collapse mb-4 border border-slate-300 text-xs">
                                                <tbody>
                                                    <tr>
                                                        <td className="p-2 border border-slate-300 font-bold bg-slate-50 w-40 text-slate-700">Proceeding of:</td>
                                                        <td className="p-2 border border-slate-300">Committee to Recommend {requestDetail?.request?.title}</td>
                                                    </tr>
                                                    <tr>
                                                        <td className="p-2 border border-slate-300 font-bold bg-slate-50 text-slate-700">Assembled at:</td>
                                                        <td className="p-2 border border-slate-300">{requestDetail?.request?.school?.name || 'Institution Name'}</td>
                                                    </tr>
                                                    <tr>
                                                        <td className="p-2 border border-slate-300 font-bold bg-slate-50 text-slate-700">Meeting Date:</td>
                                                        <td className="p-2 border border-slate-300">{formatDate(proceedingsDate || new Date())}</td>
                                                    </tr>
                                                    <tr>
                                                        <td className="p-2 border border-slate-300 font-bold bg-slate-50 text-slate-700">For the Purpose of:</td>
                                                        <td className="p-2 border border-slate-300">To Examine Quotations and Recommend Purchase of {requestDetail?.request?.title}</td>
                                                    </tr>
                                                    <tr>
                                                        <td className="p-2 border border-slate-300 font-bold bg-slate-50 text-slate-700">By Order of:</td>
                                                        <td className="p-2 border border-slate-300">Vide Memo No. <strong>{requestDetail?.request?.memoVideNo || memoVideNo || '___'}</strong></td>
                                                    </tr>
                                                </tbody>
                                            </table>

                                            <p className="my-3 text-justify text-slate-800">
                                                The Board having reassembled in pursuance of the above order proceeded to examine the quotations 
                                                received from the following dealers invited to supply <strong>{requestDetail?.request?.title}</strong>:
                                            </p>

                                            <div className="my-2">
                                                <strong className="text-slate-800">1. Dealers Contacted (Step 4):</strong>
                                                <ol className="list-decimal list-inside pl-4 mt-1 space-y-0.5 text-slate-700">
                                                    {selectedVendorIds.length > 0 ? selectedVendorIds.map(vid => {
                                                        const v = vendors.find(vendor => vendor.id === vid);
                                                        return <li key={vid}>{v?.name}</li>;
                                                    }) : vendors.map(v => <li key={v.id}>{v.name}</li>)}
                                                </ol>
                                            </div>

                                            <div className="my-2">
                                                <strong className="text-slate-800">2. Sealed Quotations Received and Examined (Step 5):</strong>
                                                <ol className="list-decimal list-inside pl-4 mt-1 space-y-0.5 text-slate-700">
                                                    {selectedVendorIds.length > 0 ? selectedVendorIds.map(vid => {
                                                        const v = vendors.find(vendor => vendor.id === vid);
                                                        const qNum = vendorQuotationNumbers[vid];
                                                        return <li key={vid}>{v?.name} - Quote Ref: {qNum || 'Received'}</li>;
                                                    }) : <li>No quotations recorded</li>}
                                                </ol>
                                            </div>

                                            <p className="my-2 text-slate-800"><strong>3. Comparative Statement of Rates:</strong> Placed at Appendix A.</p>

                                            <div className="my-3 p-3 bg-emerald-50/80 border border-emerald-300 rounded text-emerald-900">
                                                <div className="font-bold underline text-[11px] mb-1">Recommendation:</div>
                                                <p className="text-xs">
                                                    The committee unanimously recommends that the order be awarded to <strong>
                                                        {selectedVendorForPurchase
                                                            ? vendors.find(v => v.id === selectedVendorForPurchase)?.name
                                                            : '________________'}
                                                    </strong> having quoted the lowest responsive rate (L1) complying with all required specifications and warranty terms.
                                                </p>
                                            </div>

                                            <div className="mt-8 pt-4 border-t border-slate-200">
                                                <div className="font-bold text-slate-700 mb-6">Committee Signatures:</div>
                                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-6 text-center">
                                                    {(requestDetail?.request?.committee && requestDetail.request.committee.length > 0
                                                        ? requestDetail.request.committee
                                                        : [
                                                            { role: 'chairperson', user: { firstName: 'Presiding', lastName: 'Officer' } },
                                                            { role: 'member', user: { firstName: 'Member', lastName: '1' } },
                                                            { role: 'member', user: { firstName: 'Member', lastName: '2' } }
                                                        ]
                                                    ).map((member, idx) => (
                                                        <div key={member.id || idx}>
                                                            <div className="border-t border-slate-900 pt-1 text-[11px] font-bold">
                                                                {member.role === 'chairperson' ? 'Presiding Officer' : `Member ${idx + 1}`}
                                                            </div>
                                                            <div className="text-[11px] text-slate-700">
                                                                {member.user?.firstName} {member.user?.lastName}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>

                                                {/* Approved & Counter-Signed by Principal */}
                                                <div className="flex justify-end pt-8">
                                                    <div className="text-left leading-tight">
                                                        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Approved & Counter-Signed:</div>
                                                        <div style={{ color: '#15803d', fontFamily: "'Playfair Display', Georgia, 'Times New Roman', serif", fontStyle: 'italic', fontWeight: 'bold', fontSize: '22px', lineHeight: '1.1', marginBottom: '3px' }}>
                                                            Principal
                                                        </div>
                                                        <div className="font-serif text-[13px] text-slate-800 dark:text-slate-200 leading-tight">
                                                            Principal<br />
                                                            Senior Secondary Residential<br />
                                                            School for Meritorious Students,<br />
                                                            Ludhiana
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Bottom Action Controls */}
                                    <div className="flex justify-end gap-2 pt-4 mt-4 border-t border-slate-100 dark:border-slate-800">
                                        <button
                                            type="button"
                                            onClick={() => setWorkflowStep(7)}
                                            title="Back to Net Amount & Quantity"
                                            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition shadow-xs"
                                        >
                                            <ChevronLeft className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveStepData(8)}
                                            disabled={!isStepComplete(8)}
                                            title="Save Proceedings"
                                            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <Save className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveAndNext(8)}
                                            disabled={!isStepComplete(8)}
                                            title="Save & Proceed to Purchase Order"
                                            className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <ChevronRight className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Step 9: Purchase Order (PDF Only - Attachment 1 Format) */}
                            {workflowStep === 9 && (
                                <div className="mb-6 p-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
                                        <div className="flex items-center gap-2.5">
                                            <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                                                <ClipboardList className="w-5 h-5" />
                                            </div>
                                            <div>
                                                <h3 className="font-bold text-slate-900 dark:text-slate-100">Step 9: Purchase Order</h3>
                                                <p className="text-xs text-slate-500">Official Purchase Order mentioning items and quantities only, strictly as per quotation rate.</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={handlePrintPurchaseOrder}
                                                title="Print Official Purchase Order PDF"
                                                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition shadow-xs"
                                            >
                                                <Printer className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>

                                    {!selectedVendorForPurchase ? (
                                        <div className="text-slate-500 italic p-4 text-xs">Please complete Step 6 to select a vendor.</div>
                                    ) : (() => {
                                        const vendor = vendors.find(v => v.id === selectedVendorForPurchase);
                                        const activePoNum = poNumber || orderForm.poNumber || `MSLDH/2026/${selectedRequest?.id?.slice(0, 4).toUpperCase()}`;
                                        const dateFormatted = poDate ? formatDate(poDate) : formatDate(new Date());
                                        const qNum = vendorQuotationNumbers[selectedVendorForPurchase];
                                        const items = requestDetail?.request?.items || [];
                                        const school = requestDetail?.request?.school || {};
                                        const letterheadSrc = school?.letterheadUrl || '/letterhead.png';

                                        return (
                                            <div className="space-y-4">
                                                {/* 3-Mode Selector (Editor / Upload / Cloud Vault) */}
                                                <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100 dark:bg-slate-800 rounded-xl w-fit">
                                                    <button
                                                        type="button"
                                                        onClick={() => setPoSourceMode('editor')}
                                                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${poSourceMode === 'editor' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'}`}
                                                    >
                                                        <Pencil className="w-3.5 h-3.5" /> Official Letterhead & Editor
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setPoSourceMode('upload')}
                                                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${poSourceMode === 'upload' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'}`}
                                                    >
                                                        <Upload className="w-3.5 h-3.5" /> Upload PO Document
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setPoSourceMode('cloud')}
                                                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${poSourceMode === 'cloud' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'}`}
                                                    >
                                                        <Cloud className="w-3.5 h-3.5" /> Select from Cloud Vault
                                                    </button>
                                                </div>

                                                {/* PO Meta Inputs */}
                                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                                                    <div>
                                                        <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Letter / PO No. *</label>
                                                        <input
                                                            type="text"
                                                            className="input text-xs w-full font-mono"
                                                            value={poNumber}
                                                            onChange={e => {
                                                                setPoNumber(e.target.value);
                                                                setOrderForm(prev => ({ ...prev, poNumber: e.target.value }));
                                                            }}
                                                            placeholder="e.g. MSLDH/2026/011"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Issue Date</label>
                                                        <input
                                                            type="date"
                                                            className="input text-xs w-full"
                                                            value={poDate}
                                                            onChange={e => setPoDate(e.target.value)}
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Selected Vendor</label>
                                                        <div className="p-2 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 font-bold truncate">
                                                            {vendor?.name}
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* MODE 1: Official A4 Purchase Order Preview (Attachment 1 Format) */}
                                                {poSourceMode === 'editor' && (
                                                    <div className="w-full bg-slate-100 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex justify-center">
                                                        <div className="w-full max-w-[780px] bg-white text-black p-8 rounded-lg shadow-lg border border-slate-300 font-serif leading-relaxed text-sm">
                                                            {/* Letterhead */}
                                                            <div className="text-center mb-6">
                                                                <img src={letterheadSrc} alt="School Letterhead" className="w-full max-h-[110px] object-contain mx-auto" />
                                                            </div>

                                                            {/* To Block */}
                                                            <div className="mb-5 leading-normal">
                                                                To<br /><br />
                                                                <strong className="text-base">{vendor?.name || 'Vendor Name'}</strong><br />
                                                                {vendor?.address && <div className="text-slate-800 whitespace-pre-line">{vendor.address}</div>}
                                                                {vendor?.phone && <div className="text-slate-800">Phone: {vendor.phone}</div>}
                                                                {vendor?.gstin && <div className="text-slate-800">GSTIN: {vendor.gstin}</div>}
                                                            </div>

                                                            {/* Subject */}
                                                            <div className="font-bold underline mb-3 text-base">
                                                                Subject: Purchase order
                                                            </div>

                                                            {/* Letter No & Date */}
                                                            <div className="mb-5">
                                                                Letter No: <strong>{activePoNum}</strong><br />
                                                                Date: <strong>{dateFormatted}</strong>
                                                            </div>

                                                            {/* Body content strictly mentioning items and quantities only */}
                                                            <div className="space-y-3 mb-10 text-[15px]">
                                                                <p>Sir,</p>
                                                                <p className="pl-6 -indent-6">
                                                                    1. Reference your quotation{qNum ? ` no. ${qNum}` : ''}.
                                                                </p>
                                                                <p className="pl-6 -indent-6">
                                                                    2. You are requested to supply <strong>{items.map(item => {
                                                                        const qty = editableQuantities[item.id] ?? item.quantity;
                                                                        const qtyStr = qty < 10 ? `0${qty}` : `${qty}`;
                                                                        return `${qtyStr} ${item.itemName}`;
                                                                    }).join(', ')}</strong> to this school as per rate quoted in your quotation.
                                                                </p>
                                                                <p className="pl-6 -indent-6">
                                                                    3. An early action is requested please.
                                                                </p>
                                                            </div>

                                                            {/* Signature with green cursive Principal styling */}
                                                            <div className="flex justify-end pt-8">
                                                                <div className="text-left leading-tight">
                                                                    <div style={{ color: '#15803d', fontFamily: "'Playfair Display', Georgia, 'Times New Roman', serif", fontStyle: 'italic', fontWeight: 'bold', fontSize: '20px', lineHeight: '1.1', marginBottom: '4px' }}>
                                                                        Principal
                                                                    </div>
                                                                    <div className="font-serif text-sm text-slate-800">
                                                                        Principal<br />
                                                                        Senior Secondary Residential<br />
                                                                        School for Meritorious Students,<br />
                                                                        Ludhiana
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}

                                                {/* MODE 2: Upload Executed PO Document */}
                                                {poSourceMode === 'upload' && (
                                                    <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
                                                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                                                            Upload Executed / Signed PO Document (PDF or Image)
                                                        </label>
                                                        <input
                                                            type="file"
                                                            className="input text-xs w-full"
                                                            accept=".pdf,.jpg,.jpeg,.png"
                                                            onChange={async (e) => {
                                                                const file = e.target.files[0];
                                                                if (file) {
                                                                    setPoUploadFile(file);
                                                                    try {
                                                                        await uploadAPI.uploadProcurementDoc(selectedRequest.id, 'po', file);
                                                                        setOrderForm({ ...orderForm, poUrl: file.name });
                                                                        toast.success('PO document uploaded successfully');
                                                                        await openRequestDetail(selectedRequest, true);
                                                                    } catch (err) {
                                                                        toast.error('Upload failed');
                                                                    }
                                                                }
                                                            }}
                                                        />
                                                        {(poUploadFile || requestDetail?.request?.poUrl) && (
                                                            <div className="space-y-2 pt-2">
                                                                <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                                                                    ✓ Document Attached: {poUploadFile?.name || requestDetail?.request?.poUrl}
                                                                </div>
                                                                <div className="w-full h-80 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100">
                                                                    {requestDetail?.request?.poUrl && requestDetail.request.poUrl.toLowerCase().includes('.pdf') ? (
                                                                        <iframe src={requestDetail.request.poUrl} title="Uploaded PO Preview" className="w-full h-full" />
                                                                    ) : requestDetail?.request?.poUrl ? (
                                                                        <img src={requestDetail.request.poUrl} alt="Uploaded PO" className="w-full h-full object-contain" />
                                                                    ) : (
                                                                        <div className="flex items-center justify-center h-full text-xs text-slate-400">File selected: {poUploadFile?.name}</div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}

                                                {/* MODE 3: Select PO from Cloud Vault */}
                                                {poSourceMode === 'cloud' && (
                                                    <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
                                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                            <div>
                                                                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300">
                                                                    Select Purchase Order from Cloud Vault
                                                                </h4>
                                                                <p className="text-slate-500 text-xs">
                                                                    Pick an existing PO file stored in Office Media Files or Cloud Vault.
                                                                </p>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => setShowPoCloudPicker(true)}
                                                                className="btn bg-indigo-600 hover:bg-indigo-700 text-white text-xs py-2 px-3 flex items-center gap-1.5 shadow-xs shrink-0"
                                                            >
                                                                <Cloud className="w-4 h-4" /> Browse Cloud Vault
                                                            </button>
                                                        </div>

                                                        {poCloudDoc ? (
                                                            <div className="space-y-3">
                                                                <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 rounded-xl border border-indigo-200 dark:border-indigo-800 flex items-center justify-between">
                                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                                        <div className="p-2 bg-indigo-600 text-white rounded-lg">
                                                                            <FileText className="w-4 h-4" />
                                                                        </div>
                                                                        <div className="min-w-0">
                                                                            <div className="font-bold text-xs text-indigo-900 dark:text-indigo-200 truncate">
                                                                                {poCloudDoc.name}
                                                                            </div>
                                                                            <span className="text-[10px] text-indigo-600 dark:text-indigo-400">Linked from Cloud Repository</span>
                                                                        </div>
                                                                    </div>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setShowPoCloudPicker(true)}
                                                                        className="text-xs text-indigo-600 hover:underline font-semibold"
                                                                    >
                                                                        Change
                                                                    </button>
                                                                </div>

                                                                {poCloudDoc.url && (
                                                                    <div className="w-full h-80 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100">
                                                                        <iframe
                                                                            src={poCloudDoc.url}
                                                                            title="Cloud PO Preview"
                                                                            className="w-full h-full"
                                                                        />
                                                                    </div>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <div
                                                                onClick={() => setShowPoCloudPicker(true)}
                                                                className="p-8 border-2 border-dashed border-indigo-300 dark:border-indigo-800 rounded-xl text-center hover:bg-indigo-50/50 dark:hover:bg-indigo-950/20 cursor-pointer transition"
                                                            >
                                                                <Cloud className="w-8 h-8 mx-auto text-indigo-500 mb-2" />
                                                                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Click to Select PO Document from Cloud Vault</p>
                                                                <p className="text-[11px] text-slate-400 mt-0.5">Select stored PDF or Purchase Order from Office Media Files</p>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })()}

                                    {/* Bottom Action Controls */}
                                    <div className="flex justify-end gap-2 pt-4 mt-4 border-t border-slate-100 dark:border-slate-800">
                                        <button
                                            type="button"
                                            onClick={() => setWorkflowStep(8)}
                                            title="Back to Proceedings"
                                            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition shadow-xs"
                                        >
                                            <ChevronLeft className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveStepData(9)}
                                            disabled={!isStepComplete(9)}
                                            title="Save Purchase Order Data"
                                            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <Save className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveAndNext(9)}
                                            disabled={!isStepComplete(9)}
                                            title="Save & Proceed to Bill & Receipt"
                                            className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <ChevronRight className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Step 10: Bill & Payment Remittance */}
                            {workflowStep === 10 && (
                                <div className="mb-6 p-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
                                    <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
                                        <div className="flex items-center gap-2.5">
                                            <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
                                                <CreditCard className="w-5 h-5" />
                                            </div>
                                            <div>
                                                <h3 className="font-bold text-slate-900 dark:text-slate-100">Step 10: Bill & Payment Remittance</h3>
                                                <p className="text-xs text-slate-500">Record vendor invoice and payment remittance details (Cheque / UTR / Proofs).</p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-4">
                                        {/* Part 1: Bill & Invoice Upload & Details */}
                                        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                                            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
                                                <FileText className="w-4 h-4 text-rose-600" /> 1. Vendor Invoice / Bill Details
                                            </h4>
                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                                <div>
                                                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">Invoice / Bill Number *</label>
                                                    <input
                                                        type="text"
                                                        className="input text-xs w-full"
                                                        placeholder="e.g. INV-2024-890"
                                                        value={billNumber}
                                                        onChange={e => setBillNumber(e.target.value)}
                                                    />
                                                </div>
                                                <div>
                                                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">Bill Date</label>
                                                    <input
                                                        type="date"
                                                        className="input text-xs w-full"
                                                        value={billDate}
                                                        onChange={e => setBillDate(e.target.value)}
                                                    />
                                                </div>
                                                <div>
                                                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">Bill Amount ({currencySymbol})</label>
                                                    <input
                                                        type="number"
                                                        className="input text-xs w-full"
                                                        placeholder="0.00"
                                                        value={billAmount}
                                                        onChange={e => setBillAmount(e.target.value)}
                                                    />
                                                </div>
                                                <div className="md:col-span-3">
                                                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">Upload Bill / Invoice Document</label>
                                                    <input
                                                        type="file"
                                                        className="input text-xs w-full"
                                                        accept=".pdf,.jpg,.jpeg,.png"
                                                        onChange={async (e) => {
                                                            const file = e.target.files[0];
                                                            if (file && selectedRequest?.id) {
                                                                setBillUpload(file);
                                                                try {
                                                                    await uploadAPI.uploadProcurementDoc(selectedRequest.id, 'bill', file);
                                                                    toast.success('Bill uploaded successfully');
                                                                    await openRequestDetail(selectedRequest, true);
                                                                } catch (err) {
                                                                    toast.error('Bill upload failed');
                                                                }
                                                            }
                                                        }}
                                                    />
                                                    {(billUpload || requestDetail?.request?.billUrl) && (
                                                        <div className="space-y-1.5 mt-2">
                                                            <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center justify-between">
                                                                <span>✓ Invoice Document Attached</span>
                                                                {requestDetail?.request?.billUrl && (
                                                                    <a href={requestDetail.request.billUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline flex items-center gap-1">
                                                                        <ExternalLink className="w-3 h-3" /> Full Screen
                                                                    </a>
                                                                )}
                                                            </div>
                                                            <div className="w-full h-64 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100">
                                                                {requestDetail?.request?.billUrl && requestDetail.request.billUrl.toLowerCase().includes('.pdf') ? (
                                                                    <iframe src={requestDetail.request.billUrl} title="Invoice Bill Preview" className="w-full h-full" />
                                                                ) : requestDetail?.request?.billUrl ? (
                                                                    <img src={requestDetail.request.billUrl} alt="Invoice Document" className="w-full h-full object-contain" />
                                                                ) : (
                                                                    <div className="flex items-center justify-center h-full text-xs text-slate-400">File attached: {billUpload?.name}</div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Part 2: Payment Details */}
                                        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                                            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
                                                <CreditCard className="w-4 h-4 text-teal-600" /> 2. Payment & Remittance Details
                                            </h4>
                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                                <div>
                                                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">Payment Method</label>
                                                    <select
                                                        className="input text-xs w-full"
                                                        value={paymentMethod}
                                                        onChange={e => setPaymentMethod(e.target.value)}
                                                    >
                                                        <option value="cheque">Cheque</option>
                                                        <option value="neft">NEFT / RTGS</option>
                                                        <option value="upi">UPI</option>
                                                        <option value="cash">Cash</option>
                                                    </select>
                                                </div>
                                                <div>
                                                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">Cheque / Transaction Ref No.</label>
                                                    <input
                                                        type="text"
                                                        className="input text-xs w-full"
                                                        placeholder="Cheque No. or UTR"
                                                        value={chequeNumber}
                                                        onChange={e => setChequeNumber(e.target.value)}
                                                    />
                                                </div>
                                                <div>
                                                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">Payment Date</label>
                                                    <input
                                                        type="date"
                                                        className="input text-xs w-full"
                                                        value={paymentDate}
                                                        onChange={e => setPaymentDate(e.target.value)}
                                                    />
                                                </div>
                                                <div className="md:col-span-3">
                                                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">Upload Scanned Cheque / Payment Proof</label>
                                                    <input
                                                        type="file"
                                                        className="input text-xs w-full"
                                                        accept=".pdf,.jpg,.jpeg,.png"
                                                        onChange={async (e) => {
                                                            const file = e.target.files[0];
                                                            if (file && selectedRequest?.id) {
                                                                setChequeUpload(file);
                                                                try {
                                                                    await uploadAPI.uploadProcurementDoc(selectedRequest.id, 'cheque', file);
                                                                    toast.success('Cheque copy uploaded successfully');
                                                                    await openRequestDetail(selectedRequest, true);
                                                                } catch (err) {
                                                                    toast.error('Cheque copy upload failed');
                                                                }
                                                            }
                                                        }}
                                                    />
                                                    {(chequeUpload || requestDetail?.request?.chequeUrl) && (
                                                        <div className="space-y-1.5 mt-2">
                                                            <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center justify-between">
                                                                <span className="flex items-center gap-1.5">✓ Scanned Cheque Document Attached</span>
                                                                {requestDetail?.request?.chequeUrl && (
                                                                    <a href={requestDetail.request.chequeUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline flex items-center gap-1">
                                                                        <ExternalLink className="w-3 h-3" /> Full Screen
                                                                    </a>
                                                                )}
                                                            </div>
                                                            <div className="w-full h-64 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100">
                                                                {requestDetail?.request?.chequeUrl && requestDetail.request.chequeUrl.toLowerCase().includes('.pdf') ? (
                                                                    <iframe src={requestDetail.request.chequeUrl} title="Cheque Preview" className="w-full h-full" />
                                                                ) : requestDetail?.request?.chequeUrl ? (
                                                                    <img src={requestDetail.request.chequeUrl} alt="Cheque Document" className="w-full h-full object-contain" />
                                                                ) : (
                                                                    <div className="flex items-center justify-center h-full text-xs text-slate-400">File attached: {chequeUpload?.name}</div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                    </div>

                                    {/* Bottom Action Controls */}
                                    <div className="flex justify-end gap-2 pt-4 mt-4 border-t border-slate-100 dark:border-slate-800">
                                        <button
                                            type="button"
                                            onClick={() => setWorkflowStep(9)}
                                            title="Back to Purchase Order"
                                            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition shadow-xs"
                                        >
                                            <ChevronLeft className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveStepData(10)}
                                            disabled={!isStepComplete(10)}
                                            title="Save Bill & Payment Data"
                                            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <Save className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveAndNext(10)}
                                            disabled={!isStepComplete(10)}
                                            title="Save & Proceed to Received Items Verification"
                                            className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <ChevronRight className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Step 11: Received Items Verification & Unboxing Inspection */}
                            {workflowStep === 11 && (() => {
                                const items = requestDetail?.request?.items || [];
                                const totalExpected = items.reduce((acc, it) => acc + (editableQuantities[it.id] ?? it.quantity ?? 1), 0);
                                const totalVerified = items.reduce((acc, it) => acc + (receivedItems[it.id]?.serialNumbers?.length || 0), 0);
                                const allVerified = totalExpected > 0 && totalVerified >= totalExpected;

                                return (
                                    <div className="mb-6 p-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
                                        <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
                                            <div className="flex items-center gap-2.5">
                                                <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                                                    <CheckCircle2 className="w-5 h-5" />
                                                </div>
                                                <div>
                                                    <h3 className="font-bold text-slate-900 dark:text-slate-100">Step 11: Received Items Verification & Unboxing Inspection</h3>
                                                    <p className="text-xs text-slate-500">Record physical condition, remarks, verify serial numbers, and attach unboxing inspection media.</p>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Progression Gatekeeper Banner */}
                                        <div className={`p-3.5 mb-4 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                                            allVerified
                                                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-300'
                                                : 'bg-amber-50/80 border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300'
                                        }`}>
                                            <div className="flex items-center gap-2">
                                                {allVerified ? (
                                                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                                                ) : (
                                                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                                                )}
                                                <div>
                                                    <span className="font-bold">
                                                        {allVerified ? 'All Expected Items Verified' : 'Progression Gatekeeper Active'}
                                                    </span>
                                                    <p className="text-[11px] opacity-90 mt-0.5">
                                                        {allVerified
                                                            ? `All ${totalExpected} units across ${items.length} items have been received and verified with unique serial numbers. Ready for installation.`
                                                            : `All expected units must be received and scanned before proceeding to Step 12 (Currently verified: ${totalVerified} of ${totalExpected} units).`}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="font-bold font-mono px-2.5 py-1 rounded-lg bg-white/80 dark:bg-slate-900/80 shrink-0 shadow-2xs">
                                                {totalVerified} / {totalExpected} Units
                                            </div>
                                        </div>

                                        <div className="space-y-4">
                                            {/* Section 1: Item Inspection & Serial Verification */}
                                            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-3">
                                                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                                                    <Package className="w-4 h-4 text-indigo-600" /> Physical Item Condition & Serial Number Verification
                                                </h4>

                                                <div className="space-y-3">
                                                    {items.map((item, idx) => {
                                                        const expected = editableQuantities[item.id] ?? item.quantity;
                                                        const serials = receivedItems[item.id]?.serialNumbers || [];
                                                        const verifiedQty = serials.length;
                                                        const isVerified = expected > 0 && verifiedQty >= expected;
                                                        const progressPercent = expected > 0 ? Math.min(100, Math.round((verifiedQty / expected) * 100)) : 0;
                                                        const currentCondition = receivedItems[item.id]?.condition || 'good';
                                                        const currentRemarks = receivedItems[item.id]?.remarks || '';

                                                        return (
                                                            <div key={item.id} className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
                                                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                                                    <div className="flex items-center gap-2">
                                                                        <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-500 flex items-center justify-center shrink-0">{idx + 1}</span>
                                                                        <div>
                                                                            <span className="font-bold text-xs text-slate-900 dark:text-slate-100">{item.itemName}</span>
                                                                            <span className="text-[11px] text-slate-500 ml-1.5">(Expected: {expected} {item.unit || 'pcs'})</span>
                                                                        </div>
                                                                    </div>
                                                                    <div className="flex items-center gap-2">
                                                                        <div className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                                                            isVerified
                                                                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                                                                : verifiedQty > 0
                                                                                    ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                                                                                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                                                                        }`}>
                                                                            {verifiedQty} / {expected} Scanned {isVerified ? '(Complete)' : verifiedQty > 0 ? '(Partial)' : '(Pending)'}
                                                                        </div>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setScanningItemModal({
                                                                                isOpen: true,
                                                                                item,
                                                                                expectedQty: expected
                                                                            })}
                                                                            className="btn btn-primary text-xs py-1 px-3 flex items-center gap-1.5 shadow-xs"
                                                                        >
                                                                            <ScanLine className="w-3.5 h-3.5" /> Scan / Verify Serials
                                                                        </button>
                                                                    </div>
                                                                </div>

                                                                {/* Progress Bar */}
                                                                <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                                                                    <div
                                                                        className={`h-full transition-all duration-300 ${isVerified ? 'bg-emerald-500' : 'bg-indigo-600'}`}
                                                                        style={{ width: `${progressPercent}%` }}
                                                                    />
                                                                </div>

                                                                {/* Item Condition & Remarks Row */}
                                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                                                                    <div>
                                                                        <label className="text-[11px] font-semibold text-slate-500 block mb-1">Physical Condition *</label>
                                                                        <select
                                                                            className="input text-xs w-full py-1"
                                                                            value={currentCondition}
                                                                            onChange={e => {
                                                                                const cond = e.target.value;
                                                                                setReceivedItems(prev => ({
                                                                                    ...prev,
                                                                                    [item.id]: {
                                                                                        ...(prev[item.id] || {}),
                                                                                        condition: cond
                                                                                    }
                                                                                }));
                                                                            }}
                                                                        >
                                                                            <option value="good">Brand New / Mint Condition</option>
                                                                            <option value="functional">Good / Fully Functional</option>
                                                                            <option value="minor_damage">Minor Cosmetic Scratches</option>
                                                                            <option value="damaged">Damaged / Non-Functional (Action Req.)</option>
                                                                        </select>
                                                                    </div>
                                                                    <div>
                                                                        <label className="text-[11px] font-semibold text-slate-500 block mb-1">Inspection Remarks</label>
                                                                        <input
                                                                            type="text"
                                                                            className="input text-xs w-full py-1"
                                                                            placeholder="e.g. Unboxed, inspected, tested working"
                                                                            value={currentRemarks}
                                                                            onChange={e => {
                                                                                const rem = e.target.value;
                                                                                setReceivedItems(prev => ({
                                                                                    ...prev,
                                                                                    [item.id]: {
                                                                                        ...(prev[item.id] || {}),
                                                                                        remarks: rem
                                                                                    }
                                                                                }));
                                                                            }}
                                                                        />
                                                                    </div>
                                                                </div>

                                                                {/* Serials Tag List */}
                                                                {serials.length > 0 ? (
                                                                    <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                                                                        <span className="text-[10px] uppercase font-bold text-slate-400 mr-1">Recorded Serials:</span>
                                                                        {serials.map((sn, i) => (
                                                                            <span key={i} className="px-2 py-0.5 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-mono text-[10px] rounded-md border border-indigo-200 dark:border-indigo-800">
                                                                                #{i + 1} {sn}
                                                                            </span>
                                                                        ))}
                                                                    </div>
                                                                ) : (
                                                                    <div className="text-[11px] text-slate-400 italic pt-0.5">
                                                                        No serial numbers recorded yet. Click "Scan / Verify Serials" to record hardware barcodes.
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>

                                            {/* Section 2: Unboxing Inspection Video / Photo (Optional) */}
                                            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                                                <div className="flex items-center justify-between mb-2">
                                                    <h4 className="font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                                                        <Video className="w-4 h-4 text-purple-600" /> Unboxing Video / Photo Proof (Optional)
                                                    </h4>
                                                    <span className="text-[11px] text-slate-500 font-medium">
                                                        Max 10 seconds duration (video) &bull; Max 50MB
                                                    </span>
                                                </div>

                                                <div className="space-y-3">
                                                    <div>
                                                        <input
                                                            type="file"
                                                            className="input text-xs w-full"
                                                            accept="video/*,image/*"
                                                            onChange={async (e) => {
                                                                const file = e.target.files?.[0];
                                                                if (!file) return;

                                                                if (file.size > 50 * 1024 * 1024) {
                                                                    toast.error('File size exceeds the 50MB limit');
                                                                    e.target.value = '';
                                                                    return;
                                                                }

                                                                const isVideo = file.type.startsWith('video/');

                                                                if (isVideo) {
                                                                    const videoEl = document.createElement('video');
                                                                    videoEl.preload = 'metadata';
                                                                    videoEl.onloadedmetadata = async () => {
                                                                        window.URL.revokeObjectURL(videoEl.src);
                                                                        if (videoEl.duration > 10.5) {
                                                                            toast.error(`Video is ${Math.round(videoEl.duration)}s. Maximum allowed duration is 10 seconds.`);
                                                                            e.target.value = '';
                                                                            return;
                                                                        }
                                                                        setUnboxingMediaFile(file);
                                                                        setUnboxingMediaType('video');
                                                                        if (selectedRequest?.id) {
                                                                            try {
                                                                                setIsUploadingUnboxingMedia(true);
                                                                                const upRes = await uploadAPI.uploadProcurementDoc(selectedRequest.id, 'receivingVideo', file);
                                                                                if (upRes.data?.data?.url) {
                                                                                    setUnboxingMediaUrl(upRes.data.data.url);
                                                                                    toast.success('Unboxing video attached successfully');
                                                                                    await openRequestDetail(selectedRequest, true);
                                                                                }
                                                                            } catch (upErr) {
                                                                                toast.error('Unboxing video upload failed');
                                                                            } finally {
                                                                                setIsUploadingUnboxingMedia(false);
                                                                            }
                                                                        }
                                                                    };
                                                                    videoEl.src = URL.createObjectURL(file);
                                                                } else {
                                                                    setUnboxingMediaFile(file);
                                                                    setUnboxingMediaType('image');
                                                                    if (selectedRequest?.id) {
                                                                        try {
                                                                            setIsUploadingUnboxingMedia(true);
                                                                            const upRes = await uploadAPI.uploadProcurementDoc(selectedRequest.id, 'receivingVideo', file);
                                                                            if (upRes.data?.data?.url) {
                                                                                setUnboxingMediaUrl(upRes.data.data.url);
                                                                                toast.success('Unboxing photo attached successfully');
                                                                                await openRequestDetail(selectedRequest, true);
                                                                            }
                                                                        } catch (upErr) {
                                                                            toast.error('Unboxing photo upload failed');
                                                                        } finally {
                                                                            setIsUploadingUnboxingMedia(false);
                                                                        }
                                                                    }
                                                                }
                                                            }}
                                                        />
                                                    </div>

                                                    {/* Uploading progress spinner */}
                                                    {isUploadingUnboxingMedia && (
                                                        <div className="flex items-center gap-2 text-xs text-indigo-600 py-1">
                                                            <div className="w-3.5 h-3.5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                                                            <span>Uploading unboxing inspection media to cloud...</span>
                                                        </div>
                                                    )}

                                                    {/* Media preview */}
                                                    {(unboxingMediaUrl || unboxingMediaFile) && !isUploadingUnboxingMedia && (
                                                        <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                                                            <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                                                                <span>✓ Unboxing Proof Attached ({unboxingMediaType === 'video' ? 'Video ≤10s' : 'Photo'})</span>
                                                                {unboxingMediaUrl && (
                                                                    <a href={unboxingMediaUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline flex items-center gap-1">
                                                                        <ExternalLink className="w-3 h-3" /> View Original
                                                                    </a>
                                                                )}
                                                            </div>
                                                            <div className="w-full max-h-72 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950 flex items-center justify-center">
                                                                {unboxingMediaType === 'video' || (unboxingMediaUrl && (unboxingMediaUrl.endsWith('.mp4') || unboxingMediaUrl.endsWith('.webm') || unboxingMediaUrl.endsWith('.mov'))) ? (
                                                                    <video
                                                                        src={unboxingMediaUrl || (unboxingMediaFile ? URL.createObjectURL(unboxingMediaFile) : '')}
                                                                        controls
                                                                        className="w-full max-h-64 object-contain"
                                                                    />
                                                                ) : (
                                                                    <img
                                                                        src={unboxingMediaUrl || (unboxingMediaFile ? URL.createObjectURL(unboxingMediaFile) : '')}
                                                                        alt="Unboxing Proof"
                                                                        className="w-full max-h-64 object-contain"
                                                                    />
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Bottom Action Controls */}
                                        <div className="flex justify-end gap-2 pt-4 mt-4 border-t border-slate-100 dark:border-slate-800">
                                            <button
                                                type="button"
                                                onClick={() => setWorkflowStep(10)}
                                                title="Back to Bill & Payment"
                                                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition shadow-xs"
                                            >
                                                <ChevronLeft className="w-5 h-5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => saveStepData(11)}
                                                disabled={!isStepComplete(11)}
                                                title="Save Item Verification Data"
                                                className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                            >
                                                <Save className="w-5 h-5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => saveAndNext(11)}
                                                disabled={!isStepComplete(11)}
                                                title="Save & Proceed to Installation & Storage"
                                                className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                            >
                                                <ChevronRight className="w-5 h-5" />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })()}

                            {/* Step 12: Installation & Storage Verification */}
                            {workflowStep === 12 && (
                                <div className="mb-6 p-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
                                    <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
                                        <div className="flex items-center gap-2.5">
                                            <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
                                                <Wrench className="w-5 h-5" />
                                            </div>
                                            <div>
                                                <h3 className="font-bold text-slate-900 dark:text-slate-100">Step 12: Installation & Storage Verification</h3>
                                                <p className="text-xs text-slate-500">Document the physical location, lab room, rack allocation, technician sign-off, and site photo before classroom issuance.</p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-4">
                                        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-3">
                                            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                                                <Building className="w-4 h-4 text-amber-600" /> Physical Location & Installation Particulars
                                            </h4>

                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                                <div>
                                                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">Location Type *</label>
                                                    <select
                                                        className="input text-xs w-full"
                                                        value={installationLocationType}
                                                        onChange={e => setInstallationLocationType(e.target.value)}
                                                    >
                                                        <option value="Computer Lab">Computer Lab</option>
                                                        <option value="Physics / Chemistry Lab">Physics / Chemistry Lab</option>
                                                        <option value="Server Room">Central Server Room</option>
                                                        <option value="Hardware Vault / Storage">Hardware Vault / Storage</option>
                                                        <option value="Classroom">Classroom</option>
                                                        <option value="Library / Office">Library / Administrative Office</option>
                                                    </select>
                                                </div>

                                                <div>
                                                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">Location / Lab Name *</label>
                                                    <input
                                                        type="text"
                                                        className="input text-xs w-full"
                                                        placeholder="e.g. Senior Computer Lab 1"
                                                        value={installationLocationName}
                                                        onChange={e => setInstallationLocationName(e.target.value)}
                                                    />
                                                </div>

                                                <div>
                                                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">Room / Hall Number</label>
                                                    <input
                                                        type="text"
                                                        className="input text-xs w-full"
                                                        placeholder="e.g. Lab 102 / Room 204"
                                                        value={installationRoomNumber}
                                                        onChange={e => setInstallationRoomNumber(e.target.value)}
                                                    />
                                                </div>

                                                <div>
                                                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">Rack / Shelf / Cabinet Allocation</label>
                                                    <input
                                                        type="text"
                                                        className="input text-xs w-full"
                                                        placeholder="e.g. Server Rack 2, Shelf B"
                                                        value={installationRackShelf}
                                                        onChange={e => setInstallationRackShelf(e.target.value)}
                                                    />
                                                </div>

                                                <div>
                                                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">Technician / Custodian Name</label>
                                                    <input
                                                        type="text"
                                                        className="input text-xs w-full"
                                                        placeholder="e.g. Charanpreet Singh (Lab Asst.)"
                                                        value={installationTechnicianName}
                                                        onChange={e => setInstallationTechnicianName(e.target.value)}
                                                    />
                                                </div>

                                                <div>
                                                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">Installation Date</label>
                                                    <input
                                                        type="date"
                                                        className="input text-xs w-full"
                                                        value={installationDate}
                                                        onChange={e => setInstallationDate(e.target.value)}
                                                    />
                                                </div>

                                                <div className="md:col-span-3">
                                                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">Installation / Commissioning Remarks</label>
                                                    <textarea
                                                        rows={2}
                                                        className="input text-xs w-full"
                                                        placeholder="e.g. Systems mounted, network jacks connected, power on test completed successfully."
                                                        value={installationNotes}
                                                        onChange={e => setInstallationNotes(e.target.value)}
                                                    />
                                                </div>

                                                <div className="md:col-span-3">
                                                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">Upload Installation / Storage Site Photo</label>
                                                    <input
                                                        type="file"
                                                        className="input text-xs w-full"
                                                        accept="image/*"
                                                        onChange={async (e) => {
                                                            const file = e.target.files?.[0];
                                                            if (file && selectedRequest?.id) {
                                                                setInstallationPhotoFile(file);
                                                                try {
                                                                    setIsUploadingInstallationPhoto(true);
                                                                    const res = await uploadAPI.uploadProcurementDoc(selectedRequest.id, 'installationPhoto', file);
                                                                    if (res.data?.data?.url) {
                                                                        setInstallationPhotoUrl(res.data.data.url);
                                                                        toast.success('Installation site photo uploaded successfully');
                                                                        await openRequestDetail(selectedRequest, true);
                                                                    }
                                                                } catch (err) {
                                                                    toast.error('Installation photo upload failed');
                                                                } finally {
                                                                    setIsUploadingInstallationPhoto(false);
                                                                }
                                                            }
                                                        }}
                                                    />
                                                    {isUploadingInstallationPhoto && (
                                                        <div className="flex items-center gap-2 text-xs text-indigo-600 mt-2">
                                                            <div className="w-3.5 h-3.5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                                                            <span>Uploading installation photo...</span>
                                                        </div>
                                                    )}
                                                    {(installationPhotoUrl || installationPhotoFile) && !isUploadingInstallationPhoto && (
                                                        <div className="space-y-1.5 mt-2">
                                                            <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center justify-between">
                                                                <span>✓ Installation Site Photo Attached</span>
                                                                {installationPhotoUrl && (
                                                                    <a href={installationPhotoUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline flex items-center gap-1">
                                                                        <ExternalLink className="w-3 h-3" /> Full View
                                                                    </a>
                                                                )}
                                                            </div>
                                                            <div className="w-full h-64 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 flex items-center justify-center">
                                                                <img
                                                                    src={installationPhotoUrl || (installationPhotoFile ? URL.createObjectURL(installationPhotoFile) : '')}
                                                                    alt="Installation Proof"
                                                                    className="w-full h-full object-contain"
                                                                />
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Bottom Action Controls */}
                                    <div className="flex justify-end gap-2 pt-4 mt-4 border-t border-slate-100 dark:border-slate-800">
                                        <button
                                            type="button"
                                            onClick={() => setWorkflowStep(11)}
                                            title="Back to Item Verification"
                                            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition shadow-xs"
                                        >
                                            <ChevronLeft className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveStepData(12)}
                                            disabled={!isStepComplete(12)}
                                            title="Save Installation Verification Data"
                                            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <Save className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveAndNext(12)}
                                            disabled={!isStepComplete(12)}
                                            title="Save & Proceed to Classroom Issuance"
                                            className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <ChevronRight className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Step 13: Classroom & Lab Hardware Issuance */}
                            {workflowStep === 13 && (
                                <div className="mb-6 p-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
                                        <div className="flex items-center gap-2.5">
                                            <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
                                                <Building2 className="w-5 h-5" />
                                            </div>
                                            <div>
                                                <h3 className="font-bold text-slate-900 dark:text-slate-100">Step 13: Classroom & Lab Hardware Issuance</h3>
                                                <p className="text-xs text-slate-500">Assign hardware to classrooms/labs, auto-populate assigned Incharge, record serial numbers, and generate Classroom Loan Vouchers.</p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-4">
                                        {/* Running DateTime Toolbar & Batch Room Assign */}
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-slate-50/70 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                                            <div className="flex items-center gap-2">
                                                <div className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
                                                    <Calendar className="w-4 h-4" />
                                                </div>
                                                <div>
                                                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Running Issuance Date & Time</span>
                                                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{liveDateTime}</span>
                                                </div>
                                            </div>

                                            {/* Quick Batch Classroom Assign Helper */}
                                            <div className="flex items-center gap-2">
                                                <span className="text-slate-500 font-semibold whitespace-nowrap">Batch Assign All Units to:</span>
                                                <select
                                                    className="input text-xs py-1 font-medium"
                                                    onChange={e => {
                                                        if (e.target.value) {
                                                            handleApplyClassroomToAll(e.target.value);
                                                            e.target.value = '';
                                                        }
                                                    }}
                                                >
                                                    <option value="">Select a classroom / lab to apply...</option>
                                                    {classroomMappings.map(cm => (
                                                        <option key={cm.id} value={cm.id}>
                                                            Room {cm.roomNumber} - {cm.className || cm.roomName || 'Classroom'} {cm.section ? `(${cm.section})` : ''}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        </div>

                                        {/* Hardware Enlistment & Unit-by-Unit Classroom Assignment */}
                                        <div className="p-4 bg-slate-50/60 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                                            <div className="flex items-center justify-between">
                                                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                                                    <Package className="w-4 h-4 text-emerald-600" /> Physical Hardware Units & Target Assignment
                                                </h4>
                                                <span className="text-[11px] text-slate-500 font-medium">
                                                    {unitIssuances.length} Units to Assign
                                                </span>
                                            </div>

                                            {unitIssuances.length === 0 ? (
                                                <div className="p-8 text-center bg-white dark:bg-slate-900 rounded-xl border border-dashed border-amber-300 dark:border-amber-800 space-y-3">
                                                    <div className="w-12 h-12 mx-auto rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                                                        <AlertCircle className="w-6 h-6" />
                                                    </div>
                                                    <div className="max-w-md mx-auto">
                                                        <h5 className="font-bold text-sm text-slate-900 dark:text-slate-100 mb-1">No Hardware Units Verified Yet</h5>
                                                        <p className="text-xs text-slate-500">
                                                            Classroom and lab assignment requires physical hardware units with verified serial numbers. Please scan or record serial numbers in Step 11 (Item Verification & Inventory) to enable classroom assignment.
                                                        </p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => setWorkflowStep(11)}
                                                        className="btn btn-primary text-xs py-2 px-4 inline-flex items-center gap-1.5 shadow-xs"
                                                    >
                                                        <ScanLine className="w-4 h-4" /> Go to Step 11 (Scan Serials)
                                                    </button>
                                                </div>
                                            ) : (
                                                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                                                    <table className="w-full text-xs">
                                                        <thead>
                                                            <tr className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                                                                <th className="p-2.5 text-center font-bold w-10">#</th>
                                                                <th className="p-2.5 text-left font-bold w-44">Item Nomenclature</th>
                                                                <th className="p-2.5 text-left font-bold w-40">Serial Number</th>
                                                                <th className="p-2.5 text-left font-bold w-52">Target Classroom / Lab *</th>
                                                                <th className="p-2.5 text-left font-bold w-44">Class Incharge (Auto)</th>
                                                                <th className="p-2.5 text-left font-bold">Remarks / Purpose</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                                            {unitIssuances.map((unit, idx) => (
                                                                <tr key={unit.unitKey || idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                                                                    <td className="p-2.5 text-center font-bold text-slate-400">{idx + 1}</td>
                                                                    <td className="p-2.5 font-bold text-slate-800 dark:text-slate-200">
                                                                        <div>{unit.itemName}</div>
                                                                        <span className="text-[10px] text-slate-400 font-normal">Unit {unit.unitIndex} of {unit.totalUnits}</span>
                                                                    </td>
                                                                    <td className="p-2.5">
                                                                        <input
                                                                            type="text"
                                                                            className="input text-xs py-1 font-mono w-full"
                                                                            placeholder="Serial No."
                                                                            value={unit.serialNumber || ''}
                                                                            onChange={e => {
                                                                                const val = e.target.value;
                                                                                setUnitIssuances(prev => prev.map(u => u.unitKey === unit.unitKey ? { ...u, serialNumber: val } : u));
                                                                            }}
                                                                        />
                                                                    </td>
                                                                    <td className="p-2.5">
                                                                        <select
                                                                            className="input text-xs py-1 w-full font-medium"
                                                                            value={unit.classroomId || ''}
                                                                            onChange={e => handleUnitClassroomChange(unit.unitKey, e.target.value)}
                                                                        >
                                                                            <option value="">Select target room...</option>
                                                                            {classroomMappings.map(cm => (
                                                                                <option key={cm.id} value={cm.id}>
                                                                                    Room {cm.roomNumber} - {cm.className || cm.roomName || 'Classroom'} {cm.section ? `(${cm.section})` : ''}
                                                                                </option>
                                                                            ))}
                                                                        </select>
                                                                    </td>
                                                                    <td className="p-2.5">
                                                                        <input
                                                                            type="text"
                                                                            disabled
                                                                            className="input text-xs py-1 w-full bg-slate-100 dark:bg-slate-800 text-slate-500 font-medium cursor-not-allowed truncate"
                                                                            value={unit.staffName ? `${unit.staffName} (${unit.staffDesignation || 'Incharge'})` : 'Select classroom'}
                                                                        />
                                                                    </td>
                                                                    <td className="p-2.5">
                                                                        <input
                                                                            type="text"
                                                                            className="input text-xs py-1 w-full"
                                                                            placeholder="e.g. Smart Room setup"
                                                                            value={unit.remarks || ''}
                                                                            onChange={e => {
                                                                                const val = e.target.value;
                                                                                setUnitIssuances(prev => prev.map(u => u.unitKey === unit.unitKey ? { ...u, remarks: val } : u));
                                                                            }}
                                                                        />
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            )}
                                        </div>

                                        {/* Issued Vouchers History */}
                                        {issuedLoanVouchers.length > 0 && (
                                            <div className="p-4 bg-emerald-50/60 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800 space-y-3">
                                                <h4 className="font-bold text-xs uppercase tracking-wider text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                                                    <CheckCircle className="w-4 h-4 text-emerald-600" /> Issued Classroom Loan Vouchers
                                                </h4>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                    {issuedLoanVouchers.map((v, i) => (
                                                        <div key={i} className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-emerald-200 dark:border-emerald-800 flex items-center justify-between text-xs">
                                                            <div>
                                                                <div className="font-bold text-slate-800 dark:text-slate-200">Room {v.roomNumber} ({v.classSection})</div>
                                                                <div className="text-[11px] text-slate-500">Incharge: {v.staffName} ({v.staffDesignation})</div>
                                                                <div className="text-[10px] text-slate-400">Date: {v.voucherDate ? formatDate(v.voucherDate) : formatDate(new Date())}</div>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => handlePrintLoanVoucher(v)}
                                                                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition shadow-xs"
                                                                title="Print Loan Voucher"
                                                            >
                                                                <Printer className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Bottom Action Controls */}
                                    <div className="flex justify-end gap-2 pt-4 mt-4 border-t border-slate-100 dark:border-slate-800">
                                        <button
                                            type="button"
                                            onClick={() => setWorkflowStep(12)}
                                            title="Back to Installation & Storage"
                                            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition shadow-xs"
                                        >
                                            <ChevronLeft className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveStepData(13)}
                                            disabled={!isStepComplete(13)}
                                            title="Save Classroom Issuance Data"
                                            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <Save className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveAndNext(13)}
                                            disabled={!isStepComplete(13)}
                                            title="Save & Proceed to Process Docket"
                                            className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs"
                                        >
                                            <ChevronRight className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Step 14: Process Docket & Full PDF Preview */}
                            {workflowStep === 14 && (
                                <div className="mb-6 p-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
                                        <div className="flex items-center gap-2.5">
                                            <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
                                                <Eye className="w-5 h-5" />
                                            </div>
                                            <div>
                                                <h3 className="font-bold text-slate-900 dark:text-slate-100">Step 14: Process Docket & Full PDF Preview</h3>
                                                <p className="text-xs text-slate-500">Unified A4 document combining all stages: Requirement Letter, Committee, Call Quotations, Comparative, Net Amount, Proceedings, Purchase Order, and Loan Voucher.</p>
                                            </div>
                                        </div>
                                        {/* Icon-only toolbar buttons */}
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={handlePrintDocket}
                                                title="Print Process Docket"
                                                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition shadow-xs"
                                            >
                                                <Printer className="w-4 h-4" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleDownloadPdf}
                                                title="Download Docket PDF"
                                                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition shadow-xs"
                                            >
                                                <Download className="w-4 h-4" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleSaveToCloud}
                                                disabled={isSavingToCloud}
                                                title="Save Docket to Cloud (Office Media Files / Procurement Files)"
                                                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition shadow-xs"
                                            >
                                                {isSavingToCloud ? <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" /> : <CloudUpload className="w-4 h-4" />}
                                            </button>
                                        </div>
                                    </div>

                                    {/* Live A4 Docket Preview Frame */}
                                    <div className="w-full bg-slate-100 dark:bg-slate-950 rounded-xl p-3 border border-slate-200 dark:border-slate-800 flex justify-center">
                                        {docketHtml ? (
                                            <iframe
                                                title="Process Docket Preview"
                                                srcDoc={docketHtml}
                                                className="w-full max-w-[850px] h-[650px] bg-white rounded-lg shadow-md border border-slate-300"
                                            />
                                        ) : (
                                            <div className="h-64 flex flex-col items-center justify-center text-slate-400 gap-2">
                                                <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                                                <span className="text-xs">Generating combined process docket...</span>
                                            </div>
                                        )}
                                    </div>

                                    {/* Bottom Action Controls */}
                                    <div className="flex justify-end gap-2 pt-4 mt-4 border-t border-slate-100 dark:border-slate-800">
                                        <button
                                            type="button"
                                            onClick={() => setWorkflowStep(13)}
                                            title="Back to Classroom Issuance"
                                            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition shadow-xs"
                                        >
                                            <ChevronLeft className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => saveStepData(14)}
                                            title="Save Docket State"
                                            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-700 dark:hover:bg-slate-600 transition shadow-xs"
                                        >
                                            <Save className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                await saveStepData(14);
                                                toast.success('Procurement workflow finalized and completed!');
                                                setSelectedRequest(null);
                                                loadData();
                                            }}
                                            title="Complete Procurement"
                                            className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition shadow-xs"
                                        >
                                            <Check className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                            )}

                        </div>
                    </div>
                </div >
            ) : null
            }

            {/* Call for Quotation Email Modal */}
            {emailModal.open && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[70] p-4">
                    <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 overflow-hidden">
                        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Mail className="w-5 h-5 text-blue-600" />
                                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                                    Send Call for Quotation
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEmailModal({ open: false, vendor: null, email: '', notes: '', sending: false })}
                                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="p-4 space-y-3 text-xs">
                            <div>
                                <label className="text-slate-500 font-semibold block mb-1">Vendor</label>
                                <div className="p-2 bg-slate-50 dark:bg-slate-800 rounded-lg font-medium text-slate-800 dark:text-slate-200">
                                    {emailModal.vendor?.name}
                                </div>
                            </div>
                            <div>
                                <label className="text-slate-500 font-semibold block mb-1">Recipient Email *</label>
                                <input
                                    type="email"
                                    className="input text-xs w-full"
                                    placeholder="vendor@example.com"
                                    value={emailModal.email}
                                    onChange={e => setEmailModal(prev => ({ ...prev, email: e.target.value }))}
                                />
                            </div>
                            <div>
                                <label className="text-slate-500 font-semibold block mb-1">Submission Deadline</label>
                                <div className="p-2 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 rounded-lg font-medium">
                                    {formatDate(lastDateToSubmit)}
                                </div>
                            </div>
                            <div>
                                <label className="text-slate-500 font-semibold block mb-1">Additional Notes / Instructions</label>
                                <textarea
                                    className="input text-xs w-full min-h-[80px]"
                                    placeholder="Add any specific requirements, delivery timeline, or instructions..."
                                    value={emailModal.notes}
                                    onChange={e => setEmailModal(prev => ({ ...prev, notes: e.target.value }))}
                                />
                            </div>
                        </div>
                        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2 bg-slate-50/50 dark:bg-slate-900/50">
                            <button
                                type="button"
                                onClick={() => setEmailModal({ open: false, vendor: null, email: '', notes: '', sending: false })}
                                className="btn btn-secondary text-xs"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleSendCallQuotationEmail}
                                disabled={emailModal.sending || !emailModal.email?.trim()}
                                className="btn btn-primary text-xs flex items-center gap-1.5"
                            >
                                <Mail className="w-3.5 h-3.5" />
                                {emailModal.sending ? 'Sending...' : 'Send Quotation Email'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Add Quotation Modal */}
            {
                showQuotationModal && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4">
                        <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                            <div className="p-6 border-b flex items-center justify-between">
                                <h2 className="text-lg font-semibold">Add Vendor Quotation</h2>
                                <button onClick={() => setShowQuotationModal(false)} className="text-slate-400 hover:text-slate-600">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                            <form onSubmit={handleAddQuotation} className="p-6 space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="label">Vendor *</label>
                                        <select
                                            value={quotationForm.vendorId}
                                            onChange={(e) => setQuotationForm({ ...quotationForm, vendorId: e.target.value })}
                                            className="input"
                                            required
                                        >
                                            <option value="">Select vendor...</option>
                                            {vendors.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="label">Quotation Number</label>
                                        <input
                                            type="text"
                                            value={quotationForm.quotationNumber}
                                            onChange={(e) => setQuotationForm({ ...quotationForm, quotationNumber: e.target.value })}
                                            className="input"
                                        />
                                    </div>
                                    <div>
                                        <label className="label">Quotation Date</label>
                                        <input
                                            type="date"
                                            value={quotationForm.quotationDate}
                                            onChange={(e) => setQuotationForm({ ...quotationForm, quotationDate: e.target.value })}
                                            className="input"
                                        />
                                    </div>
                                    <div>
                                        <label className="label">Valid Until</label>
                                        <input
                                            type="date"
                                            value={quotationForm.validUntil}
                                            onChange={(e) => setQuotationForm({ ...quotationForm, validUntil: e.target.value })}
                                            className="input"
                                        />
                                    </div>
                                </div>

                                {/* Item Prices */}
                                <div>
                                    <label className="label">Item Prices</label>
                                    <div className="space-y-2">
                                        {quotationForm.items.map((item, idx) => (
                                            <div key={item.procurementItemId} className="flex items-center gap-3 p-2 bg-slate-50 rounded">
                                                <span className="flex-1 text-sm">{item.itemName}</span>
                                                <span className="text-sm text-slate-500">Qty: {item.quantity}</span>
                                                <div className="w-32">
                                                    <input
                                                        type="number"
                                                        value={item.unitPrice}
                                                        onChange={(e) => {
                                                            const newItems = [...quotationForm.items];
                                                            newItems[idx].unitPrice = e.target.value;
                                                            setQuotationForm({ ...quotationForm, items: newItems });
                                                        }}
                                                        className="input text-sm"
                                                        placeholder={`Unit ${currencySymbol}`}
                                                        step="0.01"
                                                    />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="flex justify-end gap-2 pt-4">
                                    <button type="button" onClick={() => setShowQuotationModal(false)} className="btn btn-secondary">
                                        Cancel
                                    </button>
                                    <button type="submit" className="btn btn-primary">
                                        Add Quotation
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )
            }
            {/* Multi-Source Cloud Vault PDF Picker Modal for Letter (Step 1) */}
            <MultiSourcePdfPickerModal
                isOpen={showCloudPicker}
                onClose={() => setShowCloudPicker(false)}
                onSelectPdf={(doc) => {
                    setCloudSelectedDoc(doc);
                    setShowCloudPicker(false);
                    toast.success(`Selected "${doc.name}" from Cloud Vault`);
                }}
            />

            {/* Multi-Source Cloud Vault PDF Picker Modal for PO (Step 9) */}
            <MultiSourcePdfPickerModal
                isOpen={showPoCloudPicker}
                onClose={() => setShowPoCloudPicker(false)}
                onSelectPdf={(doc) => {
                    setPoCloudDoc(doc);
                    setShowPoCloudPicker(false);
                    toast.success(`Selected PO "${doc.name}" from Cloud Vault`);
                }}
            />

            {/* Multi-Source Cloud Vault PDF Picker Modal for Extra CFQ Conditions (Step 4) */}
            <MultiSourcePdfPickerModal
                isOpen={showCfqCloudPicker}
                onClose={() => setShowCfqCloudPicker(false)}
                onSelectPdf={(doc) => {
                    setCfqCloudDoc(doc);
                    setShowCfqCloudPicker(false);
                    toast.success(`Selected "${doc.name}" from Cloud Vault`);
                }}
            />

            {/* Scanning Item Modal for Received Hardware Verification (Step 11) */}
            <ScanningItemModal
                key={scanningItemModal.item?.id || 'scanning-item-modal'}
                isOpen={scanningItemModal.isOpen}
                item={scanningItemModal.item}
                expectedQty={scanningItemModal.expectedQty}
                initialSerials={scanningItemModal.item ? (receivedItems[scanningItemModal.item.id]?.serialNumbers || []) : []}
                initialRemarks={scanningItemModal.item ? (receivedItems[scanningItemModal.item.id]?.remarks || '') : ''}
                initialCondition={scanningItemModal.item ? (receivedItems[scanningItemModal.item.id]?.condition || 'good') : 'good'}
                onClose={() => setScanningItemModal({ isOpen: false, item: null, expectedQty: 1 })}
                onSave={({ serialNumbers, receivedCount, remarks, condition }) => {
                    if (scanningItemModal.item) {
                        const itemId = scanningItemModal.item.id;
                        setReceivedItems(prev => ({
                            ...prev,
                            [itemId]: {
                                ...(prev[itemId] || {}),
                                received: receivedCount,
                                serialNumbers,
                                remarks,
                                condition
                            }
                        }));
                        toast.success(`Verified ${serialNumbers.length} serials for ${scanningItemModal.item.itemName}`);
                    }
                }}
            />

            {/* Lab Inventory Picker Modal for Step 3 Device Catalog Linking */}
            <LabInventoryPickerModal
                isOpen={showInventoryPicker}
                onClose={() => setShowInventoryPicker(false)}
                onSelectDevice={handleSelectInventoryDevice}
            />
        </div >
    );
}
