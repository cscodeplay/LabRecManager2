const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const prisma = require('../config/database');
const { jwt: jwtConfig } = require('../config/constants');
const { authenticate } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { getUserLocalePrefs, upsertUserLocalePrefs, getSchoolLocalePrefs } = require('../utils/localePrefs');

// Validation rules
const loginValidation = [
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('password').notEmpty().withMessage('Password is required')
];

const registerValidation = [
    body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
    body('firstName').trim().notEmpty().withMessage('First name is required'),
    body('lastName').trim().notEmpty().withMessage('Last name is required'),
    body('role').isIn(['admin', 'principal', 'instructor', 'student', 'accountant', 'lab_assistant'])
        .withMessage('Valid role is required'),
    body('schoolId').isUUID().withMessage('Valid school ID is required')
];

/**
 * @route   POST /api/auth/login
 * @desc    Authenticate user and get token
 * @access  Public
 */
router.post('/login', loginValidation, asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: 'Validation failed',
            messageHindi: 'सत्यापन विफल',
            errors: errors.array()
        });
    }

    const { email, password } = req.body;

    // Find user
    const user = await prisma.user.findUnique({
        where: { email },
        include: {
            school: {
                select: {
                    id: true,
                    name: true,
                    nameHindi: true,
                    nameRegional: true,
                    primaryLanguage: true,
                    secondaryLanguages: true,
                    logoUrl: true
                }
            }
        }
    });

    // DEBUG: Log user lookup result
    console.log('Login attempt for:', email);
    console.log('Raw request body email:', req.body.email);
    console.log('User found:', user ? { id: user.id, email: user.email, role: user.role, isActive: user.isActive, hasPasswordHash: !!user.passwordHash } : 'NOT FOUND');

    if (!user) {
        return res.status(401).json({
            success: false,
            message: 'Invalid email or password',
            messageHindi: 'अमान्य ईमेल या पासवर्ड'
        });
    }

    // Check if active
    if (!user.isActive) {
        console.log('User is not active');
        return res.status(401).json({
            success: false,
            message: 'Account is deactivated. Contact administrator.',
            messageHindi: 'खाता निष्क्रिय है। प्रशासक से संपर्क करें।'
        });
    }

    // Verify password or active default/reset PIN
    let isMatch = await bcrypt.compare(password, user.passwordHash);
    let matchedViaPin = false;

    // Check if user authenticated using their active 6-digit default PIN
    if (!isMatch && user.resetPin && user.pinExpiresAt && new Date() <= new Date(user.pinExpiresAt)) {
        const pinMatch = await bcrypt.compare(password, user.resetPin);
        if (pinMatch) {
            isMatch = true;
            matchedViaPin = true;
        }
    }

    console.log('Login attempt for:', email, 'isMatch:', isMatch, 'matchedViaPin:', matchedViaPin);

    if (!isMatch) {
        return res.status(401).json({
            success: false,
            message: 'Invalid email or password',
            messageHindi: 'अमान्य ईमेल या पासवर्ड'
        });
    }

    // Check if user must set a new password before accessing the application
    // Admins and Principals are strictly exempt from mandatory first-time password setup locks
    const isExemptFromPasswordSetup = ['admin', 'principal'].includes(user.role);
    const requiresReset = !isExemptFromPasswordSetup && (
        user.mustChangePassword ||
        matchedViaPin ||
        (user.role === 'student' && user.resetPin)
    );

    if (requiresReset) {
        return res.status(403).json({
            success: false,
            requiresPasswordSetup: true,
            matchedViaPin,
            message: matchedViaPin
                ? 'PIN verified! Please set your personal password before accessing the application.'
                : 'You must set a new password before using the application. Please use your first-time login code.',
            messageHindi: 'एप्लिकेशन का उपयोग करने से पहले आपको एक नया पासवर्ड सेट करना होगा।',
            data: {
                email: user.email,
                firstName: user.firstName,
                verifiedPin: matchedViaPin ? password : null
            }
        });
    }

    // Auto-clear mustChangePassword if set on an administrative account
    if (isExemptFromPasswordSetup && user.mustChangePassword) {
        await prisma.user.update({
            where: { id: user.id },
            data: { mustChangePassword: false }
        }).catch(err => console.warn('Could not auto-clear admin mustChangePassword:', err.message));
    }

    // Generate tokens
    const accessToken = jwt.sign(
        { userId: user.id, role: user.role },
        jwtConfig.secret,
        { expiresIn: jwtConfig.expiresIn }
    );

    const refreshToken = jwt.sign(
        { userId: user.id, type: 'refresh' },
        jwtConfig.secret,
        { expiresIn: jwtConfig.refreshExpiresIn }
    );

    // Update last login
    await prisma.user.update({
        where: { id: user.id },
        data: { lastLogin: new Date() }
    });

    // Log activity (wrapped in try-catch to not break login)
    try {
        await prisma.activityLog.create({
            data: {
                userId: user.id,
                schoolId: user.schoolId,
                actionType: 'login',
                description: 'User logged in',
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });
    } catch (logError) {
        console.warn('Failed to log activity:', logError.message);
    }

    const [userLocalePrefs, schoolLocalePrefs] = await Promise.all([
        getUserLocalePrefs(user.id),
        user.school?.id ? getSchoolLocalePrefs(user.school.id) : Promise.resolve(null)
    ]);
    const schoolWithPrefs = user.school
        ? { ...user.school, ...(schoolLocalePrefs ? { localePrefs: schoolLocalePrefs } : {}) }
        : user.school;

    res.json({
        success: true,
        message: 'Login successful',
        messageHindi: 'लॉगिन सफल',
        data: {
            user: {
                id: user.id,
                email: user.email,
                firstName: user.firstName,
                firstNameHindi: user.firstNameHindi,
                firstNameRegional: user.firstNameRegional,
                lastName: user.lastName,
                lastNameHindi: user.lastNameHindi,
                lastNameRegional: user.lastNameRegional,
                role: user.role,
                studentId: user.studentId,
                admissionNumber: user.admissionNumber,
                employeeId: user.employeeId,
                preferredLanguage: user.preferredLanguage,
                localePrefs: userLocalePrefs,
                profileImageUrl: user.profileImageUrl,
                school: schoolWithPrefs
            },
            accessToken,
            refreshToken
        }
    });
}));

/**
 * @route   POST /api/auth/admin-login
 * @desc    Dedicated secure login endpoint for administrators and principals (/adminmoslogin)
 * @access  Public
 */
router.post('/admin-login', [
    body('email').isEmail().normalizeEmail(),
    body('password').notEmpty()
], asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: 'Validation failed',
            errors: errors.array()
        });
    }

    const { email, password } = req.body;

    const user = await prisma.user.findFirst({
        where: { email },
        include: {
            school: {
                select: {
                    id: true,
                    name: true,
                    nameHindi: true,
                    primaryLanguage: true,
                    logoUrl: true
                }
            }
        }
    });

    if (!user) {
        return res.status(401).json({
            success: false,
            message: 'Invalid administrative credentials',
            messageHindi: 'अमान्य व्यवस्थापक क्रेडेंशियल'
        });
    }

    // Role restriction: Only admin and principal may authenticate via this endpoint
    if (!['admin', 'principal'].includes(user.role)) {
        return res.status(403).json({
            success: false,
            message: 'Access restricted. This portal is strictly reserved for administrative personnel. Students and instructors must use the standard login portal.',
            messageHindi: 'पहुँच प्रतिबंधित। यह पोर्टल केवल प्रशासनिक कर्मियों के लिए आरक्षित है।'
        });
    }

    if (!user.isActive) {
        return res.status(401).json({
            success: false,
            message: 'Administrator account is deactivated. Contact the system administrator.',
            messageHindi: 'व्यवस्थापक खाता निष्क्रिय है।'
        });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
        return res.status(401).json({
            success: false,
            message: 'Invalid administrative credentials',
            messageHindi: 'अमान्य व्यवस्थापक क्रेडेंशियल'
        });
    }

    // Automatically ensure mustChangePassword is false for admins
    if (user.mustChangePassword) {
        await prisma.user.update({
            where: { id: user.id },
            data: { mustChangePassword: false }
        }).catch(() => {});
    }

    // Generate tokens
    const accessToken = jwt.sign(
        { userId: user.id, role: user.role },
        jwtConfig.secret,
        { expiresIn: jwtConfig.expiresIn }
    );

    const refreshToken = jwt.sign(
        { userId: user.id, type: 'refresh' },
        jwtConfig.secret,
        { expiresIn: jwtConfig.refreshExpiresIn }
    );

    await prisma.user.update({
        where: { id: user.id },
        data: { lastLogin: new Date() }
    });

    try {
        await prisma.activityLog.create({
            data: {
                userId: user.id,
                schoolId: user.schoolId,
                actionType: 'admin_login',
                description: 'Administrator logged in via dedicated /adminmoslogin portal',
                ipAddress: req.ip,
                userAgent: req.get('User-Agent')
            }
        });
    } catch (logError) {
        console.warn('Failed to log admin login activity:', logError.message);
    }

    const [userLocalePrefs, schoolLocalePrefs] = await Promise.all([
        getUserLocalePrefs(user.id),
        user.school?.id ? getSchoolLocalePrefs(user.school.id) : Promise.resolve(null)
    ]);
    const schoolWithPrefs = user.school
        ? { ...user.school, ...(schoolLocalePrefs ? { localePrefs: schoolLocalePrefs } : {}) }
        : user.school;

    res.json({
        success: true,
        message: 'Administrator login successful',
        messageHindi: 'व्यवस्थापक लॉगिन सफल',
        data: {
            user: {
                id: user.id,
                email: user.email,
                firstName: user.firstName,
                firstNameHindi: user.firstNameHindi,
                firstNameRegional: user.firstNameRegional,
                lastName: user.lastName,
                lastNameHindi: user.lastNameHindi,
                lastNameRegional: user.lastNameRegional,
                role: user.role,
                studentId: user.studentId,
                admissionNumber: user.admissionNumber,
                employeeId: user.employeeId,
                preferredLanguage: user.preferredLanguage,
                localePrefs: userLocalePrefs,
                profileImageUrl: user.profileImageUrl,
                school: schoolWithPrefs,
                mustChangePassword: false
            },
            accessToken,
            refreshToken
        }
    });
}));

/**
 * @route   POST /api/auth/register
 * @desc    Register a new user
 * @access  Public (but typically controlled)
 */
router.post('/register', registerValidation, asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: 'Validation failed',
            messageHindi: 'सत्यापन विफल',
            errors: errors.array()
        });
    }

    const {
        email, password, firstName, firstNameHindi, lastName, lastNameHindi,
        role, schoolId, phone, admissionNumber, employeeId, preferredLanguage
    } = req.body;

    // Check if email exists
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
        return res.status(409).json({
            success: false,
            message: 'Email already registered',
            messageHindi: 'ईमेल पहले से पंजीकृत है'
        });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Create user
    const user = await prisma.user.create({
        data: {
            email,
            passwordHash,
            firstName,
            firstNameHindi,
            lastName,
            lastNameHindi,
            role,
            schoolId,
            phone,
            admissionNumber,
            employeeId,
            preferredLanguage: preferredLanguage || 'en'
        },
        select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            role: true,
            preferredLanguage: true,
            createdAt: true
        }
    });

    res.status(201).json({
        success: true,
        message: 'Registration successful',
        messageHindi: 'पंजीकरण सफल',
        data: { user }
    });
}));

/**
 * @route   POST /api/auth/refresh
 * @desc    Refresh access token & rotate refresh token
 * @access  Public
 */
router.post('/refresh', asyncHandler(async (req, res) => {
    const refreshToken = req.body?.refreshToken || req.cookies?.refreshToken || req.headers['x-refresh-token'];

    if (!refreshToken) {
        return res.status(400).json({
            success: false,
            message: 'Refresh token is required',
            messageHindi: 'रिफ्रेश टोकन आवश्यक है'
        });
    }

    let decoded;
    try {
        decoded = jwt.verify(refreshToken, jwtConfig.secret);

        if (decoded.type !== 'refresh') {
            return res.status(401).json({
                success: false,
                message: 'Invalid token type',
                messageHindi: 'अमान्य टोकन प्रकार'
            });
        }
    } catch (jwtError) {
        console.warn('[Auth Refresh] JWT verification failed:', jwtError.message);
        return res.status(401).json({
            success: false,
            message: 'Invalid or expired refresh token',
            messageHindi: 'अमान्य या समाप्त रिफ्रेश टोकन'
        });
    }

    // Validate that decoded.userId is a valid format before querying Prisma
    if (!decoded.userId || typeof decoded.userId !== 'string') {
        return res.status(401).json({
            success: false,
            message: 'Invalid refresh token payload',
            messageHindi: 'अमान्य टोकन सामग्री'
        });
    }

    try {
        const user = await prisma.user.findUnique({
            where: { id: decoded.userId },
            select: { id: true, role: true, isActive: true }
        });

        if (!user || !user.isActive) {
            return res.status(401).json({
                success: false,
                message: 'Invalid refresh token or inactive account',
                messageHindi: 'अमान्य रिफ्रेश टोकन या खाता निष्क्रिय है'
            });
        }

        const accessToken = jwt.sign(
            { userId: user.id, role: user.role },
            jwtConfig.secret,
            { expiresIn: jwtConfig.expiresIn }
        );

        // Renew refresh token (token rotation) to keep active user sessions alive
        const newRefreshToken = jwt.sign(
            { userId: user.id, type: 'refresh' },
            jwtConfig.secret,
            { expiresIn: jwtConfig.refreshExpiresIn }
        );

        res.json({
            success: true,
            data: {
                accessToken,
                refreshToken: newRefreshToken
            }
        });
    } catch (dbError) {
        console.error('[Auth Refresh DB Error]:', dbError.message);
        // If Prisma threw inconsistent column data (e.g. invalid UUID format), treat as 401
        if (dbError.message?.includes('Inconsistent column data') || dbError.code === 'P2023') {
            return res.status(401).json({
                success: false,
                message: 'Invalid refresh token',
                messageHindi: 'अमान्य रिफ्रेश टोकन'
            });
        }
        return res.status(503).json({
            success: false,
            message: 'Database connection error during token refresh. Please retry.',
            messageHindi: 'टोकन नवीनीकरण के दौरान डेटाबेस कनेक्शन त्रुटि।'
        });
    }
}));

/**
 * @route   GET /api/auth/me
 * @desc    Get current user profile
 * @access  Private
 */
router.get('/me', authenticate, asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
        where: { id: req.user.id },
        select: {
            id: true,
            email: true,
            phone: true,
            firstName: true,
            firstNameHindi: true,
            firstNameRegional: true,
            lastName: true,
            lastNameHindi: true,
            lastNameRegional: true,
            role: true,
            studentId: true,
            admissionNumber: true,
            employeeId: true,
            profileImageUrl: true,
            preferredLanguage: true,
            lastLogin: true,
            createdAt: true,
            school: {
                select: {
                    id: true,
                    name: true,
                    nameHindi: true,
                    nameRegional: true,
                    primaryLanguage: true,
                    secondaryLanguages: true,
                    logoUrl: true
                }
            }
        }
    });

    const [userLocalePrefs, schoolLocalePrefs] = user
        ? await Promise.all([
            getUserLocalePrefs(user.id),
            user.school?.id ? getSchoolLocalePrefs(user.school.id) : Promise.resolve(null)
        ])
        : [null, null];

    const enrichedUser = user
        ? {
            ...user,
            localePrefs: userLocalePrefs,
            school: user.school
                ? { ...user.school, ...(schoolLocalePrefs ? { localePrefs: schoolLocalePrefs } : {}) }
                : user.school
        }
        : null;

    res.json({
        success: true,
        data: { user: enrichedUser }
    });
}));

/**
 * @route   POST /api/auth/logout
 * @desc    Logout user (client should discard tokens)
 * @access  Private
 */
router.post('/logout', authenticate, asyncHandler(async (req, res) => {
    // Log activity
    await prisma.activityLog.create({
        data: {
            userId: req.user.id,
            schoolId: req.user.schoolId,
            actionType: 'logout',
            description: 'User logged out',
            ipAddress: req.ip,
            userAgent: req.get('User-Agent')
        }
    });

    res.json({
        success: true,
        message: 'Logout successful',
        messageHindi: 'लॉगआउट सफल'
    });
}));

/**
 * @route   PUT /api/auth/password
 * @desc    Change password
 * @access  Private
 */
router.put('/password', authenticate, [
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters')
], asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            errors: errors.array()
        });
    }

    const { currentPassword, newPassword } = req.body;

    const user = await prisma.user.findUnique({
        where: { id: req.user.id }
    });

    const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isMatch) {
        return res.status(400).json({
            success: false,
            message: 'Current password is incorrect',
            messageHindi: 'वर्तमान पासवर्ड गलत है'
        });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(newPassword, salt);

    await prisma.user.update({
        where: { id: req.user.id },
        data: { passwordHash }
    });

    res.json({
        success: true,
        message: 'Password changed successfully',
        messageHindi: 'पासवर्ड सफलतापूर्वक बदला गया'
    });
}));

/**
 * @route   PUT /api/auth/profile
 * @desc    Update user profile
 * @access  Private
 */
router.put('/profile', authenticate, [
    body('firstName').optional().trim().notEmpty().withMessage('First name cannot be empty'),
    body('lastName').optional().trim().notEmpty().withMessage('Last name cannot be empty'),
    body('phone').optional().trim()
], asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            errors: errors.array()
        });
    }

    const {
        firstName, lastName, phone,
        firstNameHindi, lastNameHindi,
        firstNameRegional, lastNameRegional,
        preferredLanguage, profileImageUrl,
        localePrefs
    } = req.body;

    // Build update data
    const updateData = {};
    if (firstName) updateData.firstName = firstName;
    if (lastName) updateData.lastName = lastName;
    if (phone !== undefined) updateData.phone = phone;
    if (firstNameHindi !== undefined) updateData.firstNameHindi = firstNameHindi;
    if (lastNameHindi !== undefined) updateData.lastNameHindi = lastNameHindi;
    if (firstNameRegional !== undefined) updateData.firstNameRegional = firstNameRegional;
    if (lastNameRegional !== undefined) updateData.lastNameRegional = lastNameRegional;
    if (preferredLanguage !== undefined) updateData.preferredLanguage = preferredLanguage;
    if (profileImageUrl !== undefined) updateData.profileImageUrl = profileImageUrl;

    const updatedUser = await prisma.user.update({
        where: { id: req.user.id },
        data: updateData,
        select: {
            id: true,
            email: true,
            firstName: true,
            firstNameHindi: true,
            firstNameRegional: true,
            lastName: true,
            lastNameHindi: true,
            lastNameRegional: true,
            phone: true,
            role: true,
            preferredLanguage: true,
            profileImageUrl: true
        }
    });

    let savedLocalePrefs = await getUserLocalePrefs(req.user.id);
    if (localePrefs && typeof localePrefs === 'object') {
        savedLocalePrefs = await upsertUserLocalePrefs(req.user.id, localePrefs);
    }

    res.json({
        success: true,
        message: 'Profile updated successfully',
        messageHindi: 'प्रोफ़ाइल सफलतापूर्वक अपडेट की गई',
        data: { user: { ...updatedUser, localePrefs: savedLocalePrefs } }
    });
}));

/**
 * @route   POST /api/auth/login-with-pin
 * @desc    First-time login with PIN (for new students)
 * @access  Public
 */
router.post('/login-with-pin', asyncHandler(async (req, res) => {
    const { email, pin, newPassword } = req.body;

    if (!email || !pin) {
        return res.status(400).json({
            success: false,
            message: 'Email and code are required'
        });
    }

    const cleanInput = email.trim();
    const cleanEmail = cleanInput.toLowerCase();

    // Find user by email, studentId, or admissionNumber
    const user = await prisma.user.findFirst({
        where: {
            OR: [
                { email: cleanEmail },
                { studentId: cleanInput },
                { admissionNumber: cleanInput }
            ]
        },
        include: {
            school: {
                select: { id: true, name: true, nameHindi: true, primaryLanguage: true }
            }
        }
    });

    if (!user) {
        return res.status(401).json({
            success: false,
            message: 'Invalid email/ID or code'
        });
    }

    let isCodeValid = false;
    let usedBackupTurn = null;
    const cleanPin = pin.trim().replace(/[-\s]/g, '');

    // 1. Check if it matches active 6-digit PIN
    if (user.resetPin && user.pinExpiresAt && new Date() <= new Date(user.pinExpiresAt)) {
        isCodeValid = await bcrypt.compare(cleanPin, user.resetPin);
    }

    // 2. If not matched, check if it matches an emergency 10-turn backup code
    if (!isCodeValid) {
        const { hashBackupCode } = require('../utils/backupCodeHelper');
        const inputHash = hashBackupCode(pin);
        const backupCodes = await prisma.backupCode.findMany({
            where: { userId: user.id }
        });
        const unusedMatch = backupCodes.find(c => !c.isUsed && c.codeHash === inputHash);
        const usedMatch = backupCodes.find(c => c.isUsed && c.codeHash === inputHash);

        if (usedMatch) {
            const formattedDate = usedMatch.usedAt
                ? new Date(usedMatch.usedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
                : 'a previous session';
            return res.status(400).json({
                success: false,
                code: 'BACKUP_CODE_ALREADY_USED',
                message: `This backup code (Turn #${usedMatch.turnIndex}) was already used on ${formattedDate}. Please use an unused turn from your paper slip.`
            });
        }

        if (unusedMatch) {
            isCodeValid = true;
            usedBackupTurn = unusedMatch;
        }
    }

    if (!isCodeValid) {
        return res.status(401).json({
            success: false,
            code: 'INVALID_CODE',
            message: 'Invalid PIN or backup code. Please check your paper slip and try again.'
        });
    }

    // If no newPassword provided, tell frontend to ask for password setup
    if (!newPassword) {
        return res.json({
            success: true,
            requiresPasswordSetup: true,
            message: usedBackupTurn
                ? `Backup code verified (Turn #${usedBackupTurn.turnIndex}). Please set your password.`
                : 'PIN verified. Please set your password.',
            data: {
                email: user.email,
                firstName: user.firstName,
                turnIndex: usedBackupTurn ? usedBackupTurn.turnIndex : null
            }
        });
    }

    // Validate new password
    if (newPassword.length < 6) {
        return res.status(400).json({
            success: false,
            message: 'Password must be at least 6 characters'
        });
    }

    // Set new password, burn backup turn if used, and clear PIN
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(newPassword, salt);

    await prisma.$transaction(async (tx) => {
        if (usedBackupTurn) {
            await tx.backupCode.update({
                where: { id: usedBackupTurn.id },
                data: { isUsed: true, usedAt: new Date() }
            });
        }

        await tx.user.update({
            where: { id: user.id },
            data: {
                passwordHash,
                resetPin: null,
                pinExpiresAt: null,
                mustChangePassword: false,
                lastLogin: new Date()
            }
        });

        await tx.activityLog.create({
            data: {
                userId: user.id,
                schoolId: user.schoolId,
                actionType: 'login',
                description: usedBackupTurn
                    ? `First-time login completed using Backup Code (Turn #${usedBackupTurn.turnIndex})`
                    : 'First-time login with PIN',
                ipAddress: req.ip
            }
        });
    });

    // Generate tokens
    const accessToken = jwt.sign(
        { userId: user.id, role: user.role },
        jwtConfig.secret,
        { expiresIn: jwtConfig.expiresIn }
    );

    const refreshToken = jwt.sign(
        { userId: user.id, type: 'refresh' },
        jwtConfig.secret,
        { expiresIn: jwtConfig.refreshExpiresIn }
    );

    res.json({
        success: true,
        message: 'Password set and login successful',
        data: {
            user: {
                id: user.id,
                email: user.email,
                firstName: user.firstName,
                lastName: user.lastName,
                role: user.role,
                preferredLanguage: user.preferredLanguage,
                profileImageUrl: user.profileImageUrl,
                school: user.school
            },
            accessToken,
            refreshToken
        }
    });
}));

/**
 * @route   POST /api/auth/reset-admin-password
 * @desc    Reset admin password (use secret key for security)
 * @access  Public (with secret key)
 */
router.post('/reset-admin-password', asyncHandler(async (req, res) => {
    const { email, newPassword, secretKey } = req.body;

    // Security: Require a secret key (set this in env or use a fixed one for emergency)
    const RESET_SECRET = process.env.ADMIN_RESET_SECRET || 'RESET_ADMIN_2024';

    if (secretKey !== RESET_SECRET) {
        return res.status(403).json({
            success: false,
            message: 'Invalid secret key'
        });
    }

    if (!email || !newPassword) {
        return res.status(400).json({
            success: false,
            message: 'Email and new password are required'
        });
    }

    if (newPassword.length < 6) {
        return res.status(400).json({
            success: false,
            message: 'Password must be at least 6 characters'
        });
    }

    // Find user
    const user = await prisma.user.findUnique({
        where: { email }
    });

    if (!user) {
        return res.status(404).json({
            success: false,
            message: 'User not found'
        });
    }

    // Hash new password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(newPassword, salt);

    // Update password
    await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash }
    });

    console.log(`Password reset for user: ${email}`);

    res.json({
        success: true,
        message: `Password reset successfully for ${email}`,
        hint: 'You can now login with the new password'
    });
}));

module.exports = router;
