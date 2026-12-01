const request = require('supertest');
const express = require('express');
const { applySheetPatches } = require('../src/utils/sheetDeltaPatch');

// Mock Prisma & Auth Middleware before loading permission helper / routes
const mockQueryRawUnsafe = jest.fn();
const mockExecuteRawUnsafe = jest.fn().mockResolvedValue(1);
const mockTx = {
    $queryRawUnsafe: mockQueryRawUnsafe,
    $executeRawUnsafe: mockExecuteRawUnsafe
};

const mockPrisma = {
    $queryRawUnsafe: mockQueryRawUnsafe,
    $executeRawUnsafe: mockExecuteRawUnsafe,
    $transaction: jest.fn(async (cb) => cb(mockTx))
};

let mockCurrentUser = {
    id: '11111111-1111-1111-1111-111111111111',
    role: 'instructor',
    schoolId: 'school-1',
    firstName: 'Dr',
    lastName: 'Rao'
};

jest.mock('../src/config/database', () => mockPrisma);
jest.mock('../src/middleware/auth', () => ({
    authenticate: (req, res, next) => {
        if (!mockCurrentUser) {
            return res.status(401).json({ success: false, message: 'Unauthorized' });
        }
        req.user = mockCurrentUser;
        next();
    },
    optionalAuth: (req, _res, next) => {
        req.user = mockCurrentUser || null;
        next();
    },
    authorize: (...roles) => (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'Forbidden' });
        }
        next();
    },
    sameSchool: (_req, _res, next) => next()
}));

const { resolveOfficeDocPermission } = require('../src/utils/officePermissions');
const officeRoutes = require('../src/routes/officeDocument.routes');

const mockEmit = jest.fn();
const mockTo = jest.fn(() => ({ emit: mockEmit }));
const app = express();
app.use(express.json());
app.set('io', { to: mockTo });
app.use('/api/office/documents', officeRoutes);

describe('LabSheets Delta Patch Helper', () => {
    it('merges cell_set and cell_batch without overwriting sibling cells', () => {
        const initial = {
            sheets: [
                {
                    name: 'LabData',
                    cells: {
                        A1: { val: 'Sample' },
                        B1: { val: 42 }
                    }
                }
            ]
        };

        const { content, appliedOps, structuralConflict } = applySheetPatches(initial, [
            { type: 'cell_set', sheetName: 'LabData', cellKey: 'C1', cell: { val: 99, bold: true } },
            { type: 'cell_batch', sheetName: 'LabData', updates: { B1: null, D1: { formula: '=C1*2', val: 198 } } },
            { type: 'sheet_meta', sheetName: 'LabData', patch: { colWidths: { C: 140 }, freezeRows: 2 } }
        ], { baseVersion: 2, currentVersion: 3 });

        expect(structuralConflict).toBe(false);
        expect(appliedOps).toHaveLength(3);
        expect(content.sheets[0].cells.A1).toEqual({ val: 'Sample' });
        expect(content.sheets[0].cells.B1).toBeUndefined();
        expect(content.sheets[0].cells.C1).toEqual({ val: 99, bold: true });
        expect(content.sheets[0].cells.D1).toEqual({ formula: '=C1*2', val: 198 });
        expect(content.sheets[0].colWidths).toEqual({ C: 140 });
        expect(content.sheets[0].freezeRows).toBe(2);
    });

    it('detects structural conflict on stale sheet_delete/sheet_reorder', () => {
        const initial = {
            sheets: [
                { name: 'Sheet1', cells: {} },
                { name: 'Sheet2', cells: {} }
            ]
        };

        const res = applySheetPatches(initial, [
            { type: 'sheet_delete', sheetName: 'Sheet2' }
        ], { baseVersion: 1, currentVersion: 3 });

        expect(res.structuralConflict).toBe(true);
        expect(res.content.sheets).toHaveLength(2);
    });
});

describe('LabSheets Collaboration Permissions & Routes', () => {
    const docId = '22222222-2222-2222-2222-222222222222';
    const baseDoc = {
        id: docId,
        title: 'Chemistry Titration',
        school_id: 'school-1',
        created_by: '11111111-1111-1111-1111-111111111111',
        doc_type: 'excel',
        version: 4,
        current_content: {
            sheets: [{ name: 'Sheet1', cells: { A1: { val: 'Trial' } } }]
        }
    };

    beforeEach(() => {
        jest.clearAllMocks();
        mockCurrentUser = {
            id: '11111111-1111-1111-1111-111111111111',
            role: 'instructor',
            schoolId: 'school-1',
            firstName: 'Dr',
            lastName: 'Rao'
        };
    });

    it('resolveOfficeDocPermission grants public link to unauthenticated viewer and blocks institutional link', async () => {
        mockQueryRawUnsafe.mockResolvedValueOnce([{ permission: 'edit', access_scope: 'public' }]);
        const publicPerm = await resolveOfficeDocPermission(baseDoc, null, 'pub-token-1');
        expect(publicPerm).toBe('edit');

        mockQueryRawUnsafe.mockResolvedValueOnce([{ permission: 'view', access_scope: 'institution' }]);
        const instBlocked = await resolveOfficeDocPermission(baseDoc, null, 'inst-token-1');
        expect(instBlocked).toBeNull();

        mockQueryRawUnsafe.mockResolvedValueOnce([]); // no user share row
        mockQueryRawUnsafe.mockResolvedValueOnce([{ permission: 'view', access_scope: 'institution' }]);
        const sameSchoolMember = await resolveOfficeDocPermission(
            baseDoc,
            { id: '99999999-9999-9999-9999-999999999999', role: 'student', schoolId: 'school-1' },
            'inst-token-1'
        );
        expect(sameSchoolMember).toBe('view');
    });

    it('GET /shared/:token serves public share link without login and rejects institutional link with 401', async () => {
        mockCurrentUser = null;

        mockQueryRawUnsafe.mockResolvedValueOnce([{
            ...baseDoc,
            permission: 'view',
            access_scope: 'public'
        }]);

        const okRes = await request(app).get('/api/office/documents/shared/public-tok');
        expect(okRes.status).toBe(200);
        expect(okRes.body.success).toBe(true);
        expect(okRes.body.data.permission).toBe('view');
        expect(okRes.body.data.accessScope).toBe('public');

        mockQueryRawUnsafe.mockResolvedValueOnce([{
            ...baseDoc,
            permission: 'view',
            access_scope: 'institution'
        }]);

        const unauthRes = await request(app).get('/api/office/documents/shared/inst-tok');
        expect(unauthRes.status).toBe(401);
        expect(unauthRes.body.success).toBe(false);
    });

    it('PATCH /:id/cells applies delta updates, increments version, and emits Socket.IO event', async () => {
        // Sequence: SELECT FOR UPDATE inside transaction -> UPDATE returning
        mockQueryRawUnsafe.mockResolvedValueOnce([baseDoc]);
        mockQueryRawUnsafe.mockResolvedValueOnce([{
            id: docId,
            title: 'Chemistry Titration',
            version: 5,
            updated_at: '2026-11-29T10:00:00Z'
        }]);

        const res = await request(app)
            .patch(`/api/office/documents/${docId}/cells`)
            .send({
                baseVersion: 4,
                clientOpId: 'op_test_1',
                sheetPatches: [
                    { type: 'cell_set', sheetName: 'Sheet1', cellKey: 'B1', cell: { val: 25.5 } }
                ]
            });

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.data.version).toBe(5);
        expect(mockTo).toHaveBeenCalledWith(`sheet-${docId}`);
        expect(mockEmit).toHaveBeenCalledWith('sheet:ops-committed', expect.objectContaining({
            docId,
            version: 5,
            clientOpId: 'op_test_1'
        }));
    });

    it('PATCH /:id/cells blocks read-only viewer share link with 403', async () => {
        mockCurrentUser = null;
        mockQueryRawUnsafe
            .mockResolvedValueOnce([baseDoc]) // inside transaction: SELECT doc
            .mockResolvedValueOnce([{ permission: 'view', access_scope: 'public' }]); // share_link permission lookup

        const res = await request(app)
            .patch(`/api/office/documents/${docId}/cells`)
            .set('x-office-share-token', 'read-only-tok')
            .send({
                baseVersion: 4,
                sheetPatches: [{ type: 'cell_set', sheetName: 'Sheet1', cellKey: 'A1', cell: { val: 'Hack' } }]
            });

        expect(res.status).toBe(403);
        expect(res.body.success).toBe(false);
    });

    it('PATCH /:id/cells returns 409 on structural conflict when baseVersion is stale', async () => {
        mockQueryRawUnsafe.mockResolvedValueOnce([{
            ...baseDoc,
            version: 6,
            current_content: {
                sheets: [{ name: 'Sheet1', cells: {} }, { name: 'Sheet2', cells: {} }]
            }
        }]);

        const res = await request(app)
            .patch(`/api/office/documents/${docId}/cells`)
            .send({
                baseVersion: 4,
                sheetPatches: [{ type: 'sheet_delete', sheetName: 'Sheet2' }]
            });

        expect(res.status).toBe(409);
        expect(res.body.conflict).toBe(true);
    });

    it('POST /:id/comments creates a threaded cell comment and broadcasts socket event', async () => {
        const fakeComment = {
            id: '33333333-3333-3333-3333-333333333333',
            document_id: docId,
            sheet_name: 'Sheet1',
            cell_key: 'B2',
            parent_id: null,
            author_name: 'Dr Rao',
            body: 'Verify titration endpoint reading',
            resolved: false
        };

        mockQueryRawUnsafe
            .mockResolvedValueOnce([baseDoc])
            .mockResolvedValueOnce([fakeComment]);

        const res = await request(app)
            .post(`/api/office/documents/${docId}/comments`)
            .send({ sheetName: 'Sheet1', cellKey: 'b2', body: 'Verify titration endpoint reading' });

        expect(res.status).toBe(201);
        expect(res.body.success).toBe(true);
        expect(res.body.data.cell_key).toBe('B2');
        expect(mockEmit).toHaveBeenCalledWith('sheet:comment-added', expect.objectContaining({
            docId,
            comment: fakeComment
        }));
    });

    it('POST / supports both canonical docType/content and legacy doc_type/current_content payloads', async () => {
        mockCurrentUser = {
            id: '11111111-1111-1111-1111-111111111111',
            role: 'instructor',
            schoolId: 'school-1',
            firstName: 'Dr',
            lastName: 'Rao'
        };

        const badRes = await request(app)
            .post('/api/office/documents')
            .send({ title: 'Bad Sheet', docType: 'invalid_type' });
        expect(badRes.status).toBe(400);

        mockQueryRawUnsafe
            .mockResolvedValueOnce([{
                id: docId,
                title: 'Canonical Sheet',
                doc_type: 'excel',
                current_content: { sheets: [{ name: 'Sheet1', cells: { A1: { val: 42 } } }] },
                version: 1
            }])
            .mockResolvedValueOnce([]);

        const canonicalRes = await request(app)
            .post('/api/office/documents')
            .send({
                title: 'Canonical Sheet',
                docType: 'excel',
                content: { sheets: [{ name: 'Sheet1', cells: { A1: { val: 42 } } }] }
            });
        expect(canonicalRes.status).toBe(201);
        expect(canonicalRes.body.success).toBe(true);
        expect(canonicalRes.body.data.doc_type).toBe('excel');

        mockQueryRawUnsafe
            .mockResolvedValueOnce([{
                id: docId,
                title: 'Legacy Payload Sheet',
                doc_type: 'excel',
                current_content: { sheets: [{ name: 'Sheet1', cells: { A1: { val: 7 } } }] },
                version: 1
            }])
            .mockResolvedValueOnce([]);

        const legacyRes = await request(app)
            .post('/api/office/documents')
            .send({
                title: 'Legacy Payload Sheet',
                doc_type: 'excel',
                current_content: { sheets: [{ name: 'Sheet1', cells: { A1: { val: 7 } } }] }
            });
        expect(legacyRes.status).toBe(201);
        expect(legacyRes.body.success).toBe(true);
    });

    it('PUT /:id accepts canonical content or legacy current_content', async () => {
        mockCurrentUser = {
            id: '11111111-1111-1111-1111-111111111111',
            role: 'instructor',
            schoolId: 'school-1',
            firstName: 'Dr',
            lastName: 'Rao'
        };

        mockQueryRawUnsafe
            .mockResolvedValueOnce([baseDoc])
            .mockResolvedValueOnce([{
                id: docId,
                title: 'Updated Workbook',
                doc_type: 'excel',
                current_content: { sheets: [{ name: 'Sheet1', cells: { B2: { val: 123 } } }] },
                version: 5
            }]);

        const res = await request(app)
            .put(`/api/office/documents/${docId}`)
            .send({
                title: 'Updated Workbook',
                docType: 'excel',
                content: { sheets: [{ name: 'Sheet1', cells: { B2: { val: 123 } } }] }
            });

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.data.version).toBe(5);
    });
});
