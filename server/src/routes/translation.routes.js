const express = require('express');
const router = express.Router();
const prisma = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');

/**
 * @route   GET /api/translations
 * @desc    Fetch dynamic custom translation overrides stored in PostgreSQL Translation table
 * @access  Public / Optional lang filter
 */
router.get('/', asyncHandler(async (req, res) => {
    const lang = String(req.query.lang || req.localeContext?.language || 'en').trim().slice(0, 10);
    const prefix = req.query.ns ? `${String(req.query.ns).trim()}.` : null;

    let rows = [];
    try {
        rows = await prisma.translation.findMany({
            where: {
                languageCode: lang,
                ...(prefix ? { key: { startsWith: prefix } } : {})
            },
            orderBy: { key: 'asc' }
        });
    } catch {
        rows = [];
    }

    const overrides = {};
    rows.forEach((r) => {
        overrides[r.key] = r.value;
    });

    res.json({
        success: true,
        data: {
            languageCode: lang,
            count: rows.length,
            overrides,
            items: rows
        }
    });
}));

/**
 * @route   PUT /api/translations
 * @desc    Upsert custom UI terminology translation override (Admin/Principal)
 * @access  Private (Admin, Principal)
 */
router.put('/', authenticate, authorize('admin', 'principal'), asyncHandler(async (req, res) => {
    const { key, languageCode = 'en', value } = req.body;
    if (!key || typeof value !== 'string') {
        return res.status(400).json({ success: false, message: 'Translation key and value are required' });
    }

    const cleanKey = String(key).trim().slice(0, 255);
    const cleanLang = String(languageCode).trim().slice(0, 10);

    const record = await prisma.translation.upsert({
        where: {
            key_languageCode: {
                key: cleanKey,
                languageCode: cleanLang
            }
        },
        update: { value },
        create: {
            key: cleanKey,
            languageCode: cleanLang,
            value
        }
    });

    res.json({ success: true, data: record });
}));

/**
 * @route   DELETE /api/translations/:id
 * @desc    Remove a custom translation override
 * @access  Private (Admin, Principal)
 */
router.delete('/:id', authenticate, authorize('admin', 'principal'), asyncHandler(async (req, res) => {
    await prisma.translation.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Translation override removed' });
}));

module.exports = router;
