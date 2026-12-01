const { PDFDocument } = require('pdf-lib');
const PDFKit = require('pdfkit');
const mammoth = require('mammoth');
const docx = require('docx');
const XLSX = require('xlsx');
const prisma = require('../config/database');
const { v4: uuidv4 } = require('uuid');
const { parseHtmlToBlocks, decodeBase64DataUrl } = require('../utils/officeDocBlocks');
const { resolvePdfFontSet, formatLocalizedDateTime } = require('../utils/pdfFonts');

function extractSolidHex(colorStr, fallback = '#0f172a') {
    if (!colorStr || typeof colorStr !== 'string') return fallback;
    const m = colorStr.match(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/);
    if (!m) return fallback;
    const h = m[1];
    return h.length === 3 ? `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}` : `#${h}`;
}

function toRomanNumeral(num, upper = true) {
    if (!num || num < 1) return String(num || '');
    const map = [
        [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
        [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
        [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']
    ];
    let rem = Math.floor(num);
    let out = '';
    for (const [val, sym] of map) {
        while (rem >= val) { out += sym; rem -= val; }
    }
    return upper ? out : out.toLowerCase();
}

function formatPdfPageNum(pageNum, style = '1') {
    const n = Math.max(1, Number(pageNum) || 1);
    if (style === 'i') return toRomanNumeral(n, false);
    if (style === 'I') return toRomanNumeral(n, true);
    if (style === 'a' || style === 'A') {
        const idx = (n - 1) % 26;
        const ch = String.fromCharCode((style === 'A' ? 65 : 97) + idx);
        return ch.repeat(Math.floor((n - 1) / 26) + 1);
    }
    return String(n);
}

function resolvePdfTokens(template, ctx = {}) {
    if (!template || typeof template !== 'string') return '';
    const now = new Date();
    const locDt = formatLocalizedDateTime(now, { locale: ctx.locale, timezone: ctx.timezone });
    const fmt = ctx.pageNumberFormat || '1';
    return template
        .replace(/&\[Page\]/gi, formatPdfPageNum(ctx.page || 1, fmt))
        .replace(/&\[Pages\]/gi, formatPdfPageNum(ctx.pages || 1, fmt))
        .replace(/&\[Date\]/gi, locDt.date || now.toLocaleDateString())
        .replace(/&\[Time\]/gi, locDt.time || now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))
        .replace(/&\[Title\]/gi, ctx.title || 'Untitled Document')
        .replace(/&\[(Sheet|Tab)\]/gi, ctx.sheetName || '')
        .replace(/&\[School\]/gi, ctx.schoolName || 'School')
        .replace(/&\[Author\]/gi, ctx.authorName || '');
}

function drawThreeZoneBand(doc, zone = {}, yPos, marginX, usableWidth, ctx = {}) {
    const leftTxt = resolvePdfTokens(zone.left || '', ctx);
    const centerTxt = resolvePdfTokens(zone.center || '', ctx);
    const rightTxt = resolvePdfTokens(zone.right || '', ctx);
    if (!leftTxt && !centerTxt && !rightTxt) return;
    const fontName = ctx.fonts?.regular || 'Helvetica';
    doc.font(fontName).fontSize(8.2).fillColor('#64748b');
    if (leftTxt) doc.text(leftTxt, marginX, yPos, { width: usableWidth, align: 'left' });
    if (centerTxt) doc.text(centerTxt, marginX, yPos, { width: usableWidth, align: 'center' });
    if (rightTxt) doc.text(rightTxt, marginX, yPos, { width: usableWidth, align: 'right' });
}

/**
 * Universal Document Converter Service
 * Supports bi-directional transformations across Images, PDFs, Word (.docx), and Excel (.xlsx/.csv).
 */
class DocumentConverterService {
    /**
     * Parse text from PDF buffer using dual-mode pdf-parse
     */
    async extractPdfText(pdfBuffer) {
        try {
            const pdfPkg = require('pdf-parse');
            if (typeof pdfPkg === 'function') {
                const res = await pdfPkg(pdfBuffer);
                return res.text || '';
            } else if (pdfPkg && pdfPkg.PDFParse) {
                const parser = new pdfPkg.PDFParse({ data: pdfBuffer });
                await parser.load();
                const res = await parser.getText();
                return res?.text || (Array.isArray(res?.pages) ? res.pages.map(p => p.text).join('\n') : '');
            }
        } catch (err) {
            console.warn('[DocumentConverter] pdf-parse extraction warning:', err.message);
        }
        return '';
    }

    /**
     * 1. Images -> PDF (supports PNG, JPG, JPEG, and multi-image collation)
     */
    async convertImageToPdf(buffers, options = {}) {
        const imageList = Array.isArray(buffers) ? buffers : [buffers];
        if (imageList.length === 0) throw new Error('No image buffers provided for PDF conversion');

        const pdfDoc = await PDFDocument.create();
        const pageSize = options.pageSize === 'Letter' ? [612, 792] : [595.28, 841.89]; // Default A4
        const margin = options.margin || 36; // 0.5 inch

        for (const imgBuf of imageList) {
            let embeddedImg;
            const isPng = imgBuf[0] === 0x89 && imgBuf[1] === 0x50; // PNG signature
            if (isPng) {
                embeddedImg = await pdfDoc.embedPng(imgBuf);
            } else {
                // Default to JPG/JPEG
                try {
                    embeddedImg = await pdfDoc.embedJpg(imgBuf);
                } catch {
                    // Fallback attempt with PNG
                    embeddedImg = await pdfDoc.embedPng(imgBuf);
                }
            }

            const imgWidth = embeddedImg.width;
            const imgHeight = embeddedImg.height;

            let pageW = pageSize[0];
            let pageH = pageSize[1];

            // Auto-detect landscape orientation if image is wider than tall and landscape allowed
            if (options.orientation === 'landscape' || (options.orientation === 'auto' && imgWidth > imgHeight)) {
                pageW = pageSize[1];
                pageH = pageSize[0];
            }

            const page = pdfDoc.addPage([pageW, pageH]);
            const usableW = pageW - margin * 2;
            const usableH = pageH - margin * 2;

            // Maintain aspect ratio
            const scale = Math.min(usableW / imgWidth, usableH / imgHeight, 1);
            const drawW = imgWidth * scale;
            const drawH = imgHeight * scale;

            // Center on page
            const drawX = margin + (usableW - drawW) / 2;
            const drawY = margin + (usableH - drawH) / 2;

            page.drawImage(embeddedImg, {
                x: drawX,
                y: drawY,
                width: drawW,
                height: drawH
            });
        }

        const pdfBytes = await pdfDoc.save();
        return Buffer.from(pdfBytes);
    }

    /**
     * 2A. Rich HTML / Structured Document -> PDF (with Print Settings & 3-Zone Headers/Footers)
     */
    async convertHtmlToPdf(htmlInput, options = {}) {
        const blocks = parseHtmlToBlocks(htmlInput || '');
        const ps = options.printSettings || {};
        const marginPreset = ps.margins || options.margins || 'normal';
        const marginPx = marginPreset === 'narrow' ? 28 : marginPreset === 'wide' ? 64 : 45;
        const orientation = ps.orientation || options.orientation || 'portrait';
        const resolvedPaper = ps.pageSize || options.pageSize || options.localeContext?.paperSize || 'A4';
        const pageSize = resolvedPaper === 'Letter' ? 'LETTER' : resolvedPaper === 'Legal' ? 'LEGAL' : 'A4';
        const hf = options.headerFooter?.word || options.headerFooter || {};
        const hasAnyHeader = Boolean(
            options.headerText ||
            hf.header?.left || hf.header?.center || hf.header?.right ||
            hf.firstHeader?.left || hf.firstHeader?.center || hf.firstHeader?.right ||
            hf.evenHeader?.left || hf.evenHeader?.center || hf.evenHeader?.right
        );
        const topMargin = hasAnyHeader ? Math.max(marginPx, 54) : marginPx;
        const bottomMargin = Math.max(marginPx, 48);

        const chunks = [];
        const doc = new PDFKit({
            size: pageSize,
            layout: orientation === 'landscape' ? 'landscape' : 'portrait',
            margins: { top: topMargin, bottom: bottomMargin, left: marginPx, right: marginPx },
            bufferPages: true
        });

        doc.on('data', b => chunks.push(b));
        const finishPromise = new Promise((resolve, reject) => {
            doc.on('end', () => resolve(Buffer.concat(chunks)));
            doc.on('error', reject);
        });

        const sampleText = `${options.title || ''} ${options.schoolName || ''} ${blocks.map(b => (b.runs || []).map(r => r.text).join('') + (b.items || []).flat().map(r => r.text).join('') + (b.rows || []).flat().map(c => c?.text || '').join('')).join(' ')}`;
        const fonts = resolvePdfFontSet(doc, sampleText);

        const usableWidth = doc.page.width - marginPx * 2;
        const ensureSpace = (needed = 40) => {
            if (doc.y + needed > doc.page.height - bottomMargin - 12) {
                doc.addPage();
            }
        };

        if (blocks.length === 0 && options.title) {
            doc.font(fonts.bold).fontSize(18).fillColor('#0f172a').text(options.title);
        }

        for (const block of blocks) {
            if (block.type === 'pageBreak') {
                doc.addPage();
                continue;
            }
            ensureSpace(32);
            const blockAlign = ['left', 'center', 'right', 'justify'].includes(block.align) ? block.align : 'left';

            if (block.type === 'heading') {
                const size = block.level === 1 ? 18 : block.level === 2 ? 14 : 12;
                const text = (block.runs || []).map(r => r.text).join('');
                doc.font(fonts.bold).fontSize(size).fillColor('#0f172a').text(text, marginPx, doc.y, { width: usableWidth, align: blockAlign });
                doc.moveDown(0.35);
            } else if (block.type === 'divider') {
                doc.strokeColor('#cbd5e1').lineWidth(0.8).moveTo(marginPx, doc.y).lineTo(doc.page.width - marginPx, doc.y).stroke();
                doc.moveDown(0.6);
            } else if (block.type === 'list') {
                block.items.forEach((runs, idx) => {
                    ensureSpace(22);
                    const prefix = block.ordered ? `${idx + 1}. ` : '• ';
                    const text = prefix + runs.map(r => r.text).join('');
                    doc.font(fonts.regular).fontSize(10.5).fillColor('#334155').text(text, marginPx + 14, doc.y, {
                        width: usableWidth - 14,
                        lineGap: 2
                    });
                    doc.moveDown(0.25);
                });
                doc.moveDown(0.3);
            } else if (block.type === 'table') {
                const rows = block.rows || [];
                const colCount = Math.max(...rows.map(r => r.length), 1);
                const colW = Math.floor(usableWidth / colCount);
                for (let rIdx = 0; rIdx < rows.length; rIdx++) {
                    const row = rows[rIdx];
                    const rowH = 22;
                    ensureSpace(rowH + 6);
                    const y = doc.y;
                    const isHdr = rIdx === 0 || row.some(c => c.isHeader);
                    if (isHdr) {
                        doc.rect(marginPx, y, usableWidth, rowH).fill('#f1f5f9');
                    }
                    for (let cIdx = 0; cIdx < colCount; cIdx++) {
                        const x = marginPx + cIdx * colW;
                        doc.rect(x, y, colW, rowH).strokeColor('#cbd5e1').lineWidth(0.5).stroke();
                        const cellText = String(row[cIdx]?.text || '');
                        doc.font(isHdr ? fonts.bold : fonts.regular)
                            .fontSize(9)
                            .fillColor(isHdr ? '#0f172a' : '#334155')
                            .text(cellText, x + 5, y + 6, { width: colW - 10, height: rowH - 6, ellipsis: true });
                    }
                    doc.y = y + rowH;
                }
                doc.moveDown(0.6);
            } else if (block.type === 'image') {
                const decoded = decodeBase64DataUrl(block.src);
                if (decoded) {
                    ensureSpace(95);
                    try {
                        doc.image(decoded.buffer, doc.x, doc.y, { fit: [240, 120] });
                        doc.moveDown(7);
                    } catch {
                        doc.font(fonts.oblique).fontSize(9.5).fillColor('#64748b').text(`[Image: ${block.alt}]`);
                    }
                }
            } else if (block.type === 'quote' || block.type === 'paragraph') {
                const text = (block.runs || []).map(r => r.text).join('');
                const hasBold = block.runs?.length === 1 && block.runs[0].bold;
                const primaryColor = block.runs?.[0]?.color ? `#${block.runs[0].color}` : (block.type === 'quote' ? '#475569' : '#1e293b');
                doc.font(hasBold ? fonts.bold : fonts.regular)
                    .fontSize(10.5)
                    .fillColor(primaryColor)
                    .text(text, block.type === 'quote' ? marginPx + 14 : marginPx, doc.y, {
                        width: block.type === 'quote' ? usableWidth - 14 : usableWidth,
                        align: blockAlign,
                        lineGap: 3
                    });
                doc.moveDown(0.5);
            }
        }

        const range = doc.bufferedPageRange();
        const startOffset = (Number(hf.startPageNumber) || 1) - 1;
        const headerY = Math.max(12, Math.min(34, Number(hf.headerMarginPt) || 20));
        const footerOffset = Math.max(14, Math.min(36, Number(hf.footerMarginPt) || 24));
        const includeHf = ps.includeHeaderFooter !== false;

        for (let i = range.start; i < range.start + range.count; i++) {
            doc.switchToPage(i);
            if (!includeHf) continue;
            const pageNum = i + 1 + startOffset;
            const totalPages = range.count + startOffset;
            const isFirst = i === 0;
            const isEven = (i + 1) % 2 === 0;

            const hdrZone = isFirst && hf.differentFirstPage
                ? (hf.firstHeader || {})
                : isEven && hf.differentOddEven
                    ? (hf.evenHeader || {})
                    : (hf.header || (options.headerText ? { center: options.headerText } : {}));
            const ftrZone = isFirst && hf.differentFirstPage
                ? (hf.firstFooter || {})
                : isEven && hf.differentOddEven
                    ? (hf.evenFooter || {})
                    : (hf.footer || (options.footerText ? { center: options.footerText } : { right: 'Page &[Page] of &[Pages]' }));

            const ctx = {
                page: pageNum,
                pages: totalPages,
                pageNumberFormat: hf.pageNumberFormat || '1',
                title: options.title || '',
                schoolName: options.schoolName || '',
                authorName: options.authorName || '',
                locale: options.locale || options.localeContext?.locale || 'en-IN',
                timezone: options.timezone || options.localeContext?.timezone || 'Asia/Kolkata',
                fonts
            };
            drawThreeZoneBand(doc, hdrZone, headerY, marginPx, usableWidth, ctx);
            drawThreeZoneBand(doc, ftrZone, doc.page.height - footerOffset, marginPx, usableWidth, ctx);
        }

        doc.end();
        return finishPromise;
    }

    /**
     * 2B. Word (.docx or fallback HTML/text) -> PDF
     */
    async convertWordToPdf(docxBuffer, options = {}) {
        const isZipDocx = Buffer.isBuffer(docxBuffer) && docxBuffer.length >= 4 && docxBuffer[0] === 0x50 && docxBuffer[1] === 0x4b;
        if (!isZipDocx) {
            return this.convertHtmlToPdf(Buffer.isBuffer(docxBuffer) ? docxBuffer.toString('utf8') : String(docxBuffer || ''), options);
        }

        const mammothRes = await mammoth.convertToHtml({ buffer: docxBuffer });
        const html = mammothRes.value || '';
        return this.convertHtmlToPdf(html, options);
    }

    /**
     * 3. Word (.docx) -> Text / Markdown
     */
    async convertWordToText(docxBuffer) {
        const res = await mammoth.extractRawText({ buffer: docxBuffer });
        return Buffer.from(res.value || '', 'utf8');
    }

    /**
     * 4. Excel (.xlsx / .xls / .csv) -> PDF (supports active/workbook scope, gridlines, R/C headers, repeat row 1, 3-zone headers/footers)
     */
    async convertExcelToPdf(xlsxBuffer, options = {}) {
        const wb = XLSX.read(xlsxBuffer, { type: 'buffer' });
        const ps = options.printSettings || {};
        const hf = options.headerFooter?.excel || options.headerFooter || {};
        const sheetList = ps.scope === 'workbook'
            ? wb.SheetNames
            : [options.sheetName && wb.Sheets[options.sheetName] ? options.sheetName : wb.SheetNames[0]];

        const marginPreset = ps.margins || options.margins || 'normal';
        const marginPx = marginPreset === 'narrow' ? 24 : marginPreset === 'wide' ? 54 : 36;
        const resolvedExcelPaper = ps.pageSize || options.pageSize || options.localeContext?.paperSize || 'A4';
        const pageSize = resolvedExcelPaper === 'Letter' ? 'LETTER' : resolvedExcelPaper === 'Legal' ? 'LEGAL' : 'A4';
        const drawGrid = ps.printGridlines !== false;
        const drawRCHeaders = Boolean(ps.printRowColHeaders);
        const repeatHdrRow = ps.repeatHeaderRow !== false;

        const firstSheetRows = XLSX.utils.sheet_to_json(wb.Sheets[sheetList[0]], { header: 1, defval: '' });
        const firstColCount = Math.max(...firstSheetRows.map(r => (Array.isArray(r) ? r.length : 0)), 1);
        const isLandscape = ps.orientation ? ps.orientation === 'landscape' : (options.orientation === 'landscape' || firstColCount > 5);

        const chunks = [];
        const doc = new PDFKit({
            size: pageSize,
            layout: isLandscape ? 'landscape' : 'portrait',
            margins: { top: marginPx + 14, bottom: marginPx + 14, left: marginPx, right: marginPx },
            bufferPages: true
        });

        doc.on('data', b => chunks.push(b));
        const finishPromise = new Promise((resolve, reject) => {
            doc.on('end', () => resolve(Buffer.concat(chunks)));
            doc.on('error', reject);
        });

        const toColName = (idx) => {
            let n = idx + 1;
            let s = '';
            while (n > 0) {
                const mod = (n - 1) % 26;
                s = String.fromCharCode(65 + mod) + s;
                n = Math.floor((n - 1) / 26);
            }
            return s;
        };

        let renderedAny = false;
        const usableW = doc.page.width - marginPx * 2;
        const rowGutterW = drawRCHeaders ? 28 : 0;
        const excelTextSample = sheetList.map((sN) => {
            const sh = wb.Sheets[sN];
            const rs = sh ? XLSX.utils.sheet_to_json(sh, { header: 1, defval: '' }) : [];
            return `${sN} ${rs.flat().join(' ')}`;
        }).join(' ') + ` ${options.title || ''} ${options.schoolName || ''}`;
        const excelFonts = resolvePdfFontSet(doc, excelTextSample);

        sheetList.forEach((sName, sIdx) => {
            const sheet = wb.Sheets[sName];
            if (!sheet) return;
            const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
            if (rows.length === 0) return;

            if (renderedAny) doc.addPage();
            renderedAny = true;

            const colCount = Math.max(...rows.map(r => (Array.isArray(r) ? r.length : 0)), 1);
            const gridW = usableW - rowGutterW;
            const colWidth = Math.max(42, Math.floor(gridW / Math.min(colCount, 12)));
            const rowHeight = 20;

            doc.font(excelFonts.bold).fontSize(14).fillColor('#0f172a').text(sName || 'Spreadsheet Export', marginPx, marginPx + 10);
            doc.font(excelFonts.regular).fontSize(8.5).fillColor('#64748b').text(`Sheet ${sIdx + 1}: ${sName} • Rows: ${rows.length} • Columns: ${colCount}`);
            doc.moveDown(0.5);

            const drawColHeadersBand = () => {
                if (!drawRCHeaders) return;
                const y = doc.y;
                doc.rect(marginPx, y, rowGutterW, 16).fillAndStroke('#e2e8f0', '#cbd5e1');
                for (let cIdx = 0; cIdx < Math.min(colCount, 12); cIdx++) {
                    const x = marginPx + rowGutterW + cIdx * colWidth;
                    doc.rect(x, y, colWidth, 16).fillAndStroke('#e2e8f0', '#cbd5e1');
                    doc.font(excelFonts.bold).fontSize(7.5).fillColor('#334155').text(toColName(cIdx), x + 2, y + 4, { width: colWidth - 4, align: 'center' });
                }
                doc.y = y + 16;
            };

            const drawRowCells = (rowArr, rNum, forceHdr = false) => {
                const y = doc.y;
                const isHeader = forceHdr || rNum === 1;
                if (isHeader) {
                    doc.rect(marginPx + rowGutterW, y, Math.min(colCount, 12) * colWidth, rowHeight).fill('#1e293b');
                } else if (rNum % 2 === 0) {
                    doc.rect(marginPx + rowGutterW, y, Math.min(colCount, 12) * colWidth, rowHeight).fill('#f8fafc');
                }
                if (drawRCHeaders) {
                    doc.rect(marginPx, y, rowGutterW, rowHeight).fillAndStroke('#f1f5f9', '#cbd5e1');
                    doc.font(excelFonts.bold).fontSize(7.5).fillColor('#475569').text(String(rNum), marginPx + 2, y + 5, { width: rowGutterW - 4, align: 'center' });
                }
                for (let cIdx = 0; cIdx < Math.min(colCount, 12); cIdx++) {
                    const x = marginPx + rowGutterW + cIdx * colWidth;
                    const cellVal = String(rowArr?.[cIdx] ?? '').trim();
                    if (drawGrid) {
                        doc.rect(x, y, colWidth, rowHeight).strokeColor('#cbd5e1').lineWidth(0.5).stroke();
                    }
                    doc.font(isHeader ? excelFonts.bold : excelFonts.regular)
                        .fontSize(isHeader ? 8.5 : 8)
                        .fillColor(isHeader ? '#ffffff' : '#334155')
                        .text(cellVal, x + 4, y + 5, {
                            width: colWidth - 8,
                            height: rowHeight - 6,
                            ellipsis: true,
                            align: isNaN(Number(cellVal)) || cellVal === '' ? 'left' : 'right'
                        });
                }
                doc.y = y + rowHeight;
            };

            drawColHeadersBand();
            rows.forEach((row, rIdx) => {
                if (doc.y + rowHeight > doc.page.height - marginPx - 24) {
                    doc.addPage();
                    doc.y = marginPx + 14;
                    drawColHeadersBand();
                    if (repeatHdrRow && rIdx > 0 && rows[0]) {
                        drawRowCells(rows[0], 1, true);
                    }
                }
                drawRowCells(row, rIdx + 1, false);
            });
        });

        if (!renderedAny) {
            doc.font(excelFonts.bold).fontSize(14).fillColor('#0f172a').text(options.title || options.sheetName || 'Spreadsheet Export', marginPx, marginPx + 16);
        }

        const range = doc.bufferedPageRange();
        const includeHf = ps.includeHeaderFooter !== false;
        const startOffset = (Number(hf.startPageNumber) || 1) - 1;
        for (let i = range.start; i < range.start + range.count; i++) {
            doc.switchToPage(i);
            if (!includeHf) continue;
            const ctx = {
                page: i + 1 + startOffset,
                pages: range.count + startOffset,
                pageNumberFormat: hf.pageNumberFormat || '1',
                title: options.title || sheetList[0] || '',
                sheetName: sheetList[0] || '',
                schoolName: options.schoolName || '',
                authorName: options.authorName || '',
                locale: options.locale || options.localeContext?.locale || 'en-IN',
                timezone: options.timezone || options.localeContext?.timezone || 'Asia/Kolkata',
                fonts: excelFonts
            };
            const isFirst = i === 0;
            const isEven = (i + 1) % 2 === 0;
            const hdrZone = isFirst && hf.differentFirstPage ? (hf.firstHeader || {}) : isEven && hf.differentOddEven ? (hf.evenHeader || {}) : (hf.header || {});
            const ftrZone = isFirst && hf.differentFirstPage ? (hf.firstFooter || {}) : isEven && hf.differentOddEven ? (hf.evenFooter || {}) : (hf.footer || { right: 'Page &[Page] of &[Pages]' });
            drawThreeZoneBand(doc, hdrZone, 14, marginPx, usableW, ctx);
            drawThreeZoneBand(doc, ftrZone, doc.page.height - 22, marginPx, usableW, ctx);
        }

        doc.end();
        return await finishPromise;
    }

    /**
     * 4B. Presentations (LabSlides) -> PDF (Full Slides, 2/4/6-up Handouts, and Speaker Notes Pages)
     */
    async convertSlidesToPdf(title, slides = [], options = {}) {
        const ps = options.printSettings || {};
        const hf = options.headerFooter || {};
        const layoutMode = ps.slidesLayout || 'full'; // 'full' | 'handouts-2' | 'handouts-4' | 'handouts-6' | 'notes'
        const pureBW = Boolean(ps.pureBlackWhite);
        const frameSlides = ps.frameSlides !== false;
        const includeHidden = Boolean(ps.includeHiddenSlides);
        const aspect = options.aspectRatio === '4:3' ? '4:3' : '16:9';

        let targetSlides = Array.isArray(slides) ? slides.map((s, idx) => ({ slide: s, idx })) : [];
        if (!includeHidden) {
            targetSlides = targetSlides.filter(item => !item.slide?.hidden);
        }
        if (ps.scope === 'current' && typeof options.activeSlideIndex === 'number') {
            targetSlides = targetSlides.filter(item => item.idx === options.activeSlideIndex);
        } else if (ps.scope === 'custom' && ps.customRange) {
            const setNums = new Set();
            String(ps.customRange).split(',').forEach(part => {
                const seg = part.trim();
                const m = /^(\d+)-(\d+)$/.exec(seg);
                if (m) {
                    for (let k = parseInt(m[1], 10); k <= parseInt(m[2], 10); k++) setNums.add(k);
                } else if (/^\d+$/.test(seg)) {
                    setNums.add(parseInt(seg, 10));
                }
            });
            if (setNums.size > 0) {
                targetSlides = targetSlides.filter(item => setNums.has(item.idx + 1));
            }
        }
        if (targetSlides.length === 0 && slides.length > 0) {
            targetSlides = [{ slide: slides[0], idx: 0 }];
        }

        const resolvedSlidesPaper = ps.pageSize || options.pageSize || options.localeContext?.paperSize || 'A4';
        const chunks = [];
        const pageDims = layoutMode === 'full'
            ? (aspect === '4:3' ? [800, 600] : [960, 540])
            : (resolvedSlidesPaper === 'Letter' ? 'LETTER' : resolvedSlidesPaper === 'Legal' ? 'LEGAL' : 'A4');

        const doc = new PDFKit({
            size: pageDims,
            layout: layoutMode === 'full' ? 'landscape' : (ps.orientation || 'portrait'),
            margins: { top: 30, bottom: 30, left: 36, right: 36 },
            autoFirstPage: false
        });
        doc.on('data', c => chunks.push(c));
        const finishPromise = new Promise((resolve, reject) => {
            doc.on('end', () => resolve(Buffer.concat(chunks)));
            doc.on('error', reject);
        });

        const slideSampleText = `${title || ''} ${options.schoolName || ''} ${targetSlides.map(({ slide }) => `${slide.title || ''} ${slide.subtitle || ''} ${slide.notes || ''} ${(slide.elements || []).map(e => `${e?.header || ''} ${e?.content || ''} ${e?.label || ''} ${e?.title || ''}`).join(' ')}`).join(' ')}`;
        const slideFonts = resolvePdfFontSet(doc, slideSampleText);
        const slidesLocDt = formatLocalizedDateTime(new Date(), options.localeContext || {});
        const localizedTodayStr = slidesLocDt.date || new Date().toLocaleDateString();

        const drawSlideIntoBox = (slide, sIdx, boxX, boxY, boxW, boxH, compact = false) => {
            const bgHex = pureBW ? '#ffffff' : extractSolidHex(slide.bgColor || slide.bg, '#0f172a');
            const txtHex = pureBW ? '#0f172a' : extractSolidHex(slide.textColor || slide.text, '#ffffff');
            const subHex = (pureBW || bgHex.toLowerCase() === '#ffffff' || bgHex.toLowerCase() === '#f1f5f9') ? '#475569' : '#94a3b8';

            doc.save();
            doc.rect(boxX, boxY, boxW, boxH).fill(bgHex);
            if (frameSlides || pureBW) {
                doc.rect(boxX, boxY, boxW, boxH).strokeColor('#64748b').lineWidth(0.8).stroke();
            }
            doc.rect(boxX, boxY, boxW, compact ? 4 : 7).fill(pureBW ? '#334155' : '#f59e0b');

            const padX = compact ? 14 : 42;
            const scale = boxW / 960;
            const titleSize = Math.max(10, Math.round(25 * scale));
            const subSize = Math.max(8, Math.round(13 * scale));
            const bodySize = Math.max(7.5, Math.round(12.5 * scale));

            doc.fillColor(txtHex).font(slideFonts.bold).fontSize(titleSize)
                .text(slide.title || `Slide ${sIdx + 1}`, boxX + padX, boxY + (compact ? 14 : 34), { width: boxW - padX * 2, ellipsis: true });

            if (slide.subtitle) {
                doc.fillColor(subHex).font(slideFonts.regular).fontSize(subSize)
                    .text(slide.subtitle, boxX + padX, boxY + (compact ? 18 + titleSize : 42 + titleSize), { width: boxW - padX * 2, ellipsis: true });
            }

            let curY = boxY + (compact ? 38 + titleSize : 74 + titleSize);
            const els = Array.isArray(slide.elements) ? slide.elements : [];
            for (const el of els) {
                if (!el || curY > boxY + boxH - 30) continue;
                if (el.type === 'shape') {
                    const sx = boxX + ((el.x ?? 62) / 100) * boxW;
                    const sy = boxY + ((el.y ?? 24) / 100) * boxH;
                    const sw = Math.max(40, ((el.width ?? 18) / 100) * boxW);
                    const sh = Math.max(20, ((el.height ?? 14) / 100) * boxH);
                    doc.roundedRect(sx, sy, sw, sh, 6).fill(pureBW ? '#e2e8f0' : extractSolidHex(el.color, '#3b82f6'));
                    doc.fillColor(pureBW ? '#0f172a' : '#ffffff').font(slideFonts.bold).fontSize(Math.max(7, Math.round(11 * scale)))
                        .text(el.content || el.label || '', sx + 4, sy + Math.max(4, sh / 2 - 5), { width: sw - 8, align: 'center', ellipsis: true });
                } else if ((el.type === 'image' || el.type === 'signature') && el.src?.startsWith('data:image/')) {
                    const dec = decodeBase64DataUrl(el.src);
                    if (dec) {
                        try {
                            doc.image(dec.buffer, boxX + padX, curY, { fit: [Math.min(260 * scale, boxW * 0.45), Math.max(45, 130 * scale)] });
                            curY += Math.max(52, 136 * scale);
                        } catch {}
                    }
                } else if (el.type === 'table' && Array.isArray(el.rows)) {
                    const colCount = Math.max(...el.rows.map(r => r.length), 1);
                    const cw = Math.floor((boxW - padX * 2) / colCount);
                    const rh = compact ? 14 : 22;
                    el.rows.slice(0, compact ? 4 : 7).forEach((row, rIdx) => {
                        row.forEach((cellVal, cIdx) => {
                            const cx = boxX + padX + cIdx * cw;
                            doc.rect(cx, curY, cw, rh).fillAndStroke(rIdx === 0 ? '#1e293b' : '#ffffff', '#cbd5e1');
                            doc.fillColor(rIdx === 0 ? '#ffffff' : '#0f172a').fontSize(Math.max(6.5, bodySize - 2)).font(rIdx === 0 ? 'Helvetica-Bold' : 'Helvetica')
                                .text(String(cellVal ?? ''), cx + 3, curY + 4, { width: cw - 6, ellipsis: true });
                        });
                        curY += rh;
                    });
                    curY += 8;
                } else if (el.type === 'chart' && Array.isArray(el.labels)) {
                    doc.fillColor(pureBW ? '#0f172a' : '#f59e0b').font(slideFonts.bold).fontSize(bodySize).text(el.title || 'Chart', boxX + padX, curY);
                    curY += bodySize + 6;
                    const vals = (el.values || []).map(v => Number(v) || 0);
                    const maxV = Math.max(1, ...vals);
                    const barSlotW = Math.floor((boxW - padX * 2) / Math.max(1, el.labels.length));
                    const chartH = Math.max(28, 76 * scale);
                    el.labels.forEach((lbl, bi) => {
                        const bh = Math.max(6, Math.round(((vals[bi] || 0) / maxV) * chartH));
                        const bx = boxX + padX + bi * barSlotW + 4;
                        doc.rect(bx, curY + chartH - bh, Math.max(10, barSlotW - 10), bh).fill(pureBW ? '#475569' : '#f59e0b');
                        doc.fillColor(txtHex).font(slideFonts.regular).fontSize(Math.max(6, bodySize - 3)).text(`${lbl} (${vals[bi] || 0})`, bx, curY + chartH + 2, { width: Math.max(18, barSlotW - 6), ellipsis: true });
                    });
                    curY += chartH + 20;
                } else {
                    const line = el.header ? `${el.header}: ${el.content || ''}` : (el.formula || el.content || '');
                    if (line.trim()) {
                        doc.fillColor(txtHex).font(slideFonts.regular).fontSize(bodySize)
                            .text(line.trim(), boxX + padX, curY, { width: boxW - padX * 2, lineGap: 2 });
                        curY = doc.y + (compact ? 3 : 6);
                    }
                }
            }

            const sCfg = hf.slides || {};
            const skipFtr = sCfg.hideOnTitleSlide && (slide.layout === 'title' || sIdx === 0) && sIdx === 0;
            if (!skipFtr) {
                const footParts = [];
                if (sCfg.showDateTime) footParts.push(sCfg.dateMode === 'fixed' ? (sCfg.fixedDateText || localizedTodayStr) : localizedTodayStr);
                if (sCfg.showFooter !== false) footParts.push(sCfg.footerText || title || 'LabSlides');
                doc.fillColor(subHex).font(slideFonts.regular).fontSize(Math.max(6.5, Math.round(9.5 * scale)));
                doc.text(footParts.join(' • '), boxX + padX, boxY + boxH - (compact ? 14 : 24), { width: boxW * 0.65 });
                if (sCfg.showSlideNumber !== false) {
                    doc.text(`Slide ${sIdx + 1} / ${slides.length}`, boxX + padX, boxY + boxH - (compact ? 14 : 24), { width: boxW - padX * 2, align: 'right' });
                }
            }
            doc.restore();
        };

        const handCfg = hf.notesAndHandouts || {};
        const drawHandoutBands = (pageIdx, pageTotal) => {
            const pW = doc.page.width - 72;
            const ctx = {
                page: pageIdx + 1,
                pages: pageTotal,
                title: title || '',
                schoolName: options.schoolName || '',
                authorName: options.authorName || '',
                locale: options.locale || options.localeContext?.locale || 'en-IN',
                timezone: options.timezone || options.localeContext?.timezone || 'Asia/Kolkata',
                fonts: slideFonts
            };
            if (handCfg.showHeader) {
                drawThreeZoneBand(doc, {
                    left: handCfg.headerText || title || '',
                    right: handCfg.showDateTime ? (handCfg.dateText || localizedTodayStr) : ''
                }, 14, 36, pW, ctx);
            }
            if (handCfg.showFooter) {
                drawThreeZoneBand(doc, {
                    left: handCfg.footerText || '',
                    right: handCfg.showPageNumber !== false ? `Page ${pageIdx + 1} of ${pageTotal}` : ''
                }, doc.page.height - 22, 36, pW, ctx);
            }
        };

        if (layoutMode === 'full') {
            targetSlides.forEach(({ slide, idx }) => {
                doc.addPage({ size: pageDims, layout: 'landscape' });
                drawSlideIntoBox(slide, idx, 0, 0, doc.page.width, doc.page.height, false);
            });
        } else if (layoutMode === 'notes') {
            targetSlides.forEach(({ slide, idx }, pIdx) => {
                doc.addPage({ size: pageDims, layout: ps.orientation || 'portrait' });
                drawHandoutBands(pIdx, targetSlides.length);
                const usableW = doc.page.width - 72;
                const slideH = Math.round(usableW * (aspect === '4:3' ? 0.75 : 9 / 16));
                drawSlideIntoBox(slide, idx, 36, 36, usableW, slideH, true);
                const notesY = 36 + slideH + 18;
                const notesH = doc.page.height - notesY - 40;
                doc.rect(36, notesY, usableW, Math.max(80, notesH)).fillAndStroke('#f8fafc', '#cbd5e1');
                doc.fillColor('#475569').font(slideFonts.bold).fontSize(9).text(`SPEAKER NOTES — SLIDE ${idx + 1}`, 48, notesY + 10);
                doc.fillColor('#0f172a').font(slideFonts.regular).fontSize(10.5).text(slide.notes || 'No speaker notes.', 48, notesY + 26, { width: usableW - 24 });
            });
        } else {
            const perPage = layoutMode === 'handouts-2' ? 2 : layoutMode === 'handouts-6' ? 6 : 4;
            const totalPages = Math.ceil(targetSlides.length / perPage);
            for (let pIdx = 0; pIdx < totalPages; pIdx++) {
                doc.addPage({ size: pageDims, layout: ps.orientation || 'portrait' });
                drawHandoutBands(pIdx, totalPages);
                const chunk = targetSlides.slice(pIdx * perPage, (pIdx + 1) * perPage);
                const cols = perPage === 2 ? 1 : 2;
                const rows = perPage === 2 ? 2 : perPage === 4 ? 2 : 3;
                const gap = 14;
                const usableW = doc.page.width - 72;
                const usableH = doc.page.height - 76;
                const cardW = (usableW - gap * (cols - 1)) / cols;
                const maxCardH = (usableH - gap * (rows - 1)) / rows;
                const cardH = Math.min(maxCardH, Math.round(cardW * (aspect === '4:3' ? 0.75 : 9 / 16)));
                chunk.forEach(({ slide, idx }, ci) => {
                    const c = ci % cols;
                    const r = Math.floor(ci / cols);
                    const x = 36 + c * (cardW + gap);
                    const y = 38 + r * (maxCardH + gap);
                    drawSlideIntoBox(slide, idx, x, y, cardW, cardH, true);
                });
            }
        }

        doc.end();
        return await finishPromise;
    }

    /**
     * 5. Excel (.xlsx) -> CSV
     */
    async convertExcelToCsv(xlsxBuffer, options = {}) {
        const wb = XLSX.read(xlsxBuffer, { type: 'buffer' });
        const sheetName = options.sheetName || wb.SheetNames[0];
        const sheet = wb.Sheets[sheetName];
        if (!sheet) throw new Error(`Sheet "${sheetName}" not found`);
        const csvString = XLSX.utils.sheet_to_csv(sheet);
        return Buffer.from(csvString, 'utf8');
    }

    /**
     * 6. CSV -> Excel (.xlsx)
     */
    async convertCsvToExcel(csvBuffer, options = {}) {
        const csvText = csvBuffer.toString('utf8');
        const wb = XLSX.read(csvText, { type: 'string' });
        return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    }

    /**
     * 7. PDF -> Word (.docx)
     */
    async convertPdfToWord(pdfBuffer, options = {}) {
        const rawText = await this.extractPdfText(pdfBuffer);
        const lines = rawText.split('\n').map(l => l.trim());

        const paragraphs = [];
        let currentPText = [];

        for (const line of lines) {
            // Ignore page header/footer pagination indicators like "-- 1 of 5 --"
            if (/^--\s*\d+\s+of\s+\d+\s*--$/i.test(line) || /^\d+$/.test(line)) {
                continue;
            }

            if (line === '') {
                if (currentPText.length > 0) {
                    const fullText = currentPText.join(' ');
                    const isHeading = fullText.length < 90 && (/^[A-Z0-9\s:.-]{4,}$/.test(fullText) || /^[0-9]+\.\s+[A-Z]/.test(fullText));

                    paragraphs.push(
                        new docx.Paragraph({
                            heading: isHeading ? docx.HeadingLevel.HEADING_2 : undefined,
                            spacing: { after: 120, before: isHeading ? 200 : 0 },
                            children: [
                                new docx.TextRun({
                                    text: fullText,
                                    bold: isHeading,
                                    size: isHeading ? 26 : 22, // 13pt / 11pt
                                    color: isHeading ? '1e293b' : '334155'
                                })
                            ]
                        })
                    );
                    currentPText = [];
                }
            } else {
                currentPText.push(line);
            }
        }

        // Flush remaining
        if (currentPText.length > 0) {
            paragraphs.push(
                new docx.Paragraph({
                    spacing: { after: 120 },
                    children: [
                        new docx.TextRun({
                            text: currentPText.join(' '),
                            size: 22,
                            color: '334155'
                        })
                    ]
                })
            );
        }

        const doc = new docx.Document({
            sections: [{
                properties: {
                    page: {
                        margin: { top: 720, bottom: 720, left: 720, right: 720 } // 0.5 inch (720 dxa)
                    }
                },
                children: paragraphs.length > 0 ? paragraphs : [
                    new docx.Paragraph({ children: [new docx.TextRun("No extractable text found in PDF.")] })
                ]
            }]
        });

        return await docx.Packer.toBuffer(doc);
    }

    /**
     * 8. PDF -> Excel (.xlsx)
     */
    async convertPdfToExcel(pdfBuffer, options = {}) {
        const rawText = await this.extractPdfText(pdfBuffer);
        const lines = rawText.split('\n').map(l => l.trim()).filter(Boolean);

        // Group lines into tabular rows by detecting tab or multi-space separators
        const rows = [];
        for (const line of lines) {
            // Ignore page header/footer markers
            if (/^--\s*\d+\s+of\s+\d+\s*--$/i.test(line)) continue;

            let cols;
            if (line.includes('\t')) {
                cols = line.split('\t').map(c => c.trim());
            } else if (/\s{2,}/.test(line)) {
                cols = line.split(/\s{2,}/).map(c => c.trim());
            } else if (line.includes('|')) {
                cols = line.split('|').map(c => c.trim()).filter(Boolean);
            } else {
                cols = [line];
            }

            // Auto-cast numbers where applicable
            const parsedCols = cols.map(c => {
                const clean = c.replace(/,/g, '');
                if (!isNaN(clean) && clean !== '' && !/^[0-9]{4}-[0-9]{2}/.test(clean)) {
                    return Number(clean);
                }
                return c;
            });

            rows.push(parsedCols);
        }

        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet(rows.length > 0 ? rows : [['Converted Content'], ['No tabular rows detected']]);
        XLSX.utils.book_append_sheet(wb, ws, 'Converted Table');

        return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    }

    /**
     * 9. PDF -> Text
     */
    async convertPdfToText(pdfBuffer) {
        const text = await this.extractPdfText(pdfBuffer);
        return Buffer.from(text, 'utf8');
    }

    /**
     * Universal Dispatcher
     */
    async convertFile({ fileBuffer, fileName, fromFormat, toFormat, options = {} }) {
        const from = String(fromFormat || '').toLowerCase().replace(/^\./, '');
        const to = String(toFormat || '').toLowerCase().replace(/^\./, '');

        let outputBuffer;
        let outputExt = to;
        let mimeType = 'application/octet-stream';

        if (['png', 'jpg', 'jpeg', 'webp', 'image'].includes(from) && to === 'pdf') {
            outputBuffer = await this.convertImageToPdf(fileBuffer, options);
            outputExt = 'pdf';
            mimeType = 'application/pdf';
        } else if (from === 'docx' && to === 'pdf') {
            outputBuffer = await this.convertWordToPdf(fileBuffer, { ...options, title: fileName.replace(/\.docx$/i, '') });
            outputExt = 'pdf';
            mimeType = 'application/pdf';
        } else if (from === 'docx' && (to === 'txt' || to === 'text' || to === 'md')) {
            outputBuffer = await this.convertWordToText(fileBuffer);
            outputExt = to === 'md' ? 'md' : 'txt';
            mimeType = 'text/plain';
        } else if (['xlsx', 'xls', 'csv'].includes(from) && to === 'pdf') {
            outputBuffer = await this.convertExcelToPdf(fileBuffer, options);
            outputExt = 'pdf';
            mimeType = 'application/pdf';
        } else if (['xlsx', 'xls'].includes(from) && to === 'csv') {
            outputBuffer = await this.convertExcelToCsv(fileBuffer, options);
            outputExt = 'csv';
            mimeType = 'text/csv';
        } else if (from === 'csv' && (to === 'xlsx' || to === 'excel')) {
            outputBuffer = await this.convertCsvToExcel(fileBuffer, options);
            outputExt = 'xlsx';
            mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        } else if (from === 'pdf' && (to === 'docx' || to === 'word')) {
            outputBuffer = await this.convertPdfToWord(fileBuffer, options);
            outputExt = 'docx';
            mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        } else if (from === 'pdf' && (to === 'xlsx' || to === 'excel')) {
            outputBuffer = await this.convertPdfToExcel(fileBuffer, options);
            outputExt = 'xlsx';
            mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        } else if (from === 'pdf' && (to === 'txt' || to === 'text')) {
            outputBuffer = await this.convertPdfToText(fileBuffer);
            outputExt = 'txt';
            mimeType = 'text/plain';
        } else {
            throw new Error(`Unsupported conversion from .${from} to .${to}`);
        }

        const baseName = fileName ? fileName.replace(/\.[^/.]+$/, '') : 'converted_document';
        const outputFileName = `${baseName}.${outputExt}`;

        return {
            buffer: outputBuffer,
            outputFileName,
            mimeType,
            outputExt,
            size: outputBuffer.length
        };
    }

    /**
     * Database job helpers
     */
    async createJob({ schoolId, userId, fileName, fileSize, fromFormat, toFormat, options }) {
        const res = await prisma.$queryRawUnsafe(`
            INSERT INTO "document_conversion_jobs" (
                "id", "school_id", "user_id", "input_file_name", "input_file_size",
                "from_format", "to_format", "status", "progress", "options", "created_at"
            ) VALUES (
                gen_random_uuid(), $1::uuid, $2::uuid, $3, $4,
                $5, $6, 'processing', 10, $7::jsonb, NOW()
            ) RETURNING "id", "status", "progress", "created_at"
        `,
            schoolId || null,
            userId || null,
            fileName,
            fileSize || 0,
            fromFormat,
            toFormat,
            JSON.stringify(options || {})
        );
        return res[0];
    }

    async completeJob(jobId, { outputFileName, outputSize, outputBase64, outputUrl }) {
        await prisma.$queryRawUnsafe(`
            UPDATE "document_conversion_jobs" SET
                "status" = 'completed',
                "progress" = 100,
                "output_file_name" = $1,
                "output_file_size" = $2,
                "output_data_base64" = $3,
                "output_url" = $4,
                "completed_at" = NOW()
            WHERE "id" = $5::uuid
        `,
            outputFileName,
            outputSize,
            outputBase64,
            outputUrl || null,
            jobId
        );
    }

    async failJob(jobId, errorMessage) {
        await prisma.$queryRawUnsafe(`
            UPDATE "document_conversion_jobs" SET
                "status" = 'failed',
                "error_message" = $1,
                "completed_at" = NOW()
            WHERE "id" = $2::uuid
        `,
            errorMessage,
            jobId
        );
    }

    async getJob(jobId) {
        const res = await prisma.$queryRawUnsafe(`
            SELECT "id", "school_id", "user_id", "input_file_name", "input_file_size",
                   "from_format", "to_format", "status", "progress", "output_file_name",
                   "output_file_size", "output_url", "output_data_base64", "error_message",
                   "options", "created_at", "completed_at"
            FROM "document_conversion_jobs"
            WHERE "id" = $1::uuid
        `, jobId);
        return res[0] || null;
    }

    async getRecentJobs(userId, schoolId, limit = 10) {
        const res = await prisma.$queryRawUnsafe(`
            SELECT "id", "input_file_name", "input_file_size", "from_format", "to_format",
                   "status", "progress", "output_file_name", "output_file_size", "error_message",
                   "created_at", "completed_at"
            FROM "document_conversion_jobs"
            WHERE ($1::uuid IS NULL OR "user_id" = $1::uuid)
              AND ($2::uuid IS NULL OR "school_id" = $2::uuid)
            ORDER BY "created_at" DESC
            LIMIT $3
        `, userId || null, schoolId || null, limit);
        return res;
    }
}

module.exports = new DocumentConverterService();
