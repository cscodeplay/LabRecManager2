import test from 'node:test';
import assert from 'node:assert/strict';
import module from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientRoot = path.resolve(__dirname, '..');

// Map Next.js `@/` alias and extensionless local ESM imports for direct Node tests
module.registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier.startsWith('@/')) {
            const targetPath = path.join(clientRoot, 'src', specifier.slice(2));
            const withExt = path.extname(targetPath) ? targetPath : `${targetPath}.js`;
            return nextResolve(pathToFileURL(withExt).href, context);
        }
        if ((specifier.startsWith('./') || specifier.startsWith('../')) && !path.extname(specifier)) {
            const parentDir = context.parentURL ? path.dirname(fileURLToPath(context.parentURL)) : clientRoot;
            const targetPath = path.resolve(parentDir, `${specifier}.js`);
            return nextResolve(pathToFileURL(targetPath).href, context);
        }
        return nextResolve(specifier, context);
    }
});

const { evaluateCellFormula } = await import('../src/lib/excelFormulaEngine.js');
const {
    upsertFormulaRefAtCursor,
    getFormulaPointTokenAtCursor,
    analyzeSheetStructure,
    sanitizeFormulaAgainstStructure,
    buildOfficeIntelSheetPatch,
    extractFormulaReferences,
    OFFICE_INTEL_COMMAND_CATALOG,
    formatAssistantMessageForCopy,
    normalizeOfficeIntelActionPlan,
    buildChartDataFromCells,
    createWorkbookTabRecord
} = await import('../src/app/documents/excel-editor/utils/sheetHelpers.js');
const { executeOfficeIntelPlan } = await import('../src/app/documents/excel-editor/utils/officeIntelExecutor.js');
const {
    createDefaultPrintSettings,
    resolveEffectiveMarginsMm,
    getPaperDimensionsPx,
    normalizeHeaderFooterConfig,
    getEffectiveSheetHeaderFooter,
    resolveHeaderFooterToken,
    computeSheetPrintPages
} = await import('../src/lib/officePrintShareUtils.js');
const {
    shouldRestoreOfflineDraft,
    sanitizeCachedWorkbookTab
} = await import('../src/lib/officeOfflineStore.js');

test('excelFormulaEngine: ignores blank cells in MIN/MAX/AVERAGE/COUNT and whole col/row ranges', () => {
    const cells = {
        B2: { val: 40 },
        B3: { val: 80 },
        B4: { val: '' },
        C2: { val: 10 },
        C3: { val: 20 }
    };

    assert.equal(evaluateCellFormula('=MIN(B2:B4)', cells), 40);
    assert.equal(evaluateCellFormula('=AVERAGE(B2:B4)', cells), 60);
    assert.equal(evaluateCellFormula('=COUNT(B2:B4)', cells), 2);
    assert.equal(evaluateCellFormula('=COUNTBLANK(B2:B4)', cells), 1);
    assert.equal(evaluateCellFormula('=SUM(B:B)', cells), 120);
    assert.equal(evaluateCellFormula('=SUM(2:2)', cells), 50);
    assert.equal(evaluateCellFormula('=COUNTIF(B2:B4, "<50")', cells), 1);
});

test('sheetHelpers: Shift+Click & Shift+Arrow contiguous formula pointing extends B2 -> B2:D4', () => {
    // 1. User types `=SUM(` and clicks B2, then Shift+Click D4 (even with cursor at end after B2)
    let state = upsertFormulaRefAtCursor('=SUM(', 5, 'B2');
    assert.equal(state.nextFormula, '=SUM(B2');

    let token = getFormulaPointTokenAtCursor(state.nextFormula, state.nextCaretPos, null);
    assert.equal(token?.text, 'B2');

    // Shift+Click / Shift+Arrow extends existing B2 token into B2:D4
    state = upsertFormulaRefAtCursor(state.nextFormula, state.nextCaretPos, 'B2:D4', {
        start: token.start,
        end: token.end
    });
    assert.equal(state.nextFormula, '=SUM(B2:D4');
    assert.equal(state.tokenSpan.end - state.tokenSpan.start, 'B2:D4'.length);

    // 2. Subsequent Shift+Arrow moves end to E4 -> B2:E4 cleanly
    token = getFormulaPointTokenAtCursor(state.nextFormula, state.nextCaretPos, state.tokenSpan);
    state = upsertFormulaRefAtCursor(state.nextFormula, state.nextCaretPos, 'B2:E4', {
        start: token.start,
        end: token.end
    });
    assert.equal(state.nextFormula, '=SUM(B2:E4');

    // 3. Ctrl/Cmd+Click appends comma separator for non-contiguous range argument
    state = upsertFormulaRefAtCursor(state.nextFormula, state.nextCaretPos, 'G2', null, { appendComma: true });
    assert.equal(state.nextFormula, '=SUM(B2:E4,G2');

    // 4. Whole-col and whole-row refs extracted accurately
    const refs = extractFormulaReferences('=SUM(B:D)+AVERAGE(2:5)');
    assert.equal(refs.length, 2);
});

test('sheetHelpers: analyzeSheetStructure separates raw inputs from Total row & ID col and sanitizeFormulaAgainstStructure trims Max/Min/Avg', () => {
    const cells = {
        A1: { val: 'Roll No' },
        B1: { val: 'Student' },
        C1: { val: 'Math' },
        D1: { val: 'Science' },
        E1: { val: 'Total' },
        A2: { val: 1 }, B2: { val: 'Aarav' }, C2: { val: 85 }, D2: { val: 90 }, E2: { formula: '=SUM(C2:D2)', val: 175 },
        A3: { val: 2 }, B3: { val: 'Diya' }, C3: { val: 92 }, D3: { val: 95 }, E3: { formula: '=SUM(C3:D3)', val: 187 },
        A4: { val: 3 }, B4: { val: 'Kabir' }, C4: { val: 78 }, D4: { val: 84 }, E4: { formula: '=SUM(C4:D4)', val: 162 },
        A5: { val: 'Total of All Students' }, C5: { formula: '=SUM(C2:C4)', val: 255 }, D5: { formula: '=SUM(D2:D4)', val: 269 }, E5: { formula: '=SUM(E2:E4)', val: 524 }
    };

    const s = analyzeSheetStructure(cells, 'C6');
    assert.equal(s.inputStartRow, 2);
    assert.equal(s.lastInputRow, 4);
    assert.deepEqual(s.inputColLetters, ['C', 'D']);
    assert.deepEqual(s.summaryColLetters, ['E']);
    assert.deepEqual(s.identifierColLetters, ['A']);
    assert.deepEqual(s.summaryRowNumbers, [5]);
    assert.equal(s.nextHorizontalColLetter, 'F');
    assert.equal(s.nextVerticalRow, 6);

    assert.equal(sanitizeFormulaAgainstStructure('=MAX(C2:C5)', s, { targetCoord: 'C6' }), '=MAX(C2:C4)');
    assert.equal(sanitizeFormulaAgainstStructure('=MIN(D2:D5)', s, { targetCoord: 'D7' }), '=MIN(D2:D4)');
    assert.equal(sanitizeFormulaAgainstStructure('=AVERAGE(C2:C5)', s, { targetCoord: 'C8' }), '=AVERAGE(C2:C4)');

    // buildOfficeIntelSheetPatch handles summaryRows & columns and sets focusCell
    const { patch, appliedRange, focusCell } = buildOfficeIntelSheetPatch({
        summaryRows: [
            { label: 'Max', row: 6, cells: { C: '=MAX(C2:C5)', D: '=MAX(D2:D5)' } }
        ]
    }, cells, 'C6');

    assert.equal(patch.A6.val, 'Max');
    assert.equal(patch.C6.formula, '=MAX(C2:C4)');
    assert.equal(patch.D6.formula, '=MAX(D2:D4)');
    assert.deepEqual(appliedRange, { start: 'A6', end: 'D6' });
    assert.equal(focusCell, 'A6');
});

test('sheetHelpers: buildChartDataFromCells preserves headers and first numeric columns accurately', () => {
    const cells = {
        A1: { val: 'Device' }, B1: { val: 'Q1' }, C1: { val: 'Q2' }, D1: { val: 'Q3' },
        A2: { val: 'Monitor' }, B2: { val: 120 }, C2: { val: 140 }, D2: { val: 165 },
        A3: { val: 'Switch' }, B3: { val: 45 }, C3: { val: 60 }, D3: { val: 75 }
    };

    // Classic A1:D3 with category labels + row 1 headers
    const classic = buildChartDataFromCells(cells, 'A1:D3');
    assert.equal(classic.hasHeaderRow, true);
    assert.equal(classic.hasLabelCol, true);
    assert.deepEqual(classic.seriesKeys, ['Q1', 'Q2', 'Q3']);
    assert.equal(classic.data[0].name, 'Monitor');
    assert.equal(classic.data[0].Q1, 120);

    // Numeric-only B1:D3 MUST keep column B ('Q1') as a series instead of swallowing it as X-axis categories
    const numericWithHeaders = buildChartDataFromCells(cells, 'B1:D3');
    assert.equal(numericWithHeaders.hasHeaderRow, true);
    assert.equal(numericWithHeaders.hasLabelCol, false);
    assert.deepEqual(numericWithHeaders.seriesKeys, ['Q1', 'Q2', 'Q3']);
    assert.equal(numericWithHeaders.data[0].Q1, 120);
    assert.equal(numericWithHeaders.data[0].Q3, 165);

    // Single column range B1:B3 plots cleanly
    const singleCol = buildChartDataFromCells(cells, 'B1:B3');
    assert.equal(singleCol.hasHeaderRow, true);
    assert.deepEqual(singleCol.seriesKeys, ['Q1']);
    assert.equal(singleCol.data.length, 2);

    // Explicit header off treats row 1 numbers in B2:D3 without header row
    const noHeader = buildChartDataFromCells(cells, 'B2:D3', [], false, { useFirstRowAsHeaders: false, useFirstColAsLabels: false });
    assert.equal(noHeader.hasHeaderRow, false);
    assert.equal(noHeader.data.length, 2);
});

test('officeIntelExecutor: executes multi-step create_sheet, generate_table, sort, format, freeze, and 3D chart commands', () => {
    assert.ok(OFFICE_INTEL_COMMAND_CATALOG.length >= 4);
    const copied = formatAssistantMessageForCopy({
        content: 'Created Products sheet',
        data: { formula: '=SUM(C2:C3)', targetCell: 'C4', actions: [{ type: 'create_sheet', sheetName: 'Products' }] }
    });
    assert.ok(copied.includes('Created Products sheet'));
    assert.ok(copied.includes('=SUM(C2:C3)'));

    const plan = normalizeOfficeIntelActionPlan({
        actions: [
            { type: 'create_sheet', sheetName: 'Products' },
            {
                type: 'generate_table',
                tableData: {
                    startCell: 'A1',
                    headers: ['SKU', 'Product', 'Price'],
                    rows: [
                        ['P1', 'Webcam', 55],
                        ['P2', 'Workstation', 1200],
                        ['P3', 'Mouse', 25]
                    ]
                }
            },
            { type: 'format_cells', range: 'A1:C1', style: { bold: true, fontFamily: 'Georgia, serif' } },
            { type: 'sort_range', range: 'A1:C4', col: 'C', dir: 'desc', hasHeader: true },
            { type: 'freeze_panes', freezeRows: 1, freezeCols: 0 },
            { type: 'create_chart', chartType: 'bar3d', title: 'Product Pricing 3D', chartTheme: 'dark_slate', range: 'B1:C4' }
        ]
    });
    assert.equal(plan.length, 6);

    const outcome = executeOfficeIntelPlan({
        aiPayload: { actions: plan },
        tab: { id: 'tab_1', title: 'Book1', sheets: [{ name: 'Sheet1', cells: {}, charts: [] }], namedRanges: {}, condRules: [], undoStack: [] },
        activeSheetIndex: 0,
        selectedCell: 'A1',
        selectionRange: { start: 'A1', end: 'A1' }
    });

    assert.equal(outcome.changed, true);
    assert.equal(outcome.undoSnapshot.length, 1);
    assert.equal(outcome.workingSheets.length, 2);
    assert.equal(outcome.activeSheetIndex, 1);
    const prodSheet = outcome.workingSheets[1];
    assert.equal(prodSheet.name, 'Products');
    assert.equal(prodSheet.cells.A1.fontFamily, 'Georgia, serif');
    // Descending sort by Price puts Workstation (1200) at row 2
    assert.equal(prodSheet.cells.B2.val, 'Workstation');
    assert.equal(prodSheet.cells.C2.val, 1200);
    assert.equal(outcome.freezeRows, 1);
    assert.equal(prodSheet.charts.length, 1);
    assert.equal(prodSheet.charts[0].type, 'bar3d');
    assert.equal(prodSheet.charts[0].chartTheme, 'dark_slate');
});

test('officeIntelExecutor: executes create_pivot (and empty pivot fallback) with live cross-sheet formulas', () => {
    const salesTab = {
        id: 'tab_pv',
        title: 'SalesBook',
        sheets: [{
            name: 'Sales',
            cells: {
                A1: { val: 'Category' }, B1: { val: 'Region' }, C1: { val: 'Revenue' },
                A2: { val: 'Electronics' }, B2: { val: 'North' }, C2: { val: 500 },
                A3: { val: 'Audio' }, B3: { val: 'South' }, C3: { val: 200 },
                A4: { val: 'Electronics' }, B4: { val: 'South' }, C4: { val: 300 },
                A5: { val: 'Audio' }, B5: { val: 'North' }, C5: { val: 100 },
                A6: { val: 'Total' }, C6: { formula: '=SUM(C2:C5)', val: 1100 }
            }
        }],
        undoStack: []
    };

    // 1D Pivot Summary
    const pvOutcome = executeOfficeIntelPlan({
        aiPayload: {
            actions: [{
                type: 'create_pivot',
                sourceSheet: 'Sales',
                targetSheet: 'Pivot Summary',
                rowField: 'Category',
                valueField: 'Revenue',
                aggFn: 'SUM',
                includeTotals: true
            }]
        },
        tab: salesTab,
        activeSheetIndex: 0
    });

    assert.equal(pvOutcome.changed, true);
    assert.equal(pvOutcome.workingSheets.length, 2);
    const pvSheet = pvOutcome.workingSheets[1];
    assert.equal(pvSheet.name, 'Pivot Summary');
    assert.equal(pvSheet.cells.A1.val, 'Category');
    assert.equal(pvSheet.cells.A2.val, 'Electronics');
    assert.equal(pvSheet.cells.B2.val, 800);
    assert.equal(pvSheet.cells.B2.formula, '=SUMIF(Sales!$A$2:$A$5, A2, Sales!$C$2:$C$5)');
    assert.equal(pvSheet.cells.C2.val, 2); // 2 Electronics rows (Total row C6 ignored!)
    assert.equal(pvSheet.cells.A3.val, 'Audio');
    assert.equal(pvSheet.cells.B3.val, 300);
    assert.equal(pvSheet.cells.A4.val, 'Grand Total');
    assert.equal(pvSheet.cells.B4.val, 1100);
    assert.equal(pvSheet.freezeRows, 1);

    // 2D Cross-Tab Matrix Pivot + Empty Sheet Recovery
    const matrixOutcome = executeOfficeIntelPlan({
        aiPayload: {
            actions: [
                { type: 'create_sheet', sheetName: 'Pivot Matrix' },
                { type: 'create_pivot', rowField: 'Category', colField: 'Region', valueField: 'Revenue', aggFn: 'SUM' }
            ]
        },
        tab: salesTab,
        activeSheetIndex: 0
    });
    assert.equal(matrixOutcome.changed, true);
    const mxSheet = matrixOutcome.workingSheets.find((s) => s.name === 'Pivot Matrix');
    assert.ok(mxSheet);
    assert.equal(mxSheet.cells.B1.val, 'North');
    assert.equal(mxSheet.cells.C1.val, 'South');
    assert.equal(mxSheet.cells.D1.val, 'Grand Total');
    assert.equal(mxSheet.cells.B2.val, 500);
    assert.equal(mxSheet.cells.C2.val, 300);
    assert.equal(mxSheet.cells.D2.val, 800);
});

test('excelFormulaEngine: evaluates PERCENTRANK.INC and PERCENTRANK.EXC accurately', async () => {
    const { evaluateCellFormula } = await import('@/lib/excelFormulaEngine');
    const cells = {
        H2: { val: 10 },
        H3: { val: 20 },
        H4: { val: 30 },
        H5: { val: 40 }
    };
    assert.equal(evaluateCellFormula('=PERCENTRANK.INC($H$2:$H$5, H2)', cells), 0);
    assert.equal(evaluateCellFormula('=PERCENTRANK.INC($H$2:$H$5, H3)', cells), 0.333);
    assert.equal(evaluateCellFormula('=PERCENTRANK.INC($H$2:$H$5, H5)', cells), 1);
    assert.equal(evaluateCellFormula('=PERCENTRANK.EXC($H$2:$H$5, H2)', cells), 0.2);
    assert.equal(evaluateCellFormula('=PERCENTRANK.INC($H$2:$H$5, 999)', cells), '#N/A');
});

test('sheetHelpers: tokenizeFormulaParentheses color-matches depths, ignores strings, highlights active pair, and flags unmatched', async () => {
    const { tokenizeFormulaParentheses } = await import('../src/app/documents/excel-editor/utils/sheetHelpers.js');
    const formula = '=IF(A1>0, IFS(B1="x(y)", 1, TRUE, 2), 0)';
    // Caret inside IFS(...) at index 15 should highlight the inner IFS '(' and ')'
    const res = tokenizeFormulaParentheses(formula, 15);
    assert.equal(res.hasParens, true);
    const parens = res.tokens.filter((t) => t.type !== 'text');
    assert.equal(parens.length, 4); // Ignores "x(y)"
    assert.equal(parens[0].depth, 0);
    assert.equal(parens[1].depth, 1);
    assert.equal(parens[2].depth, 1);
    assert.equal(parens[3].depth, 0);
    assert.equal(parens[1].isActive, true);
    assert.equal(parens[2].isActive, true);
    assert.equal(parens[0].isActive, false);

    const broken = tokenizeFormulaParentheses('=IF(A1>0, 1', 4);
    assert.equal(broken.tokens.some((t) => t.type === 'paren-unmatched'), true);
});

test('sheetHelpers: extractCellFormat preserves full styling for Format Painter', async () => {
    const { extractCellFormat } = await import('../src/app/documents/excel-editor/utils/sheetHelpers.js');
    const fmt = extractCellFormat({
        val: 42,
        formula: '=40+2',
        bold: true,
        italic: true,
        bg: '#10b981',
        color: '#ffffff',
        fontFamily: 'Georgia, serif',
        fontSize: 14,
        align: 'center',
        vAlign: 'top',
        wrap: 'wrap',
        numFormat: 'currency',
        decimals: 2,
        borders: { bottom: { style: 'solid', color: '#000000' } }
    });
    assert.equal(fmt.val, undefined);
    assert.equal(fmt.formula, undefined);
    assert.equal(fmt.bold, true);
    assert.equal(fmt.bg, '#10b981');
    assert.equal(fmt.fontFamily, 'Georgia, serif');
    assert.equal(fmt.wrap, 'wrap');
    assert.equal(fmt.decimals, 2);
    assert.deepEqual(fmt.borders, { bottom: { style: 'solid', color: '#000000' } });
});

test('excelFormulaEngine: evaluates RANK, RANK.EQ, and RANK.AVG accurately', async () => {
    const { evaluateCellFormula } = await import('@/lib/excelFormulaEngine');
    const cells = {
        H2: { val: 84.6 },
        H3: { val: 92.0 },
        H4: { val: 76.6 },
        H5: { val: 92.0 }
    };
    assert.equal(evaluateCellFormula('=RANK(H3, $H$2:$H$5)', cells), 1);
    assert.equal(evaluateCellFormula('=RANK.EQ(H2, $H$2:$H$5)', cells), 3);
    assert.equal(evaluateCellFormula('=RANK(H4, $H$2:$H$5, 1)', cells), 1);
    assert.equal(evaluateCellFormula('=RANK.AVG(H3, $H$2:$H$5)', cells), 1.5);
});

test('officePrintShareUtils: resolves margin presets, custom clamps, and A4 vs Letter dimensions', () => {
    const narrow = resolveEffectiveMarginsMm({ margins: 'narrow' });
    assert.equal(narrow.topMm, 12);
    assert.equal(narrow.leftMm, 10);

    const custom = resolveEffectiveMarginsMm({
        margins: 'custom',
        customMargins: { topMm: 1, bottomMm: 30, leftMm: 45, rightMm: 120, headerMm: 1, footerMm: 9 }
    });
    assert.equal(custom.topMm, 4);
    assert.equal(custom.leftMm, 45);
    assert.equal(custom.rightMm, 70);
    assert.equal(custom.headerMm, 2);

    const a4Portrait = getPaperDimensionsPx('A4', 'portrait');
    const a4Landscape = getPaperDimensionsPx('A4', 'landscape');
    const letterPortrait = getPaperDimensionsPx('Letter', 'portrait');
    assert.ok(a4Portrait.heightPx > a4Portrait.widthPx);
    assert.equal(a4Landscape.widthPx, a4Portrait.heightPx);
    assert.ok(letterPortrait.widthPx > a4Portrait.widthPx);
});

test('officePrintShareUtils: paginates Excel sheets with manual breaks, repeat titles, and pageOrder', () => {
    const cells = {};
    // 10 columns x 40 rows
    for (let r = 1; r <= 40; r++) {
        for (let c = 0; c < 10; c++) {
            const colL = String.fromCharCode(65 + c);
            cells[`${colL}${r}`] = { val: r === 1 ? `Header ${colL}` : `R${r}C${c}` };
        }
    }
    const sheet = {
        name: 'Marks',
        cells,
        pageBreaks: { cols: [4], rows: [20] }
    };

    const downPlan = computeSheetPrintPages(sheet, {
        pageSize: 'A4',
        orientation: 'portrait',
        margins: 'normal',
        repeatRowsCount: 1,
        repeatColsCount: 1,
        pageOrder: 'downThenOver'
    }, { defaultColW: 110, defaultRowH: 30 });

    assert.ok(downPlan.totalPages >= 4);
    assert.deepEqual(downPlan.manualColBreaks, [4]);
    assert.deepEqual(downPlan.manualRowBreaks, [20]);
    // Second vertical chunk must repeat Row 1 title
    const secondRowPage = downPlan.pages.find((p) => p.rowGridIndex === 1 && p.colGridIndex === 0);
    assert.ok(secondRowPage);
    assert.equal(secondRowPage.rowNumbers[0], 1);
    assert.deepEqual(secondRowPage.repeatRows, [1]);

    // Over then Down puts colGridIndex=1 on page 2 when there are multiple colChunks
    const overPlan = computeSheetPrintPages(sheet, {
        pageSize: 'A4',
        orientation: 'portrait',
        margins: 'normal',
        pageOrder: 'overThenDown'
    }, { defaultColW: 110, defaultRowH: 30 });
    assert.equal(overPlan.pages[1].rowGridIndex, 0);
    assert.equal(overPlan.pages[1].colGridIndex, 1);

    // Tightening custom margins reduces inner area and stays deterministic
    const wideMargins = computeSheetPrintPages(sheet, {
        pageSize: 'A4',
        orientation: 'portrait',
        margins: 'custom',
        customMargins: { topMm: 45, bottomMm: 45, leftMm: 45, rightMm: 45 }
    }, { defaultColW: 110, defaultRowH: 30 });
    assert.ok(wideMargins.totalPages >= downPlan.totalPages);
});

test('officePrintShareUtils: normalizes legacy/sheet H/F and resolves File, Path, Date, and Page+N tokens', () => {
    const legacy = normalizeHeaderFooterConfig({
        headerLeft: '&[School]',
        firstHeader: { center: 'Cover Sheet' },
        footerRight: 'Page &[Page]+2 of &[Pages]',
        dateFormat: 'YYYY-MM-DD'
    }, 'Physics Lab');
    assert.equal(legacy.header.left, '&[School]');
    assert.equal(legacy.firstPageHeader.center, 'Cover Sheet');
    assert.equal(legacy.firstHeader.center, 'Cover Sheet');

    const sheetOverride = getEffectiveSheetHeaderFooter(
        { title: 'Book', headerFooter: legacy },
        { name: 'Sheet2', headerFooter: { applyToAllSheets: false, header: { left: 'Sheet2 Only', center: '', right: '' } } }
    );
    assert.equal(sheetOverride.header.left, 'Sheet2 Only');
    assert.equal(sheetOverride.applyToAllSheets, false);

    const rendered = resolveHeaderFooterToken('&[File] (&[Path]) • &[Page]+2/&[Pages] • &[Date]', {
        title: 'Physics Lab',
        folderPath: '/Grade12/Term1',
        pageNumber: 2,
        totalPages: 5,
        dateFormat: 'YYYY-MM-DD',
        now: new Date('2026-10-05T10:00:00Z')
    });
    assert.ok(rendered.includes('Physics Lab'));
    assert.ok(rendered.includes('/Grade12/Term1'));
    assert.ok(rendered.includes('4/5'));
    assert.ok(rendered.includes('2026-10-05'));
});

test('officePrintShareUtils: keeps default Excel scale at 100% and never rescales on manual break changes', () => {
    const def = createDefaultPrintSettings('excel');
    assert.equal(def.scaleMode, 'actual');
    assert.equal(def.scaleExplicit, false);

    const cells = {};
    for (let c = 0; c < 18; c++) {
        const colL = String.fromCharCode(65 + c);
        cells[`${colL}1`] = { val: `Col ${colL}` };
        cells[`${colL}2`] = { val: c + 1 };
    }

    // Legacy cached fitCols without scaleExplicit must stay 100% readable across pages
    const legacyPlan = computeSheetPrintPages({ name: 'Wide', cells }, {
        pageSize: 'A4',
        orientation: 'landscape',
        margins: 'normal',
        scaleMode: 'fitCols',
        scaleExplicit: false
    });
    assert.equal(legacyPlan.effectiveScale, 1);
    assert.ok(legacyPlan.totalPages >= 2);

    // Inserting/moving manual break splits pages without changing scale
    const withBreak = computeSheetPrintPages({
        name: 'Wide',
        cells,
        pageBreaks: { cols: [4], rows: [] }
    }, { ...def, pageSize: 'A4', orientation: 'landscape' });
    assert.equal(withBreak.effectiveScale, 1);
    assert.equal(withBreak.pages[0].colEnd, 3);

    // Explicit fitCols scales down onto 1 column chunk
    const explicitFit = computeSheetPrintPages({ name: 'Wide', cells }, {
        pageSize: 'A4',
        orientation: 'landscape',
        scaleMode: 'fitCols',
        scaleExplicit: true
    });
    assert.ok(explicitFit.effectiveScale < 1);
    assert.equal(explicitFit.colChunks.length, 1);
});

test('officeOfflineStore & sheetHelpers: sanitizes cached CloudVault docId loop and restores newer offline drafts', () => {
    const staleCached = sanitizeCachedWorkbookTab({
        id: 'tab_studentdata',
        docId: 'std-doc-123',
        mediaDocId: 'std-doc-123',
        title: 'studentdata'
    });
    assert.equal(staleCached.docId, null);
    assert.equal(staleCached.mediaDocId, 'std-doc-123');

    const legitimateLinked = sanitizeCachedWorkbookTab({
        id: 'tab_linked',
        docId: 'office-doc-456',
        mediaDocId: 'std-doc-123',
        title: 'studentdata'
    });
    assert.equal(legitimateLinked.docId, 'office-doc-456');

    const tabRec = createWorkbookTabRecord({ title: 'Always Synced', docId: null });
    assert.equal(tabRec.autoSaveEnabled, true);

    assert.equal(
        shouldRestoreOfflineDraft({
            pendingSync: true,
            content: { sheets: [{ name: 'Sheet1', cells: {} }] },
            updatedAt: 5000,
            lastSyncedAt: 1000
        }, 4000),
        true
    );
    assert.equal(
        shouldRestoreOfflineDraft({
            pendingSync: true,
            content: { sheets: [{ name: 'Sheet1', cells: {} }] },
            updatedAt: 3000,
            lastSyncedAt: 1000
        }, 4000),
        false
    );
    assert.equal(
        shouldRestoreOfflineDraft({
            pendingSync: false,
            content: { sheets: [{ name: 'Sheet1', cells: {} }] },
            updatedAt: 5000,
            lastSyncedAt: 1000
        }, 4000),
        false
    );
});
