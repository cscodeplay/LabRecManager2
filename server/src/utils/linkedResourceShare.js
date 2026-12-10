const prisma = require('../config/database');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Ensures target classes, groups, and students have view-only access to any
 * Office Cloud or CloudVault documents linked to an Assignment, Training Module, or Quiz.
 */
async function grantLinkedResourcesAccess(linkedResources, { sharedById, classIds = [], groupIds = [], studentIds = [] } = {}) {
    const items = Array.isArray(linkedResources) ? linkedResources.filter((r) => r && r.id && UUID_RE.test(String(r.id))) : [];
    if (items.length === 0 || !sharedById) return;

    const cleanClassIds = [...new Set((classIds || []).filter((id) => UUID_RE.test(String(id))))];
    const cleanGroupIds = [...new Set((groupIds || []).filter((id) => UUID_RE.test(String(id))))];
    const directStudentIds = [...new Set((studentIds || []).filter((id) => UUID_RE.test(String(id))))];

    // Resolve all individual student user IDs for Office Cloud per-user shares
    const resolvedUserIds = new Set(directStudentIds);
    try {
        if (cleanClassIds.length > 0) {
            const enrolled = await prisma.classEnrollment.findMany({
                where: { classId: { in: cleanClassIds }, status: 'active' },
                select: { studentId: true }
            });
            enrolled.forEach((e) => { if (e.studentId) resolvedUserIds.add(e.studentId); });
        }
        if (cleanGroupIds.length > 0) {
            const members = await prisma.groupMember.findMany({
                where: { groupId: { in: cleanGroupIds } },
                select: { studentId: true }
            });
            members.forEach((m) => { if (m.studentId) resolvedUserIds.add(m.studentId); });
        }
    } catch (err) {
        console.warn('[LinkedResourceShare] Failed resolving target students:', err.message);
    }

    for (const item of items) {
        const docId = String(item.id);
        const source = String(item.source || '').toLowerCase();

        if (source === 'office') {
            for (const targetUserId of resolvedUserIds) {
                await prisma.$queryRawUnsafe(`
                    INSERT INTO "office_document_shares" (
                        "id", "document_id", "target_user_id", "shared_by", "permission", "message", "created_at"
                    ) VALUES (
                        gen_random_uuid(), $1::uuid, $2::uuid, $3::uuid, 'view', 'Linked educational resource', NOW()
                    )
                    ON CONFLICT ("document_id", "target_user_id") DO NOTHING
                `, docId, targetUserId, sharedById).catch(() => null);
            }
            continue;
        }

        // CloudVault DocumentShare entries
        try {
            const docExists = await prisma.document.findUnique({ where: { id: docId }, select: { id: true } });
            if (!docExists) continue;

            for (const classId of cleanClassIds) {
                const existing = await prisma.documentShare.findFirst({
                    where: { documentId: docId, targetType: 'class', targetClassId: classId }
                });
                if (!existing) {
                    await prisma.documentShare.create({
                        data: { documentId: docId, sharedById, targetType: 'class', targetClassId: classId, permission: 'view' }
                    }).catch(() => null);
                }
            }
            for (const groupId of cleanGroupIds) {
                const existing = await prisma.documentShare.findFirst({
                    where: { documentId: docId, targetType: 'group', targetGroupId: groupId }
                });
                if (!existing) {
                    await prisma.documentShare.create({
                        data: { documentId: docId, sharedById, targetType: 'group', targetGroupId: groupId, permission: 'view' }
                    }).catch(() => null);
                }
            }
            for (const userId of directStudentIds) {
                const existing = await prisma.documentShare.findFirst({
                    where: { documentId: docId, targetType: 'student', targetUserId: userId }
                });
                if (!existing) {
                    await prisma.documentShare.create({
                        data: { documentId: docId, sharedById, targetType: 'student', targetUserId: userId, permission: 'view' }
                    }).catch(() => null);
                }
            }
        } catch (err) {
            console.warn('[LinkedResourceShare] Document share grant warning:', err.message);
        }
    }
}

module.exports = { grantLinkedResourcesAccess };
