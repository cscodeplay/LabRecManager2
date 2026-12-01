import * as xlsx from 'xlsx';
import { evaluateCellFormula } from '@/lib/excelFormulaEngine';
import { getActiveLocaleState, formatCurrencyLocale } from '@/lib/localeUtils';
import { createDefaultPrintSettings, normalizeHeaderFooterConfig } from '@/lib/officePrintShareUtils';

export const FORMULA_SUGGESTIONS = [
    { name: 'SUM', syntax: '=SUM(number1, [number2], ...)', desc: 'Adds all the numbers in a range of cells' },
    { name: 'SUMIF', syntax: '=SUMIF(range, criteria, [sum_range])', desc: 'Adds the cells specified by a given condition or criteria' },
    { name: 'SUMIFS', syntax: '=SUMIFS(sum_range, criteria_range1, criteria1, ...)', desc: 'Adds cells in a range that meet multiple criteria' },
    { name: 'SUMPRODUCT', syntax: '=SUMPRODUCT(array1, [array2], ...)', desc: 'Multiplies corresponding components in given arrays, and returns the sum' },
    { name: 'AVERAGE', syntax: '=AVERAGE(number1, [number2], ...)', desc: 'Returns the arithmetic mean of its arguments' },
    { name: 'AVERAGEIF', syntax: '=AVERAGEIF(range, criteria, [average_range])', desc: 'Returns the average of cells in a range that meet a given condition' },
    { name: 'AVERAGEIFS', syntax: '=AVERAGEIFS(avg_range, criteria_range1, criteria1, ...)', desc: 'Returns the average of cells that meet multiple criteria' },
    { name: 'COUNT', syntax: '=COUNT(value1, [value2], ...)', desc: 'Counts how many cells contain numbers in range' },
    { name: 'COUNTA', syntax: '=COUNTA(value1, [value2], ...)', desc: 'Counts the number of cells that are not empty' },
    { name: 'COUNTIF', syntax: '=COUNTIF(range, criteria)', desc: 'Counts cells within a range that meet the given criteria' },
    { name: 'COUNTIFS', syntax: '=COUNTIFS(criteria_range1, criteria1, ...)', desc: 'Counts the number of cells that meet multiple conditions' },
    { name: 'COUNTBLANK', syntax: '=COUNTBLANK(range)', desc: 'Counts empty cells in a specified range' },
    { name: 'MIN', syntax: '=MIN(number1, [number2], ...)', desc: 'Returns the smallest number in a set of values' },
    { name: 'MAX', syntax: '=MAX(number1, [number2], ...)', desc: 'Returns the largest number in a set of values' },
    { name: 'PRODUCT', syntax: '=PRODUCT(number1, [number2], ...)', desc: 'Multiplies all the numbers given as arguments' },
    { name: 'MEAN', syntax: '=MEAN(number1, [number2], ...)', desc: 'Returns the arithmetic mean of its arguments (alias for AVERAGE)' },
    { name: 'MEDIAN', syntax: '=MEDIAN(number1, [number2], ...)', desc: 'Returns the median of the given numbers' },
    { name: 'MODE', syntax: '=MODE(number1, [number2], ...)', desc: 'Returns the most frequently occurring value in an array or range' },
    { name: 'MODE.SNGL', syntax: '=MODE.SNGL(number1, [number2], ...)', desc: 'Returns the most frequently occurring value in an array or range' },
    { name: 'STDEV', syntax: '=STDEV(number1, [number2], ...)', desc: 'Estimates sample standard deviation' },
    { name: 'STDEV.S', syntax: '=STDEV.S(number1, [number2], ...)', desc: 'Estimates sample standard deviation' },
    { name: 'STDEV.P', syntax: '=STDEV.P(number1, [number2], ...)', desc: 'Calculates population standard deviation' },
    { name: 'VAR.S', syntax: '=VAR.S(number1, [number2], ...)', desc: 'Estimates sample variance' },
    { name: 'VAR.P', syntax: '=VAR.P(number1, [number2], ...)', desc: 'Calculates population variance' },
    { name: 'ROUND', syntax: '=ROUND(number, num_digits)', desc: 'Rounds a number to a specified number of digits' },
    { name: 'ROUNDUP', syntax: '=ROUNDUP(number, num_digits)', desc: 'Rounds a number up, away from zero' },
    { name: 'ROUNDDOWN', syntax: '=ROUNDDOWN(number, num_digits)', desc: 'Rounds a number down, toward zero' },
    { name: 'ABS', syntax: '=ABS(number)', desc: 'Returns the absolute positive value of a number' },
    { name: 'SQRT', syntax: '=SQRT(number)', desc: 'Returns the positive square root of a number' },
    { name: 'POWER', syntax: '=POWER(number, power)', desc: 'Returns the result of a number raised to a power' },
    { name: 'INT', syntax: '=INT(number)', desc: 'Rounds a number down to the nearest integer' },
    { name: 'MOD', syntax: '=MOD(number, divisor)', desc: 'Returns the remainder after number is divided by divisor' },
    { name: 'IF', syntax: '=IF(logical_test, [value_if_true], [value_if_false])', desc: 'Returns one value if a condition is true, another if false' },
    { name: 'IFS', syntax: '=IFS(logical_test1, value_if_true1, ...)', desc: 'Checks multiple conditions and returns corresponding value' },
    { name: 'IFERROR', syntax: '=IFERROR(value, value_if_error)', desc: 'Returns value_if_error if formula evaluates to an error' },
    { name: 'AND', syntax: '=AND(logical1, [logical2], ...)', desc: 'Returns TRUE if all arguments are TRUE' },
    { name: 'OR', syntax: '=OR(logical1, [logical2], ...)', desc: 'Returns TRUE if any argument is TRUE' },
    { name: 'NOT', syntax: '=NOT(logical)', desc: 'Reverses the logic of its argument' },
    { name: 'VLOOKUP', syntax: '=VLOOKUP(lookup_val, table, col_index, [exact])', desc: 'Looks for a value in the leftmost column of a table' },
    { name: 'HLOOKUP', syntax: '=HLOOKUP(lookup_val, table, row_index, [exact])', desc: 'Looks for a value in the top row of a table' },
    { name: 'XLOOKUP', syntax: '=XLOOKUP(lookup_val, lookup_array, return_array)', desc: 'Searches a range or array and returns corresponding item' },
    { name: 'INDEX', syntax: '=INDEX(range, row_num, [col_num])', desc: 'Returns the value of a cell within a range by coordinate' },
    { name: 'MATCH', syntax: '=MATCH(lookup_val, lookup_array, [match_type])', desc: 'Returns the relative position of an item in a range' },
    { name: 'CONCATENATE', syntax: '=CONCATENATE(text1, [text2], ...)', desc: 'Joins several text strings into one text string' },
    { name: 'TEXT', syntax: '=TEXT(value, format_text)', desc: 'Formats a number and converts it to text' },
    { name: 'LEFT', syntax: '=LEFT(text, [num_chars])', desc: 'Returns leftmost characters from text string' },
    { name: 'RIGHT', syntax: '=RIGHT(text, [num_chars])', desc: 'Returns rightmost characters from text string' },
    { name: 'MID', syntax: '=MID(text, start_num, num_chars)', desc: 'Returns specific characters from a text string starting at position' },
    { name: 'LEN', syntax: '=LEN(text)', desc: 'Returns the number of characters in a text string' },
    { name: 'UPPER', syntax: '=UPPER(text)', desc: 'Converts text to all uppercase letters' },
    { name: 'LOWER', syntax: '=LOWER(text)', desc: 'Converts text to all lowercase letters' },
    { name: 'PROPER', syntax: '=PROPER(text)', desc: 'Capitalizes the first letter of each word in text' },
    { name: 'TRIM', syntax: '=TRIM(text)', desc: 'Removes leading/trailing spaces from text' },
    { name: 'SUBSTITUTE', syntax: '=SUBSTITUTE(text, old_text, new_text, [instance])', desc: 'Replaces occurrences of old_text with new_text' },
    { name: 'TEXTJOIN', syntax: '=TEXTJOIN(delimiter, ignore_empty, text1, ...)', desc: 'Joins text values cleanly with delimiter' },
    { name: 'FIND', syntax: '=FIND(find_text, within_text, [start_num])', desc: 'Case-sensitive search for substring position' },
    { name: 'SEARCH', syntax: '=SEARCH(find_text, within_text, [start_num])', desc: 'Case-insensitive search for substring position' },
    { name: 'TODAY', syntax: '=TODAY()', desc: 'Returns current date' },
    { name: 'NOW', syntax: '=NOW()', desc: 'Returns current date and time timestamp' },
    { name: 'DATE', syntax: '=DATE(year, month, day)', desc: 'Creates a date string from year, month, and day numbers' },
    { name: 'YEAR', syntax: '=YEAR(date)', desc: 'Returns the year from a date' },
    { name: 'MONTH', syntax: '=MONTH(date)', desc: 'Returns the month (1-12) from a date' },
    { name: 'DAY', syntax: '=DAY(date)', desc: 'Returns the day of the month (1-31) from a date' },
    { name: 'DATEDIF', syntax: '=DATEDIF(start_date, end_date, "D"|"M"|"Y")', desc: 'Calculates difference in days, months, or years between two dates' },
    { name: 'EOMONTH', syntax: '=EOMONTH(start_date, months)', desc: 'Returns the last day of the month N months away' },
    { name: 'PMT', syntax: '=PMT(rate, nper, pv)', desc: 'Calculates periodic payment for a loan based on constant rate' },
    { name: 'FV', syntax: '=FV(rate, nper, pmt, [pv])', desc: 'Calculates future value of an investment' },
    { name: 'PV', syntax: '=PV(rate, nper, pmt, [fv])', desc: 'Calculates present value of an investment' },
    { name: 'PI', syntax: '=PI()', desc: 'Returns the mathematical constant Pi (3.14159...)' },
    { name: 'LOG', syntax: '=LOG(number, [base])', desc: 'Returns logarithm of number to specified base (default 10)' },
    { name: 'LN', syntax: '=LN(number)', desc: 'Returns natural logarithm of a number' },
    { name: 'EXP', syntax: '=EXP(number)', desc: 'Returns e raised to the power of number' },
    { name: 'SIN', syntax: '=SIN(radians)', desc: 'Returns sine of an angle in radians' },
    { name: 'COS', syntax: '=COS(radians)', desc: 'Returns cosine of an angle in radians' },
    { name: 'TAN', syntax: '=TAN(radians)', desc: 'Returns tangent of an angle in radians' },
    { name: 'DEGREES', syntax: '=DEGREES(radians)', desc: 'Converts radians into degrees' },
    { name: 'RADIANS', syntax: '=RADIANS(degrees)', desc: 'Converts degrees into radians' },
    { name: 'SLOPE', syntax: '=SLOPE(known_y_range, known_x_range)', desc: 'Calculates the slope of the linear regression calibration line' },
    { name: 'INTERCEPT', syntax: '=INTERCEPT(known_y_range, known_x_range)', desc: 'Calculates the intercept of the linear regression line' },
    { name: 'MOLARITY', syntax: '=MOLARITY(moles, volume_liters)', desc: 'Calculates molarity (mol/L) of a chemical solution' },
    { name: 'DILUTION', syntax: '=DILUTION(c1, v1, c2)', desc: 'Calculates required final volume v2 = (c1*v1)/c2 in solution dilution' },
    { name: 'PH', syntax: '=PH(h_concentration)', desc: 'Calculates pH from hydronium ion concentration: -log10[H+]' }
];

export const TAB_COLORS = [
    { name: 'Default', value: '' },
    { name: 'Emerald', value: '#10b981' },
    { name: 'Blue', value: '#3b82f6' },
    { name: 'Indigo', value: '#6366f1' },
    { name: 'Purple', value: '#8b5cf6' },
    { name: 'Rose', value: '#f43f5e' },
    { name: 'Amber', value: '#f59e0b' },
    { name: 'Cyan', value: '#06b6d4' },
    { name: 'Slate', value: '#64748b' }
];

export const PALETTES = {
    emerald: ['#10b981', '#059669', '#34d399', '#6ee7b7', '#047857'],
    indigo: ['#6366f1', '#4f46e5', '#818cf8', '#a5b4fc', '#3730a3'],
    amber: ['#f59e0b', '#d97706', '#fbbf24', '#fde68a', '#b45309'],
    crimson: ['#ef4444', '#dc2626', '#f87171', '#fca5a5', '#991b1b'],
    ocean: ['#06b6d4', '#0891b2', '#22d3ee', '#67e8f9', '#0e7490']
};

export const REFERENCE_COLORS = [
    { border: '#2563eb', bg: 'rgba(37, 99, 235, 0.12)', text: '#2563eb' },
    { border: '#9333ea', bg: 'rgba(147, 51, 234, 0.12)', text: '#9333ea' },
    { border: '#059669', bg: 'rgba(5, 150, 105, 0.12)', text: '#059669' },
    { border: '#d97706', bg: 'rgba(217, 119, 6, 0.12)', text: '#d97706' },
    { border: '#e11d48', bg: 'rgba(225, 29, 72, 0.12)', text: '#e11d48' },
    { border: '#0891b2', bg: 'rgba(8, 145, 178, 0.12)', text: '#0891b2' }
];

export const EXCEL_SHORTCUT_CATALOG = [
    {
        category: 'General & File',
        items: [
            ['Ctrl/Cmd + S', 'Save immediately to Cloud'],
            ['Ctrl/Cmd + P', 'Open Print Preview & Settings'],
            ['Ctrl/Cmd + Z', 'Undo last edit'],
            ['Ctrl/Cmd + Y / Ctrl+Shift+Z', 'Redo'],
            ['Ctrl/Cmd + F / Ctrl/Cmd + H', 'Open Find & Replace'],
            ['F5 / Ctrl/Cmd + G', 'Go To cell / range via Name Box'],
            ['Ctrl/Cmd + K', 'Toggle LabIntel AI Formula Bar'],
            ['Ctrl/Cmd + Alt + M', 'Add Cell Comment'],
            ['Ctrl/Cmd + PageUp / PageDown', 'Switch Previous / Next Worksheet'],
            ['Shift + F11', 'Insert New Worksheet'],
            ['Ctrl/Cmd + = / Ctrl/Cmd + -', 'Zoom In / Zoom Out'],
            ['Shift + ? / Ctrl + /', 'Open Keyboard Shortcuts Guide']
        ]
    },
    {
        category: 'Navigation & Selection',
        items: [
            ['Arrow Keys', 'Move 1 cell (commits current cell edit)'],
            ['Shift + Arrow Keys', 'Extend selection by 1 cell'],
            ['Ctrl/Cmd + Arrow Keys', 'Jump to edge of data block'],
            ['Ctrl/Cmd + Shift + Arrow Keys', 'Extend selection to edge of data block'],
            ['Home / Shift + Home', 'Jump / Select to Column A in row'],
            ['Ctrl/Cmd + Home / Ctrl/Cmd + End', 'Jump to A1 / bottom-right used cell'],
            ['PageUp / PageDown', 'Move 20 rows up / down (+Shift selects)'],
            ['Ctrl/Cmd + Space', 'Select entire active column'],
            ['Shift + Space', 'Select entire active row'],
            ['Ctrl/Cmd + A', 'Select contiguous region / entire sheet'],
            ['Tab / Shift + Tab', 'Move right / left across cells'],
            ['Enter / Shift + Enter', 'Move down / up across cells']
        ]
    },
    {
        category: 'Clipboard, Fill & Data',
        items: [
            ['Ctrl/Cmd + C', 'Copy selection (TSV + formulas)'],
            ['Ctrl/Cmd + X', 'Cut selection'],
            ['Ctrl/Cmd + V', 'Paste (shifts relative formula refs; OS clipboard fallback)'],
            ['Ctrl/Cmd + Shift + V', 'Paste Values Only'],
            ['Ctrl/Cmd + Alt + V', 'Paste Formulas Only'],
            ['Ctrl/Cmd + Enter', 'Fill entry across entire selected range'],
            ['Ctrl/Cmd + D', 'Fill Down across selection'],
            ['Ctrl/Cmd + R', 'Fill Right across selection'],
            ['Ctrl/Cmd + Shift + L', 'Toggle Row 1 AutoFilter'],
            ['F9', 'Recalculate all workbook formulas'],
            ['Delete / Backspace', 'Clear contents of selected cells'],
            ['Escape', 'Cancel editing / clear formula menu & marching ants']
        ]
    },
    {
        category: 'Formulas & Formatting',
        items: [
            ['F2 / = / Any Key', 'Start editing cell inline'],
            ['F4 (while editing formula)', 'Cycle $A$1 / A$1 / $A1 / A1 reference anchor'],
            ['Alt + =', 'AutoSum contiguous numbers above/left'],
            ['Ctrl/Cmd + B / I / U / 5', 'Toggle Bold / Italic / Underline / Strikethrough'],
            ['Ctrl/Cmd + Shift + 1 / 4 / 5', 'Format Number / Currency / Percent %'],
            ['Ctrl/Cmd + ;', 'Insert current date (YYYY-MM-DD)'],
            ['Ctrl/Cmd + Shift + ;', 'Insert current time (HH:MM)']
        ]
    }
];

export function colToLetter(colIndex) {
    let letter = '';
    let temp = colIndex;
    while (temp >= 0) {
        letter = String.fromCharCode((temp % 26) + 65) + letter;
        temp = Math.floor(temp / 26) - 1;
    }
    return letter;
}

export function letterToCol(letter) {
    let col = 0;
    const str = String(letter).trim().toUpperCase();
    for (let i = 0; i < str.length; i++) {
        col = col * 26 + (str.charCodeAt(i) - 64);
    }
    return col - 1;
}

export function parseCellCoord(coord) {
    const match = String(coord).trim().toUpperCase().replace(/\$/g, '').match(/^([A-Z]+)([0-9]+)$/);
    if (!match) return null;
    let col = 0;
    const colStr = match[1];
    for (let i = 0; i < colStr.length; i++) {
        col = col * 26 + (colStr.charCodeAt(i) - 64);
    }
    return { col: col - 1, row: parseInt(match[2], 10) };
}

/**
 * Extracts cell & range references including unquoted and quoted sheet prefixes ('Lab Grades'!A1:B5).
 */
export function extractFormulaReferences(formula) {
    if (!formula || typeof formula !== 'string' || !formula.startsWith('=')) return [];
    // Mask double-quoted string literals, preserve single-quoted sheet refs
    const cleanFormula = formula.replace(/"(?:[^"\\]|\\.)*"/g, m => ' '.repeat(m.length));
    const regex = /(?:(?:'([^']+)'|([A-Za-z0-9_]+))!)?(?<![A-Za-z0-9_])(\$?[A-Za-z]+)(\$?[0-9]+)(?::(\$?[A-Za-z]+)(\$?[0-9]+))?(?!\w|\()/gi;
    const refs = [];
    let match;
    let colorIdx = 0;
    while ((match = regex.exec(cleanFormula)) !== null) {
        const sheetName = match[1] || match[2] || null;
        const col1Str = match[3].replace(/\$/g, '').toUpperCase();
        const row1Str = match[4].replace(/\$/g, '');
        const col2Str = match[5] ? match[5].replace(/\$/g, '').toUpperCase() : null;
        const row2Str = match[6] ? match[6].replace(/\$/g, '') : null;

        const startCol = letterToCol(col1Str);
        const startRow = parseInt(row1Str, 10);
        const endCol = col2Str ? letterToCol(col2Str) : startCol;
        const endRow = row2Str ? parseInt(row2Str, 10) : startRow;

        if (isNaN(startRow) || isNaN(startCol) || startRow < 1 || startCol < 0) continue;

        const color = REFERENCE_COLORS[colorIdx % REFERENCE_COLORS.length];
        colorIdx++;

        refs.push({
            raw: match[0],
            sheetName,
            startCol: Math.min(startCol, endCol),
            startRow: Math.min(startRow, endRow),
            endCol: Math.max(startCol, endCol),
            endRow: Math.max(startRow, endRow),
            color
        });
    }
    return refs;
}

export function adjustFormulaReferences(formula, deltaCol, deltaRow) {
    if (!formula || typeof formula !== 'string' || !formula.startsWith('=')) return formula;
    return formula.replace(/(?<![A-Za-z0-9_])(\$?[A-Za-z]+)(\$?[0-9]+)(?!\w|\()/gi, (match, colPart, rowPart) => {
        let newColPart = colPart;
        let newRowPart = rowPart;
        const isColAbs = colPart.startsWith('$');
        const cleanCol = colPart.replace(/\$/g, '').toUpperCase();
        if (!isColAbs) {
            const colIdx = letterToCol(cleanCol) + deltaCol;
            if (colIdx >= 0) newColPart = colToLetter(colIdx);
        }
        const isRowAbs = rowPart.startsWith('$');
        const cleanRow = rowPart.replace(/\$/g, '');
        if (!isRowAbs) {
            const rowNum = parseInt(cleanRow, 10) + deltaRow;
            if (rowNum >= 1) newRowPart = String(rowNum);
        }
        return `${isColAbs ? '$' : ''}${newColPart}${isRowAbs ? '$' : ''}${newRowPart}`;
    });
}

export function shiftFormulaForStructuralEdit(formula, kind, atIndex, delta) {
    if (!formula || typeof formula !== 'string' || !formula.startsWith('=')) return formula;
    return formula.replace(/(?<![A-Za-z0-9_!])(\$?[A-Za-z]+)(\$?[0-9]+)(?!\w|\()/gi, (match, colPart, rowPart) => {
        const isColAbs = colPart.startsWith('$');
        const isRowAbs = rowPart.startsWith('$');
        let colIdx = letterToCol(colPart.replace(/\$/g, '').toUpperCase());
        let rowNum = parseInt(rowPart.replace(/\$/g, ''), 10);
        if (kind === 'row' && !isRowAbs && rowNum >= atIndex) {
            rowNum = Math.max(1, rowNum + delta);
        } else if (kind === 'col' && !isColAbs && colIdx >= atIndex) {
            colIdx = Math.max(0, colIdx + delta);
        }
        return `${isColAbs ? '$' : ''}${colToLetter(colIdx)}${isRowAbs ? '$' : ''}${rowNum}`;
    });
}

export function normalizeHiddenIndices(raw) {
    if (Array.isArray(raw)) {
        return raw.map(Number).filter((n) => Number.isFinite(n));
    }
    if (raw && typeof raw === 'object') {
        return Object.entries(raw)
            .filter(([, hidden]) => Boolean(hidden))
            .map(([k]) => Number(k))
            .filter((n) => Number.isFinite(n));
    }
    return [];
}

export function cloneSheetsShallow(sheetsArr = []) {
    return (sheetsArr || []).map(sh => ({
        ...sh,
        cells: { ...(sh.cells || {}) },
        colWidths: { ...(sh.colWidths || {}) },
        rowHeights: { ...(sh.rowHeights || {}) },
        hiddenRows: normalizeHiddenIndices(sh.hiddenRows),
        hiddenCols: normalizeHiddenIndices(sh.hiddenCols),
        charts: Array.isArray(sh.charts) ? sh.charts.map(ch => ({ ...ch })) : []
    }));
}

export function cycleFormulaAbsoluteRef(formulaStr = '') {
    if (!formulaStr || !formulaStr.startsWith('=')) return formulaStr;
    return formulaStr.replace(/(\$?[A-Za-z]+)(\$?[0-9]+)$/i, (_, colPart, rowPart) => {
        const hasCol = colPart.startsWith('$');
        const hasRow = rowPart.startsWith('$');
        const cleanCol = colPart.replace(/\$/g, '').toUpperCase();
        const cleanRow = rowPart.replace(/\$/g, '');
        if (!hasCol && !hasRow) return `$${cleanCol}$${cleanRow}`;
        if (hasCol && hasRow) return `${cleanCol}$${cleanRow}`;
        if (!hasCol && hasRow) return `$${cleanCol}${cleanRow}`;
        return `${cleanCol}${cleanRow}`;
    });
}

export function cellHasContent(cell) {
    if (!cell) return false;
    return Boolean(cell.formula || (cell.val !== undefined && cell.val !== '' && cell.val !== null));
}

export function findEdgeCoord(cellsMap, startCol, startRow, dCol, dRow, maxCols, maxRows) {
    let c = startCol;
    let r = startRow;
    const keyAt = (cc, rr) => `${colToLetter(cc)}${rr}`;
    const inBounds = (cc, rr) => cc >= 0 && cc < maxCols && rr >= 1 && rr <= maxRows;

    const nextC = c + dCol;
    const nextR = r + dRow;
    if (!inBounds(nextC, nextR)) return { col: c, row: r };

    const curFilled = cellHasContent(cellsMap[keyAt(c, r)]);
    const nextFilled = cellHasContent(cellsMap[keyAt(nextC, nextR)]);

    if (curFilled && nextFilled) {
        while (inBounds(c + dCol, r + dRow) && cellHasContent(cellsMap[keyAt(c + dCol, r + dRow)])) {
            c += dCol;
            r += dRow;
        }
        return { col: c, row: r };
    }

    c = nextC;
    r = nextR;
    while (inBounds(c, r) && !cellHasContent(cellsMap[keyAt(c, r)])) {
        const probeC = c + dCol;
        const probeR = r + dRow;
        if (!inBounds(probeC, probeR)) break;
        c = probeC;
        r = probeR;
    }
    return { col: c, row: r };
}

export function formatIndianCurrency(num, currencyCode) {
    if (isNaN(num) || num === '' || num === null) return num;
    return formatCurrencyLocale(Number(num), currencyCode);
}

export function formatLakhsCrores(num) {
    if (isNaN(num) || num === '' || num === null) return num;
    const n = Number(num);
    const active = getActiveLocaleState();
    const loc = active.numberSystem || active.locale || 'en-IN';
    const abs = Math.abs(n);
    if (loc === 'en-IN') {
        if (abs >= 10000000) return `${(n / 10000000).toFixed(2)} Cr`;
        if (abs >= 100000) return `${(n / 100000).toFixed(2)} Lakhs`;
    }
    return n.toLocaleString(loc);
}

export function formatCellDisplayValue(cellData) {
    if (!cellData) return '';
    const val = cellData.val;
    if (cellData.formatType === 'text') {
        return val !== undefined && val !== null ? String(val) : '';
    }
    if (cellData.formatType === 'inr' || cellData.formatType === 'currency') {
        return val === '' || val === undefined || val === null ? '' : formatIndianCurrency(val, cellData.currency);
    }
    if (cellData.formatType === 'lakhs') {
        return val === '' || val === undefined || val === null ? '' : formatLakhsCrores(val);
    }
    if (cellData.formatType === 'percent') {
        if (val === '' || val === undefined || val === null) return '';
        const n = Number(val);
        const dec = typeof cellData.decimals === 'number' ? cellData.decimals : 1;
        return !isNaN(n) ? `${(n * 100).toFixed(dec)}%` : String(val);
    }
    if (cellData.formatType === 'number') {
        if (val === '' || val === undefined || val === null) return '';
        const n = Number(val);
        const dec = typeof cellData.decimals === 'number' ? cellData.decimals : 2;
        const loc = getActiveLocaleState().numberSystem || getActiveLocaleState().locale || 'en-IN';
        return !isNaN(n) ? n.toLocaleString(loc, { minimumFractionDigits: dec, maximumFractionDigits: dec }) : String(val);
    }
    if (cellData.formatType === 'scientific') {
        if (val === '' || val === undefined || val === null) return '';
        const n = Number(val);
        return !isNaN(n) ? n.toExponential(typeof cellData.decimals === 'number' ? cellData.decimals : 2) : String(val);
    }
    if (cellData.formatType === 'date') {
        if (val === '' || val === undefined || val === null) return '';
        const d = new Date(val);
        if (!isNaN(d.getTime())) {
            const loc = getActiveLocaleState().locale || 'en-IN';
            return d.toLocaleDateString(loc);
        }
        return String(val);
    }
    if (typeof cellData.decimals === 'number' && val !== '' && val !== undefined && val !== null && !isNaN(Number(val))) {
        return Number(val).toFixed(cellData.decimals);
    }
    if (cellData.displayVal !== undefined && cellData.formatType !== 'raw') {
        return cellData.displayVal;
    }
    return val !== undefined && val !== null ? String(val) : '';
}

function xlsxColorToHex(colorObj) {
    if (!colorObj || typeof colorObj !== 'object') return undefined;
    const rgb = colorObj.rgb;
    if (!rgb || typeof rgb !== 'string') return undefined;
    const clean = rgb.replace(/^#/, '');
    if (clean.length === 8) return `#${clean.slice(2)}`;
    if (clean.length === 6) return `#${clean}`;
    return undefined;
}

/**
 * Full-fidelity local spreadsheet parser (.xlsx, .xls, .csv, .tsv) preserving
 * formulas, merges, column widths, row heights, colors, and formatting.
 */
export function parseXlsxFileToWorkbook(arrayBuffer, fileName = 'Imported.xlsx') {
    const isTsv = /\.tsv$/i.test(fileName);
    const workbook = xlsx.read(arrayBuffer, {
        cellFormula: true,
        cellStyles: true,
        cellNF: true,
        FS: isTsv ? '\t' : undefined
    });

    let maxNeededRows = 1000;
    let maxNeededCols = 26;

    const rawSheets = workbook.SheetNames.map((sheetName) => {
        const worksheet = workbook.Sheets[sheetName];
        const newCells = {};
        const ref = worksheet['!ref'];
        if (ref) {
            const dec = xlsx.utils.decode_range(ref);
            maxNeededRows = Math.max(maxNeededRows, dec.e.r + 50);
            maxNeededCols = Math.max(maxNeededCols, dec.e.c + 5);
        }

        Object.keys(worksheet).forEach((cellKey) => {
            if (cellKey.startsWith('!')) return;
            const c = worksheet[cellKey];
            if (!c) return;

            const upperKey = cellKey.toUpperCase();
            const formula = c.f ? `=${c.f}` : null;
            const val = c.v !== undefined ? c.v : (c.w || '');
            const style = c.s || {};
            const bg = xlsxColorToHex(style.fill?.fgColor);
            const color = xlsxColorToHex(style.font?.color);

            const entry = {
                val,
                formula,
                bold: Boolean(style.font?.bold),
                italic: Boolean(style.font?.italic),
                underline: Boolean(style.font?.underline),
                strike: Boolean(style.font?.strike)
            };
            if (style.font?.sz) entry.fontSize = String(style.font.sz);
            if (bg && bg.toLowerCase() !== '#ffffff') entry.bg = bg;
            if (color) entry.color = color;
            if (['left', 'center', 'right'].includes(style.alignment?.horizontal)) {
                entry.align = style.alignment.horizontal;
            }
            if (['top', 'middle', 'bottom'].includes(style.alignment?.vertical)) {
                entry.vAlign = style.alignment.vertical;
            }
            if (style.alignment?.wrapText) entry.wrap = 'wrap';
            newCells[upperKey] = entry;
        });

        // Merges
        if (Array.isArray(worksheet['!merges'])) {
            worksheet['!merges'].forEach((m) => {
                const topKey = xlsx.utils.encode_cell({ r: m.s.r, c: m.s.c }).toUpperCase();
                newCells[topKey] = {
                    ...(newCells[topKey] || { val: '' }),
                    colSpan: m.e.c - m.s.c + 1,
                    rowSpan: m.e.r - m.s.r + 1
                };
                for (let r = m.s.r; r <= m.e.r; r++) {
                    for (let c = m.s.c; c <= m.e.c; c++) {
                        if (r === m.s.r && c === m.s.c) continue;
                        const k = xlsx.utils.encode_cell({ r, c }).toUpperCase();
                        newCells[k] = { ...(newCells[k] || {}), isMergedChild: true };
                    }
                }
            });
        }

        const colWidths = {};
        if (Array.isArray(worksheet['!cols'])) {
            worksheet['!cols'].forEach((colInfo, cIdx) => {
                if (!colInfo) return;
                const px = colInfo.wpx || (colInfo.wch ? Math.round(colInfo.wch * 7.8) : null);
                if (px) colWidths[colToLetter(cIdx)] = Math.max(48, Math.min(480, px));
            });
        }
        const rowHeights = {};
        if (Array.isArray(worksheet['!rows'])) {
            worksheet['!rows'].forEach((rowInfo, rIdx) => {
                if (!rowInfo) return;
                const px = rowInfo.hpx || (rowInfo.hpt ? Math.round(rowInfo.hpt * 1.33) : null);
                if (px) rowHeights[rIdx + 1] = Math.max(20, Math.min(200, px));
            });
        }

        return {
            name: sheetName,
            colWidths,
            rowHeights,
            cells: newCells
        };
    });

    // Second pass: evaluate formulas with full cross-sheet context
    const evaluatedSheets = rawSheets.map((sh) => {
        const evaluatedCells = { ...sh.cells };
        Object.entries(evaluatedCells).forEach(([k, cell]) => {
            if (cell?.formula) {
                evaluatedCells[k] = {
                    ...cell,
                    val: evaluateCellFormula(cell.formula, evaluatedCells, new Set(), rawSheets)
                };
            }
        });
        return { ...sh, cells: evaluatedCells };
    });

    return {
        title: fileName.replace(/\.[^/.]+$/, ''),
        sheets: evaluatedSheets.length > 0 ? evaluatedSheets : [{ name: 'Sheet1', cells: {} }],
        rowCount: maxNeededRows,
        colCount: maxNeededCols
    };
}

export const INITIAL_SAMPLE_SHEETS = [
    {
        name: 'LabGrades',
        cells: {
            'A1': { val: 'Student', bold: true, bg: '#f1f5f9' },
            'B1': { val: 'Physics Lab', bold: true, bg: '#f1f5f9' },
            'C1': { val: 'Chemistry Lab', bold: true, bg: '#f1f5f9' },
            'D1': { val: 'Total', bold: true, bg: '#f1f5f9' },
            'A2': { val: 'Aarav Sharma' },
            'B2': { val: 85 },
            'C2': { val: 90 },
            'D2': { formula: '=B2+C2', val: 175 },
            'A3': { val: 'Diya Patel' },
            'B3': { val: 92 },
            'C3': { val: 88 },
            'D3': { formula: '=B3+C3', val: 180 },
            'A4': { val: 'Rohan Verma' },
            'B4': { val: 78 },
            'C4': { val: 82 },
            'D4': { formula: '=B4+C4', val: 160 },
            'A5': { val: 'Average', bold: true },
            'B5': { formula: '=AVERAGE(B2:B4)', val: 85, bold: true, bg: '#e0f2fe' },
            'C5': { formula: '=AVERAGE(C2:C4)', val: 86.67, bold: true, bg: '#e0f2fe' }
        }
    }
];

export function createWorkbookTabRecord(overrides = {}) {
    const title = overrides.title || 'Untitled Spreadsheet';
    return {
        id: overrides.id || `wb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        docId: overrides.docId || null,
        mediaDocId: overrides.mediaDocId || null,
        isDriveFile: Boolean(overrides.isDriveFile),
        shareToken: overrides.shareToken || null,
        permission: overrides.permission || 'edit',
        version: Number(overrides.version) || 1,
        title,
        sheets: Array.isArray(overrides.sheets) && overrides.sheets.length > 0
            ? cloneSheetsShallow(overrides.sheets)
            : [{ name: 'Sheet1', cells: {}, hiddenRows: [], hiddenCols: [] }],
        activeSheetIndex: overrides.activeSheetIndex || 0,
        rowCount: overrides.rowCount || 1000,
        colCount: overrides.colCount || 26,
        freezeHeader: overrides.freezeHeader !== undefined ? Boolean(overrides.freezeHeader) : true,
        freezeCol: Boolean(overrides.freezeCol),
        freezeRows: overrides.freezeRows !== undefined ? Number(overrides.freezeRows) : 1,
        freezeCols: overrides.freezeCols !== undefined ? Number(overrides.freezeCols) : 0,
        condRules: Array.isArray(overrides.condRules) ? overrides.condRules : [],
        namedRanges: overrides.namedRanges && typeof overrides.namedRanges === 'object' ? overrides.namedRanges : {},
        headerFooter: normalizeHeaderFooterConfig(overrides.headerFooter || null, title),
        printSettings: overrides.printSettings || createDefaultPrintSettings('excel'),
        selectedCell: overrides.selectedCell || 'A1',
        zoomLevel: overrides.zoomLevel || 100,
        undoStack: Array.isArray(overrides.undoStack) ? overrides.undoStack : [],
        redoStack: Array.isArray(overrides.redoStack) ? overrides.redoStack : [],
        isDirty: Boolean(overrides.isDirty),
        isPristineStarter: Boolean(overrides.isPristineStarter)
    };
}

/**
 * Context-aware formula function autocomplete suggestions using cursor position.
 * Suppresses inside string literals, after closing parens/quotes/colons/spaces,
 * and on coordinate tokens (e.g. A1, B12).
 */
export function getMatchingFormulaSuggestions(formulaText = '', cursorPos = null) {
    const raw = String(formulaText || '');
    if (!raw.startsWith('=')) return [];

    const pos = typeof cursorPos === 'number' && cursorPos >= 0 ? Math.min(cursorPos, raw.length) : raw.length;
    const beforeCursor = raw.slice(0, pos);
    if (!beforeCursor.startsWith('=')) return [];

    // Suppress inside unclosed double-quoted literal
    const quoteCount = (beforeCursor.match(/"/g) || []).length;
    if (quoteCount % 2 !== 0) return [];

    // Suppress after numbers, closing parens, quotes, colons, spaces
    if (/[\)\]":\s0-9]$/.test(beforeCursor)) return [];

    const tokenMatch = beforeCursor.match(/(?:^=|[(\,+\-*\/^&<>=;]\s*)([A-Za-z][A-Za-z0-9_.]{0,18})$/);
    if (!tokenMatch) return [];

    const query = tokenMatch[1].toUpperCase();
    // Ignore cell coordinate lookalikes like A1 or AA5
    if (/^[A-Z]{1,3}[0-9]+$/.test(query)) return [];

    const prefixMatches = FORMULA_SUGGESTIONS.filter((f) => f.name.startsWith(query));
    const containsMatches = FORMULA_SUGGESTIONS.filter((f) => !f.name.startsWith(query) && f.name.includes(query));
    return [...prefixMatches, ...containsMatches].slice(0, 8);
}

/**
 * Returns the enclosing function signature metadata when the cursor sits inside FUNC(...).
 */
export function getActiveFormulaFunctionHelp(formulaText = '', cursorPos = null) {
    const raw = String(formulaText || '');
    if (!raw.startsWith('=')) return null;
    const pos = typeof cursorPos === 'number' && cursorPos >= 0 ? Math.min(cursorPos, raw.length) : raw.length;
    const slice = raw.slice(0, pos);

    let depth = 0;
    let inQuotes = false;
    let commaCount = 0;
    let activeOpenIdx = -1;

    for (let i = 0; i < slice.length; i++) {
        const ch = slice[i];
        if (ch === '"') {
            inQuotes = !inQuotes;
            continue;
        }
        if (inQuotes) continue;
        if (ch === '(') {
            if (depth === 0) commaCount = 0;
            depth++;
            activeOpenIdx = i;
        } else if (ch === ')') {
            depth = Math.max(0, depth - 1);
        } else if (ch === ',' && depth > 0) {
            commaCount++;
        }
    }

    if (depth <= 0 || activeOpenIdx <= 1) {
        // Fallback: scan backwards for closest unmatched '('
        let d = 0;
        let commas = 0;
        for (let i = slice.length - 1; i >= 0; i--) {
            const c = slice[i];
            if (c === ')') d++;
            else if (c === '(') {
                if (d === 0) {
                    const beforeParen = slice.slice(0, i).match(/([A-Za-z][A-Za-z0-9_.]{0,20})$/);
                    if (beforeParen) {
                        const fnName = beforeParen[1].toUpperCase();
                        const meta = FORMULA_SUGGESTIONS.find((f) => f.name === fnName);
                        return meta ? { funcMeta: meta, argIndex: commas } : null;
                    }
                    return null;
                }
                d--;
            } else if (c === ',' && d === 0) {
                commas++;
            }
        }
        return null;
    }

    // Re-scan backwards reliably from cursor to find innermost unmatched '('
    let d = 0;
    let commas = 0;
    inQuotes = false;
    for (let i = slice.length - 1; i >= 0; i--) {
        const c = slice[i];
        if (c === '"') {
            inQuotes = !inQuotes;
            continue;
        }
        if (inQuotes) continue;
        if (c === ')') d++;
        else if (c === '(') {
            if (d === 0) {
                const beforeParen = slice.slice(0, i).match(/([A-Za-z][A-Za-z0-9_.]{0,20})$/);
                if (beforeParen) {
                    const fnName = beforeParen[1].toUpperCase();
                    const meta = FORMULA_SUGGESTIONS.find((f) => f.name === fnName);
                    return meta ? { funcMeta: meta, argIndex: commas } : null;
                }
                return null;
            }
            d--;
        } else if (c === ',' && d === 0) {
            commas++;
        }
    }
    return null;
}

/**
 * Checks whether the active formula caret expects a grid cell/range argument click.
 */
export function isExpectingFormulaRef(formulaText = '', cursorPos = null) {
    const raw = String(formulaText || '');
    if (!raw.startsWith('=')) return false;
    const pos = typeof cursorPos === 'number' && cursorPos >= 0 ? Math.min(cursorPos, raw.length) : raw.length;
    const before = raw.slice(0, pos);
    const quoteCount = (before.match(/"/g) || []).length;
    if (quoteCount % 2 !== 0) return false;
    return /(?:=|[(,+\-*\/^&<>;:]\s*)$/.test(before);
}

/**
 * Formats a sheet+range reference safely (single-quoting sheet names with spaces/special chars).
 */
export function formatSheetQualifiedRef(refCoordOrRange, targetSheetName = null, originSheetName = null) {
    if (!targetSheetName || !originSheetName || targetSheetName.trim().toLowerCase() === originSheetName.trim().toLowerCase()) {
        return refCoordOrRange;
    }
    const cleanSheet = targetSheetName.trim();
    const quoted = /^[A-Za-z0-9_]+$/.test(cleanSheet) ? cleanSheet : `'${cleanSheet.replace(/'/g, "''")}'`;
    return `${quoted}!${refCoordOrRange}`;
}

/**
 * Inserts or updates a pointed cell/range token in a formula at cursorPos (or replaceSpan).
 */
export function upsertFormulaRefAtCursor(formulaText = '=', cursorPos = null, refText = 'A1', replaceSpan = null) {
    const raw = String(formulaText || '=').startsWith('=') ? String(formulaText || '=') : `=${formulaText}`;
    if (replaceSpan && typeof replaceSpan.start === 'number' && typeof replaceSpan.end === 'number') {
        const s = Math.max(0, Math.min(replaceSpan.start, raw.length));
        const e = Math.max(s, Math.min(replaceSpan.end, raw.length));
        const nextFormula = `${raw.slice(0, s)}${refText}${raw.slice(e)}`;
        return {
            nextFormula,
            nextCaretPos: s + refText.length,
            tokenSpan: { start: s, end: s + refText.length }
        };
    }

    const pos = typeof cursorPos === 'number' && cursorPos >= 0 ? Math.min(cursorPos, raw.length) : raw.length;
    const before = raw.slice(0, pos);
    const after = raw.slice(pos);

    // Check if right before caret is already a trailing cell/range reference
    const trailingMatch = before.match(/((?:'[^']+'!|[A-Za-z0-9_]+!)?\$?[A-Za-z]+\$?[0-9]+(?::\$?[A-Za-z]+\$?[0-9]+)?)$/);
    if (trailingMatch && !isExpectingFormulaRef(before, before.length)) {
        const start = before.length - trailingMatch[1].length;
        const nextFormula = `${before.slice(0, start)}${refText}${after}`;
        return {
            nextFormula,
            nextCaretPos: start + refText.length,
            tokenSpan: { start, end: start + refText.length }
        };
    }

    const nextFormula = `${before}${refText}${after}`;
    return {
        nextFormula,
        nextCaretPos: before.length + refText.length,
        tokenSpan: { start: before.length, end: before.length + refText.length }
    };
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const FULL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function computeSequenceValue(sourceCells = [], stepOffset = 1, { incrementSingleNumber = false } = {}) {
    if (!sourceCells.length) return null;
    const first = sourceCells[0];
    if (!first) return null;

    if (first.formula) {
        return first;
    }

    const vals = sourceCells.map((c) => c?.val);
    const nums = vals.map((v) => (v !== '' && v !== null && v !== undefined && !isNaN(Number(v)) ? Number(v) : NaN));
    if (nums.every((n) => !isNaN(n))) {
        if (nums.length === 1) {
            const nextNum = incrementSingleNumber ? nums[0] + stepOffset : nums[0];
            return { ...first, val: Number(Math.round(nextNum * 1e8) / 1e8) };
        }
        const diffs = [];
        for (let i = 1; i < nums.length; i++) diffs.push(nums[i] - nums[i - 1]);
        const avgStep = diffs.reduce((a, b) => a + b, 0) / diffs.length;
        const last = nums[nums.length - 1];
        const nextNum = last + avgStep * (stepOffset - nums.length + 1);
        return { ...first, val: Number(Math.round(nextNum * 1e8) / 1e8) };
    }

    const firstStr = String(first.val ?? '');
    // ISO Date YYYY-MM-DD detection
    const dateMatch = firstStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateMatch) {
        let dayStep = 1;
        if (vals.length >= 2 && /^\d{4}-\d{2}-\d{2}$/.test(String(vals[1]))) {
            const d0 = new Date(`${vals[0]}T00:00:00Z`).getTime();
            const d1 = new Date(`${vals[1]}T00:00:00Z`).getTime();
            const diffDays = Math.round((d1 - d0) / 86400000);
            if (Number.isFinite(diffDays) && diffDays !== 0) dayStep = diffDays;
        }
        const anchorStr = String(vals[vals.length - 1]);
        const anchorMs = new Date(`${anchorStr}T00:00:00Z`).getTime();
        const offsetSteps = vals.length === 1 ? stepOffset : stepOffset - vals.length + 1;
        const dt = new Date(anchorMs + offsetSteps * dayStep * 86400000);
        return { ...first, val: dt.toISOString().slice(0, 10) };
    }

    // Named month/weekday sequences
    for (const list of [SHORT_MONTHS, FULL_MONTHS, SHORT_DAYS, FULL_DAYS]) {
        const idx = list.findIndex((item) => item.toLowerCase() === firstStr.trim().toLowerCase());
        if (idx !== -1) {
            let seqStep = 1;
            if (vals.length >= 2) {
                const idx2 = list.findIndex((item) => item.toLowerCase() === String(vals[1]).trim().toLowerCase());
                if (idx2 !== -1) seqStep = idx2 - idx;
            }
            const nextIdx = (((idx + stepOffset * seqStep) % list.length) + list.length) % list.length;
            return { ...first, val: list[nextIdx] };
        }
    }

    // Text with trailing integer ("Trial 1", "Sample-01", "Student 2")
    const numSuffixMatch = firstStr.match(/^(.*?)(\d+)$/);
    if (numSuffixMatch) {
        const prefix = numSuffixMatch[1];
        const digits = numSuffixMatch[2];
        let suffixStep = 1;
        let lastNum = parseInt(digits, 10);
        if (vals.length >= 2) {
            const m2 = String(vals[vals.length - 1]).match(/^(.*?)(\d+)$/);
            if (m2 && m2[1] === prefix) {
                const m1 = String(vals[vals.length - 2]).match(/^(.*?)(\d+)$/);
                if (m1 && m1[1] === prefix) {
                    suffixStep = parseInt(m2[2], 10) - parseInt(m1[2], 10);
                }
                lastNum = parseInt(m2[2], 10);
            }
        }
        const offsetSteps = vals.length === 1 ? stepOffset : stepOffset - vals.length + 1;
        const nextValNum = Math.max(0, lastNum + offsetSteps * suffixStep);
        const padded = String(nextValNum).padStart(digits.length, '0');
        return { ...first, val: `${prefix}${padded}` };
    }

    // Plain cyclic text repeat
    const pick = sourceCells[((stepOffset % sourceCells.length) + sourceCells.length) % sourceCells.length] || first;
    return { ...pick };
}

/**
 * Generates smart Excel/Sheets auto-fill entries & preview values across any drag direction.
 */
export function buildAutoFillEntries(cellsMap = {}, sourceBounds, targetBounds, { incrementSingleNumber = false, allSheets = [], namedRanges = {} } = {}) {
    if (!sourceBounds || !targetBounds) return { patch: {}, previewValues: {}, lastPreviewVal: '' };
    const { minC: sMinC, maxC: sMaxC, minR: sMinR, maxR: sMaxR } = sourceBounds;
    const { minC: tMinC, maxC: tMaxC, minR: tMinR, maxR: tMaxR } = targetBounds;

    const patch = {};
    const previewValues = {};
    const workingCells = { ...cellsMap };
    let lastPreviewVal = '';

    const sRows = sMaxR - sMinR + 1;
    const sCols = sMaxC - sMinC + 1;

    // Vertical fill down/up
    if (tMaxR > sMaxR || tMinR < sMinR) {
        const down = tMaxR > sMaxR;
        const startR = down ? sMaxR + 1 : sMaxR;
        const stepDir = down ? 1 : -1;
        const totalSteps = down ? tMaxR - sMaxR : sMinR - tMinR;
        const beginR = down ? sMaxR + 1 : sMinR - 1;

        for (let c = sMinC; c <= sMaxC; c++) {
            const series = [];
            for (let r = sMinR; r <= sMaxR; r++) {
                series.push(cellsMap[`${colToLetter(c)}${r}`] || null);
            }
            for (let k = 0; k < totalSteps; k++) {
                const targetR = down ? beginR + k : beginR - k;
                const dstCoord = `${colToLetter(c)}${targetR}`;
                const srcRowIdx = down ? ((sRows + k) % sRows) : (((sRows - 1 - k) % sRows) + sRows) % sRows;
                const srcRow = sMinR + srcRowIdx;
                const srcCell = cellsMap[`${colToLetter(c)}${srcRow}`];
                if (!srcCell) continue;

                let entry;
                if (srcCell.formula) {
                    const adjusted = adjustFormulaReferences(srcCell.formula, 0, targetR - srcRow);
                    const val = evaluateCellFormula(adjusted, workingCells, new Set(), allSheets, namedRanges);
                    entry = { ...srcCell, formula: adjusted, val };
                } else {
                    const offsetFromSeries = down ? sRows + k : -(k + 1);
                    const generated = computeSequenceValue(series, offsetFromSeries, { incrementSingleNumber });
                    entry = generated ? { ...srcCell, ...generated } : { ...srcCell };
                }
                patch[dstCoord] = entry;
                workingCells[dstCoord] = entry;
                const display = entry.val !== undefined && entry.val !== null ? String(entry.val) : '';
                previewValues[dstCoord] = display;
                lastPreviewVal = display;
            }
        }
        return { patch, previewValues, lastPreviewVal, startR, stepDir };
    }

    // Horizontal fill right/left
    if (tMaxC > sMaxC || tMinC < sMinC) {
        const right = tMaxC > sMaxC;
        const totalSteps = right ? tMaxC - sMaxC : sMinC - tMinC;
        const beginC = right ? sMaxC + 1 : sMinC - 1;

        for (let r = sMinR; r <= sMaxR; r++) {
            const series = [];
            for (let c = sMinC; c <= sMaxC; c++) {
                series.push(cellsMap[`${colToLetter(c)}${r}`] || null);
            }
            for (let k = 0; k < totalSteps; k++) {
                const targetC = right ? beginC + k : beginC - k;
                const dstCoord = `${colToLetter(targetC)}${r}`;
                const srcColIdx = right ? ((sCols + k) % sCols) : (((sCols - 1 - k) % sCols) + sCols) % sCols;
                const srcCol = sMinC + srcColIdx;
                const srcCell = cellsMap[`${colToLetter(srcCol)}${r}`];
                if (!srcCell) continue;

                let entry;
                if (srcCell.formula) {
                    const adjusted = adjustFormulaReferences(srcCell.formula, targetC - srcCol, 0);
                    const val = evaluateCellFormula(adjusted, workingCells, new Set(), allSheets, namedRanges);
                    entry = { ...srcCell, formula: adjusted, val };
                } else {
                    const offsetFromSeries = right ? sCols + k : -(k + 1);
                    const generated = computeSequenceValue(series, offsetFromSeries, { incrementSingleNumber });
                    entry = generated ? { ...srcCell, ...generated } : { ...srcCell };
                }
                patch[dstCoord] = entry;
                workingCells[dstCoord] = entry;
                const display = entry.val !== undefined && entry.val !== null ? String(entry.val) : '';
                previewValues[dstCoord] = display;
                lastPreviewVal = display;
            }
        }
    }

    return { patch, previewValues, lastPreviewVal };
}

/**
 * Generates Excel-accurate per-edge border CSS updates for a rectangular selection range.
 */
export function buildRangeBordersPatch(cellsMap = {}, bounds, preset = 'all', { color = '#334155', lineStyle = 'solid' } = {}) {
    if (!bounds) return {};
    const { minC, maxC, minR, maxR } = bounds;
    const widthMap = {
        thin: '1px solid',
        medium: '2px solid',
        thick: '3px solid',
        dashed: '1px dashed',
        dotted: '1px dotted',
        double: '3px double'
    };
    const stroke = `${widthMap[lineStyle] || '1px solid'} ${color}`;
    const thickStroke = `2.5px solid ${color}`;
    const doubleStroke = `3px double ${color}`;

    const patch = {};
    for (let r = minR; r <= maxR; r++) {
        for (let c = minC; c <= maxC; c++) {
            const coord = `${colToLetter(c)}${r}`;
            const cur = cellsMap[coord] || {};
            const nextBorders = { ...(cur.borders || {}) };

            if (preset === 'none' || preset === 'clear') {
                patch[coord] = {
                    ...cur,
                    borders: {},
                    borderAll: false,
                    borderOuter: false,
                    borderBottom: false,
                    borderThickBottom: false
                };
                continue;
            }

            if (preset === 'all') {
                nextBorders.top = stroke;
                nextBorders.bottom = stroke;
                nextBorders.left = stroke;
                nextBorders.right = stroke;
            } else if (preset === 'outer' || preset === 'thick-outer') {
                const s = preset === 'thick-outer' ? thickStroke : stroke;
                if (r === minR) nextBorders.top = s;
                if (r === maxR) nextBorders.bottom = s;
                if (c === minC) nextBorders.left = s;
                if (c === maxC) nextBorders.right = s;
            } else if (preset === 'bottom') {
                if (r === maxR) nextBorders.bottom = stroke;
            } else if (preset === 'thick-bottom') {
                if (r === maxR) nextBorders.bottom = thickStroke;
            } else if (preset === 'top') {
                if (r === minR) nextBorders.top = stroke;
            } else if (preset === 'left') {
                if (c === minC) nextBorders.left = stroke;
            } else if (preset === 'right') {
                if (c === maxC) nextBorders.right = stroke;
            } else if (preset === 'top-bottom') {
                if (r === minR) nextBorders.top = stroke;
                if (r === maxR) nextBorders.bottom = stroke;
            } else if (preset === 'top-double-bottom') {
                if (r === minR) nextBorders.top = stroke;
                if (r === maxR) nextBorders.bottom = doubleStroke;
            } else if (preset === 'inside-h') {
                if (r > minR) nextBorders.top = stroke;
                if (r < maxR) nextBorders.bottom = stroke;
            } else if (preset === 'inside-v') {
                if (c > minC) nextBorders.left = stroke;
                if (c < maxC) nextBorders.right = stroke;
            }

            patch[coord] = {
                ...cur,
                borders: nextBorders,
                borderAll: false,
                borderOuter: false,
                borderBottom: false,
                borderThickBottom: false
            };
        }
    }
    return patch;
}
