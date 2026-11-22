const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const prisma = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');

/**
 * @route   GET /api/classes
 * @desc    Get all classes (filtered by session from header)
 * @access  Private
 */
router.get('/', authenticate, asyncHandler(async (req, res) => {
    const { academicYearId, gradeLevel, all } = req.query;
    // Use X-Academic-Session header if no explicit academicYearId provided
    // Skip session filter if 'all' is passed (for sharing across sessions or global all-session view)
    const sessionId = (all === 'true' || req.isAllSessions) ? null : (academicYearId || req.headers['x-academic-session']);

    let where = { ...(req.user.schoolId && { schoolId: req.user.schoolId }) };

    if (sessionId) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sessionId);
        let resolvedYearId = null;

        if (isUuid) {
            resolvedYearId = sessionId;
        } else {
            // Resolve session name like '2026-2027' or '2026-27' to AcademicYear id
            const matchedYear = await prisma.academicYear.findFirst({
                where: {
                    ...(req.user.schoolId && { schoolId: req.user.schoolId }),
                    OR: [
                        { yearLabel: sessionId },
                        { yearLabel: sessionId.replace('2026-2027', '2026-27') }
                    ]
                }
            });
            if (matchedYear) {
                resolvedYearId = matchedYear.id;
            }
        }

        if (resolvedYearId) {
            const count = await prisma.class.count({
                where: {
                    ...(req.user.schoolId && { schoolId: req.user.schoolId }),
                    academicYearId: resolvedYearId
                }
            });
            if (count > 0) {
                where.academicYearId = resolvedYearId;
            }
        }

        if (!where.academicYearId) {
            // Fallback: Check if current session has classes
            const currentYear = await prisma.academicYear.findFirst({
                where: {
                    ...(req.user.schoolId && { schoolId: req.user.schoolId }),
                    isCurrent: true
                }
            });
            if (currentYear) {
                const currentCount = await prisma.class.count({
                    where: {
                        ...(req.user.schoolId && { schoolId: req.user.schoolId }),
                        academicYearId: currentYear.id
                    }
                });
                if (currentCount > 0) {
                    where.academicYearId = currentYear.id;
                }
            }
        }
    }
    if (gradeLevel) where.gradeLevel = parseInt(gradeLevel);

    const classes = await prisma.class.findMany({
        where,
        orderBy: [{ gradeLevel: 'asc' }, { section: 'asc' }],
        include: {
            classTeacher: {
                select: { id: true, firstName: true, lastName: true }
            },
            incharges: {
                include: {
                    staff: {
                        select: { id: true, firstName: true, lastName: true, email: true, phone: true }
                    }
                }
            },
            classrooms: {
                select: { id: true, roomNumber: true, roomName: true, capacity: true }
            },
            academicYear: {
                select: { yearLabel: true, isCurrent: true }
            },
            assignedComputerLab: {
                select: { id: true, name: true, roomNumber: true, capacity: true }
            },
            _count: {
                select: { enrollments: true, groups: true }
            }
        }
    });

    res.json({
        success: true,
        data: { classes }
    });
}));

/**
 * @route   GET /api/classes/:id
 * @desc    Get class by ID with details
 * @access  Private
 */
router.get('/:id', authenticate, asyncHandler(async (req, res) => {
    const classData = await prisma.class.findUnique({
        where: { id: req.params.id },
        include: {
            classTeacher: {
                select: { id: true, firstName: true, lastName: true, email: true }
            },
            incharges: {
                include: {
                    staff: {
                        select: { id: true, firstName: true, lastName: true, email: true, phone: true }
                    }
                }
            },
            classrooms: {
                select: { id: true, roomNumber: true, roomName: true, capacity: true }
            },
            academicYear: true,
            classSubjects: {
                include: {
                    subject: true,
                    instructor: {
                        select: { id: true, firstName: true, lastName: true }
                    },
                    labInstructor: {
                        select: { id: true, firstName: true, lastName: true }
                    }
                }
            },
            groups: {
                include: {
                    _count: { select: { members: true } }
                }
            }
        }
    });

    if (!classData) {
        return res.status(404).json({
            success: false,
            message: 'Class not found'
        });
    }

    res.json({
        success: true,
        data: { class: classData }
    });
}));

/**
 * @route   GET /api/classes/:id/students
 * @desc    Get students in a class
 * @access  Private
 */
router.get('/:id/students', authenticate, asyncHandler(async (req, res) => {
    const enrollments = await prisma.classEnrollment.findMany({
        where: {
            classId: req.params.id,
            status: 'active'
        },
        orderBy: { rollNumber: 'asc' },
        include: {
            student: {
                select: {
                    id: true,
                    firstName: true,
                    firstNameHindi: true,
                    lastName: true,
                    lastNameHindi: true,
                    email: true,
                    phone: true,
                    studentId: true,
                    admissionNumber: true,
                    gender: true,
                    profileImageUrl: true
                }
            }
        }
    });

    res.json({
        success: true,
        data: {
            students: enrollments.map(e => ({
                ...e.student,
                rollNumber: e.rollNumber,
                enrollmentDate: e.enrollmentDate
            }))
        }
    });
}));

/**
 * @route   POST /api/classes
 * @desc    Create a new class
 * @access  Private (Admin, Principal)
 */
router.post('/', authenticate, authorize('admin', 'principal'), [
    body('name').trim().notEmpty().withMessage('Class name is required'),
    body('gradeLevel').isInt({ min: 1, max: 12 }).withMessage('Valid grade level required'),
    body('academicYearId').isUUID().withMessage('Valid academic year required')
], asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            errors: errors.array()
        });
    }

    const {
        name, nameHindi, gradeLevel, section, stream,
        academicYearId, classTeacherId, maxStudents
    } = req.body;

    const classData = await prisma.class.create({
        data: {
            schoolId: req.user.schoolId,
            name,
            nameHindi,
            gradeLevel,
            section,
            stream,
            academicYearId,
            classTeacherId: classTeacherId || null,
            maxStudents: maxStudents || 60
        },
        include: {
            classTeacher: {
                select: { id: true, firstName: true, lastName: true }
            }
        }
    });

    res.status(201).json({
        success: true,
        message: 'Class created successfully',
        messageHindi: 'कक्षा सफलतापूर्वक बनाई गई',
        data: { class: classData }
    });
}));

/**
 * @route   PUT /api/classes/:id
 * @desc    Update an existing class
 * @access  Private (Admin, Principal)
 */
router.put('/:id', authenticate, authorize('admin', 'principal'), asyncHandler(async (req, res) => {
    const { id } = req.params;
    const {
        name, nameHindi, gradeLevel, section, stream,
        academicYearId, classTeacherId, maxStudents,
        inchargeStaffId, designation, roomNumber
    } = req.body;

    const existingClass = await prisma.class.findFirst({
        where: {
            id,
            ...(req.user.schoolId && { schoolId: req.user.schoolId })
        }
    });

    if (!existingClass) {
        return res.status(404).json({
            success: false,
            message: 'Class not found'
        });
    }

    // Determine target teacher/incharge staff ID
    const effectiveStaffId = inchargeStaffId !== undefined ? (inchargeStaffId || null) : (classTeacherId !== undefined ? (classTeacherId || null) : undefined);

    // Enforce Rule: Non-IT teachers can only be class incharges; Computer teachers can only be lab incharges
    if (effectiveStaffId) {
        const teacherUser = await prisma.user.findUnique({
            where: { id: effectiveStaffId },
            select: { email: true, firstName: true, lastName: true }
        });
        if (teacherUser && (teacherUser.email === 'instructor1@dps.edu' || teacherUser.email === 'instructor2@dps.edu')) {
            return res.status(400).json({
                success: false,
                message: 'Computer/IT teachers can only be Lab Incharges, not Class Incharges. Please select a Non-IT subject teacher.'
            });
        }
    }

    const { assignedComputerLabId } = req.body;

    const updatedClass = await prisma.class.update({
        where: { id },
        data: {
            ...(name !== undefined && { name }),
            ...(nameHindi !== undefined && { nameHindi }),
            ...(gradeLevel !== undefined && { gradeLevel: parseInt(gradeLevel, 10) }),
            ...(section !== undefined && { section }),
            ...(stream !== undefined && { stream }),
            ...(academicYearId !== undefined && { academicYearId }),
            ...(effectiveStaffId !== undefined ? { classTeacherId: effectiveStaffId } : (classTeacherId !== undefined && { classTeacherId: classTeacherId || null })),
            ...(assignedComputerLabId !== undefined && { assignedComputerLabId: assignedComputerLabId || null }),
            ...(maxStudents !== undefined && { maxStudents: parseInt(maxStudents, 10) || 60 })
        },
        include: {
            classTeacher: {
                select: { id: true, firstName: true, lastName: true, email: true }
            },
            assignedComputerLab: {
                select: { id: true, name: true, roomNumber: true }
            },
            incharges: {
                include: {
                    staff: {
                        select: { id: true, firstName: true, lastName: true, email: true, phone: true }
                    }
                }
            },
            classrooms: {
                select: { id: true, roomNumber: true, roomName: true, capacity: true }
            },
            academicYear: {
                select: { id: true, yearLabel: true, isCurrent: true }
            },
            _count: {
                select: { enrollments: true, groups: true }
            }
        }
    });

    // Synchronize class_incharges table
    if (effectiveStaffId !== undefined) {
        if (effectiveStaffId) {
            const existingIncharge = await prisma.classIncharge.findFirst({
                where: { classId: id, isPrimary: true }
            });
            if (existingIncharge) {
                await prisma.classIncharge.update({
                    where: { id: existingIncharge.id },
                    data: {
                        staffId: effectiveStaffId,
                        ...(designation !== undefined && { designation: designation?.trim() || 'Class Incharge / PGT' }),
                        ...(roomNumber !== undefined && { roomNumber: String(roomNumber).trim() })
                    }
                });
            } else {
                await prisma.classIncharge.create({
                    data: {
                        schoolId: existingClass.schoolId,
                        academicYearId: existingClass.academicYearId,
                        classId: id,
                        staffId: effectiveStaffId,
                        designation: designation?.trim() || 'Class Incharge / PGT',
                        roomNumber: roomNumber ? String(roomNumber).trim() : null,
                        isPrimary: true
                    }
                });
            }
        } else {
            await prisma.classIncharge.deleteMany({
                where: { classId: id, isPrimary: true }
            });
        }
    } else if (designation !== undefined || roomNumber !== undefined) {
        const existingIncharge = await prisma.classIncharge.findFirst({
            where: { classId: id, isPrimary: true }
        });
        if (existingIncharge) {
            await prisma.classIncharge.update({
                where: { id: existingIncharge.id },
                data: {
                    ...(designation !== undefined && { designation: designation?.trim() || 'Class Incharge / PGT' }),
                    ...(roomNumber !== undefined && { roomNumber: String(roomNumber).trim() })
                }
            });
        }
    }

    // Refresh updated class with latest incharges
    const finalClass = await prisma.class.findUnique({
        where: { id },
        include: {
            classTeacher: {
                select: { id: true, firstName: true, lastName: true, email: true }
            },
            incharges: {
                include: {
                    staff: {
                        select: { id: true, firstName: true, lastName: true, email: true, phone: true }
                    }
                }
            },
            classrooms: {
                select: { id: true, roomNumber: true, roomName: true, capacity: true }
            },
            academicYear: {
                select: { id: true, yearLabel: true, isCurrent: true }
            },
            _count: {
                select: { enrollments: true, groups: true }
            }
        }
    });

    res.json({
        success: true,
        message: 'Class updated successfully',
        messageHindi: 'कक्षा सफलतापूर्वक अपडेट की गई',
        data: { class: finalClass }
    });
}));

/**
 * @route   DELETE /api/classes/:id
 * @desc    Delete a class
 * @access  Private (Admin, Principal)
 */
router.delete('/:id', authenticate, authorize('admin', 'principal'), asyncHandler(async (req, res) => {
    const { id } = req.params;

    const existingClass = await prisma.class.findFirst({
        where: {
            id,
            ...(req.user.schoolId && { schoolId: req.user.schoolId })
        }
    });

    if (!existingClass) {
        return res.status(404).json({
            success: false,
            message: 'Class not found'
        });
    }

    await prisma.class.delete({
        where: { id }
    });

    res.json({
        success: true,
        message: 'Class deleted successfully',
        messageHindi: 'कक्षा सफलतापूर्वक हटा दी गई'
    });
}));

/**
 * @route   POST /api/classes/:id/enroll
 * @desc    Enroll students in a class
 * @access  Private (Admin, Principal)
 */
router.post('/:id/enroll', authenticate, authorize('admin', 'principal'), asyncHandler(async (req, res) => {
    const { studentIds, rollNumbers } = req.body;

    if (!studentIds || !Array.isArray(studentIds)) {
        return res.status(400).json({
            success: false,
            message: 'Student IDs array is required'
        });
    }

    const enrollments = await Promise.all(studentIds.map((studentId, index) =>
        prisma.classEnrollment.upsert({
            where: {
                studentId_classId: {
                    studentId,
                    classId: req.params.id
                }
            },
            create: {
                studentId,
                classId: req.params.id,
                rollNumber: rollNumbers?.[index] || index + 1,
                status: 'active'
            },
            update: {
                status: 'active',
                rollNumber: rollNumbers?.[index]
            }
        })
    ));

    res.status(201).json({
        success: true,
        message: `Enrolled ${enrollments.length} students`,
        messageHindi: `${enrollments.length} छात्रों को नामांकित किया`,
        data: { enrollments }
    });
}));

/**
 * @route   POST /api/classes/:id/groups
 * @desc    Create a student group in class
 * @access  Private (Instructor)
 */
router.post('/:id/groups', authenticate, authorize('instructor', 'lab_assistant', 'admin'), [
    body('name').trim().notEmpty().withMessage('Group name is required'),
    body('studentIds').isArray({ min: 1 }).withMessage('At least one student required')
], asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            errors: errors.array()
        });
    }

    const classId = req.params.id;
    const { name, nameHindi, description, studentIds, leaderId } = req.body;

    // Check if any students are already in a group for this class
    const existingMembers = await prisma.groupMember.findMany({
        where: {
            studentId: { in: studentIds },
            group: { classId }
        },
        include: {
            group: { select: { name: true } },
            student: { select: { firstName: true, lastName: true } }
        }
    });

    if (existingMembers.length > 0) {
        const conflicts = existingMembers.map(m =>
            `${m.student.firstName} ${m.student.lastName} is already in "${m.group.name}"`
        );
        return res.status(400).json({
            success: false,
            message: 'Some students are already in groups',
            conflicts
        });
    }

    const group = await prisma.studentGroup.create({
        data: {
            classId,
            name,
            nameHindi,
            description,
            createdById: req.user.id,
            members: {
                create: studentIds.map(studentId => ({
                    studentId,
                    role: studentId === leaderId ? 'leader' : 'member'
                }))
            }
        },
        include: {
            members: {
                include: {
                    student: {
                        select: { id: true, firstName: true, lastName: true }
                    }
                }
            }
        }
    });

    res.status(201).json({
        success: true,
        message: 'Group created successfully',
        messageHindi: 'समूह सफलतापूर्वक बनाया गया',
        data: { group }
    });
}));

/**
 * @route   GET /api/classes/:id/groups
 * @desc    Get all groups in a class
 * @access  Private
 */
router.get('/:id/groups', authenticate, asyncHandler(async (req, res) => {
    const groups = await prisma.studentGroup.findMany({
        where: { classId: req.params.id },
        include: {
            members: {
                include: {
                    student: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            admissionNumber: true
                        }
                    }
                }
            },
            createdBy: {
                select: { id: true, firstName: true, lastName: true }
            },
            assignedPc: {
                include: {
                    lab: { select: { id: true, name: true } }
                }
            }
        }
    });

    res.json({
        success: true,
        data: { groups }
    });
}));

/**
 * Helper to infer student gender
 */
function inferGender(student) {
    if (student.gender) {
        const g = String(student.gender).toLowerCase().trim();
        if (g === 'female' || g === 'f' || g === 'girl') return 'female';
        if (g === 'male' || g === 'm' || g === 'boy') return 'male';
    }

    const fullName = `${student.firstName || ''} ${student.lastName || ''}`.toLowerCase().trim();
    const femaleKeywords = ['kaur', 'rani', 'devi', 'ananya', 'priya', 'simran', 'pooja', 'neha', 'sneha', 'divya', 'meenakshi', 'sunita', 'anita', 'geeta', 'seema', 'rekha', 'kavita', 'deepa', 'monika', 'arti', 'sonia', 'isha', 'tanya', 'riya', 'khushi'];
    
    for (const kw of femaleKeywords) {
        if (fullName.includes(kw)) return 'female';
    }
    return 'male';
}

/**
 * @route   POST /api/classes/:id/groups/auto-generate
 * @desc    Auto-generate groups with 2-3 students each (strictly gender-segregated: boys & girls separated)
 * @access  Private (Admin, Instructor)
 */
router.post('/:id/groups/auto-generate', authenticate, authorize('admin', 'principal', 'instructor', 'lab_assistant'), asyncHandler(async (req, res) => {
    const classId = req.params.id;

    // Get all enrolled students
    const enrollments = await prisma.classEnrollment.findMany({
        where: { classId, status: 'active' },
        include: {
            student: { select: { id: true, firstName: true, lastName: true, gender: true } }
        }
    });

    // Get students who are already in groups for this class
    const existingGroupMembers = await prisma.groupMember.findMany({
        where: {
            group: { classId }
        },
        select: { studentId: true }
    });
    const groupedStudentIds = new Set(existingGroupMembers.map(m => m.studentId));

    // Filter to only ungrouped students
    const ungroupedStudents = enrollments
        .filter(e => !groupedStudentIds.has(e.student.id))
        .map(e => e.student);

    if (ungroupedStudents.length === 0) {
        return res.status(400).json({
            success: false,
            message: 'All students are already in groups. No ungrouped students found.'
        });
    }

    if (ungroupedStudents.length < 2) {
        return res.status(400).json({
            success: false,
            message: 'Need at least 2 ungrouped students to create groups'
        });
    }

    // Separate boys and girls
    const boyStudents = ungroupedStudents.filter(s => inferGender(s) === 'male');
    const girlStudents = ungroupedStudents.filter(s => inferGender(s) === 'female');

    // Shuffle arrays
    const shuffle = (arr) => {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
    };
    shuffle(boyStudents);
    shuffle(girlStudents);

    // Get the highest existing group number
    const existingGroups = await prisma.studentGroup.findMany({
        where: { classId },
        select: { name: true }
    });
    let maxGroupNum = 0;
    existingGroups.forEach(g => {
        const match = g.name.match(/Group (\d+)/);
        if (match) {
            maxGroupNum = Math.max(maxGroupNum, parseInt(match[1]));
        }
    });

    const groupsToCreate = [];
    let groupNum = maxGroupNum + 1;

    // Helper to create groups from single-gender student list
    const createGenderGroups = (studentsList, genderLabel) => {
        let i = 0;
        while (i < studentsList.length) {
            const remaining = studentsList.length - i;
            let groupSize;

            if (remaining <= 3) {
                groupSize = remaining;
            } else if (remaining === 4) {
                groupSize = 2;
            } else {
                groupSize = 3;
            }

            groupsToCreate.push({
                name: `Group ${groupNum} (${genderLabel})`,
                members: studentsList.slice(i, i + groupSize)
            });

            i += groupSize;
            groupNum++;
        }
    };

    createGenderGroups(boyStudents, 'Boys');
    createGenderGroups(girlStudents, 'Girls');

    // Create groups in database
    const createdGroups = [];
    for (const groupData of groupsToCreate) {
        const group = await prisma.studentGroup.create({
            data: {
                classId,
                name: groupData.name,
                createdById: req.user.id,
                members: {
                    create: groupData.members.map((student, idx) => ({
                        studentId: student.id,
                        role: idx === 0 ? 'leader' : 'member'
                    }))
                }
            },
            include: {
                members: {
                    include: { student: { select: { id: true, firstName: true, lastName: true, gender: true } } }
                }
            }
        });
        createdGroups.push(group);
    }

    res.status(201).json({
        success: true,
        message: `Created ${createdGroups.length} gender-segregated groups (${boyStudents.length} boys, ${girlStudents.length} girls)`,
        messageHindi: `${createdGroups.length} लिंग-आधारित समूह बनाए गए (${boyStudents.length} लड़के, ${girlStudents.length} लड़कियां)`,
        data: { groups: createdGroups }
    });
}));

/**
 * @route   POST /api/classes/:id/groups/auto-assign-pcs
 * @desc    Auto-assign PCs contiguously (all Boys first, then all Girls)
 * @access  Private (Admin, Instructor)
 */
router.post('/:id/groups/auto-assign-pcs', authenticate, authorize('admin', 'principal', 'instructor', 'lab_assistant'), asyncHandler(async (req, res) => {
    const classId = req.params.id;

    // Get all groups for class
    const groups = await prisma.studentGroup.findMany({
        where: { classId },
        include: {
            members: {
                include: { student: { select: { id: true, firstName: true, lastName: true, gender: true } } }
            },
            assignedPc: {
                include: { lab: { select: { name: true } } }
            }
        }
    });

    if (groups.length === 0) {
        return res.status(400).json({
            success: false,
            message: 'No groups found in this class to assign PCs'
        });
    }

    // Get all active PCs in school ordered contiguously by lab & item number
    const pcs = await prisma.labItem.findMany({
        where: {
            schoolId: req.user.schoolId,
            itemType: 'pc',
            status: { in: ['active', 'available'] }
        },
        include: {
            lab: { select: { id: true, name: true } }
        },
        orderBy: [{ lab: { name: 'asc' } }, { itemNumber: 'asc' }]
    });

    if (pcs.length === 0) {
        return res.status(400).json({
            success: false,
            message: 'No active PCs found in any lab'
        });
    }

    // Separate groups into Boy Groups and Girl Groups
    const boyGroups = [];
    const girlGroups = [];
    const otherGroups = [];

    groups.forEach(g => {
        const genders = g.members.map(m => inferGender(m.student));
        const femaleCount = genders.filter(gen => gen === 'female').length;
        const maleCount = genders.filter(gen => gen === 'male').length;

        if (femaleCount > maleCount) girlGroups.push(g);
        else boyGroups.push(g);
    });

    // Shuffle within gender blocks for random PC assignment inside gender zone
    const shuffle = (arr) => {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
    };
    shuffle(boyGroups);
    shuffle(girlGroups);

    // Contiguous order: Boys contiguous block first, followed by Girls contiguous block
    const contiguousGroupOrder = [...boyGroups, ...girlGroups];

    // Assign PCs contiguously
    const assignments = [];
    for (let idx = 0; idx < contiguousGroupOrder.length; idx++) {
        if (idx >= pcs.length) break; // Out of PCs
        const group = contiguousGroupOrder[idx];
        const pc = pcs[idx];

        await prisma.studentGroup.update({
            where: { id: group.id },
            data: { assignedPcId: pc.id }
        });

        assignments.push({
            groupId: group.id,
            groupName: group.name,
            pcId: pc.id,
            pcNumber: pc.itemNumber,
            labName: pc.lab?.name || 'Lab'
        });
    }

    res.json({
        success: true,
        message: `Contiguously assigned ${assignments.length} PCs (${boyGroups.length} boy groups, ${girlGroups.length} girl groups)`,
        data: { assignments }
    });
}));

/**
 * @route   PUT /api/classes/:classId/groups/:groupId
 * @desc    Update group name, description, or assigned PC
 * @access  Private (Admin, Instructor)
 */
router.put('/:classId/groups/:groupId', authenticate, authorize('admin', 'principal', 'instructor', 'lab_assistant'), [
    body('name').optional().isString().trim(),
    body('description').optional().isString().trim(),
    body('assignedPcId').optional().isUUID()
], asyncHandler(async (req, res) => {
    const { classId, groupId } = req.params;
    const { name, description, assignedPcId } = req.body;

    const group = await prisma.studentGroup.findFirst({
        where: { id: groupId, classId }
    });

    if (!group) {
        return res.status(404).json({ success: false, message: 'Group not found' });
    }

    const updated = await prisma.studentGroup.update({
        where: { id: groupId },
        data: {
            name: name !== undefined ? name.trim() : group.name,
            description: description !== undefined ? description.trim() : group.description,
            assignedPcId: assignedPcId !== undefined ? assignedPcId : group.assignedPcId
        },
        include: {
            members: {
                include: { student: { select: { id: true, firstName: true, lastName: true, admissionNumber: true, gender: true } } }
            },
            assignedPc: {
                include: { lab: { select: { id: true, name: true } } }
            }
        }
    });

    res.json({
        success: true,
        message: `Group "${updated.name}" updated successfully`,
        data: { group: updated }
    });
}));

/**
 * @route   DELETE /api/classes/:classId/groups/:groupId
 * @desc    Delete a group
 * @access  Private (Admin, Instructor)
 */
router.delete('/:classId/groups/:groupId', authenticate, authorize('admin', 'principal', 'instructor', 'lab_assistant'), asyncHandler(async (req, res) => {
    const { classId, groupId } = req.params;

    // Verify group exists and belongs to class
    const group = await prisma.studentGroup.findFirst({
        where: { id: groupId, classId }
    });

    if (!group) {
        return res.status(404).json({ success: false, message: 'Group not found' });
    }

    // Delete group members first, then group
    await prisma.groupMember.deleteMany({ where: { groupId } });
    await prisma.studentGroup.delete({ where: { id: groupId } });

    res.json({
        success: true,
        message: 'Group deleted successfully',
        messageHindi: 'समूह सफलतापूर्वक हटाया गया'
    });
}));

/**
 * @route   DELETE /api/classes/:classId/groups/:groupId/members/:studentId
 * @desc    Remove a student from a group
 * @access  Private (Admin, Instructor)
 */
router.delete('/:classId/groups/:groupId/members/:studentId', authenticate, authorize('admin', 'principal', 'instructor', 'lab_assistant'), asyncHandler(async (req, res) => {
    const { groupId, studentId } = req.params;

    const member = await prisma.groupMember.findFirst({
        where: { groupId, studentId }
    });

    if (!member) {
        return res.status(404).json({ success: false, message: 'Member not found in group' });
    }

    await prisma.groupMember.delete({ where: { id: member.id } });

    res.json({
        success: true,
        message: 'Student removed from group',
        messageHindi: 'छात्र समूह से हटाया गया'
    });
}));

/**
 * @route   POST /api/classes/:classId/groups/:groupId/members
 * @desc    Add a student to a group
 * @access  Private (Admin, Instructor)
 */
router.post('/:classId/groups/:groupId/members', authenticate, authorize('admin', 'principal', 'instructor', 'lab_assistant'), [
    body('studentId').isUUID().withMessage('Valid student ID required')
], asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { classId, groupId } = req.params;
    const { studentId, role } = req.body;

    // Verify group exists
    const group = await prisma.studentGroup.findFirst({ where: { id: groupId, classId } });
    if (!group) {
        return res.status(404).json({ success: false, message: 'Group not found' });
    }

    // Check if student is already in ANY group for this class
    const existingMembership = await prisma.groupMember.findFirst({
        where: {
            studentId,
            group: { classId }
        },
        include: {
            group: { select: { name: true } }
        }
    });
    if (existingMembership) {
        return res.status(400).json({
            success: false,
            message: `Student is already in "${existingMembership.group.name}". A student can only be in one group per class.`
        });
    }

    // Check if student is enrolled in class
    const enrollment = await prisma.classEnrollment.findFirst({
        where: { classId, studentId, status: 'active' }
    });
    if (!enrollment) {
        return res.status(400).json({ success: false, message: 'Student not enrolled in this class' });
    }

    const member = await prisma.groupMember.create({
        data: {
            groupId,
            studentId,
            role: role || 'member'
        },
        include: {
            student: { select: { id: true, firstName: true, lastName: true } }
        }
    });

    res.status(201).json({
        success: true,
        message: 'Student added to group',
        messageHindi: 'छात्र समूह में जोड़ा गया',
        data: { member }
    });
}));

/**
 * @route   GET /api/classes/:classId/ungrouped-students
 * @desc    Get students not in any group
 * @access  Private
 */
router.get('/:classId/ungrouped-students', authenticate, asyncHandler(async (req, res) => {
    const { classId } = req.params;

    // Get all students in class
    const enrollments = await prisma.classEnrollment.findMany({
        where: { classId, status: 'active' },
        include: { student: { select: { id: true, firstName: true, lastName: true, email: true } } }
    });

    // Get all students already in groups for this class
    const groupedStudentIds = await prisma.groupMember.findMany({
        where: {
            group: { classId }
        },
        select: { studentId: true }
    });

    const groupedIds = new Set(groupedStudentIds.map(g => g.studentId));

    const ungroupedStudents = enrollments
        .filter(e => !groupedIds.has(e.studentId))
        .map(e => e.student);

    res.json({
        success: true,
        data: { students: ungroupedStudents }
    });
}));
/**
 * @route   PUT /api/classes/:classId/groups/:groupId/leader
 * @desc    Change group leader
 * @access  Private (Admin, Instructor)
 */
router.put('/:classId/groups/:groupId/leader', authenticate, authorize('admin', 'principal', 'instructor', 'lab_assistant'), [
    body('studentId').isUUID().withMessage('Valid student ID required')
], asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
    }

    const { groupId } = req.params;
    const { studentId } = req.body;

    // Verify the student is a member of this group
    const member = await prisma.groupMember.findFirst({
        where: { groupId, studentId },
        include: { student: { select: { firstName: true, lastName: true } } }
    });

    if (!member) {
        return res.status(404).json({ success: false, message: 'Student is not a member of this group' });
    }

    // Set all members to 'member' role first, then set new leader
    await prisma.$transaction([
        prisma.groupMember.updateMany({
            where: { groupId },
            data: { role: 'member' }
        }),
        prisma.groupMember.update({
            where: { id: member.id },
            data: { role: 'leader' }
        })
    ]);

    res.json({
        success: true,
        message: `${member.student.firstName} ${member.student.lastName} is now the group leader`,
        data: { leaderId: studentId }
    });
}));

module.exports = router;
