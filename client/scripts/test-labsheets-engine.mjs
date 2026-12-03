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
    extractFormulaReferences
} = await import('../src/app/documents/excel-editor/utils/sheetHelpers.js');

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
