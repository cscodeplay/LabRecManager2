const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const prisma = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { uploadSingle } = require('../middleware/upload');

// Item types with their specific spec fields
const ITEM_TYPES = {
    pc: { label: 'Computer', specFields: ['processor', 'ram', 'storage', 'os', 'monitor'] },
    laptop: { label: 'Laptop', specFields: ['processor', 'ram', 'storage', 'os', 'screenSize', 'battery'] },
    tablet: { label: 'Tablet', specFields: ['processor', 'ram', 'storage', 'os', 'screenSize', 'battery'] },
    printer: { label: 'Printer', specFields: ['printType', 'paperSize', 'connectivity'] },
    router: { label: 'WiFi Router', specFields: ['speed', 'frequency', 'ports'] },
    speaker: { label: 'Speaker', specFields: ['power', 'channels'] },
    projector: { label: 'Projector', specFields: ['resolution', 'lumens', 'connectivity'] },
    chair: { label: 'Chair', specFields: ['material', 'color'] },
    table: { label: 'Computer Table', specFields: ['material', 'dimensions', 'color'] },
    interactive_panel: { label: 'Interactive Flat Panel / Smart Board', specFields: ['screenSize', 'touchTech', 'os', 'resolution'] },
    lab_equipment: { label: 'Lab Instrument / Equipment', specFields: ['instrumentType', 'measRange', 'accuracy', 'calibration'] },
    furniture: { label: 'Furniture / Fixtures', specFields: ['material', 'dimensions', 'color'] },
    other: { label: 'Other', specFields: [] }
};

const GEM_GOLDEN_PARAMETERS = {
    pc: {
        label: 'Desktop Computer / All-in-One (GeM Standard)',
        parameters: [
            { key: 'processorMake', label: 'Processor Make / Gen', default: 'Intel Core i5 (13th Gen or above) / AMD Ryzen 5' },
            { key: 'ram', label: 'RAM Size & Speed', default: '16 GB DDR5 4800 MHz (Expandable to 64GB)' },
            { key: 'storage', label: 'Primary Storage', default: '512 GB PCIe NVMe M.2 SSD' },
            { key: 'os', label: 'Operating System', default: 'Windows 11 Pro 64-bit Pre-activated / Ubuntu Linux LTS' },
            { key: 'display', label: 'Monitor / Display', default: '23.8 inch Full HD (1920x1080) IPS Anti-glare TCO Certified' },
            { key: 'graphics', label: 'Graphics', default: 'Integrated Intel UHD / Iris Xe Graphics' },
            { key: 'connectivity', label: 'Connectivity & Ports', default: 'Gigabit Ethernet, Wi-Fi 6, Bluetooth 5.2, 4x USB 3.2, HDMI/DP' },
            { key: 'certifications', label: 'Certifications', default: 'BIS, Energy Star, RoHS, ISO 9001, CE' },
            { key: 'warranty', label: 'OEM Warranty', default: '3 Years Comprehensive On-site OEM Warranty' }
        ]
    },
    laptop: {
        label: 'Laptop / Notebook (GeM Standard)',
        parameters: [
            { key: 'processorMake', label: 'Processor Make / Gen', default: 'Intel Core i5 (12th/13th Gen) / AMD Ryzen 5' },
            { key: 'ram', label: 'RAM Size', default: '16 GB DDR4/DDR5' },
            { key: 'storage', label: 'Storage', default: '512 GB NVMe SSD' },
            { key: 'display', label: 'Display Size & Resolution', default: '14.0 or 15.6 inch Full HD (1920x1080) IPS 250 nits' },
            { key: 'battery', label: 'Battery Capacity', default: '3-Cell 45Wh+ (Minimum 6-8 Hours Backup)' },
            { key: 'weight', label: 'Weight', default: '< 1.7 kg' },
            { key: 'os', label: 'Operating System', default: 'Windows 11 Home/Pro 64-bit' },
            { key: 'certifications', label: 'Certifications', default: 'BIS, Energy Star, EPEAT' },
            { key: 'warranty', label: 'Warranty', default: '1 to 3 Years Comprehensive On-site' }
        ]
    },
    interactive_panel: {
        label: 'Interactive Flat Panel Display / Smart Board (GeM Standard)',
        parameters: [
            { key: 'screenSize', label: 'Display Size & Resolution', default: '75 inch (190.5 cm) 4K UHD 3840x2160 D-LED' },
            { key: 'touchTech', label: 'Touch Technology', default: 'Zero-Gap 20-Point Multi-touch Infrared Sensing (1mm Accuracy)' },
            { key: 'glassProtection', label: 'Surface Glass', default: '4mm Toughened Anti-Glare 7H Mohs Hardness with Zero Optical Bonding' },
            { key: 'brightnessContrast', label: 'Brightness & Contrast', default: '400 cd/m² (nits), 4000:1 Static Contrast' },
            { key: 'builtinOS', label: 'Embedded Android OS', default: 'Android 13 / 14 with 8GB RAM + 128GB Internal Storage' },
            { key: 'opsPC', label: 'OPS PC Module', default: 'Intel Core i5, 16GB RAM, 256GB SSD, Windows 11 Pre-installed' },
            { key: 'audioMic', label: 'Audio & Mic Array', default: 'Dual 20W Front Speakers + 8-Array Beamforming Microphone' },
            { key: 'connectivity', label: 'Input / Output Ports', default: '3x HDMI 2.0 In, 1x HDMI Out, 2x USB-C (65W PD), 4x USB 3.0, Dual LAN RJ45, Wi-Fi 6' },
            { key: 'certifications', label: 'Certifications', default: 'BIS, CE, FCC, RoHS, ISO 9001, ISO 14001' },
            { key: 'warranty', label: 'Warranty', default: '3 Years Comprehensive Onsite Replacement' }
        ]
    },
    printer: {
        label: 'Multifunction Laser / Ink Tank Printer (GeM Standard)',
        parameters: [
            { key: 'printTech', label: 'Printing Technology', default: 'Monochrome / Color Laser or High-yield Ink Tank' },
            { key: 'functionality', label: 'Functionality', default: 'Print, Scan, Copy (All-in-One)' },
            { key: 'printSpeed', label: 'Print Speed', default: '28–35 PPM (Pages Per Minute) A4' },
            { key: 'duplex', label: 'Duplex Printing', default: 'Automatic Two-Sided Printing (Auto Duplex)' },
            { key: 'connectivity', label: 'Interface', default: 'Hi-Speed USB 2.0, Ethernet 10/100, Wi-Fi Direct' },
            { key: 'dutyCycle', label: 'Monthly Duty Cycle', default: 'Up to 25,000 pages per month' },
            { key: 'certifications', label: 'Certifications', default: 'BIS, Energy Star, RoHS' },
            { key: 'warranty', label: 'Warranty', default: '1 Year Onsite Manufacturer Warranty' }
        ]
    },
    router: {
        label: 'Network Switch / WiFi 6 Router (GeM Standard)',
        parameters: [
            { key: 'switchType', label: 'Device Category', default: 'Layer 2 Managed Gigabit PoE+ Switch / Dual-Band Wi-Fi 6 Router' },
            { key: 'ports', label: 'Port Configuration', default: '24x 10/100/1000 Mbps RJ45 + 4x 10G SFP+ Uplink Ports' },
            { key: 'poeBudget', label: 'PoE Power Budget', default: '370W PoE+ (IEEE 802.3at/af)' },
            { key: 'throughput', label: 'Switching Capacity', default: '128 Gbps non-blocking throughput' },
            { key: 'certifications', label: 'Certifications', default: 'BIS, CE, FCC, RoHS' },
            { key: 'warranty', label: 'Warranty', default: 'Lifetime / 3 Years Advance Hardware Replacement' }
        ]
    },
    projector: {
        label: 'Multimedia / Short-Throw Projector (GeM Standard)',
        parameters: [
            { key: 'projectionTech', label: 'Projection Technology', default: 'DLP / 3LCD Laser Light Source' },
            { key: 'resolution', label: 'Native Resolution', default: 'Full HD 1080p (1920x1080) / WXGA' },
            { key: 'lumens', label: 'Brightness', default: '4,000 to 5,000 ANSI Lumens' },
            { key: 'lampLife', label: 'Light Source Life', default: '20,000+ Hours (Laser Eco Mode)' },
            { key: 'connectivity', label: 'Ports', default: '2x HDMI, VGA, Audio In/Out, USB-A, LAN' },
            { key: 'certifications', label: 'Certifications', default: 'BIS, Energy Star, CE' },
            { key: 'warranty', label: 'Warranty', default: '3 Years on Projector, 3 Years / 10,000 Hrs on Light Source' }
        ]
    },
    lab_equipment: {
        label: 'Scientific / Engineering Lab Instrument (GeM Standard)',
        parameters: [
            { key: 'instrumentType', label: 'Instrument Classification', default: 'Digital Storage Oscilloscope / Function Generator / Precision Power Supply' },
            { key: 'measRange', label: 'Bandwidth / Range', default: 'Dual Channel 100 MHz, 1 GSa/s Real-time Sampling' },
            { key: 'accuracy', label: 'Measurement Accuracy', default: '±1.5% to ±2% Reading Accuracy' },
            { key: 'display', label: 'Display Panel', default: '7 inch Color TFT LCD Display' },
            { key: 'calibration', label: 'Calibration & Standards', default: 'Factory Calibrated with NABL / ISO 17025 Traceable Certificate' },
            { key: 'certifications', label: 'Certifications', default: 'CE, ISO 9001, IEC 61010-1 Safety Compliant' },
            { key: 'warranty', label: 'Warranty', default: '3 Years Comprehensive Warranty' }
        ]
    },
    furniture: {
        label: 'Computer Lab Furniture (GeM Standard)',
        parameters: [
            { key: 'material', label: 'Material & Construction', default: 'CRCA Steel Frame (18-20 Gauge) with Pre-laminated Particle Board (25mm)' },
            { key: 'dimensions', label: 'Dimensions (L x W x H)', default: '1200mm x 600mm x 750mm' },
            { key: 'features', label: 'Design Features', default: 'Integrated CPU Trolley, Keyboard Slider with Heavy-Duty Ball Bearings, Cable Raceway' },
            { key: 'certifications', label: 'Certifications', default: 'BIFMA Compliant, GreenGuard, ISO 9001' },
            { key: 'warranty', label: 'Warranty', default: '1 Year Comprehensive Warranty' }
        ]
    },
    other: {
        label: 'General Supplies & Equipment (GeM Standard)',
        parameters: [
            { key: 'technicalStandard', label: 'Standard / Compliance', default: 'IS / BIS / ISO Standard Compliant' },
            { key: 'buildQuality', label: 'Build Quality / Grade', default: 'Commercial / Industrial Grade' },
            { key: 'certifications', label: 'Quality Certifications', default: 'OEM Manufacturer ISO 9001 / CE Certified' },
            { key: 'warranty', label: 'Warranty', default: '1 Year Replacement Warranty' }
        ]
    }
};

/**
 * @route   GET /api/labs/item-types
 * @desc    Get available item types and their spec fields
 * @access  Private
 */
router.get('/item-types', authenticate, asyncHandler(async (req, res) => {
    res.json({ success: true, data: { itemTypes: ITEM_TYPES, gemGoldenParameters: GEM_GOLDEN_PARAMETERS } });
}));

/**
 * @route   GET /api/labs/gem-golden-parameters
 * @desc    Get GeM golden parameter benchmark specifications by category
 * @access  Private
 */
router.get('/gem-golden-parameters', authenticate, asyncHandler(async (req, res) => {
    res.json({ success: true, data: { gemGoldenParameters: GEM_GOLDEN_PARAMETERS } });
}));

/**
 * @route   GET /api/labs/debug-maintenance/:labId
 * @desc    Debug endpoint to test maintenance history queries (PUBLIC - NO AUTH for debugging)
 * @access  Public (TEMPORARY - for debugging only)
 */
router.get('/debug-maintenance/:labId', async (req, res) => {
    try {
        const labId = req.params.labId;
        const results = {
            labId: labId,
            prismaQuery: null,
            prismaError: null,
            rawSqlQuery: null,
            rawSqlError: null,
            tableCheck: null,
            rawSqlCount: null
        };

        // Test 1: Check if table exists and columns
        try {
            const tableInfo = await prisma.$queryRaw`
                SELECT column_name, data_type 
                FROM information_schema.columns 
                WHERE table_name = 'lab_maintenance_history'
                ORDER BY ordinal_position
            `;
            results.tableCheck = tableInfo;
        } catch (e) {
            results.tableCheck = 'ERROR: ' + e.message;
        }

        // Test 2: Raw SQL count (cast to text to avoid BigInt)
        try {
            const rawCount = await prisma.$queryRaw`
                SELECT COUNT(*)::text as count FROM lab_maintenance_history WHERE lab_id = ${labId}::uuid
            `;
            results.rawSqlCount = rawCount[0]?.count || '0';
        } catch (e) {
            results.rawSqlError = 'Count failed: ' + e.message;
        }

        // Test 3: Raw SQL query with data
        try {
            const rawData = await prisma.$queryRaw`
                SELECT id::text, lab_id::text, action, reason, new_status, created_at::text 
                FROM lab_maintenance_history 
                WHERE lab_id = ${labId}::uuid
                ORDER BY id DESC
                LIMIT 10
            `;
            results.rawSqlQuery = rawData;
        } catch (e) {
            results.rawSqlError = e.message;
        }

        // Test 4: Prisma query
        try {
            const prismaData = await prisma.labMaintenanceHistory.findMany({
                where: { labId: labId },
                orderBy: { id: 'desc' },
                take: 10
            });
            results.prismaQuery = prismaData;
        } catch (e) {
            results.prismaError = e.message;
        }

        // Custom JSON serializer to handle any remaining BigInt
        const jsonString = JSON.stringify({ success: true, debug: results }, (key, value) =>
            typeof value === 'bigint' ? value.toString() : value
        );
        res.setHeader('Content-Type', 'application/json');
        res.send(jsonString);
    } catch (globalError) {
        res.status(500).json({
            success: false,
            error: globalError.message,
            stack: globalError.stack
        });
    }
});

/**
 * @route   POST /api/labs/upload-image
 * @desc    Upload an image for inventory item
 * @access  Private (Admin)
 */
router.post('/upload-image', authenticate, authorize('admin', 'principal', 'instructor', 'lab_assistant'), uploadSingle, asyncHandler(async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ success: false, message: 'No image file provided' });
    }

    // Return the URL path to the uploaded image
    const imageUrl = `/${req.file.path.replace(/\\/g, '/')}`;

    res.json({
        success: true,
        message: 'Image uploaded successfully',
        data: { imageUrl }
    });
}));

/**
 * @route   GET /api/labs/import-history
 * @desc    Get import history for all labs
 * @access  Private (Admin)
 */
router.get('/import-history', authenticate, authorize('admin', 'principal', 'lab_assistant'), asyncHandler(async (req, res) => {
    const history = await prisma.importHistory.findMany({
        where: { schoolId: req.user.schoolId },
        include: {
            lab: { select: { id: true, name: true } },
            uploadedBy: { select: { id: true, firstName: true, lastName: true } }
        },
        orderBy: { createdAt: 'desc' },
        take: 100
    });

    res.json({
        success: true,
        data: { history }
    });
}));

/**
 * @route   POST /api/labs/:labId/import-history
 * @desc    Save import history record
 * @access  Private (Admin)
 */
router.post('/:labId/import-history', authenticate, authorize('admin', 'principal', 'lab_assistant'), asyncHandler(async (req, res) => {
    const { labId } = req.params;
    const { fileName, fileSize, itemsImported, itemsFailed, status, errors } = req.body;

    const record = await prisma.importHistory.create({
        data: {
            schoolId: req.user.schoolId,
            labId,
            uploadedById: req.user.id,
            fileName,
            fileSize,
            itemsImported,
            itemsFailed: itemsFailed || 0,
            status: status || 'completed',
            errors: errors || null
        }
    });

    res.status(201).json({
        success: true,
        message: 'Import history saved',
        data: { record }
    });
}));

/**
 * @route   GET /api/labs/items/:itemId/maintenance
 * @desc    Get maintenance history for an item
 * @access  Private
 */
router.get('/items/:itemId/maintenance', authenticate, asyncHandler(async (req, res) => {
    const { itemId } = req.params;

    const history = await prisma.itemMaintenanceHistory.findMany({
        where: { itemId },
        include: {
            recordedBy: { select: { id: true, firstName: true, lastName: true } }
        },
        orderBy: { createdAt: 'desc' }
    });

    res.json({ success: true, data: { history } });
}));

/**
 * @route   POST /api/labs/items/:itemId/maintenance
 * @desc    Add maintenance record for an item
 * @access  Private (Admin)
 */
router.post('/items/:itemId/maintenance', authenticate, authorize('admin', 'principal', 'lab_assistant'), asyncHandler(async (req, res) => {
    const { itemId } = req.params;
    const { type, description, cost, vendor, partName, resolvedAt } = req.body;

    // Validate item exists
    const item = await prisma.labItem.findUnique({ where: { id: itemId } });
    if (!item) {
        return res.status(404).json({ success: false, message: 'Item not found' });
    }

    const record = await prisma.itemMaintenanceHistory.create({
        data: {
            itemId,
            recordedById: req.user.id,
            type,
            description,
            cost: cost ? parseFloat(cost) : null,
            vendor: vendor || null,
            partName: partName || null,
            resolvedAt: resolvedAt ? new Date(resolvedAt) : null
        },
        include: {
            recordedBy: { select: { id: true, firstName: true, lastName: true } }
        }
    });

    res.status(201).json({
        success: true,
        message: 'Maintenance record added',
        data: { record }
    });
}));

/**
 * @route   GET /api/labs/maintenance-summary
 * @desc    Get maintenance summary grouped by item type and time period
 * @access  Private (Admin/Principal)
 */
router.get('/maintenance-summary', authenticate, authorize('admin', 'principal', 'lab_assistant'), asyncHandler(async (req, res) => {
    const schoolId = req.user.schoolId;
    const { period = 'month' } = req.query; // week, month, quarter, year

    // Calculate date range
    const now = new Date();
    let startDate;
    switch (period) {
        case 'week':
            startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            break;
        case 'quarter':
            startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
            break;
        case 'year':
            startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
            break;
        default: // month
            startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    // Get all maintenance records with item info
    const records = await prisma.itemMaintenanceHistory.findMany({
        where: {
            createdAt: { gte: startDate },
            item: { schoolId }
        },
        include: {
            item: { select: { id: true, itemType: true, itemNumber: true, lab: { select: { name: true } } } },
            recordedBy: { select: { firstName: true, lastName: true } }
        },
        orderBy: { createdAt: 'desc' }
    });

    // Group by item type
    const byItemType = {};
    // Group by maintenance type (repair, replacement, etc.)
    const byActionType = {};
    // Total cost
    let totalCost = 0;

    records.forEach(r => {
        const itemType = r.item?.itemType || 'unknown';
        const actionType = r.type || 'other';

        if (!byItemType[itemType]) {
            byItemType[itemType] = { count: 0, cost: 0 };
        }
        byItemType[itemType].count++;
        byItemType[itemType].cost += parseFloat(r.cost || 0);

        if (!byActionType[actionType]) {
            byActionType[actionType] = { count: 0, cost: 0 };
        }
        byActionType[actionType].count++;
        byActionType[actionType].cost += parseFloat(r.cost || 0);

        totalCost += parseFloat(r.cost || 0);
    });

    // Recent records (last 10) with full timestamps
    const recentRecords = records.slice(0, 10).map(r => ({
        id: r.id,
        itemType: r.item?.itemType,
        itemNumber: r.item?.itemNumber,
        labName: r.item?.lab?.name,
        type: r.type,
        description: r.description,
        cost: r.cost,
        vendor: r.vendor,
        partName: r.partName,
        recordedBy: r.recordedBy ? `${r.recordedBy.firstName} ${r.recordedBy.lastName}` : null,
        createdAt: r.createdAt,
        resolvedAt: r.resolvedAt
    }));

    res.json({
        success: true,
        data: {
            period,
            startDate,
            endDate: now,
            totalRecords: records.length,
            totalCost: totalCost.toFixed(2),
            byItemType: Object.entries(byItemType).map(([type, data]) => ({
                type,
                label: ITEM_TYPES[type]?.label || type,
                ...data,
                cost: data.cost.toFixed(2)
            })),
            byActionType: Object.entries(byActionType).map(([type, data]) => ({
                type,
                ...data,
                cost: data.cost.toFixed(2)
            })),
            recentRecords
        }
    });
}));

/**
 * @route   GET /api/labs/inventory-reports
 * @desc    Get inventory reports with alerts
 * @access  Private (Admin/Principal)
 */
router.get('/inventory-reports', authenticate, authorize('admin', 'principal', 'lab_assistant'), asyncHandler(async (req, res) => {
    const schoolId = req.user.schoolId;

    // Get all items
    const items = await prisma.labItem.findMany({
        where: { schoolId },
        include: { lab: { select: { name: true } } }
    });

    // Stats by type
    const statsByType = {};
    const statsByStatus = { active: 0, maintenance: 0, retired: 0 };
    items.forEach(item => {
        statsByType[item.itemType] = (statsByType[item.itemType] || 0) + 1;
        statsByStatus[item.status] = (statsByStatus[item.status] || 0) + 1;
    });

    // Maintenance alerts (items in maintenance)
    const maintenanceAlerts = items.filter(i => i.status === 'maintenance');

    // Warranty expiration alerts (next 30, 60, 90 days)
    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const in60Days = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
    const in90Days = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

    const warrantyAlerts = {
        expiredOrExpiring30: items.filter(i => i.warrantyEnd && new Date(i.warrantyEnd) <= in30Days),
        expiring60: items.filter(i => i.warrantyEnd && new Date(i.warrantyEnd) > in30Days && new Date(i.warrantyEnd) <= in60Days),
        expiring90: items.filter(i => i.warrantyEnd && new Date(i.warrantyEnd) > in60Days && new Date(i.warrantyEnd) <= in90Days)
    };

    // Low stock alerts (types with < 3 items)
    const lowStockAlerts = Object.entries(statsByType)
        .filter(([type, count]) => count < 3)
        .map(([type, count]) => ({ type, count, label: ITEM_TYPES[type]?.label || type }));

    // Get labs summary
    const labs = await prisma.lab.findMany({
        where: { schoolId },
        select: { id: true, name: true, roomNumber: true, _count: { select: { items: true } } }
    });

    res.json({
        success: true,
        data: {
            totalItems: items.length,
            statsByType,
            statsByStatus,
            maintenanceAlerts,
            warrantyAlerts,
            lowStockAlerts,
            labs
        }
    });
}));

/**
 * @route   GET /api/labs/items/pcs
 * @desc    Get all PCs across all labs (for group assignment dropdown)
 * @access  Private
 * @note    This route must be defined BEFORE /:id to avoid matching "items" as an id
 */
router.get('/items/pcs', authenticate, asyncHandler(async (req, res) => {
    console.log('[GET /labs/items/pcs] User schoolId:', req.user.schoolId);

    try {
        const items = await prisma.labItem.findMany({
            where: {
                schoolId: req.user.schoolId,
                itemType: 'pc',
                status: { in: ['active', 'available'] }
            },
            include: {
                lab: { select: { id: true, name: true, roomNumber: true } }
            },
            orderBy: [{ lab: { name: 'asc' } }, { itemNumber: 'asc' }]
        });

        console.log('[GET /labs/items/pcs] Found PCs:', items.length);

        res.json({
            success: true,
            data: { pcs: items }
        });
    } catch (error) {
        console.error('[GET /labs/items/pcs] ERROR:', error.message);
        throw error;
    }
}));

/**
 * @route   GET /api/labs/items/all
 * @desc    Get all items across all labs (for barcode generator)
 * @access  Private
 */
router.get('/items/all', authenticate, asyncHandler(async (req, res) => {
    const items = await prisma.labItem.findMany({
        where: { schoolId: req.user.schoolId },
        select: {
            id: true, itemNumber: true, serialNo: true, brand: true,
            modelNo: true, itemType: true, status: true, specs: true, goldenParameters: true,
            lab: { select: { id: true, name: true } }
        },
        orderBy: { itemNumber: 'asc' }
    });

    res.json({
        success: true,
        data: items
    });
}));

/**
 * @route   GET /api/labs
 * @desc    Get all labs for the school
 * @access  Private
 */
router.get('/', authenticate, asyncHandler(async (req, res) => {
    const labs = await prisma.lab.findMany({
        where: { schoolId: req.user.schoolId },
        include: {
            subject: { select: { id: true, name: true } },
            incharge: { select: { id: true, firstName: true, lastName: true } },
            items: { select: { itemType: true } }
        },
        orderBy: { name: 'asc' }
    });

    // Add item counts by type
    const labsWithCounts = labs.map(lab => {
        const itemCounts = {};
        lab.items.forEach(item => {
            itemCounts[item.itemType] = (itemCounts[item.itemType] || 0) + 1;
        });
        return {
            ...lab,
            items: undefined, // Remove items array from response
            itemCounts,
            totalItems: lab.items.length
        };
    });

    res.json({
        success: true,
        data: { labs: labsWithCounts }
    });
}));

/**
 * @route   GET /api/labs/:id
 * @desc    Get lab by ID with all items
 * @access  Private
 * @note    Must validate UUID format to avoid matching paths like /shift-requests
 */
router.get('/:id', authenticate, asyncHandler(async (req, res, next) => {
    // Skip this route if id doesn't look like a UUID (allows /shift-requests etc to match later)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(req.params.id)) {
        return next();
    }

    const lab = await prisma.lab.findFirst({
        where: { id: req.params.id, schoolId: req.user.schoolId },
        include: {
            subject: { select: { id: true, name: true } },
            incharge: { select: { id: true, firstName: true, lastName: true } },
            items: { orderBy: [{ itemType: 'asc' }, { itemNumber: 'asc' }] }
        }
    });

    if (!lab) {
        return res.status(404).json({ success: false, message: 'Lab not found' });
    }

    res.json({
        success: true,
        data: { lab }
    });
}));

/**
 * @route   POST /api/labs
 * @desc    Create a new lab
 * @access  Private (Admin)
 */
router.post('/', authenticate, authorize('admin', 'principal'), [
    body('name').trim().notEmpty().withMessage('Lab name is required')
], asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { name, nameHindi, roomNumber, capacity, subjectId, inchargeId } = req.body;

    const lab = await prisma.lab.create({
        data: {
            schoolId: req.user.schoolId,
            name,
            nameHindi,
            roomNumber,
            capacity: capacity || 30,
            subjectId,
            inchargeId
        },
        include: {
            subject: { select: { id: true, name: true } },
            incharge: { select: { id: true, firstName: true, lastName: true } }
        }
    });

    res.status(201).json({
        success: true,
        message: 'Lab created successfully',
        data: { lab }
    });
}));

/**
 * @route   PUT /api/labs/:id
 * @desc    Update a lab
 * @access  Private (Admin)
 */
router.put('/:id', authenticate, authorize('admin', 'principal'), asyncHandler(async (req, res) => {
    const lab = await prisma.lab.findFirst({
        where: { id: req.params.id, schoolId: req.user.schoolId },
        include: { incharge: { select: { id: true, firstName: true, lastName: true } } }
    });

    if (!lab) {
        return res.status(404).json({ success: false, message: 'Lab not found' });
    }

    const { name, nameHindi, roomNumber, capacity, subjectId, inchargeId } = req.body;

    const updated = await prisma.lab.update({
        where: { id: req.params.id },
        data: { name, nameHindi, roomNumber, capacity, subjectId, inchargeId },
        include: {
            subject: { select: { id: true, name: true } },
            incharge: { select: { id: true, firstName: true, lastName: true } }
        }
    });

    // Log incharge change if it changed
    const oldInchargeId = lab.inchargeId || null;
    const newInchargeId = inchargeId || null;

    if (oldInchargeId !== newInchargeId) {
        const eventType = !oldInchargeId && newInchargeId ? 'incharge_assigned' :
            oldInchargeId && !newInchargeId ? 'incharge_removed' : 'incharge_changed';

        const oldName = lab.incharge ? `${lab.incharge.firstName} ${lab.incharge.lastName}` : null;
        const newName = updated.incharge ? `${updated.incharge.firstName} ${updated.incharge.lastName}` : null;

        await prisma.labEventHistory.create({
            data: {
                labId: lab.id,
                eventType,
                description: eventType === 'incharge_assigned' ? `Incharge assigned: ${newName}` :
                    eventType === 'incharge_removed' ? `Incharge removed: ${oldName}` :
                        `Incharge changed from ${oldName} to ${newName}`,
                oldInchargeId: oldInchargeId,
                newInchargeId: newInchargeId,
                performedById: req.user.id
            }
        });
        console.log(`[Lab Update] Logged incharge change: ${eventType}`);
    }

    res.json({
        success: true,
        message: 'Lab updated successfully',
        data: { lab: updated }
    });
}));

/**
 * @route   PUT /api/labs/:id/status
 * @desc    Update lab status (active, maintenance, closed)
 * @access  Private (Admin)
 */
router.put('/:id/status', authenticate, authorize('admin', 'principal'), asyncHandler(async (req, res) => {
    console.log('[Lab Status Update] Request body:', JSON.stringify(req.body));
    console.log('[Lab Status Update] Lab ID:', req.params.id);

    const lab = await prisma.lab.findFirst({
        where: { id: req.params.id, schoolId: req.user.schoolId }
    });

    if (!lab) {
        console.log('[Lab Status Update] Lab not found');
        return res.status(404).json({ success: false, message: 'Lab not found' });
    }

    console.log('[Lab Status Update] Found lab:', lab.name);

    const { status, maintenanceReason, maintenanceEndDate } = req.body;

    // Validate status
    const validStatuses = ['active', 'maintenance', 'closed'];
    if (!validStatuses.includes(status)) {
        console.log('[Lab Status Update] Invalid status:', status);
        return res.status(400).json({
            success: false,
            message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`
        });
    }

    try {
        const updateData = {
            status
        };

        // Only set maintenance fields if going into maintenance
        if (status === 'maintenance') {
            updateData.maintenanceReason = maintenanceReason || null;
            updateData.maintenanceStartDate = new Date();
            if (maintenanceEndDate) {
                updateData.maintenanceEndDate = new Date(maintenanceEndDate);
            }
        } else {
            // Clear maintenance fields when going active
            updateData.maintenanceReason = null;
            updateData.maintenanceStartDate = null;
            updateData.maintenanceEndDate = null;
        }

        console.log('[Lab Status Update] Update data:', JSON.stringify(updateData));

        const updated = await prisma.lab.update({
            where: { id: req.params.id },
            data: updateData,
            include: {
                subject: { select: { id: true, name: true } },
                incharge: { select: { id: true, firstName: true, lastName: true } }
            }
        });

        // Log maintenance history - handle start vs end differently
        if (status === 'maintenance') {
            // STARTING maintenance - create new record
            await prisma.labMaintenanceHistory.create({
                data: {
                    labId: lab.id,
                    action: 'started',
                    reason: maintenanceReason || null,
                    previousStatus: lab.status || 'active',
                    newStatus: 'maintenance',
                    startedAt: new Date(),
                    endedAt: null,
                    expectedEndDate: maintenanceEndDate ? new Date(maintenanceEndDate) : null,
                    performedById: req.user.id
                }
            });
            console.log('[Lab Status Update] Created new maintenance history record (started)');
        } else if (lab.status === 'maintenance' && status === 'active') {
            // ENDING maintenance - find and update existing record
            const existingRecord = await prisma.labMaintenanceHistory.findFirst({
                where: {
                    labId: lab.id,
                    action: 'started',
                    endedAt: null
                },
                orderBy: { createdAt: 'desc' }
            });

            if (existingRecord) {
                // Update existing record with end time
                await prisma.labMaintenanceHistory.update({
                    where: { id: existingRecord.id },
                    data: {
                        action: 'ended',
                        endedAt: new Date(),
                        newStatus: 'active'
                    }
                });
                console.log('[Lab Status Update] Updated existing maintenance record (ended):', existingRecord.id);
            } else {
                // Fallback: create new record if no existing one found
                await prisma.labMaintenanceHistory.create({
                    data: {
                        labId: lab.id,
                        action: 'ended',
                        reason: lab.maintenanceReason || null,
                        previousStatus: 'maintenance',
                        newStatus: 'active',
                        startedAt: lab.maintenanceStartDate || null,
                        endedAt: new Date(),
                        expectedEndDate: lab.maintenanceEndDate || null,
                        performedById: req.user.id
                    }
                });
                console.log('[Lab Status Update] Created new maintenance record (ended) - no existing record found');
            }
        }

        console.log('[Lab Status Update] Success! New status:', updated.status);

        res.json({
            success: true,
            message: status === 'maintenance'
                ? `Lab set to maintenance mode: ${maintenanceReason || 'No reason provided'}`
                : `Lab status updated to ${status}`,
            data: { lab: updated }
        });
    } catch (error) {
        console.error('[Lab Status Update] ERROR:', error.message);
        console.error('[Lab Status Update] Full error:', error);
        throw error;
    }
}));

/**
 * @route   GET /api/labs/:id/maintenance-history
 * @desc    Get maintenance history for a lab
 * @access  Private (Admin/Principal/Lab Assistant)
 */
router.get('/:id/maintenance-history', authenticate, authorize('admin', 'principal', 'lab_assistant'), asyncHandler(async (req, res) => {
    const labId = req.params.id;
    console.log('[Maintenance History] Fetching for labId:', labId);

    const history = await prisma.labMaintenanceHistory.findMany({
        where: { labId: labId },
        include: {
            performedBy: { select: { id: true, firstName: true, lastName: true } }
        },
        orderBy: [
            { createdAt: 'desc' },
            { id: 'desc' }
        ]
    });

    console.log('[Maintenance History] Found', history.length, 'records');
    res.json({ success: true, data: { history } });
}));

/**
 * @route   GET /api/labs/:id/event-history
 * @desc    Get comprehensive event history for a lab (inventory additions, incharge changes, procurement items)
 * @access  Private (Admin/Principal/Lab Assistant)
 */
router.get('/:id/event-history', authenticate, authorize('admin', 'principal', 'lab_assistant'), asyncHandler(async (req, res) => {
    const labId = req.params.id;
    const { eventType, limit = 50 } = req.query;
    console.log('[Event History] Fetching for labId:', labId, 'eventType:', eventType);

    const where = { labId };
    if (eventType) {
        where.eventType = eventType;
    }

    const history = await prisma.labEventHistory.findMany({
        where,
        include: {
            item: { select: { id: true, itemNumber: true, itemType: true, brand: true } },
            oldIncharge: { select: { id: true, firstName: true, lastName: true } },
            newIncharge: { select: { id: true, firstName: true, lastName: true } },
            procurementRequest: { select: { id: true, title: true, poNumber: true } },
            procurementItem: { select: { id: true, itemName: true, quantity: true } },
            performedBy: { select: { id: true, firstName: true, lastName: true } }
        },
        orderBy: { createdAt: 'desc' },
        take: parseInt(limit)
    });

    console.log('[Event History] Found', history.length, 'records');
    res.json({ success: true, data: { history } });
}));

/**
 * @route   DELETE /api/labs/:id
 * @desc    Delete a lab
 * @access  Private (Admin)
 */
router.delete('/:id', authenticate, authorize('admin', 'principal'), asyncHandler(async (req, res) => {
    const lab = await prisma.lab.findFirst({
        where: { id: req.params.id, schoolId: req.user.schoolId }
    });

    if (!lab) {
        return res.status(404).json({ success: false, message: 'Lab not found' });
    }

    await prisma.lab.delete({ where: { id: req.params.id } });

    res.json({
        success: true,
        message: 'Lab deleted successfully'
    });
}));

// ==================== LAB ITEMS (Inventory) ====================

/**
 * @route   GET /api/labs/:labId/items
 * @desc    Get all items in a lab (optionally filter by type)
 * @access  Private
 */
router.get('/:labId/items', authenticate, asyncHandler(async (req, res) => {
    const { type } = req.query;
    const where = { labId: req.params.labId, schoolId: req.user.schoolId };
    if (type) where.itemType = type;

    const items = await prisma.labItem.findMany({
        where,
        include: {
            assignedGroups: {
                include: {
                    class: { select: { id: true, name: true, gradeLevel: true, section: true } }
                }
            }
        },
        orderBy: [{ itemType: 'asc' }, { itemNumber: 'asc' }]
    });

    res.json({
        success: true,
        data: { items }
    });
}));

/**
 * @route   POST /api/labs/:labId/items
 * @desc    Add an item to a lab
 * @access  Private (Admin)
 */
router.post('/:labId/items', authenticate, authorize('admin', 'principal', 'lab_assistant'), [
    body('itemType').trim().notEmpty().withMessage('Item type is required'),
    body('itemNumber').trim().notEmpty().withMessage('Item number is required')
], asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
    }

    const lab = await prisma.lab.findFirst({
        where: { id: req.params.labId, schoolId: req.user.schoolId }
    });
    if (!lab) {
        return res.status(404).json({ success: false, message: 'Lab not found' });
    }

    const { itemType, itemNumber, brand, modelNo, serialNo, specs, status, notes, imageUrl, purchaseDate, warrantyEnd } = req.body;

    const item = await prisma.labItem.create({
        data: {
            labId: req.params.labId,
            schoolId: req.user.schoolId,
            itemType,
            itemNumber,
            brand,
            modelNo,
            serialNo,
            specs: specs || {},
            status: status || 'active',
            notes,
            imageUrl,
            purchaseDate: purchaseDate ? new Date(purchaseDate) : null,
            warrantyEnd: warrantyEnd ? new Date(warrantyEnd) : null
        }
    });

    // Log item addition event
    await prisma.labEventHistory.create({
        data: {
            labId: req.params.labId,
            eventType: 'item_added',
            description: `Added ${ITEM_TYPES[itemType]?.label || itemType}: ${itemNumber}`,
            itemId: item.id,
            itemDetails: {
                itemType,
                itemNumber,
                brand,
                modelNo,
                serialNo,
                quantity: 1
            },
            performedById: req.user.id
        }
    });
    console.log(`[Lab Items] Logged item addition: ${itemNumber}`);

    res.status(201).json({
        success: true,
        message: `${ITEM_TYPES[itemType]?.label || 'Item'} added successfully`,
        data: { item }
    });
}));

/**
 * @route   PUT /api/labs/:labId/items/:itemId
 * @desc    Update an item
 * @access  Private (Admin)
 */
router.put('/:labId/items/:itemId', authenticate, authorize('admin', 'principal', 'lab_assistant'), asyncHandler(async (req, res) => {
    const item = await prisma.labItem.findFirst({
        where: { id: req.params.itemId, labId: req.params.labId, schoolId: req.user.schoolId }
    });

    if (!item) {
        return res.status(404).json({ success: false, message: 'Item not found' });
    }

    const { itemType, itemNumber, brand, modelNo, serialNo, specs, status, notes, imageUrl, purchaseDate, warrantyEnd } = req.body;

    const updated = await prisma.labItem.update({
        where: { id: req.params.itemId },
        data: {
            itemType,
            itemNumber,
            brand,
            modelNo,
            serialNo,
            specs,
            status,
            notes,
            imageUrl,
            purchaseDate: purchaseDate ? new Date(purchaseDate) : null,
            warrantyEnd: warrantyEnd ? new Date(warrantyEnd) : null
        }
    });

    res.json({
        success: true,
        message: 'Item updated successfully',
        data: { item: updated }
    });
}));

/**
 * @route   DELETE /api/labs/:labId/items/:itemId
 * @desc    Delete an item
 * @access  Private (Admin)
 */
router.delete('/:labId/items/:itemId', authenticate, authorize('admin', 'principal', 'lab_assistant'), asyncHandler(async (req, res) => {
    const item = await prisma.labItem.findFirst({
        where: { id: req.params.itemId, labId: req.params.labId, schoolId: req.user.schoolId }
    });

    if (!item) {
        return res.status(404).json({ success: false, message: 'Item not found' });
    }

    // Unassign from any groups first (only for PCs)
    if (item.itemType === 'pc') {
        await prisma.studentGroup.updateMany({
            where: { assignedPcId: req.params.itemId },
            data: { assignedPcId: null }
        });
    }

    await prisma.labItem.delete({ where: { id: req.params.itemId } });

    res.json({
        success: true,
        message: 'Item deleted successfully'
    });
}));

/**
 * @route   PUT /api/labs/groups/:groupId/assign-pc
 * @desc    Assign a PC to a student group
 * @access  Private (Admin, Instructor)
 */
router.put('/groups/:groupId/assign-pc', authenticate, authorize('admin', 'principal', 'instructor', 'lab_assistant'), asyncHandler(async (req, res) => {
    const { pcId } = req.body;

    const group = await prisma.studentGroup.findUnique({
        where: { id: req.params.groupId },
        include: { class: true }
    });

    if (!group) {
        return res.status(404).json({ success: false, message: 'Group not found' });
    }

    if (!pcId) {
        await prisma.studentGroup.update({
            where: { id: req.params.groupId },
            data: { assignedPcId: null }
        });
        return res.json({ success: true, message: 'PC unassigned from group' });
    }

    const pc = await prisma.labItem.findFirst({
        where: { id: pcId, schoolId: req.user.schoolId, itemType: 'pc' }
    });

    if (!pc) {
        return res.status(404).json({ success: false, message: 'PC not found' });
    }

    // Check if PC is already assigned to another group in the same class
    const existingAssignment = await prisma.studentGroup.findFirst({
        where: {
            assignedPcId: pcId,
            classId: group.classId,
            id: { not: req.params.groupId } // Exclude current group
        }
    });

    if (existingAssignment) {
        return res.status(400).json({
            success: false,
            message: `PC ${pc.itemNumber} is already assigned to group "${existingAssignment.name}" in this class`
        });
    }

    const updated = await prisma.studentGroup.update({
        where: { id: req.params.groupId },
        data: { assignedPcId: pcId },
        include: {
            assignedPc: { include: { lab: { select: { name: true } } } }
        }
    });

    res.json({
        success: true,
        message: `PC ${pc.itemNumber} assigned to ${group.name}`,
        data: { group: updated }
    });
}));

// ==================== EQUIPMENT SHIFTING ====================

/**
 * @route   POST /api/labs/shift-requests
 * @desc    Create a new equipment shift request
 * @access  Private (Admin, Lab Assistant)
 */
router.post('/shift-requests', authenticate, authorize('admin', 'principal', 'lab_assistant', 'instructor'), [
    body('itemId').isUUID().withMessage('Valid item ID required'),
    body('toLabId').isUUID().withMessage('Valid destination lab ID required'),
    body('reason').trim().notEmpty().withMessage('Reason for shift is required')
], asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { itemId, toLabId, reason } = req.body;

    // Get the item and its current lab
    const item = await prisma.labItem.findFirst({
        where: { id: itemId, schoolId: req.user.schoolId },
        include: { lab: { select: { id: true, name: true } } }
    });

    if (!item) {
        return res.status(404).json({ success: false, message: 'Item not found' });
    }

    // Check if item is currently assigned to a lab
    if (!item.labId) {
        return res.status(400).json({
            success: false,
            message: 'Item is not currently assigned to any lab. Please assign it to a lab first.'
        });
    }

    // Verify destination lab exists
    const toLab = await prisma.lab.findFirst({
        where: { id: toLabId, schoolId: req.user.schoolId }
    });

    if (!toLab) {
        return res.status(404).json({ success: false, message: 'Destination lab not found' });
    }

    if (item.labId === toLabId) {
        return res.status(400).json({ success: false, message: 'Item is already in the destination lab' });
    }

    // Check for existing pending request
    const existingRequest = await prisma.equipmentShiftRequest.findFirst({
        where: { itemId, status: 'pending' }
    });

    if (existingRequest) {
        return res.status(400).json({ success: false, message: 'A pending shift request already exists for this item' });
    }

    const shiftRequest = await prisma.equipmentShiftRequest.create({
        data: {
            itemId,
            fromLabId: item.labId,
            toLabId,
            requestedById: req.user.id,
            reason
        },
        include: {
            item: { select: { id: true, itemNumber: true, itemType: true } },
            fromLab: { select: { id: true, name: true } },
            toLab: { select: { id: true, name: true } },
            requestedBy: { select: { id: true, firstName: true, lastName: true } }
        }
    });

    res.status(201).json({
        success: true,
        message: 'Shift request created successfully',
        data: { shiftRequest }
    });
}));

/**
 * @route   POST /api/labs/shift-requests/bulk
 * @desc    Create bulk equipment shift requests
 * @access  Private (Admin, Lab Assistant)
 */
router.post('/shift-requests/bulk', authenticate, authorize('admin', 'principal', 'lab_assistant'), [
    body('itemIds').isArray({ min: 1 }).withMessage('At least one item ID required'),
    body('toLabId').isUUID().withMessage('Valid destination lab ID required'),
    body('reason').trim().notEmpty().withMessage('Reason for shift is required')
], asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { itemIds, toLabId, reason } = req.body;

    // Verify destination lab exists
    const toLab = await prisma.lab.findFirst({
        where: { id: toLabId, schoolId: req.user.schoolId }
    });

    if (!toLab) {
        return res.status(404).json({ success: false, message: 'Destination lab not found' });
    }

    // Get all items
    const items = await prisma.labItem.findMany({
        where: { id: { in: itemIds }, schoolId: req.user.schoolId },
        include: { lab: { select: { id: true, name: true } } }
    });

    const results = { created: [], skipped: [], errors: [] };

    for (const item of items) {
        // Validate item
        if (!item.labId) {
            results.errors.push({ itemId: item.id, itemNumber: item.itemNumber, error: 'Item not assigned to any lab' });
            continue;
        }
        if (item.labId === toLabId) {
            results.skipped.push({ itemId: item.id, itemNumber: item.itemNumber, reason: 'Already in destination lab' });
            continue;
        }

        // Check for existing pending request
        const existing = await prisma.equipmentShiftRequest.findFirst({
            where: { itemId: item.id, status: 'pending' }
        });
        if (existing) {
            results.skipped.push({ itemId: item.id, itemNumber: item.itemNumber, reason: 'Pending request exists' });
            continue;
        }

        // Create shift request
        try {
            const shiftRequest = await prisma.equipmentShiftRequest.create({
                data: {
                    itemId: item.id,
                    fromLabId: item.labId,
                    toLabId,
                    requestedById: req.user.id,
                    reason
                }
            });
            results.created.push({ itemId: item.id, itemNumber: item.itemNumber, requestId: shiftRequest.id });
        } catch (error) {
            results.errors.push({ itemId: item.id, itemNumber: item.itemNumber, error: error.message });
        }
    }

    const notFound = itemIds.filter(id => !items.find(i => i.id === id));
    notFound.forEach(id => results.errors.push({ itemId: id, error: 'Item not found' }));

    res.status(201).json({
        success: true,
        message: `Created ${results.created.length} shift request(s)`,
        data: results
    });
}));

/**
 * @route   GET /api/labs/shift-requests
 * @desc    Get all shift requests (with optional status filter)
 * @access  Private (Admin, Lab Assistant)
 */
router.get('/shift-requests', authenticate, authorize('admin', 'principal', 'lab_assistant'), asyncHandler(async (req, res) => {
    const { status, labId } = req.query;
    const schoolId = req.user.schoolId;

    console.log('[GET /labs/shift-requests] schoolId:', schoolId, 'status:', status, 'labId:', labId);

    try {
        let where = {};

        if (status) {
            where.status = status;
        }

        if (labId) {
            where.OR = [{ fromLabId: labId }, { toLabId: labId }];
        }

        // Get labs for this school
        const schoolLabs = await prisma.lab.findMany({
            where: { schoolId },
            select: { id: true }
        });
        const labIds = schoolLabs.map(l => l.id);

        console.log('[GET /labs/shift-requests] Found', labIds.length, 'labs');

        // Filter by school labs
        if (!labId && labIds.length > 0) {
            where.fromLabId = { in: labIds };
        }

        const shiftRequests = await prisma.equipmentShiftRequest.findMany({
            where,
            include: {
                item: { select: { id: true, itemNumber: true, itemType: true, brand: true, modelNo: true } },
                fromLab: { select: { id: true, name: true, roomNumber: true } },
                toLab: { select: { id: true, name: true, roomNumber: true } },
                requestedBy: { select: { id: true, firstName: true, lastName: true } },
                approvedBy: { select: { id: true, firstName: true, lastName: true } }
            },
            orderBy: { requestedAt: 'desc' }
        });

        console.log('[GET /labs/shift-requests] Found', shiftRequests.length, 'requests');

        res.json({
            success: true,
            data: { shiftRequests }
        });
    } catch (error) {
        console.error('[GET /labs/shift-requests] ERROR:', error.message);
        console.error('[GET /labs/shift-requests] STACK:', error.stack);
        res.status(500).json({
            success: false,
            message: 'Failed to load shift requests: ' + error.message
        });
    }
}));

/**
 * @route   PUT /api/labs/shift-requests/:id/approve
 * @desc    Approve a shift request (Admin only)
 * @access  Private (Admin)
 */
router.put('/shift-requests/:id/approve', authenticate, authorize('admin', 'principal'), asyncHandler(async (req, res) => {
    const { adminNotes } = req.body;

    const shiftRequest = await prisma.equipmentShiftRequest.findUnique({
        where: { id: req.params.id },
        include: {
            item: true,
            fromLab: { select: { id: true, name: true } },
            toLab: { select: { id: true, name: true } }
        }
    });

    if (!shiftRequest) {
        return res.status(404).json({ success: false, message: 'Shift request not found' });
    }

    if (shiftRequest.status !== 'pending' && shiftRequest.status !== 'approved') {
        return res.status(400).json({ success: false, message: `Cannot approve a request with status: ${shiftRequest.status}` });
    }

    // Atomically approve the request, move the item to the new lab, and record history
    const [updated, updatedItem, history] = await prisma.$transaction([
        prisma.equipmentShiftRequest.update({
            where: { id: req.params.id },
            data: {
                status: 'completed',
                approvedById: req.user.id,
                approvedAt: new Date(),
                completedAt: new Date(),
                adminNotes
            },
            include: {
                item: { select: { id: true, itemNumber: true, itemType: true, labId: true } },
                fromLab: { select: { id: true, name: true } },
                toLab: { select: { id: true, name: true } },
                requestedBy: { select: { id: true, firstName: true, lastName: true } },
                approvedBy: { select: { id: true, firstName: true, lastName: true } }
            }
        }),
        prisma.labItem.update({
            where: { id: shiftRequest.itemId },
            data: { labId: shiftRequest.toLabId }
        }),
        prisma.equipmentShiftHistory.create({
            data: {
                itemId: shiftRequest.itemId,
                fromLabId: shiftRequest.fromLabId,
                toLabId: shiftRequest.toLabId,
                shiftedById: req.user.id,
                approvedById: req.user.id,
                shiftRequestId: shiftRequest.id,
                notes: adminNotes || 'Shift request approved and item moved'
            }
        })
    ]);

    // Send notification to requester
    if (shiftRequest.requestedById) {
        await prisma.notification.create({
            data: {
                userId: shiftRequest.requestedById,
                title: 'Shift Request Approved & Completed',
                message: `Your request to move ${shiftRequest.item.itemNumber} from ${shiftRequest.fromLab.name} to ${shiftRequest.toLab.name} has been approved and the item has been moved.`,
                is_read: false
            }
        }).catch(err => console.warn('[Notification] Send failed:', err.message));
    }

    res.json({
        success: true,
        message: `${shiftRequest.item.itemNumber} approved and successfully moved to ${shiftRequest.toLab.name}`,
        data: { shiftRequest: updated, item: updatedItem, history }
    });
}));

/**
 * @route   PUT /api/labs/shift-requests/:id/reject
 * @desc    Reject a shift request (Admin only)
 * @access  Private (Admin)
 */
router.put('/shift-requests/:id/reject', authenticate, authorize('admin', 'principal'), asyncHandler(async (req, res) => {
    const { adminNotes } = req.body;

    const shiftRequest = await prisma.equipmentShiftRequest.findUnique({
        where: { id: req.params.id }
    });

    if (!shiftRequest) {
        return res.status(404).json({ success: false, message: 'Shift request not found' });
    }

    if (shiftRequest.status !== 'pending') {
        return res.status(400).json({ success: false, message: `Cannot reject a request with status: ${shiftRequest.status}` });
    }

    const updated = await prisma.equipmentShiftRequest.update({
        where: { id: req.params.id },
        data: {
            status: 'rejected',
            approvedById: req.user.id,
            approvedAt: new Date(),
            adminNotes
        },
        include: {
            item: { select: { id: true, itemNumber: true, itemType: true } },
            fromLab: { select: { id: true, name: true } },
            toLab: { select: { id: true, name: true } }
        }
    });

    // Send notification to requester
    await prisma.notification.create({
        data: {
            userId: shiftRequest.requestedById,
            title: 'Shift Request Rejected',
            message: `Your request to move ${updated.item.itemNumber} from ${updated.fromLab.name} to ${updated.toLab.name} has been rejected.${adminNotes ? ' Reason: ' + adminNotes : ''}`,
            is_read: false
        }
    });

    res.json({
        success: true,
        message: 'Shift request rejected',
        data: { shiftRequest: updated }
    });
}));

/**
 * @route   PUT /api/labs/shift-requests/:id/complete
 * @desc    Complete an approved shift request (moves the item)
 * @access  Private (Admin, Lab Assistant)
 */
router.put('/shift-requests/:id/complete', authenticate, authorize('admin', 'principal', 'lab_assistant'), asyncHandler(async (req, res) => {
    const { notes } = req.body;

    const shiftRequest = await prisma.equipmentShiftRequest.findUnique({
        where: { id: req.params.id },
        include: {
            item: true,
            fromLab: { select: { name: true } },
            toLab: { select: { name: true } }
        }
    });

    if (!shiftRequest) {
        return res.status(404).json({ success: false, message: 'Shift request not found' });
    }

    if (shiftRequest.status !== 'approved') {
        return res.status(400).json({ success: false, message: 'Only approved requests can be completed' });
    }

    // Use transaction to ensure atomicity
    const [updatedRequest, updatedItem, history] = await prisma.$transaction([
        // Mark request as completed
        prisma.equipmentShiftRequest.update({
            where: { id: req.params.id },
            data: {
                status: 'completed',
                completedAt: new Date()
            }
        }),
        // Move the item to the new lab
        prisma.labItem.update({
            where: { id: shiftRequest.itemId },
            data: { labId: shiftRequest.toLabId }
        }),
        // Create history record
        prisma.equipmentShiftHistory.create({
            data: {
                itemId: shiftRequest.itemId,
                fromLabId: shiftRequest.fromLabId,
                toLabId: shiftRequest.toLabId,
                shiftedById: req.user.id,
                approvedById: shiftRequest.approvedById,
                shiftRequestId: shiftRequest.id,
                notes
            }
        })
    ]);

    res.json({
        success: true,
        message: `${shiftRequest.item.itemNumber} moved from ${shiftRequest.fromLab.name} to ${shiftRequest.toLab.name}`,
        data: {
            shiftRequest: updatedRequest,
            item: updatedItem,
            history
        }
    });
}));

/**
 * @route   GET /api/labs/items/:itemId/shift-history
 * @desc    Get shift history for an item
 * @access  Private
 */
router.get('/items/:itemId/shift-history', authenticate, asyncHandler(async (req, res) => {
    const { itemId } = req.params;

    // Verify item exists and belongs to school
    const item = await prisma.labItem.findFirst({
        where: { id: itemId, schoolId: req.user.schoolId }
    });

    if (!item) {
        return res.status(404).json({ success: false, message: 'Item not found' });
    }

    const history = await prisma.equipmentShiftHistory.findMany({
        where: { itemId },
        include: {
            fromLab: { select: { id: true, name: true } },
            toLab: { select: { id: true, name: true } },
            shiftedBy: { select: { id: true, firstName: true, lastName: true } },
            approvedBy: { select: { id: true, firstName: true, lastName: true } }
        },
        orderBy: { shiftedAt: 'desc' }
    });

    res.json({
        success: true,
        data: { history }
    });
}));

// ==================== LAPTOP ISSUANCE ====================

/**
 * Generate voucher number
 */
async function generateVoucherNumber(prisma) {
    const today = new Date();
    const dateStr = today.toISOString().slice(0, 10).replace(/-/g, '');
    const count = await prisma.laptopIssuance.count();
    return `LV-${dateStr}-${String(count + 1).padStart(4, '0')}`;
}

/**
 * @route   GET /api/labs/laptop-issuances
 * @desc    Get all laptop issuances
 * @access  Private (Admin, Lab Assistant)
 */
router.get('/laptop-issuances', authenticate, authorize('admin', 'principal', 'lab_assistant'), asyncHandler(async (req, res) => {
    const { status, laptopId, issuedToId } = req.query;
    const where = { schoolId: req.user.schoolId };

    if (status) where.status = status;
    if (laptopId) where.laptopId = laptopId;
    if (issuedToId) where.issuedToId = issuedToId;

    const issuances = await prisma.laptopIssuance.findMany({
        where,
        include: {
            laptop: { select: { id: true, itemNumber: true, brand: true, modelNo: true, serialNo: true } },
            issuedTo: { select: { id: true, firstName: true, lastName: true, email: true, role: true } },
            issuedBy: { select: { id: true, firstName: true, lastName: true } },
            receivedBy: { select: { id: true, firstName: true, lastName: true } }
        },
        orderBy: { issuedAt: 'desc' }
    });

    res.json({
        success: true,
        data: { issuances }
    });
}));

/**
 * @route   GET /api/labs/laptops/available
 * @desc    Get laptops available for issuance (not currently issued)
 * @access  Private (Admin, Lab Assistant)
 */
router.get('/laptops/available', authenticate, authorize('admin', 'principal', 'lab_assistant'), asyncHandler(async (req, res) => {
    try {
        // Get all laptops
        const laptops = await prisma.labItem.findMany({
            where: {
                schoolId: req.user.schoolId,
                itemType: 'laptop',
                status: 'active'
            },
            include: {
                lab: { select: { id: true, name: true } }
            }
        });

        // Try to get issued laptops (table may not exist yet)
        let issuedLaptopIds = [];
        try {
            const issuedLaptops = await prisma.laptopIssuance.findMany({
                where: { schoolId: req.user.schoolId, status: 'issued' },
                select: { laptopId: true }
            });
            issuedLaptopIds = issuedLaptops.map(i => i.laptopId);
        } catch (e) {
            // Table doesn't exist yet - all laptops are available
            console.log('laptop_issuances table not found, returning all laptops');
        }

        // Filter out laptops that are currently issued
        const availableLaptops = laptops.filter(l => !issuedLaptopIds.includes(l.id));

        res.json({
            success: true,
            data: { laptops: availableLaptops }
        });
    } catch (error) {
        console.error('Get available laptops error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Failed to load laptops',
            error: error.message
        });
    }
}));

/**
 * @route   GET /api/labs/staff-members
 * @desc    Get staff members who can receive laptops
 * @access  Private (Admin, Lab Assistant)
 */
router.get('/staff-members', authenticate, authorize('admin', 'principal', 'lab_assistant'), asyncHandler(async (req, res) => {
    const staffRoles = ['admin', 'principal', 'instructor', 'lab_assistant'];

    const staff = await prisma.user.findMany({
        where: {
            schoolId: req.user.schoolId,
            role: { in: staffRoles },
            isActive: true
        },
        select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            role: true
        },
        orderBy: [{ role: 'asc' }, { firstName: 'asc' }]
    });

    res.json({
        success: true,
        data: { staff }
    });
}));

/**
 * @route   POST /api/labs/laptop-issuances
 * @desc    Issue a laptop to a staff member
 * @access  Private (Admin, Lab Assistant)
 */
router.post('/laptop-issuances', authenticate, authorize('admin', 'principal', 'lab_assistant'), [
    body('laptopId').notEmpty().withMessage('Laptop ID required'),
    body('issuedToId').notEmpty().withMessage('Staff member ID required'),
    body('purpose').optional().isString(),
    body('expectedReturnDate').optional().isISO8601(),
    body('conditionOnIssue').optional().isString()
], asyncHandler(async (req, res) => {
    console.log('[POST /laptop-issuances] Request body:', JSON.stringify(req.body, null, 2));
    console.log('[POST /laptop-issuances] User:', req.user.id, 'School:', req.user.schoolId);

    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            console.log('[POST /laptop-issuances] Validation errors:', errors.array());
            return res.status(400).json({ success: false, errors: errors.array() });
        }

        const { laptopId, issuedToId, purpose, expectedReturnDate, conditionOnIssue, remarks } = req.body;
        console.log('[POST /laptop-issuances] Parsed data - laptopId:', laptopId, 'issuedToId:', issuedToId);

        // Verify laptop exists and is type laptop
        const laptop = await prisma.labItem.findFirst({
            where: { id: laptopId, schoolId: req.user.schoolId, itemType: 'laptop' }
        });
        console.log('[POST /laptop-issuances] Found laptop:', laptop ? laptop.itemNumber : 'NOT FOUND');

        if (!laptop) {
            return res.status(404).json({ success: false, message: 'Laptop not found or not of type laptop' });
        }

        // Check if laptop is already issued
        let existingIssuance = null;
        try {
            existingIssuance = await prisma.laptopIssuance.findFirst({
                where: { laptopId, status: 'issued' }
            });
            console.log('[POST /laptop-issuances] Existing issuance check:', existingIssuance ? 'ALREADY ISSUED' : 'Available');
        } catch (e) {
            console.error('[POST /laptop-issuances] laptop_issuances table error:', e.message);
            console.error('[POST /laptop-issuances] Full error:', e);
            return res.status(500).json({
                success: false,
                message: `Database error: ${e.message}. Have you run laptop_issuance_migration.sql?`
            });
        }

        if (existingIssuance) {
            return res.status(400).json({ success: false, message: 'This laptop is already issued' });
        }

        // Verify staff member exists and is NOT a student
        const staffMember = await prisma.user.findFirst({
            where: { id: issuedToId, schoolId: req.user.schoolId }
        });
        console.log('[POST /laptop-issuances] Found staff member:', staffMember ? `${staffMember.firstName} ${staffMember.lastName}` : 'NOT FOUND');

        if (!staffMember) {
            return res.status(404).json({ success: false, message: 'Staff member not found' });
        }

        if (staffMember.role === 'student') {
            return res.status(400).json({
                success: false,
                message: 'Laptops cannot be issued to students. Laptops can only be issued to instructors, lab assistants, or staff members.'
            });
        }

        // Build component status from individual fields
        const { screenStatus, keyboardStatus, touchpadStatus, batteryStatus, portsStatus, chargerStatus, issuedAt } = req.body;
        const componentStatus = {
            screen: screenStatus || 'working',
            keyboard: keyboardStatus || 'working',
            touchpad: touchpadStatus || 'working',
            battery: batteryStatus || 'working',
            ports: portsStatus || 'working',
            charger: chargerStatus || 'working'
        };

        const voucherNumber = await generateVoucherNumber(prisma);
        console.log('[POST /laptop-issuances] Generated voucher:', voucherNumber);

        const createData = {
            laptopId,
            issuedToId,
            issuedById: req.user.id,
            voucherNumber,
            purpose,
            issuedAt: issuedAt ? new Date(issuedAt) : new Date(),
            expectedReturnDate: expectedReturnDate ? new Date(expectedReturnDate) : null,
            conditionOnIssue: conditionOnIssue || 'good',
            componentStatus,
            remarks,
            status: 'issued',
            schoolId: req.user.schoolId
        };
        console.log('[POST /laptop-issuances] Create data:', JSON.stringify(createData, null, 2));

        const issuance = await prisma.laptopIssuance.create({
            data: createData,
            include: {
                laptop: { select: { id: true, itemNumber: true, brand: true, modelNo: true, serialNo: true } },
                issuedTo: { select: { id: true, firstName: true, lastName: true, email: true, role: true } },
                issuedBy: { select: { id: true, firstName: true, lastName: true } }
            }
        });
        console.log('[POST /laptop-issuances] Created issuance:', issuance.id, 'Voucher:', issuance.voucherNumber);

        res.status(201).json({
            success: true,
            message: `Laptop ${laptop.itemNumber} issued to ${staffMember.firstName} ${staffMember.lastName}. Voucher: ${issuance.voucherNumber}`,
            data: { issuance }
        });
    } catch (error) {
        console.error('[POST /laptop-issuances] ERROR:', error.message);
        console.error('[POST /laptop-issuances] Error code:', error.code);
        console.error('[POST /laptop-issuances] Error meta:', error.meta);
        console.error('[POST /laptop-issuances] Full error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Failed to issue laptop',
            error: error.message,
            code: error.code,
            meta: error.meta
        });
    }
}));

/**
 * @route   PUT /api/labs/laptop-issuances/:id/return
 * @desc    Mark a laptop as returned
 * @access  Private (Admin, Lab Assistant)
 */
router.put('/laptop-issuances/:id/return', authenticate, authorize('admin', 'principal', 'lab_assistant'), [
    body('conditionOnReturn').optional().isString(),
    body('returnRemarks').optional().isString()
], asyncHandler(async (req, res) => {
    const { conditionOnReturn, returnRemarks, returnedAt } = req.body;

    const issuance = await prisma.laptopIssuance.findFirst({
        where: { id: req.params.id, schoolId: req.user.schoolId }
    });

    if (!issuance) {
        return res.status(404).json({ success: false, message: 'Issuance record not found' });
    }

    if (issuance.status !== 'issued') {
        return res.status(400).json({ success: false, message: 'Laptop is not currently issued' });
    }

    const updated = await prisma.laptopIssuance.update({
        where: { id: req.params.id },
        data: {
            status: 'returned',
            returnedAt: returnedAt ? new Date(returnedAt) : new Date(),
            receivedById: req.user.id,
            conditionOnReturn: conditionOnReturn || 'good',
            returnRemarks
        },
        include: {
            laptop: { select: { id: true, itemNumber: true, brand: true } },
            issuedTo: { select: { id: true, firstName: true, lastName: true } }
        }
    });

    res.json({
        success: true,
        message: `Laptop ${updated.laptop.itemNumber} returned successfully`,
        data: { issuance: updated }
    });
}));

/**
 * @route   GET /api/labs/laptop-issuances/:id/voucher
 * @desc    Get voucher details for printing/sharing
 * @access  Private (Admin, Lab Assistant)
 */
router.get('/laptop-issuances/:id/voucher', authenticate, authorize('admin', 'principal', 'lab_assistant'), asyncHandler(async (req, res) => {
    try {
        const issuance = await prisma.laptopIssuance.findFirst({
            where: { id: req.params.id, schoolId: req.user.schoolId }
        });

        if (!issuance) {
            return res.status(404).json({ success: false, message: 'Issuance record not found' });
        }

        // Fetch related data separately to avoid Prisma include issues
        const [laptop, issuedTo, issuedBy, receivedBy, school] = await Promise.all([
            prisma.labItem.findUnique({
                where: { id: issuance.laptopId },
                select: { id: true, itemNumber: true, brand: true, modelNo: true, serialNo: true, specs: true }
            }),
            prisma.user.findUnique({
                where: { id: issuance.issuedToId },
                select: { id: true, firstName: true, lastName: true, email: true, phone: true, role: true }
            }),
            prisma.user.findUnique({
                where: { id: issuance.issuedById },
                select: { id: true, firstName: true, lastName: true, role: true }
            }),
            issuance.receivedById ? prisma.user.findUnique({
                where: { id: issuance.receivedById },
                select: { id: true, firstName: true, lastName: true }
            }) : null,
            prisma.school.findUnique({
                where: { id: issuance.schoolId },
                select: { name: true, address: true }
            })
        ]);

        res.json({
            success: true,
            data: {
                voucher: {
                    ...issuance,
                    laptop,
                    issuedTo,
                    issuedBy,
                    receivedBy,
                    school
                }
            }
        });
    } catch (error) {
        console.error('Get voucher error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Failed to load voucher',
            error: error.message
        });
    }
}));

/**
 * @route   POST /api/labs/inventory/bulk-create
 * @desc    Bulk create inventory items (usually from AI extraction)
 * @access  Private (Admin/Principal/Lab Assistant)
 */
router.post('/inventory/bulk-create', authenticate, authorize('admin', 'principal', 'lab_assistant'), asyncHandler(async (req, res) => {
    const { items } = req.body;
    
    if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, message: 'No items provided' });
    }

    const schoolId = req.user.schoolId;
    const labs = await prisma.lab.findMany({ where: { schoolId } });
    
    let createdCount = 0;
    let skippedCount = 0;
    const errors = [];

    for (const item of items) {
        try {
            // Find lab by name
            let targetLab = null;
            if (item.labName) {
                // Normalize lab name matching
                const searchName = item.labName.toLowerCase().replace(/[^a-z0-9]/g, '');
                targetLab = labs.find(l => l.name.toLowerCase().replace(/[^a-z0-9]/g, '') === searchName);
                
                // Fallback attempt: if it has "CompLab", change to "Computer Lab "
                if (!targetLab && item.labName.includes('CompLab-')) {
                    const fallbackName = item.labName.replace('CompLab-', 'Computer Lab ');
                    targetLab = labs.find(l => l.name.toLowerCase() === fallbackName.toLowerCase());
                }
            }

            if (!targetLab) {
                errors.push(`Lab not found for item ${item.serialNumber || 'unknown'}: ${item.labName}`);
                skippedCount++;
                continue;
            }

            // Check if already exists
            const existing = await prisma.labItem.findFirst({
                where: { labId: targetLab.id, serialNo: item.serialNumber }
            });

            if (existing) {
                skippedCount++;
                continue;
            }

            // Map AI columns to specs
            const specs = {};
            if (item.monitorSerial) specs.monitorSerial = item.monitorSerial;
            if (item.upsSerial) specs.upsSerial = item.upsSerial;

            await prisma.labItem.create({
                data: {
                    labId: targetLab.id,
                    schoolId: schoolId,
                    itemType: 'pc', // Default for now
                    itemNumber: item.serialNumber,
                    serialNo: item.serialNumber,
                    brand: item.brand || 'Unknown',
                    modelNo: item.modelNo || 'Unknown',
                    status: 'active',
                    notes: 'Extracted via AI from document',
                    specs: specs
                }
            });
            createdCount++;
        } catch (err) {
            console.error('Error adding item:', err);
            errors.push(`Failed to add item ${item.serialNumber}: ${err.message}`);
            skippedCount++;
        }
    }

    res.json({
        success: true,
        message: `Successfully created ${createdCount} items. Skipped/Failed: ${skippedCount}`,
        data: { created: createdCount, skipped: skippedCount, errors }
    });
}));

/**
 * Classroom Hardware Loan Vouchers (Panels, Tabs, OPS & Accessories)
 */
router.get('/classroom-loan-vouchers', authenticate, authorize('admin', 'principal', 'instructor', 'lab_assistant'), asyncHandler(async (req, res) => {
    try {
        const notes = await prisma.adminNote.findMany({
            where: {
                category: 'classroom_loan_voucher'
            },
            orderBy: { createdAt: 'desc' }
        });

        const vouchers = notes.map(n => {
            try {
                const parsed = JSON.parse(n.content);
                return {
                    id: n.id,
                    ...parsed,
                    createdAt: n.createdAt,
                    updatedAt: n.updatedAt
                };
            } catch {
                return null;
            }
        }).filter(Boolean);

        res.json({ success: true, data: { vouchers } });
    } catch (err) {
        console.error('Failed to get classroom loan vouchers:', err);
        res.status(500).json({ success: false, message: 'Failed to load classroom loan vouchers' });
    }
}));

router.post('/classroom-loan-vouchers', authenticate, authorize('admin', 'principal', 'instructor', 'lab_assistant'), asyncHandler(async (req, res) => {
    try {
        const { roomNumber, classSection, staffName, staffDesignation, academicSession, items, conditions, dateStr } = req.body;
        if (!roomNumber) {
            return res.status(400).json({ success: false, message: 'Room number is required' });
        }

        const voucherData = {
            voucherNo: req.body.voucherNo || `LV-${academicSession || '2024-25'}-RM${String(roomNumber).replace(/\D/g, '').padStart(2, '0') || roomNumber}`,
            roomNumber,
            classSection: classSection || '',
            staffName: staffName || '',
            staffDesignation: staffDesignation || 'Class Incharge',
            academicSession: academicSession || '2024-2025',
            dateStr: dateStr || new Date().toLocaleString(),
            items: items || [],
            conditions: conditions || [
                'The Receiver is fully responsible for the physical safety and proper operation of the issued hardware.',
                'Any loss, damage, or technical fault must be reported to the issuing authority immediately.',
                'The hardware must be used solely for the official or stated purpose of this loan.',
                'The item must be returned on the due date or upon immediate demand by the issuing authority.'
            ]
        };

        const note = await prisma.adminNote.create({
            data: {
                title: `Room ${roomNumber} Loan Voucher`,
                content: JSON.stringify(voucherData),
                category: 'classroom_loan_voucher',
                authorId: req.user.id
            }
        });

        res.status(201).json({
            success: true,
            message: `Loan voucher created for Room ${roomNumber}`,
            data: { voucher: { id: note.id, ...voucherData, createdAt: note.createdAt } }
        });
    } catch (err) {
        console.error('Failed to create classroom loan voucher:', err);
        res.status(500).json({ success: false, message: 'Failed to create classroom loan voucher' });
    }
}));

router.put('/classroom-loan-vouchers/:id', authenticate, authorize('admin', 'principal', 'instructor', 'lab_assistant'), asyncHandler(async (req, res) => {
    try {
        const existing = await prisma.adminNote.findUnique({
            where: { id: req.params.id }
        });
        if (!existing || existing.category !== 'classroom_loan_voucher') {
            return res.status(404).json({ success: false, message: 'Voucher not found' });
        }

        const oldContent = (() => { try { return JSON.parse(existing.content); } catch { return {}; } })();
        const updatedVoucher = { ...oldContent, ...req.body };

        const updated = await prisma.adminNote.update({
            where: { id: req.params.id },
            data: {
                title: `Room ${updatedVoucher.roomNumber || oldContent.roomNumber} Loan Voucher`,
                content: JSON.stringify(updatedVoucher),
                updatedAt: new Date()
            }
        });

        res.json({
            success: true,
            message: 'Classroom voucher updated',
            data: { voucher: { id: updated.id, ...updatedVoucher, updatedAt: updated.updatedAt } }
        });
    } catch (err) {
        console.error('Failed to update classroom loan voucher:', err);
        res.status(500).json({ success: false, message: 'Failed to update classroom loan voucher' });
    }
}));

router.delete('/classroom-loan-vouchers/:id', authenticate, authorize('admin', 'principal', 'instructor', 'lab_assistant'), asyncHandler(async (req, res) => {
    try {
        await prisma.adminNote.delete({
            where: { id: req.params.id }
        });
        res.json({ success: true, message: 'Classroom loan voucher deleted' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Failed to delete classroom loan voucher' });
    }
}));

/**
 * @route   GET /api/labs/classroom-mapping
 * @desc    Get room-to-class and class-to-incharge mappings, and current academic session
 * @access  Private
 */
router.get('/classroom-mapping', authenticate, asyncHandler(async (req, res) => {
    try {
        const schoolId = req.user.schoolId;

        // Fetch current active academic session
        const currentAcademicYear = await prisma.academicYear.findFirst({
            where: { schoolId, isCurrent: true },
            select: { id: true, yearLabel: true, isCurrent: true, startDate: true, endDate: true }
        });

        // Query rooms with class and incharge mappings
        const roomsQuery = await prisma.$queryRaw`
            SELECT 
                c.id,
                c.room_number as "roomNumber",
                c.room_name as "roomName",
                c.room_type as "roomType",
                c.class_id as "classId",
                cl.name as "className",
                cl.section,
                cl.grade_level as "gradeLevel",
                u.id as "staffId",
                u.first_name as "firstName",
                u.last_name as "lastName",
                u.role as "staffRole",
                COALESCE(ci.designation, 'Class Incharge / PGT') as "designation"
            FROM classrooms c
            LEFT JOIN classes cl ON c.class_id = cl.id
            LEFT JOIN class_incharges ci ON cl.id = ci.class_id AND ci.is_primary = true
            LEFT JOIN users u ON ci.staff_id = u.id
            WHERE c.school_id = ${schoolId}::uuid
            ORDER BY 
                CASE 
                    WHEN c.room_number ~ '^[0-9]+$' THEN c.room_number::int 
                    ELSE 999 
                END ASC,
                c.room_number ASC;
        `;

        const rooms = (roomsQuery || []).map(r => ({
            id: r.id,
            roomNumber: r.roomNumber,
            roomName: r.roomName || `Room ${r.roomNumber}`,
            roomType: r.roomType || 'classroom',
            classId: r.classId,
            className: r.className || `Room ${r.roomNumber}`,
            section: r.section || '',
            gradeLevel: r.gradeLevel,
            staffId: r.staffId,
            staffName: r.firstName ? `${r.firstName} ${r.lastName || ''}`.trim() : 'Class Incharge',
            staffDesignation: r.designation || 'Class Incharge / PGT'
        }));

        // Also fetch school labs so both classrooms and labs are available for hardware issuance
        const labs = await prisma.lab.findMany({
            where: { schoolId },
            select: { id: true, name: true, roomNumber: true }
        });

        const labLocations = (labs || []).map(l => ({
            id: l.id,
            roomNumber: l.roomNumber || l.name,
            roomName: l.name,
            roomType: 'lab',
            classId: null,
            className: l.name,
            section: '',
            gradeLevel: null,
            staffId: null,
            staffName: 'Lab Incharge',
            staffDesignation: 'Lab Incharge / Instructor'
        }));

        const allLocations = [...rooms, ...labLocations];

        res.json({
            success: true,
            data: {
                rooms: allLocations,
                classrooms: allLocations,
                labs: labLocations,
                currentAcademicYear: currentAcademicYear || { yearLabel: '2026-27' }
            }
        });
    } catch (err) {
        console.error('Failed to get classroom mappings:', err);
        res.status(500).json({ success: false, message: 'Failed to load classroom mappings' });
    }
}));

/**
 * @route   GET /api/labs/inventory-devices
 * @desc    Get inventory devices available for loan vouchers (filters out already assigned items)
 * @access  Private
 */
router.get('/inventory-devices', authenticate, asyncHandler(async (req, res) => {
    try {
        const schoolId = req.user.schoolId;
        const { currentVoucherId } = req.query;

        // 1. Find devices already assigned in laptop issuances
        const activeLaptopIssuances = await prisma.laptopIssuance.findMany({
            where: { schoolId, status: 'issued' },
            select: { laptopId: true }
        });
        const assignedLaptopIds = new Set(activeLaptopIssuances.map(i => i.laptopId).filter(Boolean));

        // 2. Find devices already assigned in other classroom loan vouchers
        const loanVouchers = await prisma.adminNote.findMany({
            where: { category: 'classroom_loan_voucher' },
            select: { id: true, content: true }
        });

        const assignedSerialNumbers = new Set();
        const assignedItemNumbers = new Set();

        for (const note of loanVouchers) {
            // If editing a voucher, its own items can be kept
            if (currentVoucherId && note.id === currentVoucherId) continue;
            try {
                const parsed = JSON.parse(note.content);
                if (Array.isArray(parsed.items)) {
                    for (const item of parsed.items) {
                        if (item.serialNo && typeof item.serialNo === 'string') {
                            const trimmed = item.serialNo.trim().toUpperCase();
                            // Only treat actual serial numbers as unique (not "Qty - 1" or generic text)
                            if (trimmed && !trimmed.startsWith('QTY')) {
                                assignedSerialNumbers.add(trimmed);
                            }
                        }
                    }
                }
            } catch {}
        }

        // 3. Fetch lab items that are active
        const allItems = await prisma.labItem.findMany({
            where: { schoolId, status: 'active' },
            select: {
                id: true,
                itemNumber: true,
                itemType: true,
                brand: true,
                modelNo: true,
                serialNo: true,
                specs: true,
                lab: { select: { id: true, name: true, roomNumber: true } }
            },
            orderBy: [{ itemType: 'asc' }, { itemNumber: 'asc' }]
        });

        // 4. Filter out items that are already assigned
        const availableDevices = allItems.filter(item => {
            if (assignedLaptopIds.has(item.id)) return false;
            if (item.serialNo) {
                const sn = item.serialNo.trim().toUpperCase();
                if (assignedSerialNumbers.has(sn)) return false;
            }
            return true;
        });

        res.json({
            success: true,
            data: {
                devices: availableDevices,
                totalCount: allItems.length,
                availableCount: availableDevices.length
            }
        });
    } catch (err) {
        console.error('Failed to get inventory devices:', err);
        res.status(500).json({ success: false, message: 'Failed to load inventory devices' });
    }
}));

// ===================================================================
// LAB DESIGNER & CAPACITY PLANNING SYSTEM ROUTES
// ===================================================================

/**
 * @route   GET /api/labs/capacity-analysis
 * @desc    Compare class enrollments against lab capacities with batch splitting recommendations
 * @access  Private
 */
router.get('/capacity-analysis', authenticate, asyncHandler(async (req, res) => {
    const schoolId = req.user.schoolId;
    const labWhere = { status: 'active' };
    const classWhere = {};
    if (schoolId) {
        labWhere.schoolId = schoolId;
        classWhere.schoolId = schoolId;
    }

    // Fetch all active classes
    const classes = await prisma.class.findMany({
        where: classWhere,
        include: {
            assignedComputerLab: { select: { id: true, name: true, roomNumber: true, capacity: true } },
            classTeacher: { select: { id: true, firstName: true, lastName: true } },
            _count: { select: { enrollments: true } }
        },
        orderBy: [{ gradeLevel: 'asc' }, { name: 'asc' }]
    });

    // Fetch all active labs with their assigned classes and chair allocations
    const labs = await prisma.lab.findMany({
        where: labWhere,
        include: {
            assignedClasses: {
                select: {
                    id: true,
                    name: true,
                    gradeLevel: true,
                    stream: true,
                    _count: { select: { enrollments: true } }
                }
            },
            incharge: { select: { id: true, firstName: true, lastName: true, email: true } },
            _count: { select: { chairAllocations: true } }
        },
        orderBy: { name: 'asc' }
    });

    // Per-lab capacity analysis
    const labAnalysis = labs.map(lab => {
        const assignedClasses = (lab.assignedClasses || []).map(cls => ({
            id: cls.id,
            name: cls.name,
            gradeLevel: cls.gradeLevel,
            stream: cls.stream,
            studentCount: cls._count?.enrollments ?? 0
        }));

        const maxClassStrength = assignedClasses.length > 0
            ? Math.max(...assignedClasses.map(c => c.studentCount))
            : 0;

        const overcapacityAlert = maxClassStrength > (lab.capacity || 40);

        // Recommended batch split
        let recommendedBatches = null;
        if (overcapacityAlert) {
            const batchASize = Math.ceil(maxClassStrength / 2);
            const batchBSize = maxClassStrength - batchASize;
            recommendedBatches = { batchA: batchASize, batchB: batchBSize };
        }

        return {
            id: lab.id,
            name: lab.name || 'Laboratory',
            roomNumber: lab.roomNumber || '',
            capacity: lab.capacity || 40,
            incharge: lab.incharge,
            assignedClasses,
            maxClassStrength,
            overcapacityAlert,
            recommendedBatches,
            allocatedChairsCount: lab._count?.chairAllocations ?? 0
        };
    });

    // Analyze capacity variance per class
    const classAnalysis = classes.map(cls => {
        const studentCount = cls._count?.enrollments ?? 0;
        const compLab = cls.assignedComputerLab || labs.find(l => l.roomNumber === 'ROOM-101');
        const scienceLabLimit = 35; // Physical limit for Physics, Chemistry, Biology labs
        const compLabLimit = compLab ? compLab.capacity : 40;

        const isOverScienceCapacity = studentCount > scienceLabLimit;
        const isOverCompCapacity = studentCount > compLabLimit;

        // Recommended batch split
        const batchASize = Math.ceil(studentCount / 2);
        const batchBSize = studentCount - batchASize;

        return {
            classId: cls.id,
            className: cls.name,
            gradeLevel: cls.gradeLevel,
            stream: cls.stream,
            studentCount,
            incharge: cls.classTeacher ? `${cls.classTeacher.firstName} ${cls.classTeacher.lastName || ''}`.trim() : 'Unassigned',
            assignedComputerLab: compLab ? { id: compLab.id, name: compLab.name, roomNumber: compLab.roomNumber, capacity: compLab.capacity } : null,
            scienceLabLimit,
            compLabLimit,
            isOverScienceCapacity,
            isOverCompCapacity,
            scienceVariance: studentCount - scienceLabLimit,
            compVariance: studentCount - compLabLimit,
            recommendedBatches: {
                batchA: batchASize,
                batchB: batchBSize
            }
        };
    });

    res.json({
        success: true,
        data: {
            classesCount: classes.length,
            labsCount: labs.length,
            analysis: labAnalysis,
            labs: labAnalysis,
            classAnalysis
        }
    });
}));

const DEFAULT_COMPUTER_LAB_DIMENSIONS = {
    lengthMeters: 7.79,
    breadthMeters: 5.67,
    heightMeters: 3.25,
    rotation: 0,
    scale: 100,
    door: {
        wall: 'bottom',
        offset: 254,
        width: 124,
        heightMeters: 2.04,
        isDouble: true,
        swing: 'inside',
        label: 'MAIN DOUBLE DOOR'
    }
};

function normalizeLabLayoutConfig(labName, rawConfig) {
    const cfg = rawConfig && typeof rawConfig === 'object' ? { ...rawConfig } : {};
    const isComputerLab = String(labName || '').toLowerCase().includes('computer');
    if (isComputerLab) {
        const savedDims = cfg.roomDimensions || {};
        const savedDoor = savedDims.door || {};
        cfg.roomDimensions = {
            ...DEFAULT_COMPUTER_LAB_DIMENSIONS,
            ...savedDims,
            heightMeters: Number(savedDims.heightMeters || DEFAULT_COMPUTER_LAB_DIMENSIONS.heightMeters),
            door: {
                ...DEFAULT_COMPUTER_LAB_DIMENSIONS.door,
                ...savedDoor,
                width: Number(savedDoor.width || DEFAULT_COMPUTER_LAB_DIMENSIONS.door.width),
                heightMeters: Number(savedDoor.heightMeters || DEFAULT_COMPUTER_LAB_DIMENSIONS.door.heightMeters),
                isDouble: typeof savedDoor.isDouble === 'boolean' ? savedDoor.isDouble : Number(savedDoor.width || 124) >= 110
            }
        };
    }
    if (Array.isArray(cfg.elements)) {
        cfg.elements = cfg.elements.map(el => {
            if (!el || typeof el !== 'object') return el;
            const type = String(el.type || '').toLowerCase();
            const isTable = type === 'table' || type === 'desk';
            return {
                ...el,
                width: Number(el.width ?? (isTable ? 119 : 60)),
                height: Number(el.height ?? el.depth ?? (isTable ? 60 : 50)),
                ...(isTable ? { heightMeters: Number(el.heightMeters || 0.73) } : {})
            };
        });
    }
    if (Array.isArray(cfg.cables)) {
        cfg.cables = cfg.cables.map((c, idx) => ({
            ...c,
            id: c.id || `cable-${c.fromId || c.from}-${c.toId || c.to}-${idx}`,
            fromId: c.fromId || c.from,
            toId: c.toId || c.to
        }));
    }
    return cfg;
}

/**
 * @route   GET /api/labs/:id/layout
 * @desc    Get complete canvas layout configuration, inventory items, and chair allocations
 * @access  Private
 */
router.get('/:id/layout', authenticate, asyncHandler(async (req, res) => {
    const { id } = req.params;
    const schoolId = req.user.schoolId;

    const lab = await prisma.lab.findFirst({
        where: { id, schoolId },
        include: {
            incharge: { select: { id: true, firstName: true, lastName: true, email: true } },
            assignedClasses: {
                select: {
                    id: true,
                    name: true,
                    gradeLevel: true,
                    stream: true,
                    _count: { select: { enrollments: true } }
                }
            }
        }
    });

    if (!lab) {
        return res.status(404).json({ success: false, message: 'Lab not found' });
    }

    // Fetch active chair allocations in this lab
    const chairAllocations = await prisma.labChairAllocation.findMany({
        where: { labId: id },
        include: {
            class: { select: { id: true, name: true, stream: true } },
            student: { select: { id: true, firstName: true, lastName: true, admissionNumber: true } }
        }
    });

    const normalizedLab = {
        ...lab,
        layoutConfig: normalizeLabLayoutConfig(lab.name, lab.layoutConfig)
    };

    res.json({
        success: true,
        data: {
            ...normalizedLab,
            chairAllocations
        }
    });
}));

/**
 * @route   PUT /api/labs/:id/layout
 * @desc    Save updated canvas layoutConfig (tables, chairs, devices, cables, almirah shelves)
 * @access  Private (Admin, Principal, Instructor)
 */
router.put('/:id/layout', authenticate, authorize('admin', 'principal', 'instructor', 'lab_assistant'), asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { layoutConfig } = req.body;
    const schoolId = req.user.schoolId;

    if (!layoutConfig) {
        return res.status(400).json({ success: false, message: 'layoutConfig is required' });
    }

    const existing = await prisma.lab.findFirst({
        where: { id, ...(schoolId && { schoolId }) },
        select: { id: true }
    });
    if (!existing) {
        return res.status(404).json({ success: false, message: 'Lab not found' });
    }

    const updated = await prisma.lab.update({
        where: { id: existing.id },
        data: { layoutConfig }
    });

    res.json({ success: true, message: 'Lab layout configuration saved successfully', data: updated });
}));

/**
 * @route   GET /api/labs/:id/inventory-pool
 * @desc    Get all inventory items belonging to this lab with placed vs available status
 * @access  Private
 */
router.get('/:id/inventory-pool', authenticate, asyncHandler(async (req, res) => {
    const { id } = req.params;
    const schoolId = req.user.schoolId;

    const lab = await prisma.lab.findFirst({
        where: { id, schoolId },
        select: { id: true, layoutConfig: true }
    });

    if (!lab) {
        return res.status(404).json({ success: false, message: 'Lab not found' });
    }

    // Find which itemNumbers or IDs are placed in layoutConfig.elements
    const placedInvIds = new Set();
    const placedItemNumbers = new Set();
    if (lab.layoutConfig && Array.isArray(lab.layoutConfig.elements)) {
        lab.layoutConfig.elements.forEach(el => {
            if (el.invId) placedInvIds.add(el.invId);
            if (el.itemNumber) placedItemNumbers.add(el.itemNumber);
            if (el.label) placedItemNumbers.add(el.label);
        });
    }

    // Fetch all lab items
    const allItems = await prisma.labItem.findMany({
        where: { labId: id, schoolId, status: 'active' },
        select: {
            id: true,
            itemNumber: true,
            itemType: true,
            brand: true,
            modelNo: true,
            serialNo: true,
            specs: true,
            imageUrl: true
        },
        orderBy: [{ itemType: 'asc' }, { itemNumber: 'asc' }]
    });

    const pool = allItems.map(item => {
        const isPlaced = placedInvIds.has(item.id) || placedItemNumbers.has(item.itemNumber);
        return {
            ...item,
            placed: isPlaced
        };
    });

    res.json({
        success: true,
        data: {
            total: pool.length,
            placedCount: pool.filter(p => p.placed).length,
            availableCount: pool.filter(p => !p.placed).length,
            items: pool,
            inventory: pool
        }
    });
}));

/**
 * @route   GET /api/labs/:id/chair-allocations
 * @desc    Get chair and computer allocations for a specific class & session in this lab
 * @access  Private
 */
router.get('/:id/chair-allocations', authenticate, asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { classId, sessionId } = req.query;
    const schoolId = req.user.schoolId;

    const lab = await prisma.lab.findFirst({
        where: { id, ...(schoolId && { schoolId }) },
        select: { id: true }
    });
    if (!lab) {
        return res.status(404).json({ success: false, message: 'Lab not found' });
    }

    const where = { labId: id };
    if (classId) where.classId = classId;
    if (sessionId) {
        where.OR = [
            { sessionId },
            { sessionId: null }
        ];
    }

    const allocations = await prisma.labChairAllocation.findMany({
        where,
        include: {
            student: { select: { id: true, firstName: true, lastName: true, admissionNumber: true } },
            class: { select: { id: true, name: true, stream: true } }
        },
        orderBy: { chairIdentifier: 'asc' }
    });

    // Hydrate roll numbers from ClassEnrollment (rollNumber lives on ClassEnrollment, not User)
    const studentIds = [...new Set(allocations.map(a => a.studentId).filter(Boolean))];
    const classIds = [...new Set(allocations.map(a => a.classId).filter(Boolean))];
    const rollMap = new Map();
    if (studentIds.length > 0 && classIds.length > 0) {
        const enrollments = await prisma.classEnrollment.findMany({
            where: {
                studentId: { in: studentIds },
                classId: { in: classIds }
            },
            select: { classId: true, studentId: true, rollNumber: true }
        });
        enrollments.forEach(enr => {
            rollMap.set(`${enr.classId}:${enr.studentId}`, enr.rollNumber);
        });
    }

    const hydratedAllocations = allocations.map(a => ({
        ...a,
        student: a.student
            ? {
                ...a.student,
                rollNumber: rollMap.get(`${a.classId}:${a.studentId}`) ?? null
            }
            : null
    }));

    res.json({ success: true, data: { allocations: hydratedAllocations }, allocations: hydratedAllocations });
}));

/**
 * @route   POST /api/labs/:id/chair-allocation
 * @desc    Assign a student to a chair & computer in this lab for a class session
 * @access  Private (Admin, Principal, Instructor)
 */
router.post('/:id/chair-allocation', authenticate, authorize('admin', 'principal', 'instructor', 'lab_assistant'), asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { classId, studentId, chairIdentifier, computerIdentifier, sessionId, academicYearId, stationNumber, batch = 'ALL' } = req.body;
    const schoolId = req.user.schoolId;

    if (!classId || !chairIdentifier) {
        return res.status(400).json({ success: false, message: 'classId and chairIdentifier are required' });
    }

    const lab = await prisma.lab.findFirst({
        where: { id, ...(schoolId && { schoolId }) }
    });
    if (!lab) {
        return res.status(404).json({ success: false, message: 'Lab not found' });
    }

    // If studentId is null/empty, unassign the chair for this class
    if (!studentId) {
        await prisma.labChairAllocation.deleteMany({
            where: {
                labId: id,
                classId,
                chairIdentifier
            }
        });
        return res.json({ success: true, message: 'Chair unassigned successfully', data: null });
    }

    const cls = await prisma.class.findUnique({ where: { id: classId } });
    if (!cls) {
        return res.status(404).json({ success: false, message: 'Class not found' });
    }

    // Validation: If this is a Computer Lab, ensure class is assigned to this computer lab
    if (lab.roomNumber === 'ROOM-101' || lab.roomNumber === 'ROOM-102' || (lab.name || '').toLowerCase().includes('computer')) {
        if (cls.assignedComputerLabId && cls.assignedComputerLabId !== id) {
            return res.status(400).json({
                success: false,
                message: `Class ${cls.name} is strictly assigned to another computer lab and cannot be mapped here.`
            });
        }
    }

    const isUuid = academicYearId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(academicYearId);
    const safeAcademicYearId = isUuid ? academicYearId : (cls.academicYearId || null);

    // Move-safe transactional upsert: clear any prior seat held by the same student in this lab+class
    // so moving a student to a new chair never collides with unique_student_per_lab_class.
    const allocation = await prisma.$transaction(async (tx) => {
        await tx.labChairAllocation.deleteMany({
            where: {
                labId: id,
                classId,
                studentId,
                NOT: { chairIdentifier }
            }
        });

        return tx.labChairAllocation.upsert({
            where: {
                unique_chair_per_class: {
                    labId: id,
                    classId,
                    chairIdentifier
                }
            },
            update: {
                studentId,
                computerIdentifier: computerIdentifier || null,
                sessionId: sessionId || null,
                academicYearId: safeAcademicYearId,
                stationNumber: stationNumber || null,
                batch
            },
            create: {
                labId: id,
                classId,
                studentId,
                chairIdentifier,
                computerIdentifier: computerIdentifier || null,
                sessionId: sessionId || null,
                academicYearId: safeAcademicYearId,
                stationNumber: stationNumber || null,
                batch
            },
            include: {
                student: { select: { id: true, firstName: true, lastName: true, admissionNumber: true } }
            }
        });
    });

    res.json({ success: true, message: 'Chair & Computer mapped successfully', data: allocation });
}));

/**
 * @route   POST /api/labs/:id/auto-seat-allocation
 * @desc    Automatically allocate enrolled students of a class to lab chairs & computers
 * @access  Private
 */
router.post('/:id/auto-seat-allocation', authenticate, authorize('admin', 'principal', 'instructor'), asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { classId, chairPrefix, sessionId } = req.body;
    const schoolId = req.user.schoolId;

    if (!classId) {
        return res.status(400).json({ success: false, message: 'classId is required' });
    }

    const lab = await prisma.lab.findFirst({ where: { id, ...(schoolId && { schoolId }) } });
    const cls = await prisma.class.findUnique({
        where: { id: classId },
        include: {
            enrollments: {
                where: { status: 'active' },
                orderBy: { rollNumber: 'asc' }
            }
        }
    });

    if (!lab || !cls) return res.status(404).json({ success: false, message: 'Lab or Class not found' });

    // Determine prefix e.g. CL1-CH or CL2-CH
    const defaultPrefix = lab.roomNumber === 'ROOM-101' ? 'CL1-CH' :
                          lab.roomNumber === 'ROOM-102' ? 'CL2-CH' :
                          lab.roomNumber === 'ROOM-204' ? 'PHY-CH' :
                          lab.roomNumber === 'ROOM-302' ? 'CHEM-CH' : 'BIO-CH';
    const prefix = chairPrefix || defaultPrefix;

    const pcPrefix = lab.roomNumber === 'ROOM-101' ? 'CL1-PC' :
                     lab.roomNumber === 'ROOM-102' ? 'CL2-PC' : 'PC';

    const allocations = [];
    await prisma.$transaction(async (tx) => {
        // Delete all existing allocations for this (labId, classId) so unique constraints cannot collide
        await tx.labChairAllocation.deleteMany({
            where: { labId: id, classId }
        });

        // Allocate up to lab capacity
        const maxSeats = lab.capacity || 40;
        const studentsToAllocate = cls.enrollments.slice(0, maxSeats);

        for (let i = 0; i < studentsToAllocate.length; i++) {
            const num = String(i + 1).padStart(3, '0');
            const chairIdentifier = `${prefix}-${num}`;
            const computerIdentifier = `${pcPrefix}-${num}`;
            const studentId = studentsToAllocate[i].studentId;

            const alloc = await tx.labChairAllocation.create({
                data: {
                    labId: id,
                    classId,
                    studentId,
                    chairIdentifier,
                    computerIdentifier,
                    sessionId: sessionId || null,
                    academicYearId: cls.academicYearId || null,
                    stationNumber: `PC-${num}`,
                    batch: 'ALL'
                }
            });
            allocations.push(alloc);
        }
    });

    res.json({
        success: true,
        message: `Successfully auto-allocated ${allocations.length} students to chairs & computers in ${lab.name}`,
        data: { allocatedCount: allocations.length }
    });
}));

module.exports = router;
