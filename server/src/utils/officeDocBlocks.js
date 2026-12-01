const docx = require('docx');
const { formatLocalizedDateTime } = require('./pdfFonts');

const ENTITY_MAP = {
    nbsp: ' ',
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    '#39': "'",
    rsquo: '’',
    lsquo: '‘',
    rdquo: '”',
    ldquo: '“',
    mdash: '—',
    ndash: '–',
    times: '×',
    divide: '÷',
    ohm: 'Ω',
    Omega: 'Ω',
    mu: 'μ',
    pi: 'π',
    sum: '∑',
    degree: '°',
    deg: '°'
};

function decodeHtmlEntities(input) {
    if (!input) return '';
    return String(input)
        .replace(/&#(\d+);/g, (_, code) => {
            const num = parseInt(code, 10);
            return Number.isFinite(num) ? String.fromCharCode(num) : '';
        })
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
            const num = parseInt(hex, 16);
            return Number.isFinite(num) ? String.fromCharCode(num) : '';
        })
        .replace(/&([a-zA-Z#0-9]+);/g, (full, key) => (key in ENTITY_MAP ? ENTITY_MAP[key] : full));
}

function stripTags(html) {
    return decodeHtmlEntities(String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''))
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

function extractAttr(tagStr, attrName) {
    const regex = new RegExp(`${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
    const match = regex.exec(tagStr);
    return match ? (match[1] ?? match[2] ?? match[3] ?? '') : '';
}

function toHex6(colorStr, fallback = null) {
    if (!colorStr || typeof colorStr !== 'string') return fallback;
    const hexMatch = colorStr.match(/#([0-9a-f]{3,8})\b/i);
    if (hexMatch) {
        let h = hexMatch[1].toUpperCase();
        if (h.length === 3) h = h.split('').map(c => c + c).join('');
        if (h.length >= 6) return h.slice(0, 6);
    }
    const rgbMatch = colorStr.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (rgbMatch) {
        return [rgbMatch[1], rgbMatch[2], rgbMatch[3]]
            .map(n => Math.max(0, Math.min(255, parseInt(n, 10) || 0)).toString(16).padStart(2, '0'))
            .join('')
            .toUpperCase();
    }
    return fallback;
}

function parseStyleProp(styleStr, propName) {
    const m = new RegExp(`(?:^|;)\\s*${propName}\\s*:\\s*([^;]+)`, 'i').exec(styleStr || '');
    return m ? m[1].trim() : '';
}

function parseAlignment(tagStr) {
    const style = extractAttr(tagStr, 'style');
    const alignCss = parseStyleProp(style, 'text-align').toLowerCase();
    const alignAttr = extractAttr(tagStr, 'align').toLowerCase();
    const val = alignCss || alignAttr;
    if (val === 'center' || val === 'right' || val === 'justify' || val === 'left') return val;
    return undefined;
}

function getImageDimensions(buffer, ext) {
    try {
        if (ext === 'png' && buffer.length >= 24 && buffer[0] === 0x89 && buffer[1] === 0x50) {
            const w = buffer.readUInt32BE(16);
            const h = buffer.readUInt32BE(20);
            if (w > 0 && h > 0) return { width: w, height: h };
        }
        if (ext === 'jpg' && buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8) {
            let offset = 2;
            while (offset + 9 < buffer.length) {
                if (buffer[offset] !== 0xff) break;
                const marker = buffer[offset + 1];
                const segLen = buffer.readUInt16BE(offset + 2);
                if ([0xc0, 0xc1, 0xc2].includes(marker)) {
                    const h = buffer.readUInt16BE(offset + 5);
                    const w = buffer.readUInt16BE(offset + 7);
                    if (w > 0 && h > 0) return { width: w, height: h };
                }
                if (segLen < 2) break;
                offset += 2 + segLen;
            }
        }
    } catch {}
    return { width: 420, height: 260 };
}

/**
 * Splits an HTML fragment into styled inline runs (bold, italic, underline, strike, sub/sup, color, highlight, font, size).
 */
function extractInlineRuns(fragment) {
    const clean = String(fragment || '').replace(/<br\s*\/?>/gi, '\n');
    const tokens = clean.split(/(<\/?[^>]+>)/g).filter(Boolean);
    const runs = [];
    const stack = [{
        bold: false,
        italic: false,
        underline: false,
        strike: false,
        sub: false,
        sup: false,
        code: false,
        color: null,
        highlight: null,
        fontFamily: null,
        fontSizePt: null
    }];

    const top = () => stack[stack.length - 1];

    for (const tok of tokens) {
        if (tok.startsWith('<') && tok.endsWith('>')) {
            const lower = tok.toLowerCase();
            if (lower.startsWith('</')) {
                if (stack.length > 1) stack.pop();
                continue;
            }
            if (lower.endsWith('/>')) continue;
            const prev = top();
            const next = { ...prev };
            const style = extractAttr(tok, 'style');

            if (lower.startsWith('<strong') || lower === '<b>' || lower.startsWith('<b ')) next.bold = true;
            if (lower.startsWith('<em') || lower === '<i>' || lower.startsWith('<i ')) next.italic = true;
            if ((lower.startsWith('<u') && !lower.startsWith('<ul'))) next.underline = true;
            if (lower.startsWith('<s') && !lower.startsWith('<span') && !lower.startsWith('<strong') && !lower.startsWith('<sub') && !lower.startsWith('<sup')) next.strike = true;
            if (lower.startsWith('<del') || lower.startsWith('<strike')) next.strike = true;
            if (lower.startsWith('<sub')) { next.sub = true; next.sup = false; }
            if (lower.startsWith('<sup')) { next.sup = true; next.sub = false; }
            if (lower.startsWith('<code')) next.code = true;
            if (lower.startsWith('<mark')) next.highlight = 'FEF08A';
            if (lower.startsWith('<font')) {
                const fc = extractAttr(tok, 'color');
                if (fc) next.color = toHex6(fc, next.color);
                const ff = extractAttr(tok, 'face');
                if (ff) next.fontFamily = ff;
            }
            if (style) {
                const fw = parseStyleProp(style, 'font-weight');
                if (fw === 'bold' || Number(fw) >= 600) next.bold = true;
                if (parseStyleProp(style, 'font-style') === 'italic') next.italic = true;
                const td = parseStyleProp(style, 'text-decoration');
                if (td.includes('underline')) next.underline = true;
                if (td.includes('line-through')) next.strike = true;
                const col = parseStyleProp(style, 'color');
                if (col) next.color = toHex6(col, next.color);
                const bg = parseStyleProp(style, 'background-color') || parseStyleProp(style, 'background');
                if (bg && bg !== 'transparent') next.highlight = toHex6(bg, next.highlight);
                const ff = parseStyleProp(style, 'font-family');
                if (ff) next.fontFamily = ff.split(',')[0].replace(/["']/g, '').trim();
                const fs = parseStyleProp(style, 'font-size');
                if (fs) {
                    const num = parseFloat(fs);
                    if (Number.isFinite(num) && num > 0) {
                        next.fontSizePt = fs.includes('pt') ? num : Math.round(num * 0.75 * 10) / 10;
                    }
                }
            }
            stack.push(next);
            continue;
        }
        const text = decodeHtmlEntities(tok);
        if (text) {
            const cur = top();
            runs.push({
                text,
                bold: cur.bold,
                italic: cur.italic,
                underline: cur.underline,
                strike: cur.strike,
                sub: cur.sub,
                sup: cur.sup,
                code: cur.code,
                color: cur.color,
                highlight: cur.highlight,
                fontFamily: cur.fontFamily,
                fontSizePt: cur.fontSizePt
            });
        }
    }

    if (runs.length === 0) {
        const plain = stripTags(fragment);
        if (plain) runs.push({ text: plain, bold: false, italic: false, underline: false, code: false });
    }
    return runs;
}

/**
 * Parses HTML (or plain text) into ordered document blocks:
 * headings, paragraphs, bulleted/numbered lists, tables, images, dividers.
 */
function parseHtmlToBlocks(htmlInput) {
    const raw = String(htmlInput || '').trim();
    if (!raw) return [];

    // Plain-text fallback when there are no HTML tags
    if (!/<[a-z][\s\S]*>/i.test(raw)) {
        return raw
            .split(/\n{2,}/)
            .map(p => p.trim())
            .filter(Boolean)
            .map(p => ({
                type: 'paragraph',
                runs: [{ text: p, bold: false, italic: false, underline: false }]
            }));
    }

    const blocks = [];
    const blockRegex = /<(h[1-6]|table|ul|ol|p|div|blockquote|pre|hr|img)\b[^>]*?(?:\/>|>[\s\S]*?<\/\1>)/gi;
    let lastIndex = 0;
    let match;

    // Normalize self-closing <hr> or <img> without explicit closing slash
    const normalized = raw
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<hr\b([^>]*?)(?<!\/)>/gi, '<hr$1/>')
        .replace(/<img\b([^>]*?)(?<!\/)>/gi, '<img$1/>');

    while ((match = blockRegex.exec(normalized)) !== null) {
        if (match.index > lastIndex) {
            const strayText = stripTags(normalized.slice(lastIndex, match.index));
            if (strayText) {
                blocks.push({
                    type: 'paragraph',
                    runs: [{ text: strayText, bold: false, italic: false, underline: false }]
                });
            }
        }
        lastIndex = blockRegex.lastIndex;

        const fullTag = match[0];
        const tagName = match[1].toLowerCase();

        if (tagName === 'hr') {
            blocks.push({ type: 'divider' });
            continue;
        }

        if (tagName === 'img') {
            const src = extractAttr(fullTag, 'src');
            if (src) {
                blocks.push({
                    type: 'image',
                    src,
                    alt: extractAttr(fullTag, 'alt') || 'Embedded Image'
                });
            }
            continue;
        }

        if (/^h[1-6]$/.test(tagName)) {
            const inner = fullTag.replace(/^<h[1-6]\b[^>]*>/i, '').replace(/<\/h[1-6]>$/i, '');
            const text = stripTags(inner);
            if (text) {
                blocks.push({
                    type: 'heading',
                    level: Math.min(3, parseInt(tagName[1], 10)),
                    align: parseAlignment(fullTag),
                    runs: extractInlineRuns(inner)
                });
            }
            continue;
        }

        if (tagName === 'table') {
            const rows = [];
            const rowMatches = fullTag.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
            for (const rowHtml of rowMatches) {
                const cellMatches = rowHtml.match(/<(th|td)\b[^>]*>[\s\S]*?<\/\1>/gi) || [];
                const cells = cellMatches.map(cellHtml => {
                    const isHeader = /^<th\b/i.test(cellHtml);
                    const inner = cellHtml.replace(/^<(th|td)\b[^>]*>/i, '').replace(/<\/(th|td)>$/i, '');
                    return {
                        text: stripTags(inner),
                        isHeader,
                        runs: extractInlineRuns(inner)
                    };
                });
                if (cells.length > 0) rows.push(cells);
            }
            if (rows.length > 0) {
                blocks.push({ type: 'table', rows });
            }
            continue;
        }

        if (tagName === 'ul' || tagName === 'ol') {
            const items = [];
            const liMatches = fullTag.match(/<li\b[^>]*>[\s\S]*?<\/li>/gi) || [];
            for (const liHtml of liMatches) {
                const inner = liHtml.replace(/^<li\b[^>]*>/i, '').replace(/<\/li>$/i, '');
                const runs = extractInlineRuns(inner);
                if (runs.some(r => r.text.trim())) items.push(runs);
            }
            if (items.length > 0) {
                blocks.push({ type: 'list', ordered: tagName === 'ol', items });
            }
            continue;
        }

        // Explicit page break detection
        if (/doc-page-break|data-page-break|page-break-before/i.test(fullTag)) {
            blocks.push({ type: 'pageBreak' });
            continue;
        }

        // p, div, blockquote, pre
        const inner = fullTag.replace(new RegExp(`^<${tagName}\\b[^>]*>`, 'i'), '').replace(new RegExp(`<\\/${tagName}>$`, 'i'), '');

        // Check if div wraps nested headings/tables/images/lists directly
        if (tagName === 'div' && /<(h[1-6]|table|ul|ol|p|img)\b/i.test(inner)) {
            blocks.push(...parseHtmlToBlocks(inner));
            continue;
        }

        const align = parseAlignment(fullTag);
        const imgs = inner.match(/<img\b[^>]*>/gi) || [];
        for (const imgTag of imgs) {
            const src = extractAttr(imgTag, 'src');
            if (src) {
                blocks.push({
                    type: 'image',
                    src,
                    alt: extractAttr(imgTag, 'alt') || 'Image',
                    align
                });
            }
        }

        const innerNoImgs = inner.replace(/<img\b[^>]*>/gi, '').trim();
        const runs = extractInlineRuns(innerNoImgs);
        if (runs.some(r => r.text.trim())) {
            blocks.push({
                type: tagName === 'blockquote' ? 'quote' : 'paragraph',
                align,
                runs
            });
        }
    }

    if (lastIndex < normalized.length) {
        const tailText = stripTags(normalized.slice(lastIndex));
        if (tailText) {
            blocks.push({
                type: 'paragraph',
                runs: [{ text: tailText, bold: false, italic: false, underline: false }]
            });
        }
    }

    return blocks;
}

/**
 * Converts HTML into clean Markdown preserving headings, bold/italic, lists, and tables.
 */
function htmlToMarkdown(title, htmlInput) {
    const blocks = parseHtmlToBlocks(htmlInput);
    const out = [];
    if (title) out.push(`# ${title}\n`);

    const runsToMd = (runs = []) =>
        runs
            .map(r => {
                let txt = r.text || '';
                if (!txt.trim()) return txt;
                if (r.code) txt = `\`${txt}\``;
                if (r.bold && r.italic) txt = `***${txt}***`;
                else if (r.bold) txt = `**${txt}**`;
                else if (r.italic) txt = `*${txt}*`;
                return txt;
            })
            .join('');

    for (const block of blocks) {
        if (block.type === 'heading') {
            const hashes = '#'.repeat(Math.min(3, block.level || 1));
            out.push(`${hashes} ${stripTags(block.runs.map(r => r.text).join(''))}\n`);
        } else if (block.type === 'divider') {
            out.push('---\n');
        } else if (block.type === 'list') {
            block.items.forEach((runs, idx) => {
                const prefix = block.ordered ? `${idx + 1}.` : '-';
                out.push(`${prefix} ${runsToMd(runs)}`);
            });
            out.push('');
        } else if (block.type === 'table') {
            const rows = block.rows || [];
            if (rows.length > 0) {
                const colCount = Math.max(...rows.map(r => r.length));
                rows.forEach((row, rIdx) => {
                    const cells = Array.from({ length: colCount }, (_, i) => (row[i]?.text || '').replace(/\|/g, '\\|').replace(/\n/g, ' '));
                    out.push(`| ${cells.join(' | ')} |`);
                    if (rIdx === 0) {
                        out.push(`| ${cells.map(() => '---').join(' | ')} |`);
                    }
                });
                out.push('');
            }
        } else if (block.type === 'quote') {
            out.push(`> ${runsToMd(block.runs)}\n`);
        } else if (block.type === 'paragraph') {
            out.push(`${runsToMd(block.runs)}\n`);
        }
    }

    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

function decodeBase64DataUrl(src) {
    if (!src || !src.startsWith('data:image/')) return null;
    const match = /^data:image\/(png|jpe?g|webp);base64,(.+)$/i.exec(src);
    if (!match) return null;
    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    return {
        ext: ext === 'webp' ? 'png' : ext,
        buffer: Buffer.from(match[2], 'base64')
    };
}

function resolveWordTokenChildren(tokenText, ctx = {}) {
    const str = String(tokenText || '');
    if (!str.trim()) return [];
    const now = new Date();
    const parts = str.split(/(&\[(?:Page|Pages|Date|Time|Title|School|Author)\])/gi).filter(Boolean);
    return parts.map((part) => {
        const lower = part.toLowerCase();
        if (lower === '&[page]') {
            return new docx.TextRun({ children: [docx.PageNumber.CURRENT], size: 18, color: '64748B', font: 'Calibri' });
        }
        if (lower === '&[pages]') {
            return new docx.TextRun({ children: [docx.PageNumber.TOTAL_PAGES], size: 18, color: '64748B', font: 'Calibri' });
        }
        const locFmt = formatLocalizedDateTime(now, { locale: ctx.locale, timezone: ctx.timezone });
        let resolved = part;
        if (lower === '&[date]') resolved = locFmt.date || now.toLocaleDateString();
        else if (lower === '&[time]') resolved = locFmt.time || now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        else if (lower === '&[title]') resolved = ctx.title || '';
        else if (lower === '&[school]') resolved = ctx.schoolName || 'School';
        else if (lower === '&[author]') resolved = ctx.authorName || '';
        return new docx.TextRun({ text: resolved, size: 18, color: '64748B', font: 'Calibri' });
    });
}

function buildZoneHeaderFooterParagraph(zone = {}, ctx = {}) {
    const left = resolveWordTokenChildren(zone.left || '', ctx);
    const center = resolveWordTokenChildren(zone.center || '', ctx);
    const right = resolveWordTokenChildren(zone.right || '', ctx);
    if (left.length === 0 && center.length === 0 && right.length === 0) return null;

    const runs = [...left];
    if (center.length > 0) {
        runs.push(new docx.TextRun({ children: ['\t'] }));
        runs.push(...center);
    } else if (right.length > 0) {
        runs.push(new docx.TextRun({ children: ['\t'] }));
    }
    if (right.length > 0) {
        runs.push(new docx.TextRun({ children: ['\t'] }));
        runs.push(...right);
    }

    return new docx.Paragraph({
        tabStops: [
            { type: docx.TabStopType.CENTER, position: 4680 },
            { type: docx.TabStopType.RIGHT, position: 9360 }
        ],
        children: runs
    });
}

/**
 * Generates a formatted Word (.docx) buffer preserving headings, tables, lists,
 * inline styles, alignments, page breaks, multi-zone headers/footers, orientation,
 * margins, and aspect-preserved embedded PNG/JPG signatures/images.
 */
async function buildDocxBuffer(title, content = {}) {
    const htmlSource = content.html || (content.plainText ? `<p>${String(content.plainText).replace(/\n/g, '</p><p>')}</p>` : '');
    const blocks = parseHtmlToBlocks(htmlSource);
    const children = [];

    const mapAlign = (align) => {
        if (align === 'center') return docx.AlignmentType.CENTER;
        if (align === 'right') return docx.AlignmentType.RIGHT;
        if (align === 'justify') return docx.AlignmentType.JUSTIFIED;
        return docx.AlignmentType.LEFT;
    };

    const toDocxRuns = (runs = [], defaultSize = 22, defaultBold = false, color = '1E293B') =>
        runs.map(r => new docx.TextRun({
            text: r.text || '',
            bold: defaultBold || Boolean(r.bold),
            italics: Boolean(r.italic),
            underline: r.underline ? {} : undefined,
            strike: Boolean(r.strike),
            subScript: Boolean(r.sub),
            superScript: Boolean(r.sup),
            size: r.fontSizePt ? Math.round(r.fontSizePt * 2) : defaultSize,
            color: r.color || color,
            shading: r.highlight ? { type: docx.ShadingType.CLEAR, fill: r.highlight } : undefined,
            font: r.code ? 'Courier New' : (r.fontFamily || 'Calibri')
        }));

    for (const block of blocks) {
        if (block.type === 'pageBreak') {
            children.push(new docx.Paragraph({ children: [new docx.PageBreak()] }));
        } else if (block.type === 'heading') {
            const level = block.level || 1;
            const headingLevel = level === 1 ? docx.HeadingLevel.HEADING_1 : level === 2 ? docx.HeadingLevel.HEADING_2 : docx.HeadingLevel.HEADING_3;
            const size = level === 1 ? 34 : level === 2 ? 28 : 24;
            children.push(new docx.Paragraph({
                heading: headingLevel,
                alignment: mapAlign(block.align),
                children: toDocxRuns(block.runs, size, true, '0F172A'),
                spacing: { before: 160, after: 100 }
            }));
        } else if (block.type === 'divider') {
            children.push(new docx.Paragraph({
                border: { bottom: { color: 'CBD5E1', space: 1, style: docx.BorderStyle.SINGLE, size: 6 } },
                spacing: { before: 80, after: 120 },
                children: []
            }));
        } else if (block.type === 'list') {
            block.items.forEach((runs, idx) => {
                const bulletPrefix = block.ordered ? `${idx + 1}. ` : '• ';
                children.push(new docx.Paragraph({
                    children: [
                        new docx.TextRun({ text: bulletPrefix, bold: true, size: 22, color: '334155', font: 'Calibri' }),
                        ...toDocxRuns(runs, 22, false, '334155')
                    ],
                    indent: { left: 360 },
                    spacing: { after: 60 }
                }));
            });
        } else if (block.type === 'table') {
            const colCount = Math.max(...block.rows.map(r => r.length));
            const tableRows = block.rows.map((row, rIdx) => {
                const cells = Array.from({ length: colCount }, (_, cIdx) => {
                    const cell = row[cIdx] || { text: '', isHeader: rIdx === 0, runs: [{ text: '' }] };
                    const isHdr = cell.isHeader || rIdx === 0;
                    return new docx.TableCell({
                        shading: isHdr ? { fill: 'F1F5F9' } : undefined,
                        margins: { top: 80, bottom: 80, left: 120, right: 120 },
                        children: [
                            new docx.Paragraph({
                                children: toDocxRuns(
                                    cell.runs && cell.runs.length ? cell.runs : [{ text: cell.text || '' }],
                                    20,
                                    isHdr,
                                    isHdr ? '0F172A' : '334155'
                                )
                            })
                        ]
                    });
                });
                return new docx.TableRow({ children: cells });
            });
            children.push(new docx.Table({
                width: { size: 100, type: docx.WidthType.PERCENTAGE },
                rows: tableRows
            }));
            children.push(new docx.Paragraph({ children: [], spacing: { after: 100 } }));
        } else if (block.type === 'image') {
            const decoded = decodeBase64DataUrl(block.src);
            if (decoded && (decoded.ext === 'png' || decoded.ext === 'jpg')) {
                try {
                    const rawDims = getImageDimensions(decoded.buffer, decoded.ext);
                    const scale = Math.min(1, 460 / rawDims.width, 320 / rawDims.height);
                    const drawW = Math.max(40, Math.round(rawDims.width * scale));
                    const drawH = Math.max(30, Math.round(rawDims.height * scale));
                    children.push(new docx.Paragraph({
                        alignment: mapAlign(block.align),
                        children: [
                            new docx.ImageRun({
                                data: decoded.buffer,
                                transformation: { width: drawW, height: drawH },
                                type: decoded.ext === 'jpg' ? 'jpg' : 'png'
                            })
                        ],
                        spacing: { before: 80, after: 100 }
                    }));
                } catch {
                    children.push(new docx.Paragraph({
                        children: [new docx.TextRun({ text: `[Image: ${block.alt}]`, italics: true, size: 20, color: '64748B' })]
                    }));
                }
            }
        } else if (block.type === 'quote' || block.type === 'paragraph') {
            children.push(new docx.Paragraph({
                alignment: mapAlign(block.align),
                children: toDocxRuns(block.runs, 22, false, '334155'),
                indent: block.type === 'quote' ? { left: 420 } : undefined,
                spacing: { after: 120, line: Math.round((Number(content.lineSpacing) || 1.15) * 240) }
            }));
        }
    }

    if (children.length === 0) {
        children.push(new docx.Paragraph({
            children: [new docx.TextRun({ text: title || 'Untitled Document', bold: true, size: 32 })]
        }));
    }

    const marginPreset = content.margins === 'narrow' ? 720 : content.margins === 'wide' ? 1800 : 1152;
    const hf = content.headerFooter?.word || content.headerFooter || {};
    const ctx = {
        title: title || '',
        schoolName: content.schoolName || '',
        authorName: content.authorName || '',
        locale: content.locale || 'en-IN',
        timezone: content.timezone || 'Asia/Kolkata'
    };
    const defaultHdrP = buildZoneHeaderFooterParagraph(
        hf.header || (content.headerText ? { center: content.headerText } : {}),
        ctx
    );
    const defaultFtrP = buildZoneHeaderFooterParagraph(
        hf.footer || (content.footerText ? { center: content.footerText } : {}),
        ctx
    );
    const firstHdrP = hf.differentFirstPage ? buildZoneHeaderFooterParagraph(hf.firstHeader || {}, ctx) : null;
    const firstFtrP = hf.differentFirstPage ? buildZoneHeaderFooterParagraph(hf.firstFooter || {}, ctx) : null;
    const evenHdrP = hf.differentOddEven ? buildZoneHeaderFooterParagraph(hf.evenHeader || {}, ctx) : null;
    const evenFtrP = hf.differentOddEven ? buildZoneHeaderFooterParagraph(hf.evenFooter || {}, ctx) : null;

    const headersObj = {};
    if (defaultHdrP) headersObj.default = new docx.Header({ children: [defaultHdrP] });
    if (firstHdrP) headersObj.first = new docx.Header({ children: [firstHdrP] });
    if (evenHdrP) headersObj.even = new docx.Header({ children: [evenHdrP] });

    const footersObj = {};
    if (defaultFtrP) footersObj.default = new docx.Footer({ children: [defaultFtrP] });
    if (firstFtrP) footersObj.first = new docx.Footer({ children: [firstFtrP] });
    if (evenFtrP) footersObj.even = new docx.Footer({ children: [evenFtrP] });

    const isLetter = String(content.paperSize || '').toLowerCase() === 'letter';
    const pageWTwips = isLetter ? 12240 : 11906; // Letter 8.5in vs A4 210mm
    const pageHTwips = isLetter ? 15840 : 16838; // Letter 11in vs A4 297mm
    const isLandscape = content.orientation === 'landscape';

    const doc = new docx.Document({
        evenAndOddHeaderAndFooters: Boolean(hf.differentOddEven),
        sections: [{
            properties: {
                titlePage: Boolean(hf.differentFirstPage),
                page: {
                    margin: { top: marginPreset, bottom: marginPreset, left: marginPreset, right: marginPreset },
                    size: {
                        width: isLandscape ? pageHTwips : pageWTwips,
                        height: isLandscape ? pageWTwips : pageHTwips,
                        orientation: isLandscape ? docx.PageOrientation.LANDSCAPE : docx.PageOrientation.PORTRAIT
                    }
                }
            },
            headers: Object.keys(headersObj).length > 0 ? headersObj : undefined,
            footers: Object.keys(footersObj).length > 0 ? footersObj : undefined,
            children
        }]
    });

    return docx.Packer.toBuffer(doc);
}

module.exports = {
    decodeHtmlEntities,
    stripTags,
    parseHtmlToBlocks,
    htmlToMarkdown,
    decodeBase64DataUrl,
    buildDocxBuffer
};
