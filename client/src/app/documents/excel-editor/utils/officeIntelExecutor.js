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
    analyzeSheetStructure,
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
    if (style.numFormat !== undefined || style.numFmt !== undefined) out.numFormat = style.numFormat || style.numFmt;
    return out;
}

function matchColumnField(spec, columns = []) {
    if (!spec || !Array.isArray(columns) || columns.length === 0) return null;
    const raw = String(spec).trim().toLowerCase();
    return (
        columns.find((c) => String(c.header || '').trim().toLowerCase() === raw) ||
        columns.find((c) => String(c.col || '').trim().toLowerCase() === raw) ||
        columns.find((c) => String(c.header || '').trim().toLowerCase().includes(raw)) ||
        null
    );
}

function quoteSheetForFormula(name) {
    const clean = String(name || 'Sheet1');
    return /[^A-Za-z0-9_]/.test(clean) ? `'${clean.replace(/'/g, "''")}'` : clean;
}

function buildAggValue(bucket, aggFn) {
    if (!bucket || bucket.count === 0) return 0;
    if (aggFn === 'COUNT') return bucket.count;
    if (aggFn === 'AVERAGE') return Number((bucket.sum / Math.max(1, bucket.numCount)).toFixed(2));
    if (aggFn === 'MAX') return bucket.numCount > 0 ? bucket.max : 0;
    if (aggFn === 'MIN') return bucket.numCount > 0 ? bucket.min : 0;
    return Number(bucket.sum.toFixed(2));
}

function executeCreatePivotStep({ step, workingSheets, originSheetName, currentTargetIdx }) {
    const desiredTarget = String(step.targetSheet || step.sheetName || 'Pivot Summary').trim().slice(0, 48) || 'Pivot Summary';

    // Pick source sheet that actually contains populated cells
    let sourceSheet = null;
    if (step.sourceSheet) {
        const idx = findSheetIndex(workingSheets, step.sourceSheet, -1);
        if (idx !== -1 && Object.keys(workingSheets[idx]?.cells || {}).length > 0) {
            sourceSheet = workingSheets[idx];
        }
    }
    if (!sourceSheet) {
        const originIdx = findSheetIndex(workingSheets, originSheetName, -1);
        if (originIdx !== -1 && Object.keys(workingSheets[originIdx]?.cells || {}).length > 0 && String(workingSheets[originIdx].name).toLowerCase() !== desiredTarget.toLowerCase()) {
            sourceSheet = workingSheets[originIdx];
        }
    }
    if (!sourceSheet) {
        sourceSheet = workingSheets.find((s) => String(s?.name || '').toLowerCase() !== desiredTarget.toLowerCase() && Object.keys(s?.cells || {}).length > 0)
            || workingSheets.find((s) => Object.keys(s?.cells || {}).length > 0);
    }
    if (!sourceSheet || !sourceSheet.cells) return { ok: false };

    const st = analyzeSheetStructure(sourceSheet.cells, 'A1', null);
    const cols = Array.isArray(st.columns) ? st.columns : [];
    if (cols.length === 0) return { ok: false };

    const rowCol = matchColumnField(step.rowField, cols)
        || cols.find((c) => c.role === 'label')
        || cols.find((c) => c.role !== 'summary_formula')
        || cols[0];

    let valCol = matchColumnField(step.valueField, cols);
    if (!valCol || valCol.col === rowCol.col) {
        valCol = cols.find((c) => c.role === 'input_metric' && c.col !== rowCol.col)
            || cols.find((c) => c.role === 'summary_formula' && c.col !== rowCol.col)
            || null;
    }

    let colFieldCol = step.colField ? matchColumnField(step.colField, cols) : null;
    if (colFieldCol && (colFieldCol.col === rowCol.col || (valCol && colFieldCol.col === valCol.col))) {
        colFieldCol = null;
    }

    let aggFn = String(step.aggFn || (valCol ? 'SUM' : 'COUNT')).trim().toUpperCase();
    if (!['SUM', 'AVERAGE', 'COUNT', 'MAX', 'MIN'].includes(aggFn)) aggFn = valCol ? 'SUM' : 'COUNT';
    if (!valCol) aggFn = 'COUNT';

    const startR = st.inputStartRow || 2;
    const endR = Math.max(startR, st.lastInputRow || st.lastPopulatedRow || startR);
    const rowMap = new Map();
    const colKeySet = new Set();

    const makeEmptyBucket = () => ({ sum: 0, count: 0, numCount: 0, max: -Infinity, min: Infinity });
    const updateBucket = (bucket, numVal, hasValidNum) => {
        bucket.count++;
        if (hasValidNum) {
            bucket.numCount++;
            bucket.sum += numVal;
            bucket.max = Math.max(bucket.max, numVal);
            bucket.min = Math.min(bucket.min, numVal);
        }
    };

    for (let r = startR; r <= endR; r++) {
        const rawRowVal = sourceSheet.cells[`${rowCol.col}${r}`]?.val;
        const rawValCell = valCol ? sourceSheet.cells[`${valCol.col}${r}`]?.val : 1;
        const rawColField = colFieldCol ? sourceSheet.cells[`${colFieldCol.col}${r}`]?.val : null;
        if ((rawRowVal === undefined || rawRowVal === null || rawRowVal === '') && (rawValCell === undefined || rawValCell === null || rawValCell === '')) {
            continue;
        }
        const rowKey = String(rawRowVal ?? '').trim() || '(Blanks)';
        const colKey = colFieldCol ? (String(rawColField ?? '').trim() || '(Blanks)') : null;
        const parsedNum = valCol
            ? Number(String(rawValCell ?? '').replace(/[$,%\s,]/g, ''))
            : 1;
        const hasValidNum = !isNaN(parsedNum) && rawValCell !== '' && rawValCell !== null && rawValCell !== undefined;

        if (!rowMap.has(rowKey)) {
            rowMap.set(rowKey, { total: makeEmptyBucket(), byCol: new Map() });
        }
        const rowEntry = rowMap.get(rowKey);
        updateBucket(rowEntry.total, parsedNum, hasValidNum);
        if (colKey !== null) {
            colKeySet.add(colKey);
            if (!rowEntry.byCol.has(colKey)) rowEntry.byCol.set(colKey, makeEmptyBucket());
            updateBucket(rowEntry.byCol.get(colKey), parsedNum, hasValidNum);
        }
    }

    const rowKeys = Array.from(rowMap.keys());
    if (rowKeys.length === 0) return { ok: false };

    const colKeys = colFieldCol ? Array.from(colKeySet).slice(0, 14) : [];
    const srcRef = quoteSheetForFormula(sourceSheet.name);

    // Resolve destination sheet (reuse empty matching pivot sheet or append fresh sheet)
    let destIdx = workingSheets.findIndex((s) => String(s?.name || '').trim().toLowerCase() === desiredTarget.toLowerCase());
    if (destIdx === -1 && workingSheets[currentTargetIdx] && Object.keys(workingSheets[currentTargetIdx].cells || {}).length === 0 && /pivot|summary/i.test(workingSheets[currentTargetIdx].name || '')) {
        destIdx = currentTargetIdx;
    }
    if (destIdx === -1) {
        const finalName = makeUniqueSheetName(workingSheets, desiredTarget);
        workingSheets.push({ name: finalName, cells: {}, charts: [], hiddenRows: [], hiddenCols: [] });
        destIdx = workingSheets.length - 1;
    }

    const destSheet = workingSheets[destIdx];
    destSheet.cells = {};

    const headerStyle = { bold: true, bg: '#0f172a', color: '#ffffff', align: 'left' };
    const headerNumStyle = { bold: true, bg: '#0f172a', color: '#ffffff', align: 'right' };
    const totalStyle = { bold: true, bg: '#e2e8f0', color: '#0f172a', align: 'right' };

    const includeTotals = step.includeTotals !== false;
    const totalRow = rowKeys.length + 2;
    let maxColIdx = 0;

    const buildCondFormula = (destR, colKeyOpt = null, targetColLetterOpt = null) => {
        const rRange = `${srcRef}!$${rowCol.col}$${startR}:$${rowCol.col}$${endR}`;
        const vRange = valCol ? `${srcRef}!$${valCol.col}$${startR}:$${valCol.col}$${endR}` : rRange;
        if (colKeyOpt && targetColLetterOpt && colFieldCol) {
            const cRange = `${srcRef}!$${colFieldCol.col}$${startR}:$${colFieldCol.col}$${endR}`;
            if (aggFn === 'COUNT') return `=COUNTIFS(${rRange}, $A${destR}, ${cRange}, ${targetColLetterOpt}$1)`;
            if (aggFn === 'AVERAGE') return `=AVERAGEIFS(${vRange}, ${rRange}, $A${destR}, ${cRange}, ${targetColLetterOpt}$1)`;
            if (aggFn === 'SUM') return `=SUMIFS(${vRange}, ${rRange}, $A${destR}, ${cRange}, ${targetColLetterOpt}$1)`;
            return null;
        }
        if (aggFn === 'COUNT') return `=COUNTIF(${rRange}, A${destR})`;
        if (aggFn === 'AVERAGE') return `=AVERAGEIF(${rRange}, A${destR}, ${vRange})`;
        if (aggFn === 'SUM') return `=SUMIF(${rRange}, A${destR}, ${vRange})`;
        return null;
    };

    if (colKeys.length > 0) {
        // 2D Cross-tab Pivot Matrix
        destSheet.cells.A1 = { val: rowCol.header || 'Row Label', ...headerStyle };
        colKeys.forEach((ck, idx) => {
            const cL = colToLetter(idx + 1);
            destSheet.cells[`${cL}1`] = { val: ck, ...headerNumStyle };
        });
        const totalColIdx = colKeys.length + 1;
        const totalColL = colToLetter(totalColIdx);
        destSheet.cells[`${totalColL}1`] = { val: 'Grand Total', ...headerNumStyle };
        maxColIdx = totalColIdx;

        rowKeys.forEach((rk, rIdx) => {
            const destR = rIdx + 2;
            const entry = rowMap.get(rk);
            destSheet.cells[`A${destR}`] = { val: rk, bold: true };
            colKeys.forEach((ck, cOffset) => {
                const cL = colToLetter(cOffset + 1);
                const bucket = entry.byCol.get(ck);
                const val = buildAggValue(bucket, aggFn);
                const formula = buildCondFormula(destR, ck, cL);
                destSheet.cells[`${cL}${destR}`] = formula ? { formula, val, align: 'right' } : { val, align: 'right' };
            });
            const lastValColL = colToLetter(colKeys.length);
            const rowAggFn = aggFn === 'AVERAGE' ? 'AVERAGE' : aggFn === 'MAX' ? 'MAX' : aggFn === 'MIN' ? 'MIN' : 'SUM';
            const rowTotalVal = buildAggValue(entry.total, aggFn);
            destSheet.cells[`${totalColL}${destR}`] = {
                formula: `=${rowAggFn}(B${destR}:${lastValColL}${destR})`,
                val: rowTotalVal,
                bold: true,
                align: 'right'
            };
        });

        if (includeTotals) {
            destSheet.cells[`A${totalRow}`] = { val: 'Grand Total', bold: true, bg: '#e2e8f0', color: '#0f172a', align: 'left' };
            for (let c = 1; c <= totalColIdx; c++) {
                const cL = colToLetter(c);
                const colAgg = aggFn === 'AVERAGE' ? 'AVERAGE' : aggFn === 'MAX' ? 'MAX' : aggFn === 'MIN' ? 'MIN' : 'SUM';
                destSheet.cells[`${cL}${totalRow}`] = {
                    formula: `=${colAgg}(${cL}2:${cL}${totalRow - 1})`,
                    val: 0,
                    ...totalStyle
                };
            }
        }
    } else {
        // 1D Grouped Pivot Summary: Group | Aggregated Value | Count | % of Total
        const aggLabel = valCol
            ? `${aggFn === 'SUM' ? 'Total' : aggFn === 'AVERAGE' ? 'Avg' : aggFn} ${valCol.header}`
            : 'Count';
        const showShareCol = aggFn === 'SUM' || aggFn === 'COUNT';
        destSheet.cells.A1 = { val: rowCol.header || 'Group', ...headerStyle };
        destSheet.cells.B1 = { val: aggLabel, ...headerNumStyle };
        destSheet.cells.C1 = { val: 'Records', ...headerNumStyle };
        maxColIdx = 2;
        if (showShareCol) {
            destSheet.cells.D1 = { val: '% Share', ...headerNumStyle };
            maxColIdx = 3;
        }

        const grandSum = rowKeys.reduce((acc, rk) => acc + buildAggValue(rowMap.get(rk).total, aggFn), 0);
        const totalCount = rowKeys.reduce((acc, rk) => acc + rowMap.get(rk).total.count, 0);

        rowKeys.forEach((rk, rIdx) => {
            const destR = rIdx + 2;
            const bucket = rowMap.get(rk).total;
            const aggVal = buildAggValue(bucket, aggFn);
            const fMain = buildCondFormula(destR);
            const countFormula = `=COUNTIF(${srcRef}!$${rowCol.col}$${startR}:$${rowCol.col}$${endR}, A${destR})`;

            destSheet.cells[`A${destR}`] = { val: rk, bold: true };
            destSheet.cells[`B${destR}`] = fMain ? { formula: fMain, val: aggVal, align: 'right' } : { val: aggVal, align: 'right' };
            destSheet.cells[`C${destR}`] = { formula: countFormula, val: bucket.count, align: 'right' };
            if (showShareCol) {
                const denom = includeTotals ? `$B$${totalRow}` : String(grandSum || 1);
                const shareVal = grandSum > 0 ? Number((aggVal / grandSum).toFixed(4)) : 0;
                destSheet.cells[`D${destR}`] = {
                    formula: includeTotals ? `=IF(${denom}>0, B${destR}/${denom}, 0)` : `=B${destR}/${denom}`,
                    val: shareVal,
                    numFormat: 'percent',
                    align: 'right'
                };
            }
        });

        if (includeTotals) {
            const lastDataR = totalRow - 1;
            const totalAggFn = aggFn === 'AVERAGE' ? 'AVERAGE' : aggFn === 'MAX' ? 'MAX' : aggFn === 'MIN' ? 'MIN' : 'SUM';
            const bTotalVal = aggFn === 'AVERAGE'
                ? Number((grandSum / Math.max(1, rowKeys.length)).toFixed(2))
                : aggFn === 'MAX'
                    ? Math.max(...rowKeys.map((rk) => buildAggValue(rowMap.get(rk).total, aggFn)))
                    : aggFn === 'MIN'
                        ? Math.min(...rowKeys.map((rk) => buildAggValue(rowMap.get(rk).total, aggFn)))
                        : Number(grandSum.toFixed(2));

            destSheet.cells[`A${totalRow}`] = { val: 'Grand Total', bold: true, bg: '#e2e8f0', color: '#0f172a', align: 'left' };
            destSheet.cells[`B${totalRow}`] = {
                formula: `=${totalAggFn}(B2:B${lastDataR})`,
                val: bTotalVal,
                ...totalStyle
            };
            destSheet.cells[`C${totalRow}`] = {
                formula: `=SUM(C2:C${lastDataR})`,
                val: totalCount,
                ...totalStyle
            };
            if (showShareCol) {
                destSheet.cells[`D${totalRow}`] = {
                    formula: `=SUM(D2:D${lastDataR})`,
                    val: 1,
                    numFormat: 'percent',
                    ...totalStyle
                };
            }
        }
    }

    const lastR = includeTotals ? totalRow : rowKeys.length + 1;
    const borderPatch = buildRangeBordersPatch(destSheet.cells, { minC: 0, maxC: maxColIdx, minR: 1, maxR: lastR }, 'all', { color: '#cbd5e1' });
    Object.entries(borderPatch).forEach(([coord, cObj]) => {
        destSheet.cells[coord] = cObj;
    });

    const widths = { ...(destSheet.colWidths || {}) };
    for (let c = 0; c <= maxColIdx; c++) {
        const colL = colToLetter(c);
        let maxLen = 10;
        for (let r = 1; r <= lastR; r++) {
            maxLen = Math.max(maxLen, String(destSheet.cells[`${colL}${r}`]?.val ?? '').length);
        }
        widths[colL] = Math.max(116, Math.min(300, maxLen * 8 + 28));
    }
    destSheet.colWidths = widths;
    destSheet.freezeRows = 1;

    return {
        ok: true,
        destIdx,
        endCoord: `${colToLetter(maxColIdx)}${lastR}`,
        freezeRows: 1
    };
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
    const originSheetName = workingSheets[targetSheetIdx]?.name || 'Sheet1';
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

        // Pivot table / summary generation across source sheet rows
        if (['create_pivot', 'pivot_table', 'pivot', 'summary_pivot'].includes(type)) {
            const pvRes = executeCreatePivotStep({
                step,
                workingSheets,
                originSheetName,
                currentTargetIdx: targetSheetIdx
            });
            if (pvRes.ok) {
                targetSheetIdx = pvRes.destIdx;
                nextFocusCell = 'A1';
                nextSelection = { start: 'A1', end: pvRes.endCoord };
                if (pvRes.freezeRows !== undefined) nextFreezeRows = pvRes.freezeRows;
                changed = true;
            }
            continue;
        }

        // Data table / formulas / cells steps
        if (['generate_table', 'apply_cells', 'insert_formula', 'insert_column', 'summary_rows', 'batch_update'].includes(type)) {
            if (
                type === 'generate_table' &&
                (!step.tableData?.rows || step.tableData.rows.length === 0) &&
                /pivot|summary/i.test(String(activeSheet.name || step.targetSheet || ''))
            ) {
                const pvRes = executeCreatePivotStep({
                    step: { ...step, targetSheet: step.targetSheet || activeSheet.name },
                    workingSheets,
                    originSheetName,
                    currentTargetIdx: targetSheetIdx
                });
                if (pvRes.ok) {
                    targetSheetIdx = pvRes.destIdx;
                    nextFocusCell = 'A1';
                    nextSelection = { start: 'A1', end: pvRes.endCoord };
                    if (pvRes.freezeRows !== undefined) nextFreezeRows = pvRes.freezeRows;
                    changed = true;
                }
                continue;
            }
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
