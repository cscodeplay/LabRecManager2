/**
 * Pure helper to apply incremental spreadsheet collaboration patches onto
 * an office_documents.current_content JSON object.
 */

function cloneJson(obj, fallback) {
    if (obj === undefined || obj === null) return fallback;
    if (typeof structuredClone === 'function') return structuredClone(obj);
    return JSON.parse(JSON.stringify(obj));
}

function resolveTargetSheetIndex(sheets, patch) {
    if (typeof patch.sheetName === 'string' && patch.sheetName.trim()) {
        const idxByName = sheets.findIndex(
            (s) => String(s?.name || '').trim().toLowerCase() === patch.sheetName.trim().toLowerCase()
        );
        if (idxByName !== -1) return idxByName;
    }
    if (typeof patch.sheetIndex === 'number' && patch.sheetIndex >= 0 && patch.sheetIndex < sheets.length) {
        return patch.sheetIndex;
    }
    return -1;
}

/**
 * Applies an array of sheet patch operations onto currentContent.
 * Returns { content, appliedOps, structuralConflict }.
 */
function applySheetPatches(currentContent = {}, sheetPatches = [], { baseVersion = null, currentVersion = 1 } = {}) {
    const content = cloneJson(currentContent, {});
    if (!Array.isArray(content.sheets) || content.sheets.length === 0) {
        content.sheets = [{ name: 'Sheet1', rows: 1000, cols: 26, cells: {} }];
    }

    const isStaleVersion = typeof baseVersion === 'number' && baseVersion < currentVersion;
    const appliedOps = [];

    for (const op of Array.isArray(sheetPatches) ? sheetPatches : []) {
        if (!op || typeof op !== 'object') continue;

        if (op.type === 'sheets_replace' || op.type === 'sheet_delete' || op.type === 'sheet_reorder') {
            if (isStaleVersion) {
                return { content: currentContent, appliedOps: [], structuralConflict: true };
            }
        }

        if (op.type === 'cell_set') {
            const idx = resolveTargetSheetIndex(content.sheets, op);
            if (idx === -1 || !op.cellKey) continue;
            const key = String(op.cellKey).toUpperCase().replace(/\$/g, '');
            const sh = { ...content.sheets[idx], cells: { ...(content.sheets[idx].cells || {}) } };
            if (op.cell === null) {
                delete sh.cells[key];
            } else if (op.cell && typeof op.cell === 'object') {
                sh.cells[key] = { ...op.cell };
            }
            content.sheets[idx] = sh;
            appliedOps.push(op);
        } else if (op.type === 'cell_batch') {
            const idx = resolveTargetSheetIndex(content.sheets, op);
            if (idx === -1 || !op.updates || typeof op.updates !== 'object') continue;
            const sh = { ...content.sheets[idx], cells: { ...(content.sheets[idx].cells || {}) } };
            for (const [rawKey, cellVal] of Object.entries(op.updates)) {
                const key = String(rawKey).toUpperCase().replace(/\$/g, '');
                if (!/^[A-Z]+[0-9]+$/.test(key)) continue;
                if (cellVal === null) {
                    delete sh.cells[key];
                } else if (cellVal && typeof cellVal === 'object') {
                    sh.cells[key] = { ...cellVal };
                }
            }
            content.sheets[idx] = sh;
            appliedOps.push(op);
        } else if (op.type === 'sheet_meta') {
            const idx = resolveTargetSheetIndex(content.sheets, op);
            if (idx === -1 || !op.patch || typeof op.patch !== 'object') continue;
            const allowedKeys = ['name', 'colWidths', 'rowHeights', 'tabColor', 'hidden', 'charts', 'freezeRows', 'freezeCols', 'namedRanges', 'rows', 'cols', 'hiddenRows', 'hiddenCols'];
            const sh = { ...content.sheets[idx] };
            for (const k of allowedKeys) {
                if (op.patch[k] !== undefined) {
                    if ((k === 'colWidths' || k === 'rowHeights') && typeof op.patch[k] === 'object' && op.patch[k] !== null) {
                        sh[k] = { ...(sh[k] || {}), ...op.patch[k] };
                    } else {
                        sh[k] = op.patch[k];
                    }
                }
            }
            content.sheets[idx] = sh;
            appliedOps.push(op);
        } else if (op.type === 'sheet_add' && op.sheet && typeof op.sheet === 'object') {
            const newSheet = {
                name: op.sheet.name || `Sheet${content.sheets.length + 1}`,
                rows: op.sheet.rows || 1000,
                cols: op.sheet.cols || 26,
                cells: op.sheet.cells || {},
                colWidths: op.sheet.colWidths || {},
                rowHeights: op.sheet.rowHeights || {},
                tabColor: op.sheet.tabColor || null,
                hidden: Boolean(op.sheet.hidden),
                charts: Array.isArray(op.sheet.charts) ? op.sheet.charts : []
            };
            const exists = content.sheets.some(
                (s) => String(s?.name || '').trim().toLowerCase() === String(newSheet.name).trim().toLowerCase()
            );
            if (!exists) {
                if (typeof op.index === 'number' && op.index >= 0 && op.index <= content.sheets.length) {
                    content.sheets.splice(op.index, 0, newSheet);
                } else {
                    content.sheets.push(newSheet);
                }
                appliedOps.push(op);
            }
        } else if (op.type === 'sheet_delete') {
            if (content.sheets.length > 1) {
                const idx = resolveTargetSheetIndex(content.sheets, op);
                if (idx !== -1) {
                    content.sheets.splice(idx, 1);
                    appliedOps.push(op);
                }
            }
        } else if (op.type === 'sheet_reorder') {
            const { fromIndex, toIndex } = op;
            if (
                typeof fromIndex === 'number' &&
                typeof toIndex === 'number' &&
                fromIndex >= 0 &&
                fromIndex < content.sheets.length &&
                toIndex >= 0 &&
                toIndex < content.sheets.length &&
                fromIndex !== toIndex
            ) {
                const [moved] = content.sheets.splice(fromIndex, 1);
                content.sheets.splice(toIndex, 0, moved);
                appliedOps.push(op);
            }
        } else if (op.type === 'workbook_meta' && op.patch && typeof op.patch === 'object') {
            const allowedMeta = ['activeSheet', 'freezeHeader', 'freezeCol', 'freezeRows', 'freezeCols', 'condRules', 'namedRanges', 'headerFooter', 'printSettings'];
            for (const k of allowedMeta) {
                if (op.patch[k] !== undefined) {
                    content[k] = op.patch[k];
                }
            }
            appliedOps.push(op);
        } else if (op.type === 'sheets_replace' && Array.isArray(op.sheets) && op.sheets.length > 0) {
            content.sheets = op.sheets;
            appliedOps.push(op);
        }
    }

    return { content, appliedOps, structuralConflict: false };
}

module.exports = {
    applySheetPatches
};
