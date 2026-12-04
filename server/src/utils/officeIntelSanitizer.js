const SUMMARY_LABEL_RE = /^(?:total|grand\s*total|all\s*students?(?:\s*total)?|sum|overall|sub\s*total|subtotal|avg|average|mean|median|mode|max|maximum|highest|top(?:\s*score)?|min|minimum|lowest|bottom|count|summary|std\s*dev|stdev|percentage|pct|%|grade|rank|result|status|remarks?)(?:\b|$)/i;
const ID_HEADER_RE = /^(?:s\.?\s*no\.?|sr\.?\s*no\.?|serial(?:\s*no\.?)?|roll\s*(?:no\.?|num|number)?|id|emp(?:loyee)?\s*id|student\s*id|reg(?:istration)?\s*(?:no\.?|number)?|admission\s*(?:no\.?|number)?|code|year|#)$/i;
const AGG_FN_RE = /^(?:SUM|AVERAGE|MEAN|MEDIAN|MODE(?:\.SNGL)?|MIN|MAX|COUNT|COUNTA|STDEV(?:\.[SP])?|VAR(?:\.[SP])?)$/i;
const VERTICAL_AGG_PREFIX_RE = /^=\s*(?:SUM|AVERAGE|MEAN|MEDIAN|MODE(?:\.SNGL)?|MIN|MAX|COUNT|COUNTA|STDEV(?:\.[SP])?|VAR(?:\.[SP])?)\s*\(/i;

function colToLetter(colIdx) {
    let n = Math.max(0, Number(colIdx) || 0) + 1;
    let str = '';
    while (n > 0) {
        const mod = (n - 1) % 26;
        str = String.fromCharCode(65 + mod) + str;
        n = Math.floor((n - mod) / 26);
    }
    return str;
}

function letterToCol(letters) {
    const clean = String(letters || '').toUpperCase().replace(/[^A-Z]/g, '');
    if (!clean) return 0;
    let col = 0;
    for (let i = 0; i < clean.length; i++) {
        col = col * 26 + (clean.charCodeAt(i) - 64);
    }
    return col - 1;
}

function parseCellCoord(coord) {
    const m = String(coord || '').trim().toUpperCase().match(/^\$?([A-Z]+)\$?([0-9]+)$/);
    if (!m) return null;
    return { col: letterToCol(m[1]), row: parseInt(m[2], 10), colLetter: m[1] };
}

function analyzeTableDataStructure(tableData) {
    if (!tableData || !Array.isArray(tableData.headers)) return null;
    const startP = parseCellCoord(tableData.startCell || 'A1') || { col: 0, row: 1 };
    const startCol = startP.col;
    const startRow = startP.row;
    const headers = tableData.headers;
    const rows = Array.isArray(tableData.rows) ? tableData.rows : [];
    const inputStartRow = startRow + 1;

    const summaryRowSet = new Set();
    const inputRowNumbers = [];

    rows.forEach((rowArr, rIdx) => {
        if (!Array.isArray(rowArr)) return;
        const absRow = inputStartRow + rIdx;
        const firstText = String(rowArr[0] ?? '').trim();
        const secondText = String(rowArr[1] ?? '').trim();
        const hasLabel = (firstText && isNaN(Number(firstText)) && SUMMARY_LABEL_RE.test(firstText)) ||
            (secondText && isNaN(Number(secondText)) && SUMMARY_LABEL_RE.test(secondText));
        const verticalFormulaCount = rowArr.filter((v) => typeof v === 'string' && VERTICAL_AGG_PREFIX_RE.test(v)).length;

        if (hasLabel || verticalFormulaCount >= 2) {
            summaryRowSet.add(absRow);
        } else {
            inputRowNumbers.push(absRow);
        }
    });

    const lastInputRow = inputRowNumbers[inputRowNumbers.length - 1] ?? (inputStartRow + Math.max(0, rows.length - 1));
    const inputColLetters = [];
    const summaryColLetters = [];
    const identifierColLetters = [];

    headers.forEach((h, cIdx) => {
        const colL = colToLetter(startCol + cIdx);
        const hStr = String(h ?? '').trim();
        if (SUMMARY_LABEL_RE.test(hStr)) {
            summaryColLetters.push(colL);
            return;
        }
        if (ID_HEADER_RE.test(hStr)) {
            identifierColLetters.push(colL);
            return;
        }
        const vals = rows
            .filter((_, rIdx) => !summaryRowSet.has(inputStartRow + rIdx))
            .map((r) => (Array.isArray(r) ? r[cIdx] : undefined))
            .filter((v) => v !== undefined && v !== null && String(v).trim() !== '');
        const numCount = vals.filter((v) => !isNaN(Number(v)) || (typeof v === 'string' && v.trim().startsWith('='))).length;
        const formulaCount = vals.filter((v) => typeof v === 'string' && v.trim().startsWith('=')).length;

        if (formulaCount > 0 && formulaCount >= Math.ceil(vals.length / 2)) {
            summaryColLetters.push(colL);
        } else if (numCount > 0 && numCount >= Math.ceil(vals.length / 2)) {
            inputColLetters.push(colL);
        }
    });

    const lastInputColIdx = inputColLetters.length > 0
        ? letterToCol(inputColLetters[inputColLetters.length - 1])
        : startCol + Math.max(0, headers.length - 1);

    return {
        isEmpty: false,
        headerRow: startRow,
        inputStartRow,
        lastInputRow,
        lastPopulatedRow: inputStartRow + Math.max(0, rows.length - 1),
        firstColIdx: startCol,
        lastPopulatedColIdx: startCol + Math.max(0, headers.length - 1),
        firstEmptyAfterInputColLetter: colToLetter(lastInputColIdx + 1),
        nextHorizontalColLetter: colToLetter(startCol + headers.length),
        nextVerticalRow: inputStartRow + rows.length,
        inputColLetters,
        summaryColLetters,
        identifierColLetters,
        summaryRowNumbers: Array.from(summaryRowSet)
    };
}

function buildEffectiveStructure(sheetContext = {}) {
    if (sheetContext?.structure && !sheetContext.structure.isEmpty) {
        return sheetContext.structure;
    }

    const sampleRows = Array.isArray(sheetContext?.sampleRows) ? sheetContext.sampleRows : [];
    const columns = Array.isArray(sheetContext?.columns) ? sheetContext.columns : [];
    if (sampleRows.length === 0 && columns.length === 0) {
        return { isEmpty: true };
    }

    const summaryRowSet = new Set(
        sampleRows
            .filter((r) => r?.isSummaryRow || Object.entries(r || {}).some(([k, v]) =>
                k !== 'row' && k !== 'isHeader' && k !== 'isSummaryRow' && typeof v === 'string' && SUMMARY_LABEL_RE.test(v.trim())
            ))
            .map((r) => Number(r.row))
            .filter(Boolean)
    );

    const dataRowNums = sampleRows
        .filter((r) => !r?.isHeader && !summaryRowSet.has(Number(r?.row)))
        .map((r) => Number(r.row))
        .filter(Boolean)
        .sort((a, b) => a - b);

    const inputColLetters = [];
    const summaryColLetters = [];
    const identifierColLetters = [];

    columns.forEach((col) => {
        const colL = String(col?.col || '').toUpperCase();
        if (!colL) return;
        const h = String(col?.header || '').trim();
        if (col.role === 'summary_formula' || SUMMARY_LABEL_RE.test(h)) summaryColLetters.push(colL);
        else if (col.role === 'identifier' || ID_HEADER_RE.test(h)) identifierColLetters.push(colL);
        else if (col.role === 'input_metric' || col.role === 'input') inputColLetters.push(colL);
    });

    const maxSampleRow = sampleRows.reduce((acc, r) => Math.max(acc, Number(r?.row) || 0), 1);
    const maxColIdx = columns.reduce((acc, c) => Math.max(acc, letterToCol(c?.col || 'A')), 0);
    const lastInputColIdx = inputColLetters.length > 0 ? letterToCol(inputColLetters[inputColLetters.length - 1]) : maxColIdx;

    return {
        isEmpty: false,
        headerRow: sampleRows.find((r) => r?.isHeader)?.row || 1,
        inputStartRow: dataRowNums[0] || 2,
        lastInputRow: dataRowNums[dataRowNums.length - 1] || maxSampleRow,
        lastPopulatedRow: maxSampleRow,
        firstColIdx: 0,
        lastPopulatedColIdx: maxColIdx,
        firstEmptyAfterInputColLetter: colToLetter(lastInputColIdx + 1),
        nextHorizontalColLetter: colToLetter(maxColIdx + 1),
        nextVerticalRow: maxSampleRow + 1,
        inputColLetters,
        summaryColLetters,
        identifierColLetters,
        summaryRowNumbers: Array.from(summaryRowSet)
    };
}

function sanitizeAggregateFormulaWithStructure(formulaStr, structure, { targetCoord = null } = {}) {
    if (!formulaStr || typeof formulaStr !== 'string' || !formulaStr.trim().startsWith('=')) return formulaStr;
    if (!structure || structure.isEmpty) return formulaStr;

    const targetP = targetCoord ? parseCellCoord(targetCoord) : null;
    const summaryRows = new Set(structure.summaryRowNumbers || []);
    const summaryCols = new Set(structure.summaryColLetters || []);
    const idCols = new Set(structure.identifierColLetters || []);
    const inputCols = structure.inputColLetters || [];
    const inputStartRow = structure.inputStartRow || 2;
    const lastInputRow = structure.lastInputRow || inputStartRow;

    return formulaStr.replace(/([A-Za-z0-9_.]+)\(([^()]+)\)/g, (full, fnName, inner) => {
        if (!AGG_FN_RE.test(fnName)) return full;
        const fixedArgs = inner.split(',').map((rawArg) => {
            const trimmed = rawArg.trim();
            const rm = trimmed.match(/^(?:('[^']+'!|[A-Za-z0-9_]+!))?(\$?[A-Za-z]+)(\$?[0-9]+):(\$?[A-Za-z]+)(\$?[0-9]+)$/);
            if (!rm) return trimmed;
            const [, prefix = '', c1Raw, r1Raw, c2Raw, r2Raw] = rm;
            if (prefix) return trimmed;

            const c1 = letterToCol(c1Raw.replace(/\$/g, '').toUpperCase());
            const r1 = parseInt(r1Raw.replace(/\$/g, ''), 10);
            const c2 = letterToCol(c2Raw.replace(/\$/g, '').toUpperCase());
            const r2 = parseInt(r2Raw.replace(/\$/g, ''), 10);
            const minC = Math.min(c1, c2);
            const maxC = Math.max(c1, c2);
            const minR = Math.min(r1, r2);
            const maxR = Math.max(r1, r2);

            // Vertical aggregation across rows in a single column: strip trailing Total/Max/Min/Summary rows
            if (minC === maxC && minR >= inputStartRow && maxR > lastInputRow) {
                let safeMaxR = maxR;
                let trimmedSummary = false;
                while (safeMaxR > minR && (summaryRows.has(safeMaxR) || safeMaxR > lastInputRow)) {
                    safeMaxR--;
                    trimmedSummary = true;
                }
                const targetIsBelowInputs = targetP ? (targetP.row > lastInputRow || summaryRows.has(targetP.row)) : true;
                if (trimmedSummary && targetIsBelowInputs && safeMaxR >= minR) {
                    const colL = colToLetter(minC);
                    return `${c1Raw.startsWith('$') ? '$' : ''}${colL}${r1Raw.startsWith('$') ? '$' : ''}${minR}:${c2Raw.startsWith('$') ? '$' : ''}${colL}${r2Raw.startsWith('$') ? '$' : ''}${safeMaxR}`;
                }
            }

            // Horizontal aggregation across columns in a single row: exclude identifier cols (Roll No/S.No) and summary cols (Total/Average)
            if (minR === maxR && inputCols.length > 0 && !(targetP && summaryRows.has(targetP.row))) {
                let safeMinC = minC;
                let safeMaxC = maxC;
                const firstInputIdx = letterToCol(inputCols[0]);
                const lastInputIdx = letterToCol(inputCols[inputCols.length - 1]);
                while (safeMinC < safeMaxC && idCols.has(colToLetter(safeMinC))) {
                    safeMinC = Math.max(safeMinC + 1, firstInputIdx);
                }
                while (safeMaxC > safeMinC && summaryCols.has(colToLetter(safeMaxC)) && safeMaxC > lastInputIdx) {
                    safeMaxC--;
                }
                if (safeMinC !== minC || safeMaxC !== maxC) {
                    return `${c1Raw.startsWith('$') ? '$' : ''}${colToLetter(safeMinC)}${r1Raw.startsWith('$') ? '$' : ''}${minR}:${c2Raw.startsWith('$') ? '$' : ''}${colToLetter(safeMaxC)}${r2Raw.startsWith('$') ? '$' : ''}${maxR}`;
                }
            }

            return trimmed;
        });
        return `${fnName}(${fixedArgs.join(', ')})`;
    });
}

const DATA_ONLY_EXCLUSION_RE = /\b(?:only\s+(?:the\s+)?data|only\s+(?:a\s+)?table|just\s+(?:the\s+)?(?:data|table|list|rows)|without\s+(?:any\s+)?(?:totals?|formulas?|aggregates?|summary)|no\s+(?:totals?|formulas?|aggregates?|summary)|raw\s+data)\b/i;
const AGGREGATE_INTENT_RE = /\b(total|totals|sum|average|avg|mean|max|maximum|min|minimum|count|median|mode|stdev|std\s*dev|percentage|pct|formula|formulas|calculate|compute|aggregate|aggregates|summary|statistics|stats|subtotal|grand\s*total|profit|tax|discount|margin|net|ratio|slope|intercept|grade|rank|molarity|dilution|ph|pivot|pivot\s*table|pivot\s*summary|group\s*by|cross\s*tab|crosstab|breakdown|summarize|roll\s*up)\b/i;
const PIVOT_INTENT_RE = /\b(pivot(?:\s*(?:table|summary|report|sheet|tab))?|group\s*by|cross\s*tab|crosstab|breakdown\s+by)\b/i;
const TABLE_CREATION_INTENT_RE = /\b(create|generate|make|build|populate|add|list|fill|prepare)\b/i;

function analyzePromptIntent(prompt = '') {
    const raw = String(prompt || '').trim();
    const isPivot = PIVOT_INTENT_RE.test(raw);
    const explicitDataOnly = !isPivot && DATA_ONLY_EXCLUSION_RE.test(raw);
    const requestedAggregates = isPivot || (!explicitDataOnly && AGGREGATE_INTENT_RE.test(raw));
    const createsData = TABLE_CREATION_INTENT_RE.test(raw);
    const wantsDataOnly = explicitDataOnly || (createsData && !requestedAggregates);
    const mentionsNewSheet = /\b(new\s+(?:sheet|tab|worksheet)|separate\s+sheet|another\s+sheet|create\s+(?:a\s+)?sheet)\b/i.test(raw) || isPivot;
    const sheetNameMatch = raw.match(/\b(?:called|named|titled)\s+["']?([A-Za-z0-9 _-]{1,40})["']?/i);

    let pivotAggFn = 'SUM';
    if (/\b(average|avg|mean)\b/i.test(raw)) pivotAggFn = 'AVERAGE';
    else if (/\b(count|how many|frequency)\b/i.test(raw)) pivotAggFn = 'COUNT';
    else if (/\b(max|maximum|highest)\b/i.test(raw)) pivotAggFn = 'MAX';
    else if (/\b(min|minimum|lowest)\b/i.test(raw)) pivotAggFn = 'MIN';

    return {
        isPivot,
        pivotAggFn,
        explicitDataOnly,
        requestedAggregates,
        wantsDataOnly,
        mentionsNewSheet,
        requestedSheetName: sheetNameMatch ? sheetNameMatch[1].trim() : null
    };
}

function stripUnsolicitedAggregatesFromTable(tableData) {
    if (!tableData || !Array.isArray(tableData.headers) || !Array.isArray(tableData.rows)) return tableData;
    const headers = [...tableData.headers];
    let rows = tableData.rows.map((r) => (Array.isArray(r) ? [...r] : r));

    // 1. Strip summary rows at tail (e.g. Total, Max, Min, Average) or formula-only summary rows
    rows = rows.filter((r) => {
        if (!Array.isArray(r)) return true;
        const c0 = String(r[0] ?? '').trim();
        const c1 = String(r[1] ?? '').trim();
        const labelMatch = (c0 && isNaN(Number(c0)) && SUMMARY_LABEL_RE.test(c0)) ||
            (c1 && isNaN(Number(c1)) && SUMMARY_LABEL_RE.test(c1));
        const verticalAggCount = r.filter((v) => typeof v === 'string' && VERTICAL_AGG_PREFIX_RE.test(v.trim())).length;
        return !(labelMatch && (verticalAggCount > 0 || r.some((v) => typeof v === 'string' && v.trim().startsWith('=')))) && verticalAggCount < 2;
    });

    // 2. Strip trailing formula-backed summary columns (e.g. Total, Average) when pure data was requested
    const keepColIndices = headers.map((h, idx) => {
        const headerStr = String(h ?? '').trim();
        const isSummaryColHeader = SUMMARY_LABEL_RE.test(headerStr);
        if (!isSummaryColHeader) return true;
        const hasFormulaInCol = rows.some((r) => Array.isArray(r) && typeof r[idx] === 'string' && r[idx].trim().startsWith('='));
        return !hasFormulaInCol;
    });

    return {
        ...tableData,
        headers: headers.filter((_, idx) => keepColIndices[idx]),
        rows: rows.map((r) => (Array.isArray(r) ? r.filter((_, idx) => keepColIndices[idx]) : r))
    };
}

function buildSuggestedNextActions(parsedData, sheetContext = {}, intent = {}) {
    const raw = Array.isArray(parsedData?.suggestedActions) ? parsedData.suggestedActions : [];
    const cleaned = raw
        .filter((item) => item && typeof item === 'object' && item.label && item.prompt)
        .map((item) => ({
            label: String(item.label).trim().slice(0, 48),
            prompt: String(item.prompt).trim()
        }))
        .slice(0, 4);
    if (cleaned.length >= 2) return cleaned;

    const suggestions = [...cleaned];
    const pushUnique = (label, promptText) => {
        if (suggestions.length >= 4) return;
        if (!suggestions.some((s) => s.label.toLowerCase() === label.toLowerCase())) {
            suggestions.push({ label, prompt: promptText });
        }
    };

    const hasTableCreated = Boolean(parsedData?.tableData || parsedData?.actions?.some((a) => a?.type === 'generate_table'));
    const hasPivotCreated = Boolean(parsedData?.actions?.some((a) => ['create_pivot', 'pivot_table', 'pivot'].includes(String(a?.type || '').toLowerCase())));
    const hasChartCreated = Boolean(parsedData?.chartData || parsedData?.actions?.some((a) => a?.type === 'create_chart'));

    if (intent.isPivot || hasPivotCreated) {
        pushUnique('Insert 3D Pivot Chart', 'Create a 3D column chart visualizing the pivot summary results');
        pushUnique('Sort Pivot Descending', 'Sort the pivot summary descending by its aggregated value column');
        pushUnique('Switch to Average Pivot', 'Create a pivot summary showing Average instead of Sum by category');
        pushUnique('Format Pivot Currency', 'Format the pivot numeric totals as currency and auto-fit all columns');
        return suggestions;
    }

    if (intent.wantsDataOnly && hasTableCreated) {
        pushUnique('Add Total Column', 'Add a horizontal Total column right after the last numeric input column');
        pushUnique('Add Max / Min / Avg', 'Add Max, Min, and Average summary rows below the table excluding any Total row');
        pushUnique('Format Header & Borders', 'Bold row 1 with emerald header fill, add all grid borders, and auto-fit column widths');
        pushUnique('Create 3D Bar Chart', 'Create a 3D column chart for the active table range');
    } else {
        if (!hasChartCreated) {
            pushUnique('Insert 3D Chart', 'Create a 3D column chart for this dataset with dark slate theme');
        }
        pushUnique('Format & Add Borders', 'Bold row 1 headers, add all borders across used range, and auto-fit columns');
        pushUnique('Freeze Header Row', 'Freeze row 1 so headers stay visible while scrolling');
        pushUnique('Sort Descending', 'Sort the table descending by the main numeric column');
    }

    return suggestions;
}

function sanitizeOfficeIntelSpreadsheetResponse(parsedData, sheetContext = {}, userPrompt = '') {
    if (!parsedData || typeof parsedData !== 'object') return parsedData;
    const next = { ...parsedData };
    const intent = analyzePromptIntent(userPrompt);
    let structure = buildEffectiveStructure(sheetContext);

    const sanitizeTableObj = (tableObj) => {
        if (!tableObj || !Array.isArray(tableObj.headers) || !Array.isArray(tableObj.rows)) return tableObj;
        let working = intent.wantsDataOnly ? stripUnsolicitedAggregatesFromTable(tableObj) : tableObj;
        const startP = parseCellCoord(working.startCell || 'A1') || { col: 0, row: 1 };
        const tableStruct = analyzeTableDataStructure(working);
        if (tableStruct) {
            working = {
                ...working,
                rows: working.rows.map((rowArr, rIdx) => {
                    if (!Array.isArray(rowArr)) return rowArr;
                    const absRow = startP.row + 1 + rIdx;
                    return rowArr.map((cellVal, cIdx) => {
                        if (typeof cellVal !== 'string' || !cellVal.trim().startsWith('=')) return cellVal;
                        const coord = `${colToLetter(startP.col + cIdx)}${absRow}`;
                        return sanitizeAggregateFormulaWithStructure(cellVal, tableStruct, { targetCoord: coord });
                    });
                })
            };
            if (structure.isEmpty) structure = tableStruct;
        }
        return working;
    };

    // 1. Sanitize tableData internally against its own generated structure (and strip unsolicited aggregates if data-only)
    if (next.tableData) {
        next.tableData = sanitizeTableObj(next.tableData);
    }

    if (intent.wantsDataOnly) {
        delete next.columnData;
        delete next.columns;
        delete next.summaryRows;
        if (typeof next.formula === 'string' && VERTICAL_AGG_PREFIX_RE.test(next.formula.trim())) {
            delete next.formula;
        }
    }

    // 2. Sanitize single or multiple horizontal derived columns (placement + formula ranges)
    const sanitizeColSpec = (colSpec, offsetIdx = 0) => {
        if (!colSpec || typeof colSpec !== 'object') return colSpec;
        const startRow = colSpec.startRow || structure.inputStartRow || 2;
        let colL = colSpec.targetColLetter
            ? String(colSpec.targetColLetter).toUpperCase().replace(/[^A-Z]/g, '')
            : '';
        if (!colL && structure.nextHorizontalColLetter) {
            colL = colToLetter(letterToCol(structure.nextHorizontalColLetter) + offsetIdx);
        }
        const safeColIdx = letterToCol(colL || 'A');
        const formulas = Array.isArray(colSpec.formulas)
            ? colSpec.formulas.map((f, i) => sanitizeAggregateFormulaWithStructure(f, structure, {
                targetCoord: `${colToLetter(safeColIdx)}${startRow + i}`
            }))
            : colSpec.formulas;
        return {
            ...colSpec,
            targetColLetter: colL || colSpec.targetColLetter,
            startRow,
            formulas
        };
    };

    if (next.columnData) {
        next.columnData = sanitizeColSpec(next.columnData, 0);
    }
    if (Array.isArray(next.columns)) {
        next.columns = next.columns.map((c, idx) => sanitizeColSpec(c, idx));
    }

    // 3. Sanitize structured summaryRows vertically placed below inputs
    if (Array.isArray(next.summaryRows)) {
        let nextRow = structure.nextVerticalRow || (structure.lastPopulatedRow ? structure.lastPopulatedRow + 1 : 2);
        next.summaryRows = next.summaryRows.map((sRow) => {
            if (!sRow || typeof sRow !== 'object') return sRow;
            const rawRow = sRow.row || sRow.targetRow;
            const safeRow = (!rawRow || (!structure.isEmpty && rawRow <= (structure.lastInputRow || 1)))
                ? nextRow
                : rawRow;
            nextRow = Math.max(nextRow, safeRow) + 1;
            const cellMapKey = sRow.cells ? 'cells' : (sRow.formulas ? 'formulas' : 'cells');
            const rawCells = sRow.cells || sRow.formulas || {};
            const fixedCells = {};
            Object.entries(rawCells).forEach(([k, v]) => {
                const coord = /^[A-Z]+$/i.test(k) ? `${k.toUpperCase()}${safeRow}` : k.toUpperCase();
                fixedCells[k] = typeof v === 'string'
                    ? sanitizeAggregateFormulaWithStructure(v, structure, { targetCoord: coord })
                    : v;
            });
            return {
                ...sRow,
                row: safeRow,
                [cellMapKey]: fixedCells
            };
        });
    }

    // 4. Sanitize batchUpdates / updates map
    ['batchUpdates', 'updates'].forEach((key) => {
        if (next[key] && typeof next[key] === 'object') {
            const cleaned = {};
            Object.entries(next[key]).forEach(([coord, val]) => {
                cleaned[coord] = typeof val === 'string'
                    ? sanitizeAggregateFormulaWithStructure(val, structure, { targetCoord: coord })
                    : val;
            });
            next[key] = cleaned;
        }
    });

    // 5. Sanitize top-level formula
    if (typeof next.formula === 'string') {
        next.formula = sanitizeAggregateFormulaWithStructure(next.formula, structure, {
            targetCoord: next.targetCell || sheetContext?.activeCell || 'A1'
        });
    }

    // 6. Sanitize multi-step actions[] pipeline
    if (Array.isArray(next.actions)) {
        next.actions = next.actions
            .filter((act) => {
                if (!act || typeof act !== 'object') return false;
                if (intent.wantsDataOnly && ['insert_column', 'summary_rows', 'insert_formula'].includes(act.type)) {
                    return false;
                }
                // Drop empty generate_table stubs on pivot requests so create_pivot runs cleanly
                if (intent.isPivot && act.type === 'generate_table' && (!Array.isArray(act.tableData?.rows) || act.tableData.rows.length === 0)) {
                    return false;
                }
                return true;
            })
            .map((act) => {
                const copy = { ...act };
                const tLow = String(copy.type || '').toLowerCase();
                if (tLow === 'pivot_table' || tLow === 'pivot' || tLow === 'summary_pivot') {
                    copy.type = 'create_pivot';
                }
                if (copy.tableData) copy.tableData = sanitizeTableObj(copy.tableData);
                if (copy.columnData) copy.columnData = sanitizeColSpec(copy.columnData, 0);
                if (Array.isArray(copy.columns)) copy.columns = copy.columns.map((c, idx) => sanitizeColSpec(c, idx));
                if (typeof copy.formula === 'string') {
                    copy.formula = sanitizeAggregateFormulaWithStructure(copy.formula, structure, {
                        targetCoord: copy.targetCell || sheetContext?.activeCell || 'A1'
                    });
                }
                return copy;
            });
    }

    // 7. Guaranteed fallback: if user requested a pivot table/summary and LLM returned an empty sheet or omitted data,
    //    synthesize a deterministic create_pivot action from sheetContext columns.
    if (intent.isPivot) {
        const actionsArr = Array.isArray(next.actions) ? next.actions : [];
        const hasPivotAct = actionsArr.some((a) => a?.type === 'create_pivot');
        const hasPopulatedTable = Boolean(
            (next.tableData?.rows && next.tableData.rows.length > 0) ||
            actionsArr.some((a) => Array.isArray(a?.tableData?.rows) && a.tableData.rows.length > 0)
        );
        if (!hasPivotAct && !hasPopulatedTable) {
            const createSheetAct = actionsArr.find((a) => a?.type === 'create_sheet');
            const targetSheet = createSheetAct?.sheetName || createSheetAct?.name || intent.requestedSheetName || 'Pivot Summary';
            const cols = Array.isArray(sheetContext?.columns) ? sheetContext.columns : [];
            const labelCol = cols.find((c) => c.role === 'label' && c.header) || cols.find((c) => c.role !== 'summary_formula' && c.header);
            const valueCol = cols.find((c) => c.role === 'input_metric' && c.header && c.header !== labelCol?.header)
                || cols.find((c) => c.role === 'summary_formula' && c.header && c.header !== labelCol?.header);
            const synthesizedPivot = {
                type: 'create_pivot',
                sourceSheet: sheetContext?.activeSheet || sheetContext?.activeSheetName || 'Sheet1',
                targetSheet,
                rowField: labelCol?.header || null,
                colField: null,
                valueField: valueCol?.header || null,
                aggFn: intent.pivotAggFn || (valueCol ? 'SUM' : 'COUNT'),
                includeTotals: true
            };
            // Replace bare create_sheet with create_pivot (create_pivot auto-creates/targets targetSheet cleanly)
            next.actions = [
                ...actionsArr.filter((a) => a?.type !== 'create_sheet'),
                synthesizedPivot
            ];
            if (!next.explanation || next.explanation.length < 20) {
                next.explanation = `Prepared a **Pivot Summary** on **${targetSheet}** grouping **${synthesizedPivot.rowField || 'primary category'}** with **${synthesizedPivot.aggFn}${synthesizedPivot.valueField ? ` of ${synthesizedPivot.valueField}` : ''}** and cross-sheet live formulas.`;
            }
        }
    }

    next.suggestedActions = buildSuggestedNextActions(next, sheetContext, intent);

    return next;
}

module.exports = {
    analyzePromptIntent,
    analyzeTableDataStructure,
    buildEffectiveStructure,
    sanitizeAggregateFormulaWithStructure,
    sanitizeOfficeIntelSpreadsheetResponse
};
