const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const prisma = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { uploadSingle } = require('../middleware/upload');
const { asyncHandler } = require('../middleware/errorHandler');
const { createStudentProfileExtras, createBulkProfileExtras } = require('../utils/profileHelper');
const { getUserLocalePrefs, upsertUserLocalePrefs } = require('../utils/localePrefs');

/**
 * @route   GET /api/users
 * @desc    Get all users (with filters)
 * @access  Private (Admin, Principal)
 */
router.get('/', authenticate, authorize('admin', 'principal', 'instructor'), asyncHandler(async (req, res) => {
    const { page = 1, limit = 20, role, search, isActive, classId, accessStatus, all } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Get academic session from header (skip if 'all' is passed for sharing across sessions or global all-session view)
    const sessionId = (all === 'true' || req.isAllSessions) ? null : req.headers['x-academic-session'];

    let where = { ...(req.user.schoolId && { schoolId: req.user.schoolId }) };

    if (role) {
        if (role === 'staff') {
            where.role = { not: 'student' };
        } else if (role.includes(',')) {
            where.role = { in: role.split(',').map(r => r.trim()) };
        } else {
            where.role = role;
        }
    }
    if (isActive !== undefined) where.isActive = isActive === 'true';

    // Access & Password status filtering
    if (accessStatus === 'password_set') {
        where.mustChangePassword = false;
    } else if (accessStatus === 'pending_first_login') {
        where.mustChangePassword = true;
    } else if (accessStatus === 'has_backup_codes') {
        where.backupCodes = { some: {} };
    } else if (accessStatus === 'used_backup_codes') {
        where.backupCodes = { some: { isUsed: true } };
    } else if (accessStatus === 'no_backup_codes') {
        where.backupCodes = { none: {} };
    }

    if (search) {
        where.OR = [
            { firstName: { contains: search, mode: 'insensitive' } },
            { lastName: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
            { admissionNumber: { contains: search, mode: 'insensitive' } },
            { studentId: { contains: search, mode: 'insensitive' } }
        ];
    }

    // Filter by class for students
    if (classId) {
        where.classEnrollments = {
            some: { classId, status: 'active' }
        };
    }

    // Session-based filtering: only apply when explicitly requesting class-based filtering
    // Skip session filtering if 'all' is passed, or if no classId is specified
    // This allows the share modal to see ALL students regardless of enrollment
    if (sessionId && role === 'student' && classId) {
        // Only filter by session if BOTH sessionId AND classId are provided
        where.classEnrollments = {
            some: {
                classId,
                status: 'active',
                class: {
                    academicYearId: sessionId
                }
            }
        };
    }

    const schoolIdParam = req.user.schoolId || null;

    const [users, total, statsRows, backupStatsRows] = await Promise.all([
        prisma.user.findMany({
            where,
            skip,
            take: parseInt(limit),
            orderBy: { firstName: 'asc' },
            select: {
                id: true,
                email: true,
                phone: true,
                firstName: true,
                firstNameHindi: true,
                lastName: true,
                lastNameHindi: true,
                role: true,
                admissionNumber: true,
                studentId: true,
                employeeId: true,
                profileImageUrl: true,
                parentName: true,
                parentPhone: true,
                parentEmail: true,
                parentRelation: true,
                parentWhatsAppEnabled: true,
                isActive: true,
                lastLogin: true,
                createdAt: true,
                mustChangePassword: true,
                resetPin: true,
                pinExpiresAt: true,
                securityQuestion: true,
                backupCodes: {
                    select: {
                        id: true,
                        turnIndex: true,
                        isUsed: true,
                        usedAt: true
                    },
                    orderBy: { turnIndex: 'asc' }
                },
                classEnrollments: {
                    where: { status: 'active' },
                    include: {
                        class: {
                            select: { id: true, name: true, gradeLevel: true, section: true }
                        }
                    }
                }
            }
        }),
        prisma.user.count({ where }),
        prisma.$queryRaw`
            SELECT 
                COUNT(*)::int as "total",
                COUNT(*) FILTER (WHERE role = 'student')::int as "students",
                COUNT(*) FILTER (WHERE role = 'instructor')::int as "instructors",
                COUNT(*) FILTER (WHERE is_active = true)::int as "active",
                COUNT(*) FILTER (WHERE is_active = false)::int as "inactive",
                COUNT(*) FILTER (WHERE role = 'student' AND (must_change_password = false OR must_change_password IS NULL))::int as "studentsPasswordSet",
                COUNT(*) FILTER (WHERE role = 'student' AND must_change_password = true)::int as "studentsPendingPassword"
            FROM users
            WHERE (${schoolIdParam}::uuid IS NULL OR school_id = ${schoolIdParam}::uuid)
        `,
        prisma.$queryRaw`
            SELECT
                COUNT(b.id)::int as "totalTurns",
                COUNT(b.id) FILTER (WHERE b.is_used = true)::int as "usedTurns",
                COUNT(DISTINCT b.user_id)::int as "usersWithCodes",
                COUNT(DISTINCT CASE WHEN b.is_used = true THEN b.user_id END)::int as "usersUsedCodes"
            FROM backup_codes b
            JOIN users u ON b.user_id = u.id
            WHERE (${schoolIdParam}::uuid IS NULL OR u.school_id = ${schoolIdParam}::uuid)
        `
    ]);

    const s = statsRows[0] || {};
    const b = backupStatsRows[0] || {};

    const formattedUsers = users.map(u => {
        const totalBackupTurns = u.backupCodes?.length || 0;
        const usedBackupTurns = u.backupCodes?.filter(code => code.isUsed).length || 0;
        const remainingBackupTurns = totalBackupTurns - usedBackupTurns;
        const hasPinGenerated = !!u.resetPin;
        const isPinExpired = u.pinExpiresAt ? new Date() > new Date(u.pinExpiresAt) : false;
        const hasSecurityQuestion = !!u.securityQuestion;
        const { resetPin, ...safeUser } = u;

        return {
            ...safeUser,
            hasPinGenerated,
            isPinExpired,
            hasSecurityQuestion,
            backupStats: {
                totalTurns: totalBackupTurns,
                usedTurns: usedBackupTurns,
                remainingTurns: remainingBackupTurns,
                hasCodes: totalBackupTurns > 0,
                hasUsedAny: usedBackupTurns > 0
            }
        };
    });

    res.json({
        success: true,
        data: {
            users: formattedUsers,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / parseInt(limit))
            },
            stats: {
                total: s.total ?? 0,
                active: s.active ?? 0,
                inactive: s.inactive ?? 0,
                students: s.students ?? 0,
                instructors: s.instructors ?? 0,
                studentsPasswordSet: s.studentsPasswordSet ?? s.studentspasswordset ?? 0,
                studentsPendingPassword: s.studentsPendingPassword ?? s.studentspendingpassword ?? 0,
                totalTurns: b.totalTurns ?? b.totalturns ?? 0,
                usedTurns: b.usedTurns ?? b.usedturns ?? 0,
                usersWithCodes: b.usersWithCodes ?? b.userswithcodes ?? 0,
                usersUsedCodes: b.usersUsedCodes ?? b.usersusedcodes ?? 0
            }
        }
    });
}));

/**
 * @route   GET /api/users/:id
 * @desc    Get user by ID
 * @access  Private
 */
router.get('/:id', authenticate, asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
        where: { id: req.params.id },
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
            admissionNumber: true,
            studentId: true,
            employeeId: true,
            profileImageUrl: true,
            preferredLanguage: true,
            parentName: true,
            parentPhone: true,
            parentEmail: true,
            parentRelation: true,
            parentWhatsAppEnabled: true,
            isActive: true,
            lastLogin: true,
            createdAt: true,
            school: {
                select: { id: true, name: true, nameHindi: true }
            },
            classEnrollments: {
                include: {
                    class: true
                }
            },
            groupMemberships: {
                include: {
                    group: true
                }
            }
        }
    });

    if (!user) {
        return res.status(404).json({
            success: false,
            message: 'User not found'
        });
    }

    const localePrefs = await getUserLocalePrefs(user.id);

    res.json({
        success: true,
        data: { user: { ...user, localePrefs } }
    });
}));

/**
 * @route   PUT /api/users/:id
 * @desc    Update user
 * @access  Private (Self or Admin)
 */
router.put('/:id', authenticate, asyncHandler(async (req, res) => {
    // Check authorization
    if (req.user.id !== req.params.id && !['admin', 'principal'].includes(req.user.role)) {
        return res.status(403).json({
            success: false,
            message: 'Not authorized to update this user'
        });
    }

    const {
        firstName, firstNameHindi, firstNameRegional, lastName, lastNameHindi, lastNameRegional,
        phone, preferredLanguage, profileImageUrl, gender,
        parentName, parentPhone, parentEmail, parentRelation, parentWhatsAppEnabled,
        localePrefs
    } = req.body;

    // Admin can update more fields
    const adminFields = ['admin', 'principal'].includes(req.user.role) ? {
        role: req.body.role,
        isActive: req.body.isActive,
        admissionNumber: req.body.admissionNumber,
        studentId: req.body.studentId,
        employeeId: req.body.employeeId,
        gender: req.body.gender
    } : {};

    const user = await prisma.user.update({
        where: { id: req.params.id },
        data: {
            firstName,
            firstNameHindi,
            firstNameRegional,
            lastName,
            lastNameHindi,
            lastNameRegional,
            phone,
            preferredLanguage,
            profileImageUrl,
            gender: gender || req.body.gender,
            parentName,
            parentPhone,
            parentEmail,
            parentRelation,
            parentWhatsAppEnabled: parentWhatsAppEnabled !== undefined ? parentWhatsAppEnabled : undefined,
            ...adminFields
        },
        select: {
            id: true,
            email: true,
            firstName: true,
            firstNameHindi: true,
            firstNameRegional: true,
            lastName: true,
            lastNameHindi: true,
            lastNameRegional: true,
            role: true,
            gender: true,
            profileImageUrl: true,
            preferredLanguage: true
        }
    });

    let savedLocalePrefs = await getUserLocalePrefs(req.params.id);
    if (localePrefs && typeof localePrefs === 'object') {
        savedLocalePrefs = await upsertUserLocalePrefs(req.params.id, localePrefs);
    }

    res.json({
        success: true,
        message: 'User updated successfully',
        messageHindi: 'उपयोगकर्ता सफलतापूर्वक अपडेट किया गया',
        data: { user: { ...user, localePrefs: savedLocalePrefs } }
    });
}));

/**
 * @route   POST /api/users
 * @desc    Create a new user
 * @access  Private (Admin, Principal)
 */
router.post('/', authenticate, authorize('admin', 'principal', 'instructor'), [
    body('email').isEmail().normalizeEmail(),
    body('firstName').notEmpty().trim(),
    body('lastName').notEmpty().trim(),
    body('role').isIn(['student', 'instructor', 'lab_assistant', 'admin', 'principal'])
], asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: 'Validation failed',
            errors: errors.array()
        });
    }

    const {
        email, firstName, firstNameHindi, lastName, lastNameHindi,
        role, phone, admissionNumber, studentId, employeeId, password, classId, gender,
        parentName, parentPhone, parentEmail, parentRelation, parentWhatsAppEnabled
    } = req.body;

    // Check if email exists
    const existing = await prisma.user.findUnique({
        where: { email }
    });

    if (existing) {
        return res.status(400).json({
            success: false,
            message: 'Email already exists'
        });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password || 'password123', salt);

    const user = await prisma.user.create({
        data: {
            email,
            passwordHash,
            firstName,
            firstNameHindi,
            lastName,
            lastNameHindi,
            role: role || 'student',
            schoolId: req.user.schoolId,
            phone,
            parentName,
            parentPhone,
            parentEmail,
            parentRelation: parentRelation || 'Guardian',
            parentWhatsAppEnabled: parentWhatsAppEnabled !== undefined ? parentWhatsAppEnabled : true,
            admissionNumber,
            studentId: studentId || admissionNumber, // Use studentId or fallback to admissionNumber
            employeeId,
            gender: gender || 'male',
            preferredLanguage: 'en'
        },
        select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            role: true,
            gender: true,
            admissionNumber: true,
            studentId: true,
            employeeId: true
        }
    });

    // If student and classId provided, enroll in class
    if (role === 'student' && classId) {
        await prisma.classEnrollment.create({
            data: {
                studentId: user.id,
                classId,
                enrolledById: req.user.id,
                status: 'active'
            }
        });
    }

    // Create profile extras for students (avatar, device test, notifications)
    let generatedPin = null;
    if (role === 'student') {
        await createStudentProfileExtras(user.id, firstName, lastName, req.user.schoolId, req.user.id);

        // Auto-generate login PIN for students
        const { generatePin } = require('../utils/profileHelper');
        generatedPin = generatePin();
        const pinSalt = await bcrypt.genSalt(10);
        const hashedPin = await bcrypt.hash(generatedPin, pinSalt);
        const pinExpiresAt = new Date();
        pinExpiresAt.setFullYear(pinExpiresAt.getFullYear() + 1); // Valid for 1 year for lab access

        await prisma.user.update({
            where: { id: user.id },
            data: { resetPin: hashedPin, pinExpiresAt, mustChangePassword: true }
        });
    }

    // Log the action
    await prisma.activityLog.create({
        data: {
            userId: req.user.id,
            schoolId: req.user.schoolId,
            actionType: 'other',
            entityType: 'user',
            entityId: user.id,
            description: `Created ${role} account: ${firstName} ${lastName}`,
            description_hindi: `${role === 'student' ? 'छात्र' : role === 'instructor' ? 'शिक्षक' : role} खाता बनाया: ${firstName} ${lastName}`
        }
    });

    res.status(201).json({
        success: true,
        message: 'User created successfully',
        messageHindi: 'उपयोगकर्ता सफलतापूर्वक बनाया गया',
        data: {
            user,
            ...(generatedPin && { loginPin: generatedPin, pinExpiresIn: '1 year' })
        }
    });
}));

/**
 * @route   POST /api/users/:id/profile-image
 * @desc    Upload profile image
 * @access  Private (Self)
 */
router.post('/:id/profile-image', authenticate, uploadSingle, asyncHandler(async (req, res) => {
    if (req.user.id !== req.params.id && req.user.role !== 'admin') {
        return res.status(403).json({
            success: false,
            message: 'Not authorized'
        });
    }

    if (!req.file) {
        return res.status(400).json({
            success: false,
            message: 'No image uploaded'
        });
    }

    const profileImageUrl = `/uploads/profiles/${req.file.filename}`;

    await prisma.user.update({
        where: { id: req.params.id },
        data: { profileImageUrl }
    });

    res.json({
        success: true,
        message: 'Profile image uploaded',
        data: { profileImageUrl }
    });
}));

/**
 * @route   POST /api/users/bulk
 * @desc    Create multiple users (for import)
 * @access  Private (Admin)
 */
router.post('/bulk', authenticate, authorize('admin', 'principal'), asyncHandler(async (req, res) => {
    const { users } = req.body;

    if (!users || !Array.isArray(users) || users.length === 0) {
        return res.status(400).json({
            success: false,
            message: 'Users array is required'
        });
    }

    const { classId } = req.body; // Optional class to enroll all students
    const results = { created: [], failed: [], enrolled: 0 };

    for (const userData of users) {
        try {
            // Check if email exists
            const existing = await prisma.user.findUnique({
                where: { email: userData.email }
            });

            if (existing) {
                results.failed.push({ email: userData.email, reason: 'Email already exists' });
                continue;
            }

            // Hash password
            const salt = await bcrypt.genSalt(10);
            const passwordHash = await bcrypt.hash(userData.password || 'password123', salt);

            const user = await prisma.user.create({
                data: {
                    email: userData.email,
                    passwordHash,
                    firstName: userData.firstName,
                    firstNameHindi: userData.firstNameHindi,
                    lastName: userData.lastName,
                    lastNameHindi: userData.lastNameHindi,
                    role: userData.role || 'student',
                    schoolId: req.user.schoolId,
                    phone: userData.phone,
                    admissionNumber: userData.admissionNumber,
                    studentId: userData.studentId || userData.admissionNumber,
                    employeeId: userData.employeeId,
                    gender: userData.gender || 'male',
                    preferredLanguage: userData.preferredLanguage || 'en',
                    mustChangePassword: (userData.role || 'student') === 'student'
                },
                select: {
                    id: true,
                    email: true,
                    firstName: true,
                    lastName: true,
                    role: true,
                    gender: true,
                    studentId: true
                }
            });

            // Enroll in class if classId provided and user is a student
            const enrollClassId = userData.classId || classId;
            if (enrollClassId && (userData.role || 'student') === 'student') {
                try {
                    await prisma.classEnrollment.create({
                        data: {
                            studentId: user.id,
                            classId: enrollClassId,
                            rollNumber: userData.rollNumber ? parseInt(userData.rollNumber) : undefined,
                            status: 'active'
                        }
                    });
                    results.enrolled++;
                } catch (enrollError) {
                    // Enrollment failed but user was created
                    console.error('Enrollment failed:', enrollError.message);
                }
            }

            results.created.push(user);
        } catch (error) {
            results.failed.push({ email: userData.email, reason: error.message });
        }
    }

    // Create profile extras for all created students (non-blocking - don't fail import if this fails)
    const createdStudents = results.created.filter(u => (u.role || 'student') === 'student');
    if (createdStudents.length > 0) {
        try {
            await createBulkProfileExtras(createdStudents, req.user.schoolId, req.user.id);
        } catch (profileError) {
            console.error('Profile extras creation failed (import succeeded):', profileError.message);
            // Don't throw - import was successful, just profile extras failed
        }
    }

    res.status(201).json({
        success: true,
        message: `Created ${results.created.length} users, ${results.failed.length} failed, ${results.enrolled} enrolled in class`,
        data: results
    });
}));

/**
 * @route   DELETE /api/users/:id
 * @desc    Deactivate user (soft delete) or permanent delete if permanent=true
 * @access  Private (Admin, Principal)
 */
router.delete('/:id', authenticate, authorize('admin', 'principal'), asyncHandler(async (req, res) => {
    const userId = req.params.id;
    const { permanent, hardDelete } = req.query;
    const isPermanent = permanent === 'true' || hardDelete === 'true';

    if (isPermanent) {
        // Permanent deletion with complete cleanup of non-cascading relations
        await prisma.$transaction(async (tx) => {
            // 1. Delete group memberships
            await tx.studentGroupMember.deleteMany({ where: { studentId: userId } });

            // 2. Clean up groups created by this student
            await tx.studentGroup.deleteMany({ where: { createdById: userId } });

            // 3. Delete class enrollments
            await tx.classEnrollment.deleteMany({ where: { studentId: userId } });

            // 4. Delete un-linked assignment targets
            await tx.assignmentTarget.deleteMany({ where: { targetStudentId: userId } });

            // 5. Delete student submissions & attendance
            await tx.submission.deleteMany({ where: { studentId: userId } });
            await tx.codingSubmission.deleteMany({ where: { studentId: userId } });
            await tx.labAttendance.deleteMany({ where: { studentId: userId } });
            await tx.lectureAttendance.deleteMany({ where: { studentId: userId } });
            await tx.vivaParticipant.deleteMany({ where: { studentId: userId } });
            await tx.notification.deleteMany({ where: { userId: userId } });
            await tx.userSession.deleteMany({ where: { userId: userId } });

            // 6. Delete the user record
            await tx.user.delete({ where: { id: userId } });
        });

        return res.json({
            success: true,
            message: 'User permanently deleted along with associated group memberships and records.',
            messageHindi: 'उपयोगकर्ता और उससे संबंधित डेटा पूरी तरह से हटा दिया गया है'
        });
    } else {
        // Default: Soft delete (Deactivate)
        await prisma.user.update({
            where: { id: userId },
            data: { isActive: false }
        });

        return res.json({
            success: true,
            message: 'User deactivated successfully',
            messageHindi: 'उपयोगकर्ता निष्क्रिय किया गया'
        });
    }
}));

/**
 * @route   POST /api/users/bulk-delete
 * @desc    Bulk delete users (soft delete/deactivate or permanent delete)
 * @access  Private (Admin, Principal)
 */
router.post('/bulk-delete', authenticate, authorize('admin', 'principal'), asyncHandler(async (req, res) => {
    const { userIds, permanent, hardDelete } = req.body;
    if (!Array.isArray(userIds) || userIds.length === 0) {
        return res.status(400).json({ success: false, message: 'userIds array is required' });
    }

    // Exclude current authenticated user from self-deletion
    const cleanIds = userIds.filter(id => id !== req.user.id);
    if (cleanIds.length === 0) {
        return res.status(400).json({ success: false, message: 'Cannot delete your own account' });
    }

    const isPermanent = permanent === true || permanent === 'true' || hardDelete === true || hardDelete === 'true';

    if (isPermanent) {
        await prisma.$transaction(async (tx) => {
            await tx.studentGroupMember.deleteMany({ where: { studentId: { in: cleanIds } } });
            await tx.studentGroup.deleteMany({ where: { createdById: { in: cleanIds } } });
            await tx.classEnrollment.deleteMany({ where: { studentId: { in: cleanIds } } });
            await tx.assignmentTarget.deleteMany({ where: { targetStudentId: { in: cleanIds } } });
            await tx.submission.deleteMany({ where: { studentId: { in: cleanIds } } });
            await tx.codingSubmission.deleteMany({ where: { studentId: { in: cleanIds } } });
            await tx.labAttendance.deleteMany({ where: { studentId: { in: cleanIds } } });
            await tx.lectureAttendance.deleteMany({ where: { studentId: { in: cleanIds } } });
            await tx.vivaParticipant.deleteMany({ where: { studentId: { in: cleanIds } } });
            await tx.notification.deleteMany({ where: { userId: { in: cleanIds } } });
            await tx.userSession.deleteMany({ where: { userId: { in: cleanIds } } });
            await tx.user.deleteMany({ where: { id: { in: cleanIds } } });
        });

        return res.json({
            success: true,
            message: `Successfully permanently deleted ${cleanIds.length} user(s).`,
            count: cleanIds.length
        });
    } else {
        const updateResult = await prisma.user.updateMany({
            where: { id: { in: cleanIds } },
            data: { isActive: false }
        });

        return res.json({
            success: true,
            message: `Successfully deactivated ${updateResult.count} user(s).`,
            count: updateResult.count
        });
    }
}));

/**
 * @route   POST /api/users/bulk-status
 * @desc    Bulk activate / deactivate users
 * @access  Private (Admin, Principal)
 */
router.post('/bulk-status', authenticate, authorize('admin', 'principal'), asyncHandler(async (req, res) => {
    const { userIds, isActive } = req.body;
    if (!Array.isArray(userIds) || userIds.length === 0) {
        return res.status(400).json({ success: false, message: 'userIds array is required' });
    }
    const targetStatus = Boolean(isActive);

    // Prevent deactivating own account
    const cleanIds = (!targetStatus)
        ? userIds.filter(id => id !== req.user.id)
        : userIds;

    const result = await prisma.user.updateMany({
        where: { id: { in: cleanIds } },
        data: { isActive: targetStatus }
    });

    return res.json({
        success: true,
        message: `Successfully ${targetStatus ? 'activated' : 'deactivated'} ${result.count} user(s).`,
        count: result.count
    });
}));

module.exports = router;
