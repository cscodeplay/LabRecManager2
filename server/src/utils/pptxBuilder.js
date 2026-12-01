const JSZip = require('jszip');
const { formatLocalizedDateTime } = require('./pdfFonts');

const SLIDE_W = 12192000; // 16:9 widescreen (13.333 in)
const SLIDE_H = 6858000;  // 7.5 in

function escapeXml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function normalizeHex(color, fallback = '0F172A') {
    if (!color || typeof color !== 'string') return fallback;
    const hexMatch = color.match(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/);
    if (!hexMatch) return fallback;
    let hex = hexMatch[1].toUpperCase();
    if (hex.length === 3) {
        hex = hex.split('').map(c => c + c).join('');
    }
    return hex;
}

const SHAPE_PRST_MAP = {
    rect: 'rect',
    rectangle: 'rect',
    rounded: 'roundRect',
    rounded_rect: 'roundRect',
    circle: 'ellipse',
    triangle: 'triangle',
    arrow: 'rightArrow',
    star: 'star5',
    line: 'line',
    callout: 'wedgeRoundRectCallout'
};

function makeParagraphsXml(text, fontSizePt = 18, hexColor = 'E2E8F0', bold = false, italic = false, align = 'l') {
    const lines = String(text || '').split(/\r?\n/);
    const algnAttr = align === 'center' ? 'ctr' : align === 'right' ? 'r' : 'l';
    return lines
        .map(
            line => `<a:p><a:pPr algn="${algnAttr}"/><a:r><a:rPr lang="en-US" sz="${Math.round(fontSizePt * 100)}"${bold ? ' b="1"' : ''}${italic ? ' i="1"' : ''} dirty="0"><a:solidFill><a:srgbClr val="${hexColor}"/></a:solidFill></a:rPr><a:t>${escapeXml(line)}</a:t></a:r></a:p>`
        )
        .join('');
}

function makeTextBoxXml(id, x, y, w, h, text, opts = {}) {
    const {
        fontSizePt = 18,
        hexColor = 'E2E8F0',
        bold = false,
        italic = false,
        align = 'l',
        fillHex = null,
        borderHex = null,
        prst = 'rect'
    } = opts;
    const fillXml = prst === 'line'
        ? '<a:noFill/>'
        : fillHex
            ? `<a:solidFill><a:srgbClr val="${fillHex}"/></a:solidFill>`
            : '<a:noFill/>';
    const lnXml = borderHex
        ? `<a:ln w="${prst === 'line' ? 38100 : 19050}"><a:solidFill><a:srgbClr val="${borderHex}"/></a:solidFill></a:ln>`
        : '<a:ln><a:noFill/></a:ln>';

    return `<p:sp>
  <p:nvSpPr><p:cNvPr id="${id}" name="Shape ${id}"/><p:cNvSpPr txBox="${prst === 'rect' ? '1' : '0'}"/><p:nvPr/></p:nvSpPr>
  <p:spPr>
    <a:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(w)}" cy="${Math.round(h)}"/></a:xfrm>
    <a:prstGeom prst="${prst}"><a:avLst/></a:prstGeom>
    ${fillXml}
    ${lnXml}
  </p:spPr>
  <p:txBody>
    <a:bodyPr wrap="square" lIns="91440" tIns="45720" rIns="91440" bIns="45720"/>
    <a:lstStyle/>
    ${makeParagraphsXml(text, fontSizePt, hexColor, bold, italic, align)}
  </p:txBody>
</p:sp>`;
}

function makeTableXml(id, x, y, w, h, rows = [], textHex = '1E293B') {
    if (!Array.isArray(rows) || rows.length === 0) return '';
    const colCount = Math.max(...rows.map(r => (Array.isArray(r) ? r.length : 0)), 1);
    const colW = Math.max(400000, Math.round(w / colCount));
    const rowH = Math.max(300000, Math.round(h / rows.length));

    const gridCols = Array.from({ length: colCount }, () => `<a:gridCol w="${colW}"/>`).join('');
    const rowsXml = rows
        .map((row, rIdx) => {
            const cellsXml = Array.from({ length: colCount }, (_, cIdx) => {
                const cellVal = row[cIdx] ?? '';
                const isHdr = rIdx === 0;
                const fill = isHdr ? '1E293B' : rIdx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
                const txtClr = isHdr ? 'FFFFFF' : normalizeHex(textHex, '1E293B');
                return `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${makeParagraphsXml(String(cellVal), isHdr ? 13 : 12, txtClr, isHdr)}</a:txBody><a:tcPr><a:solidFill><a:srgbClr val="${fill}"/></a:solidFill></a:tcPr></a:tc>`;
            }).join('');
            return `<a:tr h="${rowH}">${cellsXml}</a:tr>`;
        })
        .join('');

    return `<p:graphicFrame>
  <p:nvGraphicFramePr><p:cNvPr id="${id}" name="Table ${id}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>
  <p:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(w)}" cy="${Math.round(h)}"/></p:xfrm>
  <a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>${gridCols}</a:tblGrid>${rowsXml}</a:tbl></a:graphicData></a:graphic>
</p:graphicFrame>`;
}

function makePictureXml(id, rId, x, y, w, h, name = 'Image') {
    return `<p:pic>
  <p:nvPicPr><p:cNvPr id="${id}" name="${escapeXml(name)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>
  <p:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
  <p:spPr><a:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(w)}" cy="${Math.round(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
</p:pic>`;
}

/**
 * Generates an authentic widescreen (16:9) or standard (4:3) OOXML .pptx ZIP buffer from canonical LabSlides JSON.
 */
async function buildPptxBuffer(title, slides = [], options = {}) {
    const zip = new JSZip();
    const sldW = options.aspectRatio === '4:3' ? 9144000 : SLIDE_W;
    const sldH = SLIDE_H;
    const safeSlides = Array.isArray(slides) && slides.length > 0
        ? slides
        : [{ title: title || 'Presentation', subtitle: 'Created in LabSlides', elements: [] }];

    const slideHf = options.headerFooter?.slides || {};

    const mediaFiles = [];
    const mediaExts = new Set();
    let mediaCounter = 1;

    // Minimal valid OOXML Theme, Master & Layout
    zip.file('[Content_Types].xml', '');
    zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`);

    zip.file('ppt/theme/theme1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="LabSlides Theme">
  <a:themeElements>
    <a:clrScheme name="Office">
      <a:dk1><a:srgbClr val="0F172A"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="1E293B"/></a:dk2><a:lt2><a:srgbClr val="F1F5F9"/></a:lt2>
      <a:accent1><a:srgbClr val="4F46E5"/></a:accent1><a:accent2><a:srgbClr val="0EA5E9"/></a:accent2>
      <a:accent3><a:srgbClr val="10B981"/></a:accent3><a:accent4><a:srgbClr val="F59E0B"/></a:accent4>
      <a:accent5><a:srgbClr val="EC4899"/></a:accent5><a:accent6><a:srgbClr val="8B5CF6"/></a:accent6>
      <a:hlink><a:srgbClr val="3B82F6"/></a:hlink><a:folHlink><a:srgbClr val="6366F1"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="Office">
      <a:majorFont><a:latin typeface="Calibri"/></a:majorFont>
      <a:minorFont><a:latin typeface="Calibri"/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="Office"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:noFill/></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme>
  </a:themeElements>
</a:theme>`);

    zip.file('ppt/slideMasters/slideMaster1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`);

    zip.file('ppt/slideMasters/_rels/slideMaster1.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`);

    zip.file('ppt/slideLayouts/slideLayout1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">
  <p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
</p:sldLayout>`);

    zip.file('ppt/slideLayouts/_rels/slideLayout1.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`);

    const contentTypeOverrides = [
        '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>',
        '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>',
        '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>',
        '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>'
    ];

    const presRels = [
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>'
    ];
    const sldIdLst = [];

    safeSlides.forEach((slide, sIdx) => {
        const sNum = sIdx + 1;
        const relId = `rId${sNum + 1}`;
        presRels.push(`<Relationship Id="${relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${sNum}.xml"/>`);
        sldIdLst.push(`<p:sldId id="${256 + sIdx}" r:id="${relId}"/>`);
        contentTypeOverrides.push(`<Override PartName="/ppt/slides/slide${sNum}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`);

        const bgHex = normalizeHex(slide.bgColor || slide.bg, '0F172A');
        const txtHex = normalizeHex(slide.textColor || slide.text, 'F8FAFC');
        const subHex = bgHex === 'FFFFFF' || bgHex === 'F8FAFC' ? '475569' : '94A3B8';

        const slideRels = [
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>'
        ];
        const shapeXmls = [];
        let spId = 2;

        // Title & Subtitle
        if (slide.title) {
            shapeXmls.push(makeTextBoxXml(spId++, 640000, 420000, sldW - 1280000, 760000, slide.title, {
                fontSizePt: slide.layout === 'title' ? 34 : 26,
                hexColor: txtHex,
                bold: true
            }));
        }
        if (slide.subtitle) {
            shapeXmls.push(makeTextBoxXml(spId++, 640000, 1180000, sldW - 1280000, 460000, slide.subtitle, {
                fontSizePt: 16,
                hexColor: subHex
            }));
        }

        const elements = Array.isArray(slide.elements) ? slide.elements : [];
        let cursorY = 1780000;
        const twoCol = slide.layout === 'two_col';
        let colIdx = 0;

        for (const el of elements) {
            if (!el) continue;
            const hasCoords = typeof el.x === 'number' && typeof el.y === 'number';
            const colWidth = twoCol ? Math.round((sldW - 1600000) / 2) : (sldW - 1280000);
            const elX = hasCoords ? (el.x / 100) * sldW : twoCol ? (colIdx % 2 === 0 ? 640000 : 640000 + colWidth + 320000) : 640000;
            const elY = hasCoords ? (el.y / 100) * sldH : cursorY;
            const elW = typeof el.width === 'number' ? (el.width / 100) * sldW : colWidth;
            const elH = typeof el.height === 'number' ? (el.height / 100) * sldH : 1100000;

            if ((el.type === 'image' || el.type === 'signature') && typeof el.src === 'string' && el.src.startsWith('data:image/')) {
                const m = /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(el.src);
                if (m) {
                    const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
                    mediaExts.add(ext);
                    const fileName = `image${mediaCounter++}.${ext}`;
                    mediaFiles.push({ path: `ppt/media/${fileName}`, buffer: Buffer.from(m[2], 'base64') });
                    const imgRelId = `rId${slideRels.length + 1}`;
                    slideRels.push(`<Relationship Id="${imgRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${fileName}"/>`);
                    shapeXmls.push(makePictureXml(spId++, imgRelId, elX, elY, Math.min(elW, 4500000), Math.min(elH, 2800000), el.alt || 'Image'));
                }
            } else if (el.type === 'table' && Array.isArray(el.rows)) {
                shapeXmls.push(makeTableXml(spId++, elX, elY, elW, Math.max(elH, 2000000), el.rows, txtHex));
            } else if (el.type === 'chart' && Array.isArray(el.labels)) {
                const chartY = hasCoords ? elY : cursorY;
                const chartH = Math.max(elH, 2200000);
                if (el.title) {
                    shapeXmls.push(makeTextBoxXml(spId++, elX, chartY, elW, 380000, el.title, {
                        fontSizePt: 14,
                        hexColor: 'F59E0B',
                        bold: true
                    }));
                }
                const vals = (el.values || []).map(v => Number(v) || 0);
                const maxVal = Math.max(1, ...vals);
                const count = Math.max(1, el.labels.length);
                const slotW = Math.floor(elW / count);
                const barW = Math.min(820000, Math.max(300000, Math.floor(slotW * 0.55)));
                const barBaseY = chartY + chartH - 360000;
                const maxBarH = Math.max(500000, chartH - 850000);
                el.labels.forEach((lbl, bi) => {
                    const v = vals[bi] || 0;
                    const barH = Math.max(180000, Math.round((v / maxVal) * maxBarH));
                    const barX = elX + bi * slotW + Math.floor((slotW - barW) / 2);
                    const barY = barBaseY - barH;
                    shapeXmls.push(makeTextBoxXml(spId++, barX, barY, barW, barH, `${v}`, {
                        fontSizePt: 11,
                        hexColor: 'FFFFFF',
                        bold: true,
                        align: 'center',
                        fillHex: 'F59E0B',
                        borderHex: 'D97706',
                        prst: 'roundRect'
                    }));
                    shapeXmls.push(makeTextBoxXml(spId++, barX - 60000, barBaseY + 30000, barW + 120000, 300000, String(lbl), {
                        fontSizePt: 11,
                        hexColor: txtHex,
                        align: 'center'
                    }));
                });
                if (!hasCoords) cursorY += 1500000;
            } else if (el.type === 'shape') {
                const prst = SHAPE_PRST_MAP[el.shape] || 'roundRect';
                const fillHex = normalizeHex(el.color, '3B82F6');
                shapeXmls.push(makeTextBoxXml(spId++, elX, elY, hasCoords ? elW : 2400000, hasCoords ? elH : 1100000, el.content || el.label || '', {
                    fontSizePt: Number(el.fontSize) || 14,
                    hexColor: 'FFFFFF',
                    bold: el.bold !== false,
                    italic: Boolean(el.italic),
                    align: el.align || 'center',
                    fillHex,
                    borderHex: fillHex,
                    prst
                }));
            } else if (el.type === 'formula' || slide.layout === 'formula') {
                const combined = el.formula ? `${el.header ? `${el.header}\n` : ''}${el.formula}\n${el.content || ''}`.trim() : (el.content || '');
                shapeXmls.push(makeTextBoxXml(spId++, elX, elY, elW, Math.max(elH, 1300000), combined, {
                    fontSizePt: 17,
                    hexColor: '38BDF8',
                    bold: true,
                    align: 'center',
                    fillHex: '1E293B',
                    borderHex: '38BDF8'
                }));
            } else {
                const textVal = el.header ? `${el.header}\n${el.content || ''}` : (el.content || '');
                if (textVal.trim()) {
                    shapeXmls.push(makeTextBoxXml(spId++, elX, elY, elW, elH, textVal, {
                        fontSizePt: 16,
                        hexColor: txtHex,
                        bold: Boolean(el.header && !el.content)
                    }));
                }
            }

            if (!hasCoords && el.type !== 'chart') {
                if (twoCol) {
                    if (colIdx % 2 === 1) cursorY += 1500000;
                    colIdx++;
                } else {
                    cursorY += 860000;
                }
            }
        }

        // Slide Footer / Date / Slide Number band (honoring HeaderFooter Slides tab)
        const skipTitleFooter = slideHf.hideOnTitleSlide && (slide.layout === 'title' || sIdx === 0) && sIdx === 0;
        if (!skipTitleFooter) {
            const parts = [];
            if (slideHf.showDateTime) {
                const autoDate = formatLocalizedDateTime(new Date(), options).date || new Date().toLocaleDateString();
                parts.push(slideHf.dateMode === 'fixed' ? (slideHf.fixedDateText || autoDate) : autoDate);
            }
            if (slideHf.showFooter !== false && slideHf.footerText) {
                parts.push(slideHf.footerText);
            }
            if (parts.length > 0) {
                shapeXmls.push(makeTextBoxXml(spId++, 640000, sldH - 420000, Math.round(sldW * 0.65), 280000, parts.join(' • '), {
                    fontSizePt: 10,
                    hexColor: subHex,
                    align: 'l'
                }));
            }
            if (slideHf.showSlideNumber !== false) {
                shapeXmls.push(makeTextBoxXml(spId++, sldW - 1800000, sldH - 420000, 1160000, 280000, `${sNum} / ${safeSlides.length}`, {
                    fontSizePt: 10,
                    hexColor: subHex,
                    align: 'right'
                }));
            }
        }

        // Background XML (gradient support if slide.bgGradient contains 2+ hex stops)
        const gradColors = typeof slide.bgGradient === 'string'
            ? (slide.bgGradient.match(/#[0-9a-fA-F]{6}/g) || [])
            : [];
        const bgXml = gradColors.length >= 2
            ? `<p:bg><p:bgPr><a:gradFill><a:gsLst><a:gs pos="0"><a:srgbClr val="${normalizeHex(gradColors[0], bgHex)}"/></a:gs><a:gs pos="100000"><a:srgbClr val="${normalizeHex(gradColors[1], bgHex)}"/></a:gs></a:gsLst><a:lin ang="8100000" scaled="1"/></a:gradFill><a:effectLst/></p:bgPr></p:bg>`
            : `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bgHex}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>`;

        // Speaker notes
        if (slide.notes && String(slide.notes).trim()) {
            const noteRelId = `rId${slideRels.length + 1}`;
            slideRels.push(`<Relationship Id="${noteRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide${sNum}.xml"/>`);
            contentTypeOverrides.push(`<Override PartName="/ppt/notesSlides/notesSlide${sNum}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`);
            zip.file(`ppt/notesSlides/notesSlide${sNum}.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
    ${makeTextBoxXml(2, 600000, 600000, 7200000, 5000000, slide.notes, { fontSizePt: 14, hexColor: '0F172A' })}
  </p:spTree></p:cSld>
</p:notes>`);
        }

        zip.file(`ppt/slides/_rels/slide${sNum}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${slideRels.join('')}</Relationships>`);

        zip.file(`ppt/slides/slide${sNum}.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    ${bgXml}
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      ${shapeXmls.join('\n')}
    </p:spTree>
  </p:cSld>
</p:sld>`);
    });

    for (const m of mediaFiles) {
        zip.file(m.path, m.buffer);
    }

    const mediaDefaults = Array.from(mediaExts).map(ext =>
        `<Default Extension="${ext}" ContentType="image/${ext === 'jpg' ? 'jpeg' : ext}"/>`
    ).join('');

    zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${mediaDefaults}
  ${contentTypeOverrides.join('\n  ')}
</Types>`);

    zip.file('ppt/_rels/presentation.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${presRels.join('')}</Relationships>`);

    zip.file('ppt/presentation.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst>${sldIdLst.join('')}</p:sldIdLst>
  <p:sldSz cx="${sldW}" cy="${sldH}"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`);

    return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

function unescapeXml(str) {
    return String(str || '')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, '&');
}

function extractTextFromNodeXml(xmlChunk) {
    const paragraphs = xmlChunk.match(/<a:p\b[\s\S]*?<\/a:p>/gi) || [];
    const lines = paragraphs
        .map(p => {
            const runs = p.match(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi) || [];
            return runs.map(r => unescapeXml(r.replace(/^<a:t\b[^>]*>/i, '').replace(/<\/a:t>$/i, ''))).join('');
        })
        .filter(l => l.trim().length > 0);
    return lines.join('\n');
}

/**
 * Parses an authentic .pptx OOXML ZIP binary into canonical LabSlides JSON.
 */
async function parsePptxBuffer(buffer) {
    const zip = await JSZip.loadAsync(buffer);
    const slideEntries = Object.keys(zip.files)
        .filter(name => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
        .sort((a, b) => {
            const na = parseInt(/slide(\d+)\.xml/i.exec(a)?.[1] || '0', 10);
            const nb = parseInt(/slide(\d+)\.xml/i.exec(b)?.[1] || '0', 10);
            return na - nb;
        });

    const slides = [];
    for (let i = 0; i < slideEntries.length; i++) {
        const entry = slideEntries[i];
        const xml = await zip.files[entry].async('string');
        const numMatch = /slide(\d+)\.xml/i.exec(entry);
        const sNum = numMatch ? numMatch[1] : String(i + 1);

        // Background color if specified
        const bgMatch = /<p:bg>[\s\S]*?<a:srgbClr\s+val="([0-9A-Fa-f]{6})"/i.exec(xml);
        const bgColor = bgMatch ? `#${bgMatch[1]}` : '#0f172a';
        const isLightBg = bgColor.toLowerCase() === '#ffffff' || bgColor.toLowerCase() === '#f8fafc';
        const textColor = isLightBg ? '#0f172a' : '#f8fafc';

        // Extract shapes (<p:sp>)
        const spMatches = xml.match(/<p:sp\b[\s\S]*?<\/p:sp>/gi) || [];
        const elements = [];
        let title = '';
        let subtitle = '';

        for (const sp of spMatches) {
            const phMatch = /<p:ph[^>]*type="([^"]+)"/i.exec(sp);
            const phType = phMatch ? phMatch[1].toLowerCase() : '';
            const txt = extractTextFromNodeXml(sp);
            if (!txt) continue;

            if (!title && (phType === 'title' || phType === 'ctrtitle')) {
                title = txt;
                continue;
            }
            if (!subtitle && phType === 'subtitle') {
                subtitle = txt;
                continue;
            }
            if (!title) {
                title = txt.split('\n')[0];
                const rest = txt.split('\n').slice(1).join('\n').trim();
                if (rest) {
                    elements.push({ id: `el_${Date.now()}_${elements.length}`, type: 'text', content: rest });
                }
                continue;
            }
            elements.push({ id: `el_${Date.now()}_${elements.length}`, type: 'text', content: txt });
        }

        // Extract tables (<a:tbl>)
        const tblMatches = xml.match(/<a:tbl\b[\s\S]*?<\/a:tbl>/gi) || [];
        for (const tbl of tblMatches) {
            const trMatches = tbl.match(/<a:tr\b[\s\S]*?<\/a:tr>/gi) || [];
            const rows = trMatches
                .map(tr => (tr.match(/<a:tc\b[\s\S]*?<\/a:tc>/gi) || []).map(tc => extractTextFromNodeXml(tc)))
                .filter(r => r.length > 0);
            if (rows.length > 0) {
                elements.push({ id: `tbl_${Date.now()}_${elements.length}`, type: 'table', rows });
            }
        }

        // Speaker notes
        let notes = '';
        const noteFile = zip.files[`ppt/notesSlides/notesSlide${sNum}.xml`];
        if (noteFile) {
            const noteXml = await noteFile.async('string');
            notes = extractTextFromNodeXml(noteXml);
        }

        slides.push({
            id: `slide_${i + 1}`,
            title: title || `Slide ${i + 1}`,
            subtitle: subtitle || '',
            layout: elements.length > 0 ? 'bullets' : 'title',
            bgColor,
            textColor,
            notes,
            elements
        });
    }

    return {
        slides: slides.length > 0 ? slides : [{
            id: 'slide_1',
            title: 'Imported Presentation',
            subtitle: 'Parsed from PowerPoint (.pptx)',
            layout: 'title',
            bgColor: '#0f172a',
            textColor: '#f8fafc',
            elements: []
        }]
    };
}

module.exports = {
    buildPptxBuffer,
    parsePptxBuffer
};
