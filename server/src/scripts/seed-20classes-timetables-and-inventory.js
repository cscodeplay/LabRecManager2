/**
 * Seeding Script: 20 Classes, Stream Timetables (8 Periods), Non-IT vs IT Roles, and Lab Inventory
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const bcrypt = require('bcryptjs');
const prisma = require('../config/database');

const SCHOOL_ID = '00000001-0000-0000-0000-000000000001';

async function main() {
    console.log('🚀 Starting comprehensive seeding...');

    // 1. Fetch active Academic Year
    const academicYear = await prisma.academicYear.findFirst({
        where: { schoolId: SCHOOL_ID, isCurrent: true }
    }) || await prisma.academicYear.findFirst({
        where: { schoolId: SCHOOL_ID }
    });

    if (!academicYear) {
        throw new Error('No academic year found for school!');
    }
    console.log(`✓ Active Academic Year: ${academicYear.yearLabel} (${academicYear.id})`);

    // 2. Fetch IT Teachers (Computer teachers)
    const itTeacherRajesh = await prisma.user.findFirst({
        where: { email: 'instructor1@dps.edu' }
    });
    const itTeacherPriya = await prisma.user.findFirst({
        where: { email: 'instructor2@dps.edu' }
    });

    if (!itTeacherRajesh || !itTeacherPriya) {
        throw new Error('IT teachers (Rajesh Kumar / Priya Singh) missing in DB!');
    }
    console.log(`✓ IT Faculty Found: Rajesh Kumar (${itTeacherRajesh.id}) & Priya Singh (${itTeacherPriya.id})`);

    // 3. Ensure all 5 Labs exist
    console.log('\n--- Ensuring 5 Labs ---');
    const labsDef = [
        {
            name: 'Computer Lab 1 (High Performance)',
            roomNumber: 'ROOM-101',
            capacity: 40,
            inchargeId: itTeacherRajesh.id,
            status: 'active'
        },
        {
            name: 'Computer Lab 2 (Advanced Computing & AI Lab)',
            roomNumber: 'ROOM-102',
            capacity: 40,
            inchargeId: itTeacherPriya.id,
            status: 'active'
        },
        {
            name: 'Physics Optics & Mechanics Lab',
            roomNumber: 'ROOM-204',
            capacity: 35,
            status: 'active'
        },
        {
            name: 'Chemistry Analytical Lab',
            roomNumber: 'ROOM-302',
            capacity: 35,
            status: 'active'
        },
        {
            name: 'Biology & Biotechnology Lab',
            roomNumber: 'ROOM-305',
            capacity: 35,
            status: 'active'
        }
    ];

    const labsMap = {};
    for (const lDef of labsDef) {
        let lab = await prisma.lab.findFirst({
            where: { schoolId: SCHOOL_ID, name: lDef.name }
        });
        if (!lab) {
            lab = await prisma.lab.findFirst({
                where: { schoolId: SCHOOL_ID, roomNumber: lDef.roomNumber }
            });
        }

        if (!lab) {
            lab = await prisma.lab.create({
                data: {
                    schoolId: SCHOOL_ID,
                    ...lDef
                }
            });
            console.log(`+ Created Lab: ${lab.name} (${lab.roomNumber})`);
        } else {
            lab = await prisma.lab.update({
                where: { id: lab.id },
                data: {
                    name: lDef.name,
                    roomNumber: lDef.roomNumber,
                    capacity: lDef.capacity,
                    ...(lDef.inchargeId && { inchargeId: lDef.inchargeId }),
                    status: 'active'
                }
            });
            console.log(`✓ Updated Lab: ${lab.name} (${lab.roomNumber})`);
        }
        labsMap[lDef.roomNumber] = lab;
    }

    const compLab1 = labsMap['ROOM-101'];
    const compLab2 = labsMap['ROOM-102'];
    const physLab = labsMap['ROOM-204'];
    const chemLab = labsMap['ROOM-302'];
    const bioLab = labsMap['ROOM-305'];

    // 4. Ensure Subjects exist
    console.log('\n--- Ensuring Stream Subjects ---');
    const subjectsDef = [
        { code: 'PHY-101', name: 'Physics', hasLab: true },
        { code: 'CHEM-101', name: 'Chemistry', hasLab: true },
        { code: 'MATH-101', name: 'Mathematics', hasLab: false },
        { code: 'BIO-101', name: 'Biology', hasLab: true },
        { code: 'CS-101', name: 'Computer Science', hasLab: true },
        { code: 'IP-101', name: 'Informatics Practices', hasLab: true },
        { code: 'ACC-101', name: 'Accountancy', hasLab: false },
        { code: 'BST-101', name: 'Business Studies', hasLab: false },
        { code: 'ECO-101', name: 'Economics', hasLab: false },
        { code: 'ENG-101', name: 'English Core', hasLab: false },
        { code: 'PHE-101', name: 'Physical Education', hasLab: false }
    ];

    const subjectsMap = {};
    for (const sDef of subjectsDef) {
        let sub = await prisma.subject.findFirst({
            where: { schoolId: SCHOOL_ID, code: sDef.code }
        });
        if (!sub) {
            sub = await prisma.subject.findFirst({
                where: { schoolId: SCHOOL_ID, name: sDef.name }
            });
        }
        if (!sub) {
            sub = await prisma.subject.create({
                data: {
                    schoolId: SCHOOL_ID,
                    ...sDef
                }
            });
            console.log(`+ Created Subject: ${sub.name} (${sub.code})`);
        } else {
            sub = await prisma.subject.update({
                where: { id: sub.id },
                data: { hasLab: sDef.hasLab, code: sDef.code }
            });
            console.log(`✓ Subject Verified: ${sub.name} (${sub.code})`);
        }
        subjectsMap[sDef.code] = sub;
    }

    // 5. Create 30 Demo Non-IT Subject Teachers
    console.log('\n--- Seeding 30 Non-IT Demo Subject Teachers ---');
    const defaultPasswordHash = await bcrypt.hash('Teacher@123', 10);

    const facultyRoster = [
        // Physics (8: 6 F, 2 M)
        { firstName: 'Harpreet', lastName: 'Kaur', email: 'harpreet.physics@dps.edu', gender: 'female', dept: 'Physics' },
        { firstName: 'Baljit', lastName: 'Kaur', email: 'baljit.physics@dps.edu', gender: 'female', dept: 'Physics' },
        { firstName: 'Rajwinder', lastName: 'Kaur', email: 'rajwinder.physics@dps.edu', gender: 'female', dept: 'Physics' },
        { firstName: 'Ravinder', lastName: 'Kaur', email: 'ravinder.physics@dps.edu', gender: 'female', dept: 'Physics' },
        { firstName: 'Jaswinder', lastName: 'Singh', email: 'jaswinder.physics@dps.edu', gender: 'male', dept: 'Physics' },
        { firstName: 'Navdeep', lastName: 'Kaur', email: 'navdeep.physics@dps.edu', gender: 'female', dept: 'Physics' },
        { firstName: 'Renu', lastName: 'Sharma', email: 'renu.physics@dps.edu', gender: 'female', dept: 'Physics' },
        { firstName: 'Gurmukh', lastName: 'Singh', email: 'gurmukh.physics@dps.edu', gender: 'male', dept: 'Physics' },

        // Chemistry (8: 6 F, 2 M)
        { firstName: 'Manpreet', lastName: 'Kaur', email: 'manpreet.chem@dps.edu', gender: 'female', dept: 'Chemistry' },
        { firstName: 'Navneet', lastName: 'Kaur', email: 'navneet.chem@dps.edu', gender: 'female', dept: 'Chemistry' },
        { firstName: 'Amandeep', lastName: 'Kaur', email: 'amandeep.chem@dps.edu', gender: 'female', dept: 'Chemistry' },
        { firstName: 'Davinder', lastName: 'Singh', email: 'davinder.chem@dps.edu', gender: 'male', dept: 'Chemistry' },
        { firstName: 'Sunita', lastName: 'Rani', email: 'sunita.chem@dps.edu', gender: 'female', dept: 'Chemistry' },
        { firstName: 'Kiranjit', lastName: 'Kaur', email: 'kiranjit.chem@dps.edu', gender: 'female', dept: 'Chemistry' },
        { firstName: 'Shalini', lastName: 'Verma', email: 'shalini.chem@dps.edu', gender: 'female', dept: 'Chemistry' },
        { firstName: 'Satnam', lastName: 'Singh', email: 'satnam.chem@dps.edu', gender: 'male', dept: 'Chemistry' },

        // Mathematics (4: 3 F, 1 M)
        { firstName: 'Simranjit', lastName: 'Kaur', email: 'simranjit.math@dps.edu', gender: 'female', dept: 'Mathematics' },
        { firstName: 'Neha', lastName: 'Verma', email: 'neha.math@dps.edu', gender: 'female', dept: 'Mathematics' },
        { firstName: 'Suman', lastName: 'Lata', email: 'suman.math@dps.edu', gender: 'female', dept: 'Mathematics' },
        { firstName: 'Parminder', lastName: 'Singh', email: 'parminder.math@dps.edu', gender: 'male', dept: 'Mathematics' },

        // Biology (4: 3 F, 1 M)
        { firstName: 'Gurpreet', lastName: 'Kaur', email: 'gurpreet.bio@dps.edu', gender: 'female', dept: 'Biology' },
        { firstName: 'Ritu', lastName: 'Bala', email: 'ritu.bio@dps.edu', gender: 'female', dept: 'Biology' },
        { firstName: 'Kamaljit', lastName: 'Kaur', email: 'kamaljit.bio@dps.edu', gender: 'female', dept: 'Biology' },
        { firstName: 'Harnek', lastName: 'Singh', email: 'harnek.bio@dps.edu', gender: 'male', dept: 'Biology' },

        // Commerce (6: 4 F, 2 M)
        { firstName: 'Amanpreet', lastName: 'Kaur', email: 'amanpreet.comm@dps.edu', gender: 'female', dept: 'Commerce' },
        { firstName: 'Kulwinder', lastName: 'Kaur', email: 'kulwinder.comm@dps.edu', gender: 'female', dept: 'Commerce' },
        { firstName: 'Pooja', lastName: 'Sharma', email: 'pooja.comm@dps.edu', gender: 'female', dept: 'Commerce' },
        { firstName: 'Harvinder', lastName: 'Singh', email: 'harvinder.comm@dps.edu', gender: 'male', dept: 'Commerce' },
        { firstName: 'Meenakshi', lastName: 'Sharma', email: 'meenakshi.comm@dps.edu', gender: 'female', dept: 'Commerce' },
        { firstName: 'Inderjit', lastName: 'Singh', email: 'inderjit.comm@dps.edu', gender: 'male', dept: 'Commerce' }
    ];

    const facultyMap = {};
    for (const f of facultyRoster) {
        let user = await prisma.user.findFirst({
            where: { schoolId: SCHOOL_ID, email: f.email }
        });
        if (!user) {
            user = await prisma.user.create({
                data: {
                    schoolId: SCHOOL_ID,
                    email: f.email,
                    firstName: f.firstName,
                    lastName: f.lastName,
                    passwordHash: defaultPasswordHash,
                    role: 'instructor',
                    gender: f.gender,
                    isActive: true
                }
            });
            console.log(`+ Created Faculty: ${f.firstName} ${f.lastName} (${f.dept})`);
        } else {
            user = await prisma.user.update({
                where: { id: user.id },
                data: {
                    firstName: f.firstName,
                    lastName: f.lastName,
                    gender: f.gender,
                    role: 'instructor',
                    isActive: true
                }
            });
            console.log(`✓ Faculty verified: ${f.firstName} ${f.lastName} (${f.dept})`);
        }
        facultyMap[f.email] = user;
    }

    // 6. Ensure 20 Classes (6 Non-Med, 2 Med, 2 Commerce in XI and XII)
    console.log('\n--- Seeding 20 Classes & Assigning Unique Non-IT Incharges ---');
    const classesDef = [
        // Class XI (10)
        { name: 'Class 11-A', gradeLevel: 11, section: 'A', stream: 'Non-Medical', room: 'Room 5', inchargeEmail: 'harpreet.physics@dps.edu', compLab: compLab1.id },
        { name: 'Class 11-B', gradeLevel: 11, section: 'B', stream: 'Non-Medical', room: 'Room 1', inchargeEmail: 'manpreet.chem@dps.edu', compLab: compLab1.id },
        { name: 'Class 11-C', gradeLevel: 11, section: 'C', stream: 'Non-Medical', room: 'Room 2', inchargeEmail: 'simranjit.math@dps.edu', compLab: compLab1.id },
        { name: 'Class 11-D', gradeLevel: 11, section: 'D', stream: 'Non-Medical', room: 'Room 3', inchargeEmail: 'suman.math@dps.edu', compLab: compLab1.id },
        { name: 'Class 11-E', gradeLevel: 11, section: 'E', stream: 'Non-Medical', room: 'Room 4', inchargeEmail: 'jaswinder.physics@dps.edu', compLab: compLab1.id },
        { name: 'Class 11-F', gradeLevel: 11, section: 'F', stream: 'Non-Medical', room: 'Room 20', inchargeEmail: 'sunita.chem@dps.edu', compLab: compLab2.id },
        { name: 'Class 11-G', gradeLevel: 11, section: 'G', stream: 'Medical', room: 'Room 6', inchargeEmail: 'gurpreet.bio@dps.edu', compLab: compLab2.id },
        { name: 'Class 11-H', gradeLevel: 11, section: 'H', stream: 'Medical', room: 'Room 7', inchargeEmail: 'ritu.bio@dps.edu', compLab: compLab2.id },
        { name: 'Class 11-I', gradeLevel: 11, section: 'I', stream: 'Commerce', room: 'Room 8', inchargeEmail: 'amanpreet.comm@dps.edu', compLab: compLab2.id },
        { name: 'Class 11-J', gradeLevel: 11, section: 'J', stream: 'Commerce', room: 'Room 9', inchargeEmail: 'kulwinder.comm@dps.edu', compLab: compLab2.id },

        // Class XII (10)
        { name: 'Class 12-A', gradeLevel: 12, section: 'A', stream: 'Non-Medical', room: 'Room 10', inchargeEmail: 'baljit.physics@dps.edu', compLab: compLab1.id },
        { name: 'Class 12-B', gradeLevel: 12, section: 'B', stream: 'Non-Medical', room: 'Room 11', inchargeEmail: 'navneet.chem@dps.edu', compLab: compLab1.id },
        { name: 'Class 12-C', gradeLevel: 12, section: 'C', stream: 'Non-Medical', room: 'Room 12', inchargeEmail: 'rajwinder.physics@dps.edu', compLab: compLab1.id },
        { name: 'Class 12-D', gradeLevel: 12, section: 'D', stream: 'Non-Medical', room: 'Room 13', inchargeEmail: 'amandeep.chem@dps.edu', compLab: compLab1.id },
        { name: 'Class 12-E', gradeLevel: 12, section: 'E', stream: 'Non-Medical', room: 'Room 14', inchargeEmail: 'neha.math@dps.edu', compLab: compLab1.id },
        { name: 'Class 12-F', gradeLevel: 12, section: 'F', stream: 'Non-Medical', room: 'Room 15', inchargeEmail: 'navdeep.physics@dps.edu', compLab: compLab2.id },
        { name: 'Class 12-G', gradeLevel: 12, section: 'G', stream: 'Medical', room: 'Room 16', inchargeEmail: 'davinder.chem@dps.edu', compLab: compLab2.id },
        { name: 'Class 12-H', gradeLevel: 12, section: 'H', stream: 'Medical', room: 'Room 17', inchargeEmail: 'ravinder.physics@dps.edu', compLab: compLab2.id },
        { name: 'Class 12-I', gradeLevel: 12, section: 'I', stream: 'Commerce', room: 'Room 18', inchargeEmail: 'pooja.comm@dps.edu', compLab: compLab2.id },
        { name: 'Class 12-J', gradeLevel: 12, section: 'J', stream: 'Commerce', room: 'Room 19', inchargeEmail: 'harvinder.comm@dps.edu', compLab: compLab2.id }
    ];

    const activeClasses = [];
    for (const cDef of classesDef) {
        const inchargeUser = facultyMap[cDef.inchargeEmail];
        let cls = await prisma.class.findFirst({
            where: { schoolId: SCHOOL_ID, academicYearId: academicYear.id, name: cDef.name }
        });

        if (!cls) {
            cls = await prisma.class.create({
                data: {
                    schoolId: SCHOOL_ID,
                    academicYearId: academicYear.id,
                    name: cDef.name,
                    gradeLevel: cDef.gradeLevel,
                    section: cDef.section,
                    stream: cDef.stream,
                    classTeacherId: inchargeUser.id,
                    assignedComputerLabId: cDef.compLab,
                    maxStudents: 60
                }
            });
            console.log(`+ Created Class: ${cls.name} (${cDef.stream}) -> Incharge: ${inchargeUser.firstName} ${inchargeUser.lastName}`);
        } else {
            cls = await prisma.class.update({
                where: { id: cls.id },
                data: {
                    stream: cDef.stream,
                    classTeacherId: inchargeUser.id,
                    assignedComputerLabId: cDef.compLab
                }
            });
            console.log(`✓ Updated Class: ${cls.name} (${cDef.stream}) -> Incharge: ${inchargeUser.firstName} ${inchargeUser.lastName}`);
        }

        // Upsert class_incharges record
        await prisma.classIncharge.upsert({
            where: {
                class_incharges_class_staff_unique: {
                    classId: cls.id,
                    staffId: inchargeUser.id,
                    isPrimary: true
                }
            },
            update: {
                roomNumber: cDef.room,
                designation: 'Class Incharge / PGT'
            },
            create: {
                schoolId: SCHOOL_ID,
                academicYearId: academicYear.id,
                classId: cls.id,
                staffId: inchargeUser.id,
                roomNumber: cDef.room,
                designation: 'Class Incharge / PGT',
                isPrimary: true
            }
        });

        // Ensure Classroom record exists with designated room number
        await prisma.classroom.upsert({
            where: {
                classrooms_school_room_unique: {
                    schoolId: SCHOOL_ID,
                    roomNumber: cDef.room
                }
            },
            update: {
                roomName: `${cls.name} Classroom`,
                classId: cls.id,
                academicYearId: academicYear.id
            },
            create: {
                schoolId: SCHOOL_ID,
                academicYearId: academicYear.id,
                roomNumber: cDef.room,
                roomName: `${cls.name} Classroom`,
                classId: cls.id,
                capacity: 45
            }
        });

        activeClasses.push({ ...cls, incharge: inchargeUser, room: cDef.room });
    }

    // 7. Seed 40 Computer Tables, 40 Chairs, 2 Almirahs, 40 PCs, 2 Switches, 1 Router per Lab
    console.log('\n--- Seeding Physical Lab Inventory (lab_items) ---');
    const labsToSeed = [
        { lab: compLab1, prefix: 'CL1' },
        { lab: compLab2, prefix: 'CL2' }
    ];

    for (const { lab, prefix } of labsToSeed) {
        console.log(`\nInventory for ${lab.name} (${prefix}):`);

        // A. 40 Computer Tables (middle label TL)
        for (let i = 1; i <= 40; i++) {
            const num = String(i).padStart(3, '0');
            const itemNumber = `${prefix}-TL-${num}`;
            await prisma.labItem.upsert({
                where: { labId_itemNumber: { labId: lab.id, itemNumber } },
                update: {
                    itemType: 'table',
                    brand: 'Godrej Interio',
                    modelNo: 'Modular Computer Desk 120x60',
                    specs: { dimensions: '120cm x 60cm x 75cm', material: 'Engineered Wood & Steel Frame', color: 'Slate Grey' },
                    status: 'active'
                },
                create: {
                    schoolId: SCHOOL_ID,
                    labId: lab.id,
                    itemType: 'table',
                    itemNumber,
                    brand: 'Godrej Interio',
                    modelNo: 'Modular Computer Desk 120x60',
                    specs: { dimensions: '120cm x 60cm x 75cm', material: 'Engineered Wood & Steel Frame', color: 'Slate Grey' },
                    status: 'active'
                }
            });
        }
        console.log(`✓ 40 Computer Tables (${prefix}-TL-001..040) created`);

        // B. 40 Lab Chairs (middle label CH)
        for (let i = 1; i <= 40; i++) {
            const num = String(i).padStart(3, '0');
            const itemNumber = `${prefix}-CH-${num}`;
            await prisma.labItem.upsert({
                where: { labId_itemNumber: { labId: lab.id, itemNumber } },
                update: {
                    itemType: 'chair',
                    brand: 'Featherlite',
                    modelNo: 'Ergonomic Mesh Chair',
                    specs: { dimensions: '50cm x 50cm', material: 'Breathable Mesh & High Density Foam', color: 'Charcoal' },
                    status: 'active'
                },
                create: {
                    schoolId: SCHOOL_ID,
                    labId: lab.id,
                    itemType: 'chair',
                    itemNumber,
                    brand: 'Featherlite',
                    modelNo: 'Ergonomic Mesh Chair',
                    specs: { dimensions: '50cm x 50cm', material: 'Breathable Mesh & High Density Foam', color: 'Charcoal' },
                    status: 'active'
                }
            });
        }
        console.log(`✓ 40 Lab Chairs (${prefix}-CH-001..040) created`);

        // C. 2 Almirahs (middle label AL)
        for (let i = 1; i <= 2; i++) {
            const num = String(i).padStart(3, '0');
            const itemNumber = `${prefix}-AL-${num}`;
            await prisma.labItem.upsert({
                where: { labId_itemNumber: { labId: lab.id, itemNumber } },
                update: {
                    itemType: 'furniture',
                    brand: 'Godrej Security',
                    modelNo: 'Steel Storage Almirah 5-Shelf',
                    specs: { dimensions: '90cm x 45cm x 180cm', shelves: 5, doors: 2, lockable: true, color: 'Olive Green Steel' },
                    status: 'active'
                },
                create: {
                    schoolId: SCHOOL_ID,
                    labId: lab.id,
                    itemType: 'furniture',
                    itemNumber,
                    brand: 'Godrej Security',
                    modelNo: 'Steel Storage Almirah 5-Shelf',
                    specs: { dimensions: '90cm x 45cm x 180cm', shelves: 5, doors: 2, lockable: true, color: 'Olive Green Steel' },
                    status: 'active'
                }
            });
        }
        console.log(`✓ 2 Storage Almirahs (${prefix}-AL-001..002) created`);

        // D. 2 Managed Network Switches (middle label SW)
        for (let i = 1; i <= 2; i++) {
            const num = String(i).padStart(3, '0');
            const itemNumber = `${prefix}-SW-${num}`;
            await prisma.labItem.upsert({
                where: { labId_itemNumber: { labId: lab.id, itemNumber } },
                update: {
                    itemType: 'switch',
                    brand: 'Cisco',
                    modelNo: 'Catalyst 2960-X 24P PoE',
                    specs: { ports: 24, speed: '1 Gbps', poe: true, formFactor: '1U Rackmount' },
                    status: 'active'
                },
                create: {
                    schoolId: SCHOOL_ID,
                    labId: lab.id,
                    itemType: 'switch',
                    itemNumber,
                    brand: 'Cisco',
                    modelNo: 'Catalyst 2960-X 24P PoE',
                    specs: { ports: 24, speed: '1 Gbps', poe: true, formFactor: '1U Rackmount' },
                    status: 'active'
                }
            });
        }
        console.log(`✓ 2 Network Switches (${prefix}-SW-001..002) created`);

        // E. 1 Core Router (middle label RT)
        const routerItemNumber = `${prefix}-RT-001`;
        await prisma.labItem.upsert({
            where: { labId_itemNumber: { labId: lab.id, itemNumber: routerItemNumber } },
            update: {
                itemType: 'router',
                brand: 'MikroTik',
                modelNo: 'CCR2004-16G-2S+',
                specs: { ports: 16, sfpPlus: 2, throughput: '10 Gbps' },
                status: 'active'
            },
            create: {
                schoolId: SCHOOL_ID,
                labId: lab.id,
                itemType: 'router',
                itemNumber: routerItemNumber,
                brand: 'MikroTik',
                modelNo: 'CCR2004-16G-2S+',
                specs: { ports: 16, sfpPlus: 2, throughput: '10 Gbps' },
                status: 'active'
            }
        });
        console.log(`✓ 1 Core Router (${prefix}-RT-001) created`);

        // F. 40 Workstations (middle label PC)
        for (let i = 1; i <= 40; i++) {
            const num = String(i).padStart(3, '0');
            const itemNumber = `${prefix}-PC-${num}`;
            await prisma.labItem.upsert({
                where: { labId_itemNumber: { labId: lab.id, itemNumber } },
                update: {
                    itemType: 'pc',
                    brand: i % 2 === 0 ? 'Dell' : 'HP',
                    modelNo: i % 2 === 0 ? 'OptiPlex 7090 AIO' : 'ProDesk 400 G7',
                    specs: { processor: 'Intel Core i5-12500', ram: '16GB DDR4', storage: '512GB NVMe SSD', os: 'Windows 11 Pro' },
                    status: 'active'
                },
                create: {
                    schoolId: SCHOOL_ID,
                    labId: lab.id,
                    itemType: 'pc',
                    itemNumber,
                    brand: i % 2 === 0 ? 'Dell' : 'HP',
                    modelNo: i % 2 === 0 ? 'OptiPlex 7090 AIO' : 'ProDesk 400 G7',
                    specs: { processor: 'Intel Core i5-12500', ram: '16GB DDR4', storage: '512GB NVMe SSD', os: 'Windows 11 Pro' },
                    status: 'active'
                }
            });
        }
        console.log(`✓ 40 Workstations (${prefix}-PC-001..040) created`);
    }

    // 8. Generate 8-Period Timetables for All 20 Classes (Mon-Sat = 960 slots)
    console.log('\n--- Generating 8-Period Timetables for 20 Classes ---');
    const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const PERIOD_TIMES = [
        { period: 1, start: '08:00', end: '08:45' },
        { period: 2, start: '08:45', end: '09:30' },
        { period: 3, start: '09:30', end: '10:15' },
        { period: 4, start: '10:15', end: '11:00' },
        { period: 5, start: '11:30', end: '12:15' },
        { period: 6, start: '12:15', end: '13:00' },
        { period: 7, start: '13:00', end: '13:45' },
        { period: 8, start: '13:45', end: '14:30' }
    ];

    let totalSlotsCreated = 0;
    for (const cls of activeClasses) {
        // Upsert Timetable
        const timetable = await prisma.timetable.upsert({
            where: {
                unique_timetable_per_class_year: {
                    classId: cls.id,
                    academicYearId: academicYear.id
                }
            },
            update: {
                name: `${cls.name} Master Timetable (8 Periods)`,
                isActive: true
            },
            create: {
                schoolId: SCHOOL_ID,
                classId: cls.id,
                academicYearId: academicYear.id,
                name: `${cls.name} Master Timetable (8 Periods)`,
                effectiveFrom: new Date('2026-04-01'),
                isActive: true
            }
        });

        // Determine IT Teacher & Computer Lab for this class
        const itTeacher = cls.assignedComputerLabId === compLab1.id ? itTeacherRajesh : itTeacherPriya;
        const compLabObj = cls.assignedComputerLabId === compLab1.id ? compLab1 : compLab2;

        // Clean existing slots
        await prisma.timetableSlot.deleteMany({
            where: { timetableId: timetable.id }
        });

        // Generate 6 days * 8 periods slots
        const slotsToCreate = [];
        for (const day of DAYS) {
            for (const pt of PERIOD_TIMES) {
                let subjectCode = 'ENG-101';
                let slotType = 'lecture';
                let instructorId = cls.classTeacherId;
                let room = cls.room;

                if (cls.stream === 'Non-Medical') {
                    if (pt.period === 1) { subjectCode = 'PHY-101'; instructorId = cls.classTeacherId; }
                    else if (pt.period === 2) { subjectCode = 'CHEM-101'; instructorId = facultyMap['manpreet.chem@dps.edu'].id; }
                    else if (pt.period === 3) { subjectCode = 'MATH-101'; instructorId = facultyMap['simranjit.math@dps.edu'].id; }
                    else if (pt.period === 4) { subjectCode = 'ENG-101'; instructorId = facultyMap['harpreet.physics@dps.edu'].id; }
                    else if (pt.period === 5) {
                        // Science Lab (Physics)
                        subjectCode = 'PHY-101'; slotType = 'lab'; room = physLab.roomNumber;
                        instructorId = facultyMap['rajwinder.physics@dps.edu'].id;
                    }
                    else if (pt.period === 6) {
                        // Science Lab (Chemistry)
                        subjectCode = 'CHEM-101'; slotType = 'lab'; room = chemLab.roomNumber;
                        instructorId = facultyMap['navneet.chem@dps.edu'].id;
                    }
                    else if (pt.period === 7) {
                        // Computer Lab (strictly assigned CL1 or CL2 with IT teacher)
                        subjectCode = 'CS-101'; slotType = 'lab'; room = compLabObj.roomNumber;
                        instructorId = itTeacher.id;
                    }
                    else {
                        subjectCode = 'PHE-101';
                    }
                } else if (cls.stream === 'Medical') {
                    if (pt.period === 1) { subjectCode = 'BIO-101'; instructorId = cls.classTeacherId; }
                    else if (pt.period === 2) { subjectCode = 'PHY-101'; instructorId = facultyMap['harpreet.physics@dps.edu'].id; }
                    else if (pt.period === 3) { subjectCode = 'CHEM-101'; instructorId = facultyMap['amandeep.chem@dps.edu'].id; }
                    else if (pt.period === 4) { subjectCode = 'ENG-101'; instructorId = facultyMap['gurpreet.bio@dps.edu'].id; }
                    else if (pt.period === 5) {
                        // Biology Lab
                        subjectCode = 'BIO-101'; slotType = 'lab'; room = bioLab.roomNumber;
                        instructorId = facultyMap['ritu.bio@dps.edu'].id;
                    }
                    else if (pt.period === 6) {
                        // Chemistry Lab
                        subjectCode = 'CHEM-101'; slotType = 'lab'; room = chemLab.roomNumber;
                        instructorId = facultyMap['davinder.chem@dps.edu'].id;
                    }
                    else if (pt.period === 7) {
                        // Physics Lab
                        subjectCode = 'PHY-101'; slotType = 'lab'; room = physLab.roomNumber;
                        instructorId = facultyMap['baljit.physics@dps.edu'].id;
                    }
                    else {
                        subjectCode = 'PHE-101';
                    }
                } else {
                    // Commerce
                    if (pt.period === 1) { subjectCode = 'ACC-101'; instructorId = cls.classTeacherId; }
                    else if (pt.period === 2) { subjectCode = 'BST-101'; instructorId = facultyMap['kulwinder.comm@dps.edu'].id; }
                    else if (pt.period === 3) { subjectCode = 'ECO-101'; instructorId = facultyMap['pooja.comm@dps.edu'].id; }
                    else if (pt.period === 4) { subjectCode = 'ENG-101'; instructorId = facultyMap['amanpreet.comm@dps.edu'].id; }
                    else if (pt.period === 5) { subjectCode = 'ACC-101'; instructorId = facultyMap['harvinder.comm@dps.edu'].id; }
                    else if (pt.period === 6 || pt.period === 7) {
                        // Computer Lab for Informatics Practices (strictly assigned CL1 or CL2 with IT teacher)
                        subjectCode = 'IP-101'; slotType = 'lab'; room = compLabObj.roomNumber;
                        instructorId = itTeacher.id;
                    }
                    else {
                        subjectCode = 'PHE-101';
                    }
                }

                const sub = subjectsMap[subjectCode];
                slotsToCreate.push({
                    timetableId: timetable.id,
                    dayOfWeek: day,
                    periodNumber: pt.period,
                    startTime: pt.start,
                    endTime: pt.end,
                    subjectId: sub ? sub.id : null,
                    instructorId,
                    roomNumber: room,
                    slotType
                });
            }
        }

        await prisma.timetableSlot.createMany({ data: slotsToCreate });
        totalSlotsCreated += slotsToCreate.length;
    }
    console.log(`✓ Created ${totalSlotsCreated} timetable slots across all 20 classes!`);

    // 9. Initial Rich Layout Config for Computer Lab 1 & 2 (7.79m x 5.67m x 3.25m)
    console.log('\n--- Seeding Initial Floorplan Layouts with 7.79x5.67x3.25m Specs ---');
    for (const { lab, prefix } of labsToSeed) {
        const colXs = [24, 154, 344, 476, 608];
        const rowYs = [64, 174, 284, 394];
        const layoutConfig = {
            roomDimensions: {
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
            },
            canvas: { width: 779, height: 567, scale: 100, gridSnap: true },
            elements: [
                // Almirahs
                { id: `elem_${prefix.toLowerCase()}_al_001`, invId: `${prefix}-AL-001`, type: 'almirah', label: `${prefix}-AL-001`, x: 20, y: 12, width: 72, height: 44, rotation: 0 },
                { id: `elem_${prefix.toLowerCase()}_al_002`, invId: `${prefix}-AL-002`, type: 'almirah', label: `${prefix}-AL-002`, x: 100, y: 12, width: 72, height: 44, rotation: 0 },
                // Network Switch & Router
                { id: `elem_${prefix.toLowerCase()}_sw_001`, invId: `${prefix}-SW-001`, type: 'switch', label: `${prefix}-SW-001`, x: 520, y: 14, width: 110, height: 34, rotation: 0 },
                { id: `elem_${prefix.toLowerCase()}_rt_001`, invId: `${prefix}-RT-001`, type: 'router', label: `${prefix}-RT-001`, x: 642, y: 14, width: 110, height: 34, rotation: 0 }
            ],
            cables: [
                { id: `cable_${prefix.toLowerCase()}_1`, fromId: `elem_${prefix.toLowerCase()}_sw_001`, toId: `elem_${prefix.toLowerCase()}_pc_001`, type: 'cat6', label: 'Cat6 UTP', fromPort: 'P01', toPort: 'ETH0', color: '#3b82f6' },
                { id: `cable_${prefix.toLowerCase()}_2`, fromId: `elem_${prefix.toLowerCase()}_sw_001`, toId: `elem_${prefix.toLowerCase()}_pc_002`, type: 'cat6', label: 'Cat6 UTP', fromPort: 'P02', toPort: 'ETH0', color: '#3b82f6' }
            ],
            almirahs: {
                [`${prefix}-AL-001`]: {
                    name: 'Primary Storage Almirah',
                    shelves: [
                        { shelfIndex: 1, name: 'Archive & Invoices', items: [{ name: 'GeM Purchase Order Bills 2025-26', category: 'file' }, { name: 'Spare Cat6 Cables (Pack 25)', category: 'equip' }] },
                        { shelfIndex: 2, name: 'Registers & Logs', items: [{ name: 'Permanent Asset Stock Register', category: 'file' }, { name: 'Maintenance Logbook', category: 'file' }] },
                        { shelfIndex: 3, name: 'Hardware Spares', items: [{ name: 'USB Keyboards (Qty: 5)', category: 'equip' }, { name: 'Optical Mice (Qty: 8)', category: 'equip' }] },
                        { shelfIndex: 4, name: 'Network Toolkits', items: [{ name: 'RJ-45 Crimping Tool & Tester', category: 'equip' }] },
                        { shelfIndex: 5, name: 'Lockable Base', items: [{ name: 'Server Rack Master Keys', category: 'security' }] }
                    ]
                }
            }
        };

        // Add 20 workstations (5 cols x 4 rows) with 1.19m x 0.60m x 0.73m tables
        for (let i = 1; i <= 20; i++) {
            const num = String(i).padStart(3, '0');
            const col = (i - 1) % 5;
            const row = Math.floor((i - 1) / 5);
            const x = colXs[col];
            const y = rowYs[row];

            const tblId = `elem_${prefix.toLowerCase()}_tl_${num}`;
            const chId = `elem_${prefix.toLowerCase()}_ch_${num}`;
            const pcId = `elem_${prefix.toLowerCase()}_pc_${num}`;

            layoutConfig.elements.push({ id: tblId, invId: `${prefix}-TL-${num}`, type: 'table', label: `${prefix}-TL-${num}`, x, y, width: 119, height: 60, heightMeters: 0.73, rotation: 0 });
            layoutConfig.elements.push({ id: chId, invId: `${prefix}-CH-${num}`, type: 'chair', label: `${prefix}-CH-${num}`, x: x + 39, y: y + 64, width: 40, height: 40, rotation: 0 });
            layoutConfig.elements.push({ id: pcId, invId: `${prefix}-PC-${num}`, type: 'pc', label: `${prefix}-PC-${num}`, x: x + 35, y: y + 8, width: 48, height: 38, rotation: 0, parentId: tblId });
        }

        await prisma.lab.update({
            where: { id: lab.id },
            data: { layoutConfig }
        });
        console.log(`✓ Saved layoutConfig for ${lab.name}`);
    }

    console.log('\n🎉 ALL SEEDING TASKS COMPLETED SUCCESSFULLY!');
}

main()
    .catch((err) => {
        console.error('❌ Seeding failed:', err);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
