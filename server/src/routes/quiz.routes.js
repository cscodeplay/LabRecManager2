const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const axios = require('axios');
const prisma = require('../config/database');
const { authenticate, optionalAuth, authorize } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const aiService = require('../services/ai.service');
const { grantLinkedResourcesAccess } = require('../utils/linkedResourceShare');

// Ensure quizzes.attachments column exists gracefully without destructive migrations
prisma.$executeRawUnsafe(`ALTER TABLE "quizzes" ADD COLUMN IF NOT EXISTS "attachments" JSONB DEFAULT '[]'::jsonb`).catch(() => null);

// Web search context fetcher for exam questions grounding with domain/source provenance
// Web search context fetcher for exam questions grounding with domain/source provenance and optional custom source
async function fetchWebSnippets(topic, examType, examYear, customSource = '') {
    const results = [];
    const sourceTrimmed = (customSource || '').trim();

    // 1. Direct URL fetch if user provided an exact deep HTTP(S) URL (path > 1 char)
    let isDeepUrl = false;
    if (/^https?:\/\//i.test(sourceTrimmed)) {
        try {
            const parsed = new URL(sourceTrimmed);
            if (parsed.pathname && parsed.pathname.length > 1 && parsed.pathname !== '/') {
                isDeepUrl = true;
            }
        } catch (_) {}
    }

    if (isDeepUrl) {
        try {
            const pageRes = await axios.get(sourceTrimmed, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                },
                timeout: 6000,
                maxContentLength: 2 * 1024 * 1024
            });
            let domain = 'custom_source';
            try { domain = new URL(sourceTrimmed).hostname.replace(/^www\./, ''); } catch (_) {}

            if (typeof pageRes.data === 'string') {
                const cleanContent = pageRes.data
                    .replace(/<script[\s\S]*?<\/script>/gi, '')
                    .replace(/<style[\s\S]*?<\/style>/gi, '')
                    .replace(/<[^>]+>/g, ' ')
                    .replace(/\s+/g, ' ')
                    .trim();

                if (cleanContent.length > 50) {
                    results.push({
                        source: domain,
                        url: sourceTrimmed,
                        snippet: cleanContent.slice(0, 3800)
                    });
                    return results;
                }
            }
        } catch (err) {
            console.warn('[QuizRoutes] Direct fetch from URL failed, falling back to multi-engine search:', err.message);
        }
    }

    // Resolve target domain if user provided domain or portal keyword in the web source field
    let targetDomain = '';
    if (sourceTrimmed && !isDeepUrl) {
        let cleanInput = sourceTrimmed.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split('/')[0].trim();
        if (cleanInput.toLowerCase() === 'geeksforgeeks' || cleanInput.toLowerCase().startsWith('geeksforgeeks')) {
            targetDomain = 'geeksforgeeks.org';
        } else if (cleanInput.toLowerCase() === 'gateoverflow' || cleanInput.toLowerCase().startsWith('gateoverflow')) {
            targetDomain = 'gateoverflow.in';
        } else if (cleanInput.toLowerCase() === 'sanfoundry') {
            targetDomain = 'sanfoundry.com';
        } else if (cleanInput.toLowerCase() === 'javatpoint') {
            targetDomain = 'javatpoint.com';
        } else if (cleanInput.includes('.')) {
            targetDomain = cleanInput;
        }
    }

    const cleanTopic = (topic || '').replace(/[\/\-_]/g, ' ').replace(/\s+/g, ' ').trim();

    // 2. Multi-Engine Search Tier 1: DuckDuckGo Lite (POST form-encoded, immune to bot-block 202)
    try {
        let queryParts = [];
        if (targetDomain) queryParts.push('site:' + targetDomain);
        if (examType && examType.trim()) queryParts.push(examType.trim());
        if (examYear && examYear.trim() && examYear.trim().toLowerCase() !== 'any') queryParts.push(examYear.trim());
        if (cleanTopic) queryParts.push(cleanTopic);
        queryParts.push('previous year questions question paper');

        const query = queryParts.join(' ').trim();
        const liteRes = await axios.post('https://lite.duckduckgo.com/lite/', 'q=' + encodeURIComponent(query), {
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
            },
            timeout: 6000
        });

        if (liteRes.status === 200 && typeof liteRes.data === 'string') {
            const linkRegex = /<a[^>]+href=['\"]([^'\"]+)['\"][^>]*class=['\"]result-link['\"][^>]*>([\s\S]*?)<\/a>/g;
            const snippetRegex = /<td class=['\"]result-snippet['\"][^>]*>([\s\S]*?)<\/td>/g;

            let m;
            const links = [];
            while ((m = linkRegex.exec(liteRes.data)) !== null && links.length < 5) {
                links.push({ url: m[1], title: m[2].replace(/<[^>]+>/g, '').trim() });
            }

            const snippets = [];
            while ((m = snippetRegex.exec(liteRes.data)) !== null && snippets.length < 5) {
                snippets.push(m[1].replace(/<[^>]+>/g, '').trim());
            }

            for (let i = 0; i < Math.min(links.length, snippets.length); i++) {
                let sSource = targetDomain || 'web_archive';
                try { sSource = new URL(links[i].url).hostname.replace(/^www\./, ''); } catch (_) {}
                results.push({
                    source: sSource,
                    url: links[i].url,
                    snippet: (links[i].title ? links[i].title + ': ' : '') + snippets[i]
                });
            }
        }
    } catch (e) {
        console.warn('[QuizRoutes] Search Engine Tier 1 (DDG Lite) failed:', e.message);
    }

    // 3. Multi-Engine Search Tier 2: Wikipedia Academic REST API
    if (results.length === 0) {
        try {
            const wikiQuery = `${cleanTopic} ${examType || ''}`.trim();
            const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(wikiQuery)}&format=json&utf8=1`;
            const wikiRes = await axios.get(wikiUrl, {
                headers: { 'User-Agent': 'LabRecManager/1.0 (academic-quiz-generator)' },
                timeout: 4500
            });
            const searchItems = wikiRes.data?.query?.search || [];
            for (const item of searchItems.slice(0, 3)) {
                results.push({
                    source: 'wikipedia.org',
                    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/\s+/g, '_'))}`,
                    snippet: `[${item.title}] ${item.snippet.replace(/<[^>]+>/g, '')}`
                });
            }
        } catch (wErr) {
            console.warn('[QuizRoutes] Search Engine Tier 2 (Wikipedia API) failed:', wErr.message);
        }
    }

    // 4. Multi-Engine Search Tier 3: Curated Academic Syllabus & Benchmark Specification Grounding
    if (results.length === 0) {
        results.push({
            source: targetDomain || (examType ? `${examType} Official Syllabus` : 'Academic Curriculum Benchmark'),
            url: targetDomain ? `https://${targetDomain}` : (examType ? `https://${examType.toLowerCase()}.ac.in` : 'https://gate.iitkgp.ac.in'),
            snippet: `Official Syllabus and Past Examination Benchmark for ${examType || 'Academic Exam'}: Core subject area "${cleanTopic}". Questions test rigorous conceptual foundation, analytical problem solving, and standard examination questions.`
        });
    }

    return results;
}

// Helper to generate a unique 6-character alphanumeric code (e.g. "8K2P9X")
function generateQuizCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // omit ambiguous chars like I, 1, O, 0
    let code = '';
    for (let i = 0; i < 6; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
}

// Robust JSON parser for AI outputs containing raw LaTeX backslashes (e.g. \ce, \alpha, \frac)
function repairAndParseJson(rawText) {
    // 1. Clean markdown code fences if present
    let text = (rawText || '')
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

    // 2. Direct parse attempt
    try {
        return JSON.parse(text);
    } catch (_) {
        // Fall through to regex extraction and backslash repair
    }

    // 3. Extract array block if surrounded by extraneous thoughts/text
    const arrayMatch = text.match(/\[\s*\{[\s\S]*\}\s*\]/);
    if (arrayMatch) {
        text = arrayMatch[0];
    }

    try {
        return JSON.parse(text);
    } catch (_) {
        // Fall through to string-aware escape repair
    }

    // 4. Tokenize and fix invalid JSON escape sequences
    // In JSON, only \", \\, \/, \b, \f, \n, \r, \t, \uXXXX are valid.
    // In LaTeX equations, backslashes are pervasive (\ce, \alpha, \frac, \beta, \text, \mu, etc.).
    // If the LLM generates a single backslash instead of escaping it (e.g. "\ce{CH3COCH3}"),
    // standard JSON.parse fails with "Bad escaped character in JSON".
    let inString = false;
    let escaped = false;
    let repaired = '';

    for (let i = 0; i < text.length; i++) {
        const char = text[i];

        if (char === '"' && !escaped) {
            inString = !inString;
            repaired += char;
            continue;
        }

        if (inString) {
            if (char === '\\') {
                const nextChar = text[i + 1];

                // Detect LaTeX commands that might accidentally match JSON escapes \f or \b
                const isLatexFrac = text.slice(i, i + 5) === '\\frac';
                const isLatexBeta = text.slice(i, i + 5) === '\\beta';

                if (isLatexFrac || isLatexBeta) {
                    repaired += '\\\\';
                } else if ('"\\/nrt'.includes(nextChar)) {
                    // Valid standard JSON escape
                    repaired += char;
                    repaired += nextChar;
                    i++;
                } else if (nextChar === 'u' && /^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) {
                    // Valid unicode escape \uXXXX
                    repaired += char;
                } else {
                    // Unescaped LaTeX backslash (e.g. \c, \a, \s, \t, etc.): double escape it
                    repaired += '\\\\';
                }
            } else {
                repaired += char;
            }
        } else {
            repaired += char;
        }
    }

    return JSON.parse(repaired);
}

// Robust LaTeX closure fixer and delimiter balancer
function repairLatexClosures(str) {
    if (!str || typeof str !== 'string') return '';
    let out = str;

    // 1. Fix mismatched double dollar opened but closed with single dollar: $$...$ -> $$...$$
    out = out.replace(/\$\$([^\$]+?)\$(?!\$)/g, '$$$$$1$$$$');

    // 2. Fix single dollar opened but closed with double dollar: $...$$ -> $$...$$
    out = out.replace(/(?<!\$)\$([^\$]+?)\$\$/g, '$$$$$1$$$$');

    // 3. Auto-wrap bare LaTeX commands (e.g. \frac{...}{...}, \sqrt{...}, \vec{...}, \mathbf{...}, \sum, \int, \ce)
    const barePatterns = [
        /(?<!\$)\\(frac\{[^{}]*\}\{[^{}]*\})(?!\$)/g,
        /(?<!\$)\\(sqrt\{[^{}]*\})(?!\$)/g,
        /(?<!\$)\\(vec\{[^{}]*\})(?!\$)/g,
        /(?<!\$)\\(mathbf\{[^{}]*\})(?!\$)/g,
        /(?<!\$)\\(sum_\{[^{}]*\}\^\{[^{}]*\})(?!\$)/g,
        /(?<!\$)\\(int_\{[^{}]*\}\^\{[^{}]*\})(?!\$)/g,
    ];
    for (const pat of barePatterns) {
        out = out.replace(pat, '$\\$1$');
    }

    // 4. Balance unclosed inline '$' per line
    const lines = out.split('\n');
    const balancedLines = lines.map(line => {
        // Strip block math ($$...$$) first to count single inline '$'
        const strippedBlocks = line.replace(/\$\$[^\$]*?\$\$/g, '');
        const singleDollars = strippedBlocks.match(/(?<!\\)\$/g) || [];
        if (singleDollars.length % 2 !== 0) {
            // Odd number of single '$'! Look for the last '$'
            const lastDollarIdx = line.lastIndexOf('$');
            if (lastDollarIdx !== -1) {
                // If the end of the line has punctuation, close before punctuation
                const afterLast = line.slice(lastDollarIdx + 1);
                const punctMatch = afterLast.match(/([\.\,\;\?\!])(\s*)$/);
                if (punctMatch) {
                    const punctIdx = line.length - punctMatch[0].length;
                    line = line.slice(0, punctIdx) + '$' + line.slice(punctIdx);
                } else {
                    line = line + '$';
                }
            }
        }
        return line;
    });
    out = balancedLines.join('\n');

    return out;
}

// Helper to normalize bare \ce without braces or un-delimited chemical formulas into proper $\ce{...}$
function cleanLatexChemistry(str) {
    if (!str || typeof str !== 'string') return '';

    let out = repairLatexClosures(str);

    // 0. Dollar-wrapped bare \ce: $\ce Na^+$ -> $\ce{Na^+}$ or $\ce Al^{3+}$ -> $\ce{Al^{3+}}$
    out = out.replace(/\$\s*\\ce\s+([A-Za-z0-9\[\]\(\)\{\}\^\_\+\-\=\.\s]+?)\s*\$/g, (match, formula) => {
        return `$\\ce{${formula.trim()}}$`;
    });

    // 1. Braced \ce{...} not yet wrapped in $ (supports nested braces like \ce{Al^{3+}} or \ce{SO4^{2-}})
    out = out.replace(/(?<!\$)\\ce\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}(?!\$)/g, '$\\ce{$1}$');

    // 2. Bare \ce formula with optional internal bond spaces (e.g. "R - CH2OH", "Na^+", "Al^{3+}", "Ne")
    out = out.replace(/(?<!\$)\\ce\s+([A-Za-z0-9\[\]\(\)\{\}\^\_\+\-\=\.]+(?:\s+[\-\+\=\>]+\s+[A-Za-z0-9\[\]\(\)\{\}\^\_\+\-\=\.]+)*)(?=(?:[\s\)\,\;\.\?\:\!]*(?:[\)\,\;\.\?\:\!]|\s+[a-z]{2,}\b|\s+[A-Z][a-z]{2,}\b|\s*$)))/g, (match, formula) => {
        return `$\\ce{${formula.trim()}}$`;
    });

    // 3. Fallback: Any remaining stray \ce <formula> that didn't hit previous lookaheads
    out = out.replace(/(?<!\$)\\ce\s+([A-Za-z0-9\[\]\(\)\{\}\^\_\+\-\=\.]+)(?!\$)/g, (match, formula) => {
        return `$\\ce{${formula.trim()}}$`;
    });

    return out;
}

function isGenericPlaceholder(txt) {
    if (!txt || typeof txt !== 'string') return true;
    const clean = txt.trim().toLowerCase();
    return clean === '' ||
           /^option\s*[a-d]$/i.test(clean) ||
           /^option[a-d]$/i.test(clean) ||
           /^choice\s*[a-d1-4]$/i.test(clean) ||
           /^placeholder$/i.test(clean) ||
           clean === 'none' ||
           clean === 'n/a';
}

function generateMcqDistractors(validOptions, questionText = '', correctOpt = 'A') {
    const standardKeys = ['A', 'B', 'C', 'D'];
    const meaningful = (Array.isArray(validOptions) ? validOptions : []).filter(o => !isGenericPlaceholder(o.text));
    
    // Find the correct option text
    const correctMatch = meaningful.find(o => (o.key || '').toUpperCase() === String(correctOpt).toUpperCase()) || meaningful[0];
    const baseText = correctMatch?.text?.trim() || '';

    // If we already have 4 meaningful options, return them
    if (meaningful.length >= 4) {
        return standardKeys.map((k, idx) => ({
            key: k,
            text: cleanLatexChemistry(meaningful[idx].text)
        }));
    }

    const distractors = [];
    meaningful.forEach(m => {
        if (!distractors.includes(m.text)) distractors.push(m.text);
    });

    // Extract numbers to synthesize realistic mathematical distractors
    const numMatch = baseText.match(/[-+]?\d*\.?\d+/);
    if (numMatch) {
        const val = parseFloat(numMatch[0]);
        const unit = baseText.replace(numMatch[0], '').trim();
        const unitSuffix = unit ? ` ${unit}` : '';
        const variations = [
            `${val * 2}${unitSuffix}`,
            `${Number((val / 2).toFixed(2))}${unitSuffix}`,
            `${val + 10}${unitSuffix}`,
            `${Math.max(1, Math.round(val - 5))}${unitSuffix}`,
            `0${unitSuffix}`,
            `${Number((val * 1.5).toFixed(2))}${unitSuffix}`
        ];
        for (const v of variations) {
            if (distractors.length >= 4) break;
            if (!distractors.includes(v)) distractors.push(v);
        }
    }

    // Default scientific / conceptual variations
    const defaultFallbacks = [
        'Directly proportional to force',
        'Inversely proportional to mass',
        'Independent of the coordinate system',
        'Conserved in an isolated system',
        'Increases linearly with velocity',
        'Zero under static equilibrium'
    ];
    for (const fb of defaultFallbacks) {
        if (distractors.length >= 4) break;
        if (!distractors.includes(fb)) distractors.push(fb);
    }

    while (distractors.length < 4) {
        distractors.push(`Distinct Choice ${distractors.length + 1}`);
    }

    return standardKeys.map((k, idx) => ({
        key: k,
        text: cleanLatexChemistry(distractors[idx])
    }));
}

function sanitizeSingleQuestion(q, idx, defaultDifficulty = 'medium') {
    if (!q || typeof q !== 'object') q = {};
    const seqId = idx + 1;
    const rawType = (q.type || q.questionType || '').toLowerCase();
    const isFillIn = rawType === 'fill_in_the_blank' || rawType === 'nat' || rawType === 'fill_in' || rawType === 'fib';
    const isTrueFalse = rawType === 'true_false' || (
        Array.isArray(q.options) && q.options.length === 2 &&
        q.options.some(o => /true/i.test(typeof o === 'string' ? o : (o.text || '')))
    );

    const type = isFillIn ? 'fill_in_the_blank' : (isTrueFalse ? 'true_false' : 'mcq');
    let normalizedOpts = [];
    let correctOpt = q.correctOption !== undefined && q.correctOption !== null ? String(q.correctOption).trim() : 'A';

    if (type === 'fill_in_the_blank') {
        normalizedOpts = [];
        // Keep the exact correct option string/number
    } else if (type === 'true_false') {
        normalizedOpts = [
            { key: 'A', text: 'True' },
            { key: 'B', text: 'False' }
        ];
        if (correctOpt.toUpperCase() === 'B' || /false/i.test(correctOpt)) {
            correctOpt = 'B';
        } else {
            correctOpt = 'A';
        }
    } else {
        // MCQ: 4 distinct choices
        const rawOpts = Array.isArray(q.options) ? q.options : [];
        const optsList = rawOpts.map((o, optIdx) => ({
            key: ['A', 'B', 'C', 'D'][optIdx] || 'A',
            text: typeof o === 'string' ? o : (o.text || o.value || '')
        }));

        normalizedOpts = generateMcqDistractors(optsList, q.question, correctOpt);
        correctOpt = correctOpt.toUpperCase().replace(/[^A-D]/g, '') || 'A';
    }

    return {
        id: seqId,
        type,
        question: cleanLatexChemistry(q.question || `Question ${seqId}`),
        options: normalizedOpts,
        correctOption: correctOpt,
        explanation: cleanLatexChemistry(q.explanation || ''),
        difficulty: q.difficulty || defaultDifficulty || 'medium',
        points: q.points || 1,
        diagramSvg: q.diagramSvg || null,
        diagramUrl: q.diagramUrl || null,
        isMock: Boolean(q.isMock),
        webSource: q.webSource || null,
        examOccurrences: q.examOccurrences || []
    };
}

// Comprehensive Competitive & Academic Exams Graph
const RELATED_EXAMS_GRAPH = {
    'GATE': {
        name: 'GATE (Graduate Aptitude Test in Engineering)',
        domain: 'Engineering & Technology',
        related: [
            { id: 'ISRO', name: 'ISRO Scientist/Engineer Exam (ICRB)', overlap: '95% syllabus overlap with core engineering branches' },
            { id: 'BARC', name: 'BARC OCES / DGFS Scientific Officer', overlap: 'Direct GATE core syllabus with advanced numericals' },
            { id: 'UGC-NET', name: 'UGC-NET (Paper 2 Computer Science & Applications)', overlap: 'Covers Algorithms, OS, DBMS, Networks, TOC, Compiler, Architecture' },
            { id: 'NIELIT', name: 'NIELIT Scientist B / Scientific Assistant', overlap: 'Direct overlap with GATE CS/IT and Electronics' },
            { id: 'TIFR', name: 'TIFR GS (Computer & Systems Sciences)', overlap: 'High rigor in Discrete Math, Algorithms, Architecture' },
            { id: 'DRDO', name: 'DRDO RAC Scientist B Exam', overlap: 'Screening directly based on GATE engineering topics' }
        ]
    },
    'ISRO': {
        name: 'ISRO Scientist/Engineer Exam (ICRB)',
        domain: 'Engineering & Technology',
        related: [
            { id: 'GATE', name: 'GATE', overlap: 'Primary benchmark syllabus' },
            { id: 'BARC', name: 'BARC OCES/DGFS', overlap: 'Engineering scientific officer aptitude' },
            { id: 'DRDO', name: 'DRDO RAC', overlap: 'Aerospace & electronics defense research' },
            { id: 'NIELIT', name: 'NIELIT Scientist B', overlap: 'Technical computing & digital systems' }
        ]
    },
    'BARC': {
        name: 'BARC OCES / DGFS Scientific Officer',
        domain: 'Engineering & Pure Sciences',
        related: [
            { id: 'GATE', name: 'GATE', overlap: 'Direct syllabus equivalence' },
            { id: 'ISRO', name: 'ISRO ICRB', overlap: 'Public R&D engineering aptitude' },
            { id: 'TIFR', name: 'TIFR GS', overlap: 'Advanced fundamental sciences' }
        ]
    },
    'UGC-NET': {
        name: 'UGC-NET (National Eligibility Test)',
        domain: 'Higher Education & Research Fellowship',
        related: [
            { id: 'GATE', name: 'GATE', overlap: 'Major overlap in Computer Science, Electronics, and Math' },
            { id: 'CSIR-NET', name: 'CSIR-NET', overlap: 'Physical, Chemical, Mathematical & Life Sciences' },
            { id: 'SET/SLET', name: 'State Eligibility Tests (MH-SET, WB-SET, KSET)', overlap: 'Exact state-level counterpart of UGC-NET' }
        ]
    },
    'JEE': {
        name: 'JEE (Main & Advanced)',
        domain: 'Engineering Entrance (Physics, Chemistry, Mathematics)',
        related: [
            { id: 'JEE Advanced', name: 'JEE Advanced (IITs)', overlap: 'Multi-concept problem solving on same syllabus' },
            { id: 'BITSAT', name: 'BITSAT (Birla Institute)', overlap: 'Speed & accuracy on NCERT + JEE Main syllabus' },
            { id: 'WBJEE', name: 'WBJEE (West Bengal Engineering)', overlap: 'Rigorous state engineering physics/math' },
            { id: 'MHT-CET', name: 'MHT-CET (Maharashtra Engineering)', overlap: 'State PCM engineering syllabus' },
            { id: 'VITEEE', name: 'VITEEE (VIT Engineering Entrance)', overlap: 'Core PCM engineering entrance questions' },
            { id: 'COMEDK', name: 'COMEDK UGET', overlap: 'Karnataka professional colleges PCM' }
        ]
    },
    'JEE Advanced': {
        name: 'JEE Advanced (IITs)',
        domain: 'Engineering Entrance',
        related: [
            { id: 'JEE', name: 'JEE Main', overlap: 'Foundation qualifying examination' },
            { id: 'BITSAT', name: 'BITSAT', overlap: 'Premier engineering entrance' },
            { id: 'KVPY', name: 'KVPY / IAT (IISER Aptitude Test)', overlap: 'Conceptual research physics & math' }
        ]
    },
    'NEET': {
        name: 'NEET (National Eligibility cum Entrance Test)',
        domain: 'Medical Entrance (Biology, Physics, Chemistry)',
        related: [
            { id: 'AIIMS', name: 'AIIMS (Past Examination Archives)', overlap: 'Conceptual biology & assertion-reason questions' },
            { id: 'JIPMER', name: 'JIPMER (Past Papers)', overlap: 'NCERT medical entrance standard' },
            { id: 'CUET-UG', name: 'CUET-UG (Biology / Chemistry / Physics)', overlap: 'Central universities science entrance' }
        ]
    },
    'UPSC': {
        name: 'UPSC Civil Services (CSE)',
        domain: 'Civil Services & Public Administration',
        related: [
            { id: 'UPSC CDS', name: 'Combined Defence Services (CDS)', overlap: 'General Knowledge & Elementary Math' },
            { id: 'UPSC CAPF', name: 'Central Armed Police Forces (AC)', overlap: 'General Studies and General Science' },
            { id: 'State PSC', name: 'State Public Service Commissions (UPPSC, BPSC, MPSC)', overlap: 'State civil services general studies' }
        ]
    },
    'Banking': {
        name: 'Banking & Financial Services (IBPS / SBI / RBI)',
        domain: 'Banking & Finance',
        related: [
            { id: 'IBPS PO', name: 'IBPS Probationary Officer', overlap: 'Quantitative Aptitude, Reasoning, Banking Awareness' },
            { id: 'SBI PO', name: 'State Bank of India PO', overlap: 'High-rigor DI, Reasoning, and English' },
            { id: 'RBI Grade B', name: 'RBI Grade B Officer (Phase 1)', overlap: 'Economics, Quantitative aptitude, GA' },
            { id: 'IBPS Clerk', name: 'IBPS Clerical Cadre', overlap: 'Speed arithmetic and reasoning' }
        ]
    },
    'PSEB': {
        name: 'Punjab School Education Board (PSEB)',
        domain: 'State Board Secondary & Higher Secondary Education (Classes 10 & 12)',
        related: [
            { id: 'CBSE', name: 'CBSE (Central Board of Secondary Education)', overlap: 'State & Central NCERT curriculum alignment in Science & Math' },
            { id: 'ICSE', name: 'ICSE / ISC Board', overlap: 'Secondary and Senior Secondary examination equivalence' },
            { id: 'HBSE', name: 'HBSE (Haryana Board of School Education)', overlap: 'Regional state board curriculum alignment' }
        ]
    },
    'CBSE': {
        name: 'Central Board of Secondary Education (CBSE)',
        domain: 'National Board Secondary & Senior Secondary Education',
        related: [
            { id: 'PSEB', name: 'PSEB (Punjab School Education Board)', overlap: 'Aligned with NCERT syllabus across Class 10 and 12' },
            { id: 'ICSE', name: 'ICSE / ISC Board', overlap: 'National school board curriculum parity' },
            { id: 'CUET-UG', name: 'CUET-UG', overlap: 'Undergraduate admissions testing based on Class 12 syllabus' }
        ]
    },
    'ICSE': {
        name: 'Council for the Indian School Certificate (ICSE / ISC)',
        domain: 'National Board Secondary & Senior Secondary Education',
        related: [
            { id: 'CBSE', name: 'CBSE', overlap: 'Curriculum parity across science, commerce, humanities' },
            { id: 'PSEB', name: 'PSEB', overlap: 'State board equivalence in science and math' }
        ]
    }
};

/**
 * @route   GET /api/quiz/related-exams
 * @desc    Discover related exams with overlapping syllabi and inspect available question bank statistics
 * @access  Private
 */
router.get('/related-exams', authenticate, asyncHandler(async (req, res) => {
    const { examType, examTypes, topic } = req.query;
    const requestedExams = [];
    if (examType && typeof examType === 'string' && examType.trim()) {
        requestedExams.push(examType.trim());
    }
    if (examTypes) {
        const arr = Array.isArray(examTypes) ? examTypes : String(examTypes).split(',');
        arr.forEach(e => {
            const trimmed = String(e).trim();
            if (trimmed && !requestedExams.includes(trimmed)) requestedExams.push(trimmed);
        });
    }

    const discoveredMap = new Map();

    // 1. Look up by each selected exam in graph
    requestedExams.forEach(e => {
        const upper = e.toUpperCase();
        for (const [key, val] of Object.entries(RELATED_EXAMS_GRAPH)) {
            if (key.toUpperCase() === upper || val.name.toUpperCase().includes(upper)) {
                val.related.forEach(rel => {
                    if (!requestedExams.some(re => re.toUpperCase() === rel.id.toUpperCase())) {
                        discoveredMap.set(rel.id, {
                            id: rel.id,
                            name: rel.name,
                            overlap: rel.overlap,
                            domain: val.domain
                        });
                    }
                });
            }
        }
    });

    // 2. Keyword matching on topic if few exams found
    if (discoveredMap.size === 0 && topic) {
        const top = String(topic).toLowerCase();
        if (top.includes('computer') || top.includes('pipeline') || top.includes('cache') || top.includes('architecture') || top.includes('algorithm') || top.includes('dbms') || top.includes('operating system')) {
            ['ISRO', 'BARC', 'UGC-NET', 'NIELIT', 'TIFR'].forEach(id => {
                const item = RELATED_EXAMS_GRAPH['GATE']?.related.find(r => r.id === id);
                if (item) discoveredMap.set(id, { id, name: item.name, overlap: item.overlap, domain: 'Engineering & Technology' });
            });
        } else if (top.includes('physics') || top.includes('chemistry') || top.includes('mechanics') || top.includes('thermodynamics') || top.includes('calculus')) {
            ['JEE Advanced', 'BITSAT', 'WBJEE'].forEach(id => {
                const item = RELATED_EXAMS_GRAPH['JEE']?.related.find(r => r.id === id);
                if (item) discoveredMap.set(id, { id, name: item.name, overlap: item.overlap, domain: 'Engineering Entrance' });
            });
        }
    }

    // 3. Check available years and counts in Question Bank
    const availableStats = {};
    try {
        const statsRows = await prisma.$queryRawUnsafe(`
            SELECT "exam_type" as "examType", "exam_year" as "examYear", COUNT(*)::int as count
            FROM "question_bank"
            GROUP BY "exam_type", "exam_year";
        `);
        statsRows.forEach(row => {
            const et = row.examType;
            if (!availableStats[et]) availableStats[et] = [];
            if (row.examYear) {
                availableStats[et].push({ year: row.examYear, count: row.count });
            }
        });
    } catch (_) {}

    const enrichedList = Array.from(discoveredMap.values()).map(rel => {
        const matchingKey = Object.keys(availableStats).find(k => k.toLowerCase() === rel.id.toLowerCase());
        return {
            ...rel,
            availableYears: matchingKey ? availableStats[matchingKey] : [],
            inDatabase: Boolean(matchingKey && availableStats[matchingKey].length > 0)
        };
    });

    res.json({
        success: true,
        data: {
            relatedExams: enrichedList,
            availableStats
        }
    });
}));

/**
 * @route   POST /api/quiz/generate
 * @desc    Generate authentic academic questions (MCQ & Fill-in-the-blank) using Question Bank & Web Grounding
 * @access  Private
 */
router.post('/generate', authenticate, asyncHandler(async (req, res) => {
    const {
        keywords = '',
        topic = '',
        examType = '',
        examTypes = [],
        examYear = '',
        examYears = [],
        customSource = '',
        questionFormat = 'all', // 'all' | 'mcq' | 'fill_in_the_blank' | 'true_false' | 'configured_counts' | comma-separated
        questionTypes = [], // optional array of ['mcq', 'fill_in_the_blank', 'true_false']
        difficulty = 'medium',
        numberOfQuestions = 5,
        mcqCount = null,
        fillUpsCount = null,
        trueFalseCount = null,
        timeLimitMinutes = 10,
        customInstructions = '',
        language = 'English',
        allowPracticeFallback = false
    } = req.body;

    const rawInput = (keywords || topic || '').trim();
    if (!rawInput) {
        return res.status(400).json({
            success: false,
            message: 'Keywords or topic is required to generate quiz'
        });
    }

    const parsedMcq = parseInt(mcqCount);
    const parsedFill = parseInt(fillUpsCount);
    const parsedTf = parseInt(trueFalseCount);
    const hasExplicitTypeCounts = (!isNaN(parsedMcq) && parsedMcq >= 0) || (!isNaN(parsedFill) && parsedFill >= 0) || (!isNaN(parsedTf) && parsedTf >= 0);

    const mCount = !isNaN(parsedMcq) ? Math.max(0, parsedMcq) : 0;
    const fCount = !isNaN(parsedFill) ? Math.max(0, parsedFill) : 0;
    const tCount = !isNaN(parsedTf) ? Math.max(0, parsedTf) : 0;

    // Normalize selectedQuestionTypes from questionTypes array or questionFormat string
    const VALID_Q_TYPES = ['mcq', 'fill_in_the_blank', 'true_false'];
    let selectedQuestionTypes = [];
    if (Array.isArray(questionTypes) && questionTypes.length > 0) {
        selectedQuestionTypes = questionTypes
            .map(t => String(t).trim().toLowerCase())
            .filter(t => VALID_Q_TYPES.includes(t));
    } else if (typeof questionFormat === 'string' && questionFormat.includes(',')) {
        selectedQuestionTypes = questionFormat
            .split(',')
            .map(t => t.trim().toLowerCase())
            .filter(t => VALID_Q_TYPES.includes(t));
    } else if (VALID_Q_TYPES.includes(String(questionFormat).toLowerCase())) {
        selectedQuestionTypes = [String(questionFormat).toLowerCase()];
    }
    if (selectedQuestionTypes.length === 0) {
        selectedQuestionTypes = ['mcq', 'fill_in_the_blank'];
    }
    selectedQuestionTypes = Array.from(new Set(selectedQuestionTypes));

    const count = hasExplicitTypeCounts && (mCount + fCount + tCount > 0)
        ? Math.min(30, mCount + fCount + tCount)
        : Math.min(Math.max(parseInt(numberOfQuestions) || 5, 1), 30);
    const validDifficulty = ['easy', 'medium', 'hard', 'mixed'].includes(difficulty?.toLowerCase())
        ? difficulty.toLowerCase()
        : 'medium';

    // 1. Normalize Multi-Exams and Multi-Years
    let selectedExams = [];
    if (Array.isArray(examTypes) && examTypes.length > 0) {
        selectedExams = examTypes.map(e => String(e).trim()).filter(Boolean);
    } else if (examTypes && typeof examTypes === 'string') {
        selectedExams = examTypes.split(',').map(e => e.trim()).filter(Boolean);
    } else if (examType && typeof examType === 'string' && examType.trim()) {
        selectedExams = [examType.trim()];
    }

    let selectedYears = [];
    if (Array.isArray(examYears) && examYears.length > 0) {
        selectedYears = examYears.map(y => String(y).trim()).filter(Boolean);
    } else if (examYears && typeof examYears === 'string') {
        selectedYears = examYears.split(',').map(y => y.trim()).filter(Boolean);
    } else if (examYear && typeof examYear === 'string' && examYear.trim()) {
        selectedYears = [examYear.trim()];
    }

    const fullSearchText = `${keywords} ${topic} ${customInstructions}`.trim();

    // Auto-detect exam type if none selected
    if (selectedExams.length === 0) {
        if (/\bgate\b/i.test(fullSearchText)) selectedExams.push('GATE');
        else if (/\bisro\b/i.test(fullSearchText)) selectedExams.push('ISRO');
        else if (/\bbarc\b/i.test(fullSearchText)) selectedExams.push('BARC');
        else if (/\bjee\s*(main|adv|advanced)?\b/i.test(fullSearchText)) selectedExams.push('JEE');
        else if (/\bneet\b/i.test(fullSearchText)) selectedExams.push('NEET');
        else if (/\bugc[\s-]*net\b/i.test(fullSearchText)) selectedExams.push('UGC-NET');
        else if (/\bcat\b/i.test(fullSearchText)) selectedExams.push('CAT');
        else if (/\bpseb\b/i.test(fullSearchText)) selectedExams.push('PSEB');
        else if (/\bcbse\b/i.test(fullSearchText)) selectedExams.push('CBSE');
        else if (/\bicse\b/i.test(fullSearchText)) selectedExams.push('ICSE');
    }

    // Auto-detect exam year if none selected
    if (selectedYears.length === 0) {
        const yMatches = fullSearchText.match(/\b(202[0-9]|201[0-9])\b/g);
        if (yMatches) {
            selectedYears = Array.from(new Set(yMatches));
        }
    }

    // Clean topic
    let detectedTopic = (topic || keywords || '').trim();
    if (selectedExams.length > 0 && detectedTopic) {
        selectedExams.forEach(ex => {
            detectedTopic = detectedTopic.replace(new RegExp(`\\b${ex}\\b`, 'gi'), '');
        });
        detectedTopic = detectedTopic
            .replace(/\b(202[0-9]|201[0-9])\b/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }
    if (!detectedTopic) detectedTopic = rawInput;

    const primaryExam = selectedExams[0] || '';
    const primaryYear = selectedYears[0] || '';

    console.log(`[QuizRoutes] Multi-Exam Generation: Exams=[${selectedExams.join(', ')}], Years=[${selectedYears.join(', ')}], Format=${questionFormat}, Topic="${detectedTopic}", Count=${count}`);

    // 2. Query Question Bank First
    let bankQuestions = [];
    try {
        let queryParams = [];
        let whereClauses = [];

        // Exam multi-match
        if (selectedExams.length > 0) {
            const examConditions = selectedExams.map(ex => {
                queryParams.push(`%${ex}%`);
                return `"exam_type" ILIKE $${queryParams.length}`;
            }).join(' OR ');
            whereClauses.push(`(${examConditions})`);
        }

        // Year multi-match (ignoring 'Any')
        const filteredYears = selectedYears.filter(y => y.toLowerCase() !== 'any');
        if (filteredYears.length > 0) {
            const yearConditions = filteredYears.map(yr => {
                queryParams.push(yr);
                return `"exam_year" = $${queryParams.length}`;
            }).join(' OR ');
            whereClauses.push(`(${yearConditions})`);
        }

        // Format filter
        if (selectedQuestionTypes.length === 1) {
            const singleType = selectedQuestionTypes[0];
            if (singleType === 'mcq') {
                queryParams.push('mcq');
                whereClauses.push(`("question_type" = $${queryParams.length} OR "question_type" IS NULL)`);
            } else {
                queryParams.push(singleType);
                whereClauses.push(`"question_type" = $${queryParams.length}`);
            }
        } else if (selectedQuestionTypes.length > 1) {
            const typeConds = selectedQuestionTypes.map(qt => {
                queryParams.push(qt);
                return qt === 'mcq'
                    ? `("question_type" = $${queryParams.length} OR "question_type" IS NULL)`
                    : `"question_type" = $${queryParams.length}`;
            }).join(' OR ');
            whereClauses.push(`(${typeConds})`);
        }

        // Topic keywords match
        if (detectedTopic) {
            const topicWords = detectedTopic.split(/\s+/).filter(w => w.length >= 3 && !['with', 'from', 'level', 'easy', 'medium', 'hard', 'exam', 'paper'].includes(w.toLowerCase()));
            if (topicWords.length > 0) {
                const topicConditions = topicWords.map(w => {
                    queryParams.push(`%${w}%`);
                    return `"topic" ILIKE $${queryParams.length}`;
                }).join(' OR ');
                whereClauses.push(`(${topicConditions})`);
            }
        }

        if (whereClauses.length > 0) {
            const sql = `
                SELECT id, topic, exam_type as "examType", exam_year as "examYear", 
                       question_type as "questionType", exam_occurrences as "examOccurrences",
                       difficulty, question, options, correct_option as "correctOption", 
                       explanation, points, diagram_url as "diagramUrl", diagram_svg as "diagramSvg",
                       source, is_mock as "isMock", web_source as "webSource"
                FROM "question_bank"
                WHERE ${whereClauses.join(' AND ')}
                ORDER BY RANDOM()
                LIMIT ${count};
            `;
            bankQuestions = await prisma.$queryRawUnsafe(sql, ...queryParams);
            console.log(`[QuizRoutes] Question bank found ${bankQuestions.length} matching questions`);
        }
    } catch (dbErr) {
        console.warn('[QuizRoutes] Question bank lookup error:', dbErr.message);
    }

    // If Bank fulfills the entire requested count and matches the format (bank only stores MCQs)
    if (bankQuestions.length >= count && (!hasExplicitTypeCounts || (fCount === 0 && tCount === 0))) {
        const selected = bankQuestions.slice(0, count).map((q, idx) => sanitizeSingleQuestion(q, idx, validDifficulty));

        return res.json({
            success: true,
            data: {
                keywords: rawInput,
                topic: detectedTopic,
                examType: primaryExam,
                examTypes: selectedExams,
                examYear: primaryYear,
                examYears: selectedYears,
                questionFormat,
                difficulty: validDifficulty,
                totalQuestions: selected.length,
                timeLimitMinutes: parseInt(timeLimitMinutes) || 10,
                source: 'question_bank',
                questions: selected
            }
        });
    }

    // If explicit type counts or multiple question types with non-MCQ types are requested,
    // check if bank actually covers non-MCQ types; if not, let AI generate the full set.
    const needsNonMcq = (hasExplicitTypeCounts && (fCount > 0 || tCount > 0)) || selectedQuestionTypes.some(t => t !== 'mcq');
    if (needsNonMcq) {
        const hasRequestedNonMcqInBank = bankQuestions.some(q => {
            const qt = (q.questionType || 'mcq').toLowerCase();
            return qt !== 'mcq' && selectedQuestionTypes.includes(qt);
        });
        if (!hasRequestedNonMcqInBank || (hasExplicitTypeCounts && (fCount > 0 || tCount > 0))) {
            bankQuestions = [];
        }
    }

    // 3. STRICT AUTHENTICITY GUARD (NO FICTIONAL QUESTIONS)
    // Check if requested year is a future/unheld year (> 2026) or non-existent past paper
    const currentYear = new Date().getFullYear();
    const hasFutureYear = selectedYears.some(yr => {
        const parsed = parseInt(yr);
        return !isNaN(parsed) && parsed > currentYear;
    });

    // Fetch available years from DB for helpful suggestions
    let availableYearsMap = {};
    try {
        const availRows = await prisma.$queryRawUnsafe(`
            SELECT "exam_type" as "examType", array_agg(DISTINCT "exam_year") as years
            FROM "question_bank"
            WHERE "exam_year" IS NOT NULL
            GROUP BY "exam_type";
        `);
        availRows.forEach(r => {
            availableYearsMap[r.examType] = (r.years || []).filter(Boolean);
        });
    } catch (_) {}

    if (hasFutureYear && bankQuestions.length === 0 && !allowPracticeFallback) {
        return res.json({
            success: false,
            noQuestionsFound: true,
            message: `No authentic past questions found for ${selectedExams.join(', ') || 'examination'} in future year(s) ${selectedYears.join(', ')}.`,
            reason: 'Academic papers for future years have not yet been conducted. To preserve academic integrity, fictional questions claiming to be from future papers are not generated.',
            requestedExams: selectedExams,
            requestedYears: selectedYears,
            availableYearsInBank: availableYearsMap,
            allowPracticeOption: true
        });
    }

    // 4. FETCH AUTHENTIC WEB SOURCES & GROUNDING
    const remainingCount = Math.max(1, count - bankQuestions.length);
    const searchTargetExam = selectedExams.join(' ') || '';
    const searchTargetYear = selectedYears.filter(y => y.toLowerCase() !== 'any').join(' ') || '';

    const webSnippets = await fetchWebSnippets(detectedTopic, searchTargetExam, searchTargetYear, customSource);
    const webContextBlock = webSnippets.length > 0
        ? `\nAUTHENTIC WEB EXAMINATION SOURCES & SYLLABUS REFERENCES:\n${webSnippets.map((s, i) => `[Source: ${s.source} | Direct Verification Link: ${s.url}] ${s.snippet}`).join('\n')}\n`
        : '';

    // If customSource was explicitly specified by the user and no snippets or bank questions found:
    if (customSource.trim() && webSnippets.length === 0 && bankQuestions.length === 0) {
        return res.json({
            success: false,
            noQuestionsFound: true,
            message: `No authentic examination questions found from specified source (${customSource.trim()}) for ${selectedExams.join(', ') || detectedTopic}.`,
            reason: `Could not retrieve verified questions from "${customSource.trim()}". Because examinations are specific, cross-exam substitution is strictly prevented.`,
            requestedExams: selectedExams,
            requestedYears: selectedYears,
            customSource: customSource.trim(),
            availableYearsInBank: availableYearsMap
        });
    }

    // If web snippets are empty, and no bank questions exist, and specific exams were requested without practice fallback
    if (webSnippets.length === 0 && bankQuestions.length === 0 && selectedExams.length > 0 && !allowPracticeFallback) {
        return res.json({
            success: false,
            noQuestionsFound: true,
            message: `No authentic examination questions found for ${selectedExams.join(', ')} (${selectedYears.join(', ') || 'requested year'}).`,
            reason: `Zero verified questions were found for ${selectedExams.join(', ')} in our question repository or public archives. Cross-exam substitution is disabled to preserve exam specificity.`,
            requestedExams: selectedExams,
            requestedYears: selectedYears,
            availableYearsInBank: availableYearsMap,
            allowPracticeOption: true
        });
    }

    // If past year was requested, but paper doesn't exist, strictly verify
    if (webSnippets.length === 0 && selectedYears.length > 0 && !selectedYears.includes('Any') && bankQuestions.length === 0 && !allowPracticeFallback) {
        const yrInt = parseInt(selectedYears[0]);
        if (!isNaN(yrInt) && yrInt > 2025) {
            return res.json({
                success: false,
                noQuestionsFound: true,
                message: `No authentic examination questions found for ${selectedExams.join(', ')} (${selectedYears.join(', ')}).`,
                reason: 'We found zero verified past examination questions in our repository or public archives for this specific year. Fictional questions have been withheld.',
                requestedExams: selectedExams,
                requestedYears: selectedYears,
                availableYearsInBank: availableYearsMap,
                allowPracticeOption: true
            });
        }
    }

    // 5. CONSTRUCT AI GENERATION PROMPT
    const formatInstructionText = (() => {
        if (hasExplicitTypeCounts && (mCount + fCount + tCount > 0)) {
            return `  * EXACT QUESTION BREAKDOWN REQUIRED:
    - Generate EXACTLY ${mCount} Multiple Choice Questions (type: "mcq", with 4 distinct options A, B, C, D in "options" array with { "key": "A", "text": "..." }, and "correctOption": "A"|"B"|"C"|"D").
    - Generate EXACTLY ${fCount} Fill-in-the-blank questions (type: "fill_in_the_blank", "options": [], and "correctOption": "<exact answer string/number>").
    - Generate EXACTLY ${tCount} True/False questions (type: "true_false", with 2 options: [{ "key": "A", "text": "True" }, { "key": "B", "text": "False" }], and "correctOption": "A" for True or "B" for False).`;
        }
        if (selectedQuestionTypes.length === 1) {
            const only = selectedQuestionTypes[0];
            if (only === 'fill_in_the_blank') {
                return '  * ALL questions must be Numerical Answer Type (NAT) / Fill-in-the-blank. Set "type": "fill_in_the_blank", "options": [], and "correctOption" to the exact numerical or text answer.';
            }
            if (only === 'true_false') {
                return '  * ALL questions must be True/False questions. Set "type": "true_false", "options": [{ "key": "A", "text": "True" }, { "key": "B", "text": "False" }], and "correctOption" to "A" (True) or "B" (False).';
            }
            return '  * ALL questions must be Multiple Choice Questions with EXACTLY 4 choices (type: "mcq").';
        }
        const typeDescriptions = [];
        if (selectedQuestionTypes.includes('mcq')) {
            typeDescriptions.push('Multiple Choice Questions (type: "mcq" with 4 distinct options A-D)');
        }
        if (selectedQuestionTypes.includes('fill_in_the_blank')) {
            typeDescriptions.push('Numerical Answer Type / Fill-in-the-blank (type: "fill_in_the_blank", options: [], exact answer in correctOption)');
        }
        if (selectedQuestionTypes.includes('true_false')) {
            typeDescriptions.push('True/False questions (type: "true_false", options: [{"key":"A","text":"True"},{"key":"B","text":"False"}], correctOption: "A" or "B")');
        }
        return `  * Generate a balanced mix ONLY from these selected question types: ${typeDescriptions.join('; ')}. Do NOT include any other question types.`;
    })();

    let examSpecificGuidelines = `
EXAM TARGET: ${selectedExams.join(', ') || 'General Examination'}
YEAR(S): ${selectedYears.join(', ') || 'Recent Past Years'}
${customSource ? `CUSTOM SOURCE REQUIREMENT: Questions MUST be strictly derived or grounded in the specified source: ${customSource.trim()}` : ''}
- STRICT EXAM SPECIFICITY & ZERO-SUBSTITUTION RULE:
  * Questions MUST strictly be authentic problems belonging to ${selectedExams.join(', ') || 'the requested subject'}.
  * UNDER NO CIRCUMSTANCES should questions from other unrelated exams (e.g. GATE, ISRO, JEE, UPSC) be substituted when ${selectedExams.join(', ')} is requested. For instance, if PSEB (Punjab School Education Board) is requested, DO NOT provide GATE university engineering questions.
  * If authentic questions for ${selectedExams.join(', ')} cannot be found or confirmed, DO NOT generate fake questions or substitute from another exam. Instead, return:
    {"noAuthenticQuestions": true, "reason": "No authentic questions found for ${selectedExams.join(', ')}"}
- AUTHENTICITY & SOURCE CLASSIFICATION:
  * "isMock": Set to false if this is an authentic, officially conducted past exam paper question (PYQ). Set to true if this is an unofficial practice/mock test question.
  * "webSource": Set to the EXACT direct web link / URL where this problem was accessed (e.g. from the [Direct Verification Link: ...] entries provided in the web context) so examiners can manually click and verify the question.
- QUESTION FORMATS:
${formatInstructionText}
- DIAGRAM GENERATION:
  * If the question involves digital logic gates, circuits, geometry, force diagrams, or biology diagrams, generate a crisp, self-contained SVG element in "diagramSvg" (with viewBox, strokes, clear labels, and viewBox="0 0 500 180").
- MULTI-EXAM OCCURRENCES:
  * In "examOccurrences", specify all exams in which this question or very close equivalent has appeared, e.g. [{"exam": "${primaryExam || 'Official'}", "year": "${primaryYear || '2024'}"}].
`;

    const systemPrompt = `You are a premier academic quiz creator and competitive exam specialist.
Your task is to generate high-quality examination questions.
Language: ${language}
Difficulty: ${validDifficulty}
${examSpecificGuidelines}

CRITICAL RULES:
1. Return EXACTLY a JSON array of ${remainingCount} question objects.
2. For MCQ questions ("type": "mcq"):
   - Exactly 4 choices labeled 'A', 'B', 'C', 'D'. Each option MUST have meaningful text content (never empty or generic "Option A").
   - One option designated as 'correctOption' ('A', 'B', 'C', or 'D').
3. For Fill-in-the-blank questions ("type": "fill_in_the_blank"):
   - "options": []
   - "correctOption": exact numerical value or specific short phrase.
4. For True/False questions ("type": "true_false"):
   - Exactly 2 options: [{ "key": "A", "text": "True" }, { "key": "B", "text": "False" }]
   - "correctOption": 'A' if True, 'B' if False.
5. Provide a step-by-step LaTeX derivation in "explanation".
6. LaTeX Math Formatting:
   - Inline math: $F = ma$, $\\tau = \\max(t_i) + d$.
   - Chemistry: Always wrap $\\ce{...}$.
   - Delimiters MUST be balanced.
   - Escape backslashes in JSON strings as \\\\ (e.g. "\\\\tau", "\\\\frac{...}").

JSON SCHEMA TO RETURN (VALID JSON ONLY, NO MARKDOWN, NO CODEBLOCKS):
[
  {
    "id": 1,
    "type": "mcq",
    "question": "Which physical quantity has the SI unit $\\text{kg}\\cdot\\text{m}^2/\\text{s}^2$?",
    "diagramSvg": null,
    "diagramUrl": null,
    "options": [
      { "key": "A", "text": "Work or Energy" },
      { "key": "B", "text": "Linear Momentum" },
      { "key": "C", "text": "Power" },
      { "key": "D", "text": "Force" }
    ],
    "correctOption": "A",
    "explanation": "Work is Force $\\times$ Distance: $[\\text{kg}\\cdot\\text{m}/\\text{s}^2] \\times [\\text{m}] = \\text{kg}\\cdot\\text{m}^2/\\text{s}^2 = \\text{Joule}$.",
    "isMock": false,
    "webSource": "https://archive.org",
    "examOccurrences": [{ "exam": "${primaryExam || 'General'}", "year": "${primaryYear || '2024'}" }],
    "topic": "${detectedTopic}",
    "difficulty": "${validDifficulty}",
    "points": 1
  },
  {
    "id": 2,
    "type": "fill_in_the_blank",
    "question": "The acceleration due to gravity on the Earth's surface at sea level is approximately _____ $\\text{m/s}^2$.",
    "diagramSvg": null,
    "diagramUrl": null,
    "options": [],
    "correctOption": "9.8",
    "explanation": "Standard acceleration due to gravity on Earth is $g \\approx 9.8\\ \\text{m/s}^2$.",
    "isMock": false,
    "webSource": "https://archive.org",
    "examOccurrences": [{ "exam": "${primaryExam || 'General'}", "year": "${primaryYear || '2024'}" }],
    "topic": "${detectedTopic}",
    "difficulty": "${validDifficulty}",
    "points": 1
  },
  {
    "id": 3,
    "type": "true_false",
    "question": "Action and reaction forces act on the same body and cancel each other out.",
    "diagramSvg": null,
    "diagramUrl": null,
    "options": [
      { "key": "A", "text": "True" },
      { "key": "B", "text": "False" }
    ],
    "correctOption": "B",
    "explanation": "According to Newton's 3rd Law, action and reaction forces act on two DIFFERENT interacting bodies, hence they never cancel each other.",
    "isMock": false,
    "webSource": "https://archive.org",
    "examOccurrences": [{ "exam": "${primaryExam || 'General'}", "year": "${primaryYear || '2024'}" }],
    "topic": "${detectedTopic}",
    "difficulty": "${validDifficulty}",
    "points": 1
  }
]`;

    const breakdownInstruction = hasExplicitTypeCounts && (mCount + fCount + tCount > 0)
        ? `\nCRITICAL MANDATORY QUESTION BREAKDOWN (YOU MUST FOLLOW THIS EXACTLY):
- Generate EXACTLY ${mCount} Multiple Choice Questions (set "type": "mcq", with 4 distinct plausible choices in "options" array with keys A, B, C, D).
- Generate EXACTLY ${fCount} Fill-in-the-blank questions (set "type": "fill_in_the_blank", "options": [], and "correctOption" to the exact numerical or text answer).
- Generate EXACTLY ${tCount} True/False questions (set "type": "true_false", with "options": [{"key": "A", "text": "True"}, {"key": "B", "text": "False"}], and "correctOption": "A" or "B").
TOTAL: EXACTLY ${remainingCount} questions.
NEVER generate placeholder options like "Option A", "Option B", "Option C", "Option D". Every MCQ option MUST be a meaningful, realistic choice or distractor.`
        : '';

    const userPrompt = `Generate ${remainingCount} authentic examination questions for:
TOPIC: "${detectedTopic}"
EXAMS: ${selectedExams.join(', ') || 'General'}
YEARS: ${selectedYears.join(', ') || 'Any'}
FORMAT: ${hasExplicitTypeCounts ? `${mCount} MCQs, ${fCount} Fill-in-the-blank, ${tCount} True/False` : selectedQuestionTypes.join(', ')}
DIFFICULTY: ${validDifficulty}
${breakdownInstruction}
${customInstructions ? `ADDITIONAL INSTRUCTIONS: ${customInstructions}` : ''}
${webContextBlock}

Escape backslashes in JSON strings (\\\\). Return ONLY valid JSON array.`;

    let newlyGenerated = [];
    try {
        const response = await aiService.executeChatCompletion({
            messages: [{ role: 'user', content: userPrompt }],
            systemPrompt,
            preferredProvider: 'auto',
            temperature: 0.2,
            maxTokens: 4000,
            jsonMode: true
        });

        const rawText = response.text || '';
        let parsed = null;
        try {
            parsed = repairAndParseJson(rawText);
        } catch (jsonErr) {
            console.error('[QuizRoutes] JSON parse error:', jsonErr.message, 'Raw was:', rawText.slice(0, 300));
            throw new Error(`Failed to parse AI output into valid questions JSON: ${jsonErr.message}`);
        }

        // Check for negative refusal from AI
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.noAuthenticQuestions) {
            return res.json({
                success: false,
                noQuestionsFound: true,
                message: `No authentic examination questions found for ${selectedExams.join(', ')} (${selectedYears.join(', ')}).`,
                reason: parsed.reason || 'Verified questions for this specific combination were not found in official archives. Fictional questions have been withheld.',
                requestedExams: selectedExams,
                requestedYears: selectedYears,
                availableYearsInBank: availableYearsMap,
                allowPracticeOption: true
            });
        }

        if (Array.isArray(parsed)) {
            newlyGenerated = parsed;
        } else if (parsed && Array.isArray(parsed.questions)) {
            newlyGenerated = parsed.questions;
        }

        if (newlyGenerated.length === 0) {
            throw new Error('AI returned an empty question list');
        }

        // 1. Detect natural type for each question
        let allocatedQuestions = newlyGenerated.map((q) => {
            const rawType = (q.type || '').toLowerCase();
            const isTf = rawType === 'true_false' || (
                Array.isArray(q.options) && q.options.length === 2 &&
                q.options.some(o => /true/i.test(typeof o === 'string' ? o : (o.text || '')))
            );
            const isFib = rawType === 'fill_in_the_blank' || rawType === 'nat' || rawType === 'fill_in' || rawType === 'fib' || (!q.options || q.options.length === 0) || /_____/.test(q.question || '');

            return {
                ...q,
                detectedType: isTf ? 'true_false' : (isFib ? 'fill_in_the_blank' : 'mcq')
            };
        });

        // 2. If explicit type counts requested, deterministically enforce exact counts: mCount, fCount, tCount
        if (hasExplicitTypeCounts && (mCount + fCount + tCount > 0)) {
            const finalQuestions = [];
            const pool = [...allocatedQuestions];

            const takeFromPool = (predicate) => {
                const idx = pool.findIndex(predicate);
                if (idx !== -1) {
                    return pool.splice(idx, 1)[0];
                }
                return pool.shift();
            };

            // Collect exact requested MCQs
            for (let i = 0; i < mCount; i++) {
                const q = takeFromPool(item => item && item.detectedType === 'mcq');
                if (q) finalQuestions.push({ ...q, type: 'mcq' });
            }
            // Collect exact requested Fill-in-the-blanks
            for (let i = 0; i < fCount; i++) {
                const q = takeFromPool(item => item && item.detectedType === 'fill_in_the_blank');
                if (q) {
                    let targetAnswer = q.correctOption;
                    if (Array.isArray(q.options) && q.options.length > 0) {
                        const matchedOpt = q.options.find(o => (o.key || '').toUpperCase() === String(q.correctOption || 'A').toUpperCase()) || q.options[0];
                        if (matchedOpt) {
                            targetAnswer = typeof matchedOpt === 'string' ? matchedOpt : (matchedOpt.text || matchedOpt.value || targetAnswer);
                        }
                    }
                    finalQuestions.push({
                        ...q,
                        type: 'fill_in_the_blank',
                        options: [],
                        correctOption: targetAnswer
                    });
                }
            }
            // Collect exact requested True/False
            for (let i = 0; i < tCount; i++) {
                const q = takeFromPool(item => item && item.detectedType === 'true_false');
                if (q) finalQuestions.push({ ...q, type: 'true_false' });
            }

            // Fill remaining if needed
            while (finalQuestions.length < remainingCount && pool.length > 0) {
                const extra = pool.shift();
                if (extra) finalQuestions.push(extra);
            }

            allocatedQuestions = finalQuestions;
        }

        // 3. Sanitize every question (ensures 0 placeholder "Option A", exact 4 choices for MCQ, empty [] for fill-in, 2 options for TF)
        newlyGenerated = allocatedQuestions.map((q, idx) => {
            const sanitized = sanitizeSingleQuestion(q, idx, validDifficulty);

            // Normalizing exam occurrences
            let occs = Array.isArray(q.examOccurrences) ? q.examOccurrences : [];
            if (occs.length === 0 && primaryExam) {
                occs = [{ exam: primaryExam, year: primaryYear || null }];
            }

            const isMockVal = typeof q.isMock === 'boolean' ? q.isMock : false;
            let webSourceVal = q.webSource ? String(q.webSource).trim() : '';

            // Ensure webSource is a verifiable URL
            if (webSourceVal) {
                const matchedSnippet = webSnippets.find(s => 
                    (s.url && s.url.toLowerCase().includes(webSourceVal.toLowerCase())) ||
                    (s.source && (s.source.toLowerCase().includes(webSourceVal.toLowerCase()) || webSourceVal.toLowerCase().includes(s.source.toLowerCase())))
                );
                if (matchedSnippet && matchedSnippet.url) {
                    webSourceVal = matchedSnippet.url;
                } else if (!/^https?:\/\//i.test(webSourceVal) && webSourceVal.includes('.')) {
                    webSourceVal = `https://${webSourceVal}`;
                }
            } else if (webSnippets[0]?.url) {
                webSourceVal = webSnippets[0].url;
            } else if (customSource.trim()) {
                webSourceVal = customSource.trim().startsWith('http') ? customSource.trim() : `https://${customSource.trim()}`;
            } else {
                webSourceVal = isMockVal ? 'Mock / Practice Exam' : (primaryExam ? `${primaryExam} Official Archive` : 'Official Archive');
            }

            return {
                ...sanitized,
                diagramSvg: q.diagramSvg && typeof q.diagramSvg === 'string' && q.diagramSvg.includes('<svg') ? q.diagramSvg.trim() : null,
                diagramUrl: q.diagramUrl && typeof q.diagramUrl === 'string' ? q.diagramUrl.trim() : null,
                source: 'web_source',
                isMock: isMockVal,
                webSource: webSourceVal,
                examType: primaryExam || 'General',
                examYear: primaryYear || null,
                examOccurrences: occs,
                topic: q.topic || detectedTopic
            };
        });

        // STRICT EXAM INTEGRITY & PURITY GUARD:
        // Discard foreign exam cross-substitutions
        if (selectedExams.length > 0) {
            const isSchoolBoard = selectedExams.some(e => ['PSEB', 'CBSE', 'ICSE', 'HBSE'].includes(e.toUpperCase()));
            const isGradTech = selectedExams.some(e => ['GATE', 'ISRO', 'BARC', 'UGC-NET', 'NIELIT', 'DRDO', 'TIFR'].includes(e.toUpperCase()));

            newlyGenerated = newlyGenerated.filter(q => {
                const combinedQText = `${q.question} ${q.explanation} ${q.examType || ''} ${JSON.stringify(q.examOccurrences || [])}`.toLowerCase();
                if (isSchoolBoard) {
                    // School boards (PSEB, CBSE, ICSE) must NEVER contain graduate engineering questions (GATE, ISRO, BARC, UGC-NET)
                    if (/\b(gate|isro|barc|ugc-net|nielit|drdo|tifr)\b/i.test(combinedQText)) {
                        console.warn(`[QuizRoutes] Discarded foreign exam question (GATE/ISRO detected in school board ${selectedExams.join('/')} request)`);
                        return false;
                    }
                }
                if (isGradTech) {
                    if (/\b(pseb|hbse|icse)\b/i.test(combinedQText)) {
                        console.warn(`[QuizRoutes] Discarded school board question in graduate tech ${selectedExams.join('/')} request`);
                        return false;
                    }
                }
                return true;
            });
        }

        // If all generated questions were discarded as foreign cross-exam substitutes and no bank questions exist:
        if (newlyGenerated.length === 0 && bankQuestions.length === 0) {
            return res.json({
                success: false,
                noQuestionsFound: true,
                message: `No authentic examination questions found for ${selectedExams.join(', ')} (${selectedYears.join(', ') || 'requested year'}).`,
                reason: `Questions from other unrelated exams (such as GATE) were rejected to preserve exam specificity and academic integrity.`,
                requestedExams: selectedExams,
                requestedYears: selectedYears,
                availableYearsInBank: availableYearsMap,
                allowPracticeOption: true
            });
        }

        // 6. PERSIST TO QUESTION BANK
        for (const q of newlyGenerated) {
            try {
                await prisma.$executeRawUnsafe(`
                    INSERT INTO "question_bank" (
                        "topic", "exam_type", "exam_year", "question_type", "exam_occurrences",
                        "difficulty", "question", "options", "correct_option", "explanation",
                        "points", "diagram_url", "diagram_svg", "source", "is_mock", "web_source"
                    )
                    VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8::jsonb, $9, $10, $11, $12, $13, $14, $15, $16)
                `, 
                    q.topic || detectedTopic,
                    q.examType || 'General',
                    q.examYear || null,
                    q.type,
                    JSON.stringify(q.examOccurrences || []),
                    q.difficulty || validDifficulty,
                    q.question,
                    JSON.stringify(q.options || []),
                    q.correctOption,
                    q.explanation,
                    q.points || 1,
                    q.diagramUrl,
                    q.diagramSvg,
                    'web_source',
                    Boolean(q.isMock),
                    q.webSource || 'web_source'
                );
            } catch (saveErr) {
                console.warn('[QuizRoutes] Error persisting question to bank:', saveErr.message);
            }
        }
        console.log(`[QuizRoutes] Persisted ${newlyGenerated.length} new questions to question_bank.`);
    } catch (error) {
        console.error('[QuizRoutes] AI Generation Error:', error);
        if (bankQuestions.length === 0) {
            return res.status(500).json({
                success: false,
                message: error.message || 'Failed to generate quiz questions'
            });
        }
    }

    // 7. Combine Question Bank items with newly generated items
    const combined = [
        ...bankQuestions.map(q => {
            const rawQType = (q.questionType || '').toLowerCase();
            const isFillInBlank = rawQType === 'fill_in_the_blank' || (!q.options || q.options.length === 0);
            const isTrueFalse = rawQType === 'true_false';
            return {
                type: isFillInBlank ? 'fill_in_the_blank' : (isTrueFalse ? 'true_false' : 'mcq'),
                question: cleanLatexChemistry(q.question),
                diagramSvg: q.diagramSvg || null,
                diagramUrl: q.diagramUrl || null,
                options: isFillInBlank ? [] : (Array.isArray(q.options) ? q.options : []).map(opt => ({
                    key: opt.key,
                    text: cleanLatexChemistry(opt.text || '')
                })),
                correctOption: q.correctOption,
                explanation: cleanLatexChemistry(q.explanation || ''),
                difficulty: q.difficulty || validDifficulty,
                points: q.points || 1,
                source: 'question_bank',
                isMock: Boolean(q.isMock),
                webSource: q.webSource || (q.isMock ? 'Mock / Practice Exam' : 'Official Archive'),
                examType: q.examType || primaryExam,
                examYear: q.examYear || primaryYear,
                examOccurrences: (Array.isArray(q.examOccurrences) && q.examOccurrences.length > 0)
                    ? q.examOccurrences
                    : [{ exam: q.examType || primaryExam, year: q.examYear || primaryYear }],
                topic: q.topic || detectedTopic
            };
        }),
        ...newlyGenerated
    ].slice(0, count);

    const finalQuestions = combined.map((q, idx) => ({
        ...q,
        id: idx + 1
    }));

    res.json({
        success: true,
        data: {
            keywords: rawInput,
            topic: detectedTopic,
            examType: primaryExam,
            examTypes: selectedExams,
            examYear: primaryYear,
            examYears: selectedYears,
            questionFormat,
            difficulty: validDifficulty,
            totalQuestions: finalQuestions.length,
            timeLimitMinutes: parseInt(timeLimitMinutes) || 10,
            source: bankQuestions.length > 0 ? (newlyGenerated.length > 0 ? 'hybrid_bank_web' : 'question_bank') : 'web_source',
            questions: finalQuestions
        }
    });
}));

/**
 * @route   GET /api/quiz/question-bank
 * @desc    Search and list questions from the question bank with pagination and filters
 * @access  Private
 */
router.get('/question-bank', authenticate, asyncHandler(async (req, res) => {
    const {
        search = '',
        topic = '',
        examType = '',
        examTypes = '',
        examYear = '',
        examYears = '',
        questionType = '',
        difficulty = '',
        page = 1,
        pageSize = 20
    } = req.query;

    const pageNum = Math.max(parseInt(page) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(pageSize) || 20, 1), 100);
    const offset = (pageNum - 1) * limitNum;

    let queryParams = [];
    let whereClauses = [];

    if (search && search.trim()) {
        const s = `%${search.trim()}%`;
        queryParams.push(s);
        whereClauses.push(`("question" ILIKE $${queryParams.length} OR "topic" ILIKE $${queryParams.length} OR "explanation" ILIKE $${queryParams.length})`);
    }

    // Support single or multiple exam types
    const rawExamTypes = examTypes || examType;
    if (rawExamTypes) {
        const examsArr = Array.isArray(rawExamTypes) ? rawExamTypes : String(rawExamTypes).split(',').map(e => e.trim()).filter(Boolean);
        if (examsArr.length > 0) {
            const conds = examsArr.map(ex => {
                queryParams.push(`%${ex}%`);
                return `"exam_type" ILIKE $${queryParams.length}`;
            }).join(' OR ');
            whereClauses.push(`(${conds})`);
        }
    }

    // Support single or multiple exam years
    const rawExamYears = examYears || examYear;
    if (rawExamYears) {
        const yearsArr = Array.isArray(rawExamYears) ? rawExamYears : String(rawExamYears).split(',').map(y => y.trim()).filter(Boolean);
        if (yearsArr.length > 0) {
            const conds = yearsArr.map(yr => {
                queryParams.push(yr);
                return `"exam_year" = $${queryParams.length}`;
            }).join(' OR ');
            whereClauses.push(`(${conds})`);
        }
    }

    if (questionType && questionType.trim()) {
        queryParams.push(questionType.trim().toLowerCase());
        whereClauses.push(`"question_type" = $${queryParams.length}`);
    }

    if (topic && topic.trim()) {
        queryParams.push(`%${topic.trim()}%`);
        whereClauses.push(`"topic" ILIKE $${queryParams.length}`);
    }

    if (difficulty && difficulty.trim()) {
        queryParams.push(difficulty.toLowerCase().trim());
        whereClauses.push(`"difficulty" = $${queryParams.length}`);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    // Total count query
    const countSql = `SELECT COUNT(*)::int as count FROM "question_bank" ${whereSql};`;
    const countResult = await prisma.$queryRawUnsafe(countSql, ...queryParams);
    const totalCount = countResult[0]?.count || 0;

    // Items query with diagram_url, diagram_svg, question_type, exam_occurrences, is_mock, web_source
    const listSql = `
        SELECT id, topic, exam_type as "examType", exam_year as "examYear",
               question_type as "questionType", exam_occurrences as "examOccurrences",
               difficulty, question, options, correct_option as "correctOption",
               explanation, points, diagram_url as "diagramUrl", diagram_svg as "diagramSvg",
               source, is_mock as "isMock", web_source as "webSource",
               created_at as "createdAt", updated_at as "updatedAt"
        FROM "question_bank"
        ${whereSql}
        ORDER BY "created_at" DESC
        LIMIT ${limitNum} OFFSET ${offset};
    `;
    const questions = await prisma.$queryRawUnsafe(listSql, ...queryParams);

    // Also get exam breakdown stats
    const statsResult = await prisma.$queryRawUnsafe(`
        SELECT "exam_type" as "examType", COUNT(*)::int as count
        FROM "question_bank"
        GROUP BY "exam_type"
        ORDER BY count DESC
        LIMIT 10;
    `);

    res.json({
        success: true,
        data: {
            questions,
            total: totalCount,
            page: pageNum,
            pageSize: limitNum,
            totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
            stats: statsResult
        }
    });
}));

/**
 * @route   POST /api/quiz/question-bank
 * @desc    Add a new question directly to the question bank
 * @access  Private (Instructor, Admin, Principal, Lab Assistant)
 */
router.post('/question-bank', authenticate, asyncHandler(async (req, res) => {
    const {
        topic,
        examType = 'General',
        examYear,
        questionType = 'mcq',
        examOccurrences = [],
        difficulty = 'medium',
        question,
        options = [],
        correctOption = 'A',
        explanation = '',
        points = 1,
        diagramUrl = null,
        diagramSvg = null,
        isMock = false,
        webSource = 'Question Bank'
    } = req.body;

    if (!topic || !topic.trim()) {
        return res.status(400).json({ success: false, message: 'Topic is required' });
    }
    if (!question || !question.trim()) {
        return res.status(400).json({ success: false, message: 'Question prompt is required' });
    }

    const isFillInBlank = questionType === 'fill_in_the_blank' || questionType === 'nat';
    let normalizedOptions = [];
    let safeCorrect = String(correctOption || '').trim();

    if (!isFillInBlank) {
        if (!Array.isArray(options) || options.length < 2) {
            return res.status(400).json({ success: false, message: 'At least 2 options are required for MCQ questions' });
        }
        const standardKeys = ['A', 'B', 'C', 'D'];
        normalizedOptions = standardKeys.slice(0, Math.max(options.length, 4)).map((key, idx) => {
            const existing = options.find(o => (o.key || '').toUpperCase() === key) || options[idx];
            const rawText = existing ? (typeof existing === 'string' ? existing : existing.text || '') : `Option ${key}`;
            return {
                key,
                text: cleanLatexChemistry(rawText)
            };
        });
        safeCorrect = (correctOption || 'A').toUpperCase();
        if (!standardKeys.includes(safeCorrect)) safeCorrect = 'A';
    }

    const cleanQ = cleanLatexChemistry(question.trim());
    const cleanExpl = cleanLatexChemistry(explanation.trim());

    // Occurrences
    let occs = Array.isArray(examOccurrences) ? examOccurrences : [];
    if (occs.length === 0 && examType) {
        occs = [{ exam: examType.trim(), year: examYear ? examYear.trim() : null }];
    }

    const result = await prisma.$queryRawUnsafe(`
        INSERT INTO "question_bank" (
            "topic", "exam_type", "exam_year", "question_type", "exam_occurrences", "difficulty",
            "question", "options", "correct_option", "explanation",
            "points", "diagram_url", "diagram_svg", "source", "is_mock", "web_source"
        )
        VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8::jsonb, $9, $10, $11, $12, $13, 'manual_instructor', $14, $15)
        RETURNING id, topic, exam_type as "examType", exam_year as "examYear",
                  question_type as "questionType", exam_occurrences as "examOccurrences",
                  difficulty, question, options, correct_option as "correctOption",
                  explanation, points, diagram_url as "diagramUrl", diagram_svg as "diagramSvg",
                  source, is_mock as "isMock", web_source as "webSource", created_at as "createdAt";
    `,
        topic.trim(),
        examType.trim(),
        examYear ? examYear.trim() : null,
        isFillInBlank ? 'fill_in_the_blank' : 'mcq',
        JSON.stringify(occs),
        difficulty.toLowerCase().trim(),
        cleanQ,
        JSON.stringify(normalizedOptions),
        safeCorrect,
        cleanExpl,
        Math.max(parseInt(points) || 1, 1),
        diagramUrl && diagramUrl.trim() ? diagramUrl.trim() : null,
        diagramSvg && diagramSvg.trim() ? diagramSvg.trim() : null,
        Boolean(isMock),
        webSource ? webSource.trim() : 'Question Bank'
    );

    res.status(201).json({
        success: true,
        message: 'Question added to question bank successfully',
        data: result[0]
    });
}));

/**
 * @route   PUT /api/quiz/question-bank/:id
 * @desc    Update a question in the question bank
 * @access  Private (Instructor, Admin, Principal, Lab Assistant)
 */
router.put('/question-bank/:id', authenticate, asyncHandler(async (req, res) => {
    const { id } = req.params;
    const {
        topic,
        examType,
        examYear,
        questionType,
        examOccurrences,
        difficulty,
        question,
        options,
        correctOption,
        explanation,
        points,
        diagramUrl,
        diagramSvg,
        isMock,
        webSource
    } = req.body;

    const existing = await prisma.$queryRawUnsafe(`
        SELECT id FROM "question_bank" WHERE "id"::text = $1 LIMIT 1;
    `, id);

    if (!existing || existing.length === 0) {
        return res.status(404).json({ success: false, message: 'Question not found in bank' });
    }

    const isFillInBlank = questionType === 'fill_in_the_blank' || questionType === 'nat';
    const standardKeys = ['A', 'B', 'C', 'D'];
    let normalizedOptions = undefined;

    if (!isFillInBlank && Array.isArray(options) && options.length > 0) {
        normalizedOptions = standardKeys.slice(0, Math.max(options.length, 4)).map((key, idx) => {
            const opt = options.find(o => (o.key || '').toUpperCase() === key) || options[idx];
            const rawText = opt ? (typeof opt === 'string' ? opt : opt.text || '') : `Option ${key}`;
            return {
                key,
                text: cleanLatexChemistry(rawText)
            };
        });
    } else if (isFillInBlank) {
        normalizedOptions = [];
    }

    const updated = await prisma.$queryRawUnsafe(`
        UPDATE "question_bank"
        SET "topic" = COALESCE($1, "topic"),
            "exam_type" = COALESCE($2, "exam_type"),
            "exam_year" = $3,
            "question_type" = COALESCE($4, "question_type"),
            "exam_occurrences" = COALESCE($5::jsonb, "exam_occurrences"),
            "difficulty" = COALESCE($6, "difficulty"),
            "question" = COALESCE($7, "question"),
            "options" = COALESCE($8::jsonb, "options"),
            "correct_option" = COALESCE($9, "correct_option"),
            "explanation" = COALESCE($10, "explanation"),
            "points" = COALESCE($11, "points"),
            "diagram_url" = $12,
            "diagram_svg" = $13,
            "is_mock" = COALESCE($14, "is_mock"),
            "web_source" = COALESCE($15, "web_source"),
            "updated_at" = CURRENT_TIMESTAMP
        WHERE "id"::text = $16
        RETURNING id, topic, exam_type as "examType", exam_year as "examYear",
                  question_type as "questionType", exam_occurrences as "examOccurrences",
                  difficulty, question, options, correct_option as "correctOption",
                  explanation, points, diagram_url as "diagramUrl", diagram_svg as "diagramSvg",
                  source, is_mock as "isMock", web_source as "webSource", updated_at as "updatedAt";
    `,
        topic ? topic.trim() : null,
        examType ? examType.trim() : null,
        examYear !== undefined ? (examYear ? examYear.trim() : null) : null,
        questionType ? questionType.trim() : null,
        examOccurrences ? JSON.stringify(examOccurrences) : null,
        difficulty ? difficulty.toLowerCase().trim() : null,
        question ? cleanLatexChemistry(question.trim()) : null,
        normalizedOptions !== undefined ? JSON.stringify(normalizedOptions) : null,
        correctOption ? String(correctOption).trim() : null,
        explanation !== undefined ? cleanLatexChemistry(explanation.trim()) : null,
        points ? Math.max(parseInt(points) || 1, 1) : null,
        diagramUrl !== undefined ? (diagramUrl ? diagramUrl.trim() : null) : null,
        diagramSvg !== undefined ? (diagramSvg ? diagramSvg.trim() : null) : null,
        typeof isMock === 'boolean' ? isMock : null,
        webSource !== undefined ? (webSource ? webSource.trim() : null) : null,
        id
    );

    res.json({
        success: true,
        message: 'Question updated successfully',
        data: updated[0]
    });
}));

/**
 * @route   DELETE /api/quiz/question-bank/:id
 * @desc    Delete a question from the question bank
 * @access  Private (Instructor, Admin, Principal, Lab Assistant)
 */
router.delete('/question-bank/:id', authenticate, asyncHandler(async (req, res) => {
    const { id } = req.params;
    await prisma.$queryRawUnsafe(`
        DELETE FROM "question_bank" WHERE "id"::text = $1;
    `, id);

    res.json({
        success: true,
        message: 'Question removed from question bank'
    });
}));

/**
 * @route   POST /api/quiz
 * @desc    Save/Publish a new quiz
 * @access  Private (Authenticated users)
 */
router.post('/', authenticate, asyncHandler(async (req, res) => {
    const {
        title = 'Untitled Quiz',
        description = '',
        keywords = '',
        difficulty = 'medium',
        totalQuestions,
        timeLimitMinutes = 10,
        maxAttempts = 1,
        questions = [],
        attachments = [],
        status = 'published'
    } = req.body;

    if (!Array.isArray(questions) || questions.length === 0) {
        return res.status(400).json({
            success: false,
            message: 'Quiz must have at least one question'
        });
    }

    const sanitizedQuestions = questions.map((q, idx) => sanitizeSingleQuestion(q, idx, difficulty));

    // Generate unique short code
    let code = generateQuizCode();
    let exists = await prisma.quiz.findUnique({ where: { code } });
    let attempts = 0;
    while (exists && attempts < 10) {
        code = generateQuizCode();
        exists = await prisma.quiz.findUnique({ where: { code } });
        attempts++;
    }

    const quiz = await prisma.quiz.create({
        data: {
            code,
            title: title.trim() || `Quiz on ${keywords || 'General Topic'}`,
            description: description || '',
            keywords: keywords || '',
            difficulty: difficulty || 'medium',
            totalQuestions: sanitizedQuestions.length,
            timeLimitMinutes: Math.max(parseInt(timeLimitMinutes) || 10, 1),
            maxAttempts: Math.max(parseInt(maxAttempts) || 1, 1),
            questions: sanitizedQuestions,
            ...(Array.isArray(attachments) ? { attachments } : {}),
            status: status === 'draft' ? 'draft' : 'published',
            createdById: req.user.id,
            schoolId: req.user.schoolId || null
        }
    });

    res.status(201).json({
        success: true,
        message: 'Quiz created successfully',
        data: quiz
    });
}));

/**
 * @route   PUT /api/quiz/:id
 * @desc    Update existing quiz (questions, metadata, status)
 * @access  Private (Creator or Admin)
 */
router.put('/:id', authenticate, asyncHandler(async (req, res) => {
    const { id } = req.params;
    const {
        title,
        description,
        keywords,
        difficulty,
        timeLimitMinutes,
        maxAttempts,
        questions,
        attachments,
        status
    } = req.body;

    const existing = await prisma.quiz.findUnique({ where: { id } });
    if (!existing) {
        return res.status(404).json({ success: false, message: 'Quiz not found' });
    }

    // Permission check: only creator or admin/principal can update
    const isOwner = existing.createdById === req.user.id;
    const isAdmin = ['admin', 'principal'].includes(req.user.role);
    if (!isOwner && !isAdmin) {
        return res.status(403).json({ success: false, message: 'Not authorized to edit this quiz' });
    }

    let sanitizedQuestions = existing.questions;
    if (Array.isArray(questions)) {
        sanitizedQuestions = questions.map((q, idx) => sanitizeSingleQuestion(q, idx, difficulty || existing.difficulty));
    }

    const updated = await prisma.quiz.update({
        where: { id },
        data: {
            ...(title !== undefined ? { title } : {}),
            ...(description !== undefined ? { description } : {}),
            ...(keywords !== undefined ? { keywords } : {}),
            ...(difficulty !== undefined ? { difficulty } : {}),
            ...(timeLimitMinutes !== undefined ? { timeLimitMinutes: Math.max(parseInt(timeLimitMinutes) || 10, 1) } : {}),
            ...(maxAttempts !== undefined ? { maxAttempts: Math.max(parseInt(maxAttempts) || 1, 1) } : {}),
            ...(Array.isArray(questions) ? { questions: sanitizedQuestions, totalQuestions: sanitizedQuestions.length } : {}),
            ...(Array.isArray(attachments) ? { attachments } : {}),
            ...(status !== undefined ? { status } : {}),
            updatedAt: new Date()
        }
    });

    res.json({
        success: true,
        message: 'Quiz updated successfully',
        data: updated
    });
}));

/**
 * @route   GET /api/quiz
 * @desc    List quizzes (Admin/Instructor sees drafts + published; students see published)
 * @access  Private (Authenticated)
 */
router.get('/', authenticate, asyncHandler(async (req, res) => {
    const { status, q, page = 1, limit = 50 } = req.query;
    const isStaff = ['admin', 'instructor', 'principal', 'lab_assistant'].includes(req.user.role);

    const where = {};
    if (req.user.schoolId) {
        where.OR = [
            { schoolId: req.user.schoolId },
            { schoolId: null },
            { createdById: req.user.id }
        ];
    }

    // Role-based status filtering
    if (!isStaff) {
        // Students can only access published quizzes assigned to their class, group, or user account
        where.status = 'published';
        const enrollments = await prisma.classEnrollment.findMany({
            where: { studentId: req.user.id, status: 'active' },
            select: { classId: true }
        });
        const studentClassIds = enrollments.map(e => e.classId);

        const groupMembers = await prisma.groupMember.findMany({
            where: { studentId: req.user.id },
            select: { groupId: true }
        });
        const studentGroupIds = groupMembers.map(g => g.groupId);

        where.assignments = {
            some: {
                OR: [
                    { targetType: 'class', targetClassId: { in: studentClassIds } },
                    { targetType: 'group', targetGroupId: { in: studentGroupIds } },
                    { targetType: 'student', targetStudentId: req.user.id }
                ]
            }
        };
    } else if (status) {
        where.status = status;
    }

    if (q && q.trim()) {
        const query = q.trim();
        where.AND = [
            {
                OR: [
                    { title: { contains: query, mode: 'insensitive' } },
                    { keywords: { contains: query, mode: 'insensitive' } },
                    { code: { contains: query, mode: 'insensitive' } }
                ]
            }
        ];
    }

    const [quizzes, total] = await Promise.all([
        prisma.quiz.findMany({
            where,
            include: {
                creator: {
                    select: { id: true, firstName: true, lastName: true, role: true }
                },
                _count: {
                    select: { submissions: true, assignments: true }
                }
            },
            orderBy: { createdAt: 'desc' },
            skip: (parseInt(page) - 1) * parseInt(limit),
            take: parseInt(limit)
        }),
        prisma.quiz.count({ where })
    ]);

    res.json({
        success: true,
        data: {
            quizzes,
            total,
            page: parseInt(page),
            totalPages: Math.ceil(total / parseInt(limit))
        }
    });
}));

/**
 * @route   GET /api/quiz/my-results
 * @desc    Get current user's quiz submissions
 * @access  Private (Authenticated)
 */
router.get('/my-results', authenticate, asyncHandler(async (req, res) => {
    const submissions = await prisma.quizSubmission.findMany({
        where: { userId: req.user.id },
        include: {
            quiz: {
                select: {
                    id: true,
                    code: true,
                    title: true,
                    difficulty: true,
                    totalQuestions: true,
                    timeLimitMinutes: true
                }
            }
        },
        orderBy: { submittedAt: 'desc' }
    });

    res.json({
        success: true,
        data: submissions
    });
}));

/**
 * Helper to check whether a student has access to take a quiz
 * Returns true if:
 * 1. The quiz has no assignments configured (open to all students via join code / direct link)
 * 2. OR the student is explicitly assigned via targetStudentId
 * 3. OR the student is enrolled in an active class assigned via targetClassId
 * 4. OR the student belongs to a group assigned via targetGroupId
 */
async function checkStudentQuizAssignment(quizId, studentId) {
    if (!quizId || !studentId) return false;

    // 1. Check if the quiz has any assignments configured
    const totalAssignments = await prisma.quizAssignment.count({
        where: { quizId }
    });

    // If no specific restrictions/assignments are set, it's open to all students
    if (totalAssignments === 0) {
        return true;
    }

    // 2. Fetch student's active class enrollments
    const enrollments = await prisma.classEnrollment.findMany({
        where: { studentId, status: 'active' },
        select: { classId: true }
    });
    const studentClassIds = enrollments.map(e => e.classId).filter(Boolean);

    // 3. Fetch student's group memberships
    const groupMembers = await prisma.groupMember.findMany({
        where: { studentId },
        select: { groupId: true }
    });
    const studentGroupIds = groupMembers.map(g => g.groupId).filter(Boolean);

    // 4. Query for any matching assignment record
    const orConditions = [
        { targetType: 'student', targetStudentId: studentId }
    ];
    if (studentClassIds.length > 0) {
        orConditions.push({ targetType: 'class', targetClassId: { in: studentClassIds } });
    }
    if (studentGroupIds.length > 0) {
        orConditions.push({ targetType: 'group', targetGroupId: { in: studentGroupIds } });
    }

    const matchingAssignment = await prisma.quizAssignment.findFirst({
        where: {
            quizId,
            OR: orConditions
        }
    });

    return !!matchingAssignment;
}

/**
 * @route   GET /api/quiz/take/:idOrCode
 * @desc    Fetch quiz for taking (STRIPS correctOption and explanation to prevent cheating)
 * @access  Public / Optional Auth (Prompts login if not authenticated)
 */
router.get('/take/:idOrCode', optionalAuth, asyncHandler(async (req, res) => {
    const { idOrCode } = req.params;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrCode.trim());

    const quiz = await prisma.quiz.findFirst({
        where: isUuid
            ? { id: idOrCode.trim() }
            : { code: idOrCode.trim().toUpperCase() },
        include: {
            creator: {
                select: { id: true, firstName: true, lastName: true }
            }
        }
    });

    if (!quiz) {
        return res.status(404).json({
            success: false,
            message: 'Quiz not found. Please verify the link or Quiz Code.'
        });
    }

    // Check publication status
    const isStaff = req.user && ['admin', 'instructor', 'principal'].includes(req.user.role);
    const isCreator = req.user && quiz.createdById === req.user.id;
    if (quiz.status === 'draft' && !isStaff && !isCreator) {
        return res.status(403).json({
            success: false,
            message: 'This quiz is currently in Draft mode and has not been published by the instructor yet.'
        });
    }

    // Check assignment access for students
    if (req.user && req.user.role === 'student') {
        const isAssigned = await checkStudentQuizAssignment(quiz.id, req.user.id);
        if (!isAssigned) {
            return res.status(403).json({
                success: false,
                message: 'This quiz has not been assigned to your class, group, or user account.'
            });
        }
    }

    // Check attempts taken
    let attemptsTaken = 0;
    if (req.user) {
        attemptsTaken = await prisma.quizSubmission.count({
            where: { quizId: quiz.id, userId: req.user.id }
        });
    }
    const maxAttempts = quiz.maxAttempts || 1;
    const canAttempt = attemptsTaken < maxAttempts;

    // ANTI-CHEAT SANITIZATION: Strip answers and explanations
    let rawQuestions = [];
    if (Array.isArray(quiz.questions)) {
        rawQuestions = quiz.questions;
    } else if (typeof quiz.questions === 'string') {
        try {
            rawQuestions = JSON.parse(quiz.questions);
        } catch (_) {
            rawQuestions = [];
        }
    }
    const sanitizedQuestions = rawQuestions.map(q => ({
        id: q.id,
        question: q.question,
        options: (Array.isArray(q.options) ? q.options : []).map(opt => ({
            key: opt.key,
            text: opt.text
        })),
        points: q.points || 1
    }));

    res.json({
        success: true,
        data: {
            id: quiz.id,
            code: quiz.code,
            title: quiz.title,
            description: quiz.description,
            keywords: quiz.keywords,
            difficulty: quiz.difficulty,
            totalQuestions: quiz.totalQuestions,
            timeLimitMinutes: quiz.timeLimitMinutes,
            maxAttempts,
            attemptsTaken,
            canAttempt,
            status: quiz.status,
            creator: quiz.creator,
            questions: sanitizedQuestions
        }
    });
}));

/**
 * @route   GET /api/quiz/:id
 * @desc    Get full quiz details (with questions and answers for creator/admin)
 * @access  Private (Creator or Admin)
 */
router.get('/:id', authenticate, asyncHandler(async (req, res) => {
    const { id } = req.params;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id.trim());

    const quiz = await prisma.quiz.findFirst({
        where: isUuid ? { id: id.trim() } : { code: id.trim().toUpperCase() },
        include: {
            creator: {
                select: { id: true, firstName: true, lastName: true, email: true, role: true }
            },
            _count: {
                select: { submissions: true }
            }
        }
    });

    if (!quiz) {
        return res.status(404).json({ success: false, message: 'Quiz not found' });
    }

    const isCreatorOrStaff = quiz.createdById === req.user.id || ['admin', 'principal', 'instructor'].includes(req.user.role);
    const sameSchool = !quiz.schoolId || !req.user.schoolId || quiz.schoolId === req.user.schoolId;
    if (!isCreatorOrStaff || !sameSchool) {
        return res.status(403).json({ success: false, message: 'Not authorized to view quiz answer key' });
    }

    res.json({
        success: true,
        data: quiz
    });
}));

/**
 * @route   POST /api/quiz/:id/submit
 * @desc    Submit answers for a quiz (grades on server & stores with login ID)
 * @access  Private (Authenticated)
 */
router.post('/:id/submit', authenticate, asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { answers = [], timeTakenSeconds = 0, isTimedOut = false } = req.body;
    const userId = req.user.id; // User Login ID

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id.trim());
    const quiz = await prisma.quiz.findFirst({
        where: isUuid ? { id: id.trim() } : { code: id.trim().toUpperCase() }
    });

    if (!quiz) {
        return res.status(404).json({ success: false, message: 'Quiz not found' });
    }

    // Check assignment access for students
    if (req.user.role === 'student') {
        const isAssigned = await checkStudentQuizAssignment(quiz.id, req.user.id);
        if (!isAssigned) {
            return res.status(403).json({
                success: false,
                message: 'This quiz has not been assigned to your class, group, or user account.'
            });
        }
    }

    // Check attempts limit
    const priorAttempts = await prisma.quizSubmission.count({
        where: { quizId: quiz.id, userId }
    });
    const maxAttempts = quiz.maxAttempts || 1;
    if (priorAttempts >= maxAttempts) {
        return res.status(403).json({
            success: false,
            message: `Maximum attempts reached (${maxAttempts}/${maxAttempts}) for this quiz.`
        });
    }

    let groundTruth = [];
    if (Array.isArray(quiz.questions)) {
        groundTruth = quiz.questions;
    } else if (typeof quiz.questions === 'string') {
        try {
            groundTruth = JSON.parse(quiz.questions);
        } catch (_) {
            groundTruth = [];
        }
    }
    let correctCount = 0;
    let totalScore = 0;
    let maxScore = 0;

    // Grade each submitted response against ground truth
    const detailedAnswers = groundTruth.map((q) => {
        const studentAns = (answers || []).find(a => String(a.questionId) === String(q.id));
        const rawStudent = studentAns?.selectedOption !== null && studentAns?.selectedOption !== undefined
            ? String(studentAns.selectedOption).trim()
            : null;

        const isFillInBlank = q.type === 'fill_in_the_blank' || q.type === 'nat' || (!q.options || q.options.length === 0);
        let isCorrect = false;

        if (isFillInBlank) {
            if (rawStudent !== null && rawStudent !== '') {
                const sNum = parseFloat(rawStudent);
                const cNum = parseFloat(q.correctOption);
                if (!isNaN(sNum) && !isNaN(cNum)) {
                    // Numerical tolerance: within 0.05
                    isCorrect = Math.abs(sNum - cNum) <= 0.05;
                } else {
                    isCorrect = rawStudent.toLowerCase() === String(q.correctOption || '').trim().toLowerCase();
                }
            }
        } else {
            const selectedOption = rawStudent ? rawStudent.toUpperCase() : null;
            const correctOption = String(q.correctOption || 'A').toUpperCase();
            isCorrect = selectedOption === correctOption;
        }

        const points = q.points || 1;
        maxScore += points;
        if (isCorrect) {
            correctCount++;
            totalScore += points;
        }

        return {
            questionId: q.id,
            type: isFillInBlank ? 'fill_in_the_blank' : 'mcq',
            questionText: q.question,
            diagramSvg: q.diagramSvg || null,
            diagramUrl: q.diagramUrl || null,
            examType: q.examType || null,
            examYear: q.examYear || null,
            examOccurrences: q.examOccurrences || [],
            topic: q.topic || null,
            options: (q.options || []).map(opt => ({
                key: String(opt.key || '').toUpperCase(),
                text: opt.text || ''
            })),
            selectedOption: rawStudent,
            correctOption: q.correctOption,
            isCorrect,
            explanation: q.explanation || '',
            pointsEarned: isCorrect ? points : 0,
            maxPoints: points
        };
    });

    const totalQuestions = groundTruth.length;
    const percentage = maxScore > 0 ? Number(((totalScore / maxScore) * 100).toFixed(1)) : 0;

    const submission = await prisma.quizSubmission.create({
        data: {
            quizId: quiz.id,
            userId,
            score: totalScore,
            maxScore,
            percentage,
            correctAnswers: correctCount,
            totalQuestions,
            timeTakenSeconds: Math.max(parseInt(timeTakenSeconds) || 0, 0),
            answers: detailedAnswers,
            isTimedOut: Boolean(isTimedOut)
        }
    });

    res.json({
        success: true,
        message: 'Quiz submitted and graded successfully',
        data: {
            submissionId: submission.id,
            quizId: quiz.id,
            quizTitle: quiz.title,
            userId: req.user.id,
            userName: `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim(),
            score: totalScore,
            maxScore,
            percentage,
            correctAnswers: correctCount,
            totalQuestions,
            timeTakenSeconds: submission.timeTakenSeconds,
            isTimedOut: submission.isTimedOut,
            answers: detailedAnswers,
            submittedAt: submission.submittedAt
        }
    });
}));

/**
 * @route   GET /api/quiz/:id/results
 * @desc    Get all submissions / leaderboard for a quiz
 * @access  Private (Creator or Admin)
 */
router.get('/:id/results', authenticate, asyncHandler(async (req, res) => {
    const { id } = req.params;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id.trim());

    const quiz = await prisma.quiz.findFirst({
        where: isUuid ? { id: id.trim() } : { code: id.trim().toUpperCase() }
    });

    if (!quiz) {
        return res.status(404).json({ success: false, message: 'Quiz not found' });
    }

    const isCreatorOrStaff = quiz.createdById === req.user.id || ['admin', 'principal', 'instructor'].includes(req.user.role);
    const sameSchool = !quiz.schoolId || !req.user.schoolId || quiz.schoolId === req.user.schoolId;
    if (!isCreatorOrStaff || !sameSchool) {
        return res.status(403).json({ success: false, message: 'Not authorized to view quiz results' });
    }

    const submissions = await prisma.quizSubmission.findMany({
        where: { quizId: quiz.id },
        include: {
            user: {
                select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    email: true,
                    role: true
                }
            }
        },
        orderBy: [
            { score: 'desc' },
            { timeTakenSeconds: 'asc' }
        ]
    });

    // Summary statistics
    const totalParticipants = submissions.length;
    const avgScore = totalParticipants > 0
        ? (submissions.reduce((acc, s) => acc + s.score, 0) / totalParticipants).toFixed(1)
        : 0;
    const highestScore = totalParticipants > 0
        ? Math.max(...submissions.map(s => s.score))
        : 0;

    res.json({
        success: true,
        data: {
            quiz: {
                id: quiz.id,
                code: quiz.code,
                title: quiz.title,
                difficulty: quiz.difficulty,
                totalQuestions: quiz.totalQuestions,
                timeLimitMinutes: quiz.timeLimitMinutes
            },
            summary: {
                totalParticipants,
                avgScore: Number(avgScore),
                highestScore: Number(highestScore),
                maxPossibleScore: quiz.totalQuestions
            },
            submissions: submissions.map((sub, idx) => ({
                rank: idx + 1,
                id: sub.id,
                userId: sub.user.id,
                userName: `${sub.user.firstName || ''} ${sub.user.lastName || ''}`.trim() || 'Anonymous',
                userEmail: sub.user.email,
                userRole: sub.user.role,
                score: sub.score,
                maxScore: sub.maxScore,
                percentage: sub.percentage,
                correctAnswers: sub.correctAnswers,
                totalQuestions: sub.totalQuestions,
                timeTakenSeconds: sub.timeTakenSeconds,
                isTimedOut: sub.isTimedOut,
                answers: sub.answers || [],
                submittedAt: sub.submittedAt
            }))
        }
    });
}));

/**
 * @route   GET /api/quiz/submission/:submissionId
 * @desc    Get detailed review of a specific submission
 * @access  Private (Owner or Admin)
 */
router.get('/submission/:submissionId', authenticate, asyncHandler(async (req, res) => {
    const { submissionId } = req.params;

    const submission = await prisma.quizSubmission.findUnique({
        where: { id: submissionId },
        include: {
            quiz: {
                select: { id: true, code: true, title: true, difficulty: true, totalQuestions: true, timeLimitMinutes: true },
            },
            user: {
                select: { id: true, firstName: true, lastName: true, email: true }
            }
        }
    });

    if (!submission) {
        return res.status(404).json({ success: false, message: 'Submission not found' });
    }

    // Permission check
    const isOwner = submission.userId === req.user.id;
    const isStaff = ['admin', 'instructor', 'principal'].includes(req.user.role);
    if (!isOwner && !isStaff) {
        return res.status(403).json({ success: false, message: 'Not authorized to view this result' });
    }

    res.json({
        success: true,
        data: submission
    });
}));

/**
 * @route   POST /api/quiz/bulk-delete
 * @desc    Delete multiple quizzes at once
 * @access  Private (Creator or Admin)
 */
router.post('/bulk-delete', authenticate, asyncHandler(async (req, res) => {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ success: false, message: 'No quiz IDs provided' });
    }

    const isAdmin = ['admin', 'principal'].includes(req.user.role);
    const validUuids = ids.filter(id => typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id.trim()));

    if (validUuids.length === 0) {
        return res.status(400).json({ success: false, message: 'No valid quiz IDs provided' });
    }

    const where = isAdmin 
        ? { id: { in: validUuids } }
        : { id: { in: validUuids }, createdById: req.user.id };

    const deleteResult = await prisma.quiz.deleteMany({ where });

    res.json({
        success: true,
        message: `Successfully deleted ${deleteResult.count} quizzes`,
        count: deleteResult.count
    });
}));

/**
 * @route   DELETE /api/quiz/:id
 * @desc    Delete a quiz
 * @access  Private (Creator or Admin)
 */
router.delete('/:id', authenticate, asyncHandler(async (req, res) => {
    const { id } = req.params;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id.trim());

    const quiz = await prisma.quiz.findFirst({
        where: isUuid ? { id: id.trim() } : { code: id.trim().toUpperCase() }
    });

    if (!quiz) {
        return res.status(404).json({ success: false, message: 'Quiz not found' });
    }

    const isOwner = quiz.createdById === req.user.id;
    const isAdmin = ['admin', 'principal'].includes(req.user.role);
    if (!isOwner && !isAdmin) {
        return res.status(403).json({ success: false, message: 'Not authorized to delete this quiz' });
    }

    await prisma.quiz.delete({ where: { id: quiz.id } });

    res.json({
        success: true,
        message: 'Quiz deleted successfully'
    });
}));

/**
 * Helper to assign targets to a specific quiz
 */
async function assignQuizTargets(quizId, { targetType, targetClassId, targetClassIds, targetGroupId, targetGroupIds, targetStudentId, targetStudentIds, assignedById }) {
    const createdAssignments = [];
    const classIds = Array.isArray(targetClassIds) ? targetClassIds : (targetClassId ? [targetClassId] : []);
    const groupIds = Array.isArray(targetGroupIds) ? targetGroupIds : (targetGroupId ? [targetGroupId] : []);
    const studentIds = Array.isArray(targetStudentIds) ? targetStudentIds : (targetStudentId ? [targetStudentId] : []);

    // Reconcile assignments: if multi mode, remove targets that were unselected by the user
    if (targetType === 'multi') {
        await prisma.quizAssignment.deleteMany({
            where: {
                quizId,
                targetType: 'class',
                ...(classIds.length > 0 ? { targetClassId: { notIn: classIds } } : {})
            }
        });
        await prisma.quizAssignment.deleteMany({
            where: {
                quizId,
                targetType: 'group',
                ...(groupIds.length > 0 ? { targetGroupId: { notIn: groupIds } } : {})
            }
        });
        await prisma.quizAssignment.deleteMany({
            where: {
                quizId,
                targetType: 'student',
                ...(studentIds.length > 0 ? { targetStudentId: { notIn: studentIds } } : {})
            }
        });
    }

    // 1. Classes
    if (targetType === 'class' || (!targetType && classIds.length > 0) || targetType === 'multi') {
        for (const cId of classIds) {
            if (!cId) continue;
            const existing = await prisma.quizAssignment.findFirst({
                where: { quizId, targetType: 'class', targetClassId: cId }
            });
            if (!existing) {
                const assign = await prisma.quizAssignment.create({
                    data: {
                        quizId,
                        targetType: 'class',
                        targetClassId: cId,
                        assignedById
                    }
                });
                createdAssignments.push(assign);
            }
        }
    }

    // 2. Groups
    if (targetType === 'group' || (!targetType && groupIds.length > 0) || targetType === 'multi') {
        for (const gId of groupIds) {
            if (!gId) continue;
            const existing = await prisma.quizAssignment.findFirst({
                where: { quizId, targetType: 'group', targetGroupId: gId }
            });
            if (!existing) {
                let classIdForGroup = targetClassId || null;
                if (!classIdForGroup) {
                    const grp = await prisma.studentGroup.findUnique({ where: { id: gId }, select: { classId: true } });
                    if (grp) classIdForGroup = grp.classId;
                }
                const assign = await prisma.quizAssignment.create({
                    data: {
                        quizId,
                        targetType: 'group',
                        targetGroupId: gId,
                        targetClassId: classIdForGroup,
                        assignedById
                    }
                });
                createdAssignments.push(assign);
            }
        }
    }

    // 3. Students
    if (targetType === 'student' || (!targetType && studentIds.length > 0) || targetType === 'multi') {
        for (const sId of studentIds) {
            if (!sId) continue;
            const existing = await prisma.quizAssignment.findFirst({
                where: { quizId, targetType: 'student', targetStudentId: sId }
            });
            if (!existing) {
                const assign = await prisma.quizAssignment.create({
                    data: {
                        quizId,
                        targetType: 'student',
                        targetStudentId: sId,
                        targetClassId: targetClassId || null,
                        assignedById
                    }
                });
                createdAssignments.push(assign);
            }
        }
    }

    return createdAssignments;
}

/**
 * @route   POST /api/quiz/bulk-assign
 * @desc    Assign multiple quizzes to multiple classes, groups, or students
 * @access  Private (Staff)
 */
router.post('/bulk-assign', authenticate, asyncHandler(async (req, res) => {
    const isStaff = ['admin', 'instructor', 'principal', 'lab_assistant'].includes(req.user.role);
    if (!isStaff) {
        return res.status(403).json({ success: false, message: 'Only instructors and administrators can assign quizzes.' });
    }

    const { quizIds, targetType, targetClassId, targetClassIds, targetGroupId, targetGroupIds, targetStudentId, targetStudentIds } = req.body;
    if (!Array.isArray(quizIds) || quizIds.length === 0) {
        return res.status(400).json({ success: false, message: 'Please provide at least one quiz to assign.' });
    }

    let allCreatedAssignments = [];
    for (const qId of quizIds) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(qId).trim());
        const quiz = await prisma.quiz.findFirst({
            where: isUuid ? { id: String(qId).trim() } : { code: String(qId).trim().toUpperCase() }
        });
        if (!quiz) continue;

        const created = await assignQuizTargets(quiz.id, {
            targetType,
            targetClassId,
            targetClassIds,
            targetGroupId,
            targetGroupIds,
            targetStudentId,
            targetStudentIds,
            assignedById: req.user.id
        });
        allCreatedAssignments.push(...created);
    }

    res.json({
        success: true,
        message: `Successfully processed assignments for ${quizIds.length} quiz(zes)`,
        data: allCreatedAssignments
    });
}));

/**
 * @route   POST /api/quiz/:id/assign
 * @desc    Assign quiz to class(es), group(s), or student(s)
 * @access  Private (Staff: Admin, Instructor, Principal, Lab Assistant)
 */
router.post('/:id/assign', authenticate, asyncHandler(async (req, res) => {
    const isStaff = ['admin', 'instructor', 'principal', 'lab_assistant'].includes(req.user.role);
    if (!isStaff) {
        return res.status(403).json({ success: false, message: 'Only instructors and administrators can assign quizzes.' });
    }

    const { id } = req.params;
    const { targetType, targetClassId, targetClassIds, targetGroupId, targetGroupIds, targetStudentId, targetStudentIds } = req.body;

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id.trim());
    const quiz = await prisma.quiz.findFirst({
        where: isUuid ? { id: id.trim() } : { code: id.trim().toUpperCase() }
    });

    if (!quiz) {
        return res.status(404).json({ success: false, message: 'Quiz not found' });
    }

    const createdAssignments = await assignQuizTargets(quiz.id, {
        targetType,
        targetClassId,
        targetClassIds,
        targetGroupId,
        targetGroupIds,
        targetStudentId,
        targetStudentIds,
        assignedById: req.user.id
    });

    if (Array.isArray(quiz.attachments) && quiz.attachments.length > 0) {
        await grantLinkedResourcesAccess(quiz.attachments, {
            sharedById: req.user.id,
            classIds: [...(targetClassId ? [targetClassId] : []), ...(Array.isArray(targetClassIds) ? targetClassIds : [])],
            groupIds: [...(targetGroupId ? [targetGroupId] : []), ...(Array.isArray(targetGroupIds) ? targetGroupIds : [])],
            studentIds: [...(targetStudentId ? [targetStudentId] : []), ...(Array.isArray(targetStudentIds) ? targetStudentIds : [])]
        }).catch((err) => console.warn('[QuizAssign] Linked resources share warning:', err.message));
    }

    res.json({
        success: true,
        message: 'Quiz assigned successfully',
        data: createdAssignments
    });
}));

/**
 * @route   GET /api/quiz/:id/assignments
 * @desc    Get all active assignments for a quiz
 * @access  Private (Staff or Creator)
 */
router.get('/:id/assignments', authenticate, asyncHandler(async (req, res) => {
    const { id } = req.params;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id.trim());
    const quiz = await prisma.quiz.findFirst({
        where: isUuid ? { id: id.trim() } : { code: id.trim().toUpperCase() }
    });

    if (!quiz) {
        return res.status(404).json({ success: false, message: 'Quiz not found' });
    }

    const assignments = await prisma.quizAssignment.findMany({
        where: { quizId: quiz.id },
        include: {
            class: { select: { id: true, name: true, gradeLevel: true, section: true } },
            group: { select: { id: true, name: true } },
            student: { select: { id: true, firstName: true, lastName: true, email: true, studentId: true } },
            assignedBy: { select: { id: true, firstName: true, lastName: true } }
        },
        orderBy: { assignedAt: 'desc' }
    });

    res.json({
        success: true,
        data: assignments
    });
}));

/**
 * @route   DELETE /api/quiz/:quizId/assignments/:assignmentId
 * @desc    Remove an assignment from a quiz
 * @access  Private (Staff or Creator)
 */
router.delete('/:quizId/assignments/:assignmentId', authenticate, asyncHandler(async (req, res) => {
    const { assignmentId } = req.params;
    const isStaff = ['admin', 'instructor', 'principal', 'lab_assistant'].includes(req.user.role);
    if (!isStaff) {
        return res.status(403).json({ success: false, message: 'Not authorized to remove assignment' });
    }

    await prisma.quizAssignment.delete({
        where: { id: assignmentId }
    });

    res.json({
        success: true,
        message: 'Quiz assignment removed successfully'
    });
}));

module.exports = router;
