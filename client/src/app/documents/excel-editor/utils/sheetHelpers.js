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
    { name: 'RANK', syntax: '=RANK(number, ref, [order])', desc: 'Returns the rank of a number in a list of numbers (0=descending, 1=ascending)' },
    { name: 'RANK.EQ', syntax: '=RANK.EQ(number, ref, [order])', desc: 'Returns the rank of a number in a list of numbers' },
    { name: 'RANK.AVG', syntax: '=RANK.AVG(number, ref, [order])', desc: 'Returns the average rank when multiple values tie' },
    { name: 'PERCENTRANK.INC', syntax: '=PERCENTRANK.INC(array, x, [significance])', desc: 'Returns the inclusive percentile rank (0 to 1) of a value in a dataset' },
    { name: 'PERCENTRANK.EXC', syntax: '=PERCENTRANK.EXC(array, x, [significance])', desc: 'Returns the exclusive percentile rank (0 to 1) of a value in a dataset' },
    { name: 'PERCENTRANK', syntax: '=PERCENTRANK(array, x, [significance])', desc: 'Returns the percentile rank of a value in a dataset' },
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
    { name: 'CONCAT', syntax: '=CONCAT(text1, [text2], ...)', desc: 'Joins text strings or ranges into one text string' },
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
    office: ['#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5'],
    emerald: ['#10b981', '#059669', '#34d399', '#6ee7b7', '#047857'],
    indigo: ['#6366f1', '#4f46e5', '#818cf8', '#a5b4fc', '#3730a3'],
    amber: ['#f59e0b', '#d97706', '#fbbf24', '#fde68a', '#b45309'],
    crimson: ['#ef4444', '#dc2626', '#f87171', '#fca5a5', '#991b1b'],
    ocean: ['#06b6d4', '#0891b2', '#22d3ee', '#67e8f9', '#0e7490'],
    pastel: ['#60a5fa', '#34d399', '#fbbf24', '#f472b6', '#a78bfa'],
    monochrome: ['#0f172a', '#334155', '#64748b', '#94a3b8', '#cbd5e1']
};

export const CHART_THEMES = {
    auto: {
        id: 'auto',
        label: 'Auto (Follow Sheet)',
        forceDark: null
    },
    light: {
        id: 'light',
        label: 'Light Classic',
        forceDark: false,
        bg: '#ffffff',
        headerBg: '#f8fafc',
        border: '#cbd5e1',
        titleColor: '#0f172a',
        axisColor: '#475569',
        gridColor: '#e2e8f0',
        dataLabelColor: '#334155',
        legendColor: '#334155'
    },
    dark_slate: {
        id: 'dark_slate',
        label: 'Dark Slate (Excel)',
        forceDark: true,
        bg: '#111827',
        headerBg: '#0b1120',
        border: '#334155',
        titleColor: '#f8fafc',
        axisColor: '#cbd5e1',
        gridColor: '#334155',
        dataLabelColor: '#f1f5f9',
        legendColor: '#e2e8f0'
    },
    obsidian: {
        id: 'obsidian',
        label: 'Obsidian Black',
        forceDark: true,
        bg: '#09090b',
        headerBg: '#18181b',
        border: '#27272a',
        titleColor: '#fafafa',
        axisColor: '#d4d4d8',
        gridColor: '#27272a',
        dataLabelColor: '#f4f4f5',
        legendColor: '#e4e4e7'
    },
    midnight_emerald: {
        id: 'midnight_emerald',
        label: 'Midnight Contrast',
        forceDark: true,
        bg: '#020617',
        headerBg: '#0f172a',
        border: '#1e293b',
        titleColor: '#ecfdf5',
        axisColor: '#a7f3d0',
        gridColor: '#1e293b',
        dataLabelColor: '#ffffff',
        legendColor: '#d1fae5'
    }
};

export const EXCEL_FONT_FAMILIES = [
    { label: 'Default', value: '', css: 'inherit' },
    { label: 'Calibri', value: 'Calibri', css: 'Calibri, "Segoe UI", Arial, sans-serif' },
    { label: 'Arial', value: 'Arial', css: 'Arial, Helvetica, sans-serif' },
    { label: 'Inter', value: 'Inter', css: 'Inter, system-ui, sans-serif' },
    { label: 'Segoe UI', value: 'Segoe UI', css: '"Segoe UI", system-ui, sans-serif' },
    { label: 'Times New Roman', value: 'Times New Roman', css: '"Times New Roman", Georgia, serif' },
    { label: 'Georgia', value: 'Georgia', css: 'Georgia, serif' },
    { label: 'Verdana', value: 'Verdana', css: 'Verdana, Geneva, sans-serif' },
    { label: 'Trebuchet MS', value: 'Trebuchet MS', css: '"Trebuchet MS", sans-serif' },
    { label: 'Courier New', value: 'Courier New', css: '"Courier New", monospace' },
    { label: 'Roboto Mono', value: 'Roboto Mono', css: '"Roboto Mono", ui-monospace, monospace' }
];

export const OFFICE_INTEL_COMMAND_CATALOG = [
    {
        category: 'Sheets & Tabs',
        items: [
            { title: 'Create New Sheet + Data', prompt: 'Create a new sheet called "Products" and generate 8 electronics items (SKU, Product Name, Category, Unit Price, Stock)', desc: 'Creates a new sheet tab and populates only what you asked' },
            { title: 'Rename Current Sheet', prompt: 'Rename the active sheet to "Inventory_2026"', desc: 'Updates the active worksheet tab title' },
            { title: 'Duplicate Sheet', prompt: 'Duplicate the active sheet and name it "Backup Copy"', desc: 'Copies current data, formulas, and styling into a new tab' }
        ]
    },
    {
        category: 'Data Creation & Series',
        items: [
            { title: 'Create Pure Table (No Totals)', prompt: 'Create a customer directory table with 6 sample customers (ID, Name, City, Phone, Plan)', desc: 'Builds structured columns/rows without unsolicited formulas' },
            { title: 'Fill Sequential Series', prompt: 'Fill dates for the next 7 days starting below the selected cell', desc: 'Generates sequential numbers, dates, months, or weekdays' }
        ]
    },
    {
        category: 'Formulas & Smart Aggregates',
        items: [
            { title: 'Student Marks + Row Total & Col Max/Min', prompt: 'Create a 6-student marks table with Math, Science, English, a Total column per student, and Max, Min, Average rows per subject excluding Totals', desc: 'Smart range bounds keep Total rows/IDs out of Max/Min/Avg' },
            { title: 'Horizontal Row Total / Avg Only', prompt: 'Add a Total column immediately after the last input data column', desc: 'Places row formulas beside raw metric columns' },
            { title: 'Vertical Subject Max / Min / Avg', prompt: 'Add Max, Min, and Average summary rows below the data excluding any Total row', desc: 'Places column aggregates vertically below raw data' },
            { title: 'Create Pivot Table / Summary', prompt: 'Create a pivot summary in a new sheet grouped by the category column with total, count, and % share', desc: 'Builds an aggregated Pivot Table in a new worksheet with live cross-sheet formulas' }
        ]
    },
    {
        category: 'Formatting, Borders & Layout',
        items: [
            { title: 'Format Currency & Headers', prompt: 'Bold row 1 with dark header fill and white text, and format column D as currency', desc: 'Applies fonts, fills, colors, alignment, or number formats' },
            { title: 'Apply Grid Borders & Auto-Fit', prompt: 'Add all grid borders to the used table range and auto-fit all columns', desc: 'Applies Excel borders cleanly and sizes columns' },
            { title: 'Merge Title Banner', prompt: 'Merge A1:E1 and center align it', desc: 'Merges cells and applies alignment' }
        ]
    },
    {
        category: 'Sort, Filter & Clean Data',
        items: [
            { title: 'Sort Column', prompt: 'Sort the table descending by Price', desc: 'Sorts data rows cleanly while preserving row 1 headers' },
            { title: 'Filter Records', prompt: 'Turn on AutoFilter on row 1', desc: 'Toggles or clears column filter dropdowns' },
            { title: 'Find & Replace / Clean Duplicates', prompt: 'Remove duplicate rows and trim extra whitespace in selected cells', desc: 'Deduplicates rows, trims whitespace, or runs Find & Replace' }
        ]
    },
    {
        category: 'Rows, Columns & Freeze View',
        items: [
            { title: 'Freeze Header Row / Columns', prompt: 'Freeze row 1 and column A', desc: 'Locks sticky headers during scrolling' },
            { title: 'Insert or Delete Rows/Cols', prompt: 'Insert 2 rows above row 4', desc: 'Shifts formulas safely during structural edits' }
        ]
    },
    {
        category: 'Rules, Validation & Charts',
        items: [
            { title: 'Conditional Highlighting', prompt: 'Highlight cells greater than 85 in green fill with dark green text', desc: 'Adds visual threshold rules to range' },
            { title: 'Dropdown Data Validation', prompt: 'Add dropdown validation In Stock, Low Stock, Out of Stock for status column', desc: 'Creates structured dropdown pickers' },
            { title: 'Create 2D / 3D Chart', prompt: 'Create a 3D column chart from A1:D7 with dark slate theme titled Sales Overview', desc: 'Inserts a live 2D or 3D chart on the sheet' }
        ]
    }
];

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
            ['Ctrl/Cmd + K', 'Toggle OfficeIntel AI Assistant'],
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
    const regex = /(?:(?:'([^']+)'|([A-Za-z0-9_]+))!)?(?<![A-Za-z0-9_])(?:(\$?[A-Za-z]+)(\$?[0-9]+)(?::(\$?[A-Za-z]+)(\$?[0-9]+))?|(\$?[A-Za-z]+):(\$?[A-Za-z]+)|(\$?[0-9]+):(\$?[0-9]+))(?!\w|\()/gi;
    const refs = [];
    let match;
    let colorIdx = 0;
    while ((match = regex.exec(cleanFormula)) !== null) {
        const sheetName = match[1] || match[2] || null;
        let startCol = 0;
        let endCol = 0;
        let startRow = 1;
        let endRow = 1;

        if (match[3] && match[4]) {
            const col1Str = match[3].replace(/\$/g, '').toUpperCase();
            const row1Str = match[4].replace(/\$/g, '');
            const col2Str = match[5] ? match[5].replace(/\$/g, '').toUpperCase() : null;
            const row2Str = match[6] ? match[6].replace(/\$/g, '') : null;

            const c1 = letterToCol(col1Str);
            const r1 = parseInt(row1Str, 10);
            const c2 = col2Str ? letterToCol(col2Str) : c1;
            const r2 = row2Str ? parseInt(row2Str, 10) : r1;
            if (isNaN(r1) || isNaN(c1) || r1 < 1 || c1 < 0) continue;
            startCol = Math.min(c1, c2);
            endCol = Math.max(c1, c2);
            startRow = Math.min(r1, r2);
            endRow = Math.max(r1, r2);
        } else if (match[7] && match[8]) {
            const c1 = letterToCol(match[7].replace(/\$/g, '').toUpperCase());
            const c2 = letterToCol(match[8].replace(/\$/g, '').toUpperCase());
            if (isNaN(c1) || isNaN(c2) || c1 < 0 || c2 < 0) continue;
            startCol = Math.min(c1, c2);
            endCol = Math.max(c1, c2);
            startRow = 1;
            endRow = 200;
        } else if (match[9] && match[10]) {
            const r1 = parseInt(match[9].replace(/\$/g, ''), 10);
            const r2 = parseInt(match[10].replace(/\$/g, ''), 10);
            if (isNaN(r1) || isNaN(r2) || r1 < 1 || r2 < 1) continue;
            startCol = 0;
            endCol = 25;
            startRow = Math.min(r1, r2);
            endRow = Math.max(r1, r2);
        } else {
            continue;
        }

        const color = REFERENCE_COLORS[colorIdx % REFERENCE_COLORS.length];
        colorIdx++;

        refs.push({
            raw: match[0],
            sheetName,
            startCol,
            startRow,
            endCol,
            endRow,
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

export function shiftFormulaForStructuralEdit(formula, kind, atIndex, delta, { editedSheetName = null, isCurrentSheet = true } = {}) {
    if (!formula || typeof formula !== 'string' || !formula.startsWith('=') || !delta) return formula;
    const editedNorm = editedSheetName ? String(editedSheetName).trim().toLowerCase() : null;

    // Mask string literals while rewriting cell/range references
    const literals = [];
    const masked = formula.replace(/"(?:[^"\\]|\\.)*"/g, (m) => {
        literals.push(m);
        return `@@STR${literals.length - 1}@@`;
    });

    const shiftIndex = (idx, baseMin) => {
        if (delta > 0) {
            return idx >= atIndex ? idx + delta : idx;
        }
        const delCount = Math.abs(delta);
        const delEnd = atIndex + delCount - 1;
        if (idx >= atIndex && idx <= delEnd) return null; // deleted
        if (idx > delEnd) return Math.max(baseMin, idx - delCount);
        return idx;
    };

    const refRegex = /(?:(?:'([^']+)'|([A-Za-z0-9_]+))!)?(?<![A-Za-z0-9_!])(\$?[A-Za-z]+)(\$?[0-9]+)(?::(\$?[A-Za-z]+)(\$?[0-9]+))?(?!\w|\()/gi;
    const rewritten = masked.replace(refRegex, (full, qSheet, uSheet, c1, r1, c2, r2) => {
        const refSheet = qSheet || uSheet || null;
        if (refSheet) {
            if (editedNorm && refSheet.trim().toLowerCase() !== editedNorm) return full;
        } else if (!isCurrentSheet) {
            return full;
        }

        const sheetPrefix = refSheet ? (qSheet ? `'${qSheet}'!` : `${uSheet}!`) : '';
        const isC1Abs = c1.startsWith('$');
        const isR1Abs = r1.startsWith('$');
        const c1Idx = letterToCol(c1.replace(/\$/g, '').toUpperCase());
        const r1Num = parseInt(r1.replace(/\$/g, ''), 10);

        if (c2 && r2) {
            const isC2Abs = c2.startsWith('$');
            const isR2Abs = r2.startsWith('$');
            const c2Idx = letterToCol(c2.replace(/\$/g, '').toUpperCase());
            const r2Num = parseInt(r2.replace(/\$/g, ''), 10);

            if (delta > 0) {
                const nc1 = kind === 'col' ? shiftIndex(c1Idx, 0) : c1Idx;
                const nc2 = kind === 'col' ? shiftIndex(c2Idx, 0) : c2Idx;
                const nr1 = kind === 'row' ? shiftIndex(r1Num, 1) : r1Num;
                const nr2 = kind === 'row' ? shiftIndex(r2Num, 1) : r2Num;
                return `${sheetPrefix}${isC1Abs ? '$' : ''}${colToLetter(nc1)}${isR1Abs ? '$' : ''}${nr1}:${isC2Abs ? '$' : ''}${colToLetter(nc2)}${isR2Abs ? '$' : ''}${nr2}`;
            }

            const delCount = Math.abs(delta);
            const delEnd = atIndex + delCount - 1;
            if (kind === 'row') {
                const low = Math.min(r1Num, r2Num);
                const high = Math.max(r1Num, r2Num);
                if (low >= atIndex && high <= delEnd) return '#REF!';
                const nextLow = low > delEnd ? low - delCount : low >= atIndex ? atIndex : low;
                const nextHigh = high > delEnd ? high - delCount : high >= atIndex ? atIndex - 1 : high;
                const outR1 = r1Num <= r2Num ? nextLow : nextHigh;
                const outR2 = r1Num <= r2Num ? nextHigh : nextLow;
                return `${sheetPrefix}${c1}${isR1Abs ? '$' : ''}${Math.max(1, outR1)}:${c2}${isR2Abs ? '$' : ''}${Math.max(1, outR2)}`;
            } else {
                const low = Math.min(c1Idx, c2Idx);
                const high = Math.max(c1Idx, c2Idx);
                if (low >= atIndex && high <= delEnd) return '#REF!';
                const nextLow = low > delEnd ? low - delCount : low >= atIndex ? atIndex : low;
                const nextHigh = high > delEnd ? high - delCount : high >= atIndex ? atIndex - 1 : high;
                const outC1 = c1Idx <= c2Idx ? nextLow : nextHigh;
                const outC2 = c1Idx <= c2Idx ? nextHigh : nextLow;
                return `${sheetPrefix}${isC1Abs ? '$' : ''}${colToLetter(Math.max(0, outC1))}${r1}:${isC2Abs ? '$' : ''}${colToLetter(Math.max(0, outC2))}${r2}`;
            }
        }

        if (kind === 'row') {
            const nextR = shiftIndex(r1Num, 1);
            if (nextR === null) return '#REF!';
            return `${sheetPrefix}${c1}${isR1Abs ? '$' : ''}${nextR}`;
        }
        const nextC = shiftIndex(c1Idx, 0);
        if (nextC === null) return '#REF!';
        return `${sheetPrefix}${isC1Abs ? '$' : ''}${colToLetter(nextC)}${r1}`;
    });

    return rewritten.replace(/@@STR(\d+)@@/g, (_, idx) => literals[Number(idx)] ?? '');
}

/**
 * Resolves any coordinate (including an `isMergedChild` cell) to its merge parent anchor coord.
 */
export function resolveMergeAnchor(cellsMap = {}, coord) {
    const p = parseCellCoord(coord);
    if (!p) return coord;
    const upper = `${colToLetter(p.col)}${p.row}`;
    if (!cellsMap?.[upper]?.isMergedChild) return upper;
    for (const [k, cell] of Object.entries(cellsMap)) {
        if (!cell || (!cell.rowSpan && !cell.colSpan)) continue;
        const ap = parseCellCoord(k);
        if (!ap) continue;
        const rSpan = Math.max(1, Number(cell.rowSpan) || 1);
        const cSpan = Math.max(1, Number(cell.colSpan) || 1);
        if (p.row >= ap.row && p.row < ap.row + rSpan && p.col >= ap.col && p.col < ap.col + cSpan) {
            return `${colToLetter(ap.col)}${ap.row}`;
        }
    }
    return upper;
}

function applyStructuralAxisEdit(sheets, sheetIdx, { kind, mode, atIndex, count = 1, colFilters = {} }) {
    const qty = Math.max(1, Math.floor(Number(count) || 1));
    const delta = mode === 'delete' ? -qty : qty;
    const nextSheets = cloneSheetsShallow(sheets);
    const cur = nextSheets[sheetIdx];
    if (!cur) return { sheets: nextSheets, colFilters };

    const editedName = cur.name || 'Sheet1';
    const isRow = kind === 'row';
    const delEnd = atIndex + qty - 1;

    // 1. Shift formulas on all OTHER sheets referencing the edited sheet
    nextSheets.forEach((sh, idx) => {
        if (idx === sheetIdx || !sh?.cells) return;
        const updated = {};
        Object.entries(sh.cells).forEach(([k, cell]) => {
            if (cell?.formula) {
                updated[k] = {
                    ...cell,
                    formula: shiftFormulaForStructuralEdit(cell.formula, kind, atIndex, delta, {
                        editedSheetName: editedName,
                        isCurrentSheet: false
                    })
                };
            } else {
                updated[k] = cell;
            }
        });
        sh.cells = updated;
    });

    // 2. Shift cells & preserve/adjust merge anchors on active sheet
    const newCells = {};
    const oldCells = cur.cells || {};
    const survivingMerges = [];

    // Record existing merged regions before remapping
    Object.entries(oldCells).forEach(([k, cell]) => {
        if (!cell) return;
        const rSpan = Math.max(1, Number(cell.rowSpan) || 1);
        const cSpan = Math.max(1, Number(cell.colSpan) || 1);
        if (rSpan > 1 || cSpan > 1) {
            const ap = parseCellCoord(k);
            if (ap) survivingMerges.push({ col: ap.col, row: ap.row, colSpan: cSpan, rowSpan: rSpan, anchorCell: cell });
        }
    });

    Object.entries(oldCells).forEach(([k, cell]) => {
        const cp = parseCellCoord(k);
        if (!cp || !cell) return;
        const axisVal = isRow ? cp.row : cp.col;
        if (mode === 'delete' && axisVal >= atIndex && axisVal <= delEnd) {
            return;
        }
        const shiftedAxis = mode === 'insert'
            ? (axisVal >= atIndex ? axisVal + qty : axisVal)
            : (axisVal > delEnd ? axisVal - qty : axisVal);
        const destCoord = isRow
            ? `${colToLetter(cp.col)}${shiftedAxis}`
            : `${colToLetter(shiftedAxis)}${cp.row}`;

        const nextCell = { ...cell };
        delete nextCell.colSpan;
        delete nextCell.rowSpan;
        delete nextCell.isMergedChild;
        if (nextCell.formula) {
            nextCell.formula = shiftFormulaForStructuralEdit(nextCell.formula, kind, atIndex, delta, {
                editedSheetName: editedName,
                isCurrentSheet: true
            });
        }
        newCells[destCoord] = nextCell;
    });

    // Re-apply adjusted merged blocks safely (expanding across inserts / shrinking across deletes)
    survivingMerges.forEach((m) => {
        const startA = isRow ? m.row : m.col;
        const spanA = isRow ? m.rowSpan : m.colSpan;
        const endA = startA + spanA - 1;

        let newStartA = startA;
        let newSpanA = spanA;
        if (mode === 'insert') {
            if (startA >= atIndex) {
                newStartA = startA + qty;
            } else if (endA >= atIndex) {
                newSpanA = spanA + qty;
            }
        } else {
            // Delete [atIndex .. delEnd]
            const overlapStart = Math.max(startA, atIndex);
            const overlapEnd = Math.min(endA, delEnd);
            const overlap = overlapStart <= overlapEnd ? overlapEnd - overlapStart + 1 : 0;
            newSpanA = spanA - overlap;
            if (newSpanA <= 0) return;
            newStartA = startA > delEnd ? startA - qty : Math.min(startA, atIndex);
        }

        const anchorR = isRow ? newStartA : m.row;
        const anchorC = isRow ? m.col : newStartA;
        const finalRSpan = isRow ? newSpanA : m.rowSpan;
        const finalCSpan = isRow ? m.colSpan : newSpanA;
        const anchorKey = `${colToLetter(anchorC)}${anchorR}`;

        const basePayload = newCells[anchorKey] || (() => {
            const cloned = { ...m.anchorCell };
            delete cloned.colSpan;
            delete cloned.rowSpan;
            delete cloned.isMergedChild;
            return cloned;
        })();

        if (finalRSpan > 1 || finalCSpan > 1) {
            newCells[anchorKey] = { ...basePayload, rowSpan: finalRSpan, colSpan: finalCSpan };
            for (let r = anchorR; r < anchorR + finalRSpan; r++) {
                for (let c = anchorC; c < anchorC + finalCSpan; c++) {
                    if (r === anchorR && c === anchorC) continue;
                    const ck = `${colToLetter(c)}${r}`;
                    newCells[ck] = { ...(newCells[ck] || {}), isMergedChild: true };
                }
            }
        } else {
            newCells[anchorKey] = basePayload;
        }
    });
    cur.cells = newCells;

    // 3. Shift rowHeights or colWidths
    if (isRow) {
        const nextHeights = {};
        Object.entries(cur.rowHeights || {}).forEach(([rKey, hVal]) => {
            const r = Number(rKey);
            if (!Number.isFinite(r)) return;
            if (mode === 'delete' && r >= atIndex && r <= delEnd) return;
            const nr = mode === 'insert' ? (r >= atIndex ? r + qty : r) : (r > delEnd ? r - qty : r);
            nextHeights[nr] = hVal;
        });
        cur.rowHeights = nextHeights;
    } else {
        const nextWidths = {};
        Object.entries(cur.colWidths || {}).forEach(([cKey, wVal]) => {
            const c = letterToCol(cKey);
            if (mode === 'delete' && c >= atIndex && c <= delEnd) return;
            const nc = mode === 'insert' ? (c >= atIndex ? c + qty : c) : (c > delEnd ? c - qty : c);
            nextWidths[colToLetter(nc)] = wVal;
        });
        cur.colWidths = nextWidths;
    }

    // 4. Shift validation rules
    const nextValidation = {};
    Object.entries(cur.validation || {}).forEach(([k, rule]) => {
        const vp = parseCellCoord(k);
        if (!vp) return;
        const axisVal = isRow ? vp.row : vp.col;
        if (mode === 'delete' && axisVal >= atIndex && axisVal <= delEnd) return;
        const shiftedAxis = mode === 'insert'
            ? (axisVal >= atIndex ? axisVal + qty : axisVal)
            : (axisVal > delEnd ? axisVal - qty : axisVal);
        const dk = isRow ? `${colToLetter(vp.col)}${shiftedAxis}` : `${colToLetter(shiftedAxis)}${vp.row}`;
        nextValidation[dk] = rule;
    });
    cur.validation = nextValidation;

    // 5. Shift hiddenRows / hiddenCols & freeze boundaries
    if (isRow) {
        cur.hiddenRows = normalizeHiddenIndices(cur.hiddenRows)
            .filter((r) => !(mode === 'delete' && r >= atIndex && r <= delEnd))
            .map((r) => (mode === 'insert' ? (r >= atIndex ? r + qty : r) : (r > delEnd ? r - qty : r)));
        const curFreezeR = Number(cur.freezeRows || 0);
        if (curFreezeR > 0) {
            if (mode === 'insert' && curFreezeR >= atIndex) cur.freezeRows = curFreezeR + qty;
            else if (mode === 'delete') {
                const deletedFrozen = Math.max(0, Math.min(curFreezeR, delEnd) - atIndex + 1);
                cur.freezeRows = Math.max(0, curFreezeR - deletedFrozen);
            }
        }
        return { sheets: nextSheets, colFilters, freezeRows: cur.freezeRows };
    }

    cur.hiddenCols = normalizeHiddenIndices(cur.hiddenCols)
        .filter((c) => !(mode === 'delete' && c >= atIndex && c <= delEnd))
        .map((c) => (mode === 'insert' ? (c >= atIndex ? c + qty : c) : (c > delEnd ? c - qty : c)));
    const curFreezeC = Number(cur.freezeCols || 0);
    if (curFreezeC > 0) {
        if (mode === 'insert' && curFreezeC >= atIndex + 1) cur.freezeCols = curFreezeC + qty;
        else if (mode === 'delete') {
            const deletedFrozen = Math.max(0, Math.min(curFreezeC - 1, delEnd) - atIndex + 1);
            cur.freezeCols = Math.max(0, curFreezeC - deletedFrozen);
        }
    }

    const nextFilters = {};
    Object.entries(colFilters || {}).forEach(([cStr, vals]) => {
        const c = Number(cStr);
        if (!Number.isFinite(c)) return;
        if (mode === 'delete' && c >= atIndex && c <= delEnd) return;
        const nc = mode === 'insert' ? (c >= atIndex ? c + qty : c) : (c > delEnd ? c - qty : c);
        nextFilters[nc] = vals;
    });

    return { sheets: nextSheets, colFilters: nextFilters, freezeCols: cur.freezeCols };
}

export function applyStructuralRowEdit(sheets, sheetIdx, { mode = 'insert', atRow = 1, count = 1, colFilters = {} } = {}) {
    return applyStructuralAxisEdit(sheets, sheetIdx, { kind: 'row', mode, atIndex: atRow, count, colFilters });
}

export function applyStructuralColEdit(sheets, sheetIdx, { mode = 'insert', atCol = 0, count = 1, colFilters = {} } = {}) {
    return applyStructuralAxisEdit(sheets, sheetIdx, { kind: 'col', mode, atIndex: atCol, count, colFilters });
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
        charts: Array.isArray(sh.charts) ? sh.charts.map(ch => ({ ...ch })) : [],
        pageBreaks: sh.pageBreaks ? {
            rows: Array.isArray(sh.pageBreaks.rows) ? [...sh.pageBreaks.rows] : [],
            cols: Array.isArray(sh.pageBreaks.cols) ? [...sh.pageBreaks.cols] : []
        } : undefined,
        headerFooter: sh.headerFooter ? normalizeHeaderFooterConfig(sh.headerFooter, sh.name || '') : undefined
    }));
}

export function cycleFormulaAbsoluteRef(formulaStr = '', caretPos = null) {
    if (!formulaStr || !formulaStr.startsWith('=')) {
        return caretPos !== null ? { formula: formulaStr, caretPos: caretPos || 0 } : formulaStr;
    }
    const regex = /(?<![A-Za-z0-9_!])(\$?[A-Za-z]+)(\$?[0-9]+)(?!\w|\()/gi;
    const matches = [];
    let m;
    while ((m = regex.exec(formulaStr)) !== null) {
        matches.push({
            start: m.index,
            end: m.index + m[0].length,
            colPart: m[1],
            rowPart: m[2]
        });
    }
    if (matches.length === 0) {
        return caretPos !== null ? { formula: formulaStr, caretPos } : formulaStr;
    }

    let picked = matches[matches.length - 1];
    if (typeof caretPos === 'number') {
        const atCaret = matches.find((tok) => caretPos >= tok.start && caretPos <= tok.end)
            || [...matches].reverse().find((tok) => tok.end <= caretPos);
        if (atCaret) picked = atCaret;
    }

    const hasCol = picked.colPart.startsWith('$');
    const hasRow = picked.rowPart.startsWith('$');
    const cleanCol = picked.colPart.replace(/\$/g, '').toUpperCase();
    const cleanRow = picked.rowPart.replace(/\$/g, '');
    let replacement = `${cleanCol}${cleanRow}`;
    if (!hasCol && !hasRow) replacement = `$${cleanCol}$${cleanRow}`;
    else if (hasCol && hasRow) replacement = `${cleanCol}$${cleanRow}`;
    else if (!hasCol && hasRow) replacement = `$${cleanCol}${cleanRow}`;

    const nextFormula = `${formulaStr.slice(0, picked.start)}${replacement}${formulaStr.slice(picked.end)}`;
    const nextCaret = picked.start + replacement.length;
    return caretPos !== null ? { formula: nextFormula, caretPos: nextCaret } : nextFormula;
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

export function formatIndianCurrency(num, currencyCode, decimals = undefined) {
    if (isNaN(num) || num === '' || num === null) return num;
    const opts = {};
    if (currencyCode) opts.currency = currencyCode;
    if (typeof decimals === 'number') opts.decimals = decimals;
    return formatCurrencyLocale(Number(num), opts);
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
    const fmt = String(cellData.numFormat || cellData.formatType || '').toLowerCase();

    if (fmt === 'text' || cellData.textPrefixQuote) {
        return val !== undefined && val !== null ? String(val) : '';
    }
    if (fmt === 'currency_inr' || fmt === 'inr' || fmt === 'currency') {
        return val === '' || val === undefined || val === null ? '' : formatIndianCurrency(val, cellData.currency || 'INR', cellData.decimals);
    }
    if (fmt === 'currency_usd') {
        return val === '' || val === undefined || val === null ? '' : formatIndianCurrency(val, 'USD', cellData.decimals);
    }
    if (fmt === 'currency_eur') {
        return val === '' || val === undefined || val === null ? '' : formatIndianCurrency(val, 'EUR', cellData.decimals);
    }
    if (fmt === 'lakhs') {
        return val === '' || val === undefined || val === null ? '' : formatLakhsCrores(val);
    }
    if (fmt === 'percent') {
        if (val === '' || val === undefined || val === null) return '';
        const n = Number(val);
        const dec = typeof cellData.decimals === 'number' ? cellData.decimals : 1;
        return !isNaN(n) ? `${(n * 100).toFixed(dec)}%` : String(val);
    }
    if (fmt === 'number') {
        if (val === '' || val === undefined || val === null) return '';
        const n = Number(val);
        const dec = typeof cellData.decimals === 'number' ? cellData.decimals : 2;
        const loc = getActiveLocaleState().numberSystem || getActiveLocaleState().locale || 'en-IN';
        return !isNaN(n) ? n.toLocaleString(loc, { minimumFractionDigits: dec, maximumFractionDigits: dec }) : String(val);
    }
    if (fmt === 'scientific') {
        if (val === '' || val === undefined || val === null) return '';
        const n = Number(val);
        return !isNaN(n) ? n.toExponential(typeof cellData.decimals === 'number' ? cellData.decimals : 2) : String(val);
    }
    if (fmt === 'date') {
        if (val === '' || val === undefined || val === null) return '';
        const d = new Date(val);
        if (!isNaN(d.getTime())) {
            const loc = getActiveLocaleState().locale || 'en-IN';
            return d.toLocaleDateString(loc);
        }
        return String(val);
    }
    if (fmt === 'time') {
        if (val === '' || val === undefined || val === null) return '';
        return String(val);
    }
    if (typeof cellData.decimals === 'number' && val !== '' && val !== undefined && val !== null && !isNaN(Number(val))) {
        return Number(val).toFixed(cellData.decimals);
    }
    if (cellData.displayVal !== undefined && fmt !== 'raw') {
        return cellData.displayVal;
    }
    return val !== undefined && val !== null ? String(val) : '';
}

/**
 * Parses typed user input into Excel/Sheets-accurate cell value & metadata
 * (supports `'0012` leading-apostrophe text escape, `12.5%` percentage parsing,
 * comma-grouped numbers like `1,250.50`, and preserved Text-formatted cells).
 */
export function parseTypedCellInput(rawInput, existingCell = null) {
    const rawStr = String(rawInput ?? '');
    if (rawStr === '') return { cleared: true };
    if (rawStr.startsWith('=')) return { formula: rawStr };

    if (rawStr.startsWith("'")) {
        return {
            val: rawStr.slice(1),
            numFormat: 'text',
            textPrefixQuote: true
        };
    }

    const curFmt = String(existingCell?.numFormat || existingCell?.formatType || '').toLowerCase();
    if (curFmt === 'text') {
        return {
            val: rawStr,
            numFormat: 'text',
            textPrefixQuote: false
        };
    }

    const trimmed = rawStr.trim();
    const pctMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*%$/);
    if (pctMatch) {
        const numericPct = parseFloat(pctMatch[1]) / 100;
        const decParts = pctMatch[1].split('.')[1];
        const dec = decParts ? Math.min(4, decParts.length) : 1;
        return {
            val: numericPct,
            numFormat: curFmt && curFmt !== 'general' ? curFmt : 'percent',
            decimals: dec,
            textPrefixQuote: false
        };
    }

    const groupedMatch = trimmed.match(/^(-?\d{1,3}(?:,\d{2,3})+(?:\.\d+)?)$/);
    if (groupedMatch) {
        const cleanNum = Number(trimmed.replace(/,/g, ''));
        if (!Number.isNaN(cleanNum) && Number.isFinite(cleanNum)) {
            return {
                val: cleanNum,
                ...(curFmt && curFmt !== 'general' ? {} : { numFormat: 'number' }),
                textPrefixQuote: false
            };
        }
    }

    // Standard finite number (avoid stripping meaningful leading zeros on multi-digit integers only if formatted as text)
    if (trimmed !== '' && !isNaN(Number(trimmed)) && Number.isFinite(Number(trimmed))) {
        return {
            val: Number(trimmed),
            textPrefixQuote: false
        };
    }

    return { val: rawStr, textPrefixQuote: false };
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

function xlsxEdgeToCss(edgeObj) {
    if (!edgeObj || typeof edgeObj !== 'object') return null;
    const style = edgeObj.style || 'thin';
    const color = xlsxColorToHex(edgeObj.color) || '#334155';
    const map = {
        thin: `1px solid ${color}`,
        hair: `1px dotted ${color}`,
        dotted: `1px dotted ${color}`,
        dashed: `1px dashed ${color}`,
        medium: `2px solid ${color}`,
        thick: `3px solid ${color}`,
        double: `3px double ${color}`
    };
    return map[style] || `1px solid ${color}`;
}

function cssBorderToXlsxEdge(cssStr) {
    if (!cssStr || typeof cssStr !== 'string') return undefined;
    const parts = cssStr.trim().split(/\s+/);
    const widthPx = parseFloat(parts[0]) || 1;
    const lineType = parts[1] || 'solid';
    const colorHex = (parts[2] || '#334155').replace(/^#/, '').toUpperCase();
    let style = 'thin';
    if (lineType === 'double') style = 'double';
    else if (lineType === 'dashed') style = 'dashed';
    else if (lineType === 'dotted') style = 'dotted';
    else if (widthPx >= 3) style = 'thick';
    else if (widthPx >= 2) style = 'medium';
    return { style, color: { rgb: colorHex.length === 6 ? colorHex : '334155' } };
}

function detectXlsxNumFormat(zStr) {
    if (!zStr || typeof zStr !== 'string' || zStr === 'General') return undefined;
    if (zStr === '@') return 'text';
    if (zStr.includes('%')) return 'percent';
    if (zStr.includes('₹') || zStr.includes('INR')) return 'currency_inr';
    if (zStr.includes('$') || zStr.includes('USD')) return 'currency_usd';
    if (zStr.includes('€') || zStr.includes('EUR')) return 'currency_eur';
    if (/[ymdh]/i.test(zStr) && !/#|0/.test(zStr)) return 'date';
    if (/E\+/i.test(zStr)) return 'scientific';
    if (/#,##0|0\.0+/.test(zStr)) return 'number';
    return undefined;
}

/**
 * Full-fidelity local spreadsheet parser (.xlsx, .xls, .csv, .tsv) preserving
 * formulas, merges, column widths, row heights, borders, freeze panes, colors, and formatting.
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
            const nf = detectXlsxNumFormat(c.z);
            if (nf) entry.numFormat = nf;
            if (style.border && typeof style.border === 'object') {
                const borders = {};
                const top = xlsxEdgeToCss(style.border.top);
                const right = xlsxEdgeToCss(style.border.right);
                const bottom = xlsxEdgeToCss(style.border.bottom);
                const left = xlsxEdgeToCss(style.border.left);
                if (top) borders.top = top;
                if (right) borders.right = right;
                if (bottom) borders.bottom = bottom;
                if (left) borders.left = left;
                if (Object.keys(borders).length > 0) entry.borders = borders;
            }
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

        const frozenView = Array.isArray(worksheet['!views'])
            ? worksheet['!views'].find((v) => v?.state === 'frozen')
            : null;
        const freezeCols = Number(frozenView?.xSplit || 0);
        const freezeRows = Number(frozenView?.ySplit || 0);

        return {
            name: sheetName,
            colWidths,
            rowHeights,
            freezeRows,
            freezeCols,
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
        freezeRows: evaluatedSheets[0]?.freezeRows || 0,
        freezeCols: evaluatedSheets[0]?.freezeCols || 0,
        rowCount: maxNeededRows,
        colCount: maxNeededCols
    };
}

/**
 * Exports all LabSheet worksheets to a styled `.xlsx` workbook preserving formulas,
 * number formats, borders, colors, merges, column widths, row heights, and freeze panes.
 */
export function buildXlsxWorkbookFromSheets(sheets = [], fallbackFreezeRows = 0, fallbackFreezeCols = 0) {
    const wb = xlsx.utils.book_new();
    const numFmtMap = {
        text: '@',
        number: '#,##0.00',
        currency_inr: '₹#,##0.00',
        inr: '₹#,##0.00',
        currency_usd: '$#,##0.00',
        currency_eur: '€#,##0.00',
        percent: '0.0%',
        scientific: '0.00E+00',
        date: 'yyyy-mm-dd'
    };

    sheets.forEach((sh) => {
        const ws = {};
        let maxR = 0;
        let maxC = 0;
        const merges = [];

        Object.entries(sh.cells || {}).forEach(([k, cell]) => {
            if (!cell || cell.isMergedChild) return;
            const p = parseCellCoord(k);
            if (!p) return;
            const r0 = p.row - 1;
            const c0 = p.col;
            maxR = Math.max(maxR, r0);
            maxC = Math.max(maxC, c0);

            if ((Number(cell.colSpan) || 1) > 1 || (Number(cell.rowSpan) || 1) > 1) {
                const endR = r0 + Math.max(1, Number(cell.rowSpan) || 1) - 1;
                const endC = c0 + Math.max(1, Number(cell.colSpan) || 1) - 1;
                merges.push({ s: { r: r0, c: c0 }, e: { r: endR, c: endC } });
                maxR = Math.max(maxR, endR);
                maxC = Math.max(maxC, endC);
            }

            const rawVal = cell.val ?? '';
            const isBool = typeof rawVal === 'boolean' || cell.type === 'checkbox';
            const isNum = !isBool && typeof rawVal === 'number' && !Number.isNaN(rawVal);
            const cellObj = {
                v: isBool ? Boolean(rawVal) : (isNum ? rawVal : String(rawVal)),
                t: isBool ? 'b' : (isNum ? 'n' : 's')
            };
            if (cell.formula && String(cell.formula).startsWith('=')) {
                cellObj.f = String(cell.formula).slice(1);
            }
            const fmtKey = String(cell.numFormat || cell.formatType || '').toLowerCase();
            if (numFmtMap[fmtKey]) {
                cellObj.z = numFmtMap[fmtKey];
            }

            const fontStyle = {};
            if (cell.bold) fontStyle.bold = true;
            if (cell.italic) fontStyle.italic = true;
            if (cell.underline) fontStyle.underline = true;
            if (cell.strike) fontStyle.strike = true;
            if (cell.fontSize) fontStyle.sz = Number(cell.fontSize) || 11;
            if (cell.color) fontStyle.color = { rgb: String(cell.color).replace(/^#/, '').toUpperCase() };

            const sObj = {};
            if (Object.keys(fontStyle).length > 0) sObj.font = fontStyle;
            if (cell.bg) {
                sObj.fill = { patternType: 'solid', fgColor: { rgb: String(cell.bg).replace(/^#/, '').toUpperCase() } };
            }
            if (cell.align || cell.vAlign || cell.wrap === 'wrap') {
                sObj.alignment = {
                    ...(cell.align ? { horizontal: cell.align } : {}),
                    ...(cell.vAlign ? { vertical: cell.vAlign === 'middle' ? 'center' : cell.vAlign } : {}),
                    ...(cell.wrap === 'wrap' ? { wrapText: true } : {})
                };
            }
            if (cell.borders && typeof cell.borders === 'object') {
                const borderObj = {};
                if (cell.borders.top) borderObj.top = cssBorderToXlsxEdge(cell.borders.top);
                if (cell.borders.right) borderObj.right = cssBorderToXlsxEdge(cell.borders.right);
                if (cell.borders.bottom) borderObj.bottom = cssBorderToXlsxEdge(cell.borders.bottom);
                if (cell.borders.left) borderObj.left = cssBorderToXlsxEdge(cell.borders.left);
                if (Object.keys(borderObj).length > 0) sObj.border = borderObj;
            }
            if (Object.keys(sObj).length > 0) cellObj.s = sObj;

            ws[xlsx.utils.encode_cell({ r: r0, c: c0 })] = cellObj;
        });

        ws['!ref'] = xlsx.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, maxR), c: Math.max(0, maxC) } });
        if (merges.length > 0) ws['!merges'] = merges;

        if (sh.colWidths && Object.keys(sh.colWidths).length > 0) {
            const cols = [];
            for (let c = 0; c <= maxC; c++) {
                const px = Number(sh.colWidths[colToLetter(c)]);
                cols.push(px ? { wpx: px, wch: Math.round(px / 7.8) } : {});
            }
            ws['!cols'] = cols;
        }
        if (sh.rowHeights && Object.keys(sh.rowHeights).length > 0) {
            const rows = [];
            for (let r = 0; r <= maxR; r++) {
                const px = Number(sh.rowHeights[r + 1]);
                rows.push(px ? { hpx: px } : {});
            }
            ws['!rows'] = rows;
        }
        const fr = Number(sh.freezeRows ?? fallbackFreezeRows ?? 0);
        const fc = Number(sh.freezeCols ?? fallbackFreezeCols ?? 0);
        if (fr > 0 || fc > 0) {
            ws['!views'] = [{ state: 'frozen', xSplit: fc, ySplit: fr, topLeftCell: `${colToLetter(fc)}${fr + 1}` }];
        }

        xlsx.utils.book_append_sheet(wb, ws, (sh.name || 'Sheet').slice(0, 31));
    });
    return wb;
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
        isPristineStarter: Boolean(overrides.isPristineStarter),
        autoSaveEnabled: overrides.autoSaveEnabled !== undefined ? Boolean(overrides.autoSaveEnabled) : Boolean(overrides.docId)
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
 * Inspects whether the active cursor sits immediately after (or inside) a cell/range reference
 * token (including whole-col/row ranges and sheet-qualified refs) so Shift+Click or Shift+Arrow
 * can expand an anchor into a contiguous range cleanly.
 */
export function getFormulaPointTokenAtCursor(formulaText = '', cursorPos = null, activeSpan = null) {
    const raw = String(formulaText || '');
    if (!raw.startsWith('=')) return null;
    const pos = typeof cursorPos === 'number' && cursorPos >= 0 ? Math.min(cursorPos, raw.length) : raw.length;
    const tokenPattern = /^((?:'[^']+'!|[A-Za-z0-9_]+!)?(?:\$?[A-Za-z]+\$?[0-9]+(?::\$?[A-Za-z]+\$?[0-9]+)?|\$?[A-Za-z]+:\$?[A-Za-z]+|\$?[0-9]+:\$?[0-9]+))$/;

    const extractEndpoints = (tokText) => {
        const clean = tokText.includes('!') ? tokText.split('!').pop() : tokText;
        const sheetName = tokText.includes('!') ? tokText.slice(0, tokText.indexOf('!')).replace(/^'|'$/g, '') : null;
        if (clean.includes(':')) {
            const [s, e] = clean.split(':');
            return { sheetName, startToken: s.replace(/\$/g, '').toUpperCase(), endToken: e.replace(/\$/g, '').toUpperCase() };
        }
        const single = clean.replace(/\$/g, '').toUpperCase();
        return { sheetName, startToken: single, endToken: single };
    };

    if (activeSpan && typeof activeSpan.start === 'number' && typeof activeSpan.end === 'number') {
        if (pos >= activeSpan.start && pos <= activeSpan.end) {
            const slice = raw.slice(activeSpan.start, activeSpan.end);
            if (tokenPattern.test(slice)) {
                return {
                    start: activeSpan.start,
                    end: activeSpan.end,
                    text: slice,
                    ...extractEndpoints(slice)
                };
            }
        }
    }

    const before = raw.slice(0, pos);
    const quoteCount = (before.match(/"/g) || []).length;
    if (quoteCount % 2 !== 0) return null;

    const trailingRegex = /(?<![A-Za-z0-9_])((?:'[^']+'!|[A-Za-z0-9_]+!)?(?:\$?[A-Za-z]+\$?[0-9]+(?::\$?[A-Za-z]+\$?[0-9]+)?|\$?[A-Za-z]+:\$?[A-Za-z]+|\$?[0-9]+:\$?[0-9]+))$/;
    const m = before.match(trailingRegex);
    if (!m) return null;
    const tokText = m[1];
    const start = before.length - tokText.length;
    return {
        start,
        end: before.length,
        text: tokText,
        ...extractEndpoints(tokText)
    };
}

/**
 * Inserts or updates a pointed cell/range token in a formula at cursorPos (or replaceSpan).
 * Supports `appendComma: true` for Ctrl/Cmd+Click multi-argument selection.
 */
export function upsertFormulaRefAtCursor(formulaText = '=', cursorPos = null, refText = 'A1', replaceSpan = null, { appendComma = false } = {}) {
    const raw = String(formulaText || '=').startsWith('=') ? String(formulaText || '=') : `=${formulaText}`;
    const pos = typeof cursorPos === 'number' && cursorPos >= 0 ? Math.min(cursorPos, raw.length) : raw.length;

    if (appendComma) {
        const before = raw.slice(0, pos);
        const after = raw.slice(pos);
        const needsComma = before.length > 0 && !/(?:[(,=+\-*\/^&<>;:]\s*)$/.test(before);
        const prefix = needsComma ? `${before},` : before;
        const nextFormula = `${prefix}${refText}${after}`;
        return {
            nextFormula,
            nextCaretPos: prefix.length + refText.length,
            tokenSpan: { start: prefix.length, end: prefix.length + refText.length }
        };
    }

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

    const before = raw.slice(0, pos);
    const after = raw.slice(pos);

    // Check if right before caret is already a trailing cell/range reference
    const existingTok = getFormulaPointTokenAtCursor(raw, pos, null);
    if (existingTok && !isExpectingFormulaRef(before, before.length)) {
        const nextFormula = `${raw.slice(0, existingTok.start)}${refText}${raw.slice(existingTok.end)}`;
        return {
            nextFormula,
            nextCaretPos: existingTok.start + refText.length,
            tokenSpan: { start: existingTok.start, end: existingTok.start + refText.length }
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
    const thickStroke = `2px solid ${color}`;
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
            } else if (preset === 'inner') {
                if (r > minR) nextBorders.top = stroke;
                if (r < maxR) nextBorders.bottom = stroke;
                if (c > minC) nextBorders.left = stroke;
                if (c < maxC) nextBorders.right = stroke;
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

    // When clearing borders, also clear touching outer edges on immediate neighbors so shared lines vanish cleanly
    if (preset === 'none' || preset === 'clear') {
        const clearNeighborEdge = (coord, edgeKey) => {
            const nb = cellsMap[coord];
            if (!nb) return;
            const hasLegacy = nb.borderAll || nb.borderOuter || (edgeKey === 'bottom' && (nb.borderBottom || nb.borderThickBottom));
            if (nb.borders?.[edgeKey] || hasLegacy) {
                const nextBorders = { ...(nb.borders || {}) };
                delete nextBorders[edgeKey];
                patch[coord] = {
                    ...nb,
                    borders: nextBorders,
                    borderAll: false,
                    borderOuter: false,
                    borderBottom: false,
                    borderThickBottom: false
                };
            }
        };
        if (minR > 1) {
            for (let c = minC; c <= maxC; c++) clearNeighborEdge(`${colToLetter(c)}${minR - 1}`, 'bottom');
        }
        for (let c = minC; c <= maxC; c++) clearNeighborEdge(`${colToLetter(c)}${maxR + 1}`, 'top');
        if (minC > 0) {
            for (let r = minR; r <= maxR; r++) clearNeighborEdge(`${colToLetter(minC - 1)}${r}`, 'right');
        }
        for (let r = minR; r <= maxR; r++) clearNeighborEdge(`${colToLetter(maxC + 1)}${r}`, 'left');
    }

    return patch;
}

const SUMMARY_LABEL_RE = /^(?:total|grand\s*total|all\s*students?(?:\s*total)?|sum|overall|sub\s*total|subtotal|avg|average|mean|median|mode|max|maximum|highest|top(?:\s*score)?|min|minimum|lowest|bottom|count|summary|std\s*dev|stdev|percentage|pct|%|grade|rank|result|status|remarks?)(?:\b|$)/i;
const ID_HEADER_RE = /^(?:s\.?\s*no\.?|sr\.?\s*no\.?|serial(?:\s*no\.?)?|roll\s*(?:no\.?|num|number)?|id|emp(?:loyee)?\s*id|student\s*id|reg(?:istration)?\s*(?:no\.?|number)?|admission\s*(?:no\.?|number)?|code|year|#)$/i;
const VERTICAL_AGG_RE = /^=\s*(?:SUM|AVERAGE|MEAN|MEDIAN|MODE(?:\.SNGL)?|MIN|MAX|COUNT|COUNTA|STDEV(?:\.[SP])?|VAR(?:\.[SP])?)\s*\(/i;
const HORIZONTAL_AGG_RE = /^=\s*(?:SUM|AVERAGE|MEAN|MIN|MAX|MEDIAN|MODE|STDEV(?:\.[SP])?|IF|IFS|ROUND)\s*\(/i;

function isVerticalFormulaRange(formulaStr, rowNum, colIdx) {
    if (!formulaStr || typeof formulaStr !== 'string' || !formulaStr.startsWith('=')) return false;
    const refs = extractFormulaReferences(formulaStr);
    if (refs.length === 0) return false;
    return refs.some((ref) => ref.startCol === colIdx && ref.endCol === colIdx && ref.endRow < rowNum);
}

function isHorizontalFormulaRange(formulaStr, rowNum, colIdx) {
    if (!formulaStr || typeof formulaStr !== 'string' || !formulaStr.startsWith('=')) return false;
    const refs = extractFormulaReferences(formulaStr);
    if (refs.length === 0) return false;
    return refs.some((ref) => ref.startRow === rowNum && ref.endRow === rowNum && ref.endCol < colIdx);
}

/**
 * Semantically analyzes populated worksheet cells to separate raw input data bounds
 * from identifier columns and existing summary/total rows or columns.
 */
export function analyzeSheetStructure(cells = {}, activeCell = 'A1', selectionRange = null) {
    const populatedCoords = Object.keys(cells || {}).filter((k) => cellHasContent(cells[k]));
    if (populatedCoords.length === 0) {
        return {
            isEmpty: true,
            usedRange: '',
            headerRow: 1,
            inputStartRow: 2,
            lastInputRow: 1,
            lastPopulatedRow: 1,
            firstColIdx: 0,
            lastPopulatedColIdx: 0,
            firstInputColLetter: 'A',
            lastInputColLetter: 'A',
            nextHorizontalColLetter: 'A',
            nextVerticalRow: 1,
            inputColLetters: [],
            summaryColLetters: [],
            identifierColLetters: [],
            summaryRowNumbers: [],
            columns: [],
            headers: [],
            sampleRows: [],
            activeColumnDataRange: '',
            selectedRangeValues: {}
        };
    }

    let minR = Infinity;
    let maxR = 0;
    let minC = Infinity;
    let maxC = 0;
    populatedCoords.forEach((k) => {
        const p = parseCellCoord(k);
        if (!p) return;
        minR = Math.min(minR, p.row);
        maxR = Math.max(maxR, p.row);
        minC = Math.min(minC, p.col);
        maxC = Math.max(maxC, p.col);
    });

    const headerRow = minR;
    let candidateDataStart = minR + 1;
    // Detect if top row is pure numeric data without text headers
    let topRowTextCount = 0;
    let topRowNumCount = 0;
    for (let c = minC; c <= maxC; c++) {
        const v = cells[`${colToLetter(c)}${minR}`]?.val;
        const f = cells[`${colToLetter(c)}${minR}`]?.formula;
        if (f || (v !== undefined && v !== '' && !isNaN(Number(v)))) topRowNumCount++;
        else if (v !== undefined && String(v).trim() !== '') topRowTextCount++;
    }
    const hasHeaderRow = topRowTextCount > 0 || topRowNumCount === 0;
    if (!hasHeaderRow) candidateDataStart = minR;

    // 1. Identify summary/aggregate rows (e.g. Total, Grand Total, Max, Min, Average)
    const summaryRowSet = new Set();
    const summaryRowMeta = [];
    for (let r = candidateDataStart; r <= maxR; r++) {
        let labelMatched = false;
        let labelText = '';
        let formulaAboveCount = 0;
        let nonEmptyCount = 0;

        for (let c = minC; c <= maxC; c++) {
            const cell = cells[`${colToLetter(c)}${r}`];
            if (!cellHasContent(cell)) continue;
            nonEmptyCount++;
            const valStr = String(cell?.val ?? '').trim();
            if (c <= minC + 1 && !cell?.formula && valStr && isNaN(Number(valStr))) {
                if (!labelText) labelText = valStr;
                if (SUMMARY_LABEL_RE.test(valStr)) labelMatched = true;
            }
            if (cell?.formula && VERTICAL_AGG_RE.test(cell.formula) && isVerticalFormulaRange(cell.formula, r, c)) {
                formulaAboveCount++;
            }
        }

        if (nonEmptyCount > 0 && (labelMatched || formulaAboveCount >= 2 || (nonEmptyCount <= 3 && formulaAboveCount >= 1 && r === maxR))) {
            summaryRowSet.add(r);
            summaryRowMeta.push({ row: r, label: labelText || `Row ${r}`, formulaCount: formulaAboveCount });
        }
    }

    const inputRowNumbers = [];
    for (let r = candidateDataStart; r <= maxR; r++) {
        if (!summaryRowSet.has(r)) {
            let rowHasAny = false;
            for (let c = minC; c <= maxC; c++) {
                if (cellHasContent(cells[`${colToLetter(c)}${r}`])) {
                    rowHasAny = true;
                    break;
                }
            }
            if (rowHasAny) inputRowNumbers.push(r);
        }
    }

    const inputStartRow = inputRowNumbers[0] ?? candidateDataStart;
    const lastInputRow = inputRowNumbers[inputRowNumbers.length - 1] ?? Math.max(candidateDataStart, maxR);

    // 2. Classify every column inside minC..maxC
    const columns = [];
    const headers = [];
    const inputColLetters = [];
    const summaryColLetters = [];
    const identifierColLetters = [];

    for (let c = minC; c <= maxC; c++) {
        const colL = colToLetter(c);
        const headerVal = hasHeaderRow ? String(cells[`${colL}${headerRow}`]?.val ?? '').trim() : `Column ${colL}`;
        if (headerVal) headers.push({ col: colL, label: headerVal });

        let numInputCount = 0;
        let textCount = 0;
        let horizFormulaCount = 0;
        let sequentialIdMatch = 0;
        const sampleVals = [];

        inputRowNumbers.forEach((r, rPos) => {
            const cell = cells[`${colL}${r}`];
            if (!cellHasContent(cell)) return;
            if (sampleVals.length < 6) sampleVals.push(cell.formula || cell.val);
            if (cell?.formula) {
                if (HORIZONTAL_AGG_RE.test(cell.formula) || isHorizontalFormulaRange(cell.formula, r, c)) {
                    horizFormulaCount++;
                } else {
                    numInputCount++;
                }
            } else if (cell?.val !== undefined && cell.val !== '' && !isNaN(Number(cell.val))) {
                numInputCount++;
                if (Number(cell.val) === rPos + 1) sequentialIdMatch++;
            } else {
                textCount++;
            }
        });

        let role = 'label';
        const isSummaryHeader = SUMMARY_LABEL_RE.test(headerVal);
        const isIdHeader = ID_HEADER_RE.test(headerVal);

        if (isSummaryHeader || (horizFormulaCount > 0 && horizFormulaCount >= numInputCount)) {
            role = 'summary_formula';
            summaryColLetters.push(colL);
        } else if (isIdHeader || (c === minC && numInputCount >= 3 && sequentialIdMatch === numInputCount && maxC > minC)) {
            role = 'identifier';
            identifierColLetters.push(colL);
        } else if (numInputCount > 0 && numInputCount >= textCount) {
            role = 'input_metric';
            inputColLetters.push(colL);
        } else {
            role = 'label';
        }

        const inputRange = inputRowNumbers.length > 0 ? `${colL}${inputStartRow}:${colL}${lastInputRow}` : '';
        columns.push({
            col: colL,
            colIndex: c,
            header: headerVal || colL,
            role,
            inputDataRange: inputRange,
            fullUsedRange: `${colL}${hasHeaderRow ? headerRow + 1 : minR}:${colL}${maxR}`,
            sampleValues: sampleVals
        });
    }

    // Determine exact aggregate placement slots horizontally & vertically after input data
    const lastInputColIdx = inputColLetters.length > 0
        ? letterToCol(inputColLetters[inputColLetters.length - 1])
        : maxC;
    const nextHorizontalColIdx = Math.max(lastInputColIdx + 1, maxC + 1);
    const nextHorizontalColLetter = colToLetter(
        // If summary cols don't exist yet, maxC === lastInputColIdx, so this is immediately after last input data col
        // If summary cols (e.g. Total) already exist right after input cols, place in next free column without overwriting Total
        nextHorizontalColIdx
    );

    // Sample rows snapshot (capped cleanly for prompt context while marking summary rows)
    const sampleRows = [];
    for (let r = minR; r <= Math.min(maxR, minR + 35); r++) {
        const rowObj = { row: r, isHeader: hasHeaderRow && r === headerRow, isSummaryRow: summaryRowSet.has(r) };
        for (let c = minC; c <= Math.min(maxC, minC + 18); c++) {
            const colL = colToLetter(c);
            const cell = cells[`${colL}${r}`];
            if (cellHasContent(cell)) {
                rowObj[colL] = cell.formula ? `${cell.val ?? ''} (${cell.formula})`.trim() : cell.val;
            }
        }
        sampleRows.push(rowObj);
    }

    // Active column range directly above focused activeCell (stopping above summary rows if below them or spanning input block)
    const activeP = parseCellCoord(activeCell);
    let activeColumnDataRange = '';
    if (activeP) {
        const colL = colToLetter(activeP.col);
        if (inputRowNumbers.length > 0 && activeP.row > lastInputRow) {
            activeColumnDataRange = `${colL}${inputStartRow}:${colL}${lastInputRow}`;
        }
    }

    const selectedRangeValues = {};
    if (selectionRange?.start && selectionRange?.end) {
        const p1 = parseCellCoord(selectionRange.start);
        const p2 = parseCellCoord(selectionRange.end);
        if (p1 && p2) {
            const rMin = Math.min(p1.row, p2.row);
            const rMax = Math.min(Math.max(p1.row, p2.row), rMin + 25);
            const cMin = Math.min(p1.col, p2.col);
            const cMax = Math.min(Math.max(p1.col, p2.col), cMin + 12);
            for (let r = rMin; r <= rMax; r++) {
                for (let c = cMin; c <= cMax; c++) {
                    const coord = `${colToLetter(c)}${r}`;
                    if (cellHasContent(cells[coord])) {
                        selectedRangeValues[coord] = cells[coord].formula || cells[coord].val;
                    }
                }
            }
        }
    }

    return {
        isEmpty: false,
        usedRange: `${colToLetter(minC)}${minR}:${colToLetter(maxC)}${maxR}`,
        headerRow,
        hasHeaderRow,
        inputStartRow,
        lastInputRow,
        lastPopulatedRow: maxR,
        firstColIdx: minC,
        lastPopulatedColIdx: maxC,
        firstInputColLetter: inputColLetters[0] || colToLetter(minC),
        lastInputColLetter: inputColLetters[inputColLetters.length - 1] || colToLetter(maxC),
        firstEmptyAfterInputColLetter: colToLetter(lastInputColIdx + 1),
        nextHorizontalColLetter,
        nextVerticalRow: maxR + 1,
        firstEmptyAfterInputRow: lastInputRow + 1,
        inputColLetters,
        summaryColLetters,
        identifierColLetters,
        summaryRowNumbers: Array.from(summaryRowSet),
        summaryRowsMeta: summaryRowMeta,
        columns,
        headers,
        sampleRows,
        activeColumnDataRange,
        selectedRangeValues
    };
}

/**
 * Sanitizes an aggregate formula so MAX / MIN / AVERAGE / SUM over input metrics
 * never accidentally expands into summary/total rows or identifier/summary columns.
 */
export function sanitizeFormulaAgainstStructure(formulaStr, structure, { targetCoord = null } = {}) {
    if (!formulaStr || typeof formulaStr !== 'string' || !formulaStr.startsWith('=')) return formulaStr;
    if (!structure || structure.isEmpty) return formulaStr;

    const targetP = targetCoord ? parseCellCoord(targetCoord) : null;
    const summaryRows = new Set(structure.summaryRowNumbers || []);
    const summaryCols = new Set(structure.summaryColLetters || []);
    const idCols = new Set(structure.identifierColLetters || []);
    const inputCols = structure.inputColLetters || [];
    const inputStartRow = structure.inputStartRow;
    const lastInputRow = structure.lastInputRow;
    const aggFnNames = /^(?:SUM|AVERAGE|MEAN|MEDIAN|MODE(?:\.SNGL)?|MIN|MAX|COUNT|COUNTA|STDEV(?:\.[SP])?|VAR(?:\.[SP])?)$/i;

    return formulaStr.replace(/([A-Za-z0-9_.]+)\(([^()]+)\)/g, (full, fnName, inner) => {
        if (!aggFnNames.test(fnName)) return full;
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

            // Vertical column aggregation: trim out any trailing summary/total rows
            if (minC === maxC && minR >= inputStartRow && maxR > lastInputRow) {
                let anySummaryTrimmed = false;
                let safeMaxR = maxR;
                while (safeMaxR > minR && summaryRows.has(safeMaxR)) {
                    safeMaxR--;
                    anySummaryTrimmed = true;
                }
                if (anySummaryTrimmed && safeMaxR >= minR) {
                    const colL = colToLetter(minC);
                    const targetIsSummaryRow = targetP ? (targetP.row > lastInputRow || summaryRows.has(targetP.row)) : true;
                    if (targetIsSummaryRow) {
                        return `${c1Raw.startsWith('$') ? '$' : ''}${colL}${r1Raw.startsWith('$') ? '$' : ''}${minR}:${c2Raw.startsWith('$') ? '$' : ''}${colL}${r2Raw.startsWith('$') ? '$' : ''}${safeMaxR}`;
                    }
                }
            }

            // Horizontal row aggregation: trim out leading identifier cols and trailing Total/Summary cols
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

/**
 * Converts any OfficeIntel AI response payload (`tableData`, `columns`, `columnData`,
 * `summaryRows`, `batchUpdates`, `updates`, `targetCell`+`formula`, `cells`) into a
 * normalized LabSheets cell patch placed cleanly after input data and excluding summary totals.
 */
export function buildOfficeIntelSheetPatch(aiAction, existingCells = {}, selectedCell = 'A1') {
    if (!aiAction || typeof aiAction !== 'object') return { patch: {}, appliedRange: null };
    const patch = {};
    let structure = analyzeSheetStructure(existingCells, selectedCell);
    const touchedCoords = [];

    const writeEntry = (coord, rawVal, styleOverrides = null, customStructure = structure) => {
        const cleanCoord = String(coord || '').trim().toUpperCase();
        if (!parseCellCoord(cleanCoord)) return;
        const prev = existingCells[cleanCoord] || patch[cleanCoord] || {};
        if (typeof rawVal === 'string' && rawVal.trim().startsWith('=')) {
            const safeFormula = sanitizeFormulaAgainstStructure(rawVal.trim(), customStructure, { targetCoord: cleanCoord });
            patch[cleanCoord] = {
                ...prev,
                formula: safeFormula,
                textPrefixQuote: false,
                ...(styleOverrides || {})
            };
        } else if (rawVal && typeof rawVal === 'object' && ('val' in rawVal || 'formula' in rawVal)) {
            patch[cleanCoord] = {
                ...prev,
                ...rawVal,
                ...(rawVal.formula
                    ? { formula: sanitizeFormulaAgainstStructure(String(rawVal.formula), customStructure, { targetCoord: cleanCoord }) }
                    : {}),
                ...(styleOverrides || {})
            };
        } else {
            const parsed = parseTypedCellInput(rawVal ?? '', prev);
            patch[cleanCoord] = {
                ...prev,
                ...parsed,
                ...(styleOverrides || {})
            };
        }
        touchedCoords.push(cleanCoord);
    };

    // 1. Complete Table Generation (data + headers + horizontal/vertical aggregate formulas)
    if (aiAction.tableData && Array.isArray(aiAction.tableData.headers)) {
        const td = aiAction.tableData;
        const startAnchor = parseCellCoord(td.startCell || (structure.isEmpty ? 'A1' : selectedCell)) || { col: 0, row: 1 };
        const tempTableCells = {};
        const headerStyle = { bold: true, bg: '#ecfdf5', borders: { bottom: '1.5px solid #10b981' } };

        td.headers.forEach((h, idx) => {
            const cCoord = `${colToLetter(startAnchor.col + idx)}${startAnchor.row}`;
            tempTableCells[cCoord] = { val: String(h ?? '') };
        });
        (td.rows || []).forEach((rowArr, rIdx) => {
            if (!Array.isArray(rowArr)) return;
            rowArr.forEach((cellVal, cIdx) => {
                const cCoord = `${colToLetter(startAnchor.col + cIdx)}${startAnchor.row + 1 + rIdx}`;
                if (typeof cellVal === 'string' && cellVal.trim().startsWith('=')) {
                    tempTableCells[cCoord] = { formula: cellVal.trim() };
                } else {
                    tempTableCells[cCoord] = { val: cellVal };
                }
            });
        });

        const tableStruct = analyzeSheetStructure(tempTableCells, `${colToLetter(startAnchor.col)}${startAnchor.row}`);
        const summaryRowSet = new Set(tableStruct.summaryRowNumbers || []);
        const summaryColSet = new Set(tableStruct.summaryColLetters || []);

        td.headers.forEach((h, idx) => {
            const colL = colToLetter(startAnchor.col + idx);
            const cCoord = `${colL}${startAnchor.row}`;
            const style = summaryColSet.has(colL)
                ? { ...headerStyle, bg: '#eff6ff', borders: { bottom: '1.5px solid #3b82f6' } }
                : headerStyle;
            writeEntry(cCoord, String(h ?? ''), style, tableStruct);
        });

        (td.rows || []).forEach((rowArr, rIdx) => {
            if (!Array.isArray(rowArr)) return;
            const rNum = startAnchor.row + 1 + rIdx;
            const isSumRow = summaryRowSet.has(rNum);
            rowArr.forEach((cellVal, cIdx) => {
                const colL = colToLetter(startAnchor.col + cIdx);
                const cCoord = `${colL}${rNum}`;
                const rowStyle = isSumRow
                    ? { bold: true, bg: '#f8fafc', borders: { top: '1px solid #94a3b8' } }
                    : summaryColSet.has(colL)
                        ? { bold: true }
                        : null;
                writeEntry(cCoord, cellVal, rowStyle, tableStruct);
            });
        });

        // Update structure for any follow-up columnData/summaryRows inside same payload
        structure = analyzeSheetStructure({ ...existingCells, ...patch }, selectedCell);
    }

    // 2. Single or Multiple Derived Horizontal Columns (e.g. Total, Average, Percentage)
    const columnItems = Array.isArray(aiAction.columns)
        ? aiAction.columns
        : (aiAction.columnData ? [aiAction.columnData] : []);

    columnItems.forEach((colSpec, idx) => {
        if (!colSpec) return;
        const headerRow = colSpec.headerRow || structure.headerRow || 1;
        const startRow = colSpec.startRow || structure.inputStartRow || (headerRow + 1);
        const colL = colSpec.targetColLetter
            ? String(colSpec.targetColLetter).toUpperCase().replace(/[^A-Z]/g, '')
            : colToLetter(letterToCol(structure.nextHorizontalColLetter || 'A') + idx);

        if (colSpec.header) {
            writeEntry(`${colL}${headerRow}`, colSpec.header, { bold: true, bg: '#eff6ff', borders: { bottom: '1.5px solid #3b82f6' } });
        }
        (colSpec.formulas || []).forEach((f, fIdx) => {
            writeEntry(`${colL}${startRow + fIdx}`, f, { bold: true });
        });
    });

    // 3. Structured Vertical Summary Rows (e.g. Total, Max, Min, Average across subjects)
    if (Array.isArray(aiAction.summaryRows)) {
        let nextRow = structure.nextVerticalRow || (structure.lastPopulatedRow + 1);
        aiAction.summaryRows.forEach((sRow) => {
            if (!sRow) return;
            const targetRow = sRow.row || sRow.targetRow || nextRow;
            nextRow = Math.max(nextRow, targetRow) + 1;
            if (sRow.label) {
                const labelCol = colToLetter(structure.firstColIdx || 0);
                writeEntry(`${labelCol}${targetRow}`, sRow.label, { bold: true, bg: '#f8fafc', borders: { top: '1px solid #94a3b8' } });
            }
            const cellMap = sRow.cells || sRow.formulas;
            if (cellMap && typeof cellMap === 'object') {
                Object.entries(cellMap).forEach(([colOrCoord, val]) => {
                    const coord = /^[A-Z]+$/i.test(colOrCoord)
                        ? `${colOrCoord.toUpperCase()}${targetRow}`
                        : colOrCoord.toUpperCase();
                    writeEntry(coord, val, { bold: true, bg: '#f8fafc', borders: { top: '1px solid #94a3b8' } });
                });
            }
        });
    }

    // 4. Batch Updates / Updates Map (e.g. { "B7": "=MAX(B2:B6)", "A7": "Max" })
    const batchMap = aiAction.batchUpdates || aiAction.updates || aiAction.cells;
    if (batchMap && typeof batchMap === 'object') {
        Object.entries(batchMap).forEach(([coord, val]) => {
            writeEntry(coord, val);
        });
    }

    // 5. Single Cell Formula Fallback
    if (aiAction.formula && !aiAction.columnData && !batchMap && !aiAction.tableData && !Array.isArray(aiAction.columns) && !(Array.isArray(aiAction.summaryRows) && aiAction.summaryRows.length > 0)) {
        const target = aiAction.targetCell || aiAction.cell || selectedCell;
        writeEntry(target, aiAction.formula);
    }

    let appliedRange = null;
    if (touchedCoords.length > 0) {
        let minC = Infinity, maxC = 0, minR = Infinity, maxR = 0;
        touchedCoords.forEach((c) => {
            const p = parseCellCoord(c);
            if (!p) return;
            minC = Math.min(minC, p.col);
            maxC = Math.max(maxC, p.col);
            minR = Math.min(minR, p.row);
            maxR = Math.max(maxR, p.row);
        });
        if (minC <= maxC && minR <= maxR) {
            appliedRange = {
                start: `${colToLetter(minC)}${minR}`,
                end: `${colToLetter(maxC)}${maxR}`
            };
        }
    }

    return { patch, appliedRange, focusCell: appliedRange?.start || null };
}

/**
 * Formats an OfficeIntel assistant message + structured actions into clean copyable text.
 */
export function formatAssistantMessageForCopy(msg) {
    if (!msg) return '';
    const parts = [];
    if (msg.content) parts.push(String(msg.content).trim());
    const d = msg.data;
    if (d && typeof d === 'object') {
        if (d.formula) parts.push(`Formula (${d.targetCell || 'Active'}): ${d.formula}`);
        if (d.tableData?.headers) {
            const rowsText = [
                d.tableData.headers.join('\t'),
                ...(Array.isArray(d.tableData.rows) ? d.tableData.rows.map((r) => (Array.isArray(r) ? r.join('\t') : String(r))) : [])
            ].join('\n');
            parts.push(`Table:\n${rowsText}`);
        }
        const batch = d.batchUpdates || d.updates;
        if (batch && typeof batch === 'object') {
            parts.push(Object.entries(batch).map(([k, v]) => `${k}: ${v}`).join('\n'));
        }
        const cols = [...(d.columnData ? [d.columnData] : []), ...(Array.isArray(d.columns) ? d.columns : [])];
        if (cols.length > 0) {
            parts.push(cols.map((c) => `Col ${c.targetColLetter || 'Next'} (${c.header || ''}): ${(c.formulas || []).join(', ')}`).join('\n'));
        }
        if (Array.isArray(d.actions) && d.actions.length > 0) {
            parts.push(`Actions:\n${d.actions.map((a, idx) => `${idx + 1}. ${a.type || 'action'}${a.sheetName ? ` (${a.sheetName})` : ''}${a.range ? ` [${a.range}]` : ''}`).join('\n')}`);
        }
    }
    return parts.filter(Boolean).join('\n\n');
}

/**
 * Normalizes any OfficeIntel payload (legacy single fields + new `actions[]` pipeline)
 * into an ordered list of executable operations while defaulting `targetSheet` safely.
 */
export function normalizeOfficeIntelActionPlan(aiAction) {
    if (!aiAction || typeof aiAction !== 'object') return [];
    if (Array.isArray(aiAction.actions) && aiAction.actions.length > 0) {
        return aiAction.actions.filter((a) => a && typeof a === 'object');
    }

    const plan = [];
    if (aiAction.newSheetName || aiAction.createSheet) {
        plan.push({
            type: 'create_sheet',
            sheetName: String(aiAction.newSheetName || aiAction.createSheet || aiAction.targetSheet || '').trim() || undefined
        });
    }
    if (aiAction.tableData || aiAction.columnData || aiAction.columns || aiAction.summaryRows || aiAction.batchUpdates || aiAction.updates || aiAction.cells || aiAction.formula) {
        plan.push({
            type: aiAction.tableData ? 'generate_table' : (aiAction.action || 'apply_cells'),
            targetSheet: aiAction.targetSheet || aiAction.newSheetName || aiAction.createSheet || undefined,
            tableData: aiAction.tableData,
            columnData: aiAction.columnData,
            columns: aiAction.columns,
            summaryRows: aiAction.summaryRows,
            batchUpdates: aiAction.batchUpdates,
            updates: aiAction.updates,
            cells: aiAction.cells,
            formula: aiAction.formula,
            targetCell: aiAction.targetCell,
            cell: aiAction.cell
        });
    }
    if (aiAction.chartData || aiAction.chart) {
        plan.push({
            type: 'create_chart',
            ...(aiAction.chartData || aiAction.chart)
        });
    }
    return plan;
}

/**
 * Smart chart data extractor with automatic or explicit header-row & label-column detection.
 * Handles single-column ranges (e.g. A1:A6), all-numeric ranges with headers (B1:D5),
 * classic label+series tables (A1:D5), and Switch Row/Column transposition.
 */
export function buildChartDataFromCells(
    cells = {},
    rangeStr = 'A1:D5',
    seriesCols = [],
    switchRowCol = false,
    { useFirstRowAsHeaders = 'auto', useFirstColAsLabels = 'auto' } = {}
) {
    const clean = String(rangeStr || 'A1:D5').trim().toUpperCase();
    const pure = clean.includes('!') ? clean.split('!').pop() : clean;
    const [startStr, endStr] = pure.includes(':') ? pure.split(':') : [pure, pure];
    const p1 = parseCellCoord(startStr);
    const p2 = parseCellCoord(endStr);
    if (!p1 || !p2) return { data: [], seriesKeys: [], hasHeaderRow: false, hasLabelCol: false };

    const minR = Math.min(p1.row, p2.row);
    const maxR = Math.max(p1.row, p2.row);
    const minC = Math.min(p1.col, p2.col);
    const maxC = Math.max(p1.col, p2.col);

    const isNumericCell = (raw) => {
        if (raw === '' || raw === null || raw === undefined || typeof raw === 'boolean') return false;
        const n = Number(String(raw).replace(/[$,%\s,]/g, ''));
        return !isNaN(n) && String(raw).trim() !== '';
    };
    const toNum = (raw, cell = null) => {
        if (raw === '' || raw === null || raw === undefined || typeof raw === 'boolean') return NaN;
        const cleaned = String(raw).replace(/[$,₹€£%\s]/g, '').replace(/,/g, '');
        if (cleaned === '') return NaN;
        const n = Number(cleaned);
        if (isNaN(n)) return NaN;
        if (cell && typeof cell.decimals === 'number' && cell.decimals >= 0 && cell.decimals <= 8) {
            return Number(n.toFixed(cell.decimals));
        }
        return Math.round(n * 1e9) / 1e9;
    };

    // Determine header row presence
    let hasHeaderRow = false;
    if (useFirstRowAsHeaders === true || useFirstRowAsHeaders === 'on') {
        hasHeaderRow = maxR > minR;
    } else if (useFirstRowAsHeaders === false || useFirstRowAsHeaders === 'off') {
        hasHeaderRow = false;
    } else if (maxR > minR) {
        const checkColsStart = maxC > minC ? minC + 1 : minC;
        let nonEmptyHeaderCells = 0;
        let textHeaderCells = 0;
        for (let c = checkColsStart; c <= maxC; c++) {
            const v = cells[`${colToLetter(c)}${minR}`]?.val;
            if (v !== '' && v !== null && v !== undefined) {
                nonEmptyHeaderCells++;
                if (!isNumericCell(v)) textHeaderCells++;
            }
        }
        hasHeaderRow = nonEmptyHeaderCells > 0 && textHeaderCells === nonEmptyHeaderCells;
    }

    const dataStartR = hasHeaderRow ? minR + 1 : minR;

    // Determine whether minC holds category labels rather than numeric series values
    let hasLabelCol = false;
    if (maxC > minC) {
        if (useFirstColAsLabels === true || useFirstColAsLabels === 'on') {
            hasLabelCol = true;
        } else if (useFirstColAsLabels === false || useFirstColAsLabels === 'off') {
            hasLabelCol = false;
        } else {
            let nonEmptyCol1 = 0;
            let textCol1 = 0;
            for (let r = dataStartR; r <= maxR; r++) {
                const v = cells[`${colToLetter(minC)}${r}`]?.val;
                if (v !== '' && v !== null && v !== undefined) {
                    nonEmptyCol1++;
                    if (!isNumericCell(v)) textCol1++;
                }
            }
            hasLabelCol = nonEmptyCol1 > 0 && textCol1 > 0;
        }
    }

    const dataStartC = hasLabelCol ? minC + 1 : minC;

    if (switchRowCol) {
        const rowSeriesKeys = [];
        for (let r = dataStartR; r <= maxR; r++) {
            const lbl = hasLabelCol
                ? cells[`${colToLetter(minC)}${r}`]?.val
                : `Row ${r}`;
            rowSeriesKeys.push(String(lbl ?? `Row ${r}`));
        }
        const matched = Array.isArray(seriesCols) && seriesCols.length
            ? rowSeriesKeys.filter((k) => seriesCols.includes(k))
            : rowSeriesKeys;
        const chosenSeries = matched.length > 0 ? matched : rowSeriesKeys;

        const categories = [];
        for (let c = dataStartC; c <= maxC; c++) {
            const catName = hasHeaderRow
                ? String(cells[`${colToLetter(c)}${minR}`]?.val ?? `Col ${colToLetter(c)}`)
                : `Col ${colToLetter(c)}`;
            const entry = { name: catName };
            let anyNum = false;
            for (let r = dataStartR; r <= maxR; r++) {
                const seriesKey = String(
                    (hasLabelCol ? cells[`${colToLetter(minC)}${r}`]?.val : null) ?? `Row ${r}`
                );
                const cellObj = cells[`${colToLetter(c)}${r}`];
                const n = toNum(cellObj?.val, cellObj);
                if (!isNaN(n)) {
                    entry[seriesKey] = n;
                    anyNum = true;
                }
            }
            if (anyNum) categories.push(entry);
        }
        return { data: categories, seriesKeys: chosenSeries, hasHeaderRow, hasLabelCol };
    }

    const colKeys = [];
    for (let c = dataStartC; c <= maxC; c++) {
        const hdr = hasHeaderRow ? cells[`${colToLetter(c)}${minR}`]?.val : null;
        colKeys.push(String(hdr !== undefined && hdr !== null && hdr !== '' ? hdr : `Col ${colToLetter(c)}`));
    }
    const matched = Array.isArray(seriesCols) && seriesCols.length
        ? colKeys.filter((k) => seriesCols.includes(k))
        : colKeys;
    const chosenSeries = matched.length > 0 ? matched : colKeys;

    const rows = [];
    for (let r = dataStartR; r <= maxR; r++) {
        const label = hasLabelCol
            ? String(cells[`${colToLetter(minC)}${r}`]?.val ?? `Row ${r}`)
            : `Row ${r - dataStartR + 1}`;
        const entry = { name: label };
        let anyNum = false;
        for (let c = dataStartC; c <= maxC; c++) {
            const hdr = hasHeaderRow ? cells[`${colToLetter(c)}${minR}`]?.val : null;
            const keyName = String(hdr !== undefined && hdr !== null && hdr !== '' ? hdr : `Col ${colToLetter(c)}`);
            const cellObj = cells[`${colToLetter(c)}${r}`];
            const n = toNum(cellObj?.val, cellObj);
            if (!isNaN(n)) {
                entry[keyName] = n;
                anyNum = true;
            }
        }
        if (anyNum) rows.push(entry);
    }

    return { data: rows, seriesKeys: chosenSeries, hasHeaderRow, hasLabelCol };
}

export const FORMULA_PAREN_PALETTE = [
    { color: '#10b981', bg: 'rgba(16, 185, 129, 0.24)', ring: '#10b981' },
    { color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.24)', ring: '#3b82f6' },
    { color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.24)', ring: '#8b5cf6' },
    { color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.24)', ring: '#f59e0b' },
    { color: '#ec4899', bg: 'rgba(236, 72, 153, 0.24)', ring: '#ec4899' },
    { color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.24)', ring: '#06b6d4' }
];

/**
 * Tokenizes a spreadsheet formula string into text runs and color-matched
 * parenthesis tokens by nesting depth, highlighting the active pair around caretPos.
 */
export function tokenizeFormulaParentheses(formula, caretPos = -1) {
    const str = String(formula ?? '');
    if (!str.startsWith('=')) {
        return { tokens: [{ text: str, type: 'text' }], hasParens: false };
    }

    const stack = [];
    const pairs = [];
    const parenMeta = new Map();
    let inQuotes = false;

    for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        if (ch === '"') {
            inQuotes = !inQuotes;
            continue;
        }
        if (inQuotes) continue;

        if (ch === '(') {
            const depth = stack.length;
            stack.push({ idx: i, depth });
        } else if (ch === ')') {
            if (stack.length > 0) {
                const open = stack.pop();
                const pair = { openIdx: open.idx, closeIdx: i, depth: open.depth };
                pairs.push(pair);
                parenMeta.set(open.idx, { matched: true, depth: open.depth, pair });
                parenMeta.set(i, { matched: true, depth: open.depth, pair });
            } else {
                parenMeta.set(i, { matched: false, depth: 0, pair: null });
            }
        }
    }

    for (const unclosed of stack) {
        parenMeta.set(unclosed.idx, { matched: false, depth: unclosed.depth, pair: null });
    }

    let activePair = null;
    if (typeof caretPos === 'number' && caretPos >= 0) {
        const adjBefore = parenMeta.get(caretPos - 1);
        const adjAt = parenMeta.get(caretPos);
        if (adjBefore?.matched) activePair = adjBefore.pair;
        else if (adjAt?.matched) activePair = adjAt.pair;
        else {
            let bestSpan = Infinity;
            for (const p of pairs) {
                if (p.openIdx < caretPos && caretPos <= p.closeIdx) {
                    const span = p.closeIdx - p.openIdx;
                    if (span < bestSpan) {
                        bestSpan = span;
                        activePair = p;
                    }
                }
            }
        }
    }

    const tokens = [];
    let textBuf = '';
    for (let i = 0; i < str.length; i++) {
        const meta = parenMeta.get(i);
        if (!meta) {
            textBuf += str[i];
            continue;
        }
        if (textBuf) {
            tokens.push({ text: textBuf, type: 'text' });
            textBuf = '';
        }
        if (!meta.matched) {
            tokens.push({
                text: str[i],
                type: 'paren-unmatched',
                depth: meta.depth,
                color: '#ef4444',
                bg: 'rgba(239, 68, 68, 0.22)',
                isActive: false
            });
        } else {
            const pal = FORMULA_PAREN_PALETTE[meta.depth % FORMULA_PAREN_PALETTE.length];
            const isActive = Boolean(activePair && (i === activePair.openIdx || i === activePair.closeIdx));
            tokens.push({
                text: str[i],
                type: 'paren',
                depth: meta.depth,
                color: pal.color,
                bg: pal.bg,
                isActive
            });
        }
    }
    if (textBuf) tokens.push({ text: textBuf, type: 'text' });

    return { tokens, hasParens: parenMeta.size > 0 };
}

/**
 * Extracts all style & formatting properties from a cell for Format Painter.
 */
export function extractCellFormat(cell = {}) {
    if (!cell || typeof cell !== 'object') return {};
    return {
        bold: Boolean(cell.bold),
        italic: Boolean(cell.italic),
        underline: Boolean(cell.underline),
        strike: Boolean(cell.strike),
        fontFamily: cell.fontFamily || undefined,
        fontSize: cell.fontSize || undefined,
        color: cell.color || undefined,
        bg: cell.bg || undefined,
        align: cell.align || undefined,
        vAlign: cell.vAlign || undefined,
        wrap: cell.wrap || undefined,
        numFormat: cell.numFormat || undefined,
        decimals: cell.decimals !== undefined ? cell.decimals : undefined,
        borders: cell.borders ? { ...cell.borders } : undefined,
        borderAll: Boolean(cell.borderAll),
        borderOuter: Boolean(cell.borderOuter),
        borderBottom: Boolean(cell.borderBottom),
        borderThickBottom: Boolean(cell.borderThickBottom)
    };
}
