const prisma = require('../config/database');
const { resolveOfficeDocPermission } = require('../utils/officePermissions');

const COLLAB_COLORS = [
    '#2563eb',
    '#db2777',
    '#d97706',
    '#7c3aed',
    '#0891b2',
    '#dc2626',
    '#0d9488',
    '#4f46e5'
];

// docId -> Map<socketId, participantInfo>
const sheetRooms = new Map();
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getRoomMap(docId) {
    if (!sheetRooms.has(docId)) {
        sheetRooms.set(docId, new Map());
    }
    return sheetRooms.get(docId);
}

function pickColor(seedStr = '', fallbackIdx = 0) {
    let hash = fallbackIdx;
    for (let i = 0; i < seedStr.length; i++) {
        hash = ((hash << 5) - hash + seedStr.charCodeAt(i)) | 0;
    }
    return COLLAB_COLORS[Math.abs(hash) % COLLAB_COLORS.length];
}

function emitPresence(io, docId) {
    const room = sheetRooms.get(docId);
    const participants = room ? Array.from(room.values()) : [];
    io.to(`sheet-${docId}`).emit('sheet:presence-update', { docId, participants });
}

function registerSheetCollabSocket(io, socket) {
    socket.joinedSheetIds = socket.joinedSheetIds || new Set();

    socket.on('sheet:join', async (data) => {
        try {
            const { docId, shareToken = null, sheetName = 'Sheet1', selectedCell = 'A1', guestName = null } = data || {};
            if (!docId || !UUID_REGEX.test(String(docId))) return;

            const docs = await prisma.$queryRawUnsafe(`
                SELECT "id", "school_id", "created_by"
                FROM "office_documents"
                WHERE ("id" = $1::uuid OR "metadata"->>'documentId' = $2) AND "is_archived" = FALSE
                LIMIT 1
            `, docId, String(docId)).catch(() => []);

            if (docs.length === 0) {
                socket.emit('sheet:error', { docId, code: 'NOT_FOUND', message: 'Workbook not found' });
                return;
            }
            const effectiveDocId = docs[0].id;

            const perm = await resolveOfficeDocPermission(docs[0], socket.authenticatedUser || null, shareToken);
            if (!perm) {
                socket.emit('sheet:error', { docId, code: 'FORBIDDEN', message: 'Access denied to workbook room' });
                return;
            }

            const roomName = `sheet-${effectiveDocId}`;
            socket.join(roomName);
            socket.joinedSheetIds.add(effectiveDocId);

            const room = getRoomMap(effectiveDocId);
            const authUser = socket.authenticatedUser;
            const userId = authUser?.id || `guest_${socket.id}`;
            const displayName = authUser
                ? (`${authUser.firstName || ''} ${authUser.lastName || ''}`.trim() || authUser.role || 'Teammate')
                : (String(guestName || 'Web Guest').slice(0, 48));

            room.set(socket.id, {
                socketId: socket.id,
                userId,
                name: displayName,
                role: authUser?.role || 'guest',
                permission: perm,
                color: pickColor(userId, room.size),
                sheetName: String(sheetName || 'Sheet1'),
                selectedCell: String(selectedCell || 'A1'),
                selectionRange: null,
                editingCell: null,
                joinedAt: Date.now()
            });

            emitPresence(io, effectiveDocId);
        } catch (err) {
            console.warn('[SheetCollab] join error:', err.message);
        }
    });

    socket.on('sheet:leave', (data) => {
        const docId = data?.docId;
        if (!docId) return;
        socket.leave(`sheet-${docId}`);
        socket.joinedSheetIds.delete(docId);
        const room = sheetRooms.get(docId);
        if (room && room.delete(socket.id)) {
            if (room.size === 0) sheetRooms.delete(docId);
            emitPresence(io, effectiveDocId);
        }
    });

    socket.on('sheet:cursor-move', (data) => {
        const { docId, sheetName, selectedCell, selectionRange } = data || {};
        if (!docId) return;
        const room = sheetRooms.get(docId);
        const participant = room?.get(socket.id);
        if (!participant) return;

        participant.sheetName = sheetName || participant.sheetName;
        participant.selectedCell = selectedCell || participant.selectedCell;
        participant.selectionRange = selectionRange || null;

        socket.to(`sheet-${docId}`).emit('sheet:cursor-update', {
            docId,
            socketId: socket.id,
            userId: participant.userId,
            name: participant.name,
            color: participant.color,
            sheetName: participant.sheetName,
            selectedCell: participant.selectedCell,
            selectionRange: participant.selectionRange
        });
    });

    socket.on('sheet:cell-editing', (data) => {
        const { docId, sheetName, cellKey, isEditing } = data || {};
        if (!docId) return;
        const room = sheetRooms.get(docId);
        const participant = room?.get(socket.id);
        if (!participant || participant.permission !== 'edit') return;

        participant.sheetName = sheetName || participant.sheetName;
        participant.editingCell = isEditing && cellKey ? String(cellKey).toUpperCase() : null;

        socket.to(`sheet-${docId}`).emit('sheet:editing-update', {
            docId,
            socketId: socket.id,
            userId: participant.userId,
            name: participant.name,
            color: participant.color,
            sheetName: participant.sheetName,
            editingCell: participant.editingCell
        });
    });

    socket.on('sheet:ops', (data) => {
        const { docId, clientOpId, ops } = data || {};
        if (!docId || !Array.isArray(ops) || ops.length === 0) return;
        const room = sheetRooms.get(docId);
        const participant = room?.get(socket.id);
        if (!participant || participant.permission !== 'edit') return;

        socket.to(`sheet-${docId}`).emit('sheet:ops', {
            docId,
            clientOpId,
            ops,
            authorSocketId: socket.id,
            authorId: participant.userId,
            authorName: participant.name
        });
    });

    socket.on('disconnect', () => {
        for (const docId of socket.joinedSheetIds) {
            const room = sheetRooms.get(docId);
            if (room && room.delete(socket.id)) {
                if (room.size === 0) sheetRooms.delete(docId);
                emitPresence(io, effectiveDocId);
            }
        }
        socket.joinedSheetIds.clear();
    });
}

module.exports = {
    registerSheetCollabSocket
};
