const express = require('express');
const router = express.Router();
const prisma = require('../config/database');
const { authenticate, optionalAuth } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const documentConverter = require('../services/documentConverter.service');
const { htmlToMarkdown, buildDocxBuffer } = require('../utils/officeDocBlocks');
const { buildPptxBuffer, parsePptxBuffer } = require('../utils/pptxBuilder');
const {
    ensureOfficeCollabSchema,
    canAccessOfficeDoc,
    resolveOfficeDocPermission
} = require('../utils/officePermissions');
const { applySheetPatches } = require('../utils/sheetDeltaPatch');
const {
    resolveAuthorInfo,
    normalizeContent,
    computeWorkbookDiff,
    shouldCreateNewRevisionSnapshot,
    mergeRevisionDiffMeta
} = require('../utils/officeVersionDiff');

/**
 * Records or coalesces an automatic collaborative revision checkpoint plus granular
 * per-collaborator change event without throwing if called inside lightweight mocks.
 */
async function recordDocumentRevisionCheckpoint(db, {
    docId,
    prevContent,
    nextContent,
    authorInfo,
    actionType = 'edit',
    forceNew = false,
    versionName = null,
    isNamed = false,
    isAuto = true,
    changeSummary = null
}) {
    try {
        const diff = computeWorkbookDiff(prevContent, nextContent, authorInfo);
        if (!diff.hasChanges && !forceNew) return null;

        const latestRows = await Promise.resolve(db.$queryRawUnsafe(`
            SELECT "id", "author_id", "author_name", "author_color", "version_number",
                   "is_named", "collaborator_ids", "diff_meta", "change_summary", "created_at"
            FROM "office_document_revisions"
            WHERE "document_id" = $1::uuid
            ORDER BY "version_number" DESC
            LIMIT 1
        `, docId)).catch(() => null);

        if (!Array.isArray(latestRows)) {
            return null;
        }

        const latestRev = latestRows[0] || null;
        const decision = shouldCreateNewRevisionSnapshot(latestRev, authorInfo, diff, {
            forceNew: forceNew || isNamed
        });

        const baseMeta = {
            summary: changeSummary || diff.summary,
            sheetsAffected: diff.sheetsAffected,
            stats: diff.stats,
            authors: diff.authors,
            sampleChanges: diff.changedCells.slice(0, 80)
        };

        let revision = null;
        let createdNew = false;

        if (decision.createNew) {
            createdNew = true;
            const nextVer = (Number(latestRev?.version_number) || 0) + 1;
            const cleanName = versionName ? String(versionName).trim().slice(0, 180) : null;
            const revRows = await Promise.resolve(db.$queryRawUnsafe(`
                INSERT INTO "office_document_revisions" (
                    "id", "document_id", "author_id", "version_number", "version_name",
                    "is_named", "is_auto", "author_name", "author_color",
                    "collaborator_ids", "diff_meta", "snapshot", "change_summary", "created_at"
                ) VALUES (
                    gen_random_uuid(), $1::uuid, $2::uuid, $3, $4,
                    $5, $6, $7, $8,
                    $9::jsonb, $10::jsonb, $11::jsonb, $12, NOW()
                )
                RETURNING "id", "document_id", "author_id", "version_number", "version_name",
                          "is_named", "is_auto", "author_name", "author_color",
                          "collaborator_ids", "diff_meta", "change_summary", "created_at"
            `,
                docId,
                authorInfo?.authorId || null,
                nextVer,
                cleanName,
                Boolean(isNamed || cleanName),
                Boolean(isAuto),
                authorInfo?.authorName || 'Collaborator',
                authorInfo?.authorColor || '#2563eb',
                JSON.stringify(diff.authors || []),
                JSON.stringify(baseMeta),
                JSON.stringify(nextContent || {}),
                changeSummary || diff.summary || `Version ${nextVer}`
            )).catch(() => null);
            revision = Array.isArray(revRows) ? revRows[0] : null;
        } else if (latestRev) {
            const merged = mergeRevisionDiffMeta(
                latestRev.diff_meta,
                latestRev.collaborator_ids,
                authorInfo,
                diff
            );
            const updRows = await Promise.resolve(db.$queryRawUnsafe(`
                UPDATE "office_document_revisions" SET
                    "snapshot" = $1::jsonb,
                    "collaborator_ids" = $2::jsonb,
                    "diff_meta" = $3::jsonb,
                    "change_summary" = $4
                WHERE "id" = $5::uuid
                RETURNING "id", "document_id", "author_id", "version_number", "version_name",
                          "is_named", "is_auto", "author_name", "author_color",
                          "collaborator_ids", "diff_meta", "change_summary", "created_at"
            `,
                JSON.stringify(nextContent || {}),
                JSON.stringify(merged.collaboratorIds),
                JSON.stringify(merged.diffMeta),
                changeSummary || merged.diffMeta.summary || latestRev.change_summary,
                latestRev.id
            )).catch(() => null);
            revision = Array.isArray(updRows) ? updRows[0] : latestRev;
        }

        let event = null;
        if (revision?.id && diff.hasChanges) {
            const evRows = await Promise.resolve(db.$queryRawUnsafe(`
                INSERT INTO "office_document_change_events" (
                    "id", "document_id", "revision_id", "author_id", "author_name",
                    "author_color", "sheet_name", "action_type", "cell_range",
                    "cells_changed", "summary", "created_at"
                ) VALUES (
                    gen_random_uuid(), $1::uuid, $2::uuid, $3::uuid, $4,
                    $5, $6, $7, $8,
                    $9::jsonb, $10, NOW()
                )
                RETURNING "id", "document_id", "revision_id", "author_id", "author_name",
                          "author_color", "sheet_name", "action_type", "cell_range", "summary", "created_at"
            `,
                docId,
                revision.id,
                authorInfo?.authorId || null,
                authorInfo?.authorName || 'Collaborator',
                authorInfo?.authorColor || '#2563eb',
                diff.sheetsAffected[0] || 'Sheet1',
                actionType,
                diff.cellRange,
                JSON.stringify((diff.changedCells || []).slice(0, 60)),
                changeSummary || diff.summary
            )).catch(() => null);
            event = Array.isArray(evRows) ? evRows[0] : null;
        }

        return revision ? { revision, createdNew, event, diff } : null;
    } catch (err) {
        console.warn('[OfficeRevisions] Auto-checkpoint error:', err.message);
        return null;
    }
}
const mammoth = require('mammoth');
const XLSX = require('xlsx');
const ExcelJS = require('exceljs');
const PDFKit = require('pdfkit');
const crypto = require('crypto');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 100 * 1024 * 1024 } // 100MB limit
});

const SUBFOLDERS = [
    'Word Documents',
    'Excel Spreadsheets',
    'Presentations (Slides)',
    'PDF Documents',
    'Procurement Files',
    'Images',
    'Audio',
    'Video',
    'Signatures',
    'Zip Archives',
    'Compressed',
    'extract_og'
];

const OFFICE_MEDIA_DIR = path.join(__dirname, '../../uploads/office-media');
const UPLOADS_ROOT_DIR = path.join(__dirname, '../../uploads');

function ensureDirExists(dirPath) {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
    }
}

function toArgb(hexStr, fallback = null) {
    if (!hexStr || typeof hexStr !== 'string') return fallback;
    const m = hexStr.match(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/);
    if (!m) return fallback;
    let h = m[1].toUpperCase();
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    return `FF${h}`;
}

function parseBorderSpec(specStr) {
    if (!specStr || typeof specStr !== 'string') return undefined;
    const style = /2px|3px|thick/i.test(specStr) ? 'medium' : /double/i.test(specStr) ? 'double' : 'thin';
    const color = toArgb(specStr, 'FF64748B');
    return { style, color: { argb: color } };
}

function encodeExcelHeaderFooterZone(zone = {}, ctx = {}) {
    if (!zone) return '';
    const sub = (s) => String(s || '')
        .replace(/&\[Title\]/gi, ctx.title || '')
        .replace(/&\[School\]/gi, ctx.schoolName || '')
        .replace(/&\[Author\]/gi, ctx.authorName || '')
        .replace(/&\[Page\]/gi, '&P')
        .replace(/&\[Pages\]/gi, '&N')
        .replace(/&\[Date\]/gi, '&D')
        .replace(/&\[Time\]/gi, '&T')
        .replace(/&\[(Sheet|Tab)\]/gi, '&A');
    const l = sub(zone.left);
    const c = sub(zone.center);
    const r = sub(zone.right);
    if (!l && !c && !r) return '';
    return `${l ? `&L${l}` : ''}${c ? `&C${c}` : ''}${r ? `&R${r}` : ''}`;
}

const CURRENCY_NUMFMT_MAP = {
    INR: '₹#,##0.00',
    USD: '$#,##0.00',
    EUR: '€#,##0.00',
    GBP: '£#,##0.00',
    AED: '"AED "#,##0.00',
    JPY: '¥#,##0',
    CAD: '"C$"#,##0.00',
    AUD: '"A$"#,##0.00',
    SGD: '"S$"#,##0.00'
};

/**
 * Generates an ExcelJS .xlsx buffer preserving cell values, formulas, fills,
 * fonts, alignments, borders, merges, column widths, row heights, frozen panes,
 * and Page Setup / 3-zone Headers & Footers.
 */
async function buildExcelJsBuffer(sheets = [], options = {}) {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'LabSheets Office Suite';
    workbook.created = new Date();
    const list = Array.isArray(sheets) && sheets.length > 0 ? sheets : [{ name: 'Sheet1', cells: {} }];
    const ps = options.printSettings || {};
    const hf = options.headerFooter?.excel || options.headerFooter || {};
    const defaultPaperSize = ps.pageSize || options.paperSize || options.localeContext?.paperSize || 'A4';
    const defaultCurrency = String(options.currency || options.localeContext?.currency || 'INR').toUpperCase();
    const ctx = {
        title: options.title || '',
        schoolName: options.schoolName || '',
        authorName: options.authorName || ''
    };

    list.forEach((sh, idx) => {
        const safeName = String(sh.name || `Sheet${idx + 1}`).replace(/[\\/?*[\]:]/g, '_').slice(0, 31) || `Sheet${idx + 1}`;
        const wsOpts = {
            pageSetup: {
                paperSize: defaultPaperSize === 'Letter' ? 1 : defaultPaperSize === 'Legal' ? 5 : 9,
                orientation: ps.orientation === 'landscape' ? 'landscape' : 'portrait',
                fitToPage: ps.scaleMode === 'fit-page' || ps.scaleMode === 'fit-cols',
                fitToWidth: ps.scaleMode === 'fit-cols' || ps.scaleMode === 'fit-page' ? 1 : 0,
                fitToHeight: ps.scaleMode === 'fit-page' ? 1 : 0,
                showGridLines: ps.printGridlines !== false,
                showRowColHeaders: Boolean(ps.printRowColHeaders)
            }
        };
        const freezeRows = Number(options.freezeRows ?? (options.freezeHeader ? 1 : 0)) || 0;
        const freezeCols = Number(options.freezeCols ?? (options.freezeCol ? 1 : 0)) || 0;
        if (freezeRows > 0 || freezeCols > 0) {
            wsOpts.views = [{
                state: 'frozen',
                ySplit: freezeRows,
                xSplit: freezeCols
            }];
        }

        const ws = workbook.addWorksheet(safeName, wsOpts);

        // Apply custom column widths
        Object.entries(sh.colWidths || {}).forEach(([colKey, pxWidth]) => {
            const match = /^[A-Z]+$/i.exec(String(colKey));
            if (match) {
                const decoded = XLSX.utils.decode_col(match[0].toUpperCase());
                const colObj = ws.getColumn(decoded + 1);
                colObj.width = Math.max(8, Math.round(Number(pxWidth) / 7.5));
            }
        });

        // Apply custom row heights
        Object.entries(sh.rowHeights || {}).forEach(([rowKey, pxHeight]) => {
            const rNum = parseInt(rowKey, 10);
            if (rNum >= 1) {
                ws.getRow(rNum).height = Math.max(15, Math.round(Number(pxHeight) * 0.75));
            }
        });

        // Configure Header / Footer
        const oddH = encodeExcelHeaderFooterZone(hf.header || {}, ctx);
        const oddF = encodeExcelHeaderFooterZone(hf.footer || {}, ctx);
        const firstH = encodeExcelHeaderFooterZone(hf.firstHeader || {}, ctx);
        const firstF = encodeExcelHeaderFooterZone(hf.firstFooter || {}, ctx);
        const evenH = encodeExcelHeaderFooterZone(hf.evenHeader || {}, ctx);
        const evenF = encodeExcelHeaderFooterZone(hf.evenFooter || {}, ctx);
        if (oddH || oddF || firstH || firstF || evenH || evenF) {
            ws.headerFooter = {
                differentFirst: Boolean(hf.differentFirstPage),
                differentOddEven: Boolean(hf.differentOddEven),
                oddHeader: oddH || undefined,
                oddFooter: oddF || undefined,
                firstHeader: firstH || undefined,
                firstFooter: firstF || undefined,
                evenHeader: evenH || undefined,
                evenFooter: evenF || undefined
            };
        }

        const cells = sh.cells || {};
        const pendingMerges = [];

        Object.entries(cells).forEach(([rawKey, cellData]) => {
            if (!cellData || cellData.mergedInto || cellData.isMergedChild) return;
            const key = String(rawKey).toUpperCase().replace(/\$/g, '');
            if (!/^[A-Z]+[0-9]+$/.test(key)) return;

            const cell = ws.getCell(key);
            const rawVal = cellData.val !== undefined ? cellData.val : cellData.value;
            let typedVal = rawVal;
            if (typeof rawVal !== 'number' && typeof rawVal !== 'boolean' && rawVal !== '' && rawVal !== null && rawVal !== undefined && !cellData.formula && !isNaN(Number(rawVal))) {
                typedVal = Number(rawVal);
            }

            if (cellData.formula && String(cellData.formula).startsWith('=')) {
                cell.value = {
                    formula: String(cellData.formula).slice(1),
                    result: typedVal !== '' && typedVal !== undefined ? typedVal : undefined
                };
            } else {
                cell.value = typedVal ?? '';
            }

            const fontColor = toArgb(cellData.color);
            const fontSpec = {};
            if (cellData.bold) fontSpec.bold = true;
            if (cellData.italic) fontSpec.italic = true;
            if (cellData.underline) fontSpec.underline = true;
            if (cellData.strike) fontSpec.strike = true;
            if (fontColor) fontSpec.color = { argb: fontColor };
            if (cellData.fontFamily) fontSpec.name = cellData.fontFamily;
            if (cellData.fontSize) fontSpec.size = Number(cellData.fontSize) || 11;
            if (Object.keys(fontSpec).length > 0) cell.font = fontSpec;

            const bgArgb = toArgb(cellData.bg);
            if (bgArgb) {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
            }

            if (cellData.align || cellData.valign || cellData.wrap) {
                cell.alignment = {
                    horizontal: cellData.align || undefined,
                    vertical: cellData.valign || 'middle',
                    wrapText: Boolean(cellData.wrap)
                };
            }

            if (cellData.borders) {
                const borderObj = {};
                ['top', 'bottom', 'left', 'right'].forEach((edge) => {
                    const parsed = parseBorderSpec(cellData.borders[edge]);
                    if (parsed) borderObj[edge] = parsed;
                });
                if (Object.keys(borderObj).length > 0) cell.border = borderObj;
            }

            const effectiveFmt = cellData.format || cellData.formatType || cellData.numFormat;
            if (effectiveFmt === 'inr' || effectiveFmt === 'currency') {
                const curCode = String(cellData.currency || defaultCurrency || 'INR').toUpperCase();
                cell.numFmt = CURRENCY_NUMFMT_MAP[curCode] || `${curCode} #,##0.00`;
            } else if (effectiveFmt === 'percent') cell.numFmt = '0.00%';
            else if (effectiveFmt === 'scientific') cell.numFmt = '0.00E+00';
            else if (effectiveFmt === 'number') cell.numFmt = '#,##0.00';

            if ((cellData.colSpan && cellData.colSpan > 1) || (cellData.rowSpan && cellData.rowSpan > 1)) {
                const startDec = XLSX.utils.decode_cell(key);
                const endR = startDec.r + (Number(cellData.rowSpan) || 1) - 1;
                const endC = startDec.c + (Number(cellData.colSpan) || 1) - 1;
                pendingMerges.push({ startR: startDec.r + 1, startC: startDec.c + 1, endR: endR + 1, endC: endC + 1 });
            }
        });

        pendingMerges.forEach((m) => {
            try { ws.mergeCells(m.startR, m.startC, m.endR, m.endC); } catch {}
        });
    });

    const out = await workbook.xlsx.writeBuffer();
    return Buffer.from(out);
}

async function canAccessStandardDoc(standardDoc, user) {
    if (!user || !standardDoc) return false;
    if (standardDoc.uploadedById === user.id) return true;
    if (standardDoc.schoolId === user.schoolId && (standardDoc.isPublic || ['admin', 'principal'].includes(user.role))) {
        return true;
    }
    const share = await prisma.documentShare.findFirst({
        where: {
            documentId: standardDoc.id,
            OR: [{ targetUserId: user.id }, { targetType: 'class' }]
        },
        select: { id: true }
    }).catch(() => null);
    return Boolean(share);
}

async function canEditStandardDoc(standardDoc, user) {
    if (!user || !standardDoc) return false;
    if (standardDoc.uploadedById === user.id) return true;
    if (standardDoc.schoolId === user.schoolId && ['admin', 'principal'].includes(String(user.role || '').toLowerCase())) {
        return true;
    }
    return false;
}

/**
 * Parses a standard CloudVault Document buffer into canonical Office editor content
 * (`excel`, `presentation`, or `word`) without mutating database state.
 */
async function parseStandardDocIntoContent(standardDoc) {
    const ext = String(standardDoc.fileType || path.extname(standardDoc.name || '')).replace(/^\./, '').toLowerCase();
    const cleanTitle = (standardDoc.name || 'Document').replace(/\.[^/.]+$/, '');
    const buffer = await readStandardDocumentBuffer(standardDoc);

    if (!buffer) {
        return { error: 'Document file bytes could not be located on storage', ext, cleanTitle };
    }

    if (['xlsx', 'xls', 'csv'].includes(ext)) {
        const parsedContent = parseSpreadsheetBufferToSheets(buffer);
        return { docType: 'excel', cleanTitle, content: parsedContent, ext };
    }

    if (['pptx', 'ppt'].includes(ext)) {
        let parsedDeck;
        try {
            parsedDeck = await parsePptxBuffer(buffer);
        } catch {
            try {
                const asJson = JSON.parse(buffer.toString('utf8'));
                parsedDeck = { slides: asJson.slides || [] };
            } catch {
                parsedDeck = { slides: [] };
            }
        }
        return {
            docType: 'presentation',
            cleanTitle,
            ext,
            content: { activeSlide: 0, slides: parsedDeck.slides }
        };
    }

    let html = '';
    let plainText = '';
    if (ext === 'docx' || ext === 'doc' || (buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b)) {
        const [htmlRes, textRes] = await Promise.all([
            mammoth.convertToHtml({ buffer }),
            mammoth.extractRawText({ buffer })
        ]);
        html = htmlRes.value || '';
        plainText = textRes.value || '';
    } else if (ext === 'html' || ext === 'htm') {
        html = buffer.toString('utf8');
        plainText = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    } else {
        plainText = buffer.toString('utf8');
        html = plainText
            .split(/\n{2,}/)
            .map(p => `<p>${p.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>')}</p>`)
            .join('');
    }

    return {
        docType: 'word',
        cleanTitle,
        ext,
        content: {
            html: html || `<p>${plainText}</p>`,
            plainText,
            wordCount: plainText ? plainText.trim().split(/\s+/).length : 0
        }
    };
}

/**
 * Resolves (and optionally atomically provisions) the linked office_documents row
 * for a CloudVault Document ID (`documents.id`) so edits/saves never hit 404.
 */
async function resolveOrProvisionOfficeDocFromStandardId(standardDocId, req, { allowCreate = true } = {}) {
    const standardDoc = await prisma.document.findUnique({ where: { id: standardDocId } }).catch(() => null);
    if (!standardDoc || standardDoc.deletedAt) {
        return null;
    }

    const allowed = await canAccessStandardDoc(standardDoc, req.user);
    if (!allowed) {
        return { status: req.user ? 403 : 401, message: 'You do not have permission to access this file' };
    }

    await ensureOfficeCollabSchema();

    const linkedExisting = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by", "title", "doc_type", "current_content",
               "metadata", COALESCE("version", 1) AS "version", "is_archived", "updated_at"
        FROM "office_documents"
        WHERE "metadata"->>'documentId' = $1 AND "is_archived" = FALSE
        LIMIT 1
    `, standardDoc.id).catch(() => []);

    if (linkedExisting.length > 0) {
        const perm = await resolveOfficeDocPermission(linkedExisting[0], req.user, req);
        if (!perm) {
            return { status: req.user ? 403 : 401, message: 'You do not have permission to access this file' };
        }
        return { officeDoc: linkedExisting[0], standardDoc, permission: perm, createdNew: false };
    }

    const canEditStd = await canEditStandardDoc(standardDoc, req.user);
    const parsed = await parseStandardDocIntoContent(standardDoc);
    if (parsed.error) {
        if (!allowCreate || !canEditStd) {
            return { status: 404, message: parsed.error };
        }
        // Fallback minimal content when unlinked binary bytes are unavailable during a save repair
        const ext = parsed.ext;
        const fallbackDocType = ['xlsx', 'xls', 'csv'].includes(ext)
            ? 'excel'
            : ['pptx', 'ppt'].includes(ext)
                ? 'presentation'
                : 'word';
        parsed.docType = fallbackDocType;
        parsed.content = fallbackDocType === 'excel'
            ? { activeSheet: 0, sheets: [{ id: 'sheet_1', name: 'Sheet1', rows: 1000, cols: 26, cells: {} }] }
            : fallbackDocType === 'presentation'
                ? { activeSlide: 0, slides: [] }
                : { html: '<p></p>', plainText: '', wordCount: 0 };
        delete parsed.error;
    }

    if (!allowCreate || !canEditStd) {
        return {
            officeDoc: null,
            standardDoc,
            permission: canEditStd ? 'edit' : 'view',
            parsed
        };
    }

    const ownerId = standardDoc.uploadedById || req.user?.id;
    const targetSchoolId = standardDoc.schoolId || req.user?.schoolId;
    if (!ownerId || !targetSchoolId) {
        return { officeDoc: null, standardDoc, permission: 'view', parsed };
    }

    const provisioned = await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))`, String(standardDoc.id));
        const again = await tx.$queryRawUnsafe(`
            SELECT "id", "school_id", "created_by", "title", "doc_type", "current_content",
                   "metadata", COALESCE("version", 1) AS "version", "is_archived", "updated_at"
            FROM "office_documents"
            WHERE "metadata"->>'documentId' = $1 AND "is_archived" = FALSE
            LIMIT 1
        `, standardDoc.id);
        if (again.length > 0) {
            return { row: again[0], createdNew: false };
        }

        const initialMeta = {
            documentId: standardDoc.id,
            fileUrl: standardDoc.url || null
        };
        const inserted = await tx.$queryRawUnsafe(`
            INSERT INTO "office_documents" (
                "id", "school_id", "created_by", "title", "doc_type", "current_content",
                "metadata", "version", "created_at", "updated_at"
            ) VALUES (
                gen_random_uuid(), $1::uuid, $2::uuid, $3, $4, $5::jsonb, $6::jsonb, 1, NOW(), NOW()
            )
            RETURNING "id", "school_id", "created_by", "title", "doc_type", "current_content",
                      "metadata", "version", "is_archived", "updated_at"
        `,
            targetSchoolId,
            ownerId,
            parsed.cleanTitle,
            parsed.docType,
            JSON.stringify(parsed.content || {}),
            JSON.stringify(initialMeta)
        );

        const authorInfo = resolveAuthorInfo(req);
        await tx.$queryRawUnsafe(`
            INSERT INTO "office_document_revisions" (
                "id", "document_id", "author_id", "version_number", "version_name",
                "is_named", "is_auto", "author_name", "author_color",
                "collaborator_ids", "diff_meta", "snapshot", "change_summary", "created_at"
            ) VALUES (
                gen_random_uuid(), $1::uuid, $2::uuid, 1, 'Imported from CloudVault',
                FALSE, TRUE, $3, $4,
                $5::jsonb, $6::jsonb, $7::jsonb, 'Linked CloudVault file', NOW()
            )
        `,
            inserted[0].id,
            req.user?.id || ownerId,
            authorInfo.authorName,
            authorInfo.authorColor,
            JSON.stringify([{ id: authorInfo.authorId, name: authorInfo.authorName, color: authorInfo.authorColor, count: 1 }]),
            JSON.stringify({ summary: 'Linked CloudVault file', stats: { added: 1, updated: 0, deleted: 0, formulas: 0, totalChanged: 1 }, authors: [{ id: authorInfo.authorId, name: authorInfo.authorName, color: authorInfo.authorColor, count: 1 }] }),
            JSON.stringify(parsed.content || {})
        ).catch(() => {});

        return { row: inserted[0], createdNew: true };
    });

    const perm = await resolveOfficeDocPermission(provisioned.row, req.user, req);
    return {
        officeDoc: provisioned.row,
        standardDoc,
        permission: perm || 'edit',
        createdNew: provisioned.createdNew,
        parsed
    };
}

/**
 * Resolves disk or remote buffer for a standard Document record.
 */
async function readStandardDocumentBuffer(standardDoc) {
    const candidates = [];
    if (standardDoc.fileName) {
        candidates.push(path.join(OFFICE_MEDIA_DIR, path.basename(standardDoc.fileName)));
        candidates.push(path.join(UPLOADS_ROOT_DIR, path.basename(standardDoc.fileName)));
    }
    if (standardDoc.url && typeof standardDoc.url === 'string' && standardDoc.url.startsWith('/uploads/')) {
        const rel = standardDoc.url.replace(/^\/+/, '');
        candidates.push(path.join(__dirname, '../..', rel));
    }
    for (const filePath of candidates) {
        if (fs.existsSync(filePath)) {
            return fs.readFileSync(filePath);
        }
    }
    if (standardDoc.url && /^https?:\/\//i.test(standardDoc.url)) {
        const resp = await axios.get(standardDoc.url, { responseType: 'arraybuffer', timeout: 15000 });
        return Buffer.from(resp.data);
    }
    return null;
}

/**
 * Serializes canonical LabSheets sheets[] into a full XLSX workbook without row/col truncation
 * and while preserving cell formulas.
 */
function buildWorkbookFromSheets(sheets = []) {
    const wb = XLSX.utils.book_new();
    const list = Array.isArray(sheets) && sheets.length > 0 ? sheets : [{ name: 'Sheet1', cells: {} }];

    list.forEach((sh, idx) => {
        const ws = {};
        let maxR = 0;
        let maxC = 0;
        const cells = sh.cells || {};

        Object.entries(cells).forEach(([rawKey, cellData]) => {
            if (!cellData) return;
            const key = String(rawKey).toUpperCase().replace(/\$/g, '');
            if (!/^[A-Z]+[0-9]+$/.test(key)) return;

            const decoded = XLSX.utils.decode_cell(key);
            maxR = Math.max(maxR, decoded.r);
            maxC = Math.max(maxC, decoded.c);

            const cellObj = {};
            const rawVal = cellData.val !== undefined ? cellData.val : cellData.value;
            if (typeof rawVal === 'number' && !Number.isNaN(rawVal)) {
                cellObj.t = 'n';
                cellObj.v = rawVal;
            } else if (typeof rawVal === 'boolean') {
                cellObj.t = 'b';
                cellObj.v = rawVal;
            } else {
                const numeric = rawVal !== '' && rawVal !== null && rawVal !== undefined && !isNaN(Number(rawVal));
                if (numeric && !cellData.formula) {
                    cellObj.t = 'n';
                    cellObj.v = Number(rawVal);
                } else {
                    cellObj.t = 's';
                    cellObj.v = String(rawVal ?? '');
                }
            }

            if (cellData.formula && String(cellData.formula).startsWith('=')) {
                cellObj.f = String(cellData.formula).substring(1);
            }

            ws[key] = cellObj;
        });

        ws['!ref'] = XLSX.utils.encode_range({
            s: { r: 0, c: 0 },
            e: { r: Math.max(maxR, 9), c: Math.max(maxC, 5) }
        });
        const safeSheetName = String(sh.name || `Sheet${idx + 1}`).slice(0, 31);
        XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
    });

    return wb;
}

function xlsxRgbToCss(colorObj) {
    if (!colorObj || typeof colorObj !== 'object') return undefined;
    const rgb = colorObj.rgb;
    if (!rgb || typeof rgb !== 'string') return undefined;
    const clean = rgb.replace(/^#/, '');
    if (clean.length === 8) return `#${clean.slice(2)}`;
    if (clean.length === 6) return `#${clean}`;
    return undefined;
}

/**
 * Converts a parsed XLSX buffer into canonical LabSheets sheets[] (preserving formulas,
 * multi-letter cols, column widths, row heights, merged cells, and core styling).
 */
function parseSpreadsheetBufferToSheets(buffer) {
    const workbook = XLSX.read(buffer, { type: 'buffer', cellFormula: true, cellStyles: true, cellNF: true });
    const sheets = [];

    workbook.SheetNames.forEach((sheetName, index) => {
        const worksheet = workbook.Sheets[sheetName];
        const ref = worksheet['!ref'];
        const range = ref ? XLSX.utils.decode_range(ref) : { s: { r: 0, c: 0 }, e: { r: 0, c: 0 } };
        const cells = {};

        Object.entries(worksheet).forEach(([key, cellObj]) => {
            if (key.startsWith('!') || !cellObj) return;
            const upperKey = key.toUpperCase();
            const formula = cellObj.f ? `=${cellObj.f}` : '';
            const val = cellObj.v !== undefined ? cellObj.v : (cellObj.w ?? '');
            if (val === '' && !formula && !cellObj.s) return;

            const style = cellObj.s || {};
            const fgHex = xlsxRgbToCss(style.fill?.fgColor);
            const fontColorHex = xlsxRgbToCss(style.font?.color);
            const hAlign = style.alignment?.horizontal;
            const vAlign = style.alignment?.vertical;

            const entry = {
                val,
                value: val,
                formula: formula || null,
                displayVal: cellObj.w || (typeof val === 'number' ? val.toLocaleString() : String(val))
            };
            if (style.font?.bold) entry.bold = true;
            if (style.font?.italic) entry.italic = true;
            if (style.font?.underline) entry.underline = true;
            if (style.font?.strike) entry.strike = true;
            if (style.font?.sz) entry.fontSize = String(style.font.sz);
            if (fgHex && fgHex.toLowerCase() !== '#ffffff') entry.bg = fgHex;
            if (fontColorHex) entry.color = fontColorHex;
            if (['left', 'center', 'right'].includes(hAlign)) entry.align = hAlign;
            if (['top', 'middle', 'bottom'].includes(vAlign)) entry.vAlign = vAlign;
            if (style.alignment?.wrapText) entry.wrap = 'wrap';
            cells[upperKey] = entry;
        });

        // Preserve merged cell spans
        if (Array.isArray(worksheet['!merges'])) {
            worksheet['!merges'].forEach((m) => {
                const topKey = XLSX.utils.encode_cell({ r: m.s.r, c: m.s.c }).toUpperCase();
                cells[topKey] = {
                    ...(cells[topKey] || { val: '' }),
                    colSpan: m.e.c - m.s.c + 1,
                    rowSpan: m.e.r - m.s.r + 1
                };
                for (let r = m.s.r; r <= m.e.r; r++) {
                    for (let c = m.s.c; c <= m.e.c; c++) {
                        if (r === m.s.r && c === m.s.c) continue;
                        const k = XLSX.utils.encode_cell({ r, c }).toUpperCase();
                        cells[k] = { ...(cells[k] || {}), isMergedChild: true };
                    }
                }
            });
        }

        // Preserve column widths & row heights
        const colWidths = {};
        if (Array.isArray(worksheet['!cols'])) {
            worksheet['!cols'].forEach((colInfo, cIdx) => {
                if (!colInfo) return;
                const px = colInfo.wpx || (colInfo.wch ? Math.round(colInfo.wch * 7.8) : null);
                if (px) colWidths[XLSX.utils.encode_col(cIdx)] = Math.max(48, Math.min(480, px));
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

        sheets.push({
            id: `sheet_${index + 1}`,
            name: sheetName,
            rows: Math.max(1000, range.e.r + 25),
            cols: Math.max(26, range.e.c + 5),
            colWidths,
            rowHeights,
            cells
        });
    });

    return {
        activeSheet: sheets[0]?.name || 'Sheet1',
        sheets: sheets.length > 0 ? sheets : [{ id: 'sheet_1', name: 'Sheet1', rows: 1000, cols: 26, cells: {} }]
    };
}

async function getOrCreateOfficeMediaFolders(schoolId, userId) {
    if (!schoolId || !userId) {
        const err = new Error('Authenticated school and user context are required');
        err.statusCode = 401;
        throw err;
    }

    const [validSchool, validUser] = await Promise.all([
        prisma.school.findUnique({ where: { id: schoolId }, select: { id: true } }),
        prisma.user.findUnique({ where: { id: userId }, select: { id: true } })
    ]);

    if (!validSchool || !validUser) {
        const err = new Error('Invalid school or user account');
        err.statusCode = 403;
        throw err;
    }

    let root = await prisma.documentFolder.findFirst({
        where: {
            schoolId,
            parentId: null,
            name: 'Office Media Files',
            deletedAt: null
        }
    });

    if (!root) {
        root = await prisma.documentFolder.create({
            data: {
                schoolId,
                createdById: userId,
                name: 'Office Media Files',
                parentId: null
            }
        });
    }

    const subfolders = {};
    for (const name of SUBFOLDERS) {
        let sub = await prisma.documentFolder.findFirst({
            where: {
                schoolId,
                parentId: root.id,
                name,
                deletedAt: null
            }
        });
        if (!sub) {
            sub = await prisma.documentFolder.create({
                data: {
                    schoolId,
                    createdById: userId,
                    name,
                    parentId: root.id
                }
            });
        }
        subfolders[name] = sub;
    }

    return { root, subfolders, schoolId, userId };
}

function extractSolidHex(bgValue, fallback = '#0f172a') {
    if (!bgValue || typeof bgValue !== 'string') return fallback;
    const match = bgValue.match(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/);
    return match ? `#${match[1]}` : fallback;
}

/**
 * @route   POST /api/office/documents/ensure-media-folders
 * @desc    Ensure Office Media Files hierarchy exists
 */
router.post('/ensure-media-folders', authenticate, asyncHandler(async (req, res) => {
    const result = await getOrCreateOfficeMediaFolders(req.user.schoolId, req.user.id);
    res.json({ success: true, data: result });
}));

/**
 * @route   GET /api/office/documents/media-files
 * @desc    Get files in Office Media Files hierarchy scoped to authenticated user/school
 */
router.get('/media-files', authenticate, asyncHandler(async (req, res) => {
    const { docType, search, limit = 100 } = req.query;
    const userId = req.user.id;
    const schoolId = req.user.schoolId;

    const { root, subfolders } = await getOrCreateOfficeMediaFolders(schoolId, userId);
    const folderIds = [root.id, ...Object.values(subfolders).map(f => f.id)];

    const whereConditions = {
        schoolId,
        folderId: { in: folderIds },
        deletedAt: null,
        uploadedById: userId
    };

    if (search) {
        whereConditions.name = { contains: search, mode: 'insensitive' };
    }

    if (docType) {
        if (docType === 'word') whereConditions.fileType = { in: ['doc', 'docx'] };
        else if (docType === 'excel') whereConditions.fileType = { in: ['xls', 'xlsx', 'csv'] };
        else if (docType === 'presentation') whereConditions.fileType = { in: ['ppt', 'pptx'] };
        else if (docType === 'pdf') whereConditions.fileType = 'pdf';
        else if (docType === 'image') whereConditions.fileType = { in: ['png', 'jpg', 'jpeg', 'webp', 'gif'] };
        else if (docType === 'audio') whereConditions.fileType = { in: ['mp3', 'wav', 'm4a', 'ogg', 'aac'] };
        else if (docType === 'video') whereConditions.fileType = { in: ['mp4', 'webm', 'mov'] };
    }

    const files = await prisma.document.findMany({
        where: whereConditions,
        include: {
            folder: { select: { id: true, name: true } },
            uploadedBy: { select: { id: true, firstName: true, lastName: true } }
        },
        orderBy: { updatedAt: 'desc' },
        take: parseInt(limit, 10)
    });

    res.json({
        success: true,
        data: { root, subfolders, files }
    });
}));

/**
 * @route   GET /api/office/documents/school-context
 * @desc    Get school profile, active academic year, classes, and labs for Office automation bridges
 */
router.get('/school-context', authenticate, asyncHandler(async (req, res) => {
    const schoolId = req.user.schoolId;

    const [school, academicYear, classes, labs] = await Promise.all([
        prisma.school.findUnique({
            where: { id: schoolId },
            select: {
                id: true, name: true, nameHindi: true, code: true, address: true,
                state: true, district: true, boardAffiliation: true,
                email: true, phone1: true, logoUrl: true, letterheadUrl: true
            }
        }),
        prisma.academicYear.findFirst({
            where: { schoolId, isCurrent: true },
            select: { id: true, yearLabel: true }
        }),
        prisma.class.findMany({
            where: { schoolId },
            select: {
                id: true, name: true, gradeLevel: true, section: true, stream: true,
                maxStudents: true,
                classTeacher: { select: { id: true, firstName: true, lastName: true } },
                _count: { select: { enrollments: true } }
            },
            orderBy: [{ gradeLevel: 'asc' }, { name: 'asc' }]
        }),
        prisma.lab.findMany({
            where: { schoolId, status: 'active' },
            select: {
                id: true, name: true, roomNumber: true, capacity: true,
                _count: { select: { items: true } }
            },
            orderBy: { name: 'asc' }
        })
    ]);

    res.json({
        success: true,
        data: { school, academicYear, classes, labs }
    });
}));

/**
 * @route   GET /api/office/documents/school-dataset
 * @desc    Fetch structured live datasets (students, attendance, grades, inventory, classes) for Excel/Word/PPT
 */
router.get('/school-dataset', authenticate, asyncHandler(async (req, res) => {
    const { type = 'students', classId = '', labId = '' } = req.query;
    const schoolId = req.user.schoolId;

    if (type === 'students') {
        const where = { class: { schoolId }, status: 'active' };
        if (classId) where.classId = classId;
        const enrollments = await prisma.classEnrollment.findMany({
            where,
            include: {
                class: { select: { name: true, stream: true } },
                student: { select: { id: true, firstName: true, lastName: true, admissionNumber: true, email: true, phone: true } }
            },
            orderBy: [{ rollNumber: 'asc' }, { student: { firstName: 'asc' } }],
            take: 150
        });

        const headers = ['Roll No', 'Admission No', 'Student Name', 'Class', 'Email', 'Contact Phone'];
        const records = enrollments.map((e, idx) => ({
            rollNo: e.rollNumber ?? idx + 1,
            admissionNo: e.student?.admissionNumber || '-',
            studentName: `${e.student?.firstName || ''} ${e.student?.lastName || ''}`.trim(),
            className: e.class?.name || '-',
            email: e.student?.email || '-',
            phone: e.student?.phone || '-'
        }));
        const rows = records.map(r => [r.rollNo, r.admissionNo, r.studentName, r.className, r.email, r.phone]);
        return res.json({ success: true, data: { type, headers, rows, records } });
    }

    if (type === 'attendance') {
        const enrWhere = { class: { schoolId }, status: 'active' };
        if (classId) enrWhere.classId = classId;
        const [enrollments, attRecords] = await Promise.all([
            prisma.classEnrollment.findMany({
                where: enrWhere,
                include: {
                    class: { select: { name: true } },
                    student: { select: { id: true, firstName: true, lastName: true, admissionNumber: true } }
                },
                orderBy: { rollNumber: 'asc' },
                take: 150
            }),
            prisma.labAttendance.findMany({
                where: {
                    class: { schoolId },
                    ...(classId ? { classId } : {}),
                    ...(labId ? { labId } : {})
                },
                select: { studentId: true, status: true }
            })
        ]);

        const countsByStudent = new Map();
        for (const a of attRecords) {
            const cur = countsByStudent.get(a.studentId) || { present: 0, absent: 0, late: 0 };
            if (a.status === 'present') cur.present += 1;
            else if (a.status === 'late') cur.late += 1;
            else if (a.status === 'absent') cur.absent += 1;
            countsByStudent.set(a.studentId, cur);
        }

        const headers = ['Roll No', 'Student Name', 'Class', 'Present Days', 'Late Days', 'Absent Days', 'Total Sessions', 'Attendance %'];
        const records = enrollments.map((e, idx) => {
            const c = countsByStudent.get(e.studentId) || { present: 0, absent: 0, late: 0 };
            const total = c.present + c.absent + c.late;
            const pct = total > 0 ? Math.round(((c.present + c.late) / total) * 1000) / 10 : 0;
            return {
                rollNo: e.rollNumber ?? idx + 1,
                studentName: `${e.student?.firstName || ''} ${e.student?.lastName || ''}`.trim(),
                className: e.class?.name || '-',
                present: c.present,
                late: c.late,
                absent: c.absent,
                total,
                percentage: pct
            };
        });
        const rows = records.map(r => [r.rollNo, r.studentName, r.className, r.present, r.late, r.absent, r.total, r.percentage]);
        return res.json({ success: true, data: { type, headers, rows, records } });
    }

    if (type === 'grades') {
        const grades = await prisma.grade.findMany({
            where: {
                submission: {
                    assignment: { schoolId },
                    ...(classId ? { student: { classEnrollments: { some: { classId } } } } : {})
                }
            },
            include: {
                submission: {
                    select: {
                        student: { select: { firstName: true, lastName: true, admissionNumber: true } },
                        assignment: { select: { title: true } }
                    }
                }
            },
            orderBy: { gradedAt: 'desc' },
            take: 150
        });

        const headers = ['Admission No', 'Student Name', 'Assignment', 'Practical', 'Output', 'Viva', 'Final Marks', 'Max Marks', 'Percentage', 'Grade'];
        const records = grades.map(g => ({
            admissionNo: g.submission?.student?.admissionNumber || '-',
            studentName: `${g.submission?.student?.firstName || ''} ${g.submission?.student?.lastName || ''}`.trim(),
            assignment: g.submission?.assignment?.title || 'Lab Evaluation',
            practical: Number(g.practicalMarks || 0),
            output: Number(g.outputMarks || 0),
            viva: Number(g.vivaMarks || 0),
            finalMarks: Number(g.finalMarks ?? g.totalMarks ?? 0),
            maxMarks: Number(g.maxMarks || 100),
            percentage: Number(g.percentage || 0),
            gradeLetter: g.gradeLetter || '-'
        }));
        const rows = records.map(r => [r.admissionNo, r.studentName, r.assignment, r.practical, r.output, r.viva, r.finalMarks, r.maxMarks, r.percentage, r.gradeLetter]);
        return res.json({ success: true, data: { type, headers, rows, records } });
    }

    if (type === 'inventory') {
        const items = await prisma.labItem.findMany({
            where: { schoolId, ...(labId ? { labId } : {}) },
            include: { lab: { select: { name: true, roomNumber: true } } },
            orderBy: [{ itemType: 'asc' }, { itemNumber: 'asc' }],
            take: 250
        });

        const headers = ['Item No', 'Equipment Type', 'Brand', 'Model No', 'Serial No', 'Lab / Room', 'Status'];
        const records = items.map(i => ({
            itemNumber: i.itemNumber || '-',
            itemType: i.itemType || '-',
            brand: i.brand || '-',
            modelNo: i.modelNo || '-',
            serialNo: i.serialNo || '-',
            labRoom: i.lab ? `${i.lab.name} (${i.lab.roomNumber || ''})` : '-',
            status: i.status || 'active'
        }));
        const rows = records.map(r => [r.itemNumber, r.itemType, r.brand, r.modelNo, r.serialNo, r.labRoom, r.status]);
        return res.json({ success: true, data: { type, headers, rows, records } });
    }

    // Default: classes overview
    const classes = await prisma.class.findMany({
        where: { schoolId },
        include: {
            classTeacher: { select: { firstName: true, lastName: true } },
            assignedComputerLab: { select: { name: true, roomNumber: true } },
            _count: { select: { enrollments: true } }
        },
        orderBy: [{ gradeLevel: 'asc' }, { name: 'asc' }]
    });

    const headers = ['Class Name', 'Grade Level', 'Stream', 'Class Teacher', 'Enrolled Students', 'Max Strength', 'Assigned Lab'];
    const records = classes.map(c => ({
        name: c.name,
        gradeLevel: c.gradeLevel,
        stream: c.stream || '-',
        teacher: c.classTeacher ? `${c.classTeacher.firstName} ${c.classTeacher.lastName || ''}`.trim() : 'Unassigned',
        enrolled: c._count?.enrollments ?? 0,
        maxStudents: c.maxStudents ?? 60,
        lab: c.assignedComputerLab ? `${c.assignedComputerLab.name} (${c.assignedComputerLab.roomNumber || ''})` : '-'
    }));
    const rows = records.map(r => [r.name, r.gradeLevel, r.stream, r.teacher, r.enrolled, r.maxStudents, r.lab]);
    return res.json({ success: true, data: { type: 'classes', headers, rows, records } });
}));

/**
 * @route   POST /api/office/documents/parse-docx
 * @desc    Parse uploaded .docx / .doc / .txt / .md / .html binary into structured HTML + plainText
 */
router.post('/parse-docx', authenticate, upload.single('file'), asyncHandler(async (req, res) => {
    if (!req.file || !req.file.buffer) {
        return res.status(400).json({ success: false, message: 'No document file uploaded' });
    }

    const fileName = req.file.originalname || 'Document';
    const ext = fileName.split('.').pop().toLowerCase();
    const title = fileName.replace(/\.[^/.]+$/, '');
    const buffer = req.file.buffer;

    let html = '';
    let plainText = '';

    if (ext === 'docx' || ext === 'doc' || (buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b)) {
        const [htmlRes, textRes] = await Promise.all([
            mammoth.convertToHtml({ buffer }),
            mammoth.extractRawText({ buffer })
        ]);
        html = htmlRes.value || '';
        plainText = textRes.value || '';
    } else if (ext === 'html' || ext === 'htm') {
        html = buffer.toString('utf8');
        plainText = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    } else {
        plainText = buffer.toString('utf8');
        html = plainText
            .split(/\n{2,}/)
            .map(p => `<p>${p.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>')}</p>`)
            .join('');
    }

    res.json({
        success: true,
        data: {
            title,
            html: html || `<p>${plainText || 'Empty document'}</p>`,
            plainText,
            wordCount: plainText ? plainText.trim().split(/\s+/).length : 0
        }
    });
}));

/**
 * @route   POST /api/office/documents/parse-pptx
 * @desc    Parse uploaded .pptx / .json deck into canonical LabSlides JSON
 */
router.post('/parse-pptx', authenticate, upload.single('file'), asyncHandler(async (req, res) => {
    if (!req.file || !req.file.buffer) {
        return res.status(400).json({ success: false, message: 'No presentation file uploaded' });
    }

    const fileName = req.file.originalname || 'Presentation';
    const ext = fileName.split('.').pop().toLowerCase();
    const title = fileName.replace(/\.[^/.]+$/, '');

    if (ext === 'json') {
        const parsed = JSON.parse(req.file.buffer.toString('utf8'));
        return res.json({
            success: true,
            data: {
                title: parsed.title || title,
                slides: parsed.slides || parsed.content?.slides || []
            }
        });
    }

    const parsedDeck = await parsePptxBuffer(req.file.buffer);
    res.json({
        success: true,
        data: {
            title,
            slides: parsedDeck.slides
        }
    });
}));

/**
 * @route   POST /api/office/documents/save-to-media-files
 * @desc    Save any office document into its designated Office Media Files subfolder
 */
router.post('/save-to-media-files', authenticate, upload.single('file'), asyncHandler(async (req, res) => {
    let { docType, title, content, fileBase64, format, documentId, officeDocId, folderName, subfolderName: reqSubfolderName, folderId: reqFolderId, createCopy = false } = req.body;
    const userId = req.user.id;
    const schoolId = req.user.schoolId;

    if (typeof content === 'string') {
        try {
            content = JSON.parse(content);
        } catch {
            // Keep string if not JSON
        }
    }

    const { root, subfolders } = await getOrCreateOfficeMediaFolders(schoolId, userId);

    let subfolderName = reqSubfolderName || folderName || 'Word Documents';
    let fileExt = 'docx';
    let mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

    const normalizedType = String(docType || '').toLowerCase();
    const hasBinaryFile = !!(req.file && req.file.buffer);
    const isPdfBase64 = fileBase64 && typeof fileBase64 === 'string' && (fileBase64.startsWith('data:application/pdf') || fileBase64.startsWith('JVBERi'));
    const isZipBase64 = fileBase64 && typeof fileBase64 === 'string' && (fileBase64.startsWith('data:application/zip') || fileBase64.startsWith('UEsDB'));

    if (normalizedType === 'excel' || format === 'xlsx') {
        if (!reqSubfolderName && !folderName) subfolderName = 'Excel Spreadsheets';
        fileExt = 'xlsx';
        mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    } else if (normalizedType === 'presentation' || format === 'pptx') {
        if (!reqSubfolderName && !folderName) subfolderName = 'Presentations (Slides)';
        fileExt = 'pptx';
        mimeType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    } else if (normalizedType === 'zip' || format === 'zip' || isZipBase64 || (hasBinaryFile && req.file.originalname?.endsWith('.zip'))) {
        if (!reqSubfolderName && !folderName) subfolderName = 'Zip Archives';
        fileExt = 'zip';
        mimeType = 'application/zip';
    } else if (normalizedType === 'procurement' || subfolderName === 'Procurement Files' || folderName === 'Procurement Files') {
        subfolderName = 'Procurement Files';
        fileExt = 'pdf';
        mimeType = 'application/pdf';
    } else if (normalizedType === 'pdf' || format === 'pdf' || isPdfBase64 || (hasBinaryFile && req.file.originalname?.endsWith('.pdf')) || folderName === 'extract_og' || subfolderName.startsWith('extract_')) {
        if (!reqSubfolderName && !folderName) subfolderName = 'PDF Documents';
        fileExt = 'pdf';
        mimeType = 'application/pdf';
    } else if (normalizedType === 'image' || ['png', 'jpg', 'jpeg'].includes(format)) {
        if (!reqSubfolderName && !folderName) subfolderName = 'Images';
        fileExt = format || 'png';
        mimeType = fileExt === 'jpg' || fileExt === 'jpeg' ? 'image/jpeg' : 'image/png';
    } else if (normalizedType === 'audio' || ['mp3', 'wav', 'm4a'].includes(format)) {
        if (!reqSubfolderName && !folderName) subfolderName = 'Audio';
        fileExt = format || 'mp3';
        mimeType = 'audio/mpeg';
    } else if (normalizedType === 'video' || ['mp4', 'webm'].includes(format)) {
        if (!reqSubfolderName && !folderName) subfolderName = 'Video';
        fileExt = format || 'mp4';
        mimeType = 'video/mp4';
    }

    let targetSubfolder = null;
    if (reqFolderId) {
        targetSubfolder = await prisma.documentFolder.findFirst({
            where: { id: reqFolderId, schoolId, deletedAt: null }
        }).catch(() => null);
    }
    if (!targetSubfolder) targetSubfolder = subfolders[subfolderName];
    if (!targetSubfolder && subfolderName) {
        targetSubfolder = await prisma.documentFolder.findFirst({
            where: { schoolId, name: subfolderName, deletedAt: null }
        });
        if (!targetSubfolder) {
            const parentId = subfolderName.startsWith('extract_') ? (subfolders['PDF Documents']?.id || root.id) : root.id;
            targetSubfolder = await prisma.documentFolder.create({
                data: { schoolId, createdById: userId, name: subfolderName, parentId }
            });
            subfolders[subfolderName] = targetSubfolder;
        }
    }
    if (!targetSubfolder) targetSubfolder = root;

    const cleanTitle = (title || req.file?.originalname?.replace(/\.[^/.]+$/, '') || 'Untitled Document').trim();

    let existingDoc = null;
    if (!createCopy && documentId) {
        const candidate = await prisma.document.findFirst({
            where: { id: documentId, schoolId, deletedAt: null }
        }).catch(() => null);
        if (candidate && (await canEditStandardDoc(candidate, req.user))) {
            existingDoc = candidate;
        }
    }
    if (!createCopy && !existingDoc && targetSubfolder?.id) {
        existingDoc = await prisma.document.findFirst({
            where: { folderId: targetSubfolder.id, name: `${cleanTitle}.${fileExt}`, schoolId, uploadedById: userId, deletedAt: null }
        }).catch(() => null);
    }

    ensureDirExists(OFFICE_MEDIA_DIR);

    const diskFileName = existingDoc?.fileName
        ? existingDoc.fileName
        : `${cleanTitle.replace(/[^a-zA-Z0-9_\-.]/g, '_')}_${Date.now()}.${fileExt}`;
    const diskPath = path.join(OFFICE_MEDIA_DIR, diskFileName);

    let fileBuffer = null;
    if (req.file && req.file.buffer) {
        fileBuffer = req.file.buffer;
    } else if (fileBase64) {
        const cleanBase64 = fileBase64.replace(/^data:[^;]+;base64,/, '');
        fileBuffer = Buffer.from(cleanBase64, 'base64');
    } else if (normalizedType === 'word') {
        fileBuffer = await buildDocxBuffer(cleanTitle, content || {});
    } else if (normalizedType === 'excel') {
        fileBuffer = await buildExcelJsBuffer(content?.sheets || [], {
            title: cleanTitle,
            freezeRows: content?.freezeRows,
            freezeCols: content?.freezeCols,
            freezeHeader: content?.freezeHeader || Number(content?.freezeRows) > 0,
            freezeCol: content?.freezeCol || Number(content?.freezeCols) > 0,
            printSettings: content?.printSettings,
            headerFooter: content?.headerFooter
        });
    } else if (normalizedType === 'presentation') {
        fileBuffer = await buildPptxBuffer(cleanTitle, content?.slides || [], {
            aspectRatio: content?.aspectRatio,
            headerFooter: content?.headerFooter
        });
    }

    if (fileBuffer) {
        fs.writeFileSync(diskPath, fileBuffer);
    } else {
        fs.writeFileSync(diskPath, Buffer.from(JSON.stringify(content || {})));
    }

    const fileSize = fs.statSync(diskPath).size;
    const finalUrl = `/uploads/office-media/${diskFileName}`;

    let document = null;
    if (existingDoc) {
        document = await prisma.document.update({
            where: { id: existingDoc.id },
            data: {
                name: `${cleanTitle}.${fileExt}`,
                fileName: diskFileName,
                fileType: fileExt,
                mimeType,
                fileSize,
                url: finalUrl,
                updatedAt: new Date()
            }
        });
    } else {
        document = await prisma.document.create({
            data: {
                schoolId,
                uploadedById: userId,
                folderId: targetSubfolder.id,
                name: `${cleanTitle}.${fileExt}`,
                fileName: diskFileName,
                fileType: fileExt,
                mimeType,
                fileSize,
                cloudinaryId: `office-media/${diskFileName}`,
                url: finalUrl,
                category: normalizedType,
                isPublic: false
            }
        });
    }

    let officeDoc = null;
    try {
        let existingDocs = [];
        if (!createCopy && officeDocId) {
            existingDocs = await prisma.$queryRawUnsafe(`
                SELECT "id", "created_by", "school_id" FROM "office_documents"
                WHERE "id" = $1::uuid AND "school_id" = $2::uuid LIMIT 1
            `, officeDocId, schoolId).catch(() => []);
        }
        if (!createCopy && existingDocs.length === 0) {
            existingDocs = await prisma.$queryRawUnsafe(`
                SELECT "id", "created_by", "school_id" FROM "office_documents"
                WHERE "title" = $1 AND "school_id" = $2::uuid AND "created_by" = $3::uuid AND "is_archived" = FALSE LIMIT 1
            `, cleanTitle, schoolId, userId).catch(() => []);
        }

        if (existingDocs.length > 0 && (await resolveOfficeDocPermission(existingDocs[0], req.user, req)) === 'edit') {
            const mergedMeta = {
                ...(existingDocs[0].metadata && typeof existingDocs[0].metadata === 'object' ? existingDocs[0].metadata : {}),
                documentId: document.id,
                fileUrl: finalUrl
            };
            const upd = await prisma.$queryRawUnsafe(`
                UPDATE "office_documents" SET
                    "title" = $1,
                    "current_content" = $2::jsonb,
                    "metadata" = $3::jsonb,
                    "updated_at" = NOW()
                WHERE "id" = $4::uuid
                RETURNING "id", "title", "doc_type", "current_content", "metadata", COALESCE("version", 1) AS "version", "updated_at"
            `, cleanTitle, JSON.stringify(content || {}), JSON.stringify(mergedMeta), existingDocs[0].id);
            officeDoc = upd[0];
        } else {
            const ins = await prisma.$queryRawUnsafe(`
                INSERT INTO "office_documents" (
                    "id", "school_id", "created_by", "title", "doc_type", "current_content", "metadata", "created_at", "updated_at"
                ) VALUES (
                    gen_random_uuid(), $1::uuid, $2::uuid, $3, $4, $5::jsonb, $6::jsonb, NOW(), NOW()
                ) RETURNING "id", "title", "doc_type", "current_content", "updated_at"
            `, schoolId, userId, cleanTitle, normalizedType, JSON.stringify(content || {}), JSON.stringify({ documentId: document.id, fileUrl: finalUrl }));
            officeDoc = ins[0];
        }
    } catch (dbErr) {
        console.warn('[SaveToMediaFiles] office_documents sync warning:', dbErr.message);
    }

    res.json({
        success: true,
        message: `Saved to ${targetSubfolder?.name || subfolderName}!`,
        data: {
            document,
            mediaDocId: document.id,
            officeDocument: officeDoc,
            folder: targetSubfolder,
            fileUrl: finalUrl
        }
    });
}));

/**
 * @route   GET /api/office/documents
 * @desc    Get all office documents owned by or shared directly with the user
 */
router.get('/', authenticate, asyncHandler(async (req, res) => {
    const { docType, search, limit = 50 } = req.query;
    const userId = req.user.id;
    const schoolId = req.user.schoolId;

    let query = `
        SELECT DISTINCT d."id", d."school_id", d."created_by", d."title", d."doc_type", d."metadata",
               d."is_archived", d."created_at", d."updated_at",
               CASE WHEN d."created_by" = $1::uuid THEN 'owner' ELSE COALESCE(s."permission", 'view') END AS "accessPermission"
        FROM "office_documents" d
        LEFT JOIN "office_document_shares" s
          ON s."document_id" = d."id"
         AND s."target_user_id" = $1::uuid
         AND (s."expires_at" IS NULL OR s."expires_at" > NOW())
        WHERE d."is_archived" = FALSE
          AND d."school_id" = $2::uuid
          AND (d."created_by" = $1::uuid OR s."id" IS NOT NULL)
    `;
    const params = [userId, schoolId];

    if (docType) {
        params.push(docType);
        query += ` AND d."doc_type" = $${params.length}`;
    }

    if (search) {
        params.push(`%${search}%`);
        query += ` AND d."title" ILIKE $${params.length}`;
    }

    query += ` ORDER BY d."updated_at" DESC LIMIT $${params.length + 1}`;
    params.push(parseInt(limit, 10));

    const docs = await prisma.$queryRawUnsafe(query, ...params);
    res.json({ success: true, data: docs });
}));

/**
 * @route   GET /api/office/documents/signatures
 * @desc    Get school/user's stored signatures from Office Media Files/Signatures
 */
router.get('/signatures', authenticate, asyncHandler(async (req, res) => {
    const { subfolders } = await getOrCreateOfficeMediaFolders(req.user.schoolId, req.user.id);
    const targetSubfolder = subfolders['Signatures'] || subfolders['Images'];
    if (!targetSubfolder) {
        return res.json({ success: true, data: [] });
    }

    const docs = await prisma.document.findMany({
        where: {
            schoolId: req.user.schoolId,
            folderId: targetSubfolder.id,
            deletedAt: null
        },
        orderBy: { createdAt: 'desc' },
        take: 30
    });

    const signatures = docs.map(doc => {
        let dataUrl = doc.url;
        if (doc.fileName) {
            const diskPath = path.join(OFFICE_MEDIA_DIR, path.basename(doc.fileName));
            if (fs.existsSync(diskPath)) {
                const buf = fs.readFileSync(diskPath);
                dataUrl = `data:image/png;base64,${buf.toString('base64')}`;
            }
        }
        return {
            id: doc.id,
            name: doc.name,
            dataUrl,
            url: doc.url,
            createdAt: doc.createdAt
        };
    });

    res.json({ success: true, data: signatures });
}));

/**
 * @route   POST /api/office/documents/signatures
 * @desc    Save a signature image to Office Media Files/Signatures
 */
router.post('/signatures', authenticate, asyncHandler(async (req, res) => {
    const { signatureDataUrl, title } = req.body;
    if (!signatureDataUrl) {
        return res.status(400).json({ success: false, message: 'Signature data is required' });
    }

    const userId = req.user.id;
    const schoolId = req.user.schoolId;
    const { subfolders } = await getOrCreateOfficeMediaFolders(schoolId, userId);

    const targetSubfolder = subfolders['Signatures'] || subfolders['Images'];
    ensureDirExists(OFFICE_MEDIA_DIR);

    const cleanTitle = (title || 'Signature').trim();
    const diskFileName = `signature_${Date.now()}_${Math.random().toString(36).substring(2, 6)}.png`;
    const diskPath = path.join(OFFICE_MEDIA_DIR, diskFileName);

    const cleanBase64 = signatureDataUrl.replace(/^data:image\/\w+;base64,/, '');
    const imgBuffer = Buffer.from(cleanBase64, 'base64');
    fs.writeFileSync(diskPath, imgBuffer);

    const doc = await prisma.document.create({
        data: {
            schoolId,
            uploadedById: userId,
            folderId: targetSubfolder.id,
            name: `${cleanTitle}.png`,
            fileName: diskFileName,
            fileType: 'png',
            mimeType: 'image/png',
            fileSize: imgBuffer.length,
            cloudinaryId: `office-media/${diskFileName}`,
            url: `/uploads/office-media/${diskFileName}`,
            category: 'signature',
            isPublic: false
        }
    });

    res.json({
        success: true,
        data: {
            id: doc.id,
            name: doc.name,
            dataUrl: signatureDataUrl,
            url: doc.url,
            createdAt: doc.createdAt
        }
    });
}));

/**
 * @route   DELETE /api/office/documents/signatures/:id
 * @desc    Delete a saved signature (scoped to school/uploader)
 */
router.delete('/signatures/:id', authenticate, asyncHandler(async (req, res) => {
    const { id } = req.params;
    const existing = await prisma.document.findFirst({
        where: { id, schoolId: req.user.schoolId, deletedAt: null },
        select: { id: true, uploadedById: true }
    });
    if (!existing) {
        return res.status(404).json({ success: false, message: 'Signature not found' });
    }
    if (existing.uploadedById !== req.user.id && !['admin', 'principal'].includes(req.user.role)) {
        return res.status(403).json({ success: false, message: 'Not authorized to remove this signature' });
    }
    await prisma.document.update({
        where: { id: existing.id },
        data: { deletedAt: new Date() }
    });
    res.json({ success: true, message: 'Signature removed' });
}));

/**
 * @route   GET /api/office/documents/drive/:fileId
 * @desc    Fetch and parse a Google Drive file directly into Word, Excel, Slides, or PDF
 */
router.get('/drive/:fileId', authenticate, asyncHandler(async (req, res) => {
    const { fileId } = req.params;
    const googleDriveService = require('../services/googleDrive');
    const driveService = (req.user && googleDriveService.forUser)
        ? (googleDriveService.forUser(req.user) || googleDriveService)
        : googleDriveService;

    const metadata = await driveService.getFileMetadata(fileId);
    const buffer = await driveService.downloadFileBuffer(fileId);

    const mime = (metadata.mimeType || '').toLowerCase();
    const filename = metadata.name || 'Untitled';
    const ext = filename.split('.').pop().toLowerCase();

    const isSheet = mime.includes('spreadsheet') || mime.includes('excel') || ['xlsx', 'xls', 'csv'].includes(ext);
    const isPresentation = mime.includes('presentation') || mime.includes('powerpoint') || ['pptx', 'ppt', 'odp'].includes(ext);
    const isPdf = ext === 'pdf' || mime.includes('pdf');

    if (isPdf) {
        return res.json({
            success: true,
            data: {
                docType: 'pdf',
                driveFileId: fileId,
                title: filename.replace(/\.pdf$/i, ''),
                source: 'google_drive',
                fileBase64: `data:application/pdf;base64,${buffer.toString('base64')}`,
                metadata: {
                    originalName: filename,
                    mimeType: 'application/pdf',
                    size: metadata.size || buffer.length,
                    modifiedTime: metadata.modifiedTime
                }
            }
        });
    }

    if (isPresentation) {
        let parsedDeck;
        try {
            parsedDeck = await parsePptxBuffer(buffer);
        } catch {
            parsedDeck = {
                slides: [{
                    id: 'slide_1',
                    title: filename.replace(/\.(pptx|ppt|odp)$/i, ''),
                    subtitle: 'Imported presentation from Google Drive',
                    layout: 'title',
                    bgColor: '#0f172a',
                    textColor: '#f8fafc',
                    elements: []
                }]
            };
        }
        return res.json({
            success: true,
            data: {
                docType: 'presentation',
                driveFileId: fileId,
                title: filename.replace(/\.(pptx|ppt|odp)$/i, ''),
                source: 'google_drive',
                content: {
                    activeSlide: 0,
                    slides: parsedDeck.slides
                },
                metadata: {
                    originalName: filename,
                    mimeType: metadata.mimeType,
                    size: metadata.size,
                    modifiedTime: metadata.modifiedTime
                }
            }
        });
    }

    if (isSheet) {
        const parsedContent = parseSpreadsheetBufferToSheets(buffer);
        return res.json({
            success: true,
            data: {
                docType: 'excel',
                driveFileId: fileId,
                title: filename.replace(/\.(xlsx|xls|csv)$/i, ''),
                source: 'google_drive',
                content: parsedContent,
                metadata: {
                    originalName: filename,
                    mimeType: metadata.mimeType,
                    size: metadata.size,
                    modifiedTime: metadata.modifiedTime
                }
            }
        });
    }

    let htmlContent = '';
    let plainText = '';

    if (ext === 'docx' || mime.includes('word') || mime.includes('document')) {
        const [conversion, textConversion] = await Promise.all([
            mammoth.convertToHtml({ buffer }),
            mammoth.extractRawText({ buffer })
        ]);
        htmlContent = conversion.value;
        plainText = textConversion.value;
    } else if (ext === 'txt' || ext === 'md') {
        plainText = buffer.toString('utf8');
        htmlContent = `<pre style="font-family: monospace; white-space: pre-wrap;">${plainText.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>`;
    } else {
        plainText = buffer.toString('utf8');
        htmlContent = `<p>${plainText.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>')}</p>`;
    }

    return res.json({
        success: true,
        data: {
            docType: 'word',
            driveFileId: fileId,
            title: filename.replace(/\.(docx|doc|odt|txt|md)$/i, ''),
            source: 'google_drive',
            content: {
                html: htmlContent || `<h1>${filename}</h1><p>Document loaded from Google Drive.</p>`,
                plainText,
                wordCount: plainText ? plainText.trim().split(/\s+/).length : 0
            },
            metadata: {
                originalName: filename,
                mimeType: metadata.mimeType,
                size: metadata.size,
                modifiedTime: metadata.modifiedTime
            }
        }
    });
}));

/**
 * @route   GET /api/office/documents/:id/download-parsed
 * @desc    Download & parse an office_document or standard CloudVault Document into structured editor JSON
 */
router.get('/:id/download-parsed', optionalAuth, asyncHandler(async (req, res) => {
    const docId = req.params.id;
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(docId)) {
        return res.status(400).json({ success: false, message: 'Invalid document ID' });
    }

    // 1. Check office_documents directly
    const officeRows = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by", "title", "doc_type", "current_content", "metadata",
               COALESCE("version", 1) AS "version", "updated_at"
        FROM "office_documents"
        WHERE "id" = $1::uuid
    `, docId).catch(() => []);

    if (officeRows.length > 0) {
        const doc = officeRows[0];
        const perm = await resolveOfficeDocPermission(doc, req.user, req);
        if (!perm) {
            return res.status(403).json({ success: false, message: 'You do not have permission to view this document' });
        }
        return res.json({
            success: true,
            data: {
                officeDocId: doc.id,
                mediaDocId: doc.metadata?.documentId || null,
                title: doc.title,
                docType: doc.doc_type,
                version: Number(doc.version) || 1,
                updated_at: doc.updated_at,
                permission: perm,
                content: doc.current_content || {}
            }
        });
    }

    // 2. Fallback: Load standard CloudVault Document, find or provision its linked office_documents record
    const resolved = await resolveOrProvisionOfficeDocFromStandardId(docId, req, { allowCreate: true });
    if (!resolved) {
        return res.status(404).json({ success: false, message: 'Document not found' });
    }
    if (resolved.status) {
        return res.status(resolved.status).json({ success: false, message: resolved.message });
    }
    if (resolved.officeDoc) {
        const doc = resolved.officeDoc;
        return res.json({
            success: true,
            data: {
                officeDocId: doc.id,
                mediaDocId: resolved.standardDoc.id,
                title: doc.title || resolved.standardDoc.name.replace(/\.[^/.]+$/, ''),
                docType: doc.doc_type,
                version: Number(doc.version) || 1,
                updated_at: doc.updated_at,
                permission: resolved.permission || 'edit',
                content: doc.current_content || {}
            }
        });
    }

    // View-only standard document without pre-existing office link
    return res.json({
        success: true,
        data: {
            officeDocId: null,
            mediaDocId: resolved.standardDoc.id,
            title: resolved.parsed?.cleanTitle || (resolved.standardDoc.name || 'Document').replace(/\.[^/.]+$/, ''),
            docType: resolved.parsed?.docType || 'word',
            version: 1,
            updated_at: resolved.standardDoc.updatedAt,
            permission: resolved.permission || 'view',
            content: resolved.parsed?.content || {}
        }
    });
}));

/**
 * @route   POST /api/office/documents/:id/share-to-class
 * @desc    Share a Word/Excel/PPT file directly with a Class and notify students
 */
router.post('/:id/share-to-class', authenticate, asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { classId, title, docType = 'word', content, message = '' } = req.body;
    const schoolId = req.user.schoolId;
    const userId = req.user.id;

    if (!classId) {
        return res.status(400).json({ success: false, message: 'Target classId is required' });
    }

    const cls = await prisma.class.findFirst({
        where: { id: classId, schoolId },
        include: { enrollments: { where: { status: 'active' }, select: { studentId: true } } }
    });
    if (!cls) {
        return res.status(404).json({ success: false, message: 'Target class not found' });
    }

    const { subfolders } = await getOrCreateOfficeMediaFolders(schoolId, userId);
    const normalizedType = String(docType).toLowerCase();
    const cleanTitle = (title || 'Shared Resource').trim();
    const subfolderName = normalizedType === 'excel'
        ? 'Excel Spreadsheets'
        : normalizedType === 'presentation'
        ? 'Presentations (Slides)'
        : 'Word Documents';
    const ext = normalizedType === 'excel' ? 'xlsx' : normalizedType === 'presentation' ? 'pptx' : 'docx';
    const mimeType = normalizedType === 'excel'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : normalizedType === 'presentation'
        ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
        : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

    ensureDirExists(OFFICE_MEDIA_DIR);
    const diskFileName = `shared_${cleanTitle.replace(/[^a-zA-Z0-9_\-.]/g, '_')}_${Date.now()}.${ext}`;
    const diskPath = path.join(OFFICE_MEDIA_DIR, diskFileName);

    let buffer = null;
    if (normalizedType === 'excel') {
        buffer = await buildExcelJsBuffer(content?.sheets || [], {
            title: cleanTitle,
            freezeHeader: content?.freezeHeader,
            freezeCol: content?.freezeCol,
            printSettings: content?.printSettings,
            headerFooter: content?.headerFooter
        });
    } else if (normalizedType === 'presentation') {
        buffer = await buildPptxBuffer(cleanTitle, content?.slides || [], {
            aspectRatio: content?.aspectRatio,
            headerFooter: content?.headerFooter
        });
    } else {
        buffer = await buildDocxBuffer(cleanTitle, content || {});
    }
    fs.writeFileSync(diskPath, buffer);

    const document = await prisma.document.create({
        data: {
            schoolId,
            uploadedById: userId,
            folderId: subfolders[subfolderName]?.id || null,
            name: `${cleanTitle}.${ext}`,
            fileName: diskFileName,
            fileType: ext,
            mimeType,
            fileSize: buffer.length,
            cloudinaryId: `office-media/${diskFileName}`,
            url: `/uploads/office-media/${diskFileName}`,
            category: normalizedType,
            isPublic: false
        }
    });

    const share = await prisma.documentShare.create({
        data: {
            documentId: document.id,
            sharedById: userId,
            targetType: 'class',
            targetClassId: classId,
            message: message || `Shared ${normalizedType} resource "${cleanTitle}" with ${cls.name}`,
            permission: req.body.permission === 'view' ? 'view' : 'download',
            expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt) : null
        }
    });

    const studentIds = cls.enrollments.map(e => e.studentId).filter(Boolean);
    if (studentIds.length > 0) {
        const editorRoute = normalizedType === 'excel' ? 'excel-editor' : normalizedType === 'presentation' ? 'slides-editor' : 'word-editor';
        await prisma.notification.createMany({
            data: studentIds.map(sid => ({
                userId: sid,
                title: `New Class Material: ${cleanTitle}`,
                message: message || `${req.user.firstName || 'Instructor'} shared "${cleanTitle}.${ext}" with ${cls.name}.`,
                type: 'document_shared',
                reference_type: 'document',
                reference_id: document.id,
                action_url: id && id !== 'new' ? `/documents/${editorRoute}?id=${id}` : `/documents/view?id=${document.id}`
            }))
        }).catch(() => null);
    }

    res.json({
        success: true,
        message: `Shared "${cleanTitle}.${ext}" with ${cls.name} (${studentIds.length} students notified)`,
        data: { document, share, notifiedStudentsCount: studentIds.length }
    });
}));

/**
 * @route   GET /api/office/documents/shared/:token
 * @desc    Resolve an office document via institutional or public share link token
 */
router.get('/shared/:token', optionalAuth, asyncHandler(async (req, res) => {
    const token = String(req.params.token || '').trim();
    if (!token) {
        return res.status(400).json({ success: false, message: 'Share token is required' });
    }

    await ensureOfficeCollabSchema();

    const linkRows = await prisma.$queryRawUnsafe(`
        SELECT l."id" AS "linkId", l."document_id", l."permission", COALESCE(l."access_scope", 'institution') AS "access_scope",
               l."created_by", l."expires_at",
               d."id", d."school_id", d."created_by" AS "doc_creator", d."title", d."doc_type",
               d."current_content", d."metadata", COALESCE(d."version", 1) AS "version",
               d."is_archived", d."created_at", d."updated_at"
        FROM "office_document_share_links" l
        JOIN "office_documents" d ON d."id" = l."document_id"
        WHERE l."token" = $1 AND d."is_archived" = FALSE
        LIMIT 1
    `, token).catch(() => []);

    if (linkRows.length === 0) {
        return res.status(404).json({ success: false, message: 'Share link not found or expired' });
    }
    const row = linkRows[0];
    if (row.expires_at && new Date(row.expires_at) < new Date()) {
        return res.status(410).json({ success: false, message: 'This share link has expired' });
    }

    const accessScope = row.access_scope || 'institution';
    if (accessScope !== 'public') {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                requiresAuth: true,
                message: 'Please sign in with your institutional account to open this shared workbook.'
            });
        }
        if (row.school_id && req.user.schoolId && row.school_id !== req.user.schoolId) {
            return res.status(403).json({ success: false, message: 'This share link belongs to another institution' });
        }
    }

    // Record grant for authenticated school users so subsequent access works seamlessly
    if (req.user?.id && row.doc_creator !== req.user.id && (!row.school_id || !req.user.schoolId || row.school_id === req.user.schoolId)) {
        await prisma.$queryRawUnsafe(`
            INSERT INTO "office_document_shares" (
                "id", "document_id", "target_user_id", "shared_by", "permission", "message", "expires_at", "created_at"
            ) VALUES (
                gen_random_uuid(), $1::uuid, $2::uuid, $3::uuid, $4, $5, $6, NOW()
            )
            ON CONFLICT ("document_id", "target_user_id") DO UPDATE
              SET "permission" = CASE WHEN "office_document_shares"."permission" = 'edit' THEN 'edit' ELSE EXCLUDED."permission" END,
                  "expires_at" = EXCLUDED."expires_at"
        `, row.document_id, req.user.id, row.created_by || req.user.id, row.permission || 'view', `link:${row.linkId}`, row.expires_at || null).catch(() => null);
    }

    const effectivePermission = (req.user && canAccessOfficeDoc({ school_id: row.school_id, created_by: row.doc_creator }, req.user))
        ? 'edit'
        : row.permission;

    res.json({
        success: true,
        data: {
            id: row.id,
            school_id: row.school_id,
            created_by: row.doc_creator,
            title: row.title,
            doc_type: row.doc_type,
            current_content: row.current_content,
            metadata: row.metadata,
            version: Number(row.version) || 1,
            permission: effectivePermission,
            accessScope,
            created_at: row.created_at,
            updated_at: row.updated_at
        }
    });
}));

/**
 * @route   GET /api/office/documents/:id/shares
 * @desc    List active user grants & share links for an office document
 */
router.get('/:id/shares', authenticate, asyncHandler(async (req, res) => {
    const docId = req.params.id;
    const docs = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by" FROM "office_documents" WHERE "id" = $1::uuid
    `, docId).catch(() => []);
    if (docs.length === 0) {
        return res.status(404).json({ success: false, message: 'Document not found' });
    }
    if (!(await resolveOfficeDocPermission(docs[0], req.user, req))) {
        return res.status(403).json({ success: false, message: 'Access denied' });
    }

    await ensureOfficeCollabSchema();

    const [rawShares, rawLinks] = await Promise.all([
        prisma.$queryRawUnsafe(`
            SELECT "id", "target_user_id", "permission", "expires_at", "created_at"
            FROM "office_document_shares"
            WHERE "document_id" = $1::uuid
            ORDER BY "created_at" DESC
        `, docId).catch(() => []),
        prisma.$queryRawUnsafe(`
            SELECT "id", "token", "permission", COALESCE("access_scope", 'institution') AS "access_scope", "expires_at", "created_at"
            FROM "office_document_share_links"
            WHERE "document_id" = $1::uuid
            ORDER BY "created_at" DESC
        `, docId).catch(() => [])
    ]);

    const userIds = rawShares.map(s => s.target_user_id).filter(Boolean);
    const users = userIds.length > 0
        ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, firstName: true, lastName: true, email: true, role: true } })
        : [];
    const userMap = new Map(users.map(u => [u.id, u]));

    const userShares = rawShares.map(s => {
        const u = userMap.get(s.target_user_id);
        return {
            id: s.id,
            userId: s.target_user_id,
            userName: u ? `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email : s.target_user_id,
            role: u?.role || '',
            permission: s.permission,
            expiresAt: s.expires_at
        };
    });

    const shareLinks = rawLinks.map(l => ({
        id: l.id,
        token: l.token,
        permission: l.permission,
        accessScope: l.access_scope || 'institution',
        expiresAt: l.expires_at,
        createdAt: l.created_at
    }));

    res.json({ success: true, data: { userShares, shareLinks } });
}));

/**
 * @route   POST /api/office/documents/:id/share-users
 * @desc    Grant specific teachers/students view, download, or edit access to an office document
 */
router.post('/:id/share-users', authenticate, asyncHandler(async (req, res) => {
    const docId = req.params.id;
    const { userIds = [], permission = 'download', message = '', expiresAt = null } = req.body;
    if (!Array.isArray(userIds) || userIds.length === 0) {
        return res.status(400).json({ success: false, message: 'At least one target userId is required' });
    }

    const docs = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by", "title", "doc_type" FROM "office_documents" WHERE "id" = $1::uuid
    `, docId).catch(() => []);
    if (docs.length === 0) {
        return res.status(404).json({ success: false, message: 'Document not found' });
    }
    const perm = await resolveOfficeDocPermission(docs[0], req.user, req);
    if (perm !== 'edit') {
        return res.status(403).json({ success: false, message: 'Only document owners or editors can manage sharing' });
    }

    const safePerm = ['view', 'download', 'edit'].includes(permission) ? permission : 'download';
    const validTargets = await prisma.user.findMany({
        where: { id: { in: userIds }, schoolId: req.user.schoolId },
        select: { id: true }
    });
    const expDate = expiresAt ? new Date(expiresAt) : null;

    for (const target of validTargets) {
        await prisma.$queryRawUnsafe(`
            INSERT INTO "office_document_shares" (
                "id", "document_id", "target_user_id", "shared_by", "permission", "message", "expires_at", "created_at"
            ) VALUES (
                gen_random_uuid(), $1::uuid, $2::uuid, $3::uuid, $4, $5, $6, NOW()
            )
            ON CONFLICT ("document_id", "target_user_id") DO UPDATE
              SET "permission" = EXCLUDED."permission",
                  "message" = EXCLUDED."message",
                  "expires_at" = EXCLUDED."expires_at",
                  "shared_by" = EXCLUDED."shared_by"
        `, docId, target.id, req.user.id, safePerm, message || '', expDate);
    }

    const doc = docs[0];
    const editorRoute = doc.doc_type === 'excel' ? 'excel-editor' : doc.doc_type === 'presentation' ? 'slides-editor' : 'word-editor';
    if (validTargets.length > 0) {
        await prisma.notification.createMany({
            data: validTargets.map(t => ({
                userId: t.id,
                title: `Document Shared: ${doc.title}`,
                message: message || `${req.user.firstName || 'A colleague'} granted you ${safePerm} access to "${doc.title}".`,
                type: 'document_shared',
                reference_type: 'office_document',
                reference_id: doc.id,
                action_url: `/documents/${editorRoute}?id=${doc.id}`
            }))
        }).catch(() => null);
    }

    res.json({ success: true, message: `Shared "${doc.title}" with ${validTargets.length} user(s)`, data: { count: validTargets.length } });
}));

/**
 * @route   POST /api/office/documents/:id/share-link
 * @desc    Generate a token-based institutional or public share link
 */
router.post('/:id/share-link', authenticate, asyncHandler(async (req, res) => {
    const docId = req.params.id;
    const { permission = 'view', accessScope = 'institution', expiresInDays = null } = req.body;

    await ensureOfficeCollabSchema();

    const docs = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by", "title" FROM "office_documents" WHERE "id" = $1::uuid
    `, docId).catch(() => []);
    if (docs.length === 0) {
        return res.status(404).json({ success: false, message: 'Document not found' });
    }
    const perm = await resolveOfficeDocPermission(docs[0], req.user, req);
    if (perm !== 'edit') {
        return res.status(403).json({ success: false, message: 'Only document owners or editors can create share links' });
    }

    const safePerm = ['view', 'download', 'edit'].includes(permission) ? permission : 'view';
    const safeScope = ['institution', 'public'].includes(accessScope) ? accessScope : 'institution';
    const token = crypto.randomBytes(16).toString('hex');
    const expDate = expiresInDays ? new Date(Date.now() + Number(expiresInDays) * 86400000) : null;

    const inserted = await prisma.$queryRawUnsafe(`
        INSERT INTO "office_document_share_links" (
            "id", "document_id", "token", "permission", "access_scope", "created_by", "expires_at", "created_at"
        ) VALUES (
            gen_random_uuid(), $1::uuid, $2, $3, $4, $5::uuid, $6, NOW()
        )
        RETURNING "id", "token", "permission", "access_scope" AS "accessScope", "expires_at", "created_at"
    `, docId, token, safePerm, safeScope, req.user.id, expDate);

    res.status(201).json({ success: true, data: inserted[0] });
}));

/**
 * @route   DELETE /api/office/documents/:id/shares/:grantId
 * @desc    Revoke a collaborator grant or share link
 */
router.delete('/:id/shares/:grantId', authenticate, asyncHandler(async (req, res) => {
    const { id: docId, grantId } = req.params;
    const isLink = req.query.type === 'link';

    const docs = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by" FROM "office_documents" WHERE "id" = $1::uuid
    `, docId).catch(() => []);
    if (docs.length === 0) {
        return res.status(404).json({ success: false, message: 'Document not found' });
    }
    const perm = await resolveOfficeDocPermission(docs[0], req.user, req);
    if (perm !== 'edit') {
        return res.status(403).json({ success: false, message: 'Permission denied' });
    }

    if (isLink) {
        await prisma.$queryRawUnsafe(`
            DELETE FROM "office_document_share_links"
            WHERE "document_id" = $1::uuid AND ("id"::text = $2 OR "token" = $2)
        `, docId, grantId).catch(() => null);
        await prisma.$queryRawUnsafe(`
            DELETE FROM "office_document_shares"
            WHERE "document_id" = $1::uuid AND "message" = $2
        `, docId, `link:${grantId}`).catch(() => null);
    } else {
        await prisma.$queryRawUnsafe(`
            DELETE FROM "office_document_shares"
            WHERE "document_id" = $1::uuid AND "id" = $2::uuid
        `, docId, grantId).catch(() => null);
    }

    res.json({ success: true, message: 'Share grant revoked' });
}));

/**
 * @route   GET /api/office/documents/:id
 * @desc    Get single document with full current_content (owner, collaborator, or share link)
 */
router.get('/:id', optionalAuth, asyncHandler(async (req, res) => {
    const docId = req.params.id;
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(docId)) {
        return res.status(404).json({ success: false, message: 'Document not found' });
    }

    await ensureOfficeCollabSchema();

    const docs = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by", "title", "doc_type", "current_content",
               "metadata", COALESCE("version", 1) AS "version", "is_archived", "created_at", "updated_at"
        FROM "office_documents"
        WHERE "id" = $1::uuid
    `, docId).catch(() => []);

    if (docs.length > 0) {
        const doc = docs[0];
        const perm = await resolveOfficeDocPermission(doc, req.user, req);
        if (!perm) {
            return res.status(req.user ? 403 : 401).json({ success: false, message: 'You do not have permission to view this document' });
        }
        return res.json({ success: true, data: { ...doc, version: Number(doc.version) || 1, permission: perm } });
    }

    if (!req.user) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const standardDoc = await prisma.document.findUnique({ where: { id: docId } });
    if (standardDoc && !standardDoc.deletedAt) {
        const allowed = await canAccessStandardDoc(standardDoc, req.user);
        if (!allowed) {
            return res.status(403).json({ success: false, message: 'You do not have permission to view this document' });
        }
        return res.json({
            success: true,
            data: {
                id: standardDoc.id,
                title: standardDoc.name || standardDoc.fileName,
                doc_type: standardDoc.fileType?.toLowerCase(),
                url: standardDoc.url,
                file_name: standardDoc.fileName,
                file_type: standardDoc.fileType,
                mime_type: standardDoc.mimeType,
                created_at: standardDoc.createdAt,
                updated_at: standardDoc.updatedAt
            }
        });
    }

    return res.status(404).json({ success: false, message: 'Document not found' });
}));

/**
 * @route   POST /api/office/documents
 * @desc    Create a new Office Document (Word, Excel, Presentation)
 */
router.post('/', authenticate, asyncHandler(async (req, res) => {
    const title = req.body.title;
    const docType = req.body.docType || req.body.doc_type;
    const content = req.body.content ?? req.body.current_content;
    const metadata = req.body.metadata;

    if (!docType || !['word', 'excel', 'presentation'].includes(docType)) {
        return res.status(400).json({ success: false, message: 'Valid docType is required (word, excel, presentation)' });
    }

    const docTitle = (title || (docType === 'word' ? 'Untitled Document' : docType === 'excel' ? 'Untitled Spreadsheet' : 'Untitled Presentation')).trim();
    const userId = req.user.id;
    const schoolId = req.user.schoolId;

    let initialContent = content;
    if (!initialContent) {
        if (docType === 'word') {
            initialContent = {
                html: '<h1>Untitled Document</h1><p>Start writing your lab report or class notes here...</p>',
                plainText: 'Untitled Document\nStart writing your lab report or class notes here...',
                wordCount: 12
            };
        } else if (docType === 'excel') {
            initialContent = {
                activeSheet: 'Sheet1',
                sheets: [
                    {
                        name: 'Sheet1',
                        rows: 50,
                        cols: 26,
                        cells: {
                            A1: { val: 'Item', bold: true, bg: '#f1f5f9' },
                            B1: { val: 'Quantity', bold: true, bg: '#f1f5f9' },
                            C1: { val: 'Unit Price', bold: true, bg: '#f1f5f9' },
                            D1: { val: 'Total', bold: true, bg: '#f1f5f9' },
                            A2: { val: 'Resistor 100Ω' },
                            B2: { val: 10 },
                            C2: { val: 5 },
                            D2: { formula: '=B2*C2', val: 50 },
                            A3: { val: 'Capacitor 10μF' },
                            B3: { val: 4 },
                            C3: { val: 15 },
                            D3: { formula: '=B3*C3', val: 60 },
                            A4: { val: 'Total Amount', bold: true },
                            D4: { formula: '=SUM(D2:D3)', val: 110, bold: true, bg: '#e0f2fe' }
                        }
                    }
                ]
            };
        } else {
            initialContent = {
                activeSlide: 0,
                slides: [
                    {
                        id: 'slide_1',
                        title: 'Lab Lecture & Presentation',
                        subtitle: 'Academic Session 2026-27',
                        layout: 'title',
                        bgColor: '#0f172a',
                        textColor: '#f8fafc',
                        elements: [{ id: 'el_1_1', type: 'text', content: 'Interactive Classroom Deck • Double-click any field to edit' }]
                    }
                ]
            };
        }
    }

    await ensureOfficeCollabSchema();

    const created = await prisma.$queryRawUnsafe(`
        INSERT INTO "office_documents" (
            "id", "school_id", "created_by", "title", "doc_type", "current_content",
            "metadata", "version", "created_at", "updated_at"
        ) VALUES (
            gen_random_uuid(), $1::uuid, $2::uuid, $3, $4, $5::jsonb, $6::jsonb, 1, NOW(), NOW()
        ) RETURNING "id", "title", "doc_type", "current_content", "metadata", "version", "created_at", "updated_at"
    `,
        schoolId,
        userId,
        docTitle,
        docType,
        JSON.stringify(initialContent),
        JSON.stringify(metadata || {})
    );

    const creatorInfo = resolveAuthorInfo(req);
    await prisma.$queryRawUnsafe(`
        INSERT INTO "office_document_revisions" (
            "id", "document_id", "author_id", "version_number", "version_name",
            "is_named", "is_auto", "author_name", "author_color",
            "collaborator_ids", "diff_meta", "snapshot", "change_summary", "created_at"
        ) VALUES (
            gen_random_uuid(), $1::uuid, $2::uuid, 1, 'Initial Version',
            FALSE, FALSE, $3, $4,
            $5::jsonb, $6::jsonb, $7::jsonb, 'Initial Creation', NOW()
        )
    `,
        created[0].id,
        userId,
        creatorInfo.authorName,
        creatorInfo.authorColor,
        JSON.stringify([{ id: creatorInfo.authorId, name: creatorInfo.authorName, color: creatorInfo.authorColor, count: 1 }]),
        JSON.stringify({ summary: 'Initial Creation', stats: { added: 1, updated: 0, deleted: 0, formulas: 0, totalChanged: 1 }, authors: [{ id: creatorInfo.authorId, name: creatorInfo.authorName, color: creatorInfo.authorColor, count: 1 }] }),
        JSON.stringify(initialContent)
    );

    res.status(201).json({ success: true, data: { ...created[0], version: Number(created[0].version) || 1 } });
}));

/**
 * @route   PUT /api/office/documents/:id
 * @desc    Save / Auto-save Document Content & Title (owner, collaborator, or public edit link)
 */
router.put('/:id', optionalAuth, asyncHandler(async (req, res) => {
    const requestedId = req.params.id;
    const title = req.body.title;
    const content = req.body.content ?? req.body.current_content;
    const metadata = req.body.metadata;

    await ensureOfficeCollabSchema();

    let existing = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by", "doc_type", "metadata", "current_content", COALESCE("version", 1) AS "version"
        FROM "office_documents" WHERE "id" = $1::uuid
    `, requestedId).catch(() => []);

    let resolvedStandardDoc = null;
    if (existing.length === 0) {
        const resolved = await resolveOrProvisionOfficeDocFromStandardId(requestedId, req, { allowCreate: true });
        if (!resolved) {
            return res.status(404).json({ success: false, message: 'Document not found' });
        }
        if (resolved.status) {
            return res.status(resolved.status).json({ success: false, message: resolved.message });
        }
        if (!resolved.officeDoc) {
            return res.status(403).json({ success: false, message: 'You have view-only access to this document' });
        }
        existing = [resolved.officeDoc];
        resolvedStandardDoc = resolved.standardDoc;
    }

    const docId = existing[0].id;
    const perm = await resolveOfficeDocPermission(existing[0], req.user, req);
    if (perm !== 'edit') {
        return res.status(perm || req.user ? 403 : 401).json({ success: false, message: 'You have view-only access to this document' });
    }

    const cleanTitle = typeof title === 'string' && title.trim() ? title.trim() : null;
    const mergedMetadata = metadata && typeof metadata === 'object'
        ? {
            ...(existing[0].metadata && typeof existing[0].metadata === 'object' ? existing[0].metadata : {}),
            ...metadata
        }
        : null;
    const updated = await prisma.$queryRawUnsafe(`
        UPDATE "office_documents" SET
            "title" = COALESCE($1, "title"),
            "current_content" = COALESCE($2::jsonb, "current_content"),
            "metadata" = COALESCE($3::jsonb, "metadata"),
            "version" = COALESCE("version", 1) + 1,
            "updated_at" = NOW()
        WHERE "id" = $4::uuid
        RETURNING "id", "title", "doc_type", "current_content", "metadata", "version", "updated_at"
    `,
        cleanTitle,
        content ? JSON.stringify(content) : null,
        mergedMetadata ? JSON.stringify(mergedMetadata) : null,
        docId
    );

    // Keep linked CloudVault Media document name synchronized on rename
    const meta = (mergedMetadata || existing[0].metadata) && typeof (mergedMetadata || existing[0].metadata) === 'object'
        ? (mergedMetadata || existing[0].metadata)
        : {};
    const linkedMediaDocId = req.body.mediaDocId || meta.documentId || resolvedStandardDoc?.id || null;
    if (cleanTitle && linkedMediaDocId) {
        const docType = String(existing[0].doc_type || '').toLowerCase();
        const ext = docType === 'excel' ? 'xlsx' : docType === 'presentation' ? 'pptx' : 'docx';
        await prisma.document.updateMany({
            where: { id: linkedMediaDocId, schoolId: existing[0].school_id },
            data: { name: `${cleanTitle}.${ext}`, updatedAt: new Date() }
        }).catch(() => {});
    }

    const authorInfo = resolveAuthorInfo(req);
    const revOutcome = await recordDocumentRevisionCheckpoint(prisma, {
        docId,
        prevContent: existing[0].current_content,
        nextContent: updated[0]?.current_content ?? content ?? existing[0].current_content,
        authorInfo,
        actionType: cleanTitle && !content ? 'rename' : 'save',
        changeSummary: req.body?.changeSummary || (cleanTitle && !content ? `Renamed workbook to "${cleanTitle}"` : null),
        forceNew: Boolean(req.body?.createRevision),
        versionName: req.body?.versionName || null,
        isNamed: Boolean(req.body?.versionName),
        isAuto: !req.body?.versionName
    });
    const io = req.app.get('io');
    if (io && revOutcome?.revision) {
        io.to(`sheet-${docId}`).emit('doc:revision-created', {
            docId,
            revision: revOutcome.revision,
            createdNew: revOutcome.createdNew,
            event: revOutcome.event
        });
    }

    res.json({
        success: true,
        data: {
            ...updated[0],
            mediaDocId: linkedMediaDocId,
            version: Number(updated[0].version) || 1
        }
    });
}));

/**
 * @route   PATCH /api/office/documents/:id/cells
 * @desc    Incremental collaborative delta patch with optimistic concurrency & Socket.IO broadcast
 */
router.patch('/:id/cells', optionalAuth, asyncHandler(async (req, res) => {
    const requestedId = req.params.id;
    const { baseVersion = null, title = null, sheetPatches = [], clientOpId = null } = req.body || {};

    await ensureOfficeCollabSchema();

    let effectiveDocId = requestedId;
    let resolvedMediaDocId = null;
    const directCheck = await prisma.$queryRawUnsafe(
        `SELECT "id" FROM "office_documents" WHERE "id" = $1::uuid AND "is_archived" = FALSE LIMIT 1`,
        requestedId
    ).catch(() => []);
    if (directCheck.length === 0) {
        const resolved = await resolveOrProvisionOfficeDocFromStandardId(requestedId, req, { allowCreate: true });
        if (!resolved) {
            return res.status(404).json({ success: false, message: 'Document not found' });
        }
        if (resolved.status) {
            return res.status(resolved.status).json({ success: false, message: resolved.message });
        }
        if (!resolved.officeDoc) {
            return res.status(403).json({ success: false, message: 'You have view-only access to this workbook' });
        }
        effectiveDocId = resolved.officeDoc.id;
        resolvedMediaDocId = resolved.standardDoc?.id || null;
    }

    const docId = effectiveDocId;
    const result = await prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRawUnsafe(`
            SELECT "id", "school_id", "created_by", "title", "doc_type", "current_content",
                   "metadata", COALESCE("version", 1) AS "version"
            FROM "office_documents"
            WHERE "id" = $1::uuid AND "is_archived" = FALSE
            FOR UPDATE
        `, docId);

        if (rows.length === 0) {
            return { status: 404, body: { success: false, message: 'Document not found' } };
        }
        const doc = rows[0];
        const perm = await resolveOfficeDocPermission(doc, req.user, req);
        if (perm !== 'edit') {
            return {
                status: perm || req.user ? 403 : 401,
                body: { success: false, message: 'You have view-only access to this workbook' }
            };
        }

        const currentVersion = Number(doc.version) || 1;
        const patchOutcome = applySheetPatches(doc.current_content || {}, sheetPatches, {
            baseVersion: typeof baseVersion === 'number' ? baseVersion : null,
            currentVersion
        });

        if (patchOutcome.structuralConflict) {
            return {
                status: 409,
                body: {
                    success: false,
                    conflict: true,
                    message: 'Workbook structure changed by another collaborator. Refreshing latest state.',
                    data: {
                        version: currentVersion,
                        title: doc.title,
                        current_content: doc.current_content
                    }
                }
            };
        }

        const nextTitle = title ? String(title).trim() : null;
        const updated = await tx.$queryRawUnsafe(`
            UPDATE "office_documents" SET
                "title" = COALESCE($1, "title"),
                "current_content" = $2::jsonb,
                "version" = COALESCE("version", 1) + 1,
                "updated_at" = NOW()
            WHERE "id" = $3::uuid
            RETURNING "id", "title", "version", "updated_at"
        `, nextTitle, JSON.stringify(patchOutcome.content), docId);

        return {
            status: 200,
            prevContent: doc.current_content,
            nextContent: patchOutcome.content,
            appliedOps: patchOutcome.appliedOps,
            body: {
                success: true,
                data: {
                    id: updated[0].id,
                    mediaDocId: resolvedMediaDocId || doc.metadata?.documentId || null,
                    title: updated[0].title,
                    version: Number(updated[0].version) || (currentVersion + 1),
                    updated_at: updated[0].updated_at
                }
            }
        };
    });

    if (result.status !== 200) {
        return res.status(result.status).json(result.body);
    }

    const authorInfo = resolveAuthorInfo(req);
    const revOutcome = (result.appliedOps?.length > 0 || title)
        ? await recordDocumentRevisionCheckpoint(prisma, {
            docId,
            prevContent: result.prevContent,
            nextContent: result.nextContent,
            authorInfo,
            actionType: result.appliedOps?.some((o) => String(o.type || '').startsWith('sheet_')) ? 'structure' : 'cell_patch'
        })
        : null;

    const io = req.app.get('io');
    if (io && (result.appliedOps?.length > 0 || title)) {
        io.to(`sheet-${docId}`).emit('sheet:ops-committed', {
            docId,
            clientOpId,
            version: result.body.data.version,
            title: result.body.data.title,
            ops: result.appliedOps,
            authorId: authorInfo.authorId,
            authorName: authorInfo.authorName
        });
        if (revOutcome?.revision) {
            io.to(`sheet-${docId}`).emit('doc:revision-created', {
                docId,
                revision: revOutcome.revision,
                createdNew: revOutcome.createdNew,
                event: revOutcome.event
            });
        }
    }

    res.json(result.body);
}));

/**
 * @route   GET /api/office/documents/:id/comments
 * @desc    List threaded cell comments for a workbook
 */
router.get('/:id/comments', optionalAuth, asyncHandler(async (req, res) => {
    const docId = req.params.id;
    await ensureOfficeCollabSchema();

    const docs = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by" FROM "office_documents" WHERE "id" = $1::uuid
    `, docId).catch(() => []);
    if (docs.length === 0) {
        return res.status(404).json({ success: false, message: 'Document not found' });
    }
    const perm = await resolveOfficeDocPermission(docs[0], req.user, req);
    if (!perm) {
        return res.status(req.user ? 403 : 401).json({ success: false, message: 'Access denied' });
    }

    const rows = await prisma.$queryRawUnsafe(`
        SELECT "id", "document_id", "sheet_name", "cell_key", "parent_id", "author_id",
               "author_name", "body", "mentions", "resolved", "created_at", "updated_at"
        FROM "office_document_comments"
        WHERE "document_id" = $1::uuid
        ORDER BY "created_at" ASC
    `, docId).catch(() => []);

    res.json({ success: true, data: rows });
}));

/**
 * @route   POST /api/office/documents/:id/comments
 * @desc    Create a cell comment or reply (notifies @mentioned colleagues)
 */
router.post('/:id/comments', optionalAuth, asyncHandler(async (req, res) => {
    const docId = req.params.id;
    const { sheetName = 'Sheet1', cellKey, parentId = null, body = '', mentions = [], guestName = null } = req.body || {};
    if (!cellKey || !String(body).trim()) {
        return res.status(400).json({ success: false, message: 'cellKey and comment body are required' });
    }

    await ensureOfficeCollabSchema();

    const docs = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by", "title" FROM "office_documents" WHERE "id" = $1::uuid
    `, docId).catch(() => []);
    if (docs.length === 0) {
        return res.status(404).json({ success: false, message: 'Document not found' });
    }
    const perm = await resolveOfficeDocPermission(docs[0], req.user, req);
    if (!perm || (perm === 'view' && !req.user)) {
        return res.status(req.user ? 403 : 401).json({ success: false, message: 'Insufficient permission to comment' });
    }
    if (perm !== 'edit' && !req.user) {
        return res.status(401).json({ success: false, message: 'Sign in or use an edit link to add comments' });
    }

    const normCellKey = String(cellKey).trim().toUpperCase();
    const authorName = req.user
        ? (`${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email || 'Collaborator')
        : (String(guestName || 'Web Guest').slice(0, 80));

    const inserted = await prisma.$queryRawUnsafe(`
        INSERT INTO "office_document_comments" (
            "id", "document_id", "sheet_name", "cell_key", "parent_id", "author_id",
            "author_name", "body", "mentions", "resolved", "created_at", "updated_at"
        ) VALUES (
            gen_random_uuid(), $1::uuid, $2, $3, $4::uuid, $5::uuid, $6, $7, $8::jsonb, FALSE, NOW(), NOW()
        )
        RETURNING "id", "document_id", "sheet_name", "cell_key", "parent_id", "author_id",
                  "author_name", "body", "mentions", "resolved", "created_at", "updated_at"
    `,
        docId,
        String(sheetName).slice(0, 120),
        normCellKey,
        parentId || null,
        req.user?.id || null,
        authorName,
        String(body).trim(),
        JSON.stringify(Array.isArray(mentions) ? mentions : [])
    );

    const comment = inserted[0];

    if (Array.isArray(mentions) && mentions.length > 0 && req.user?.schoolId) {
        const mentionedUsers = await prisma.user.findMany({
            where: { id: { in: mentions }, schoolId: req.user.schoolId },
            select: { id: true }
        }).catch(() => []);
        if (mentionedUsers.length > 0) {
            await prisma.notification.createMany({
                data: mentionedUsers
                    .filter(u => u.id !== req.user.id)
                    .map(u => ({
                        userId: u.id,
                        title: `Mentioned in ${docs[0].title || 'LabSheets'} (${normCellKey})`,
                        message: `${authorName}: "${String(body).trim().slice(0, 140)}"`,
                        type: 'document_shared',
                        reference_type: 'office_document',
                        reference_id: docId,
                        action_url: `/documents/excel-editor?id=${docId}`
                    }))
            }).catch(() => null);
        }
    }

    const io = req.app.get('io');
    if (io) {
        io.to(`sheet-${docId}`).emit('sheet:comment-added', { docId, comment });
    }

    res.status(201).json({ success: true, data: comment });
}));

/**
 * @route   PATCH /api/office/documents/:id/comments/:commentId
 * @desc    Resolve/reopen or edit a cell comment
 */
router.patch('/:id/comments/:commentId', optionalAuth, asyncHandler(async (req, res) => {
    const { id: docId, commentId } = req.params;
    const { resolved, body } = req.body || {};

    await ensureOfficeCollabSchema();

    const docs = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by" FROM "office_documents" WHERE "id" = $1::uuid
    `, docId).catch(() => []);
    if (docs.length === 0) {
        return res.status(404).json({ success: false, message: 'Document not found' });
    }
    const perm = await resolveOfficeDocPermission(docs[0], req.user, req);
    if (perm !== 'edit') {
        const existingComment = await prisma.$queryRawUnsafe(`
            SELECT "author_id" FROM "office_document_comments" WHERE "id" = $1::uuid AND "document_id" = $2::uuid
        `, commentId, docId).catch(() => []);
        if (!req.user || existingComment[0]?.author_id !== req.user.id) {
            return res.status(403).json({ success: false, message: 'Permission denied' });
        }
    }

    const updated = await prisma.$queryRawUnsafe(`
        UPDATE "office_document_comments" SET
            "resolved" = COALESCE($1, "resolved"),
            "body" = COALESCE($2, "body"),
            "updated_at" = NOW()
        WHERE "id" = $3::uuid AND "document_id" = $4::uuid
        RETURNING "id", "document_id", "sheet_name", "cell_key", "parent_id", "author_id",
                  "author_name", "body", "mentions", "resolved", "created_at", "updated_at"
    `, typeof resolved === 'boolean' ? resolved : null, body ? String(body).trim() : null, commentId, docId);

    if (updated.length === 0) {
        return res.status(404).json({ success: false, message: 'Comment not found' });
    }

    const io = req.app.get('io');
    if (io) {
        io.to(`sheet-${docId}`).emit('sheet:comment-updated', { docId, comment: updated[0] });
    }

    res.json({ success: true, data: updated[0] });
}));

/**
 * @route   DELETE /api/office/documents/:id/comments/:commentId
 * @desc    Delete a cell comment
 */
router.delete('/:id/comments/:commentId', optionalAuth, asyncHandler(async (req, res) => {
    const { id: docId, commentId } = req.params;
    await ensureOfficeCollabSchema();

    const docs = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by" FROM "office_documents" WHERE "id" = $1::uuid
    `, docId).catch(() => []);
    if (docs.length === 0) {
        return res.status(404).json({ success: false, message: 'Document not found' });
    }
    const perm = await resolveOfficeDocPermission(docs[0], req.user, req);
    if (perm !== 'edit') {
        const existingComment = await prisma.$queryRawUnsafe(`
            SELECT "author_id" FROM "office_document_comments" WHERE "id" = $1::uuid AND "document_id" = $2::uuid
        `, commentId, docId).catch(() => []);
        if (!req.user || existingComment[0]?.author_id !== req.user.id) {
            return res.status(403).json({ success: false, message: 'Permission denied' });
        }
    }

    await prisma.$queryRawUnsafe(`
        DELETE FROM "office_document_comments"
        WHERE "id" = $1::uuid AND "document_id" = $2::uuid
    `, commentId, docId);

    const io = req.app.get('io');
    if (io) {
        io.to(`sheet-${docId}`).emit('sheet:comment-deleted', { docId, commentId });
    }

    res.json({ success: true, message: 'Comment deleted' });
}));

/**
 * @route   POST /api/office/documents/:id/export
 * @desc    Export document to .docx, .pdf, .md, .xlsx, .csv, .tsv, .pptx, .html, or .json
 */
router.post('/:id/export', optionalAuth, asyncHandler(async (req, res) => {
    const docId = req.params.id;
    const {
        format,
        sheetName: reqSheetName,
        sheetIndex,
        printSettings: reqPrintSettings,
        headerFooter: reqHeaderFooter,
        aspectRatio: reqAspectRatio,
        selectionRange
    } = req.body;

    const docRes = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by", "title", "doc_type", "current_content"
        FROM "office_documents"
        WHERE "id" = $1::uuid
    `, docId);

    if (docRes.length === 0) {
        return res.status(404).json({ success: false, message: 'Document not found' });
    }
    const docItem = docRes[0];
    const perm = await resolveOfficeDocPermission(docItem, req.user, req);
    if (!perm) {
        return res.status(req.user ? 403 : 401).json({ success: false, message: 'You do not have permission to export this document' });
    }
    if (perm === 'view') {
        return res.status(403).json({ success: false, message: 'Export/download is disabled for view-only access' });
    }

    const schoolRecord = req.user?.schoolId
        ? await prisma.school.findUnique({ where: { id: req.user.schoolId }, select: { name: true, nameHindi: true, nameRegional: true, primaryLanguage: true } }).catch(() => null)
        : (docItem.school_id ? await prisma.school.findUnique({ where: { id: docItem.school_id }, select: { name: true, nameHindi: true, nameRegional: true, primaryLanguage: true } }).catch(() => null) : null);
    const localeContext = req.localeContext || {};
    const content = docItem.current_content || {};
    const docLang = req.body.docLanguage || content.docLanguage || localeContext.language || schoolRecord?.primaryLanguage || 'en';
    const docDir = req.body.docDir || content.docDir || (docLang === 'ur' ? 'rtl' : 'ltr');
    const schoolName = (docLang === 'hi' && schoolRecord?.nameHindi)
        ? schoolRecord.nameHindi
        : (docLang !== 'en' && schoolRecord?.nameRegional)
            ? schoolRecord.nameRegional
            : (schoolRecord?.name || 'School');
    const authorName = req.user ? (`${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email || '') : 'Guest';

    const docType = docItem.doc_type;
    const printSettings = reqPrintSettings || content.printSettings || {};
    const headerFooter = reqHeaderFooter || content.headerFooter || {};
    const safeTitle = (docItem.title || 'document').replace(/[^a-zA-Z0-9_.-]/g, '_');

    let outputBuffer;
    let outputExt = format;
    let mimeType = 'application/octet-stream';

    if (docType === 'word') {
        if (format === 'docx') {
            outputBuffer = await buildDocxBuffer(docItem.title, {
                ...content,
                headerFooter,
                margins: printSettings.margins || content.margins,
                orientation: printSettings.orientation || content.orientation,
                paperSize: printSettings.pageSize || localeContext.paperSize,
                locale: localeContext.locale,
                timezone: localeContext.timezone,
                schoolName,
                authorName
            });
            outputExt = 'docx';
            mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        } else if (format === 'pdf') {
            const htmlSource = content.html || content.plainText || docItem.title || 'Empty document';
            outputBuffer = await documentConverter.convertHtmlToPdf(htmlSource, {
                title: docItem.title,
                headerText: content.headerText || '',
                footerText: content.footerText || '',
                margins: content.margins || 'normal',
                orientation: content.orientation || 'portrait',
                printSettings,
                headerFooter,
                localeContext,
                schoolName,
                authorName
            });
            outputExt = 'pdf';
            mimeType = 'application/pdf';
        } else if (format === 'txt') {
            const rawText = content.plainText || (content.html || '').replace(/<[^>]*>/g, ' ') || '';
            outputBuffer = Buffer.from(rawText, 'utf8');
            outputExt = 'txt';
            mimeType = 'text/plain';
        } else if (format === 'html') {
            const htmlContent = content.html || `<p>${content.plainText || ''}</p>`;
            const fullHtml = `<!DOCTYPE html><html lang="${docLang}" dir="${docDir}"><head><meta charset="utf-8"><title>${safeTitle}</title><style>body{font-family:system-ui,-apple-system,'Noto Sans Devanagari',sans-serif;max-width:820px;margin:40px auto;padding:0 24px;color:#0f172a;}table{border-collapse:collapse;width:100%;margin:16px 0;}th,td{border:1px solid #cbd5e1;padding:8px 10px;text-align:start;}th{background:#f1f5f9;}</style></head><body>${htmlContent}</body></html>`;
            outputBuffer = Buffer.from(fullHtml, 'utf8');
            outputExt = 'html';
            mimeType = 'text/html';
        } else if (format === 'md') {
            const mdText = htmlToMarkdown(docItem.title, content.html || content.plainText || '');
            outputBuffer = Buffer.from(mdText, 'utf8');
            outputExt = 'md';
            mimeType = 'text/markdown';
        }
    } else if (docType === 'excel') {
        const sheets = content.sheets || [{ name: 'Sheet1', cells: {} }];
        const wb = buildWorkbookFromSheets(sheets);
        const resolvedIdx = typeof sheetIndex === 'number' && sheetIndex >= 0 && sheetIndex < wb.SheetNames.length ? sheetIndex : 0;
        const targetSheetName = reqSheetName && wb.SheetNames.includes(reqSheetName)
            ? reqSheetName
            : wb.SheetNames[resolvedIdx];

        if (format === 'xlsx') {
            outputBuffer = await buildExcelJsBuffer(sheets, {
                title: docItem.title,
                freezeHeader: content.freezeHeader,
                freezeCol: content.freezeCol,
                freezeRows: content.freezeRows,
                freezeCols: content.freezeCols,
                printSettings,
                headerFooter,
                localeContext,
                currency: req.body.currency || content.currency || localeContext.currency,
                paperSize: printSettings.pageSize || localeContext.paperSize,
                schoolName,
                authorName
            });
            outputExt = 'xlsx';
            mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        } else if (format === 'csv' || format === 'tsv') {
            const targetSheet = wb.Sheets[targetSheetName];
            const sep = format === 'tsv' ? '\t' : ',';
            const csvText = XLSX.utils.sheet_to_csv(targetSheet, { FS: sep });
            outputBuffer = Buffer.from(csvText, 'utf8');
            outputExt = format;
            mimeType = format === 'tsv' ? 'text/tab-separated-values' : 'text/csv';
        } else if (format === 'html') {
            const targetSheet = wb.Sheets[targetSheetName];
            const tblHtml = XLSX.utils.sheet_to_html(targetSheet);
            const wrapped = `<!DOCTYPE html><html lang="${docLang}"><head><meta charset="utf-8"><title>${safeTitle} - ${targetSheetName}</title><style>body{font-family:system-ui,sans-serif;padding:24px;}table{border-collapse:collapse;}td,th{border:1px solid #cbd5e1;padding:6px 10px;font-size:12px;}</style></head><body><h2>${safeTitle} (${targetSheetName})</h2>${tblHtml}</body></html>`;
            outputBuffer = Buffer.from(wrapped, 'utf8');
            outputExt = 'html';
            mimeType = 'text/html';
        } else if (format === 'pdf') {
            const xlsxBuffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
            outputBuffer = await documentConverter.convertExcelToPdf(xlsxBuffer, {
                title: docItem.title,
                sheetName: targetSheetName,
                printSettings,
                headerFooter,
                localeContext,
                selectionRange,
                schoolName,
                authorName
            });
            outputExt = 'pdf';
            mimeType = 'application/pdf';
        } else if (format === 'json') {
            outputBuffer = Buffer.from(JSON.stringify(content, null, 2), 'utf8');
            outputExt = 'json';
            mimeType = 'application/json';
        }
    } else if (docType === 'presentation') {
        const slides = content.slides || [];
        const aspect = reqAspectRatio || content.aspectRatio || '16:9';
        if (format === 'pptx') {
            outputBuffer = await buildPptxBuffer(docItem.title, slides, {
                aspectRatio: aspect,
                headerFooter,
                locale: localeContext.locale,
                timezone: localeContext.timezone
            });
            outputExt = 'pptx';
            mimeType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
        } else if (format === 'pdf') {
            outputBuffer = await documentConverter.convertSlidesToPdf(docItem.title, slides, {
                aspectRatio: aspect,
                printSettings,
                headerFooter,
                localeContext,
                activeSlideIndex: content.activeSlide || 0,
                schoolName,
                authorName
            });
            outputExt = 'pdf';
            mimeType = 'application/pdf';
        } else if (format === 'json') {
            outputBuffer = Buffer.from(JSON.stringify(content, null, 2), 'utf8');
            outputExt = 'json';
            mimeType = 'application/json';
        } else if (format === 'html') {
            let htmlSlideDeck = `<!DOCTYPE html><html lang="${docLang}" dir="${docDir}"><head><meta charset="utf-8"><title>${safeTitle}</title><style>
            body{margin:0;background:#090d16;font-family:system-ui,sans-serif;color:#f8fafc;display:flex;flex-direction:column;align-items:center;padding:30px;}
            .slide{width:960px;height:${aspect === '4:3' ? 720 : 540}px;border:1px solid #334155;border-radius:12px;padding:40px;box-sizing:border-box;margin-bottom:30px;box-shadow:0 10px 25px rgba(0,0,0,0.5);display:flex;flex-direction:column;}
            h1{font-size:28px;margin:0 0 10px 0;}
            h3{font-size:16px;opacity:0.8;margin:0 0 20px 0;}
            p{font-size:15px;line-height:1.6;}
            </style></head><body>`;
            slides.forEach((sl, idx) => {
                const bg = extractSolidHex(sl.bgColor || sl.bg, '#0f172a');
                const fg = extractSolidHex(sl.textColor || sl.text, '#f8fafc');
                htmlSlideDeck += `<div class="slide" style="background:${bg};color:${fg}"><h1>${sl.title || `Slide ${idx + 1}`}</h1><h3>${sl.subtitle || ''}</h3>${(sl.elements || []).map(e => `<p>${e.header ? `<strong>${e.header}</strong><br/>` : ''}${e.formula || e.content || ''}</p>`).join('')}</div>`;
            });
            htmlSlideDeck += '</body></html>';
            outputBuffer = Buffer.from(htmlSlideDeck, 'utf8');
            outputExt = 'html';
            mimeType = 'text/html';
        }
    }

    if (!outputBuffer) {
        return res.status(400).json({ success: false, message: `Unsupported export format "${format}" for docType "${docType}"` });
    }

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}.${outputExt}"`);
    res.send(outputBuffer);
}));

/**
 * @route   GET /api/office/documents/:id/revisions
 * @desc    List collaborative version history checkpoints with collaborator metadata & filters
 */
router.get('/:id/revisions', optionalAuth, asyncHandler(async (req, res) => {
    const docId = req.params.id;
    await ensureOfficeCollabSchema();

    const docs = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by" FROM "office_documents" WHERE "id" = $1::uuid
    `, docId);
    if (docs.length === 0) {
        return res.status(404).json({ success: false, message: 'Document not found' });
    }
    if (!(await resolveOfficeDocPermission(docs[0], req.user, req))) {
        return res.status(req.user ? 403 : 401).json({ success: false, message: 'You do not have permission to view revisions' });
    }

    const whereClauses = ['r."document_id" = $1::uuid'];
    const params = [docId];
    let pIdx = 2;

    if (req.query.namedOnly === 'true') {
        whereClauses.push('r."is_named" = TRUE');
    }
    if (req.query.authorId) {
        const cleanAuthor = String(req.query.authorId).trim();
        whereClauses.push(`(r."author_id"::text = $${pIdx} OR r."collaborator_ids"::text LIKE $${pIdx + 1})`);
        params.push(cleanAuthor, `%${cleanAuthor}%`);
        pIdx += 2;
    }

    const limitVal = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 60));
    params.push(limitVal);

    const revisions = await prisma.$queryRawUnsafe(`
        SELECT r."id", r."document_id", r."author_id",
               COALESCE(r."author_name", NULLIF(TRIM(CONCAT(u."first_name", ' ', u."last_name")), ''), u."email", 'Collaborator') AS "author_name",
               r."author_color", r."version_number", r."version_name", r."is_named", r."is_auto",
               r."change_summary", r."collaborator_ids", r."diff_meta", r."created_at"
        FROM "office_document_revisions" r
        LEFT JOIN "users" u ON r."author_id" = u."id"
        WHERE ${whereClauses.join(' AND ')}
        ORDER BY r."version_number" DESC
        LIMIT $${pIdx}
    `, ...params);

    res.json({ success: true, data: revisions || [] });
}));

/**
 * @route   GET /api/office/documents/:id/revisions/:revId
 * @desc    Inspect a specific version snapshot along with cell-level diff and collaborator change events
 */
router.get('/:id/revisions/:revId', optionalAuth, asyncHandler(async (req, res) => {
    const { id: docId, revId } = req.params;
    await ensureOfficeCollabSchema();

    const docs = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by" FROM "office_documents" WHERE "id" = $1::uuid
    `, docId);
    if (docs.length === 0) {
        return res.status(404).json({ success: false, message: 'Document not found' });
    }
    if (!(await resolveOfficeDocPermission(docs[0], req.user, req))) {
        return res.status(req.user ? 403 : 401).json({ success: false, message: 'You do not have permission to view this version' });
    }

    const revRows = await prisma.$queryRawUnsafe(`
        SELECT r."id", r."document_id", r."author_id",
               COALESCE(r."author_name", NULLIF(TRIM(CONCAT(u."first_name", ' ', u."last_name")), ''), u."email", 'Collaborator') AS "author_name",
               r."author_color", r."version_number", r."version_name", r."is_named", r."is_auto",
               r."change_summary", r."collaborator_ids", r."diff_meta", r."snapshot", r."created_at"
        FROM "office_document_revisions" r
        LEFT JOIN "users" u ON r."author_id" = u."id"
        WHERE r."id" = $1::uuid AND r."document_id" = $2::uuid
        LIMIT 1
    `, revId, docId);

    if (!revRows || revRows.length === 0) {
        return res.status(404).json({ success: false, message: 'Revision snapshot not found' });
    }

    const target = revRows[0];
    const events = await prisma.$queryRawUnsafe(`
        SELECT "id", "document_id", "revision_id", "author_id", "author_name", "author_color",
               "sheet_name", "action_type", "cell_range", "cells_changed", "summary", "created_at"
        FROM "office_document_change_events"
        WHERE "revision_id" = $1::uuid AND "document_id" = $2::uuid
        ORDER BY "created_at" ASC
        LIMIT 100
    `, revId, docId).catch(() => []);

    let diffFromPrevious = null;
    if (req.query.comparePrev !== 'false' && Number(target.version_number) > 1) {
        const prevRows = await prisma.$queryRawUnsafe(`
            SELECT "snapshot" FROM "office_document_revisions"
            WHERE "document_id" = $1::uuid AND "version_number" < $2
            ORDER BY "version_number" DESC
            LIMIT 1
        `, docId, Number(target.version_number)).catch(() => []);

        if (Array.isArray(prevRows) && prevRows.length > 0) {
            diffFromPrevious = computeWorkbookDiff(prevRows[0].snapshot, target.snapshot, {
                authorId: target.author_id,
                authorName: target.author_name,
                authorColor: target.author_color
            });
        }
    }

    res.json({
        success: true,
        data: {
            ...target,
            snapshot: normalizeContent(target.snapshot),
            events: Array.isArray(events) ? events : [],
            diffFromPrevious
        }
    });
}));

/**
 * @route   POST /api/office/documents/:id/revisions
 * @desc    Save a named milestone version snapshot
 */
router.post('/:id/revisions', authenticate, asyncHandler(async (req, res) => {
    const docId = req.params.id;
    const rawName = req.body?.name ?? req.body?.version_name ?? req.body?.versionName ?? null;
    const summary = req.body?.summary ?? null;
    const cleanName = rawName ? String(rawName).trim().slice(0, 180) : null;
    const isNamed = Boolean(cleanName || req.body?.is_named !== false);

    await ensureOfficeCollabSchema();

    const docRes = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by", "current_content" FROM "office_documents" WHERE "id" = $1::uuid
    `, docId);

    if (docRes.length === 0) {
        return res.status(404).json({ success: false, message: 'Document not found' });
    }
    if ((await resolveOfficeDocPermission(docRes[0], req.user, req)) !== 'edit') {
        return res.status(403).json({ success: false, message: 'You do not have permission to create revisions' });
    }

    const countRes = await prisma.$queryRawUnsafe(`
        SELECT COALESCE(MAX("version_number"), 0) + 1 AS next_ver
        FROM "office_document_revisions"
        WHERE "document_id" = $1::uuid
    `, docId);
    const nextVer = Number(countRes[0]?.next_ver) || 1;
    const authorInfo = resolveAuthorInfo(req);

    const prevRevRows = await prisma.$queryRawUnsafe(`
        SELECT "snapshot" FROM "office_document_revisions"
        WHERE "document_id" = $1::uuid
        ORDER BY "version_number" DESC
        LIMIT 1
    `, docId).catch(() => []);
    const prevSnap = Array.isArray(prevRevRows) && prevRevRows[0] ? prevRevRows[0].snapshot : {};
    const diff = computeWorkbookDiff(prevSnap, docRes[0].current_content, authorInfo);
    const diffMeta = {
        summary: summary || cleanName || diff.summary || `Version ${nextVer}`,
        sheetsAffected: diff.sheetsAffected,
        stats: diff.stats,
        authors: diff.authors,
        sampleChanges: diff.changedCells.slice(0, 80)
    };

    const rev = await prisma.$queryRawUnsafe(`
        INSERT INTO "office_document_revisions" (
            "id", "document_id", "author_id", "version_number", "version_name",
            "is_named", "is_auto", "author_name", "author_color",
            "collaborator_ids", "diff_meta", "snapshot", "change_summary", "created_at"
        ) VALUES (
            gen_random_uuid(), $1::uuid, $2::uuid, $3, $4,
            $5, FALSE, $6, $7,
            $8::jsonb, $9::jsonb, $10::jsonb, $11, NOW()
        )
        RETURNING "id", "document_id", "author_id", "version_number", "version_name",
                  "is_named", "is_auto", "author_name", "author_color",
                  "collaborator_ids", "diff_meta", "change_summary", "created_at"
    `,
        docId,
        authorInfo.authorId,
        nextVer,
        cleanName,
        isNamed,
        authorInfo.authorName,
        authorInfo.authorColor,
        JSON.stringify(diff.authors || [{ id: authorInfo.authorId, name: authorInfo.authorName, color: authorInfo.authorColor, count: 1 }]),
        JSON.stringify(diffMeta),
        JSON.stringify(docRes[0].current_content),
        summary || cleanName || `Version ${nextVer}`
    );

    const io = req.app.get('io');
    if (io && rev[0]) {
        io.to(`sheet-${docId}`).emit('doc:revision-created', {
            docId,
            revision: rev[0],
            createdNew: true
        });
    }

    res.status(201).json({ success: true, data: rev[0] });
}));

/**
 * @route   PATCH /api/office/documents/:id/revisions/:revId
 * @desc    Name, rename, or unname an existing version snapshot
 */
router.patch('/:id/revisions/:revId', authenticate, asyncHandler(async (req, res) => {
    const { id: docId, revId } = req.params;
    await ensureOfficeCollabSchema();

    const docRes = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by" FROM "office_documents" WHERE "id" = $1::uuid
    `, docId);
    if (docRes.length === 0) {
        return res.status(404).json({ success: false, message: 'Document not found' });
    }
    if ((await resolveOfficeDocPermission(docRes[0], req.user, req)) !== 'edit') {
        return res.status(403).json({ success: false, message: 'You do not have permission to rename versions' });
    }

    const rawName = req.body?.name ?? req.body?.version_name ?? req.body?.versionName ?? '';
    const cleanName = String(rawName).trim().slice(0, 180) || null;
    const summary = req.body?.summary ? String(req.body.summary).trim() : null;

    const updated = await prisma.$queryRawUnsafe(`
        UPDATE "office_document_revisions" SET
            "version_name" = $1,
            "is_named" = $2,
            "change_summary" = COALESCE($3, "change_summary")
        WHERE "id" = $4::uuid AND "document_id" = $5::uuid
        RETURNING "id", "document_id", "author_id", "version_number", "version_name",
                  "is_named", "is_auto", "author_name", "author_color",
                  "collaborator_ids", "diff_meta", "change_summary", "created_at"
    `, cleanName, Boolean(cleanName), summary, revId, docId);

    if (!updated || updated.length === 0) {
        return res.status(404).json({ success: false, message: 'Revision not found' });
    }

    const io = req.app.get('io');
    if (io) {
        io.to(`sheet-${docId}`).emit('doc:revision-created', {
            docId,
            revision: updated[0],
            createdNew: false
        });
    }

    res.json({ success: true, data: updated[0] });
}));

/**
 * @route   POST /api/office/documents/:id/revisions/:revId/restore
 * @desc    Restore a past revision snapshot cleanly with safety backup & real-time broadcast
 */
router.post('/:id/revisions/:revId/restore', authenticate, asyncHandler(async (req, res) => {
    const { id, revId } = req.params;
    await ensureOfficeCollabSchema();

    const docRes = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by", "title", "current_content", COALESCE("version", 1) AS "version"
        FROM "office_documents" WHERE "id" = $1::uuid
    `, id);
    if (docRes.length === 0) {
        return res.status(404).json({ success: false, message: 'Document not found' });
    }
    if ((await resolveOfficeDocPermission(docRes[0], req.user, req)) !== 'edit') {
        return res.status(403).json({ success: false, message: 'You do not have permission to restore this document' });
    }

    const revRes = await prisma.$queryRawUnsafe(`
        SELECT "id", "version_number", "version_name", "snapshot" FROM "office_document_revisions"
        WHERE "id" = $1::uuid AND "document_id" = $2::uuid
    `, revId, id);

    if (!revRes || revRes.length === 0) {
        return res.status(404).json({ success: false, message: 'Revision snapshot not found' });
    }

    const targetRev = revRes[0];
    const snapshot = normalizeContent(targetRev.snapshot);
    const authorInfo = resolveAuthorInfo(req);

    // Record pre-restore safety backup if live document differs from target snapshot
    await recordDocumentRevisionCheckpoint(prisma, {
        docId: id,
        prevContent: {},
        nextContent: docRes[0].current_content,
        authorInfo,
        actionType: 'pre_restore_backup',
        forceNew: JSON.stringify(normalizeContent(docRes[0].current_content)) !== JSON.stringify(snapshot),
        isAuto: true,
        isNamed: false,
        changeSummary: `Safety backup before restoring Version ${targetRev.version_number}`
    });

    const updatedDoc = await prisma.$queryRawUnsafe(`
        UPDATE "office_documents"
        SET "current_content" = $1::jsonb,
            "version" = COALESCE("version", 1) + 1,
            "updated_at" = NOW()
        WHERE "id" = $2::uuid
        RETURNING "id", "title", "version", "updated_at"
    `, JSON.stringify(snapshot), id);

    const nextDocVersion = Number(updatedDoc[0]?.version) || (Number(docRes[0].version) + 1);

    const restoreRev = await recordDocumentRevisionCheckpoint(prisma, {
        docId: id,
        prevContent: docRes[0].current_content,
        nextContent: snapshot,
        authorInfo,
        actionType: 'restore',
        forceNew: true,
        isAuto: false,
        isNamed: false,
        changeSummary: `Restored to ${targetRev.version_name || `Version ${targetRev.version_number}`}`
    });

    const io = req.app.get('io');
    if (io) {
        if (Array.isArray(snapshot?.sheets)) {
            io.to(`sheet-${id}`).emit('sheet:ops-committed', {
                docId: id,
                version: nextDocVersion,
                title: updatedDoc[0]?.title || docRes[0].title,
                ops: [{ type: 'sheets_replace', sheets: snapshot.sheets }],
                authorId: authorInfo.authorId,
                authorName: authorInfo.authorName
            });
        }
        if (restoreRev?.revision) {
            io.to(`sheet-${id}`).emit('doc:revision-created', {
                docId: id,
                revision: restoreRev.revision,
                createdNew: true
            });
        }
    }

    res.json({
        success: true,
        message: 'Document restored to selected revision',
        data: {
            snapshot,
            version: nextDocVersion,
            title: updatedDoc[0]?.title || docRes[0].title,
            restoredFromVersion: targetRev.version_number
        }
    });
}));

/**
 * @route   POST /api/office/documents/:id/revisions/:revId/make-copy
 * @desc    Create a brand-new workbook from a historical version snapshot
 */
router.post('/:id/revisions/:revId/make-copy', authenticate, asyncHandler(async (req, res) => {
    const { id: docId, revId } = req.params;
    await ensureOfficeCollabSchema();

    const docRes = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by", "title", "doc_type", "metadata"
        FROM "office_documents" WHERE "id" = $1::uuid AND "is_archived" = FALSE
    `, docId);
    if (docRes.length === 0) {
        return res.status(404).json({ success: false, message: 'Document not found' });
    }
    const perm = await resolveOfficeDocPermission(docRes[0], req.user, req);
    if (!perm) {
        return res.status(403).json({ success: false, message: 'You do not have permission to copy this document version' });
    }

    const revRes = await prisma.$queryRawUnsafe(`
        SELECT "version_number", "version_name", "snapshot" FROM "office_document_revisions"
        WHERE "id" = $1::uuid AND "document_id" = $2::uuid
    `, revId, docId);
    if (!revRes || revRes.length === 0) {
        return res.status(404).json({ success: false, message: 'Revision snapshot not found' });
    }

    const rev = revRes[0];
    const snapshot = normalizeContent(rev.snapshot);
    const label = rev.version_name || `Version ${rev.version_number}`;
    const copyTitle = req.body?.title
        ? String(req.body.title).trim().slice(0, 480)
        : `Copy of ${docRes[0].title} (${label})`;
    const schoolId = req.user.schoolId || docRes[0].school_id || null;
    const authorInfo = resolveAuthorInfo(req);

    const createdCopy = await prisma.$queryRawUnsafe(`
        INSERT INTO "office_documents" (
            "id", "school_id", "created_by", "title", "doc_type", "current_content",
            "metadata", "version", "created_at", "updated_at"
        ) VALUES (
            gen_random_uuid(), $1::uuid, $2::uuid, $3, $4, $5::jsonb, $6::jsonb, 1, NOW(), NOW()
        )
        RETURNING "id", "title", "doc_type", "current_content", "metadata", "version", "created_at", "updated_at"
    `,
        schoolId,
        req.user.id,
        copyTitle,
        docRes[0].doc_type || 'excel',
        JSON.stringify(snapshot),
        JSON.stringify(docRes[0].metadata || {})
    );

    if (createdCopy[0]?.id) {
        await prisma.$queryRawUnsafe(`
            INSERT INTO "office_document_revisions" (
                "id", "document_id", "author_id", "version_number", "version_name",
                "is_named", "is_auto", "author_name", "author_color", "snapshot", "change_summary", "created_at"
            ) VALUES (
                gen_random_uuid(), $1::uuid, $2::uuid, 1, 'Initial Copy',
                FALSE, FALSE, $3, $4, $5::jsonb, $6, NOW()
            )
        `,
            createdCopy[0].id,
            req.user.id,
            authorInfo.authorName,
            authorInfo.authorColor,
            JSON.stringify(snapshot),
            `Branched from ${docRes[0].title} (${label})`
        ).catch(() => null);
    }

    res.status(201).json({ success: true, data: createdCopy[0] });
}));

/**
 * @route   GET /api/office/documents/:id/changes
 * @desc    List granular per-collaborator cell/sheet change events
 */
router.get('/:id/changes', optionalAuth, asyncHandler(async (req, res) => {
    const docId = req.params.id;
    await ensureOfficeCollabSchema();

    const docs = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by" FROM "office_documents" WHERE "id" = $1::uuid
    `, docId);
    if (docs.length === 0) {
        return res.status(404).json({ success: false, message: 'Document not found' });
    }
    if (!(await resolveOfficeDocPermission(docs[0], req.user, req))) {
        return res.status(req.user ? 403 : 401).json({ success: false, message: 'You do not have permission to view edit history' });
    }

    const whereParts = ['"document_id" = $1::uuid'];
    const params = [docId];
    let pIdx = 2;
    if (req.query.revisionId) {
        whereParts.push(`"revision_id" = $${pIdx}::uuid`);
        params.push(String(req.query.revisionId));
        pIdx++;
    }
    if (req.query.authorId) {
        whereParts.push(`"author_id" = $${pIdx}::uuid`);
        params.push(String(req.query.authorId));
        pIdx++;
    }
    const limitVal = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 100));
    params.push(limitVal);

    const events = await prisma.$queryRawUnsafe(`
        SELECT "id", "document_id", "revision_id", "author_id", "author_name", "author_color",
               "sheet_name", "action_type", "cell_range", "cells_changed", "summary", "created_at"
        FROM "office_document_change_events"
        WHERE ${whereParts.join(' AND ')}
        ORDER BY "created_at" DESC
        LIMIT $${pIdx}
    `, ...params).catch(() => []);

    res.json({ success: true, data: Array.isArray(events) ? events : [] });
}));

/**
 * @route   DELETE /api/office/documents/:id
 * @desc    Archive document
 */
router.delete('/:id', authenticate, asyncHandler(async (req, res) => {
    const docId = req.params.id;
    const docRes = await prisma.$queryRawUnsafe(`
        SELECT "id", "school_id", "created_by" FROM "office_documents" WHERE "id" = $1::uuid
    `, docId);
    if (docRes.length === 0) {
        return res.status(404).json({ success: false, message: 'Document not found' });
    }
    if (!canAccessOfficeDoc(docRes[0], req.user)) {
        return res.status(403).json({ success: false, message: 'Only document owners or school admins can archive this document' });
    }

    await prisma.$queryRawUnsafe(`
        UPDATE "office_documents" SET "is_archived" = TRUE, "updated_at" = NOW()
        WHERE "id" = $1::uuid
    `, docId);

    res.json({ success: true, message: 'Document archived successfully' });
}));

module.exports = router;
