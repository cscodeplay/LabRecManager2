import { evaluateCellFormula } from '@/lib/excelFormulaEngine';
import {
    colToLetter,
    letterToCol,
    parseCellCoord,
    cloneSheetsShallow,
    cellHasContent,
    applyStructuralRowEdit,
    applyStructuralColEdit,
    normalizeHiddenIndices,
    buildRangeBordersPatch,
    parseTypedCellInput,
    buildOfficeIntelSheetPatch,
    normalizeOfficeIntelActionPlan
} from './sheetHelpers';

function parseRangeBounds(rangeStr, cells = {}, fallbackCoord = 'A1') {
    const clean = String(rangeStr || '').trim().toUpperCase();
    if (!clean || clean === 'USED' || clean === 'USED_RANGE' || clean === 'ALL') {
        let minR = Infinity, maxR = 0, minC = Infinity, maxC = 0;
        Object.keys(cells || {}).forEach((k) => {
            if (!cellHasContent(cells[k])) return;
            const p = parseCellCoord(k);
            if (!p) return;
            minR = Math.min(minR, p.row);
            maxR = Math.max(maxR, p.row);
            minC = Math.min(minC, p.col);
            maxC = Math.max(maxC, p.col);
        });
        if (minC <= maxC && minR <= maxR) {
            return { minC, maxC, minR, maxR };
        }
        const fp = parseCellCoord(fallbackCoord) || { col: 0, row: 1 };
        return { minC: fp.col, maxC: fp.col, minR: fp.row, maxR: fp.row };
    }

    const pure = clean.includes('!') ? clean.split('!').pop() : clean;
    if (pure.includes(':')) {
        const [aRaw, bRaw] = pure.split(':');
        const a = parseCellCoord(aRaw);
        const b = parseCellCoord(bRaw);
        if (a && b) {
            return {
                minC: Math.min(a.col, b.col),
                maxC: Math.max(a.col, b.col),
                minR: Math.min(a.row, b.row),
                maxR: Math.max(a.row, b.row)
            };
        }
    }
    const single = parseCellCoord(pure) || parseCellCoord(fallbackCoord) || { col: 0, row: 1 };
    return { minC: single.col, maxC: single.col, minR: single.row, maxR: single.row };
}

function makeUniqueSheetName(existingSheets, desiredName) {
    const base = String(desiredName || `Sheet${existingSheets.length + 1}`).trim().slice(0, 48) || `Sheet${existingSheets.length + 1}`;
    const lowerSet = new Set(existingSheets.map((s) => String(s?.name || '').trim().toLowerCase()));
    if (!lowerSet.has(base.toLowerCase())) return base;
    let n = 2;
    while (lowerSet.has(`${base} (${n})`.toLowerCase())) n++;
    return `${base} (${n})`;
}

function findSheetIndex(sheets, targetRef, fallbackIdx) {
    if (typeof targetRef === 'number' && targetRef >= 0 && targetRef < sheets.length) return targetRef;
    const norm = String(targetRef || '').trim().toLowerCase();
    if (!norm) return fallbackIdx;
    const found = sheets.findIndex((s) => String(s?.name || '').trim().toLowerCase() === norm);
    return found !== -1 ? found : fallbackIdx;
}

function recalcAllSheets(sheets, namedRanges = {}) {
    sheets.forEach((sh) => {
        Object.entries(sh.cells || {}).forEach(([coord, cell]) => {
            if (cell?.formula) {
                sh.cells[coord] = {
                    ...cell,
                    val: evaluateCellFormula(cell.formula, sh.cells, new Set([`${sh.name}!${coord}`]), sheets, namedRanges)
                };
            }
        });
    });
}

function normalizeStylePatch(style = {}) {
    if (!style || typeof style !== 'object') return {};
    const out = {};
    if (style.bold !== undefined) out.bold = Boolean(style.bold);
    if (style.italic !== undefined) out.italic = Boolean(style.italic);
    if (style.underline !== undefined) out.underline = Boolean(style.underline);
    if (style.strike !== undefined) out.strike = Boolean(style.strike);
    if (style.fontFamily !== undefined) out.fontFamily = style.fontFamily || undefined;
    if (style.fontSize !== undefined) out.fontSize = String(style.fontSize);
    if (style.color !== undefined) out.color = style.color;
    if (style.bg !== undefined) out.bg = style.bg;
    if (style.align !== undefined) out.align = style.align;
    if (style.vAlign !== undefined) out.vAlign = style.vAlign;
    if (style.wrap !== undefined) out.wrap = style.wrap;
    if (style.numFmt !== undefined) out.numFmt = style.numFmt;
    return out;
}

/**
 * Pure, undo-safe command plan executor for OfficeIntel multi-step AI responses.
 * Returns updated workbook state patch cleanly without directly mutating React state.
 */
export function executeOfficeIntelPlan({
    aiPayload,
    tab,
    activeSheetIndex = 0,
    selectedCell = 'A1',
    selectionRange = null,
    rowCount = 100,
    colCount = 26,
    colFilters = {},
    buildChartConfigFn
}) {
    const steps = normalizeOfficeIntelActionPlan(aiPayload);
    if (steps.length === 0) return { changed: false };

    const undoSnapshot = cloneSheetsShallow(tab.sheets || []);
    let workingSheets = cloneSheetsShallow(tab.sheets || []);
    let targetSheetIdx = Math.max(0, Math.min(activeSheetIndex, workingSheets.length - 1));
    let nextTitle = tab.title;
    let nextNamedRanges = { ...(tab.namedRanges || {}) };
    let nextCondRules = [...(tab.condRules || [])];
    let nextColFilters = { ...(colFilters || {}) };
    let nextAutoFilterActive = null;
    let nextFreezeRows = tab.freezeRows;
    let nextFreezeCols = tab.freezeCols;
    let nextFocusCell = selectedCell;
    let nextSelection = selectionRange;
    let createdChartId = null;
    let nextRowCount = rowCount;
    let nextColCount = colCount;
    let changed = false;

    const getSelectionStr = () => (
        selectionRange?.start && selectionRange?.end
            ? `${selectionRange.start}:${selectionRange.end}`
            : selectedCell
    );

    const resolveColIndex = (colSpec, cells) => {
        if (typeof colSpec === 'number' && colSpec >= 0) return colSpec;
        const s = String(colSpec || '').trim();
        if (/^[A-Za-z]{1,3}$/.test(s)) return letterToCol(s.toUpperCase());
        // Match against row 1 header names
        const lower = s.toLowerCase();
        for (let c = 0; c < nextColCount; c++) {
            const hVal = String(cells[`${colToLetter(c)}1`]?.val ?? '').trim().toLowerCase();
            if (hVal && (hVal === lower || hVal.includes(lower))) return c;
        }
        return parseCellCoord(nextFocusCell)?.col ?? 0;
    };

    for (const step of steps) {
        if (!step || typeof step !== 'object') continue;
        const type = String(step.type || '').toLowerCase();

        if (type === 'create_sheet') {
            const name = makeUniqueSheetName(workingSheets, step.sheetName || step.name || step.title);
            workingSheets.push({ name, cells: {}, charts: [], hiddenRows: [], hiddenCols: [] });
            targetSheetIdx = workingSheets.length - 1;
            nextFocusCell = 'A1';
            nextSelection = { start: 'A1', end: 'A1' };
            changed = true;
            continue;
        }

        if (type === 'switch_sheet') {
            const idx = findSheetIndex(workingSheets, step.sheetName || step.targetSheet || step.index, targetSheetIdx);
            if (idx !== targetSheetIdx) {
                targetSheetIdx = idx;
                changed = true;
            }
            continue;
        }

        if (type === 'rename_sheet') {
            const idx = findSheetIndex(workingSheets, step.targetSheet || step.sheetName, targetSheetIdx);
            const cleanName = String(step.newName || step.name || '').trim().slice(0, 48);
            if (cleanName && workingSheets[idx]) {
                workingSheets[idx].name = cleanName;
                changed = true;
            }
            continue;
        }

        if (type === 'duplicate_sheet') {
            const idx = findSheetIndex(workingSheets, step.targetSheet || step.sheetName, targetSheetIdx);
            if (workingSheets[idx]) {
                const copy = cloneSheetsShallow([workingSheets[idx]])[0];
                copy.name = makeUniqueSheetName(workingSheets, step.newName || `${copy.name} (Copy)`);
                workingSheets.splice(idx + 1, 0, copy);
                targetSheetIdx = idx + 1;
                changed = true;
            }
            continue;
        }

        if (type === 'delete_sheet') {
            const idx = findSheetIndex(workingSheets, step.targetSheet || step.sheetName, targetSheetIdx);
            if (workingSheets.filter((s) => !s.hidden).length > 1 && workingSheets[idx]) {
                workingSheets.splice(idx, 1);
                targetSheetIdx = Math.min(idx, workingSheets.length - 1);
                changed = true;
            }
            continue;
        }

        if (type === 'rename_workbook') {
            const t = String(step.title || step.newName || '').trim();
            if (t) {
                nextTitle = t;
                changed = true;
            }
            continue;
        }

        if (type === 'named_range') {
            const n = String(step.name || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
            const r = String(step.range || getSelectionStr()).trim().toUpperCase();
            if (n && r) {
                nextNamedRanges[n] = r;
                changed = true;
            }
            continue;
        }

        // Resolve sheet if step explicitly names a targetSheet (auto-creating if requested and absent only when explicit createSheet)
        if (step.targetSheet) {
            const foundIdx = findSheetIndex(workingSheets, step.targetSheet, -1);
            if (foundIdx !== -1) targetSheetIdx = foundIdx;
        }
        const activeSheet = workingSheets[targetSheetIdx];
        if (!activeSheet) continue;
        if (!activeSheet.cells) activeSheet.cells = {};

        // Data table / formulas / cells steps
        if (['generate_table', 'apply_cells', 'insert_formula', 'insert_column', 'summary_rows', 'batch_update'].includes(type)) {
            const { patch, appliedRange, focusCell } = buildOfficeIntelSheetPatch(step, activeSheet.cells, nextFocusCell);
            if (patch && Object.keys(patch).length > 0) {
                Object.entries(patch).forEach(([coord, nextVal]) => {
                    if (nextVal === null) delete activeSheet.cells[coord];
                    else activeSheet.cells[coord] = nextVal;
                });
                if (appliedRange) {
                    nextSelection = appliedRange;
                    nextFocusCell = focusCell || appliedRange.start;
                    const endP = parseCellCoord(appliedRange.end);
                    if (endP) {
                        nextRowCount = Math.max(nextRowCount, endP.row + 10);
                        nextColCount = Math.max(nextColCount, endP.col + 4);
                    }
                }
                changed = true;
            }
            continue;
        }

        if (type === 'fill_series') {
            const startCoord = String(step.startCell || nextFocusCell || 'A1').toUpperCase();
            const startP = parseCellCoord(startCoord);
            const count = Math.max(1, Math.min(200, Number(step.count) || 10));
            const stepAmt = Number(step.step) || 1;
            const dir = step.direction === 'right' ? 'right' : 'down';
            const kind = String(step.kind || 'number').toLowerCase();
            if (startP) {
                const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
                const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
                for (let i = 0; i < count; i++) {
                    const c = dir === 'right' ? startP.col + i : startP.col;
                    const r = dir === 'down' ? startP.row + i : startP.row;
                    const coord = `${colToLetter(c)}${r}`;
                    let val = '';
                    if (kind === 'date') {
                        const base = step.startValue ? new Date(step.startValue) : new Date();
                        const d = isNaN(base.getTime()) ? new Date() : new Date(base.getTime());
                        d.setDate(d.getDate() + i * stepAmt);
                        val = d.toISOString().slice(0, 10);
                    } else if (kind === 'month') {
                        const idx = typeof step.startValue === 'string'
                            ? Math.max(0, months.findIndex((m) => m.toLowerCase().startsWith(step.startValue.toLowerCase().slice(0, 3))))
                            : 0;
                        val = months[(idx + i * stepAmt) % 12];
                    } else if (kind === 'weekday') {
                        val = days[i % 7];
                    } else {
                        const baseNum = Number(step.startValue ?? 1);
                        val = (isNaN(baseNum) ? 1 : baseNum) + i * stepAmt;
                    }
                    activeSheet.cells[coord] = { ...(activeSheet.cells[coord] || {}), val };
                }
                nextSelection = {
                    start: startCoord,
                    end: dir === 'right'
                        ? `${colToLetter(startP.col + count - 1)}${startP.row}`
                        : `${colToLetter(startP.col)}${startP.row + count - 1}`
                };
                changed = true;
            }
            continue;
        }

        if (type === 'format_cells') {
            const bounds = parseRangeBounds(step.range || getSelectionStr(), activeSheet.cells, nextFocusCell);
            const stylePatch = normalizeStylePatch(step.style || step);
            for (let r = bounds.minR; r <= bounds.maxR; r++) {
                for (let c = bounds.minC; c <= bounds.maxC; c++) {
                    const k = `${colToLetter(c)}${r}`;
                    activeSheet.cells[k] = { ...(activeSheet.cells[k] || { val: '' }), ...stylePatch };
                }
            }
            changed = true;
            continue;
        }

        if (type === 'apply_borders') {
            const bounds = parseRangeBounds(step.range || 'USED', activeSheet.cells, nextFocusCell);
            const patch = buildRangeBordersPatch(activeSheet.cells, bounds, step.preset || 'all', {
                color: step.color || '#334155',
                borderStyle: step.borderStyle || 'thin'
            });
            Object.entries(patch).forEach(([coord, nextCell]) => {
                activeSheet.cells[coord] = nextCell;
            });
            changed = true;
            continue;
        }

        if (type === 'merge_cells' || type === 'unmerge_cells') {
            const bounds = parseRangeBounds(step.range || getSelectionStr(), activeSheet.cells, nextFocusCell);
            if (type === 'unmerge_cells') {
                for (let r = bounds.minR; r <= bounds.maxR; r++) {
                    for (let c = bounds.minC; c <= bounds.maxC; c++) {
                        const k = `${colToLetter(c)}${r}`;
                        if (activeSheet.cells[k]) {
                            delete activeSheet.cells[k].colSpan;
                            delete activeSheet.cells[k].rowSpan;
                            delete activeSheet.cells[k].isMergedChild;
                        }
                    }
                }
                changed = true;
            } else if (bounds.maxR > bounds.minR || bounds.maxC > bounds.minC) {
                for (let r = bounds.minR; r <= bounds.maxR; r++) {
                    for (let c = bounds.minC; c <= bounds.maxC; c++) {
                        const k = `${colToLetter(c)}${r}`;
                        const cur = activeSheet.cells[k] || {};
                        activeSheet.cells[k] = r === bounds.minR && c === bounds.minC
                            ? { ...cur, colSpan: bounds.maxC - bounds.minC + 1, rowSpan: bounds.maxR - bounds.minR + 1 }
                            : { ...cur, isMergedChild: true };
                    }
                }
                changed = true;
            }
            continue;
        }

        if (type === 'auto_fit') {
            const bounds = parseRangeBounds(step.range || 'USED', activeSheet.cells, nextFocusCell);
            const colWidths = { ...(activeSheet.colWidths || {}) };
            for (let c = bounds.minC; c <= bounds.maxC; c++) {
                const colL = colToLetter(c);
                let maxLen = 6;
                for (let r = bounds.minR; r <= bounds.maxR; r++) {
                    const txt = String(activeSheet.cells[`${colL}${r}`]?.val ?? '');
                    maxLen = Math.max(maxLen, ...txt.split('\n').map((s) => s.length));
                }
                colWidths[colL] = Math.max(76, Math.min(340, maxLen * 8 + 24));
            }
            activeSheet.colWidths = colWidths;
            changed = true;
            continue;
        }

        if (type === 'sort_range') {
            const bounds = parseRangeBounds(step.range || 'USED', activeSheet.cells, nextFocusCell);
            const sortColIdx = resolveColIndex(step.column ?? step.col ?? bounds.minC, activeSheet.cells);
            const sortColL = colToLetter(sortColIdx);
            const dir = String(step.direction ?? step.dir ?? 'asc').toLowerCase() === 'desc' ? 'desc' : 'asc';
            const hasHeader = step.hasHeader !== false;
            const dataStartRow = hasHeader ? bounds.minR + 1 : bounds.minR;
            const rowsArr = [];
            for (let r = dataStartRow; r <= bounds.maxR; r++) {
                const rowCells = {};
                let hasAny = false;
                for (let c = bounds.minC; c <= bounds.maxC; c++) {
                    const cL = colToLetter(c);
                    const cell = activeSheet.cells[`${cL}${r}`];
                    if (cellHasContent(cell)) hasAny = true;
                    if (cell) rowCells[cL] = { ...cell };
                    delete activeSheet.cells[`${cL}${r}`];
                }
                if (hasAny) {
                    rowsArr.push({ sortVal: rowCells[sortColL]?.val ?? '', rowCells });
                }
            }
            rowsArr.sort((a, b) => {
                const na = Number(a.sortVal);
                const nb = Number(b.sortVal);
                const cmp = !isNaN(na) && !isNaN(nb) && a.sortVal !== '' && b.sortVal !== ''
                    ? na - nb
                    : String(a.sortVal).localeCompare(String(b.sortVal));
                return dir === 'asc' ? cmp : -cmp;
            });
            rowsArr.forEach((entry, idx) => {
                const dstR = dataStartRow + idx;
                Object.entries(entry.rowCells).forEach(([cL, cell]) => {
                    activeSheet.cells[`${cL}${dstR}`] = cell;
                });
            });
            changed = true;
            continue;
        }

        if (type === 'apply_filter') {
            nextAutoFilterActive = step.enabled !== false;
            if (Array.isArray(step.values) && step.values.length > 0) {
                const cIdx = resolveColIndex(step.col ?? step.column ?? 0, activeSheet.cells);
                nextColFilters[cIdx] = new Set(step.values.map(String));
            }
            changed = true;
            continue;
        }

        if (type === 'clear_filters') {
            nextAutoFilterActive = false;
            nextColFilters = {};
            changed = true;
            continue;
        }

        if (type === 'find_replace') {
            const findStr = String(step.find ?? '');
            const replStr = String(step.replace ?? '');
            if (findStr) {
                const matchCase = Boolean(step.matchCase);
                const bounds = parseRangeBounds(step.range || 'USED', activeSheet.cells, nextFocusCell);
                for (let r = bounds.minR; r <= bounds.maxR; r++) {
                    for (let c = bounds.minC; c <= bounds.maxC; c++) {
                        const coord = `${colToLetter(c)}${r}`;
                        const cell = activeSheet.cells[coord];
                        if (!cell || cell.val === undefined || cell.val === null) continue;
                        const textVal = String(cell.val);
                        const matches = matchCase ? textVal.includes(findStr) : textVal.toLowerCase().includes(findStr.toLowerCase());
                        if (matches) {
                            const updatedText = matchCase
                                ? textVal.split(findStr).join(replStr)
                                : textVal.replace(new RegExp(findStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), replStr);
                            activeSheet.cells[coord] = { ...cell, ...parseTypedCellInput(updatedText, cell) };
                            changed = true;
                        }
                    }
                }
            }
            continue;
        }

        if (type === 'remove_duplicates') {
            const bounds = parseRangeBounds(step.range || 'USED', activeSheet.cells, nextFocusCell);
            const startRow = step.hasHeader !== false ? bounds.minR + 1 : bounds.minR;
            const seen = new Set();
            const keptRows = [];
            for (let r = startRow; r <= bounds.maxR; r++) {
                const rowCells = {};
                let hasAny = false;
                const sigParts = [];
                for (let c = bounds.minC; c <= bounds.maxC; c++) {
                    const cL = colToLetter(c);
                    const cell = activeSheet.cells[`${cL}${r}`];
                    if (cellHasContent(cell)) hasAny = true;
                    if (cell) rowCells[cL] = { ...cell };
                    sigParts.push(String(cell?.val ?? ''));
                    delete activeSheet.cells[`${cL}${r}`];
                }
                if (!hasAny) continue;
                const sig = sigParts.join('|||');
                if (!seen.has(sig)) {
                    seen.add(sig);
                    keptRows.push(rowCells);
                }
            }
            keptRows.forEach((rowCells, idx) => {
                const targetR = startRow + idx;
                Object.entries(rowCells).forEach(([cL, cell]) => {
                    activeSheet.cells[`${cL}${targetR}`] = cell;
                });
            });
            changed = true;
            continue;
        }

        if (type === 'trim_whitespace') {
            const bounds = parseRangeBounds(step.range || 'USED', activeSheet.cells, nextFocusCell);
            for (let r = bounds.minR; r <= bounds.maxR; r++) {
                for (let c = bounds.minC; c <= bounds.maxC; c++) {
                    const coord = `${colToLetter(c)}${r}`;
                    const cell = activeSheet.cells[coord];
                    if (cell && typeof cell.val === 'string') {
                        activeSheet.cells[coord] = { ...cell, val: cell.val.trim().replace(/\s+/g, ' ') };
                        changed = true;
                    }
                }
            }
            continue;
        }

        if (type === 'clear_cells') {
            const bounds = parseRangeBounds(step.range || getSelectionStr(), activeSheet.cells, nextFocusCell);
            const mode = String(step.mode || 'contents').toLowerCase();
            for (let r = bounds.minR; r <= bounds.maxR; r++) {
                for (let c = bounds.minC; c <= bounds.maxC; c++) {
                    const k = `${colToLetter(c)}${r}`;
                    if (!activeSheet.cells[k]) continue;
                    if (mode === 'all') {
                        delete activeSheet.cells[k];
                    } else if (mode === 'formats') {
                        activeSheet.cells[k] = { val: activeSheet.cells[k].val, ...(activeSheet.cells[k].formula ? { formula: activeSheet.cells[k].formula } : {}) };
                    } else {
                        delete activeSheet.cells[k].formula;
                        activeSheet.cells[k] = { ...activeSheet.cells[k], val: '' };
                    }
                    changed = true;
                }
            }
            continue;
        }

        if (type === 'insert_rows' || type === 'delete_rows') {
            const res = applyStructuralRowEdit(workingSheets, targetSheetIdx, {
                mode: type === 'insert_rows' ? 'insert' : 'delete',
                atRow: Number(step.row) || (parseCellCoord(nextFocusCell)?.row || 1),
                count: Math.max(1, Number(step.count) || 1),
                colFilters: nextColFilters
            });
            workingSheets = res.sheets;
            if (res.colFilters) nextColFilters = res.colFilters;
            if (res.freezeRows !== undefined) nextFreezeRows = res.freezeRows;
            changed = true;
            continue;
        }

        if (type === 'insert_cols' || type === 'delete_cols') {
            const cIdx = typeof step.col === 'number'
                ? step.col
                : letterToCol(String(step.col || colToLetter(parseCellCoord(nextFocusCell)?.col || 0)).toUpperCase());
            const res = applyStructuralColEdit(workingSheets, targetSheetIdx, {
                mode: type === 'insert_cols' ? 'insert' : 'delete',
                atCol: cIdx,
                count: Math.max(1, Number(step.count) || 1),
                colFilters: nextColFilters
            });
            workingSheets = res.sheets;
            if (res.colFilters) nextColFilters = res.colFilters;
            if (res.freezeCols !== undefined) nextFreezeCols = res.freezeCols;
            changed = true;
            continue;
        }

        if (type === 'freeze_panes') {
            const fr = Math.max(0, Number(step.freezeRows ?? 1) || 0);
            const fc = Math.max(0, Number(step.freezeCols ?? 0) || 0);
            activeSheet.freezeRows = fr;
            activeSheet.freezeCols = fc;
            nextFreezeRows = fr;
            nextFreezeCols = fc;
            changed = true;
            continue;
        }

        if (type === 'hide_rows') {
            const sR = Number(step.startRow ?? step.row) || 1;
            const eR = Number(step.endRow ?? sR);
            const set = new Set(normalizeHiddenIndices(activeSheet.hiddenRows));
            for (let r = Math.min(sR, eR); r <= Math.max(sR, eR); r++) set.add(r);
            activeSheet.hiddenRows = Array.from(set).sort((a, b) => a - b);
            changed = true;
            continue;
        }

        if (type === 'hide_cols') {
            const sC = resolveColIndex(step.startCol ?? step.col ?? 0, activeSheet.cells);
            const eC = resolveColIndex(step.endCol ?? sC, activeSheet.cells);
            const set = new Set(normalizeHiddenIndices(activeSheet.hiddenCols));
            for (let c = Math.min(sC, eC); c <= Math.max(sC, eC); c++) set.add(c);
            activeSheet.hiddenCols = Array.from(set).sort((a, b) => a - b);
            changed = true;
            continue;
        }

        if (type === 'unhide_all') {
            activeSheet.hiddenRows = [];
            activeSheet.hiddenCols = [];
            changed = true;
            continue;
        }

        if (type === 'conditional_format' && step.rule) {
            nextCondRules.push({
                id: `cr_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                range: step.range || 'USED',
                ...step.rule
            });
            changed = true;
            continue;
        }

        if (type === 'data_validation' && step.rule) {
            const bounds = parseRangeBounds(step.range || getSelectionStr(), activeSheet.cells, nextFocusCell);
            const valMap = { ...(activeSheet.validation || {}) };
            for (let r = bounds.minR; r <= bounds.maxR; r++) {
                for (let c = bounds.minC; c <= bounds.maxC; c++) {
                    const coord = `${colToLetter(c)}${r}`;
                    valMap[coord] = step.rule.type === 'number'
                        ? { type: 'number_range', min: step.rule.min ?? 0, max: step.rule.max ?? 100 }
                        : { type: 'list', items: Array.isArray(step.rule.items) ? step.rule.items : [] };
                }
            }
            activeSheet.validation = valMap;
            changed = true;
            continue;
        }

        if (type === 'create_chart' || type === 'update_chart') {
            const rawChart = step.chart || step;
            const resolvedChartType = rawChart.chartType || (
                rawChart.type && rawChart.type !== 'create_chart' && rawChart.type !== 'update_chart'
                    ? rawChart.type
                    : 'bar'
            );
            const bounds = parseRangeBounds(rawChart.range || 'USED', activeSheet.cells, nextFocusCell);
            const rangeStr = rawChart.range && String(rawChart.range).toUpperCase() !== 'USED'
                ? String(rawChart.range).toUpperCase()
                : `${colToLetter(bounds.minC)}${bounds.minR}:${colToLetter(bounds.maxC)}${bounds.maxR}`;
            const normalizedInput = { ...rawChart, type: resolvedChartType, range: rangeStr };
            const baseConfig = buildChartConfigFn ? buildChartConfigFn(normalizedInput) : normalizedInput;
            const newChartId = `ch_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
            const existingCharts = activeSheet.charts || [];
            activeSheet.charts = [
                ...existingCharts,
                {
                    ...baseConfig,
                    id: newChartId,
                    x: 340 + (existingCharts.length % 4) * 24,
                    y: 48 + (existingCharts.length % 4) * 24,
                    width: 440,
                    height: 290
                }
            ];
            createdChartId = newChartId;
            changed = true;
        }
    }

    if (!changed) return { changed: false };

    recalcAllSheets(workingSheets, nextNamedRanges);

    return {
        changed: true,
        undoSnapshot,
        workingSheets,
        activeSheetIndex: targetSheetIdx,
        title: nextTitle,
        namedRanges: nextNamedRanges,
        condRules: nextCondRules,
        colFilters: nextColFilters,
        autoFilterActive: nextAutoFilterActive,
        freezeRows: nextFreezeRows,
        freezeCols: nextFreezeCols,
        focusCell: nextFocusCell,
        selectionRange: nextSelection,
        createdChartId
    };
}
