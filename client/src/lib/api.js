import axios from 'axios';
import { useAuthStore, useLanguageStore } from './store';

const api = axios.create({
    baseURL: '/api',
    headers: { 'Content-Type': 'application/json' },
    timeout: 120000,
});

// Concurrency state for token refresh queue
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
    failedQueue.forEach(prom => {
        if (error) {
            prom.reject(error);
        } else {
            prom.resolve(token);
        }
    });
    failedQueue = [];
};

// Request interceptor to add auth token and session header
api.interceptors.request.use((config) => {
    const { accessToken, selectedSessionId } = useAuthStore.getState();
    const url = config.url || '';

    // Do not attach stale Authorization headers to public/auth endpoints
    const isPublicAuthEndpoint =
        url.includes('/auth/login') ||
        url.includes('/auth/admin-login') ||
        url.includes('/auth/register') ||
        url.includes('/auth/login-with-pin') ||
        url.includes('/auth/reset-admin-password') ||
        url.includes('/auth/refresh') ||
        url.includes('/pin/reset-') ||
        url.includes('/pin/login-') ||
        url.includes('/pin/security-questions/lookup');

    if (accessToken && !isPublicAuthEndpoint) {
        config.headers.Authorization = `Bearer ${accessToken}`;
    }
    // Include selected academic session for session-scoped data
    if (selectedSessionId) {
        config.headers['X-Academic-Session'] = selectedSessionId;
    }
    // Include active language & regional locale preferences for localized API/exports
    const langState = useLanguageStore.getState?.();
    if (langState) {
        if (langState.language) config.headers['Accept-Language'] = langState.language;
        if (langState.locale) config.headers['X-Locale'] = langState.locale;
        if (langState.timezone) config.headers['X-Timezone'] = langState.timezone;
        if (langState.currency) config.headers['X-Currency'] = langState.currency;
    }
    return config;
});

// Response interceptor for token refresh
api.interceptors.response.use(
    (response) => response,
    async (error) => {
        const originalRequest = error.config;

        if (!originalRequest) {
            return Promise.reject(error);
        }

        const url = originalRequest.url || '';

        // NEVER attempt token refresh on auth endpoints (login, register, pin-login, refresh itself, logout, pin reset)
        const isAuthEndpoint =
            url.includes('/auth/login') ||
            url.includes('/auth/admin-login') ||
            url.includes('/auth/refresh') ||
            url.includes('/auth/register') ||
            url.includes('/auth/login-with-pin') ||
            url.includes('/auth/reset-admin-password') ||
            url.includes('/auth/logout') ||
            url.includes('/pin/reset-') ||
            url.includes('/pin/login-') ||
            url.includes('/pin/security-questions/lookup');

        if (error.response?.status === 401 && !originalRequest._retry && !isAuthEndpoint) {
            originalRequest._retry = true;

            const refreshToken = useAuthStore.getState().refreshToken;

            // If no refresh token exists, do not attempt to call refresh
            if (!refreshToken) {
                if (typeof window !== 'undefined' && window.location.pathname !== '/login' && window.location.pathname !== '/register' && window.location.pathname !== '/adminmoslogin') {
                    useAuthStore.getState().logout();
                    window.location.href = '/login';
                }
                return Promise.reject(error);
            }

            if (isRefreshing) {
                // If refresh is already in-flight, queue this request
                return new Promise((resolve, reject) => {
                    failedQueue.push({ resolve, reject });
                })
                    .then((token) => {
                        if (originalRequest.headers) {
                            originalRequest.headers.Authorization = `Bearer ${token}`;
                        }
                        return api(originalRequest);
                    })
                    .catch((err) => Promise.reject(err));
            }

            isRefreshing = true;

            try {
                const { data } = await axios.post('/api/auth/refresh', { refreshToken }, {
                    headers: { 'Content-Type': 'application/json' },
                    timeout: 30000
                });

                const newAccessToken = data?.data?.accessToken;
                const newRefreshToken = data?.data?.refreshToken || refreshToken;

                if (!newAccessToken) {
                    throw new Error('No access token returned from refresh');
                }

                useAuthStore.getState().setAuth(
                    useAuthStore.getState().user,
                    newAccessToken,
                    newRefreshToken
                );

                if (originalRequest.headers) {
                    originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
                }

                processQueue(null, newAccessToken);
                return api(originalRequest);
            } catch (refreshError) {
                processQueue(refreshError, null);
                useAuthStore.getState().logout();

                // Only redirect to login if not already on the login, register, or admin login page
                if (typeof window !== 'undefined' && window.location.pathname !== '/login' && window.location.pathname !== '/register' && window.location.pathname !== '/adminmoslogin') {
                    window.location.href = '/login';
                }
                return Promise.reject(refreshError);
            } finally {
                isRefreshing = false;
            }
        }

        return Promise.reject(error);
    }
);

// Auth API
export const authAPI = {
    login: (email, password) => api.post('/auth/login', { email, password }),
    adminLogin: (email, password) => api.post('/auth/admin-login', { email, password }),
    register: (data) => api.post('/auth/register', data),
    logout: () => api.post('/auth/logout'),
    getMe: () => api.get('/auth/me'),
    changePassword: (data) => api.put('/auth/password', data),
    updateProfile: (data) => api.put('/auth/profile', data),
    resetWithPin: (data) => api.post('/pin/reset-with-pin', data),
    resetWithBackupCode: (data) => api.post('/pin/reset-with-backup-code', data),
    loginWithBackupCode: (data) => api.post('/pin/login-with-backup-code', data),
    getSecurityQuestionsList: () => api.get('/pin/security-questions/list'),
    lookupSecurityQuestion: (email) => api.post('/pin/security-questions/lookup', { email }),
    setupSecurityQuestion: (data) => api.post('/pin/security-questions/setup', data),
    resetWithSecurityQuestion: (data) => api.post('/pin/reset-with-security-question', data),
};

// Files API - Cloudinary uploads
export const filesAPI = {
    getStatus: () => api.get('/files/status'),
    upload: (file) => {
        const formData = new FormData();
        formData.append('file', file);
        return api.post('/files/upload', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
    },
    delete: (fileId) => api.delete(`/files/${fileId}`),
};

// Documents API - PDF, DOCX, XLS management
export const documentsAPI = {
    getAll: (params) => api.get('/documents', { params }),
    getById: (id) => api.get(`/documents/${id}`),
    upload: (file, data, onProgress) => {
        const formData = new FormData();
        formData.append('file', file);
        if (data.name) formData.append('name', data.name);
        if (data.description) formData.append('description', data.description);
        if (data.category) formData.append('category', data.category);
        if (data.isPublic) formData.append('isPublic', data.isPublic);
        if (data.folderId) formData.append('folderId', data.folderId);
        if (data.overwrite) formData.append('overwrite', data.overwrite);
        if (data.existingDocumentId) formData.append('existingDocumentId', data.existingDocumentId);
        return api.post('/documents', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
            onUploadProgress: onProgress ? (progressEvent) => {
                const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
                onProgress(percent, progressEvent.loaded, progressEvent.total);
            } : undefined
        });
    },
    update: (id, data) => api.put(`/documents/${id}`, data),
    delete: (id) => api.delete(`/documents/${id}`),
    getPublic: (id) => api.get(`/documents/${id}/public`),
    getFileContent: (id) => api.get(`/documents/${id}/file`, { responseType: 'text', transformResponse: [(data) => data] }),
    // Document sharing
    share: (id, data) => api.post(`/documents/${id}/share`, data),
    getShared: (params) => api.get('/documents/shared', { params }),
    getShares: (id) => api.get(`/documents/${id}/shares`),
    removeShare: (shareId) => api.delete(`/documents/shares/${shareId}`),
    getAnalytics: (id) => api.get(`/documents/${id}/analytics`),
    // Bulk Actions
    bulkCopy: (documentIds, targetFolderId) => api.post('/documents/bulk-copy', { documentIds, targetFolderId }),
    bulkDelete: (documentIds) => api.post('/documents/bulk-delete', { documentIds }),
    // Trash / Recycle Bin
    getTrash: () => api.get('/documents/trash'),
    restore: (id) => api.post(`/documents/${id}/restore`),
    permanentDelete: (id) => api.delete(`/documents/${id}/permanent`),
    // Universal Document Converter
    convertFile: (formData) => api.post('/documents/convert', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    getConversionStatus: (jobId) => api.get(`/documents/convert/status/${jobId}`),
    saveConvertedToDocs: (jobId, data) => api.post(`/documents/convert/save-to-documents/${jobId}`, data),
    getRecentConversions: (limit) => api.get('/documents/convert/recent', { params: { limit } }),
};

// Office Suite API - Word Documents & Excel Spreadsheets
export const officeAPI = {
    getAll: (params) => api.get('/office/documents', { params }),
    getById: (id) => api.get(`/office/documents/${id}`),
    create: (data) => api.post('/office/documents', data),
    update: (id, data) => api.put(`/office/documents/${id}`, data),
    delete: (id) => api.delete(`/office/documents/${id}`),
    exportDoc: (id, format) => api.post(`/office/documents/${id}/export`, { format }, { responseType: 'blob' }),
    getRevisions: (id) => api.get(`/office/documents/${id}/revisions`),
    createRevision: (id, summary) => api.post(`/office/documents/${id}/revisions`, { summary }),
};

// Storage API - Quota management
export const storageAPI = {
    getUsage: () => api.get('/storage/usage'),
    getUsers: () => api.get('/storage/users'),
    setQuota: (userId, quotaMb) => api.put(`/storage/users/${userId}/quota`, { quotaMb }),
    setBulkQuota: (data) => api.put('/storage/users/bulk-quota', data),
    recalculate: () => api.post('/storage/recalculate'),
    // Default quotas by role
    getDefaults: () => api.get('/storage/defaults'),
    setDefaultForRole: (role, quotaMb) => api.put('/storage/defaults', { role, quotaMb }),
    applyDefaults: (studentQuotaMb, instructorQuotaMb) => api.post('/storage/apply-defaults', { studentQuotaMb, instructorQuotaMb }),
    getSummary: () => api.get('/storage/summary'),
    getEmailStatus: () => api.get('/storage/email-status'),
    testEmail: () => api.post('/storage/test-email'),
    sendQuotaReport: (data = {}) => api.post('/storage/send-quota-report', data),
};

// Folders API - Document folder management
export const foldersAPI = {
    getAll: (parentIdOrParams) => {
        // Support either parentId string or params object
        const params = typeof parentIdOrParams === 'object'
            ? parentIdOrParams
            : parentIdOrParams ? { parentId: parentIdOrParams } : {};
        return api.get('/folders', { params });
    },
    getById: (id) => api.get(`/folders/${id}`),
    create: (data) => api.post('/folders', data),
    update: (id, data) => api.put(`/folders/${id}`, data),
    delete: (id) => api.delete(`/folders/${id}`),
    moveDocuments: (folderId, documentIds) => api.post(`/folders/${folderId}/move-documents`, { documentIds }),
    copy: (folderId, targetFolderId) => api.post(`/folders/${folderId}/copy`, { targetFolderId }),
    bulkMove: (folderIds, targetFolderId) => api.post('/folders/bulk-move', { folderIds, targetFolderId }),
    // Folder sharing
    share: (id, targets, message, expiresAt, permission) => api.post(`/folders/${id}/share`, { targets, message, expiresAt, permission }),
    getShares: (id) => api.get(`/folders/${id}/shares`),
    removeShare: (id, shareId) => api.delete(`/folders/${id}/shares/${shareId}`),
};

// Devices API - for camera, mic, speaker testing
export const devicesAPI = {
    getTestStatus: () => api.get('/devices/test-status'),
    testCamera: (data) => api.post('/devices/test-camera', data),
    testMic: (data) => api.post('/devices/test-mic', data),
    testSpeaker: (data) => api.post('/devices/test-speaker', data),
    testAll: (data) => api.post('/devices/test-all', data),
};

// Compiler API
export const compilerAPI = {
    execute: (data, config = {}) => api.post('/compiler/execute', data, config),
    generateDiagram: (data) => api.post('/compiler/generate-diagram', data),
    getLanguages: () => api.get('/compiler/languages'),
    getWorkspace: (params) => api.get('/compiler/workspace', { params }),
    saveWorkspace: (data) => api.post('/compiler/workspace', data),
    resetDatabase: () => api.post('/compiler/reset-db'),
    getDbSchema: () => api.get('/compiler/db-schema'),
    getStudents: () => api.get('/compiler/students'),
    getEngineConfig: () => api.get('/compiler/engine/config'),
    updateEngineConfig: (data) => api.post('/compiler/engine/config', data),
    getStudentsInspection: () => api.get('/compiler/students-inspection'),
    getStudentWorkspace: (studentId) => api.get(`/compiler/student-workspace/${studentId}`),
    submitStudentReview: (studentId, data) => api.post(`/compiler/student-workspace/${studentId}/review`, data),
    generateStudentAiReview: (studentId, data) => api.post(`/compiler/student-workspace/${studentId}/ai-review`, data),
    bulkAiReview: (data) => api.post('/compiler/students-bulk-ai-review', data),
    getMyReview: () => api.get('/compiler/my-review'),
    exportBundle: (data) => api.post('/compiler/export-bundle', data, { responseType: 'blob' }),
    debugTrace: (data) => api.post('/compiler/debug-trace', data)
};

export const assignmentsAPI = {
    getAll: (params) => api.get('/assignments', { params }),
    getById: (id) => api.get(`/assignments/${id}`),
    create: (data) => api.post('/assignments', data),
    update: (id, data) => api.put(`/assignments/${id}`, data),
    publish: (id) => api.post(`/assignments/${id}/publish`),
    addTarget: (id, data) => api.post(`/assignments/${id}/targets`, data),
    removeTarget: (targetId) => api.delete(`/assignments/targets/${targetId}`),
    uploadFiles: (id, files) => {
        const formData = new FormData();
        files.forEach((file) => formData.append('files', file));
        return api.post(`/assignments/${id}/files`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
    },
    // PDF attachment
    uploadPdf: (id, file) => {
        const formData = new FormData();
        formData.append('pdf', file);
        return api.post(`/assignments/${id}/pdf`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
    },
    removePdf: (id) => api.delete(`/assignments/${id}/pdf`),
    delete: (id) => api.delete(`/assignments/${id}`),
};

// Submissions API
export const submissionsAPI = {
    getAll: (params) => api.get('/submissions', { params }),
    getById: (id) => api.get(`/submissions/${id}`),
    getMySubmissions: (params) => api.get('/submissions/my', { params }),
    getPendingReview: (params) => api.get('/submissions/pending', { params }),
    create: (data) => {
        const formData = new FormData();
        Object.keys(data).forEach((key) => {
            if (key === 'files') {
                data.files.forEach((file) => formData.append('attachments', file));
            } else {
                formData.append(key, data[key]);
            }
        });
        return api.post('/submissions', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
    },
    update: (id, data) => {
        const formData = new FormData();
        Object.keys(data).forEach((key) => {
            if (key === 'files') {
                data.files.forEach((file) => formData.append('attachments', file));
            } else if (data[key] !== undefined && data[key] !== null) {
                formData.append(key, data[key]);
            }
        });
        return api.put(`/submissions/${id}`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
    },
    updateStatus: (id, status, remarks) => api.put(`/submissions/${id}/status`, { status, remarks }),
};

// Viva API
export const meetingAPI = {
    getSessions: (params) => api.get('/meetings/sessions', { params }),
    getSession: (id) => api.get(`/meetings/sessions/${id}`),
    scheduleSession: (data) => api.post('/meetings/sessions', data),
    scheduleStandaloneSession: (data) => api.post('/meetings/sessions/schedule', data),
    startSession: (id) => api.put(`/meetings/sessions/${id}/start`),
    completeSession: (id, data) => api.put(`/meetings/sessions/${id}/complete`, data),
    getQuestions: (params) => api.get('/meetings/questions', { params }),
    addQuestion: (data) => api.post('/meetings/questions', data),
    getAvailableStudents: (params) => api.get('/meetings/available-students', { params }),
    // Waiting room
    joinSession: (id) => api.post(`/meetings/sessions/${id}/join`),
    getParticipants: (id) => api.get(`/meetings/sessions/${id}/participants`),
    getMyStatus: (id) => api.get(`/meetings/sessions/${id}/my-status`),
    admitParticipant: (sessionId, participantId) => api.put(`/meetings/sessions/${sessionId}/admit/${participantId}`),
    rejectParticipant: (sessionId, participantId) => api.put(`/meetings/sessions/${sessionId}/reject/${participantId}`),
    admitAll: (id) => api.put(`/meetings/sessions/${id}/admit-all`),
    leaveSession: (id) => api.put(`/meetings/sessions/${id}/leave`),
    // Time management
    getTimeStatus: (id) => api.get(`/meetings/sessions/${id}/time-status`),
    autoStart: (id) => api.put(`/meetings/sessions/${id}/auto-start`),
    autoEnd: (id) => api.put(`/meetings/sessions/${id}/auto-end`),
    checkAutoStart: () => api.get('/meetings/sessions/check-auto-start'),
    markMissed: (id, reason) => api.put(`/meetings/sessions/${id}/mark-missed`, { reason }),
    cleanupExpired: () => api.get('/meetings/sessions/cleanup-expired'),
    // Recording
    uploadRecording: (id, file, duration) => {
        const formData = new FormData();
        formData.append('recording', file);
        formData.append('duration', duration || 0);
        return api.post(`/meetings/sessions/${id}/recording`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
    },
    clearAllMeetings: () => api.delete('/meetings/clear-all'),
    createDemoTestMeeting: () => api.post('/meetings/create-demotest'),
    getRecordingUrl: (filename) => `${(process.env.NEXT_PUBLIC_API_URL || '/api').replace(/\/$/, '')}/meetings/recordings/${filename}`,
    updateSession: (id, data) => api.put(`/meetings/sessions/${id}`, data),
    sendInvite: (id, data) => api.post(`/meetings/sessions/${id}/invite`, data),
    searchTargets: (params) => api.get('/meetings/search-targets', { params }),
};

// Grades API
export const gradesAPI = {
    getAll: (params) => api.get('/grades', { params }),
    getById: (id) => api.get(`/grades/${id}`),
    create: (data) => api.post('/grades', data),
    grade: (submissionId, data) => api.post('/grades', { submissionId, ...data }),
    update: (id, data) => api.put(`/grades/${id}`, data),
    publish: (id) => api.post(`/grades/${id}/publish`),
    getHistory: (id) => api.get(`/grades/${id}/history`),
    getFinalMarks: (params) => api.get('/grades/final-marks', { params }),
    calculateFinalMarks: (data) => api.post('/grades/final-marks/calculate', data),
};

// Classes API
export const classesAPI = {
    getAll: (params) => api.get('/classes', { params }),
    getById: (id) => api.get(`/classes/${id}`),
    getStudents: (id) => api.get(`/classes/${id}/students`),
    getGroups: (id) => api.get(`/classes/${id}/groups`),
    create: (data) => api.post('/classes', data),
    update: (id, data) => api.put(`/classes/${id}`, data),
    delete: (id) => api.delete(`/classes/${id}`),
    enroll: (id, data) => api.post(`/classes/${id}/enroll`, data),
    createGroup: (id, data) => api.post(`/classes/${id}/groups`, data),
    autoGenerateGroups: (id) => api.post(`/classes/${id}/groups/auto-generate`),
    autoAssignPcs: (id) => api.post(`/classes/${id}/groups/auto-assign-pcs`),
    deleteGroup: (classId, groupId) => api.delete(`/classes/${classId}/groups/${groupId}`),
    updateGroup: (classId, groupId, data) => api.put(`/classes/${classId}/groups/${groupId}`, data),
    assignPcToGroup: (groupId, pcId) => api.put(`/labs/groups/${groupId}/assign-pc`, { pcId }),
    addGroupMember: (classId, groupId, studentId) => api.post(`/classes/${classId}/groups/${groupId}/members`, { studentId }),
    removeGroupMember: (classId, groupId, studentId) => api.delete(`/classes/${classId}/groups/${groupId}/members/${studentId}`),
    getUngroupedStudents: (classId) => api.get(`/classes/${classId}/ungrouped-students`),
    setGroupLeader: (classId, groupId, studentId) => api.put(`/classes/${classId}/groups/${groupId}/leader`, { studentId }),
};

// Labs API
export const labsAPI = {
    getAll: () => api.get('/labs'),
    getById: (id) => api.get(`/labs/${id}`),
    create: (data) => api.post('/labs', data),
    update: (id, data) => api.put(`/labs/${id}`, data),
    updateStatus: (id, data) => api.put(`/labs/${id}/status`, data),
    getMaintenanceHistory: (id) => api.get(`/labs/${id}/maintenance-history`),
    getEventHistory: (id, eventType, limit) => api.get(`/labs/${id}/event-history`, { params: { eventType, limit } }),
    delete: (id) => api.delete(`/labs/${id}`),
    // Item types & GeM parameters
    getItemTypes: () => api.get('/labs/item-types'),
    getGemGoldenParameters: () => api.get('/labs/gem-golden-parameters'),
    // Items (inventory)
    getItems: (labId, type) => api.get(`/labs/${labId}/items`, { params: type ? { type } : {} }),
    getAllPCs: () => api.get('/labs/items/pcs'),
    getAllItems: () => api.get('/labs/items/all'),
    createItem: (labId, data) => api.post(`/labs/${labId}/items`, data),
    updateItem: (labId, itemId, data) => api.put(`/labs/${labId}/items/${itemId}`, data),
    deleteItem: (labId, itemId) => api.delete(`/labs/${labId}/items/${itemId}`),
    // Reports
    getInventoryReports: () => api.get('/labs/inventory-reports'),
    getMaintenanceSummary: (period = 'month') => api.get('/labs/maintenance-summary', { params: { period } }),
    // Image upload
    uploadImage: (file) => {
        const formData = new FormData();
        formData.append('file', file);
        return api.post('/labs/upload-image', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
    },
    // Import history
    getImportHistory: () => api.get('/labs/import-history'),
    saveImportHistory: (labId, data) => api.post(`/labs/${labId}/import-history`, data),
    // Item Maintenance history (for inventory items, not labs)
    getItemMaintenanceHistory: (itemId) => api.get(`/labs/items/${itemId}/maintenance`),
    addItemMaintenanceRecord: (itemId, data) => api.post(`/labs/items/${itemId}/maintenance`, data),
    // Group assignment
    assignPcToGroup: (groupId, pcId) => api.put(`/labs/groups/${groupId}/assign-pc`, { pcId }),
    // Equipment Shifting
    createShiftRequest: (itemId, toLabId, reason) => api.post('/labs/shift-requests', { itemId, toLabId, reason }),
    bulkShiftRequest: (itemIds, toLabId, reason) => api.post('/labs/shift-requests/bulk', { itemIds, toLabId, reason }),
    getShiftRequests: (params) => api.get('/labs/shift-requests', { params }),
    approveShiftRequest: (requestId, adminNotes) => api.put(`/labs/shift-requests/${requestId}/approve`, { adminNotes }),
    rejectShiftRequest: (requestId, adminNotes) => api.put(`/labs/shift-requests/${requestId}/reject`, { adminNotes }),
    completeShiftRequest: (requestId, notes) => api.put(`/labs/shift-requests/${requestId}/complete`, { notes }),
    getItemShiftHistory: (itemId) => api.get(`/labs/items/${itemId}/shift-history`),
    // Laptop Issuances
    getLaptopIssuances: (params) => api.get('/labs/laptop-issuances', { params }),
    getAvailableLaptops: () => api.get('/labs/laptops/available'),
    getStaffMembers: () => api.get('/labs/staff-members'),
    issueLaptop: (data) => api.post('/labs/laptop-issuances', data),
    returnLaptop: (id, data) => api.put(`/labs/laptop-issuances/${id}/return`, data),
    getIssuanceVoucher: (id) => api.get(`/labs/laptop-issuances/${id}/voucher`),
    // Classroom Hardware Loan Vouchers (Panels, Tabs, OPS & Accessories)
    getClassroomLoanVouchers: () => api.get('/labs/classroom-loan-vouchers'),
    createClassroomLoanVoucher: (data) => api.post('/labs/classroom-loan-vouchers', data),
    updateClassroomLoanVoucher: (id, data) => api.put(`/labs/classroom-loan-vouchers/${id}`, data),
    deleteClassroomLoanVoucher: (id) => api.delete(`/labs/classroom-loan-vouchers/${id}`),
    getClassroomMappings: () => api.get('/labs/classroom-mapping'),
    getInventoryDevices: (params) => api.get('/labs/inventory-devices', { params }),
    // List all items across all labs
    listAllItems: () => api.get('/labs/items/all'),
};

// Users API
export const usersAPI = {
    getAll: (params) => api.get('/users', { params }),
    getById: (id) => api.get(`/users/${id}`),
    create: (data) => api.post('/users', data),
    update: (id, data) => api.put(`/users/${id}`, data),
    delete: (id) => api.delete(`/users/${id}`),
    searchStudents: (query) => api.get('/users/search/students', { params: { query } }),
};

// Dashboard API
export const dashboardAPI = {
    getStats: () => api.get('/dashboard/stats'),
    getActivity: () => api.get('/dashboard/activity'),
    getDeadlines: () => api.get('/dashboard/deadlines'),
    getHealth: () => api.get('/dashboard/health'),
    getCalendar: (month, year) => api.get('/dashboard/calendar', { params: { month, year } }),
    getSiteUpdate: () => api.get('/dashboard/site-update'),
    getAllSiteUpdates: () => api.get('/dashboard/site-updates'),
    addSiteUpdate: (data) => api.post('/dashboard/site-updates', data),
    getStudentProfile: () => api.get('/dashboard/student-profile'),
};

// Reports API
export const reportsAPI = {
    getStudentProgress: (studentId) => api.get(`/reports/student-progress/${studentId}`),
    getClassSummary: (classId, params) => api.get(`/reports/class-summary/${classId}`, { params }),
    getAssignmentAnalytics: (assignmentId) => api.get(`/reports/assignment-analytics/${assignmentId}`),
    getColumns: () => api.get('/reports/columns'),
    generateCustom: (data) => api.post('/reports/custom-generate', data),
    sendEmail: (data) => api.post('/reports/send-email', data),
};

// Notifications API
export const notificationsAPI = {
    getAll: (params) => api.get('/notifications', { params }),
    markAsRead: (id) => api.put(`/notifications/${id}/read`),
    markAllAsRead: () => api.put('/notifications/read-all'),
    getUnreadCount: () => api.get('/notifications/unread-count'),
};

// Profile API
export const profileAPI = {
    get: () => api.get('/auth/me'),
    update: (data) => api.put('/auth/profile', data),
    updatePassword: (data) => api.put('/auth/password', data),
    uploadAvatar: (file) => {
        const formData = new FormData();
        formData.append('avatar', file);
        return api.post('/auth/avatar', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
    },
};

// Grade Scales API
export const gradeScalesAPI = {
    getAll: () => api.get('/grade-scales'),
    getAllIncludingInactive: () => api.get('/grade-scales/all'),
    getHistory: (params) => api.get('/grade-scales/history', { params }),
    create: (data) => api.post('/grade-scales', data),
    update: (id, data) => api.put(`/grade-scales/${id}`, data),
    delete: (id) => api.delete(`/grade-scales/${id}`),
    reset: () => api.post('/grade-scales/reset'),
};

// Academic Years API
export const academicYearsAPI = {
    getAll: (params) => api.get('/academic-years', { params }),
    getCurrent: () => api.get('/academic-years/current'),
    create: (data) => api.post('/academic-years', data),
    update: (id, data) => api.put(`/academic-years/${id}`, data),
    delete: (id) => api.delete(`/academic-years/${id}`),
    setCurrent: (id) => api.put(`/academic-years/${id}/set-current`),
};

// Admin API (Student import/export)
export const adminAPI = {
    getStats: () => api.get('/admin/stats'),
    importStudents: (file) => {
        const formData = new FormData();
        formData.append('file', file);
        return api.post('/admin/students/import', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
    },
    exportStudentsCSV: (params) => api.get('/admin/students/export/csv', {
        params,
        responseType: 'blob'
    }),
    exportStudentsPDF: (params) => api.get('/admin/students/export/pdf', {
        params,
        responseType: 'blob'
    }),
    downloadTemplate: () => api.get('/admin/students/template', {
        responseType: 'blob'
    }),
    bulkAssignStudents: (studentIds, classId) => api.post('/admin/students/bulk-assign', {
        studentIds, classId
    }),
    generatePin: (userId) => api.post(`/pin/${userId}/generate-pin`),
    generateBackupCodes: (userId) => api.post(`/pin/backup-codes/${userId}/generate`),
    bulkGenerateBackupCodes: (userIds) => api.post('/pin/backup-codes/bulk-generate', { userIds }),
    getBackupCodesStatus: (userId) => api.get(`/pin/backup-codes/${userId}/status`),
};

// Audit Logs API
export const auditAPI = {
    getLogs: (params) => api.get('/audit/logs', { params }),
    getStats: () => api.get('/audit/stats'),
    getEntityLogs: (entityType, entityId) => api.get(`/audit/logs/entity/${entityType}/${entityId}`),
    getActions: () => api.get('/audit/actions'),
};

// Tickets API
export const ticketsAPI = {
    getAll: (params) => api.get('/tickets', { params }),
    getById: (id) => api.get(`/tickets/${id}`),
    create: (data) => api.post('/tickets', data),
    update: (id, data) => api.put(`/tickets/${id}`, data),
    resolve: (id, resolutionNotes) => api.put(`/tickets/${id}/resolve`, { resolutionNotes }),
    close: (id) => api.put(`/tickets/${id}/close`),
    delete: (id) => api.delete(`/tickets/${id}`),
    addComment: (id, content) => api.post(`/tickets/${id}/comments`, { content }),
    getStats: () => api.get('/tickets/stats'),
    getIssueTypes: (category) => api.get('/tickets/issue-types', { params: category ? { category } : {} }),
};

// Procurement API
export const procurementAPI = {
    // Vendors
    getVendors: () => api.get('/procurement/vendors'),
    createVendor: (data) => api.post('/procurement/vendors', data),
    updateVendor: (id, data) => api.put(`/procurement/vendors/${id}`, data),
    deleteVendor: (id) => api.delete(`/procurement/vendors/${id}`),
    // Requests
    getRequests: (params) => api.get('/procurement/requests', { params }),
    getRequest: (id) => api.get(`/procurement/requests/${id}`),
    createRequest: (data) => api.post('/procurement/requests', data),
    updateRequest: (id, data) => api.put(`/procurement/requests/${id}`, data),
    addItem: (requestId, data) => api.post(`/procurement/requests/${requestId}/items`, data),
    updateItem: (requestId, itemId, data) => api.put(`/procurement/requests/${requestId}/items/${itemId}`, data),
    removeItem: (requestId, itemId) => api.delete(`/procurement/requests/${requestId}/items/${itemId}`),
    emailCallQuotation: (requestId, data) => api.post(`/procurement/requests/${requestId}/email-call-quotation`, data),
    // Quotations
    addQuotation: (requestId, data) => api.post(`/procurement/requests/${requestId}/quotations`, data),
    updateQuotation: (requestId, quotationId, data) => api.put(`/procurement/requests/${requestId}/quotations/${quotationId}`, data),
    // Approval
    approveRequest: (requestId, approvedItems, approvedTotal) => api.post(`/procurement/requests/${requestId}/approve`, { approvedItems, approvedTotal }),
    // Print data
    getPrintData: (requestId) => api.get(`/procurement/requests/${requestId}/print`),
    // Staff & Committee
    getStaff: () => api.get('/procurement/staff'),
    addCommitteeMember: (requestId, data) => api.post(`/procurement/requests/${requestId}/committee`, data),
    removeCommitteeMember: (requestId, memberId) => api.delete(`/procurement/requests/${requestId}/committee/${memberId}`),
    // Combined PDF preview
    getPreviewData: (requestId) => api.get(`/procurement/requests/${requestId}/preview`),
    // Flow stages
    markOrdered: (requestId, data) => api.put(`/procurement/requests/${requestId}/order`, data),
    addBill: (requestId, data) => api.put(`/procurement/requests/${requestId}/bill`, data),
    addPayment: (requestId, data) => api.put(`/procurement/requests/${requestId}/payment`, data),
    markReceived: (requestId, data) => api.put(`/procurement/requests/${requestId}/receive`, data),
    receiveItem: (requestId, itemId, data) => api.post(`/procurement/requests/${requestId}/items/${itemId}/receive`, data),
    getLabs: () => api.get('/procurement/labs'),
    // Step 1: Purchase Letter
    uploadPurchaseLetter: (requestId, data) => api.put(`/procurement/requests/${requestId}/purchase-letter`, data),
    // Step 2: Vendor Requirements
    getVendorRequirements: (requestId) => api.get(`/procurement/requests/${requestId}/vendor-requirements`),
    // Save current step
    saveStep: (requestId, currentStep) => api.put(`/procurement/requests/${requestId}/save-step`, { currentStep }),
    // Step 11: Classroom hardware issuance
    issueClassroomHardware: (requestId, data) => api.post(`/procurement/requests/${requestId}/classroom-issuance`, data),
};

// File Upload API
export const uploadAPI = {
    // Upload a document (PDF/image)
    uploadDocument: (file) => {
        const formData = new FormData();
        formData.append('file', file);
        return api.post('/upload/document', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
    },
    // Upload a video
    uploadVideo: (file) => {
        const formData = new FormData();
        formData.append('file', file);
        return api.post('/upload/video', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
    },
    // Upload to specific procurement field
    uploadProcurementDoc: (requestId, field, file) => {
        const formData = new FormData();
        formData.append('file', file);
        return api.post(`/upload/procurement/${requestId}/${field}`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
    },
    // Upload quotation document
    uploadQuotationDoc: (quotationId, file) => {
        const formData = new FormData();
        formData.append('file', file);
        return api.post(`/upload/quotation/${quotationId}`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
    },
    // Upload vendor quotation document by request ID & vendor ID
    uploadVendorQuotationDoc: (requestId, vendorId, file) => {
        const formData = new FormData();
        formData.append('file', file);
        return api.post(`/upload/procurement/${requestId}/vendor-quotation/${vendorId}`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
    }
};

// School Profile API
export const schoolAPI = {
    getProfile: () => api.get('/schools/profile'),
    updateProfile: (data) => api.put('/schools/profile', data),
    getBranding: () => api.get('/schools/branding'),
    getAcademicYears: () => api.get('/schools/academic-years'),
    uploadLogo: (file) => {
        const formData = new FormData();
        formData.append('file', file);
        return api.post('/upload/document', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
    },
    uploadLetterhead: (file) => {
        const formData = new FormData();
        formData.append('file', file);
        return api.post('/upload/document', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
    }
};

// Timetable API
export const timetableAPI = {
    // Timetable CRUD
    get: (params) => api.get('/timetable', { params }),
    getAll: (params) => api.get('/timetable/all', { params }),
    create: (data) => api.post('/timetable', data),
    update: (id, data) => api.put(`/timetable/${id}`, data),
    
    // Slots
    addSlot: (timetableId, data) => api.post(`/timetable/${timetableId}/slots`, data),
    addSlotsBulk: (timetableId, slots) => api.post(`/timetable/${timetableId}/slots/bulk`, { slots }),
    bulkAddSlots: (timetableId, data) => api.post(`/timetable/${timetableId}/slots/bulk`, Array.isArray(data) ? { slots: data } : data),
    addBulkSlots: (timetableId, data) => api.post(`/timetable/${timetableId}/slots/bulk`, Array.isArray(data) ? { slots: data } : data),
    updateSlot: (slotId, data) => api.put(`/timetable/slots/${slotId}`, data),
    deleteSlot: (slotId) => api.delete(`/timetable/slots/${slotId}`),
    
    // Live period
    getLive: () => api.get('/timetable/live'),
    
    // Teacher schedule
    getTeacherSchedule: (teacherId) => api.get(`/timetable/teacher/${teacherId}`),

    // Period timings
    getGlobalStructure: () => api.get('/timetable/global-structure'),
    updateGlobalPeriodTimings: (data) => api.put('/timetable/global-period-timings', data),
    updatePeriodTimings: (timetableId, data) => api.put(`/timetable/${timetableId}/period-timings`, data),
};

// Calendar API
export const calendarAPI = {
     getEvents: (params) => api.get('/timetable/calendar', { params }),
     addEvent: (data) => api.post('/timetable/calendar', data),
     updateEvent: (id, data) => api.put(`/timetable/calendar/${id}`, data),
     deleteEvent: (id) => api.delete(`/timetable/calendar/${id}`),
     seedPunjabHolidays: (data) => api.post('/timetable/calendar/seed-punjab', data),
     seedWeekendHolidays: (data) => api.post('/timetable/calendar/seed-weekends', data),
     bulkImportEvents: (data) => api.post('/timetable/calendar/bulk', data),
};

// Teaching API
export const teachingAPI = {
    // Lecture Plans
    getPlans: (params) => api.get('/teaching/plans', { params }),
    createPlan: (data) => api.post('/teaching/plans', data),
    updatePlan: (id, data) => api.put(`/teaching/plans/${id}`, data),
    deletePlan: (id) => api.delete(`/teaching/plans/${id}`),
    
    // Live Sessions
    startSession: (planId) => api.post(`/teaching/plans/${planId}/start`),
    getSession: (sessionId) => api.get(`/teaching/sessions/${sessionId}`),
    endSession: (sessionId, data) => api.put(`/teaching/sessions/${sessionId}/end`, data),
    
    // Resources
    attachResource: (planId, data) => api.post(`/teaching/plans/${planId}/resources`, data),
    uploadSessionResource: (sessionId, data) => api.post(`/teaching/sessions/${sessionId}/upload`, data),
    
    // Attendance
    getAttendance: (sessionId) => api.get(`/teaching/sessions/${sessionId}/attendance`),
    markAttendance: (sessionId, data) => api.post(`/teaching/sessions/${sessionId}/attendance`, data),
    
    // Polls
    createPoll: (sessionId, data) => api.post(`/teaching/sessions/${sessionId}/polls`, data),
    endPoll: (pollId) => api.put(`/teaching/polls/${pollId}/end`),
    respondToPoll: (pollId, data) => api.post(`/teaching/polls/${pollId}/respond`, data)
};

// Training API
export const trainingAPI = {
    getModules: () => api.get('/training/modules'),
    getModuleDetails: (id) => api.get(`/training/modules/${id}`),
    createModule: (data) => api.post('/training/modules', data),
    updateModule: (id, data) => api.put(`/training/modules/${id}`, data),
    deleteModule: (id) => api.delete(`/training/modules/${id}`),
    
    getExercise: (id) => api.get(`/training/exercises/${id}`),
    runCode: (id, data) => api.post(`/training/exercises/${id}/run`, data),
    submitCode: (id, data) => api.post(`/training/exercises/${id}/submit`, data),
    saveExerciseDraft: (id, data) => api.post(`/training/exercises/${id}/draft`, data),
    revealExerciseSolution: (id) => api.post(`/training/exercises/${id}/solution`),
    getClassAnalytics: (classId) => api.get(`/training/class/${classId}/analytics`),
    
    // Builder APIs
    createUnit: (moduleId, data) => api.post(`/training/modules/${moduleId}/units`, data),
    updateUnit: (unitId, data) => api.put(`/training/units/${unitId}`, data),
    deleteUnit: (unitId) => api.delete(`/training/units/${unitId}`),
    getUnitTheory: (unitId) => api.get(`/training/units/${unitId}/theory`),
    updateUnitTheory: (unitId, data) => api.put(`/training/units/${unitId}/theory`, data),
    completeUnitTheory: (unitId) => api.post(`/training/units/${unitId}/theory/complete`),
    createExercise: (unitId, data) => api.post(`/training/units/${unitId}/exercises`, data),
    updateExercise: (exerciseId, data) => api.put(`/training/exercises/${exerciseId}`, data),
    deleteExercise: (exerciseId) => api.delete(`/training/exercises/${exerciseId}`),

    // Publish / Assign / Config
    togglePublish: (moduleId) => api.put(`/training/modules/${moduleId}/publish`),
    updatePedagogyConfig: (moduleId, pedagogyConfig) => api.put(`/training/modules/${moduleId}/config`, { pedagogyConfig }),
    assignModule: (moduleId, data) => api.post(`/training/modules/${moduleId}/assign`, data),
    getModuleAssignments: (moduleId) => api.get(`/training/modules/${moduleId}/assignments`),
    getModuleProgress: (moduleId) => api.get(`/training/modules/${moduleId}/progress`),

    // AI LMS Assistant & Direct Endpoints
    aiAssist: (data) => api.post('/training/ai-assist', data),
    aiOutline: (payload, provider = 'gemini') => api.post('/training/ai/outline', { payload, provider }),
    aiTheory: (payload, provider = 'gemini') => api.post('/training/ai/theory', { payload, provider }),
    aiExercise: (payload, provider = 'gemini') => api.post('/training/ai/exercise', { payload, provider }),
    aiFromDocument: (payload, provider = 'gemini') => api.post('/training/ai/from-document', { payload, provider }),
    uploadRagDocument: (formData) => api.post('/training/ai/rag/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    aiExerciseBatch: (payload, provider = 'gemini') => api.post('/training/ai/exercises/batch', { payload, provider }),

    // Student Workspace File System
    getWorkspaceFiles: () => api.get('/training/workspace/files'),
    getWorkspaceFileContent: (filename) => api.get(`/training/workspace/files/${encodeURIComponent(filename)}`),
    resetWorkspace: () => api.post('/training/workspace/reset'),
    uploadWorkspaceFile: (formData) => api.post('/training/workspace/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    }),
    writeWorkspaceFile: (name, content) => api.post('/training/workspace/upload', { name, content }),
};

// AI Generator API
export const aiAPI = {
    parseAssignments: (formData) => api.post('/ai/parse-assignments', formData, {
        headers: { 'Content-Type': undefined },
    }),
    scanQuestionImage: (payload, preferredProvider = 'auto') => {
        if (payload instanceof FormData) {
            return api.post('/ai/scan-question-image', payload, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
        }
        if (typeof window !== 'undefined' && (payload instanceof File || payload instanceof Blob)) {
            const fd = new FormData();
            fd.append('image', payload);
            if (preferredProvider) fd.append('preferredProvider', preferredProvider);
            return api.post('/ai/scan-question-image', fd, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
        }
        const body = (typeof payload === 'string')
            ? { image: payload, preferredProvider }
            : (payload || {});
        return api.post('/ai/scan-question-image', body);
    },
    batchCreate: (data) => api.post('/ai/batch-create', data),
    cardAssist: (data) => api.post('/ai/card-assist', data),
    voiceCommand: (data) => api.post('/ai/voice-command', data),
    generateImage: (data) => api.post('/ai/generate-image', data),
    generateDiagram: (data) => api.post('/ai/generate-diagram', data),
    getStatus: (force = false) => api.get('/ai/status', { params: force ? { force: 'true' } : {} }),
    getConfig: () => api.get('/ai/config'),
    saveConfig: (data) => api.post('/ai/config', data),
    testProvider: (data) => api.post('/ai/test-provider', data),
    getMcpStatus: () => api.get('/ai/mcp-status'),
    executeMcpTool: (data) => api.post('/ai/mcp-execute', data),
};

export const subjectsAPI = {
    getAll: () => api.get('/subjects'),
};

// Implementation Plans API
export const implementationPlansAPI = {
    getAll: (params) => api.get('/admin/implementation-plans', { params }),
    getById: (id) => api.get(`/admin/implementation-plans/${id}`),
    create: (data) => api.post('/admin/implementation-plans', data),
    update: (id, data) => api.put(`/admin/implementation-plans/${id}`, data),
    delete: (id) => api.delete(`/admin/implementation-plans/${id}`),
    start: (id) => api.post(`/admin/implementation-plans/${id}/start`),
    complete: (id, data) => api.post(`/admin/implementation-plans/${id}/complete`, data),
    toggleTask: (id, taskIndex, completed) => api.post(`/admin/implementation-plans/${id}/toggle-task`, { taskIndex, completed }),
    exportPdf: (params) => api.get('/admin/implementation-plans/export/pdf', { params, responseType: 'blob' }),
    exportXlsx: (params) => api.get('/admin/implementation-plans/export/xlsx', { params, responseType: 'blob' }),
    exportCsv: (params) => api.get('/admin/implementation-plans/export/csv', { params, responseType: 'blob' }),
    sendEmail: (data) => api.post('/admin/implementation-plans/export/email', data),
};

// Google Drive API
export const googleDriveAPI = {
    getStatus: () => api.get('/drive/status'),
    getProviders: () => api.get('/drive/providers'),
    getAccounts: () => api.get('/drive/accounts'),
    switchAccount: (accountIdOrEmail) => api.post('/drive/switch-account', { accountId: accountIdOrEmail, email: accountIdOrEmail }),
    listFiles: (params) => api.get('/drive/files', { params }),
    getFile: (id) => api.get(`/drive/files/${id}`),
    getFileText: (id) => api.get(`/drive/files/${id}/text`),
    downloadContent: (id) => api.get(`/drive/files/${id}/content`, { responseType: 'blob' }),
    upload: (formDataOrJson) => {
        const isFormData = typeof FormData !== 'undefined' && formDataOrJson instanceof FormData;
        return api.post('/drive/upload', formDataOrJson, {
            headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : { 'Content-Type': 'application/json' }
        });
    },
    importToDocuments: (data) => api.post('/drive/import-to-documents', data),
    getAuthUrl: (params) => api.get('/drive/auth/url', { params }),
    saveOAuthConfig: (data) => api.post('/drive/auth/config', data),
    disconnect: (accountId) => api.post('/drive/auth/disconnect', { accountId }),
    createFolder: (data) => api.post('/drive/folders', data),
    importBatch: (data) => api.post('/drive/import-batch', data),
    exportFromDocuments: (data) => api.post('/drive/export-from-documents', data),
    getFolderStats: (id) => api.get(`/drive/folder-tree/${id}`),
    checkStorage: () => api.get('/drive/storage-check'),
};

// Cloud Storage & Drives Admin API
export const driveAdminAPI = {
    getConfigs: () => api.get('/drive/admin/config'),
    saveConfig: (data) => api.post('/drive/admin/config', data),
    getAccounts: () => api.get('/drive/admin/accounts'),
    switchAccount: (accountIdOrEmail) => api.post('/drive/switch-account', { accountId: accountIdOrEmail, email: accountIdOrEmail }),
    disconnectAccount: (accountId) => api.post('/drive/admin/accounts/disconnect', { accountId }),
};

// AI Quiz Maker API
export const quizAPI = {
    generate: (data) => api.post('/quiz/generate', data),
    create: (data) => api.post('/quiz', data),
    update: (id, data) => api.put(`/quiz/${id}`, data),
    getAll: (params) => api.get('/quiz', { params }),
    getMyResults: () => api.get('/quiz/my-results'),
    getForTaking: (idOrCode) => api.get(`/quiz/take/${idOrCode}`),
    getById: (id) => api.get(`/quiz/${id}`),
    submit: (id, data) => api.post(`/quiz/${id}/submit`, data),
    getResults: (id) => api.get(`/quiz/${id}/results`),
    getSubmission: (submissionId) => api.get(`/quiz/submission/${submissionId}`),
    delete: (id) => api.delete(`/quiz/${id}`),
    bulkDelete: (ids) => api.post('/quiz/bulk-delete', { ids }),
    assign: (id, data) => api.post(`/quiz/${id}/assign`, data),
    bulkAssign: (data) => api.post('/quiz/bulk-assign', data),
    getAssignments: (id) => api.get(`/quiz/${id}/assignments`),
    deleteAssignment: (quizId, assignmentId) => api.delete(`/quiz/${quizId}/assignments/${assignmentId}`),
    // Question Bank endpoints
    getQuestionBank: (params) => api.get('/quiz/question-bank', { params }),
    addQuestionBank: (data) => api.post('/quiz/question-bank', data),
    updateQuestionBank: (id, data) => api.put(`/quiz/question-bank/${id}`, data),
    deleteQuestionBank: (id) => api.delete(`/quiz/question-bank/${id}`),
    getRelatedExams: (params) => api.get('/quiz/related-exams', { params }),
};

// Research Browser API
export const browserAPI = {
    search: (params) => api.get('/browser/search', { params }),
    getArticle: (params) => api.get('/browser/article', { params }),
    generateSlides: (data) => api.post('/browser/generate-slides', data),
    searchYoutube: (params) => api.get('/browser/youtube', { params }),
    searchImages: (params) => api.get('/browser/images', { params }),
};

// Defaulter Escalation & Parent Notifications API
export const defaulterEscalationAPI = {
    getStatus: () => api.get('/defaulter-escalation/status'),
    scan: (params) => api.get('/defaulter-escalation/scan', { params }),
    dispatch: (data) => api.post('/defaulter-escalation/dispatch', data),
    getLogs: (params) => api.get('/defaulter-escalation/logs', { params }),
};

// Dynamic Institution Terminology & UI Translation Overrides API
export const translationsAPI = {
    getAll: (params) => api.get('/translations', { params }),
    upsert: (data) => api.put('/translations', data),
    remove: (id) => api.delete(`/translations/${id}`),
};

export default api;
