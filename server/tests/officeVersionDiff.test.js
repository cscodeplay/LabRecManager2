const {
    pickAuthorColor,
    computeWorkbookDiff,
    shouldCreateNewRevisionSnapshot,
    mergeRevisionDiffMeta
} = require('../src/utils/officeVersionDiff');

describe('officeVersionDiff', () => {
    it('assigns deterministic palette colors per collaborator identifier', () => {
        const c1 = pickAuthorColor('user-111');
        const c2 = pickAuthorColor('user-111');
        const c3 = pickAuthorColor('user-999');
        expect(c1).toMatch(/^#[0-9a-f]{6}$/i);
        expect(c1).toBe(c2);
        expect(c3).toMatch(/^#[0-9a-f]{6}$/i);
    });

    it('computes cell additions, edits, deletions, formulas, and sheet changes accurately', () => {
        const prev = {
            sheets: [
                {
                    name: 'Sheet1',
                    cells: {
                        A1: { val: 'Item' },
                        B1: { val: 10 },
                        C1: { val: 'RemoveMe' }
                    }
                }
            ]
        };
        const next = {
            sheets: [
                {
                    name: 'Sheet1',
                    cells: {
                        A1: { val: 'Item' },
                        B1: { val: 25 },
                        B2: { formula: '=B1*2', val: 50 }
                    }
                },
                {
                    name: 'Products',
                    cells: {
                        A1: { val: 'Keyboard' }
                    }
                }
            ]
        };

        const diff = computeWorkbookDiff(prev, next, {
            authorId: 'u1',
            authorName: 'Dr Rao',
            authorColor: '#059669'
        });

        expect(diff.hasChanges).toBe(true);
        expect(diff.sheetAdded).toEqual(['Products']);
        expect(diff.stats.added).toBe(2); // B2 on Sheet1, A1 on Products
        expect(diff.stats.updated).toBe(1); // B1 updated
        expect(diff.stats.deleted).toBe(1); // C1 removed
        expect(diff.stats.formulas).toBe(1); // B2 formula
        expect(diff.highlightsBySheet.Sheet1.B1.type).toBe('update');
        expect(diff.highlightsBySheet.Sheet1.B2.type).toBe('add');
        expect(diff.highlightsBySheet.Sheet1.C1.type).toBe('delete');
        expect(diff.summary).toContain('Added sheet Products');
    });

    it('coalesces continuous single-author edits within window and splits on milestones, handoff, or 10m gap', () => {
        const now = Date.now();
        const latestAuto = {
            id: 'rev-1',
            author_id: 'u1',
            author_name: 'Dr Rao',
            is_named: false,
            created_at: new Date(now - 2 * 60 * 1000).toISOString()
        };

        // Same author within 10 mins, small edit -> coalesce
        expect(shouldCreateNewRevisionSnapshot(latestAuto, { authorId: 'u1', authorName: 'Dr Rao' }, { stats: { totalChanged: 2 } }, { nowMs: now }))
            .toEqual({ createNew: false, reason: 'coalesced_session' });

        // After named version -> always split
        expect(shouldCreateNewRevisionSnapshot({ ...latestAuto, is_named: true }, { authorId: 'u1' }, { stats: { totalChanged: 1 } }, { nowMs: now }))
            .toEqual({ createNew: true, reason: 'after_named_milestone' });

        // Collaborator handoff after 90s -> split
        expect(shouldCreateNewRevisionSnapshot(latestAuto, { authorId: 'u2', authorName: 'Prof Nair' }, { stats: { totalChanged: 1 } }, { nowMs: now }))
            .toEqual({ createNew: true, reason: 'collaborator_handoff' });

        // Time window elapsed (>10m) -> split
        const oldRev = { ...latestAuto, created_at: new Date(now - 11 * 60 * 1000).toISOString() };
        expect(shouldCreateNewRevisionSnapshot(oldRev, { authorId: 'u1' }, { stats: { totalChanged: 1 } }, { nowMs: now }))
            .toEqual({ createNew: true, reason: 'time_window_elapsed' });

        // Bulk edit (>=25 cells) -> split
        expect(shouldCreateNewRevisionSnapshot(latestAuto, { authorId: 'u1' }, { stats: { totalChanged: 30 } }, { nowMs: now }))
            .toEqual({ createNew: true, reason: 'bulk_edit' });
    });

    it('merges multi-collaborator attribution and stats cleanly during session coalescing', () => {
        const existingMeta = {
            summary: 'Initial edit',
            sheetsAffected: ['Sheet1'],
            stats: { added: 2, updated: 1, deleted: 0, formulas: 0, totalChanged: 3 },
            authors: [{ id: 'u1', name: 'Dr Rao', color: '#059669', count: 3 }],
            sampleChanges: [{ sheetName: 'Sheet1', coord: 'A1' }]
        };
        const incomingDiff = {
            summary: '+1 added (B2)',
            sheetsAffected: ['Sheet2'],
            stats: { added: 1, updated: 0, deleted: 0, formulas: 1, totalChanged: 1 },
            authors: [{ id: 'u2', name: 'Prof Nair', color: '#2563eb', count: 1 }],
            changedCells: [{ sheetName: 'Sheet2', coord: 'B2' }]
        };

        const merged = mergeRevisionDiffMeta(existingMeta, existingMeta.authors, { authorId: 'u2', authorName: 'Prof Nair', authorColor: '#2563eb' }, incomingDiff);
        expect(merged.collaboratorIds).toHaveLength(2);
        expect(merged.diffMeta.stats.added).toBe(3);
        expect(merged.diffMeta.stats.formulas).toBe(1);
        expect(merged.diffMeta.sheetsAffected).toEqual(['Sheet1', 'Sheet2']);
        expect(merged.diffMeta.sampleChanges).toHaveLength(2);
    });
});
