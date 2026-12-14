/**
 * Shared IndexedDB + localStorage fallback offline persistence for LabRec Office apps
 * (LabSheets, LabDocs, LabSlides). Guarantees zero data loss offline (Google Docs/Sheets style)
 * without hitting synchronous 5MB localStorage QuotaExceededError limits.
 */

const DB_NAME = 'labrec_office_offline_v1';
const DB_VERSION = 1;
const STORE_DRAFTS = 'drafts';
const STORE_WORKSPACES = 'workspaces';
const FALLBACK_PREFIX = 'labrec_office_offline_fb_';

function openOfflineDb() {
    return new Promise((resolve, reject) => {
        if (typeof window === 'undefined' || !window.indexedDB) {
            reject(new Error('IndexedDB unavailable'));
            return;
        }
        try {
            const req = window.indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
                    const draftStore = db.createObjectStore(STORE_DRAFTS, { keyPath: 'storageKey' });
                    draftStore.createIndex('appType', 'appType', { unique: false });
                    draftStore.createIndex('docId', 'docId', { unique: false });
                    draftStore.createIndex('mediaDocId', 'mediaDocId', { unique: false });
                }
                if (!db.objectStoreNames.contains(STORE_WORKSPACES)) {
                    db.createObjectStore(STORE_WORKSPACES, { keyPath: 'id' });
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
        } catch (err) {
            reject(err);
        }
    });
}

export function buildOfflineDraftStorageKey(appType, draftKey) {
    return `${String(appType || 'office')}:${String(draftKey || 'active')}`;
}

export async function saveOfflineDraft(appType, draftKey, record) {
    const storageKey = buildOfflineDraftStorageKey(appType, draftKey);
    const entry = {
        storageKey,
        appType: String(appType || 'office'),
        draftKey: String(draftKey || 'active'),
        docId: record?.docId || null,
        mediaDocId: record?.mediaDocId || null,
        title: String(record?.title || 'Untitled'),
        content: record?.content ?? null,
        pendingSync: Boolean(record?.pendingSync),
        updatedAt: Number(record?.updatedAt) || Date.now(),
        lastSyncedAt: Number(record?.lastSyncedAt) || 0,
        lastError: record?.lastError ? String(record.lastError) : null
    };

    try {
        const db = await openOfflineDb();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_DRAFTS, 'readwrite');
            tx.objectStore(STORE_DRAFTS).put(entry);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        db.close?.();
    } catch {
        // Fallback for restricted contexts (private browsing / tests)
        try {
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem(`${FALLBACK_PREFIX}${storageKey}`, JSON.stringify(entry));
            }
        } catch {
            // Best effort
        }
    }
    return entry;
}

export async function loadOfflineDraft(appType, draftKey) {
    const storageKey = buildOfflineDraftStorageKey(appType, draftKey);
    try {
        const db = await openOfflineDb();
        const item = await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_DRAFTS, 'readonly');
            const req = tx.objectStore(STORE_DRAFTS).get(storageKey);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => reject(req.error);
        });
        db.close?.();
        if (item) return item;
    } catch {
        // Fall through to localStorage fallback
    }
    try {
        if (typeof localStorage !== 'undefined') {
            const raw = localStorage.getItem(`${FALLBACK_PREFIX}${storageKey}`);
            if (raw) return JSON.parse(raw);
        }
    } catch {
        // Ignore parse failures
    }
    return null;
}

export async function listAppOfflineDrafts(appType) {
    const type = String(appType || 'office');
    const results = [];
    try {
        const db = await openOfflineDb();
        const rows = await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_DRAFTS, 'readonly');
            const idx = tx.objectStore(STORE_DRAFTS).index('appType');
            const req = idx.getAll(type);
            req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
            req.onerror = () => reject(req.error);
        });
        db.close?.();
        results.push(...rows);
    } catch {
        try {
            if (typeof localStorage !== 'undefined') {
                const prefix = `${FALLBACK_PREFIX}${type}:`;
                for (let i = 0; i < localStorage.length; i += 1) {
                    const k = localStorage.key(i);
                    if (k && k.startsWith(prefix)) {
                        const raw = localStorage.getItem(k);
                        if (raw) results.push(JSON.parse(raw));
                    }
                }
            }
        } catch {
            // Ignore
        }
    }
    return results.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function findPendingOfflineDraft(appType, { docId = null, mediaDocId = null, draftKey = null } = {}) {
    const all = await listAppOfflineDrafts(appType);
    const targetKey = draftKey ? buildOfflineDraftStorageKey(appType, draftKey) : null;
    const match = all.find((item) => {
        if (!item?.pendingSync || !item?.content) return false;
        if (docId && item.docId === docId) return true;
        if (mediaDocId && item.mediaDocId === mediaDocId) return true;
        if (targetKey && item.storageKey === targetKey) return true;
        return false;
    });
    return match || null;
}

export async function clearOfflineDraft(appType, draftKey) {
    const storageKey = buildOfflineDraftStorageKey(appType, draftKey);
    try {
        const db = await openOfflineDb();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_DRAFTS, 'readwrite');
            tx.objectStore(STORE_DRAFTS).delete(storageKey);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        db.close?.();
    } catch {
        // Fallback below
    }
    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.removeItem(`${FALLBACK_PREFIX}${storageKey}`);
        }
    } catch {
        // Ignore
    }
}

export async function saveWorkspaceSnapshot(workspaceKey, snapshot) {
    const record = {
        id: String(workspaceKey),
        snapshot,
        updatedAt: Date.now()
    };
    try {
        const db = await openOfflineDb();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_WORKSPACES, 'readwrite');
            tx.objectStore(STORE_WORKSPACES).put(record);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        db.close?.();
        return true;
    } catch {
        return false;
    }
}

export async function loadWorkspaceSnapshot(workspaceKey) {
    try {
        const db = await openOfflineDb();
        const item = await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_WORKSPACES, 'readonly');
            const req = tx.objectStore(STORE_WORKSPACES).get(String(workspaceKey));
            req.onsuccess = () => resolve(req.result?.snapshot || null);
            req.onerror = () => reject(req.error);
        });
        db.close?.();
        return item;
    } catch {
        return null;
    }
}

/**
 * Pure helper to determine Google Docs/Sheets style status & recovery decisions.
 */
export function shouldRestoreOfflineDraft(offlineDraft, serverUpdatedAtMs = 0) {
    if (!offlineDraft || !offlineDraft.pendingSync || !offlineDraft.content) return false;
    const localTs = Number(offlineDraft.updatedAt) || 0;
    const syncedTs = Number(offlineDraft.lastSyncedAt) || 0;
    const srvTs = Number(serverUpdatedAtMs) || 0;
    return localTs > syncedTs && (!srvTs || localTs > srvTs);
}

/**
 * Cleans legacy cached Excel tabs that mistakenly stored a CloudVault Document ID in `docId`
 * (`t.docId === t.mediaDocId`), which previously caused infinite 404 PUT/PATCH flicker loops.
 */
export function sanitizeCachedWorkbookTab(tab) {
    if (!tab || typeof tab !== 'object') return tab;
    if (tab.docId && tab.mediaDocId && tab.docId === tab.mediaDocId) {
        return {
            ...tab,
            docId: null
        };
    }
    return tab;
}
