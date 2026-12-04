const {
    analyzePromptIntent,
    sanitizeOfficeIntelSpreadsheetResponse,
    sanitizeAggregateFormulaWithStructure,
    analyzeTableDataStructure
} = require('../src/utils/officeIntelSanitizer');

describe('officeIntelSanitizer', () => {
    const marksStructure = {
        isEmpty: false,
        headerRow: 1,
        inputStartRow: 2,
        lastInputRow: 5,
        lastPopulatedRow: 6,
        firstColIdx: 0,
        lastPopulatedColIdx: 5,
        firstEmptyAfterInputColLetter: 'F',
        nextHorizontalColLetter: 'G',
        nextVerticalRow: 7,
        inputColLetters: ['C', 'D', 'E'],
        summaryColLetters: ['F'],
        identifierColLetters: ['A'],
        summaryRowNumbers: [6]
    };

    test('strips Total row (Row 6) out of MAX, MIN, and AVERAGE vertical ranges', () => {
        const res = sanitizeOfficeIntelSpreadsheetResponse({
            action: 'summary',
            summaryRows: [
                {
                    label: 'Max',
                    row: 7,
                    cells: {
                        C: '=MAX(C2:C6)',
                        D: '=MAX($D$2:$D$6)'
                    }
                },
                {
                    label: 'Min',
                    row: 8,
                    cells: {
                        C: '=MIN(C2:C6)',
                        D: '=MIN(D2:D6)'
                    }
                },
                {
                    label: 'Average',
                    row: 9,
                    cells: {
                        C: '=AVERAGE(C2:C6)'
                    }
                }
            ]
        }, { structure: marksStructure });

        expect(res.summaryRows[0].cells.C).toBe('=MAX(C2:C5)');
        expect(res.summaryRows[0].cells.D).toBe('=MAX($D$2:$D$5)');
        expect(res.summaryRows[1].cells.C).toBe('=MIN(C2:C5)');
        expect(res.summaryRows[2].cells.C).toBe('=AVERAGE(C2:C5)');
    });

    test('sanitizes full tableData creation: excludes Roll No from row totals & excludes Total row from subject Max/Min/Avg', () => {
        const res = sanitizeOfficeIntelSpreadsheetResponse({
            action: 'generate_table',
            tableData: {
                startCell: 'A1',
                headers: ['Roll No', 'Student', 'Math', 'Science', 'English', 'Total'],
                rows: [
                    [1, 'Aarav', 85, 90, 88, '=SUM(A2:F2)'],
                    [2, 'Diya', 92, 95, 91, '=SUM(A3:F3)'],
                    [3, 'Kabir', 78, 84, 80, '=SUM(A4:F4)'],
                    ['Total', '', '=SUM(C2:C4)', '=SUM(D2:D4)', '=SUM(E2:E4)', '=SUM(F2:F4)'],
                    ['Max', '', '=MAX(C2:C5)', '=MAX(D2:D5)', '=MAX(E2:E5)', ''],
                    ['Min', '', '=MIN(C2:C5)', '=MIN(D2:D5)', '=MIN(E2:E5)', ''],
                    ['Average', '', '=AVERAGE(C2:C5)', '=AVERAGE(D2:D5)', '=AVERAGE(E2:E5)', '']
                ]
            }
        });

        expect(res.tableData.rows[0][5]).toBe('=SUM(C2:E2)');
        expect(res.tableData.rows[1][5]).toBe('=SUM(C3:E3)');
        expect(res.tableData.rows[4][2]).toBe('=MAX(C2:C4)');
        expect(res.tableData.rows[5][3]).toBe('=MIN(D2:D4)');
        expect(res.tableData.rows[6][4]).toBe('=AVERAGE(E2:E4)');
    });

    test('auto-places columnData horizontally after existing columns when targetColLetter omitted and prevents batchUpdates summary overflow', () => {
        const res = sanitizeOfficeIntelSpreadsheetResponse({
            action: 'batch_update',
            columnData: {
                header: 'Average',
                formulas: ['=AVERAGE(A2:F2)', '=AVERAGE(A3:F3)']
            },
            batchUpdates: {
                C7: '=MAX(C2:C6)',
                C8: '=MIN(C2:C6)'
            }
        }, { structure: marksStructure });

        expect(res.columnData.targetColLetter).toBe('G');
        expect(res.columnData.formulas).toEqual(['=AVERAGE(C2:E2)', '=AVERAGE(C3:E3)']);
        expect(res.batchUpdates.C7).toBe('=MAX(C2:C5)');
        expect(res.batchUpdates.C8).toBe('=MIN(C2:C5)');
    });

    test('derives structure from fallback sampleRows/columns when explicit structure block is absent', () => {
        const res = sanitizeOfficeIntelSpreadsheetResponse({
            formula: '=MAX(B2:B5)',
            targetCell: 'B6'
        }, {
            activeCell: 'B6',
            columns: [
                { col: 'A', header: 'Student', role: 'label' },
                { col: 'B', header: 'Math', role: 'input_metric' }
            ],
            sampleRows: [
                { row: 1, isHeader: true, A: 'Student', B: 'Math' },
                { row: 2, A: 'Aarav', B: 80 },
                { row: 3, A: 'Diya', B: 90 },
                { row: 4, A: 'Kabir', B: 85 },
                { row: 5, isSummaryRow: true, A: 'All Students Total', B: '=SUM(B2:B4)' }
            ]
        });

        expect(res.formula).toBe('=MAX(B2:B4)');
    });

    test('analyzeTableDataStructure recognizes ID, input metric, horizontal summary col, and summary rows', () => {
        const s = analyzeTableDataStructure({
            startCell: 'A1',
            headers: ['S.No', 'Name', 'Physics', 'Chemistry', 'Total'],
            rows: [
                [1, 'Riya', 91, 89, '=SUM(C2:D2)'],
                [2, 'Arjun', 76, 82, '=SUM(C3:D3)'],
                ['Total', '', '=SUM(C2:C3)', '=SUM(D2:D3)', '=SUM(E2:E3)']
            ]
        });

        expect(s.identifierColLetters).toEqual(['A']);
        expect(s.inputColLetters).toEqual(['C', 'D']);
        expect(s.summaryColLetters).toEqual(['E']);
        expect(s.summaryRowNumbers).toEqual([4]);
        expect(s.lastInputRow).toBe(3);
    });

    test('preserves valid direct single-row or explicit formula untouched when no summary contamination exists', () => {
        const out = sanitizeAggregateFormulaWithStructure('=AVERAGE(C2:C5)', marksStructure, { targetCoord: 'C7' });
        expect(out).toBe('=AVERAGE(C2:C5)');
    });

    test('strips unsolicited Total/Max/Min columns and rows when prompt asks strictly for data/products', () => {
        const intent = analyzePromptIntent('Create a new sheet called Products and generate 5 electronics products (SKU, Name, Price, Stock)');
        expect(intent.wantsDataOnly).toBe(true);
        expect(intent.requestedAggregates).toBe(false);

        const res = sanitizeOfficeIntelSpreadsheetResponse({
            actions: [
                { type: 'create_sheet', sheetName: 'Products' },
                {
                    type: 'generate_table',
                    targetSheet: 'Products',
                    tableData: {
                        startCell: 'A1',
                        headers: ['SKU', 'Name', 'Price', 'Stock', 'Total Value'],
                        rows: [
                            ['P1', 'Keyboard', 40, 10, '=C2*D2'],
                            ['P2', 'Mouse', 25, 20, '=C3*D3'],
                            ['Total', '', '=SUM(C2:C3)', '=SUM(D2:D3)', '=SUM(E2:E3)']
                        ]
                    }
                }
            ],
            tableData: {
                startCell: 'A1',
                headers: ['SKU', 'Name', 'Price', 'Stock', 'Total'],
                rows: [
                    ['P1', 'Keyboard', 40, 10, '=C2*D2'],
                    ['P2', 'Mouse', 25, 20, '=C3*D3'],
                    ['Max', '', '=MAX(C2:C3)', '=MAX(D2:D3)', '']
                ]
            },
            summaryRows: [{ label: 'Total', row: 4, cells: { C: '=SUM(C2:C3)' } }]
        }, { structure: { isEmpty: true } }, 'Create a new sheet called Products and generate 5 electronics products');

        expect(res.tableData.headers).toEqual(['SKU', 'Name', 'Price', 'Stock']);
        expect(res.tableData.rows).toHaveLength(2);
        expect(res.summaryRows).toBeUndefined();
        expect(res.actions[1].tableData.headers).toEqual(['SKU', 'Name', 'Price', 'Stock']);
        expect(res.actions[1].tableData.rows).toHaveLength(2);
        expect(Array.isArray(res.suggestedActions)).toBe(true);
        expect(res.suggestedActions.length).toBeGreaterThanOrEqual(2);
    });

    test('preserves aggregates when explicitly requested and always returns suggestedActions', () => {
        const res = sanitizeOfficeIntelSpreadsheetResponse({
            action: 'generate_table',
            tableData: {
                startCell: 'A1',
                headers: ['Student', 'Math', 'Science', 'Total'],
                rows: [
                    ['Aarav', 85, 90, '=SUM(B2:C2)'],
                    ['Diya', 92, 95, '=SUM(B3:C3)'],
                    ['Max', '=MAX(B2:B4)', '=MAX(C2:C4)', '']
                ]
            }
        }, { structure: { isEmpty: true } }, 'Create student marks table with Total per student and Max of each subject');

        expect(res.tableData.headers).toEqual(['Student', 'Math', 'Science', 'Total']);
        expect(res.tableData.rows).toHaveLength(3);
        expect(res.tableData.rows[2][1]).toBe('=MAX(B2:B3)');
        expect(res.suggestedActions.length).toBeGreaterThanOrEqual(2);
    });

    test('detects pivot requests and synthesizes populated create_pivot when LLM emits empty sheet or stub', () => {
        const intent = analyzePromptIntent('Create a pivot summary by Category in a new sheet');
        expect(intent.isPivot).toBe(true);
        expect(intent.wantsDataOnly).toBe(false);
        expect(intent.requestedAggregates).toBe(true);

        const res = sanitizeOfficeIntelSpreadsheetResponse({
            actions: [
                { type: 'create_sheet', sheetName: 'Pivot Summary' },
                { type: 'generate_table', targetSheet: 'Pivot Summary', tableData: { startCell: 'A1', headers: [], rows: [] } }
            ]
        }, {
            activeSheet: 'Sales',
            columns: [
                { col: 'A', header: 'Product', role: 'label' },
                { col: 'B', header: 'Category', role: 'label' },
                { col: 'C', header: 'Revenue', role: 'input_metric' }
            ]
        }, 'Create a pivot summary in a new sheet');

        expect(res.actions).toHaveLength(1);
        expect(res.actions[0].type).toBe('create_pivot');
        expect(res.actions[0].sourceSheet).toBe('Sales');
        expect(res.actions[0].targetSheet).toBe('Pivot Summary');
        expect(res.actions[0].valueField).toBe('Revenue');
        expect(res.suggestedActions.length).toBeGreaterThanOrEqual(2);
    });
});
