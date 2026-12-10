import { getActiveLocaleState, formatDateLocale, formatDateTimeLocale } from './localeUtils';

/**
 * excelFormulaEngine.js
 * 
 * High-performance, grammar-based formula parser and evaluation engine for LabSheets.
 * Supports:
 * - Direct cell coordinates (A1, B2, AA10) and absolute references ($A$1, $B$2:$D$10)
 * - Cascading cell value resolution (extracts computed output values of referenced formulas)
 * - Full arithmetic operator precedence: ^ > *, /, % > +, -
 * - Comparison operators: =, <>, !=, <, >, <=, >=
 * - String concatenation: &
 * - Multi-argument & multi-range functions (e.g. SUM(A1:A5, B1:B5, 10))
 * - Logical branching: IF, IFS, IFERROR, AND, OR, NOT
 * - Lookup functions: VLOOKUP, HLOOKUP, XLOOKUP, INDEX, MATCH
 * - Complete STEM & Lab formulas (Slope, Intercept, Molarity, Dilution, pH, etc.)
 * - Circular dependency detection (#CIRCULAR!)
 * - Reactive DAG (Directed Acyclic Graph) dependency management for topological recalculation
 */

// 1. Coordinate Utilities
export const colLetterToIndex = (colStr) => {
    if (!colStr) return 0;
    const clean = String(colStr).toUpperCase().replace(/\$/g, '').trim();
    let index = 0;
    for (let i = 0; i < clean.length; i++) {
        index = index * 26 + (clean.charCodeAt(i) - 64);
    }
    return index - 1;
};

export const indexToColLetter = (index) => {
    let label = '';
    let num = index;
    while (num >= 0) {
        label = String.fromCharCode((num % 26) + 65) + label;
        num = Math.floor(num / 26) - 1;
    }
    return label;
};

export const parseCoord = (coord) => {
    if (!coord) return null;
    const clean = String(coord).trim().toUpperCase().replace(/\$/g, '');
    const match = clean.match(/^([A-Z]+)([0-9]+)$/);
    if (!match) return null;
    return {
        col: colLetterToIndex(match[1]),
        row: parseInt(match[2], 10),
        colLetter: match[1],
        key: `${match[1]}${match[2]}`
    };
};

export const normalizeKey = (key) => {
    if (!key) return '';
    return String(key).trim().toUpperCase().replace(/\$/g, '');
};

// 2. Criteria Matcher for SUMIF, COUNTIF, AVERAGEIF
export const matchesCriteria = (val, criteria) => {
    if (criteria === undefined || criteria === null || criteria === '') return true;
    let strCrit = String(criteria).trim();
    if ((strCrit.startsWith('"') && strCrit.endsWith('"')) || (strCrit.startsWith("'") && strCrit.endsWith("'"))) {
        strCrit = strCrit.slice(1, -1);
    }
    const strVal = String(val ?? '').trim();
    if (strCrit.startsWith('>=') || strCrit.startsWith('<=') || strCrit.startsWith('>') || strCrit.startsWith('<') || strCrit.startsWith('!=') || strCrit.startsWith('<>')) {
        const op = strCrit.match(/^([><!=]=?|<>)/)[1];
        const target = Number(strCrit.substring(op.length).trim());
        const numVal = strVal === '' ? NaN : Number(val);
        if (isNaN(numVal) || isNaN(target)) return false;
        if (op === '>=') return numVal >= target;
        if (op === '<=') return numVal <= target;
        if (op === '>') return numVal > target;
        if (op === '<') return numVal < target;
        if (op === '!=' || op === '<>') return numVal !== target;
    }
    if (strCrit.startsWith('=')) {
        return strVal.toLowerCase() === strCrit.substring(1).trim().toLowerCase();
    }
    return strVal.toLowerCase() === strCrit.toLowerCase();
};

// 3. Built-in Function Catalog
export const EXCEL_FUNCTIONS = {
    // Math & Stats
    SUM: (...args) => {
        const flat = args.flat(Infinity);
        return flat.reduce((sum, v) => {
            const n = parseFloat(v);
            return !isNaN(n) ? sum + n : sum;
        }, 0);
    },
    AVERAGE: (...args) => {
        const flat = args.flat(Infinity);
        const nums = flat.map(v => parseFloat(v)).filter(n => !isNaN(n));
        return nums.length ? Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(4)) : 0;
    },
    COUNT: (...args) => {
        const flat = args.flat(Infinity);
        return flat.filter(v => v !== null && v !== '' && !isNaN(Number(v))).length;
    },
    COUNTA: (...args) => {
        const flat = args.flat(Infinity);
        return flat.filter(v => v !== null && v !== undefined && v !== '').length;
    },
    COUNTBLANK: (...args) => {
        const flat = args.flat(Infinity);
        return flat.filter(v => v === null || v === undefined || v === '').length;
    },
    MIN: (...args) => {
        const nums = args.flat(Infinity).map(v => parseFloat(v)).filter(n => !isNaN(n));
        return nums.length ? Math.min(...nums) : 0;
    },
    MAX: (...args) => {
        const nums = args.flat(Infinity).map(v => parseFloat(v)).filter(n => !isNaN(n));
        return nums.length ? Math.max(...nums) : 0;
    },
    PRODUCT: (...args) => {
        const nums = args.flat(Infinity).map(v => parseFloat(v)).filter(n => !isNaN(n));
        return nums.length ? nums.reduce((a, b) => a * b, 1) : 0;
    },
    SUMPRODUCT: (...arrays) => {
        const flatArrays = arrays.map(arr => (Array.isArray(arr) ? arr.flat(Infinity) : [arr]));
        if (flatArrays.length === 0) return 0;
        const maxLen = Math.max(...flatArrays.map(a => a.length));
        let total = 0;
        for (let i = 0; i < maxLen; i++) {
            let prod = 1;
            for (const arr of flatArrays) {
                const n = Number(arr[i] ?? 0);
                if (isNaN(n)) { prod = 0; break; }
                prod *= n;
            }
            total += prod;
        }
        return Number(total.toFixed(6));
    },
    'VAR.S': (...args) => {
        const nums = args.flat(Infinity).map(v => parseFloat(v)).filter(n => !isNaN(n));
        if (nums.length <= 1) return 0;
        const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
        const variance = nums.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / (nums.length - 1);
        return Number(variance.toFixed(4));
    },
    'VAR.P': (...args) => {
        const nums = args.flat(Infinity).map(v => parseFloat(v)).filter(n => !isNaN(n));
        if (!nums.length) return 0;
        const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
        const variance = nums.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / nums.length;
        return Number(variance.toFixed(4));
    },
    MEDIAN: (...args) => {
        const nums = args.flat(Infinity).map(v => parseFloat(v)).filter(n => !isNaN(n)).sort((a, b) => a - b);
        if (!nums.length) return 0;
        const mid = Math.floor(nums.length / 2);
        return nums.length % 2 !== 0 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
    },
    MODE: (...args) => {
        const nums = args.flat(Infinity).map(v => parseFloat(v)).filter(n => !isNaN(n));
        if (!nums.length) return '#N/A';
        const counts = new Map();
        let maxCount = 0;
        let modeVal = nums[0];
        for (const n of nums) {
            const count = (counts.get(n) || 0) + 1;
            counts.set(n, count);
            if (count > maxCount) {
                maxCount = count;
                modeVal = n;
            }
        }
        return modeVal;
    },
    'MODE.SNGL': (...args) => EXCEL_FUNCTIONS.MODE(...args),
    MEAN: (...args) => EXCEL_FUNCTIONS.AVERAGE(...args),
    STDEV: (...args) => {
        const nums = args.flat(Infinity).map(v => parseFloat(v)).filter(n => !isNaN(n));
        if (nums.length <= 1) return 0;
        const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
        const variance = nums.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / (nums.length - 1);
        return Number(Math.sqrt(variance).toFixed(4));
    },
    'STDEV.S': (...args) => EXCEL_FUNCTIONS.STDEV(...args),
    'STDEV.P': (...args) => {
        const nums = args.flat(Infinity).map(v => parseFloat(v)).filter(n => !isNaN(n));
        if (!nums.length) return 0;
        const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
        const variance = nums.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / nums.length;
        return Number(Math.sqrt(variance).toFixed(4));
    },
    'PERCENTRANK.INC': (arrayArg, xArg, significance = 3) => {
        const nums = (Array.isArray(arrayArg) ? arrayArg.flat(Infinity) : [arrayArg])
            .map(v => parseFloat(v))
            .filter(n => !isNaN(n))
            .sort((a, b) => a - b);
        if (!nums.length) return '#NUM!';
        const x = parseFloat(xArg);
        if (isNaN(x)) return '#VALUE!';
        const sig = Math.max(1, parseInt(significance, 10) || 3);
        const min = nums[0];
        const max = nums[nums.length - 1];
        if (x < min || x > max) return '#N/A';
        if (nums.length === 1) return 1;
        let rank;
        const exactIdx = nums.indexOf(x);
        if (exactIdx !== -1) {
            rank = exactIdx / (nums.length - 1);
        } else {
            let loIdx = 0;
            for (let i = 0; i < nums.length - 1; i++) {
                if (nums[i] <= x && x <= nums[i + 1]) {
                    loIdx = i;
                    break;
                }
            }
            const lo = nums[loIdx];
            const hi = nums[loIdx + 1];
            const frac = hi === lo ? 0 : (x - lo) / (hi - lo);
            rank = (loIdx + frac) / (nums.length - 1);
        }
        const factor = Math.pow(10, sig);
        return Math.trunc(rank * factor) / factor;
    },
    RANK: (numberArg, refArg, orderArg = 0) => {
        const x = parseFloat(numberArg);
        if (isNaN(x)) return '#VALUE!';
        const nums = (Array.isArray(refArg) ? refArg.flat(Infinity) : [refArg])
            .map(v => parseFloat(v))
            .filter(n => !isNaN(n));
        if (!nums.length) return '#N/A';
        const asc = Number(orderArg) !== 0;
        const sorted = [...nums].sort((a, b) => (asc ? a - b : b - a));
        const idx = sorted.indexOf(x);
        return idx === -1 ? '#N/A' : idx + 1;
    },
    'RANK.EQ': (numberArg, refArg, orderArg = 0) => EXCEL_FUNCTIONS.RANK(numberArg, refArg, orderArg),
    'RANK.AVG': (numberArg, refArg, orderArg = 0) => {
        const x = parseFloat(numberArg);
        if (isNaN(x)) return '#VALUE!';
        const nums = (Array.isArray(refArg) ? refArg.flat(Infinity) : [refArg])
            .map(v => parseFloat(v))
            .filter(n => !isNaN(n));
        if (!nums.length) return '#N/A';
        const asc = Number(orderArg) !== 0;
        const sorted = [...nums].sort((a, b) => (asc ? a - b : b - a));
        const first = sorted.indexOf(x);
        if (first === -1) return '#N/A';
        const last = sorted.lastIndexOf(x);
        return ((first + 1) + (last + 1)) / 2;
    },
    PERCENTRANK: (arrayArg, xArg, significance = 3) => EXCEL_FUNCTIONS['PERCENTRANK.INC'](arrayArg, xArg, significance),
    'PERCENTRANK.EXC': (arrayArg, xArg, significance = 3) => {
        const nums = (Array.isArray(arrayArg) ? arrayArg.flat(Infinity) : [arrayArg])
            .map(v => parseFloat(v))
            .filter(n => !isNaN(n))
            .sort((a, b) => a - b);
        if (!nums.length) return '#NUM!';
        const x = parseFloat(xArg);
        if (isNaN(x)) return '#VALUE!';
        const sig = Math.max(1, parseInt(significance, 10) || 3);
        const min = nums[0];
        const max = nums[nums.length - 1];
        if (x < min || x > max) return '#N/A';
        let rank;
        const exactIdx = nums.indexOf(x);
        if (exactIdx !== -1) {
            rank = (exactIdx + 1) / (nums.length + 1);
        } else {
            let loIdx = 0;
            for (let i = 0; i < nums.length - 1; i++) {
                if (nums[i] <= x && x <= nums[i + 1]) {
                    loIdx = i;
                    break;
                }
            }
            const lo = nums[loIdx];
            const hi = nums[loIdx + 1];
            const frac = hi === lo ? 0 : (x - lo) / (hi - lo);
            rank = (loIdx + 1 + frac) / (nums.length + 1);
        }
        const factor = Math.pow(10, sig);
        return Math.trunc(rank * factor) / factor;
    },
    RANK: (numberArg, refArg, orderArg = 0) => {
        const x = parseFloat(numberArg);
        if (isNaN(x)) return '#VALUE!';
        const nums = (Array.isArray(refArg) ? refArg.flat(Infinity) : [refArg])
            .map(v => parseFloat(v))
            .filter(n => !isNaN(n));
        if (!nums.length) return '#N/A';
        const asc = Number(orderArg) !== 0;
        const sorted = [...nums].sort((a, b) => (asc ? a - b : b - a));
        const idx = sorted.indexOf(x);
        return idx === -1 ? '#N/A' : idx + 1;
    },
    'RANK.EQ': (numberArg, refArg, orderArg = 0) => EXCEL_FUNCTIONS.RANK(numberArg, refArg, orderArg),
    'RANK.AVG': (numberArg, refArg, orderArg = 0) => {
        const x = parseFloat(numberArg);
        if (isNaN(x)) return '#VALUE!';
        const nums = (Array.isArray(refArg) ? refArg.flat(Infinity) : [refArg])
            .map(v => parseFloat(v))
            .filter(n => !isNaN(n));
        if (!nums.length) return '#N/A';
        const asc = Number(orderArg) !== 0;
        const sorted = [...nums].sort((a, b) => (asc ? a - b : b - a));
        const first = sorted.indexOf(x);
        if (first === -1) return '#N/A';
        const last = sorted.lastIndexOf(x);
        return ((first + 1) + (last + 1)) / 2;
    },
    ROUND: (num, digits = 0) => {
        const n = parseFloat(num);
        if (isNaN(n)) return '#VALUE!';
        const d = parseInt(digits, 10) || 0;
        return Number(n.toFixed(d));
    },
    ROUNDUP: (num, digits = 0) => {
        const n = parseFloat(num);
        if (isNaN(n)) return '#VALUE!';
        const d = parseInt(digits, 10) || 0;
        const factor = Math.pow(10, d);
        return Number((Math.ceil(n * factor) / factor).toFixed(d));
    },
    ROUNDDOWN: (num, digits = 0) => {
        const n = parseFloat(num);
        if (isNaN(n)) return '#VALUE!';
        const d = parseInt(digits, 10) || 0;
        const factor = Math.pow(10, d);
        return Number((Math.floor(n * factor) / factor).toFixed(d));
    },
    ABS: (v) => Math.abs(parseFloat(v) || 0),
    SQRT: (v) => {
        const n = parseFloat(v);
        return n >= 0 ? Math.sqrt(n) : '#NUM!';
    },
    POWER: (base, exp) => Math.pow(parseFloat(base) || 0, parseFloat(exp) || 0),
    INT: (v) => Math.floor(parseFloat(v) || 0),
    MOD: (n, d) => (parseFloat(n) || 0) % (parseFloat(d) || 1),

    // Conditional Math
    SUMIF: (range, criteria, sumRange) => {
        const vals = Array.isArray(range) ? range.flat(Infinity) : [range];
        const sumVals = sumRange !== undefined ? (Array.isArray(sumRange) ? sumRange.flat(Infinity) : [sumRange]) : vals;
        let sum = 0;
        vals.forEach((v, idx) => {
            if (matchesCriteria(v, criteria)) {
                const n = parseFloat(sumVals[idx]);
                if (!isNaN(n)) sum += n;
            }
        });
        return sum;
    },
    COUNTIF: (range, criteria) => {
        const vals = Array.isArray(range) ? range.flat(Infinity) : [range];
        return vals.filter(v => matchesCriteria(v, criteria)).length;
    },
    AVERAGEIF: (range, criteria, avgRange) => {
        const vals = Array.isArray(range) ? range.flat(Infinity) : [range];
        const avgVals = avgRange !== undefined ? (Array.isArray(avgRange) ? avgRange.flat(Infinity) : [avgRange]) : vals;
        let sum = 0, count = 0;
        vals.forEach((v, idx) => {
            if (matchesCriteria(v, criteria)) {
                const n = parseFloat(avgVals[idx]);
                if (!isNaN(n)) { sum += n; count++; }
            }
        });
        return count ? Number((sum / count).toFixed(4)) : 0;
    },
    SUMIFS: (sumRange, ...criteriaPairs) => {
        const sVals = Array.isArray(sumRange) ? sumRange.flat(Infinity) : [sumRange];
        const pairs = [];
        for (let i = 0; i < criteriaPairs.length; i += 2) {
            if (i + 1 < criteriaPairs.length) {
                pairs.push({
                    range: Array.isArray(criteriaPairs[i]) ? criteriaPairs[i].flat(Infinity) : [criteriaPairs[i]],
                    crit: criteriaPairs[i + 1]
                });
            }
        }
        let sum = 0;
        for (let i = 0; i < sVals.length; i++) {
            const matchesAll = pairs.every(p => matchesCriteria(p.range[i], p.crit));
            if (matchesAll) {
                const n = parseFloat(sVals[i]);
                if (!isNaN(n)) sum += n;
            }
        }
        return sum;
    },
    COUNTIFS: (...criteriaPairs) => {
        const pairs = [];
        for (let i = 0; i < criteriaPairs.length; i += 2) {
            if (i + 1 < criteriaPairs.length) {
                pairs.push({
                    range: Array.isArray(criteriaPairs[i]) ? criteriaPairs[i].flat(Infinity) : [criteriaPairs[i]],
                    crit: criteriaPairs[i + 1]
                });
            }
        }
        if (!pairs.length) return 0;
        const len = pairs[0].range.length;
        let count = 0;
        for (let i = 0; i < len; i++) {
            if (pairs.every(p => matchesCriteria(p.range[i], p.crit))) count++;
        }
        return count;
    },
    AVERAGEIFS: (avgRange, ...criteriaPairs) => {
        const aVals = Array.isArray(avgRange) ? avgRange.flat(Infinity) : [avgRange];
        const pairs = [];
        for (let i = 0; i < criteriaPairs.length; i += 2) {
            if (i + 1 < criteriaPairs.length) {
                pairs.push({
                    range: Array.isArray(criteriaPairs[i]) ? criteriaPairs[i].flat(Infinity) : [criteriaPairs[i]],
                    crit: criteriaPairs[i + 1]
                });
            }
        }
        let sum = 0;
        let count = 0;
        for (let i = 0; i < aVals.length; i++) {
            if (pairs.every(p => matchesCriteria(p.range[i], p.crit))) {
                const n = parseFloat(aVals[i]);
                if (!isNaN(n)) {
                    sum += n;
                    count++;
                }
            }
        }
        return count ? Number((sum / count).toFixed(4)) : '#DIV/0!';
    },

    // Logical
    IF: (cond, trueVal, falseVal = '') => (Boolean(cond) ? trueVal : falseVal),
    IFS: (...args) => {
        for (let i = 0; i < args.length; i += 2) {
            if (i + 1 < args.length && Boolean(args[i])) {
                return args[i + 1];
            }
        }
        return '#N/A';
    },
    IFERROR: (val, fallback = '') => {
        const s = String(val);
        return s.startsWith('#') ? fallback : val;
    },
    AND: (...args) => args.flat(Infinity).every(v => Boolean(v)),
    OR: (...args) => args.flat(Infinity).some(v => Boolean(v)),
    NOT: (v) => !Boolean(v),

    // Lookups
    VLOOKUP: (lookupVal, table, colIdx, exact = true) => {
        if (!Array.isArray(table) || !table.length) return '#N/A';
        const col = (parseInt(colIdx, 10) || 1) - 1;
        const target = String(lookupVal ?? '').toLowerCase();
        for (const row of table) {
            const rowArr = Array.isArray(row) ? row : [row];
            if (String(rowArr[0] ?? '').toLowerCase() === target) {
                return rowArr[col] !== undefined ? rowArr[col] : '#REF!';
            }
        }
        return '#N/A';
    },
    HLOOKUP: (lookupVal, table, rowIdx, exact = true) => {
        if (!Array.isArray(table) || !table.length) return '#N/A';
        const rIdx = (parseInt(rowIdx, 10) || 1) - 1;
        const target = String(lookupVal ?? '').toLowerCase();
        const firstRow = Array.isArray(table[0]) ? table[0] : table;
        for (let col = 0; col < firstRow.length; col++) {
            if (String(firstRow[col] ?? '').toLowerCase() === target) {
                return table[rIdx] && table[rIdx][col] !== undefined ? table[rIdx][col] : '#REF!';
            }
        }
        return '#N/A';
    },
    INDEX: (table, rowNum, colNum = 1) => {
        if (!Array.isArray(table)) return table;
        const r = (parseInt(rowNum, 10) || 1) - 1;
        const c = (parseInt(colNum, 10) || 1) - 1;
        if (Array.isArray(table[0])) {
            return table[r] && table[r][c] !== undefined ? table[r][c] : '#REF!';
        }
        return table[r] !== undefined ? table[r] : '#REF!';
    },
    MATCH: (lookupVal, range, matchType = 0) => {
        const flat = Array.isArray(range) ? range.flat(Infinity) : [range];
        const target = String(lookupVal ?? '').toLowerCase();
        for (let i = 0; i < flat.length; i++) {
            if (String(flat[i] ?? '').toLowerCase() === target) {
                return i + 1; // 1-based index
            }
        }
        return '#N/A';
    },
    XLOOKUP: (lookupVal, lookupRange, returnRange, notFound = '#N/A') => {
        const lFlat = Array.isArray(lookupRange) ? lookupRange.flat(Infinity) : [lookupRange];
        const rFlat = Array.isArray(returnRange) ? returnRange.flat(Infinity) : [returnRange];
        const target = String(lookupVal ?? '').toLowerCase();
        for (let i = 0; i < lFlat.length; i++) {
            if (String(lFlat[i] ?? '').toLowerCase() === target) {
                return rFlat[i] !== undefined ? rFlat[i] : '#N/A';
            }
        }
        return notFound;
    },

    // String
    CONCATENATE: (...args) => args.flat(Infinity).join(''),
    UPPER: (s) => String(s ?? '').toUpperCase(),
    LOWER: (s) => String(s ?? '').toLowerCase(),
    TRIM: (s) => String(s ?? '').trim(),
    LEN: (s) => String(s ?? '').length,
    LEFT: (s, n = 1) => String(s ?? '').substring(0, parseInt(n, 10) || 1),
    RIGHT: (s, n = 1) => {
        const str = String(s ?? '');
        const len = parseInt(n, 10) || 1;
        return str.substring(Math.max(0, str.length - len));
    },
    MID: (s, start, len) => String(s ?? '').substring((parseInt(start, 10) || 1) - 1, ((parseInt(start, 10) || 1) - 1) + (parseInt(len, 10) || 0)),
    PROPER: (s) => String(s ?? '').replace(/\w\S*/g, w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()),
    SUBSTITUTE: (text, oldText, newText, instanceNum) => {
        const src = String(text ?? '');
        const needle = String(oldText ?? '');
        const repl = String(newText ?? '');
        if (!needle) return src;
        if (!instanceNum) return src.split(needle).join(repl);
        let count = 0;
        const idxTarget = parseInt(instanceNum, 10);
        return src.replace(new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), (m) => {
            count += 1;
            return count === idxTarget ? repl : m;
        });
    },
    TEXTJOIN: (delim = ',', ignoreEmpty = true, ...args) => {
        const flat = args.flat(Infinity);
        const filtered = ignoreEmpty ? flat.filter(v => v !== null && v !== undefined && String(v) !== '') : flat;
        return filtered.map(v => String(v ?? '')).join(String(delim ?? ''));
    },
    FIND: (needle, haystack, startNum = 1) => {
        const pos = String(haystack ?? '').indexOf(String(needle ?? ''), Math.max(0, (parseInt(startNum, 10) || 1) - 1));
        return pos >= 0 ? pos + 1 : '#VALUE!';
    },
    SEARCH: (needle, haystack, startNum = 1) => {
        const pos = String(haystack ?? '').toLowerCase().indexOf(String(needle ?? '').toLowerCase(), Math.max(0, (parseInt(startNum, 10) || 1) - 1));
        return pos >= 0 ? pos + 1 : '#VALUE!';
    },
    TEXT: (val, fmt = '0') => {
        const f = String(fmt || '');
        const num = Number(val);
        if (!isNaN(num) && val !== '' && val !== null && val !== undefined) {
            if (f.includes('%')) {
                const decMatch = f.match(/\.([0#]+)/);
                const dec = decMatch ? decMatch[1].length : 0;
                return `${(num * 100).toFixed(dec)}%`;
            }
            const decMatch = f.match(/\.([0#]+)/);
            const dec = decMatch ? decMatch[1].length : 0;
            if (f.includes(',')) {
                const loc = getActiveLocaleState().numberSystem || getActiveLocaleState().locale || 'en-IN';
                return num.toLocaleString(loc, { minimumFractionDigits: dec, maximumFractionDigits: dec });
            }
            if (/[0#]/.test(f)) {
                return num.toFixed(dec);
            }
        }
        const d = new Date(val);
        if (!isNaN(d.getTime()) && /y|m|d/i.test(f)) {
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            return f.replace(/yyyy/gi, yyyy).replace(/mm/gi, mm).replace(/dd/gi, dd);
        }
        return String(val ?? '');
    },

    // Date & Time
    TODAY: () => formatDateLocale(new Date()),
    NOW: () => formatDateTimeLocale(new Date()),
    DATE: (y, m, d) => {
        const dt = new Date(Date.UTC(Number(y) || 2026, (Number(m) || 1) - 1, Number(d) || 1));
        return isNaN(dt.getTime()) ? '#VALUE!' : dt.toISOString().slice(0, 10);
    },
    YEAR: (val) => {
        const dt = new Date(val);
        return isNaN(dt.getTime()) ? '#VALUE!' : (/^\d{4}-\d{2}-\d{2}$/.test(String(val).trim()) ? dt.getUTCFullYear() : dt.getFullYear());
    },
    MONTH: (val) => {
        const dt = new Date(val);
        return isNaN(dt.getTime()) ? '#VALUE!' : (/^\d{4}-\d{2}-\d{2}$/.test(String(val).trim()) ? dt.getUTCMonth() + 1 : dt.getMonth() + 1);
    },
    DAY: (val) => {
        const dt = new Date(val);
        return isNaN(dt.getTime()) ? '#VALUE!' : (/^\d{4}-\d{2}-\d{2}$/.test(String(val).trim()) ? dt.getUTCDate() : dt.getDate());
    },
    DATEDIF: (start, end, unit = 'D') => {
        const s = new Date(start);
        const e = new Date(end);
        if (isNaN(s.getTime()) || isNaN(e.getTime())) return '#VALUE!';
        const u = String(unit || 'D').toUpperCase();
        if (u === 'D') return Math.round((e.getTime() - s.getTime()) / 86400000);
        if (u === 'M') return (e.getUTCFullYear() - s.getUTCFullYear()) * 12 + (e.getUTCMonth() - s.getUTCMonth());
        if (u === 'Y') return e.getUTCFullYear() - s.getUTCFullYear() - ((e.getUTCMonth() < s.getUTCMonth() || (e.getUTCMonth() === s.getUTCMonth() && e.getUTCDate() < s.getUTCDate())) ? 1 : 0);
        return '#NUM!';
    },
    EOMONTH: (start, months = 0) => {
        const s = new Date(start);
        if (isNaN(s.getTime())) return '#VALUE!';
        const yr = /^\d{4}-\d{2}-\d{2}$/.test(String(start).trim()) ? s.getUTCFullYear() : s.getFullYear();
        const mo = /^\d{4}-\d{2}-\d{2}$/.test(String(start).trim()) ? s.getUTCMonth() : s.getMonth();
        const dt = new Date(Date.UTC(yr, mo + Number(months) + 1, 0));
        return dt.toISOString().slice(0, 10);
    },

    // Financial
    PMT: (rate, nper, pv) => {
        const r = Number(rate) || 0;
        const n = Number(nper) || 1;
        const p = Number(pv) || 0;
        if (n <= 0) return '#NUM!';
        if (r === 0) return Number((-p / n).toFixed(2));
        return Number((-(p * r) / (1 - Math.pow(1 + r, -n))).toFixed(2));
    },
    FV: (rate, nper, pmt, pv = 0) => {
        const r = Number(rate) || 0;
        const n = Number(nper) || 0;
        const pm = Number(pmt) || 0;
        const p = Number(pv) || 0;
        if (r === 0) return Number((-p - pm * n).toFixed(2));
        const factor = Math.pow(1 + r, n);
        return Number((-p * factor - pm * ((factor - 1) / r)).toFixed(2));
    },
    PV: (rate, nper, pmt, fv = 0) => {
        const r = Number(rate) || 0;
        const n = Number(nper) || 0;
        const pm = Number(pmt) || 0;
        const f = Number(fv) || 0;
        if (r === 0) return Number((-f - pm * n).toFixed(2));
        const factor = Math.pow(1 + r, -n);
        return Number(((-pm * (1 - factor) / r) - f * factor).toFixed(2));
    },

    // Trigonometry & Advanced Math
    PI: () => Math.PI,
    LOG: (n, base = 10) => {
        const v = Number(n);
        const b = Number(base) || 10;
        return v > 0 && b > 0 && b !== 1 ? Number((Math.log(v) / Math.log(b)).toFixed(6)) : '#NUM!';
    },
    LN: (n) => (Number(n) > 0 ? Number(Math.log(Number(n)).toFixed(6)) : '#NUM!'),
    EXP: (n) => Number(Math.exp(Number(n) || 0).toFixed(6)),
    SIN: (r) => Number(Math.sin(Number(r) || 0).toFixed(6)),
    COS: (r) => Number(Math.cos(Number(r) || 0).toFixed(6)),
    TAN: (r) => Number(Math.tan(Number(r) || 0).toFixed(6)),
    DEGREES: (r) => Number((((Number(r) || 0) * 180) / Math.PI).toFixed(4)),
    RADIANS: (d) => Number((((Number(d) || 0) * Math.PI) / 180).toFixed(6)),

    // Scientific / Lab Calculations
    SLOPE: (knownYs, knownXs) => {
        const ys = (Array.isArray(knownYs) ? knownYs.flat(Infinity) : [knownYs]).map(Number).filter(n => !isNaN(n));
        const xs = (Array.isArray(knownXs) ? knownXs.flat(Infinity) : [knownXs]).map(Number).filter(n => !isNaN(n));
        const n = Math.min(ys.length, xs.length);
        if (n <= 1) return 0;
        let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
        for (let i = 0; i < n; i++) {
            sumX += xs[i]; sumY += ys[i];
            sumXY += xs[i] * ys[i]; sumX2 += xs[i] * xs[i];
        }
        const denom = (n * sumX2 - sumX * sumX);
        return denom !== 0 ? Number(((n * sumXY - sumX * sumY) / denom).toFixed(5)) : 0;
    },
    INTERCEPT: (knownYs, knownXs) => {
        const ys = (Array.isArray(knownYs) ? knownYs.flat(Infinity) : [knownYs]).map(Number).filter(n => !isNaN(n));
        const xs = (Array.isArray(knownXs) ? knownXs.flat(Infinity) : [knownXs]).map(Number).filter(n => !isNaN(n));
        const n = Math.min(ys.length, xs.length);
        if (n <= 1) return 0;
        let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
        for (let i = 0; i < n; i++) {
            sumX += xs[i]; sumY += ys[i];
            sumXY += xs[i] * ys[i]; sumX2 += xs[i] * xs[i];
        }
        const denom = (n * sumX2 - sumX * sumX);
        const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
        return Number(((sumY - slope * sumX) / n).toFixed(5));
    },
    MOLARITY: (moles, volumeLiters) => {
        const m = parseFloat(moles) || 0;
        const v = parseFloat(volumeLiters) || 1;
        return v !== 0 ? Number((m / v).toFixed(4)) : '#DIV/0!';
    },
    DILUTION: (c1, v1, c2) => {
        const c1Num = parseFloat(c1) || 0;
        const v1Num = parseFloat(v1) || 0;
        const c2Num = parseFloat(c2) || 1;
        return c2Num !== 0 ? Number(((c1Num * v1Num) / c2Num).toFixed(4)) : '#DIV/0!';
    },
    PH: (hConcentration) => {
        const h = parseFloat(hConcentration) || 0;
        return h > 0 ? Number((-Math.log10(h)).toFixed(2)) : '#NUM!';
    }
};

// 4. Tokenizer
export class FormulaTokenizer {
    constructor(input) {
        this.input = input.startsWith('=') ? input.substring(1).trim() : input.trim();
        this.cursor = 0;
    }

    tokenize() {
        const tokens = [];
        while (this.cursor < this.input.length) {
            const ch = this.input[this.cursor];

            // Whitespace
            if (/\s/.test(ch)) {
                this.cursor++;
                continue;
            }

            // Quoted sheet reference ('Sheet Name'!A1 or 'Sheet Name'!A1:B10) OR String literal
            if (ch === '"' || ch === "'") {
                const quote = ch;
                this.cursor++;
                let str = '';
                while (this.cursor < this.input.length && this.input[this.cursor] !== quote) {
                    if (this.input[this.cursor] === '\\' && this.cursor + 1 < this.input.length) {
                        str += this.input[this.cursor + 1];
                        this.cursor += 2;
                    } else {
                        str += this.input[this.cursor];
                        this.cursor++;
                    }
                }
                if (this.cursor < this.input.length && this.input[this.cursor] === quote) {
                    this.cursor++;
                }
                if (quote === "'" && this.cursor < this.input.length && this.input[this.cursor] === '!') {
                    this.cursor++; // consume '!'
                    let refStart = '';
                    while (this.cursor < this.input.length && /[A-Za-z0-9_$]/.test(this.input[this.cursor])) {
                        refStart += this.input[this.cursor];
                        this.cursor++;
                    }
                    if (this.cursor < this.input.length && this.input[this.cursor] === ':') {
                        this.cursor++;
                        let refEnd = '';
                        while (this.cursor < this.input.length && /[A-Za-z0-9_$]/.test(this.input[this.cursor])) {
                            refEnd += this.input[this.cursor];
                            this.cursor++;
                        }
                        tokens.push({
                            type: 'SHEET_RANGE',
                            sheetName: str,
                            start: refStart.replace(/\$/g, '').toUpperCase(),
                            end: refEnd.replace(/\$/g, '').toUpperCase()
                        });
                    } else {
                        tokens.push({
                            type: 'SHEET_CELL',
                            sheetName: str,
                            key: refStart.replace(/\$/g, '').toUpperCase()
                        });
                    }
                    continue;
                }
                tokens.push({ type: 'STRING', value: str });
                continue;
            }

            // Whole-row range ($1:$5 or 2:10) OR Numeric literal
            if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(this.input[this.cursor + 1]))) {
                let numStr = '';
                while (this.cursor < this.input.length && /[0-9.]/.test(this.input[this.cursor])) {
                    numStr += this.input[this.cursor];
                    this.cursor++;
                }
                if (/^[0-9]+$/.test(numStr) && this.cursor < this.input.length && this.input[this.cursor] === ':') {
                    const lookahead = this.input.slice(this.cursor + 1).match(/^(\$?[0-9]+)(?![A-Za-z])/);
                    if (lookahead) {
                        this.cursor += 1 + lookahead[1].length;
                        tokens.push({
                            type: 'RANGE',
                            start: numStr,
                            end: lookahead[1].replace(/\$/g, '')
                        });
                        continue;
                    }
                }
                // Exponential notation like 1.2e-4
                if (this.cursor < this.input.length && /[eE]/.test(this.input[this.cursor])) {
                    numStr += this.input[this.cursor];
                    this.cursor++;
                    if (this.cursor < this.input.length && /[+-]/.test(this.input[this.cursor])) {
                        numStr += this.input[this.cursor];
                        this.cursor++;
                    }
                    while (this.cursor < this.input.length && /[0-9]/.test(this.input[this.cursor])) {
                        numStr += this.input[this.cursor];
                        this.cursor++;
                    }
                }
                tokens.push({ type: 'NUMBER', value: parseFloat(numStr) });
                continue;
            }

            // Cell Coordinate, Range, Sheet Reference, or Function Identifier
            if (/[A-Za-z$]/.test(ch)) {
                let idStr = '';
                while (this.cursor < this.input.length && /[A-Za-z0-9_$.]/.test(this.input[this.cursor])) {
                    idStr += this.input[this.cursor];
                    this.cursor++;
                }

                // Cross-sheet reference e.g. Sheet2!B2 or Sheet2!B2:D10
                if (this.cursor < this.input.length && this.input[this.cursor] === '!') {
                    this.cursor++; // consume '!'
                    let refStart = '';
                    while (this.cursor < this.input.length && /[A-Za-z0-9_$]/.test(this.input[this.cursor])) {
                        refStart += this.input[this.cursor];
                        this.cursor++;
                    }
                    if (this.cursor < this.input.length && this.input[this.cursor] === ':') {
                        this.cursor++;
                        let refEnd = '';
                        while (this.cursor < this.input.length && /[A-Za-z0-9_$]/.test(this.input[this.cursor])) {
                            refEnd += this.input[this.cursor];
                            this.cursor++;
                        }
                        tokens.push({
                            type: 'SHEET_RANGE',
                            sheetName: idStr,
                            start: refStart.replace(/\$/g, '').toUpperCase(),
                            end: refEnd.replace(/\$/g, '').toUpperCase()
                        });
                    } else {
                        tokens.push({
                            type: 'SHEET_CELL',
                            sheetName: idStr,
                            key: refStart.replace(/\$/g, '').toUpperCase()
                        });
                    }
                    continue;
                }

                // Check if followed by ':' for a range e.g. A1:B10
                if (this.cursor < this.input.length && this.input[this.cursor] === ':') {
                    this.cursor++; // consume ':'
                    let endStr = '';
                    while (this.cursor < this.input.length && /[A-Za-z0-9_$]/.test(this.input[this.cursor])) {
                        endStr += this.input[this.cursor];
                        this.cursor++;
                    }
                    tokens.push({ type: 'RANGE', start: idStr.toUpperCase(), end: endStr.toUpperCase() });
                    continue;
                }

                // Check if followed by '(' for a function call
                if (this.cursor < this.input.length && this.input[this.cursor] === '(') {
                    tokens.push({ type: 'FUNC', name: idStr.toUpperCase() });
                    continue;
                }

                // If matches cell coord pattern ($A$1 or A1)
                const cleanCoord = idStr.replace(/\$/g, '').toUpperCase();
                if (/^[A-Z]+[0-9]+$/.test(cleanCoord)) {
                    tokens.push({ type: 'CELL', key: cleanCoord });
                    continue;
                }

                // Boolean constants
                if (cleanCoord === 'TRUE') {
                    tokens.push({ type: 'NUMBER', value: 1 });
                    continue;
                }
                if (cleanCoord === 'FALSE') {
                    tokens.push({ type: 'NUMBER', value: 0 });
                    continue;
                }

                // Identifier (could be a Named Range or plain string)
                tokens.push({ type: 'IDENT', value: idStr });
                continue;
            }

            // Multi-char comparison operators: <=, >=, <>, !=, ==
            const twoChar = this.input.substring(this.cursor, this.cursor + 2);
            if (['<=', '>=', '<>', '!=', '=='].includes(twoChar)) {
                tokens.push({ type: 'OP', value: twoChar });
                this.cursor += 2;
                continue;
            }

            // Single-char operators and punctuation
            if (['+', '-', '*', '/', '%', '^', '&', '<', '>', '=', '(', ')', ','].includes(ch)) {
                tokens.push({ type: 'OP', value: ch });
                this.cursor++;
                continue;
            }

            this.cursor++;
        }
        return tokens;
    }
}

// 5. Recursive Descent Evaluator with Cascading & Cross-Sheet Value Resolution
export class FormulaEvaluator {
    constructor(cells = {}, visited = new Set(), allSheets = [], namedRanges = {}) {
        this.cells = cells;
        this.visited = visited;
        this.allSheets = Array.isArray(allSheets) ? allSheets : [];
        this.namedRanges = namedRanges && typeof namedRanges === 'object' ? namedRanges : {};
    }

    resolveSheetCells(sheetName) {
        if (!sheetName) return this.cells;
        const targetName = String(sheetName).trim().toLowerCase();
        const found = this.allSheets.find(s => String(s?.name || '').trim().toLowerCase() === targetName);
        return found ? (found.cells || {}) : null;
    }

    /**
     * Resolves the evaluated output value of a cell (supports current sheet or cross-sheet lookup).
     * If the cell contains another formula, recursively resolves its value.
     */
    getCellValue(coordKey, targetCells = this.cells, sheetTag = '', { blankAsZero = true } = {}) {
        if (!targetCells) return '#REF!';
        const key = normalizeKey(coordKey);
        const visitKey = sheetTag ? `${sheetTag}!${key}` : key;
        const cell = targetCells[key];
        if (!cell) return blankAsZero ? 0 : '';

        // Circular dependency detection
        if (this.visited.has(visitKey)) {
            return '#CIRCULAR!';
        }

        // Cell has no formula -> return raw value
        if (!cell.formula) {
            if (cell.val === '' || cell.val === null || cell.val === undefined) {
                return blankAsZero ? 0 : '';
            }
            return isNaN(Number(cell.val)) ? cell.val : Number(cell.val);
        }

        // Cell has a formula -> evaluate recursively
        this.visited.add(visitKey);
        const result = evaluateCellFormula(cell.formula, targetCells, new Set(this.visited), this.allSheets, this.namedRanges);
        this.visited.delete(visitKey);

        return typeof result === 'number' && isNaN(result) ? '#NUM!' : result;
    }

    /**
     * Expands range e.g. A1:B3, B:D (whole cols), 2:5 (whole rows), or Sheet2!A1:B3
     * into a 1D array or 2D matrix while keeping blank cells as '' so stats functions skip empties.
     */
    getRangeValues(startKey, endKey, targetCells = this.cells, sheetTag = '') {
        if (!targetCells) return [];
        const sClean = String(startKey || '').trim().toUpperCase().replace(/\$/g, '');
        const eClean = String(endKey || '').trim().toUpperCase().replace(/\$/g, '');

        // Whole-column range (e.g. B:B or B:D)
        if (/^[A-Z]+$/.test(sClean) && /^[A-Z]+$/.test(eClean)) {
            const c1 = colLetterToIndex(sClean);
            const c2 = colLetterToIndex(eClean);
            const minCol = Math.min(c1, c2);
            const maxCol = Math.max(c1, c2);
            const matching = [];
            let maxRowFound = 1;
            Object.keys(targetCells).forEach((k) => {
                const cp = parseCoord(k);
                if (cp && cp.col >= minCol && cp.col <= maxCol) {
                    maxRowFound = Math.max(maxRowFound, cp.row);
                    matching.push(cp);
                }
            });
            if (minCol === maxCol) {
                return matching
                    .sort((a, b) => a.row - b.row)
                    .map((cp) => this.getCellValue(cp.key, targetCells, sheetTag, { blankAsZero: false }));
            }
            const matrix = [];
            for (let r = 1; r <= maxRowFound; r++) {
                const row = [];
                for (let c = minCol; c <= maxCol; c++) {
                    row.push(this.getCellValue(`${indexToColLetter(c)}${r}`, targetCells, sheetTag, { blankAsZero: false }));
                }
                matrix.push(row);
            }
            return matrix;
        }

        // Whole-row range (e.g. 2:2 or 2:5)
        if (/^[0-9]+$/.test(sClean) && /^[0-9]+$/.test(eClean)) {
            const r1 = parseInt(sClean, 10);
            const r2 = parseInt(eClean, 10);
            const minRow = Math.min(r1, r2);
            const maxRow = Math.max(r1, r2);
            const matching = [];
            let maxColFound = 0;
            Object.keys(targetCells).forEach((k) => {
                const cp = parseCoord(k);
                if (cp && cp.row >= minRow && cp.row <= maxRow) {
                    maxColFound = Math.max(maxColFound, cp.col);
                    matching.push(cp);
                }
            });
            if (minRow === maxRow) {
                return matching
                    .sort((a, b) => a.col - b.col)
                    .map((cp) => this.getCellValue(cp.key, targetCells, sheetTag, { blankAsZero: false }));
            }
            const matrix = [];
            for (let r = minRow; r <= maxRow; r++) {
                const row = [];
                for (let c = 0; c <= maxColFound; c++) {
                    row.push(this.getCellValue(`${indexToColLetter(c)}${r}`, targetCells, sheetTag, { blankAsZero: false }));
                }
                matrix.push(row);
            }
            return matrix;
        }

        const p1 = parseCoord(sClean);
        const p2 = parseCoord(eClean);
        if (!p1 || !p2) return [];

        const minRow = Math.min(p1.row, p2.row);
        const maxRow = Math.max(p1.row, p2.row);
        const minCol = Math.min(p1.col, p2.col);
        const maxCol = Math.max(p1.col, p2.col);

        // If single row or single column, return 1D array
        if (minRow === maxRow || minCol === maxCol) {
            const values = [];
            for (let r = minRow; r <= maxRow; r++) {
                for (let c = minCol; c <= maxCol; c++) {
                    const key = `${indexToColLetter(c)}${r}`;
                    values.push(this.getCellValue(key, targetCells, sheetTag, { blankAsZero: false }));
                }
            }
            return values;
        }

        // If multiple rows and columns, return 2D matrix
        const matrix = [];
        for (let r = minRow; r <= maxRow; r++) {
            const row = [];
            for (let c = minCol; c <= maxCol; c++) {
                const key = `${indexToColLetter(c)}${r}`;
                row.push(this.getCellValue(key, targetCells, sheetTag, { blankAsZero: false }));
            }
            matrix.push(row);
        }
        return matrix;
    }

    /**
     * Evaluates a token stream using recursive descent
     */
    evaluateTokens(tokens) {
        let cursor = 0;
        const peek = () => tokens[cursor];
        const consume = (expectedVal = null) => {
            const tok = tokens[cursor];
            if (expectedVal && tok?.value !== expectedVal) {
                throw new Error('#SYNTAX!');
            }
            cursor++;
            return tok;
        };

        const isError = (v) => typeof v === 'string' && v.startsWith('#');

        // Comparison Expression: expr (= | <> | < | <= | > | >=) expr
        const parseComparison = () => {
            let left = parseConcatenation();
            if (isError(left)) return left;

            while (cursor < tokens.length) {
                const tok = peek();
                if (tok?.type === 'OP' && ['=', '<>', '!=', '==', '<', '<=', '>', '>='].includes(tok.value)) {
                    consume();
                    const right = parseConcatenation();
                    if (isError(right)) return right;

                    const op = tok.value;
                    if (op === '=' || op === '==') left = left == right ? 1 : 0;
                    else if (op === '<>' || op === '!=') left = left != right ? 1 : 0;
                    else if (op === '<') left = left < right ? 1 : 0;
                    else if (op === '<=') left = left <= right ? 1 : 0;
                    else if (op === '>') left = left > right ? 1 : 0;
                    else if (op === '>=') left = left >= right ? 1 : 0;
                } else {
                    break;
                }
            }
            return left;
        };

        // Concatenation: term & term
        const parseConcatenation = () => {
            let left = parseAddSub();
            if (isError(left)) return left;

            while (cursor < tokens.length) {
                const tok = peek();
                if (tok?.type === 'OP' && tok.value === '&') {
                    consume();
                    const right = parseAddSub();
                    if (isError(right)) return right;
                    left = String(left ?? '') + String(right ?? '');
                } else {
                    break;
                }
            }
            return left;
        };

        // Addition & Subtraction: term (+ | -) term
        const parseAddSub = () => {
            let left = parseMulDiv();
            if (isError(left)) return left;

            while (cursor < tokens.length) {
                const tok = peek();
                if (tok?.type === 'OP' && (tok.value === '+' || tok.value === '-')) {
                    consume();
                    const right = parseMulDiv();
                    if (isError(right)) return right;
                    const n1 = parseFloat(left) || 0;
                    const n2 = parseFloat(right) || 0;
                    left = tok.value === '+' ? n1 + n2 : n1 - n2;
                } else {
                    break;
                }
            }
            return left;
        };

        // Multiplication, Division, Modulo: power (* | / | %) power
        const parseMulDiv = () => {
            let left = parsePower();
            if (isError(left)) return left;

            while (cursor < tokens.length) {
                const tok = peek();
                if (tok?.type === 'OP' && (tok.value === '*' || tok.value === '/' || tok.value === '%')) {
                    consume();
                    const right = parsePower();
                    if (isError(right)) return right;
                    const n1 = parseFloat(left) || 0;
                    const n2 = parseFloat(right) || 0;

                    if (tok.value === '*') {
                        left = n1 * n2;
                    } else if (tok.value === '/') {
                        if (n2 === 0) return '#DIV/0!';
                        left = n1 / n2;
                    } else if (tok.value === '%') {
                        if (n2 === 0) return '#DIV/0!';
                        left = n1 % n2;
                    }
                } else {
                    break;
                }
            }
            return left;
        };

        // Exponentiation: unary ^ unary
        const parsePower = () => {
            let left = parseUnary();
            if (isError(left)) return left;

            while (cursor < tokens.length) {
                const tok = peek();
                if (tok?.type === 'OP' && tok.value === '^') {
                    consume();
                    const right = parseUnary();
                    if (isError(right)) return right;
                    left = Math.pow(parseFloat(left) || 0, parseFloat(right) || 0);
                } else {
                    break;
                }
            }
            return left;
        };

        // Unary: (+ | -) factor
        const parseUnary = () => {
            const tok = peek();
            if (tok?.type === 'OP' && (tok.value === '+' || tok.value === '-')) {
                consume();
                const val = parseUnary();
                if (isError(val)) return val;
                return tok.value === '-' ? -(parseFloat(val) || 0) : +(parseFloat(val) || 0);
            }
            return parsePrimary();
        };

        // Primary: NUMBER, STRING, CELL, RANGE, FUNC, (expression)
        const parsePrimary = () => {
            const tok = peek();
            if (!tok) return 0;

            if (tok.type === 'NUMBER' || tok.type === 'STRING') {
                consume();
                return tok.value;
            }

            if (tok.type === 'IDENT') {
                consume();
                const nrKey = String(tok.value || '').trim().toUpperCase();
                const namedSpec = this.namedRanges[nrKey] || this.namedRanges[tok.value];
                if (namedSpec) {
                    const specSheet = typeof namedSpec === 'object' ? namedSpec.sheetName : '';
                    let rawRef = typeof namedSpec === 'string' ? namedSpec : String(namedSpec.range || '');
                    let targetSheetName = specSheet;
                    if (rawRef.includes('!')) {
                        const bangIdx = rawRef.indexOf('!');
                        targetSheetName = rawRef.slice(0, bangIdx).replace(/^'|'$/g, '');
                        rawRef = rawRef.slice(bangIdx + 1);
                    }
                    const targetCells = targetSheetName ? this.resolveSheetCells(targetSheetName) : this.cells;
                    const ref = rawRef.trim().toUpperCase().replace(/\$/g, '');
                    if (ref.includes(':')) {
                        const [s, e] = ref.split(':');
                        return this.getRangeValues(s, e, targetCells, targetSheetName || '');
                    }
                    return this.getCellValue(ref, targetCells, targetSheetName || '');
                }
                return tok.value;
            }

            if (tok.type === 'CELL') {
                consume();
                return this.getCellValue(tok.key);
            }

            if (tok.type === 'RANGE') {
                consume();
                return this.getRangeValues(tok.start, tok.end);
            }

            if (tok.type === 'SHEET_CELL') {
                consume();
                const sheetCells = this.resolveSheetCells(tok.sheetName);
                return this.getCellValue(tok.key, sheetCells, tok.sheetName);
            }

            if (tok.type === 'SHEET_RANGE') {
                consume();
                const sheetCells = this.resolveSheetCells(tok.sheetName);
                return this.getRangeValues(tok.start, tok.end, sheetCells, tok.sheetName);
            }

            // Function invocation
            if (tok.type === 'FUNC') {
                const funcName = tok.name;
                consume();
                const args = [];
                if (peek()?.type === 'OP' && peek()?.value === '(') {
                    consume('(');
                    if (!(peek()?.type === 'OP' && peek()?.value === ')')) {
                        while (cursor < tokens.length) {
                            args.push(parseComparison());
                            const nextTok = peek();
                            if (nextTok?.type === 'OP' && nextTok.value === ',') {
                                consume(',');
                            } else if (nextTok?.type === 'OP' && nextTok.value === ')') {
                                break;
                            } else {
                                break;
                            }
                        }
                    }
                    if (peek()?.type === 'OP' && peek()?.value === ')') {
                        consume(')');
                    }
                }

                // Look up function implementation
                const fn = EXCEL_FUNCTIONS[funcName];
                if (!fn) return '#NAME?';
                try {
                    return fn(...args);
                } catch {
                    return '#VALUE!';
                }
            }

            // Parenthesized expression
            if (tok.type === 'OP' && tok.value === '(') {
                consume('(');
                const expr = parseComparison();
                if (peek()?.type === 'OP' && peek()?.value === ')') {
                    consume(')');
                }
                return expr;
            }

            consume();
            return 0;
        };

        const finalResult = parseComparison();
        if (typeof finalResult === 'number') {
            if (isNaN(finalResult)) return '#NUM!';
            if (!isFinite(finalResult)) return finalResult > 0 ? '#INF!' : '#-INF!';
            return Number(Math.round(finalResult * 1e8) / 1e8);
        }
        return finalResult;
    }
}

/**
 * Public evaluation entry point (supports single-sheet, cross-sheet & named-range references)
 */
export function evaluateCellFormula(formulaStr, cells = {}, visited = new Set(), allSheets = [], namedRanges = {}) {
    if (!formulaStr || !String(formulaStr).startsWith('=')) {
        return formulaStr;
    }
    try {
        const tokenizer = new FormulaTokenizer(String(formulaStr));
        const tokens = tokenizer.tokenize();
        if (!tokens.length) return '';
        const evaluator = new FormulaEvaluator(cells, visited, allSheets, namedRanges);
        return evaluator.evaluateTokens(tokens);
    } catch {
        return '#ERROR!';
    }
}

// 6. Reactive Dependency Graph (DAG) for Single-Sheet & Cross-Sheet Cascading Updates
export class SheetDependencyGraph {
    constructor() {
        // Map: cellKey (or sheet!cellKey) -> Set of referenced keys
        this.dependencies = new Map();
        // Map: cellKey (or sheet!cellKey) -> Set of dependent keys
        this.dependents = new Map();
        // Cross-sheet workbook DAG maps ('SheetName!A1')
        this.wbDependencies = new Map();
        this.wbDependents = new Map();
    }

    /**
     * Extracts all referenced cell keys and range cell keys from a formula
     */
    extractReferences(formula, defaultSheetPrefix = '') {
        if (!formula || typeof formula !== 'string' || !formula.startsWith('=')) return [];
        const refs = new Set();
        const tokenizer = new FormulaTokenizer(formula);
        const tokens = tokenizer.tokenize();

        const addKey = (prefix, key) => {
            refs.add(prefix ? `${prefix}!${key}` : key);
        };

        tokens.forEach(tok => {
            if (tok.type === 'CELL') {
                addKey(defaultSheetPrefix, normalizeKey(tok.key));
            } else if (tok.type === 'RANGE') {
                const p1 = parseCoord(tok.start);
                const p2 = parseCoord(tok.end);
                if (p1 && p2) {
                    const minR = Math.min(p1.row, p2.row);
                    const maxR = Math.max(p1.row, p2.row);
                    const minC = Math.min(p1.col, p2.col);
                    const maxC = Math.max(p1.col, p2.col);
                    for (let r = minR; r <= maxR; r++) {
                        for (let c = minC; c <= maxC; c++) {
                            addKey(defaultSheetPrefix, `${indexToColLetter(c)}${r}`);
                        }
                    }
                }
            } else if (tok.type === 'SHEET_CELL') {
                addKey(String(tok.sheetName).trim().toLowerCase(), normalizeKey(tok.key));
            } else if (tok.type === 'SHEET_RANGE') {
                const sPrefix = String(tok.sheetName).trim().toLowerCase();
                const p1 = parseCoord(tok.start);
                const p2 = parseCoord(tok.end);
                if (p1 && p2) {
                    const minR = Math.min(p1.row, p2.row);
                    const maxR = Math.max(p1.row, p2.row);
                    const minC = Math.min(p1.col, p2.col);
                    const maxC = Math.max(p1.col, p2.col);
                    for (let r = minR; r <= maxR; r++) {
                        for (let c = minC; c <= maxC; c++) {
                            addKey(sPrefix, `${indexToColLetter(c)}${r}`);
                        }
                    }
                }
            }
        });
        return Array.from(refs);
    }

    updateWorkbookCellFormula(sheetName, cellKey, formula) {
        const normSheet = String(sheetName || 'Sheet1').trim().toLowerCase();
        const fullKey = `${normSheet}!${normalizeKey(cellKey)}`;
        const oldDeps = this.wbDependencies.get(fullKey) || new Set();
        oldDeps.forEach(depKey => {
            this.wbDependents.get(depKey)?.delete(fullKey);
        });

        if (!formula || !formula.startsWith('=')) {
            this.wbDependencies.delete(fullKey);
            return;
        }

        const newDeps = new Set(this.extractReferences(formula, normSheet));
        this.wbDependencies.set(fullKey, newDeps);
        newDeps.forEach(depKey => {
            if (!this.wbDependents.has(depKey)) {
                this.wbDependents.set(depKey, new Set());
            }
            this.wbDependents.get(depKey).add(fullKey);
        });
    }

    rebuildWorkbook(sheets = []) {
        this.wbDependencies.clear();
        this.wbDependents.clear();
        (sheets || []).forEach(sh => {
            const sName = sh?.name || 'Sheet1';
            Object.entries(sh?.cells || {}).forEach(([key, cell]) => {
                if (cell?.formula) {
                    this.updateWorkbookCellFormula(sName, key, cell.formula);
                }
            });
        });
    }

    getWorkbookRecalculationOrder(sheetName, changedCellKey) {
        const normSheet = String(sheetName || 'Sheet1').trim().toLowerCase();
        const fullStart = `${normSheet}!${normalizeKey(changedCellKey)}`;
        const order = [];
        const visited = new Set();
        const inProgress = new Set();

        const visit = (key) => {
            if (inProgress.has(key) || visited.has(key)) return;
            inProgress.add(key);
            const children = this.wbDependents.get(key) || new Set();
            children.forEach(childKey => visit(childKey));
            inProgress.delete(key);
            visited.add(key);
            if (key !== fullStart) {
                const bang = key.indexOf('!');
                order.push({
                    sheetNameLower: bang !== -1 ? key.slice(0, bang) : normSheet,
                    cellKey: bang !== -1 ? key.slice(bang + 1) : key
                });
            }
        };

        visit(fullStart);
        return order.reverse();
    }

    /**
     * Registers or updates a cell's formula dependencies
     */
    updateCellFormula(cellKey, formula) {
        const normKey = normalizeKey(cellKey);
        // Clear previous dependencies
        const oldDeps = this.dependencies.get(normKey) || new Set();
        oldDeps.forEach(depKey => {
            this.dependents.get(depKey)?.delete(normKey);
        });

        if (!formula || !formula.startsWith('=')) {
            this.dependencies.delete(normKey);
            return;
        }

        const newDeps = new Set(this.extractReferences(formula));
        this.dependencies.set(normKey, newDeps);

        newDeps.forEach(depKey => {
            if (!this.dependents.has(depKey)) {
                this.dependents.set(depKey, new Set());
            }
            this.dependents.get(depKey).add(normKey);
        });
    }

    /**
     * Rebuilds graph from entire sheet cells map
     */
    rebuild(cells = {}) {
        this.dependencies.clear();
        this.dependents.clear();
        Object.entries(cells).forEach(([key, cell]) => {
            if (cell?.formula) {
                this.updateCellFormula(key, cell.formula);
            }
        });
    }

    /**
     * Returns an array of cell keys in topological recalculation order
     * that are affected when changedCellKey is updated.
     */
    getRecalculationOrder(changedCellKey) {
        const normKey = normalizeKey(changedCellKey);
        const order = [];
        const visited = new Set();
        const inProgress = new Set();

        const visit = (key) => {
            if (inProgress.has(key)) return; // Cycle guard
            if (visited.has(key)) return;

            inProgress.add(key);
            const children = this.dependents.get(key) || new Set();
            children.forEach(childKey => visit(childKey));
            inProgress.delete(key);

            visited.add(key);
            if (key !== normKey) {
                order.push(key);
            }
        };

        visit(normKey);
        return order.reverse(); // Downstream dependency order
    }
}
