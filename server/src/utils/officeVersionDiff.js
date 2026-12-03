/**
 * Collaborative Office Version Diff & Auto-Checkpointing Utility
 * Computes cell-level & sheet-level diffs, collaborator color attributions,
 * and smart Google Sheets-style coalescing vs. checkpoint boundary decisions.
 */

const AUTHOR_COLOR_PALETTE = [
    '#059669', // emerald
    '#2563eb', // blue
    '#d97706', // amber
    '#7c3aed', // violet
    '#db2777', // pink
    '#0891b2', // cyan
    '#ea580c', // orange
    '#4f46e5'  // indigo
];

const DEFAULT_COALESCE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes per continuous session
const COLLABORATOR_HANDOFF_WINDOW_MS = 90 * 1000;  // 90s handoff gap splits collaborator checkpoints

function pickAuthorColor(seed) {
    const str = String(seed || 'collaborator');
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = ((hash << 5) - hash) + str.charCodeAt(i);
        hash |= 0;
    }
    return AUTHOR_COLOR_PALETTE[Math.abs(hash) % AUTHOR_COLOR_PALETTE.length];
}

function resolveAuthorInfo(req) {
    const user = req?.user || null;
    const authorId = user?.id || null;
    const fullName = user
        ? (`${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || 'Collaborator')
        : (String(req?.body?.guestName || 'Collaborator').trim().slice(0, 80) || 'Collaborator');
    const authorColor = pickAuthorColor(authorId || fullName);
    return {
        authorId,
        authorName: fullName,
        authorColor
    };
}

function normalizeContent(raw) {
    if (!raw) return {};
    if (typeof raw === 'string') {
        try {
            return JSON.parse(raw);
        } catch {
            return {};
        }
    }
    return typeof raw === 'object' ? raw : {};
}

function hasCellValue(cell) {
    if (!cell || typeof cell !== 'object') return false;
    return (
        (cell.val !== undefined && cell.val !== null && cell.val !== '') ||
        Boolean(cell.formula) ||
        Boolean(cell.bg) ||
        Boolean(cell.color) ||
        Boolean(cell.bold) ||
        Boolean(cell.italic) ||
        Boolean(cell.borderAll) ||
        Boolean(cell.borderOuter) ||
        Boolean(cell.borders)
    );
}

function serializeCellVisual(cell) {
    if (!cell || typeof cell !== 'object') return '';
    return JSON.stringify({
        v: cell.val ?? '',
        f: cell.formula ?? '',
        b: Boolean(cell.bold),
        i: Boolean(cell.italic),
        u: Boolean(cell.underline),
        s: Boolean(cell.strike),
        bg: cell.bg ?? '',
        c: cell.color ?? '',
        ff: cell.fontFamily ?? '',
        fs: cell.fontSize ?? '',
        nf: cell.numFmt ?? '',
        bd: cell.borders ?? null,
        m: cell.mergeSpan ?? cell.mergedInto ?? null
    });
}

/**
 * Computes structural + cell-level diffs between two workbook JSON snapshots.
 */
function computeWorkbookDiff(prevRaw, nextRaw, authorInfo = {}, options = {}) {
    const prev = normalizeContent(prevRaw);
    const next = normalizeContent(nextRaw);
    const maxDetailed = Number(options.maxDetailed) || 400;

    const prevSheets = Array.isArray(prev.sheets) ? prev.sheets : null;
    const nextSheets = Array.isArray(next.sheets) ? next.sheets : null;

    if (!prevSheets && !nextSheets) {
        // Non-spreadsheet document diff (Word / PPT)
        const prevStr = JSON.stringify(prev);
        const nextStr = JSON.stringify(next);
        const changed = prevStr !== nextStr;
        const prevSlides = Array.isArray(prev.slides) ? prev.slides.length : 0;
        const nextSlides = Array.isArray(next.slides) ? next.slides.length : 0;
        let summary = changed ? 'Updated document content' : 'No content changes';
        if (prevSlides !== nextSlides) {
            summary = nextSlides > prevSlides
                ? `Added ${nextSlides - prevSlides} slide(s)`
                : `Removed ${prevSlides - nextSlides} slide(s)`;
        }
        return {
            hasChanges: changed,
            summary,
            cellRange: null,
            sheetsAffected: [],
            sheetAdded: [],
            sheetRemoved: [],
            stats: {
                added: changed ? 1 : 0,
                updated: 0,
                deleted: 0,
                formulas: 0,
                totalChanged: changed ? 1 : 0
            },
            changedCells: [],
            highlightsBySheet: {},
            authors: authorInfo?.authorName
                ? [{ id: authorInfo.authorId || null, name: authorInfo.authorName, color: authorInfo.authorColor, count: changed ? 1 : 0 }]
                : []
        };
    }

    const oldList = prevSheets || [];
    const newList = nextSheets || [];

    const prevByName = new Map();
    oldList.forEach((sh, idx) => {
        prevByName.set(String(sh?.name || `Sheet${idx + 1}`), sh);
    });

    const sheetAdded = [];
    const sheetRemoved = [];
    const sheetsAffected = new Set();
    const changedCells = [];
    const highlightsBySheet = {};

    let added = 0;
    let updated = 0;
    let deleted = 0;
    let formulas = 0;

    newList.forEach((newSheet, idx) => {
        const name = String(newSheet?.name || `Sheet${idx + 1}`);
        let prevSheet = prevByName.get(name);
        if (!prevSheet && oldList.length === newList.length && oldList[idx] && !newList.some((s) => s?.name === oldList[idx]?.name)) {
            prevSheet = oldList[idx];
        }
        if (!prevSheet) {
            sheetAdded.push(name);
            sheetsAffected.add(name);
        }

        const prevCells = prevSheet?.cells || {};
        const nextCells = newSheet?.cells || {};
        const coordSet = new Set([...Object.keys(prevCells), ...Object.keys(nextCells)]);
        const sheetHighlights = {};

        for (const coord of coordSet) {
            const before = prevCells[coord];
            const after = nextCells[coord];
            const hadBefore = hasCellValue(before);
            const hasAfter = hasCellValue(after);

            if (!hadBefore && !hasAfter) continue;
            if (serializeCellVisual(before) === serializeCellVisual(after)) continue;

            let type = 'update';
            if (!hadBefore && hasAfter) {
                type = 'add';
                added++;
            } else if (hadBefore && !hasAfter) {
                type = 'delete';
                deleted++;
            } else {
                updated++;
            }

            if (after?.formula && after.formula !== before?.formula) {
                formulas++;
            }

            sheetsAffected.add(name);

            const detail = {
                sheetName: name,
                coord,
                type,
                beforeVal: before?.val ?? null,
                afterVal: after?.val ?? null,
                beforeFormula: before?.formula || null,
                afterFormula: after?.formula || null,
                authorId: authorInfo?.authorId || null,
                authorName: authorInfo?.authorName || 'Collaborator',
                authorColor: authorInfo?.authorColor || '#2563eb'
            };

            if (changedCells.length < maxDetailed) {
                changedCells.push(detail);
            }
            if (Object.keys(sheetHighlights).length < 500) {
                sheetHighlights[coord] = {
                    type,
                    beforeVal: detail.beforeVal,
                    afterVal: detail.afterVal,
                    beforeFormula: detail.beforeFormula,
                    afterFormula: detail.afterFormula,
                    authorName: detail.authorName,
                    authorColor: detail.authorColor
                };
            }
        }

        const prevCharts = Array.isArray(prevSheet?.charts) ? prevSheet.charts.length : 0;
        const nextCharts = Array.isArray(newSheet?.charts) ? newSheet.charts.length : 0;
        if (prevCharts !== nextCharts) {
            sheetsAffected.add(name);
        }

        if (Object.keys(sheetHighlights).length > 0) {
            highlightsBySheet[name] = sheetHighlights;
        }
    });

    const newNames = new Set(newList.map((s, idx) => String(s?.name || `Sheet${idx + 1}`)));
    oldList.forEach((sh, idx) => {
        const name = String(sh?.name || `Sheet${idx + 1}`);
        if (!newNames.has(name) && !(oldList.length === newList.length && newList[idx])) {
            sheetRemoved.push(name);
            sheetsAffected.add(name);
        }
    });

    const totalChanged = added + updated + deleted;
    const hasChanges = totalChanged > 0 || sheetAdded.length > 0 || sheetRemoved.length > 0 || JSON.stringify(prev) !== JSON.stringify(next);

    // Derive compact range summary (e.g. "B2:D5" or "A1")
    let cellRange = null;
    if (changedCells.length === 1) {
        cellRange = changedCells[0].coord;
    } else if (changedCells.length > 1) {
        const firstSheet = changedCells[0].sheetName;
        const sameSheet = changedCells.filter((c) => c.sheetName === firstSheet);
        cellRange = `${sameSheet[0].coord}:${sameSheet[sameSheet.length - 1].coord}`;
    }

    const parts = [];
    if (sheetAdded.length > 0) parts.push(`Added sheet ${sheetAdded.join(', ')}`);
    if (sheetRemoved.length > 0) parts.push(`Removed sheet ${sheetRemoved.join(', ')}`);
    if (totalChanged > 0) {
        const sub = [];
        if (added > 0) sub.push(`+${added} added`);
        if (updated > 0) sub.push(`${updated} edited`);
        if (deleted > 0) sub.push(`-${deleted} cleared`);
        parts.push(`${sub.join(', ')}${cellRange ? ` (${cellRange})` : ''}`);
    } else if (hasChanges && parts.length === 0) {
        parts.push('Updated formatting, layout, or charts');
    }

    const summary = parts.join(' • ') || 'No changes detected';
    const affectedList = Array.from(sheetsAffected);

    return {
        hasChanges,
        summary,
        cellRange,
        sheetsAffected: affectedList,
        sheetAdded,
        sheetRemoved,
        stats: {
            added,
            updated,
            deleted,
            formulas,
            totalChanged
        },
        changedCells,
        highlightsBySheet,
        authors: authorInfo?.authorName
            ? [{
                id: authorInfo.authorId || null,
                name: authorInfo.authorName,
                color: authorInfo.authorColor || '#2563eb',
                count: Math.max(totalChanged, hasChanges ? 1 : 0)
            }]
            : []
    };
}

/**
 * Decides whether an incoming save/patch starts a new revision row or coalesces
 * into the most recent auto-checkpoint in a Google Sheets-style timeline.
 */
function shouldCreateNewRevisionSnapshot(latestRev, authorInfo = {}, diffMeta = {}, options = {}) {
    if (options.forceNew) return { createNew: true, reason: 'explicit_milestone' };
    if (!latestRev) return { createNew: true, reason: 'initial_checkpoint' };
    if (latestRev.is_named) return { createNew: true, reason: 'after_named_milestone' };

    const nowMs = Number(options.nowMs) || Date.now();
    const coalesceWindowMs = Number(options.coalesceWindowMs) || DEFAULT_COALESCE_WINDOW_MS;
    const handoffWindowMs = Number(options.handoffWindowMs) || COLLABORATOR_HANDOFF_WINDOW_MS;
    const createdMs = latestRev.created_at ? new Date(latestRev.created_at).getTime() : 0;
    const elapsedMs = Math.max(0, nowMs - createdMs);

    if (elapsedMs > coalesceWindowMs) {
        return { createNew: true, reason: 'time_window_elapsed' };
    }

    if ((diffMeta?.sheetAdded?.length || 0) > 0 || (diffMeta?.sheetRemoved?.length || 0) > 0) {
        return { createNew: true, reason: 'sheet_structure_change' };
    }

    if ((diffMeta?.stats?.totalChanged || 0) >= 25) {
        return { createNew: true, reason: 'bulk_edit' };
    }

    const prevAuthorId = latestRev.author_id ? String(latestRev.author_id) : null;
    const nextAuthorId = authorInfo?.authorId ? String(authorInfo.authorId) : null;
    const prevName = String(latestRev.author_name || '').trim().toLowerCase();
    const nextName = String(authorInfo?.authorName || '').trim().toLowerCase();
    const authorChanged = (prevAuthorId && nextAuthorId && prevAuthorId !== nextAuthorId)
        || (!prevAuthorId && !nextAuthorId && prevName && nextName && prevName !== nextName)
        || (Boolean(prevAuthorId) !== Boolean(nextAuthorId));

    if (authorChanged && elapsedMs > handoffWindowMs) {
        return { createNew: true, reason: 'collaborator_handoff' };
    }

    return { createNew: false, reason: 'coalesced_session' };
}

/**
 * Merges collaborator metadata + diff stats when coalescing an edit into an active auto-checkpoint.
 */
function mergeRevisionDiffMeta(existingMetaRaw, existingCollabRaw, authorInfo = {}, newDiff = {}) {
    const existingMeta = normalizeContent(existingMetaRaw);
    const prevStats = existingMeta.stats || { added: 0, updated: 0, deleted: 0, formulas: 0, totalChanged: 0 };
    const nextStats = newDiff.stats || { added: 0, updated: 0, deleted: 0, formulas: 0, totalChanged: 0 };

    const mergedAuthorsMap = new Map();
    const addAuthor = (entry) => {
        if (!entry || !entry.name) return;
        const key = entry.id ? `id:${entry.id}` : `name:${entry.name.toLowerCase()}`;
        const prev = mergedAuthorsMap.get(key);
        if (prev) {
            prev.count += Number(entry.count) || 0;
        } else {
            mergedAuthorsMap.set(key, {
                id: entry.id || null,
                name: entry.name,
                color: entry.color || pickAuthorColor(entry.id || entry.name),
                count: Number(entry.count) || 0
            });
        }
    };

    (Array.isArray(existingMeta.authors) ? existingMeta.authors : []).forEach(addAuthor);
    if (Array.isArray(existingCollabRaw)) {
        existingCollabRaw.forEach((c) => {
            if (typeof c === 'object' && c) addAuthor(c);
        });
    }
    (Array.isArray(newDiff.authors) ? newDiff.authors : []).forEach(addAuthor);
    if (authorInfo?.authorName && (!newDiff.authors || newDiff.authors.length === 0)) {
        addAuthor({
            id: authorInfo.authorId || null,
            name: authorInfo.authorName,
            color: authorInfo.authorColor || pickAuthorColor(authorInfo.authorId || authorInfo.authorName),
            count: Math.max(1, nextStats.totalChanged || 0)
        });
    }

    const sheetsSet = new Set([
        ...(Array.isArray(existingMeta.sheetsAffected) ? existingMeta.sheetsAffected : []),
        ...(Array.isArray(newDiff.sheetsAffected) ? newDiff.sheetsAffected : [])
    ]);

    const prevSamples = Array.isArray(existingMeta.sampleChanges) ? existingMeta.sampleChanges : [];
    const incomingSamples = Array.isArray(newDiff.changedCells) ? newDiff.changedCells : [];
    const combinedSamples = [...prevSamples, ...incomingSamples].slice(-80);

    const collaborators = Array.from(mergedAuthorsMap.values());
    const mergedStats = {
        added: (prevStats.added || 0) + (nextStats.added || 0),
        updated: (prevStats.updated || 0) + (nextStats.updated || 0),
        deleted: (prevStats.deleted || 0) + (nextStats.deleted || 0),
        formulas: (prevStats.formulas || 0) + (nextStats.formulas || 0),
        totalChanged: (prevStats.totalChanged || 0) + (nextStats.totalChanged || 0)
    };

    return {
        collaboratorIds: collaborators,
        diffMeta: {
            summary: newDiff.summary || existingMeta.summary || 'Session edits',
            sheetsAffected: Array.from(sheetsSet),
            stats: mergedStats,
            authors: collaborators,
            sampleChanges: combinedSamples
        }
    };
}

module.exports = {
    AUTHOR_COLOR_PALETTE,
    pickAuthorColor,
    resolveAuthorInfo,
    normalizeContent,
    computeWorkbookDiff,
    shouldCreateNewRevisionSnapshot,
    mergeRevisionDiffMeta
};
