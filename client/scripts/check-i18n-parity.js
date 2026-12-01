#!/usr/bin/env node
/**
 * Validates 100% translation key and {{placeholder}} parity across all supported languages and namespaces.
 */
const fs = require('fs');
const path = require('path');

const LOCALES_DIR = path.join(__dirname, '..', 'public', 'locales');
const NAMESPACES = ['common', 'office', 'academic', 'admin'];
const EXPECTED_LANGS = ['en', 'hi', 'bn', 'te', 'mr', 'ta', 'gu', 'kn', 'ml', 'or', 'pa', 'as', 'sa', 'ur', 'ne', 'fr', 'es'];

function flatten(obj, prefix = '') {
    const res = {};
    for (const [k, v] of Object.entries(obj || {})) {
        const key = prefix ? `${prefix}.${k}` : k;
        if (v && typeof v === 'object' && !Array.isArray(v)) {
            Object.assign(res, flatten(v, key));
        } else {
            res[key] = v;
        }
    }
    return res;
}

function extractPlaceholders(str) {
    if (typeof str !== 'string') return [];
    const matches = str.match(/\{\{[^}]+\}\}/g) || [];
    return [...new Set(matches)].sort();
}

let errors = 0;
let checkedFiles = 0;

for (const ns of NAMESPACES) {
    const enPath = path.join(LOCALES_DIR, 'en', `${ns}.json`);
    if (!fs.existsSync(enPath)) {
        console.error(`[FAIL] Missing base file: ${enPath}`);
        errors++;
        continue;
    }
    const enFlat = flatten(JSON.parse(fs.readFileSync(enPath, 'utf8')));
    const enKeys = Object.keys(enFlat);

    for (const lang of EXPECTED_LANGS) {
        const filePath = path.join(LOCALES_DIR, lang, `${ns}.json`);
        if (!fs.existsSync(filePath)) {
            console.error(`[FAIL] Missing file: ${lang}/${ns}.json`);
            errors++;
            continue;
        }
        checkedFiles++;
        let parsed;
        try {
            parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        } catch (err) {
            console.error(`[FAIL] Invalid JSON in ${lang}/${ns}.json: ${err.message}`);
            errors++;
            continue;
        }
        const flat = flatten(parsed);
        const missing = enKeys.filter((k) => !(k in flat));
        const extra = Object.keys(flat).filter((k) => !(k in enFlat));
        const empty = enKeys.filter((k) => k in flat && (!flat[k] || String(flat[k]).trim() === '' || String(flat[k]).trim() === '0'));

        if (missing.length) {
            console.error(`[FAIL] ${lang}/${ns}.json missing ${missing.length} keys: ${missing.join(', ')}`);
            errors += missing.length;
        }
        if (extra.length) {
            console.error(`[FAIL] ${lang}/${ns}.json has ${extra.length} extra keys: ${extra.join(', ')}`);
            errors += extra.length;
        }
        if (empty.length) {
            console.error(`[FAIL] ${lang}/${ns}.json has ${empty.length} empty values: ${empty.join(', ')}`);
            errors += empty.length;
        }
        for (const k of enKeys) {
            if (!(k in flat)) continue;
            const enVars = extractPlaceholders(enFlat[k]);
            const langVars = extractPlaceholders(flat[k]);
            if (JSON.stringify(enVars) !== JSON.stringify(langVars)) {
                console.error(`[FAIL] ${lang}/${ns}.json key "${k}" placeholder mismatch: expected ${JSON.stringify(enVars)}, got ${JSON.stringify(langVars)}`);
                errors++;
            }
        }
    }
}

if (errors > 0) {
    console.error(`\ni18n parity check FAILED with ${errors} issue(s) across ${checkedFiles} files.`);
    process.exit(1);
}

console.log(`i18n parity check PASSED: ${EXPECTED_LANGS.length} languages x ${NAMESPACES.length} namespaces (${checkedFiles} files), 0 errors.`);
