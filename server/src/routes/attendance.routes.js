const express = require('express');
const router = express.Router();
const prisma = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');

/**
 * @route   GET /api/attendance/session
 * @desc    Get session attendance roster with chair bindings and status
 * @access  Private
 */
router.get('/session', authenticate, asyncHandler(async (req, res) => {
    const { classId, date, sessionType = 'classroom_daily', labId, periodNumber } = req.query;
    const schoolId = req.user.schoolId;

    if (!classId) {
        return res.status(400).json({ success: false, message: 'classId is required' });
    }

    const targetDate = date ? new Date(date) : new Date();
    // Normalize to date only
    const dateOnly = new Date(Date.UTC(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate()));

    // 1. Fetch class with enrolled students
    const cls = await prisma.class.findFirst({
        where: { id: classId, schoolId },
        include: {
            assignedComputerLab: { select: { id: true, name: true, roomNumber: true } },
            classTeacher: { select: { id: true, firstName: true, lastName: true } },
            enrollments: {
                where: { status: 'active' },
                orderBy: { rollNumber: 'asc' },
                include: {
                    student: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            admissionNumber: true,
                            gender: true,
                            profileImageUrl: true
                        }
                    }
                }
            }
        }
    });

    if (!cls) {
        return res.status(404).json({ success: false, message: 'Class not found' });
    }

    // 2. Fetch chair allocations for this class (and optional lab)
    const chairWhere = { classId };
    if (labId) chairWhere.labId = labId;
    const chairAllocations = await prisma.labChairAllocation.findMany({
        where: chairWhere,
        select: {
            studentId: true,
            chairIdentifier: true,
            stationNumber: true,
            batch: true,
            labId: true
        }
    });
    const chairMap = new Map();
    chairAllocations.forEach(ca => chairMap.set(ca.studentId, ca));

    // 3. Fetch existing attendance records for this date/session
    const attWhere = {
        classId,
        date: dateOnly,
        sessionType
    };
    if (labId) attWhere.labId = labId;
    if (periodNumber) attWhere.periodNumber = parseInt(periodNumber);

    const existingRecords = await prisma.labAttendance.findMany({
        where: attWhere,
        select: {
            studentId: true,
            status: true,
            remarks: true,
            chairIdentifier: true,
            stationNumber: true
        }
    });
    const recordMap = new Map();
    existingRecords.forEach(r => recordMap.set(r.studentId, r));

    // 4. Build student roster
    let presentCount = 0;
    let absentCount = 0;
    let lateCount = 0;
    let excusedCount = 0;

    const roster = cls.enrollments.map((enr, idx) => {
        const student = enr.student;
        const rollNumber = enr.rollNumber || idx + 1;
        const chair = chairMap.get(student.id);
        const record = recordMap.get(student.id);

        const status = record ? record.status : 'present'; // default present if unmarked
        const remarks = record ? record.remarks : '';
        const chairIdentifier = record?.chairIdentifier || chair?.chairIdentifier || null;
        const stationNumber = record?.stationNumber || chair?.stationNumber || null;

        if (status === 'present') presentCount++;
        else if (status === 'absent') absentCount++;
        else if (status === 'late') lateCount++;
        else if (status === 'excused') excusedCount++;

        return {
            studentId: student.id,
            rollNumber,
            name: `${student.firstName} ${student.lastName || ''}`.trim(),
            admissionNumber: student.admissionNumber,
            gender: student.gender,
            profileImageUrl: student.profileImageUrl,
            status,
            remarks,
            chairIdentifier,
            stationNumber,
            isMarked: !!record
        };
    });

    const totalStudents = roster.length;
    const percentage = totalStudents > 0 ? Math.round(((presentCount + lateCount) / totalStudents) * 100) : 0;

    res.json({
        success: true,
        data: {
            class: {
                id: cls.id,
                name: cls.name,
                gradeLevel: cls.gradeLevel,
                section: cls.section,
                stream: cls.stream,
                assignedComputerLab: cls.assignedComputerLab,
                classTeacher: cls.classTeacher
            },
            date: dateOnly,
            sessionType,
            periodNumber: periodNumber ? parseInt(periodNumber) : null,
            labId: labId || null,
            stats: {
                total: totalStudents,
                present: presentCount,
                absent: absentCount,
                late: lateCount,
                excused: excusedCount,
                percentage
            },
            roster
        }
    });
}));

/**
 * @route   POST /api/attendance/mark
 * @desc    Save attendance records for a class session
 * @access  Private (Admin, Principal, Instructor)
 */
router.post('/mark', authenticate, authorize('admin', 'principal', 'instructor', 'lab_assistant'), asyncHandler(async (req, res) => {
    const { classId, date, sessionType = 'classroom_daily', labId, periodNumber, records } = req.body;
    const markedBy = req.user.id;

    if (!classId || !records || !Array.isArray(records)) {
        return res.status(400).json({ success: false, message: 'classId and records array are required' });
    }

    const targetDate = date ? new Date(date) : new Date();
    const dateOnly = new Date(Date.UTC(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate()));

    // Transactionally upsert each record
    await prisma.$transaction(async (tx) => {
        for (const r of records) {
            const existing = await tx.labAttendance.findFirst({
                where: {
                    classId,
                    studentId: r.studentId,
                    date: dateOnly,
                    sessionType,
                    periodNumber: periodNumber ? parseInt(periodNumber) : null
                }
            });

            if (existing) {
                await tx.labAttendance.update({
                    where: { id: existing.id },
                    data: {
                        status: r.status,
                        remarks: r.remarks || null,
                        chairIdentifier: r.chairIdentifier || null,
                        stationNumber: r.stationNumber || null,
                        marked_by: markedBy,
                        labId: labId || null
                    }
                });
            } else {
                await tx.labAttendance.create({
                    data: {
                        classId,
                        studentId: r.studentId,
                        date: dateOnly,
                        status: r.status,
                        remarks: r.remarks || null,
                        sessionType,
                        periodNumber: periodNumber ? parseInt(periodNumber) : null,
                        chairIdentifier: r.chairIdentifier || null,
                        stationNumber: r.stationNumber || null,
                        marked_by: markedBy,
                        labId: labId || null
                    }
                });
            }
        }
    });

    res.json({ success: true, message: `Successfully saved attendance for ${records.length} students` });
}));

/**
 * @route   GET /api/attendance/class-summary/:classId
 * @desc    Get monthly attendance statistics and defaulter tracking
 * @access  Private
 */
router.get('/class-summary/:classId', authenticate, asyncHandler(async (req, res) => {
    const { classId } = req.params;
    const { month, year } = req.query;

    const currentYear = year ? parseInt(year) : new Date().getFullYear();
    const currentMonth = month ? parseInt(month) : new Date().getMonth() + 1;

    const startDate = new Date(Date.UTC(currentYear, currentMonth - 1, 1));
    const endDate = new Date(Date.UTC(currentYear, currentMonth, 0));

    const cls = await prisma.class.findUnique({
        where: { id: classId },
        include: {
            enrollments: {
                where: { status: 'active' },
                include: { student: { select: { id: true, firstName: true, lastName: true, admissionNumber: true } } }
            }
        }
    });

    if (!cls) return res.status(404).json({ success: false, message: 'Class not found' });

    const attendanceRecords = await prisma.labAttendance.findMany({
        where: {
            classId,
            date: { gte: startDate, lte: endDate }
        }
    });

    // Calculate per-student stats
    const studentStats = cls.enrollments.map(enr => {
        const student = enr.student;
        const records = attendanceRecords.filter(r => r.studentId === student.id);
        const totalDays = records.length;
        const presentDays = records.filter(r => r.status === 'present' || r.status === 'late').length;
        const percentage = totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : 100;

        return {
            studentId: student.id,
            rollNumber: enr.rollNumber,
            name: `${student.firstName} ${student.lastName || ''}`.trim(),
            admissionNumber: student.admissionNumber,
            totalDays,
            presentDays,
            percentage,
            isDefaulter: percentage < 75
        };
    });

    const defaulters = studentStats.filter(s => s.isDefaulter);
    const avgPercentage = studentStats.length > 0 ? Math.round(studentStats.reduce((acc, s) => acc + s.percentage, 0) / studentStats.length) : 100;

    res.json({
        success: true,
        data: {
            month: currentMonth,
            year: currentYear,
            totalStudents: cls.enrollments.length,
            defaultersCount: defaulters.length,
            avgPercentage,
            studentStats,
            defaulters
        }
    });
}));

module.exports = router;
