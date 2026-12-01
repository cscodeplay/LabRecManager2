require('dotenv').config();

// Global BigInt serializer to prevent 500 errors on res.json()
BigInt.prototype.toJSON = function () {
    const int = Number(this);
    return Number.isSafeInteger(int) ? int : this.toString();
};

const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const jwt = require('jsonwebtoken');
const { jwt: jwtConfig } = require('./config/constants');

// Import routes
const authRoutes = require('./routes/auth.routes');
const userRoutes = require('./routes/user.routes');
const schoolRoutes = require('./routes/school.routes');
const classRoutes = require('./routes/class.routes');
const subjectRoutes = require('./routes/subject.routes');
const assignmentRoutes = require('./routes/assignment.routes');
const submissionRoutes = require('./routes/submission.routes');
const meetingRoutes = require('./routes/meeting.routes');
const gradeRoutes = require('./routes/grade.routes');
const feeRoutes = require('./routes/fee.routes');
const reportRoutes = require('./routes/report.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const syllabusRoutes = require('./routes/syllabus.routes');
const notificationRoutes = require('./routes/notification.routes');
const activityLogRoutes = require('./routes/activitylog.routes');
const gradeScaleRoutes = require('./routes/gradeScale.routes');
const adminRoutes = require('./routes/admin.routes');
const deviceRoutes = require('./routes/device.routes');
const aiRoutes = require('./routes/ai.routes');
const academicYearRoutes = require('./routes/academicYear.routes');
const pinRoutes = require('./routes/pin.routes');
const labRoutes = require('./routes/lab.routes');
const fileRoutes = require('./routes/file.routes');
const documentConverterRoutes = require('./routes/documentConverter.routes');
const officeDocumentRoutes = require('./routes/officeDocument.routes');
const pdfStudioRoutes = require('./routes/pdfStudio.routes');
const mediaStudioRoutes = require('./routes/mediaStudio.routes');
const documentRoutes = require('./routes/document.routes');
const whiteboardRoutes = require('./routes/whiteboard.routes');
const auditRoutes = require('./routes/audit.routes');
const ticketRoutes = require('./routes/ticket.routes');
const procurementRoutes = require('./routes/procurement.routes');
const uploadRoutes = require('./routes/upload.routes');
const queryLogRoutes = require('./routes/querylog.routes');
const recordingRoutes = require('./routes/recording.routes');
const storageRoutes = require('./routes/storage.routes');
const timetableRoutes = require('./routes/timetable.routes');
const teachingRoutes = require('./routes/teaching.routes');
const trainingRoutes = require('./routes/training.routes');
const chatbotRoutes = require('./routes/chatbot.routes');
const adminNotesRoutes = require('./routes/admin-notes.routes');
const compilerRoutes = require('./routes/compiler.routes');
const implementationPlansRoutes = require('./routes/implementation-plans.routes');
const quizRoutes = require('./routes/quiz.routes');
const browserRoutes = require('./routes/browser.routes');
const mathSolverRoutes = require('./routes/mathSolver.routes');
const defaulterEscalationRoutes = require('./routes/defaulterEscalation.routes');
const translationRoutes = require('./routes/translation.routes');
const { registerCompilerSocket } = require('./sockets/compiler.socket');
const { registerSheetCollabSocket } = require('./sockets/sheetCollab.socket');
const initQuizTables = require('./scripts/init-quiz-tables');
const initBackupCodeTables = require('./scripts/init-backup-code-tables');
const initOfficeTables = require('./scripts/init-office-tables');

// Import middleware
const { errorHandler } = require('./middleware/errorHandler');
const { requestLogger } = require('./middleware/requestLogger');
const { localeMiddleware } = require('./middleware/locale');

// Initialize Express app
const app = express();
const server = http.createServer(app);

const allowedOrigins = [
  'http://localhost:3000',
  'https://localhost:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3000',
  'https://127.0.0.1:3000',
  'https://ulrms-c.onrender.com',
  'https://lab-rec-client.onrender.com',
  'https://labrecordmanager.onrender.com',
  'https://lab-record-client-5z6b.onrender.com',
  process.env.CLIENT_URL
].filter(Boolean);

const LAN_ORIGIN_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?$/i;

const isOriginAllowed = (origin) => {
  if (!origin) return true; // allow curl, mobile apps, same-origin, postman
  if (allowedOrigins.includes(origin)) return true;
  if (LAN_ORIGIN_REGEX.test(origin)) return true;
  if (origin.endsWith('.onrender.com')) return true;
  if (origin.endsWith('.vercel.app')) return true;
  return false;
};

const corsOptions = {
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) {
      callback(null, true);
    } else {
      callback(null, true); // Fallback allow in production to prevent preflight blockage
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'x-academic-session',
    'x-custom-header',
    'Accept-Language',
    'X-Locale',
    'X-Timezone',
    'X-Currency',
    'Cache-Control',
    'Pragma',
    'Expires',
    'Accept',
    'Origin',
    'X-Requested-With'
  ],
  exposedHeaders: ['Content-Range', 'X-Content-Range']
};

// Initialize Socket.io for real-time features (viva, notifications)
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      callback(null, isOriginAllowed(origin));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true
  }
});

// Make io accessible in routes
app.set('io', io);

// Store active standalone whiteboard shared sessions for instant student resolution
const activeWhiteboardShares = new Map();
app.set('activeWhiteboardShares', activeWhiteboardShares);
const pendingHostDisconnectTimeouts = new Map();

// Middleware
app.set('trust proxy', 1); // Enable proxy header support (x-forwarded-proto, x-forwarded-for) for Render / Heroku
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ extended: true, limit: '100mb' }));
app.use(requestLogger);
app.use(localeMiddleware);

// Normalize academic session header / queries so 'all' displays data across all sessions safely
app.use((req, res, next) => {
    const sessionHeader = req.headers['x-academic-session'];
    if (sessionHeader === 'all' || sessionHeader === 'null' || sessionHeader === 'undefined' || sessionHeader === '') {
        req.isAllSessions = true;
        delete req.headers['x-academic-session'];
    }
    if (req.query) {
        if (req.query.academicYearId === 'all' || req.query.academicYearId === 'null' || req.query.academicYearId === 'undefined') {
            req.isAllSessions = true;
            delete req.query.academicYearId;
        }
        if (req.query.sessionId === 'all' || req.query.sessionId === 'null' || req.query.sessionId === 'undefined') {
            req.isAllSessions = true;
            delete req.query.sessionId;
        }
    }
    next();
});

// Static files for uploads & RAG documents
app.use('/uploads', express.static(path.join(__dirname, '../uploads'), {
    setHeaders: (res, filePath) => {
        if (filePath.toLowerCase().endsWith('.pdf')) {
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', 'inline');
        }
    }
}));
app.use('/uploads/audio', express.static(path.join(__dirname, '../uploads/audio')));
app.use('/documents/audio', express.static(path.join(__dirname, '../../client/public/documents/audio')));
app.use('/documents/audio', express.static(path.join(__dirname, '../uploads/audio')));
app.use('/audio', express.static(path.join(__dirname, '../../client/public/audio')));
app.use('/audio', express.static(path.join(__dirname, '../uploads/audio')));
app.use('/RAG', express.static(path.join(__dirname, '../../RAG')));
app.use('/RAG', express.static(path.join(__dirname, '../../client/public/RAG')));

// Root endpoint to inform users and prevent 404/CSP blocks
app.get('/', (req, res) => {
  res.json({
    success: true,
    name: 'ULRMS Backend API',
    status: 'online',
    frontendUrl: process.env.CLIENT_URL || 'http://localhost:3000',
    version: '1.0.0'
  });
});

// Chrome DevTools probe handler to prevent CSP warning in browser console
app.get('/.well-known/appspecific/com.chrome.devtools.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.status(200).json({});
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/schools', schoolRoutes);
app.use('/api/classes', classRoutes);
app.use('/api/subjects', subjectRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/submissions', submissionRoutes);
app.use('/api/meetings', meetingRoutes);
app.use('/api/viva', meetingRoutes);
app.use('/api/grades', gradeRoutes);
app.use('/api/fees', feeRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/syllabus', syllabusRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/admin-notes', adminNotesRoutes);
app.use('/api/activity-logs', activityLogRoutes);
app.use('/api/grade-scales', gradeScaleRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/devices', deviceRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/academic-years', academicYearRoutes);
app.use('/api/pin', pinRoutes);
app.use('/api/labs', labRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/documents/convert', documentConverterRoutes);
app.use('/api/office/documents', officeDocumentRoutes);
app.use('/api/office/pdf', pdfStudioRoutes);
app.use('/api/office/media', mediaStudioRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/whiteboard', whiteboardRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/tickets', ticketRoutes);
app.use('/api/procurement', procurementRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/admin/query-logs', queryLogRoutes);
app.use('/api/recordings', recordingRoutes);
app.use('/api/storage', storageRoutes);
app.use('/api/folders', require('./routes/folder.routes'));
app.use('/api/timetable', timetableRoutes);
app.use('/api/teaching', teachingRoutes);
app.use('/api/training', trainingRoutes);
app.use('/api/admin/chatbot', chatbotRoutes);
app.use('/api/compiler', compilerRoutes);
app.use('/api/search', require('./routes/search.routes'));
app.use('/api/admin/implementation-plans', implementationPlansRoutes);
app.use('/api/drive', require('./routes/drive.routes'));
app.use('/api/quiz', quizRoutes);
app.use('/api/browser', browserRoutes);
app.use('/api/whiteboard/math-solver', mathSolverRoutes);
app.use('/api/defaulter-escalation', defaulterEscalationRoutes);
app.use('/api/attendance', require('./routes/attendance.routes'));
app.use('/api/translations', translationRoutes);

// Initialize quiz, backup code & office suite tables
initQuizTables().catch(err => console.warn('[App] Quiz tables init warning:', err.message));
initBackupCodeTables().catch(err => console.warn('[App] Backup code tables init warning:', err.message));
initOfficeTables().catch(err => console.warn('[App] Office tables init warning:', err.message));

const prisma = require('./config/database');

// Simple Health check endpoint for UptimeRobot
app.get('/health', (req, res) => {
  res.status(200).json({ status: "ok" });
});

// Comprehensive Health check endpoint (Keep-Alive)
app.get('/api/health', async (req, res) => {
  const startTime = Date.now();
  try {
    // Lightweight query to keep DB awake
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      success: true,
      status: 'ok',
      server: 'online',
      database: 'online',
      responseTime: Date.now() - startTime,
      timestamp: new Date().toISOString(),
      version: '1.0.0'
    });
  } catch (error) {
    console.error('Health check DB error:', error);
    try {
      await prisma.$connect();
      await prisma.$queryRaw`SELECT 1`;
      res.json({
        success: true,
        status: 'ok',
        server: 'online',
        database: 'online',
        responseTime: Date.now() - startTime,
        timestamp: new Date().toISOString(),
        version: '1.0.0'
      });
    } catch (retryErr) {
      res.status(500).json({
        success: false,
        status: 'error',
        server: 'online',
        database: 'offline',
        error: error.message
      });
    }
  }
});

const whiteboardChatHistory = new Map();

// Store active whiteboard sessions and their participants
const whiteboardSessions = new Map();

function getSession(sessionId) {
  if (!whiteboardSessions.has(sessionId)) {
    whiteboardSessions.set(sessionId, {
      participants: new Map() // socketId -> { id, name, role, permissions }
    });
  }
  return whiteboardSessions.get(sessionId);
}

// Store active host cameras: { sessionId: [socketId1, socketId2] }
const activeHostCameras = {};

// Store active meeting rooms: roomId -> Map(socketId -> { socketId, userId, name, role, isCameraOn, isMicOn, isScreenSharing, joinedAt })
const activeMeetingRooms = new Map();
// Store waiting rooms: roomId -> Map(socketId -> { socketId, userId, name, role, joinedAt })
const waitingRooms = new Map();

function getMeetingRoom(roomId) {
  if (!activeMeetingRooms.has(roomId)) {
    activeMeetingRooms.set(roomId, new Map());
  }
  return activeMeetingRooms.get(roomId);
}

function getWaitingRoom(roomId) {
  if (!waitingRooms.has(roomId)) {
    waitingRooms.set(roomId, new Map());
  }
  return waitingRooms.get(roomId);
}

// Verify JWT token during Socket.IO handshake when supplied
io.use(async (socket, next) => {
  try {
    const authHeader = socket.handshake.headers?.authorization || '';
    const token =
      socket.handshake.auth?.token ||
      (authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null);

    if (token) {
      const decoded = jwt.verify(token, jwtConfig.secret);
      const targetUserId = decoded.userId || decoded.id || decoded.sub;
      if (targetUserId) {
        const user = await prisma.user.findUnique({
          where: { id: targetUserId },
          select: { id: true, schoolId: true, role: true, firstName: true, lastName: true, isActive: true }
        });
        if (user && user.isActive) {
          socket.authenticatedUser = user;
          socket.userId = user.id;
          socket.userRole = user.role;
          socket.schoolId = user.schoolId;
        }
      }
    }
  } catch (err) {
    // Allow connection to proceed unauthenticated cleanly; privileged whiteboard handlers check socket.authenticatedUser
  }
  next();
});

const STAFF_WHITEBOARD_ROLES = new Set(['instructor', 'admin', 'principal', 'lab_assistant']);

function isWhiteboardHost(socket, sessionId) {
  if (!sessionId || !socket?.authenticatedUser) return false;
  const authUser = socket.authenticatedUser;
  if (!STAFF_WHITEBOARD_ROLES.has(authUser.role)) return false;
  const share = activeWhiteboardShares.get(sessionId);
  if (!share) return true;
  if (share.instructorId && share.instructorId === authUser.id) return true;
  if (['admin', 'principal'].includes(authUser.role) && (!share.schoolId || share.schoolId === authUser.schoolId)) {
    return true;
  }
  return false;
}

function canSocketWriteWhiteboard(socket, sessionId, permKey = 'canDraw') {
  if (!sessionId) return false;
  if (isWhiteboardHost(socket, sessionId)) return true;
  const share = activeWhiteboardShares.get(sessionId);
  if (!share) return false;
  if (!socket.rooms?.has(`whiteboard-${sessionId}`)) return false;
  if (share.schoolId && socket.schoolId && share.schoolId !== socket.schoolId) return false;
  const session = whiteboardSessions.get(sessionId);
  const participant = session?.participants?.get(socket.id);
  if (!participant || participant.status === 'waiting') return false;
  const userId = socket.authenticatedUser?.id || participant.id;
  const perms = share.participantPermissions?.[userId] || participant.permissions || share.permissions || {};
  return Boolean(perms[permKey]);
}

// Socket.io connection handling for meeting sessions
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Register interactive compiler streaming & step-by-step input handlers
  registerCompilerSocket(io, socket);
  // Register real-time LabSheets collaboration handlers
  registerSheetCollabSocket(io, socket);

  // ===========================================
  // MULTI-DEVICE MEETING MESH SIGNALING & WAITING ROOM
  // ===========================================
  socket.on('meeting:join', (data) => {
    const { roomId, user, isCameraOn, isMicOn, isScreenSharing } = data || {};
    if (!roomId) return;

    const room = getMeetingRoom(roomId);
    const waitingRoom = getWaitingRoom(roomId);

    // If previously in waiting room, remove
    waitingRoom.delete(socket.id);

    socket.join(`meeting-${roomId}`);
    
    const participantInfo = {
      socketId: socket.id,
      userId: user?.id || socket.id,
      name: user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username || 'Participant' : 'Participant',
      role: user?.role || 'student',
      isCameraOn: !!isCameraOn,
      isMicOn: !!isMicOn,
      isScreenSharing: !!isScreenSharing,
      joinedAt: Date.now()
    };

    // Send existing participants in the room to the newly joined peer
    const existingParticipants = Array.from(room.values());
    socket.emit('meeting:room-users', {
      participants: existingParticipants,
      yourSocketId: socket.id
    });

    // Save newly joined peer to room
    room.set(socket.id, participantInfo);

    // Notify other peers in the room about the new participant
    socket.to(`meeting-${roomId}`).emit('meeting:user-joined', {
      participant: participantInfo
    });

    // If instructor/host, send current waiting list
    if (user?.role === 'instructor' || user?.role === 'admin' || user?.role === 'lab_assistant') {
      socket.emit('meeting:waiting-users', {
        waiting: Array.from(waitingRoom.values())
      });
    }

    console.log(`User ${participantInfo.name} (${socket.id}) joined meeting ${roomId}. Total participants: ${room.size}`);
  });

  // Participant Joins Waiting Room (when host has not yet admitted or autoJoin is false)
  socket.on('meeting:join-waiting-room', (data) => {
    const { roomId, user } = data || {};
    if (!roomId) return;

    socket.join(`waiting-${roomId}`);
    const waitingRoom = getWaitingRoom(roomId);

    const waitingParticipant = {
      socketId: socket.id,
      userId: user?.id || socket.id,
      name: user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username || 'Student' : 'Student',
      role: user?.role || 'student',
      joinedAt: Date.now()
    };

    waitingRoom.set(socket.id, waitingParticipant);

    // Inform the student
    socket.emit('meeting:waiting-status', {
      isWaiting: true,
      message: 'Please wait, the meeting host will let you in soon.'
    });

    // Notify host in meeting room about the new waiting user
    io.to(`meeting-${roomId}`).emit('meeting:waiting-users', {
      waiting: Array.from(waitingRoom.values())
    });

    console.log(`User ${waitingParticipant.name} (${socket.id}) entered waiting room for meeting ${roomId}`);
  });

  // Host Admits Waiting User
  socket.on('meeting:admit-user', (data) => {
    const { roomId, targetSocketId } = data || {};
    if (!roomId) return;

    const waitingRoom = getWaitingRoom(roomId);

    if (targetSocketId === 'all') {
      waitingRoom.forEach((p, sId) => {
        io.to(sId).emit('meeting:admitted');
      });
      waitingRoom.clear();
    } else if (targetSocketId && waitingRoom.has(targetSocketId)) {
      io.to(targetSocketId).emit('meeting:admitted');
      waitingRoom.delete(targetSocketId);
    }

    // Broadcast updated waiting list to meeting host
    io.to(`meeting-${roomId}`).emit('meeting:waiting-users', {
      waiting: Array.from(waitingRoom.values())
    });
  });

  // Host Denies Waiting User
  socket.on('meeting:deny-user', (data) => {
    const { roomId, targetSocketId } = data || {};
    if (!roomId) return;

    const waitingRoom = getWaitingRoom(roomId);
    if (targetSocketId && waitingRoom.has(targetSocketId)) {
      io.to(targetSocketId).emit('meeting:denied');
      waitingRoom.delete(targetSocketId);
    }

    io.to(`meeting-${roomId}`).emit('meeting:waiting-users', {
      waiting: Array.from(waitingRoom.values())
    });
  });

  // Direct Peer-to-Peer WebRTC signaling routing
  socket.on('meeting:signal', (data) => {
    const { targetSocketId, signal } = data || {};
    if (targetSocketId && signal) {
      io.to(targetSocketId).emit('meeting:signal', {
        fromSocketId: socket.id,
        signal
      });
    }
  });

  // Media toggle event broadcast (camera/mic/screenshare changes)
  socket.on('meeting:media-toggle', (data) => {
    const { roomId, isCameraOn, isMicOn, isScreenSharing } = data || {};
    if (roomId) {
      const room = getMeetingRoom(roomId);
      if (room.has(socket.id)) {
        const participant = room.get(socket.id);
        if (isCameraOn !== undefined) participant.isCameraOn = isCameraOn;
        if (isMicOn !== undefined) participant.isMicOn = isMicOn;
        if (isScreenSharing !== undefined) participant.isScreenSharing = isScreenSharing;
      }
      socket.to(`meeting-${roomId}`).emit('meeting:media-toggle', {
        socketId: socket.id,
        isCameraOn,
        isMicOn,
        isScreenSharing
      });
    }
  });

  // In-Meeting Chat Message
  socket.on('meeting:chat-message', (data) => {
    const { roomId, message } = data || {};
    if (roomId && message) {
      io.to(`meeting-${roomId}`).emit('meeting:chat-message', message);
    }
  });

  // Host Remote Control (Mute mic, stop camera, stop screen, toggle drawing)
  socket.on('meeting:host-control', (data) => {
    const { roomId, targetSocketId, action, value } = data || {};
    if (roomId && action) {
      if (targetSocketId === 'all') {
        socket.to(`meeting-${roomId}`).emit('meeting:host-action', data);
      } else if (targetSocketId) {
        io.to(targetSocketId).emit('meeting:host-action', data);
      }
    }
  });

  // Whiteboard drawing permission updates for meeting participants
  socket.on('meeting:whiteboard-permission', (data) => {
    const { roomId } = data || {};
    if (roomId) {
      io.to(`meeting-${roomId}`).emit('meeting:whiteboard-permission-update', data);
    }
  });

  // Set Active Presentation Space (whiteboard, vc_tiles, screen_share)
  socket.on('meeting:set-active-space', (data) => {
    const { roomId, space } = data || {};
    if (roomId && space) {
      io.to(`meeting-${roomId}`).emit('meeting:active-space-changed', {
        space,
        senderSocketId: socket.id
      });
    }
  });

  // Floating Emoji Reactions
  socket.on('meeting:reaction', (data) => {
    const { roomId, reaction } = data || {};
    if (roomId && reaction) {
      io.to(`meeting-${roomId}`).emit('meeting:reaction', reaction);
    }
  });

  // Live Quiz / Questions in Meeting (PhysicsWallah-style)
  socket.on('meeting:quiz-start', (data) => {
    const { roomId, quiz } = data || {};
    if (roomId && quiz) {
      io.to(`meeting-${roomId}`).emit('meeting:quiz-start', quiz);
    }
  });

  socket.on('meeting:quiz-answer', (data) => {
    const { roomId, answer } = data || {};
    if (roomId && answer) {
      io.to(`meeting-${roomId}`).emit('meeting:quiz-answer', answer);
    }
  });

  socket.on('meeting:quiz-end', (data) => {
    const { roomId, quizId, summary } = data || {};
    if (roomId) {
      io.to(`meeting-${roomId}`).emit('meeting:quiz-end', { quizId, summary });
    }
  });

  // End meeting for everyone
  socket.on('meeting:end-session', async (data) => {
    const { roomId } = data || {};
    if (roomId) {
      io.to(`meeting-${roomId}`).emit('meeting:session-ended');
      activeMeetingRooms.delete(roomId);
      waitingRooms.delete(roomId);

      try {
        const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        const isUUID = typeof roomId === 'string' && UUID_REGEX.test(roomId.trim());
        const whereClause = isUUID ? { id: roomId } : { meetingLink: { contains: roomId.toString().trim() } };

        const targetMeeting = await prisma.meeting.findFirst({ where: whereClause });
        if (targetMeeting) {
          await prisma.meeting.update({
            where: { id: targetMeeting.id },
            data: {
              status: 'completed',
              actualEndTime: new Date(),
              examinerRemarks: targetMeeting.examinerRemarks || 'Meeting ended by host'
            }
          });
          io.emit('meetings:updated');
        }
      } catch (err) {
        console.warn('meeting:end-session DB update error:', err.message);
      }
    }
  });

  // Transfer host
  socket.on('meeting:transfer-host', (data) => {
    const { roomId, newHostSocketId } = data || {};
    if (roomId && newHostSocketId) {
      io.to(`meeting-${roomId}`).emit('meeting:transfer-host', { newHostSocketId });
    }
  });

  // Legacy room support
  socket.on('join-meeting', (meetingId) => {
    socket.join(`meeting-${meetingId}`);
  });
  socket.on('join-room', (data) => {
    const roomId = typeof data === 'object' ? data.roomId : data;
    if (roomId) socket.join(`meeting-${roomId}`);
  });
  socket.on('meeting-signal', (data) => {
    socket.to(`meeting-${data.meetingId}`).emit('meeting-signal', {
      signal: data.signal,
      from: socket.id
    });
  });
  socket.on('offer', (data) => {
    socket.to(`meeting-${data.roomId}`).emit('offer', data.offer);
  });
  socket.on('answer', (data) => {
    socket.to(`meeting-${data.roomId}`).emit('answer', data.answer);
  });
  socket.on('ice-candidate', (data) => {
    socket.to(`meeting-${data.roomId}`).emit('ice-candidate', data.candidate);
  });
  socket.on('session-ended', (data) => {
    io.to(`meeting-${data.roomId}`).emit('session-ended');
  });

  // Notifications & User Room Join
  socket.on('join-user', async (userId) => {
    if (!socket.authenticatedUser || !userId || socket.authenticatedUser.id !== userId) {
      return;
    }
    socket.userId = socket.authenticatedUser.id;
    socket.join(`user-${socket.userId}`);

    // Auto-join class and group rooms for students so they receive whiteboard notifications & shares
    try {
      const [enrollments, groupMembers] = await Promise.all([
        prisma.classEnrollment.findMany({
          where: { studentId: userId, status: 'active' },
          select: { classId: true }
        }).catch(() => []),
        prisma.groupMember.findMany({
          where: { studentId: userId },
          select: { groupId: true }
        }).catch(() => [])
      ]);
      enrollments.forEach(e => {
        if (e.classId) {
          socket.join(`class-${e.classId}`);
          console.log(`[Socket] User ${userId} auto-joined class-${e.classId}`);
        }
      });
      groupMembers.forEach(g => {
        if (g.groupId) {
          socket.join(`group-${g.groupId}`);
          console.log(`[Socket] User ${userId} auto-joined group-${g.groupId}`);
        }
      });
    } catch (err) {
      console.warn('[Socket] Error auto-joining class/group rooms:', err.message);
    }
  });

  // ===========================================
  // WHITEBOARD SHARING EVENTS
  // ===========================================

  // Instructor starts sharing whiteboard
  
  socket.on('whiteboard:join-session', (data) => {
    const { sessionId, userId, userName } = data || {};
    if (!sessionId) return;
    const share = activeWhiteboardShares.get(sessionId);
    if (share && share.schoolId && socket.schoolId && share.schoolId !== socket.schoolId) {
      return;
    }

    const authUser = socket.authenticatedUser;
    const verifiedRole = authUser && STAFF_WHITEBOARD_ROLES.has(authUser.role) ? authUser.role : 'student';
    const verifiedUserId = authUser?.id || userId || socket.id;
    const verifiedName = authUser
      ? `${authUser.firstName || ''} ${authUser.lastName || ''}`.trim() || userName || 'Participant'
      : (userName || 'Participant');

    const session = getSession(sessionId);
    socket.join(`whiteboard-${sessionId}`);
    socket.currentWhiteboardRoom = `whiteboard-${sessionId}`;

    const isStaffMember = STAFF_WHITEBOARD_ROLES.has(verifiedRole);
    const defaultPerms = isStaffMember
      ? { canDraw: true, canClearBoard: true, canManagePages: true, canChat: true, canShareAudio: true, canShareVideo: true }
      : (share?.participantPermissions?.[verifiedUserId] || share?.permissions || { canDraw: false, canClearBoard: false, canShareAudio: false, canShareVideo: false, canChat: true });

    session.participants.set(socket.id, {
      id: verifiedUserId,
      name: verifiedName,
      role: verifiedRole,
      permissions: defaultPerms,
      joinedAt: Date.now(),
      isMicOn: false,
      isCameraOn: false,
      status: 'Online'
    });
    
    // Broadcast updated participants list to instructor
    io.to(`whiteboard-${sessionId}`).emit('whiteboard:participants-update', {
      participants: Array.from(session.participants.values())
    });
  });

  socket.on('whiteboard:get-participants', (data) => {
    const { sessionId } = data || {};
    if (!sessionId) return;
    const session = getSession(sessionId);
    socket.emit('whiteboard:participants-list', {
      participants: Array.from(session.participants.values())
    });
  });

  socket.on('whiteboard:update-permissions', (data) => {
    const { sessionId, targetUserId, permissions } = data || {};
    if (!isWhiteboardHost(socket, sessionId)) return;
    const session = getSession(sessionId);
    const share = activeWhiteboardShares.get(sessionId);

    if (share) {
      if (targetUserId) {
        if (!share.participantPermissions) share.participantPermissions = {};
        share.participantPermissions[targetUserId] = {
          ...(share.participantPermissions[targetUserId] || share.permissions),
          ...permissions
        };
      } else {
        // Room-wide default permission update
        share.permissions = {
          ...share.permissions,
          ...permissions
        };
      }
    }

    if (targetUserId) {
      for (const [sId, p] of session.participants.entries()) {
        if (p.id === targetUserId) {
          p.permissions = { ...p.permissions, ...permissions };
          break;
        }
      }
    } else {
      for (const [sId, p] of session.participants.entries()) {
        if (p.role !== 'instructor') {
          p.permissions = { ...p.permissions, ...permissions };
        }
      }
    }

    // Notify room and target
    io.to(`whiteboard-${sessionId}`).emit('whiteboard:permissions-updated', {
      sessionId,
      targetUserId: targetUserId || null,
      userId: targetUserId || null,
      permissions
    });
  });

  socket.on('whiteboard:media-status', (data) => {
    const { sessionId, isMicOn, isCameraOn } = data;
    const session = getSession(sessionId);
    
    if (session.participants.has(socket.id)) {
      const p = session.participants.get(socket.id);
      p.isMicOn = isMicOn;
      p.isCameraOn = isCameraOn;
      io.to(`whiteboard-${sessionId}`).emit('whiteboard:participants-update', {
        participants: Array.from(session.participants.values())
      });
    }
  });

  socket.on('whiteboard:user-status', (data) => {
    const { sessionId, status } = data;
    const session = getSession(sessionId);
    
    if (session.participants.has(socket.id)) {
      const p = session.participants.get(socket.id);
      p.status = status;
      io.to(`whiteboard-${sessionId}`).emit('whiteboard:participants-update', {
        participants: Array.from(session.participants.values())
      });
    }
  });

  socket.on('whiteboard:remove-participant', (data) => {
    const { sessionId, targetUserId } = data || {};
    if (!isWhiteboardHost(socket, sessionId)) return;
    const session = getSession(sessionId);
    
    let targetSocketId = null;
    for (const [sId, p] of session.participants.entries()) {
      if (p.id === targetUserId) {
        targetSocketId = sId;
        break;
      }
    }
    
    if (targetSocketId) {
      session.participants.delete(targetSocketId);
      
      // Notify the removed participant to disconnect
      io.to(targetSocketId).emit('whiteboard:kicked', { sessionId });
      const targetSocket = io.sockets.sockets.get(targetSocketId);
      targetSocket?.leave(`whiteboard-${sessionId}`);
      
      // Notify others
      io.to(`whiteboard-${sessionId}`).emit('whiteboard:participants-update', {
        participants: Array.from(session.participants.values())
      });
    }
  });

  
  socket.on('whiteboard:move-to-waiting-room', (data) => {
    const { sessionId, targetUserId } = data || {};
    if (!isWhiteboardHost(socket, sessionId)) return;
    const session = getSession(sessionId);
    
    let targetSocketId = null;
    let targetParticipant = null;
    for (const [sId, p] of session.participants.entries()) {
      if (p.id === targetUserId) {
        targetSocketId = sId;
        targetParticipant = p;
        break;
      }
    }
    
    if (targetParticipant) {
      targetParticipant.status = 'waiting';
      
      // Notify the removed participant
      io.to(targetSocketId).emit('whiteboard:move-to-waiting-room', { sessionId, targetUserId });
      
      // Notify others
      io.to(`whiteboard-${sessionId}`).emit('whiteboard:participants-update', {
        participants: Array.from(session.participants.values())
      });
    }
  });

  socket.on('whiteboard:admit-from-waiting-room', (data) => {
    const { sessionId, targetUserId } = data || {};
    if (!isWhiteboardHost(socket, sessionId)) return;
    const session = getSession(sessionId);
    
    let targetSocketId = null;
    let targetParticipant = null;
    for (const [sId, p] of session.participants.entries()) {
      if (p.id === targetUserId) {
        targetSocketId = sId;
        targetParticipant = p;
        break;
      }
    }
    
    if (targetParticipant) {
      targetParticipant.status = 'Live';
      
      // Notify the admitted participant
      io.to(targetSocketId).emit('whiteboard:admit-from-waiting-room', { sessionId, targetUserId });
      
      // Notify others
      io.to(`whiteboard-${sessionId}`).emit('whiteboard:participants-update', {
        participants: Array.from(session.participants.values())
      });
    }
  });

  socket.on('whiteboard:start-share', async (data) => {
    const { sessionId, whiteboardId, instructorName, targetType, targets, classId, permissions } = data || {};
    if (!sessionId || !socket.authenticatedUser || !STAFF_WHITEBOARD_ROLES.has(socket.authenticatedUser.role)) {
      return;
    }

    const verifiedInstructorId = socket.authenticatedUser.id;
    const verifiedInstructorName =
      `${socket.authenticatedUser.firstName || ''} ${socket.authenticatedUser.lastName || ''}`.trim() ||
      instructorName ||
      'Instructor';
    const verifiedSchoolId = socket.authenticatedUser.schoolId || null;

    const sessionRecord = {
      sessionId,
      whiteboardId: whiteboardId || null,
      instructorId: verifiedInstructorId,
      instructorName: verifiedInstructorName,
      hostSocketId: socket.id,
      hostActive: true,
      targetType,
      targets: Array.isArray(targets) ? targets : (targets ? [targets] : []),
      classId: classId || null,
      schoolId: verifiedSchoolId,
      permissions: permissions || {
        canDraw: true,
        canClearBoard: false,
        canUploadMedia: false,
        canShareAudio: false,
        canShareVideo: false,
        canChat: true,
        canExport: true,
        canManagePages: false,
        showAnnotatorNames: true
      },
      createdAt: Date.now()
    };

    activeWhiteboardShares.set(sessionId, sessionRecord);

    // Store session info on socket for later reference
    socket.whiteboardSession = sessionRecord;

    // Join the whiteboard room
    socket.join(`whiteboard-${sessionId}`);

    console.log(`[Whiteboard] Instructor ${instructorName} started sharing session ${sessionId} (whiteboard: ${whiteboardId}, target: ${targetType})`);

    const sharePayload = {
      sessionId,
      whiteboardId: whiteboardId || null,
      instructorId,
      instructorName,
      targetType,
      permissions: sessionRecord.permissions
    };

    // Broadcast to targets based on type
    if (targetType === 'class' && classId) {
      // Notify all students in the class room
      io.to(`class-${classId}`).emit('whiteboard:shared-with-you', sharePayload);

      // Also look up all students enrolled in this class and directly notify their user rooms
      try {
        const enrolledStudents = await prisma.classEnrollment.findMany({
          where: { classId, status: 'active' },
          select: { studentId: true }
        });
        enrolledStudents.forEach(e => {
          io.to(`user-${e.studentId}`).emit('whiteboard:shared-with-you', sharePayload);
        });
      } catch (err) {
        console.warn('[Whiteboard] Failed to notify enrolled students directly:', err.message);
      }
    } else if (targetType === 'group') {
      const groupList = Array.isArray(targets) ? targets : (targets ? [targets] : []);
      // Notify students in selected group rooms
      groupList.forEach(groupId => {
        io.to(`group-${groupId}`).emit('whiteboard:shared-with-you', sharePayload);
      });

      // Also look up group members directly
      try {
        const groupMembers = await prisma.groupMember.findMany({
          where: { groupId: { in: groupList } },
          select: { studentId: true }
        });
        groupMembers.forEach(m => {
          io.to(`user-${m.studentId}`).emit('whiteboard:shared-with-you', sharePayload);
        });
      } catch (err) {
        console.warn('[Whiteboard] Failed to notify group members directly:', err.message);
      }
    } else if (targetType === 'student') {
      const studentList = Array.isArray(targets) ? targets : (targets ? [targets] : []);
      studentList.forEach(studentId => {
        io.to(`user-${studentId}`).emit('whiteboard:shared-with-you', sharePayload);
      });
    }
  });

  // Instructor stops sharing whiteboard
  socket.on('whiteboard:stop-share', (data) => {
    const { sessionId } = data || {};
    if (!isWhiteboardHost(socket, sessionId)) return;

    console.log(`[Whiteboard] Session ${sessionId} stopped sharing`);
    
    if (pendingHostDisconnectTimeouts.has(sessionId)) {
      clearTimeout(pendingHostDisconnectTimeouts.get(sessionId));
      pendingHostDisconnectTimeouts.delete(sessionId);
    }

    activeWhiteboardShares.delete(sessionId);
    // Clear chat history
    whiteboardChatHistory.delete(sessionId);

    // Notify all viewers
    io.to(`whiteboard-${sessionId}`).emit('whiteboard:ended', { sessionId });

    // Leave the room
    socket.leave(`whiteboard-${sessionId}`);
    socket.whiteboardSession = null;
  });

  // Instructor re-connects after page refresh or network blip
  socket.on('whiteboard:reconnect-host', (data) => {
    const { sessionId } = data || {};
    if (!isWhiteboardHost(socket, sessionId)) return;
    const share = activeWhiteboardShares.get(sessionId);
    if (share) {
      if (pendingHostDisconnectTimeouts.has(sessionId)) {
        clearTimeout(pendingHostDisconnectTimeouts.get(sessionId));
        pendingHostDisconnectTimeouts.delete(sessionId);
      }
      share.hostActive = true;
      share.hostSocketId = socket.id;
      socket.whiteboardSession = share;
      socket.join(`whiteboard-${sessionId}`);
      console.log(`[Whiteboard] Host reconnected to session ${sessionId} (socket: ${socket.id})`);
      io.to(`whiteboard-${sessionId}`).emit('whiteboard:host-reconnected', { sessionId });

      socket.emit('whiteboard:reconnect-success', {
        sessionId,
        permissions: share.permissions,
        latestState: share.latestState || null
      });
    } else if (sessionId) {
      socket.emit('whiteboard:ended', { sessionId, expired: true });
    }
  });

  // Recording events
  socket.on('whiteboard:recording-started', (data) => {
    socket.to(`whiteboard-${data.sessionId}`).emit('whiteboard:recording-started', data);
  });

  socket.on('whiteboard:recording-stopped', (data) => {
    socket.to(`whiteboard-${data.sessionId}`).emit('whiteboard:recording-stopped', data);
  });

  // WebRTC events
  socket.on('whiteboard:camera-start', (data) => {
    const { sessionId } = data;
    if (!activeHostCameras[sessionId]) {
      activeHostCameras[sessionId] = [];
    }
    
    // Check if we are already at max 50 devices
    if (!activeHostCameras[sessionId].includes(socket.id)) {
      if (activeHostCameras[sessionId].length >= 50) {
        socket.emit('whiteboard:camera-rejected', { reason: 'Maximum of 50 host cameras allowed' });
        return;
      }
      activeHostCameras[sessionId].push(socket.id);
    }
    socket.to(`whiteboard-${sessionId}`).emit('whiteboard:camera-start', { ...data, fromSocketId: socket.id });
  });

  socket.on('whiteboard:camera-stop', (data) => {
    const { sessionId } = data;
    if (activeHostCameras[sessionId]) {
      activeHostCameras[sessionId] = activeHostCameras[sessionId].filter(id => id !== socket.id);
    }
    socket.to(`whiteboard-${sessionId}`).emit('whiteboard:camera-stop', { ...data, fromSocketId: socket.id });
  });

  socket.on('whiteboard:webrtc-offer', (data) => {
    io.to(data.targetSocketId).emit('whiteboard:webrtc-offer', { ...data, fromSocketId: socket.id });
  });

  socket.on('whiteboard:webrtc-answer', (data) => {
    io.to(data.targetSocketId).emit('whiteboard:webrtc-answer', { ...data, fromSocketId: socket.id });
  });

  socket.on('whiteboard:webrtc-ice-candidate', (data) => {
    io.to(data.targetSocketId).emit('whiteboard:webrtc-ice-candidate', { ...data, fromSocketId: socket.id });
  });

  socket.on('whiteboard:webrtc-join', (data) => {
    socket.to(`whiteboard-${data.sessionId}`).emit('whiteboard:webrtc-join', { ...data, fromSocketId: socket.id });
  });

  // Drawing event from host or permitted participant - broadcast to viewers
  socket.on('whiteboard:draw', (data) => {
    const { sessionId } = data || {};
    if (!canSocketWriteWhiteboard(socket, sessionId, 'canDraw')) return;

    // Broadcast to all viewers except sender
    socket.to(`whiteboard-${sessionId}`).emit('whiteboard:draw', data);
  });

  // Clear canvas event
  socket.on('whiteboard:clear', (data) => {
    const { sessionId } = data || {};
    if (!canSocketWriteWhiteboard(socket, sessionId, 'canClearBoard')) {
      console.warn(`[Whiteboard] Unauthorized clear attempt rejected for socket ${socket.id} on session ${sessionId}`);
      return;
    }

    const share = activeWhiteboardShares.get(sessionId);
    if (share && share.latestState) {
      share.latestState.imageObjects = [];
      share.latestState.textObjects = [];
      share.latestState.shapeObjects = [];
      share.latestState.mediaObjects = [];
      share.latestState.pdfObjects = [];
      share.latestState.threeDObjects = [];
      share.latestState.graphObjects = [];
      share.latestState.quizObjects = [];
      share.latestState.aiPanels = [];
      share.latestState.tableObjects = [];
      share.latestState.documentObjects = [];
    }

    socket.to(`whiteboard-${sessionId}`).emit('whiteboard:clear', data);
  });

  // Background change event
  socket.on('whiteboard:background-change', (data) => {
    const { sessionId } = data || {};
    if (!canSocketWriteWhiteboard(socket, sessionId, 'canDraw')) return;
    const nextColor = data.bgColor ?? data.color;
    const nextPattern = data.bgPattern ?? data.pattern;
    const share = activeWhiteboardShares.get(sessionId);
    if (share) {
      if (!share.latestState) share.latestState = {};
      if (nextColor !== undefined) share.latestState.bgColor = nextColor;
      if (nextPattern !== undefined) share.latestState.bgPattern = nextPattern;
    }
    socket.to(`whiteboard-${sessionId}`).emit('whiteboard:background-change', {
      ...data,
      bgColor: nextColor,
      bgPattern: nextPattern,
      color: nextColor,
      pattern: nextPattern
    });
  });

  // Host/editor broadcasts canvas state to all viewers
  socket.on('whiteboard:canvas-state', (data) => {
    if (!canSocketWriteWhiteboard(socket, data?.sessionId, 'canDraw')) return;
    const share = activeWhiteboardShares.get(data.sessionId);
    if (share) {
      share.latestState = { ...(share.latestState || {}), ...data };
    }
    socket.to(`whiteboard-${data.sessionId}`).emit('whiteboard:canvas-state', data);
  });

  // Granular update for HTML overlay objects (shapes, text, images, media, 3D, graphs, PDFs, quizzes)
  socket.on('whiteboard:objects-update', (data) => {
    if (!canSocketWriteWhiteboard(socket, data?.sessionId, 'canDraw')) return;
    const share = activeWhiteboardShares.get(data.sessionId);
    if (share) {
      share.latestState = { ...(share.latestState || {}), ...data };
    }
    socket.to(`whiteboard-${data.sessionId}`).emit('whiteboard:objects-update', data);
  });

  socket.on('whiteboard:shape-add', (data) => {
    if (!canSocketWriteWhiteboard(socket, data?.sessionId, 'canDraw')) return;
    socket.to(`whiteboard-${data.sessionId}`).emit('whiteboard:shape-add', { ...data, socketId: socket.id });
  });

  socket.on('whiteboard:shape-delete', (data) => {
    if (!canSocketWriteWhiteboard(socket, data?.sessionId, 'canDraw')) return;
    socket.to(`whiteboard-${data.sessionId}`).emit('whiteboard:shape-delete', { ...data, socketId: socket.id });
  });

  socket.on('whiteboard:shape-update', (data) => {
    if (!canSocketWriteWhiteboard(socket, data?.sessionId, 'canDraw')) return;
    socket.to(`whiteboard-${data.sessionId}`).emit('whiteboard:shape-update', { ...data, socketId: socket.id });
  });

  socket.on('whiteboard:page-change', (data) => {
    if (!canSocketWriteWhiteboard(socket, data?.sessionId, 'canManagePages')) return;
    const share = activeWhiteboardShares.get(data.sessionId);
    if (share) {
      if (!share.latestState) share.latestState = {};
      share.latestState.currentPage = data.pageIndex;
    }
    socket.to(`whiteboard-${data.sessionId}`).emit('whiteboard:page-change', { ...data, socketId: socket.id });
  });

  // Real-time laser pointer position
  socket.on('whiteboard:laser-update', (data) => {
    const { sessionId, laserPos } = data;
    socket.to(`whiteboard-${sessionId}`).emit('whiteboard:laser-update', {
      sessionId,
      laserPos
    });
  });

  socket.on('whiteboard:cursor-update', (data) => {
    socket.to(`whiteboard-${data.sessionId}`).emit('whiteboard:cursor-update', {
      ...data,
      socketId: socket.id
    });
  });

  socket.on('whiteboard:action', (data) => {
    socket.to(`whiteboard-${data.sessionId}`).emit('whiteboard:action', {
      ...data,
      socketId: socket.id
    });
  });

  // Student requests current canvas state when joining (Enforces 1 active classroom session lock per student)
  socket.on('whiteboard:request-state', (data) => {
    const { sessionId } = data || {};
    if (!sessionId) return;
    const share = activeWhiteboardShares.get(sessionId);
    if (share && share.schoolId && socket.schoolId && share.schoolId !== socket.schoolId) {
      return;
    }

    // Leave any previous whiteboard session room to prevent attending multiple classrooms simultaneously
    if (socket.currentWhiteboardRoom && socket.currentWhiteboardRoom !== `whiteboard-${sessionId}`) {
      socket.leave(socket.currentWhiteboardRoom);
      console.log(`[Whiteboard] Student socket ${socket.id} left previous room ${socket.currentWhiteboardRoom}`);
    }

    socket.currentWhiteboardRoom = `whiteboard-${sessionId}`;
    socket.join(`whiteboard-${sessionId}`);

    // If server has cached canvas state, immediately fulfill student request to eliminate blank screen on refresh
    if (share && share.latestState) {
      socket.emit('whiteboard:canvas-state', {
        ...share.latestState,
        sessionId,
        permissions: share.participantPermissions?.[socket.userId] || share.permissions
      });
    }

    // Also forward state request to instructor if host is connected
    socket.to(`whiteboard-${sessionId}`).emit('whiteboard:state-requested', {
      sessionId,
      requesterId: socket.id
    });
  });

  // Whiteboard live chat message relay
  socket.on('whiteboard:chat-message', (data) => {
    const { sessionId } = data || {};
    if (!canSocketWriteWhiteboard(socket, sessionId, 'canChat')) return;
    if (!whiteboardChatHistory.has(sessionId)) {
      whiteboardChatHistory.set(sessionId, []);
    }
    const history = whiteboardChatHistory.get(sessionId);
    history.push(data);
    if (history.length > 200) {
      history.shift();
    }
    socket.to(`whiteboard-${sessionId}`).emit('whiteboard:chat-message', data);
  });
  
  // Whiteboard chat history request
  socket.on('whiteboard:request-chat-history', (data) => {
    const { sessionId } = data || {};
    if (!sessionId) return;
    if (!socket.rooms?.has(`whiteboard-${sessionId}`) && !isWhiteboardHost(socket, sessionId)) return;
    const history = whiteboardChatHistory.get(sessionId) || [];
    socket.emit('whiteboard:chat-history', history);
  });

  // Instructor sends canvas state to new viewer
  socket.on('whiteboard:send-state', (data) => {
    if (!isWhiteboardHost(socket, data?.sessionId)) return;
    const share = activeWhiteboardShares.get(data.sessionId);
    if (share) {
      share.latestState = { ...(share.latestState || {}), ...data };
    }
    io.to(data.targetSocketId).emit('whiteboard:canvas-state', data);
  });

  // Join class/group rooms for whiteboard notifications
  socket.on('join-class', (classId) => {
    socket.join(`class-${classId}`);
  });

  socket.on('join-group', (groupId) => {
    socket.join(`group-${groupId}`);
  });

  // Polling Events
  socket.on('poll:start', (data) => {
    // broadcast to the room (we can use the room the socket joined, e.g., 'meeting-...' or 'viva-...')
    // Usually the user joins a specific room. 
    // In room/[id]/page.jsx, the socket joins via 'join-meeting' with the meetingId
    // But since the frontend doesn't explicitly send the room in poll:start, we will broadcast to all rooms this socket is in
    socket.rooms.forEach(room => {
      if (room !== socket.id) {
        socket.to(room).emit('poll:start', data);
      }
    });
  });

  socket.on('poll:vote', (data) => {
    socket.rooms.forEach(room => {
      if (room !== socket.id) {
        socket.to(room).emit('poll:vote', data);
      }
    });
  });

  socket.on('poll:end', (data) => {
    socket.rooms.forEach(room => {
      if (room !== socket.id) {
        socket.to(room).emit('poll:end', data);
      }
    });
  });

  socket.on('disconnect', () => {
    // Remove from active meeting rooms
    for (const [roomId, room] of activeMeetingRooms.entries()) {
      if (room.has(socket.id)) {
        room.delete(socket.id);
        io.to(`meeting-${roomId}`).emit('meeting:user-left', {
          socketId: socket.id
        });
        if (room.size === 0) {
          activeMeetingRooms.delete(roomId);
        }
      }
    }

    // Remove from whiteboard sessions
    for (const [sessionId, session] of whiteboardSessions.entries()) {
      if (session.participants.has(socket.id)) {
        session.participants.delete(socket.id);
        io.to(`whiteboard-${sessionId}`).emit('whiteboard:participants-update', {
          participants: Array.from(session.participants.values())
        });
      }
    }

    // Clean up active shared whiteboard if this socket was the sharing host (with 35s grace period for refresh)
    if (socket.whiteboardSession?.sessionId) {
      const sId = socket.whiteboardSession.sessionId;
      const share = activeWhiteboardShares.get(sId);
      if (share) {
        share.hostActive = false;
        console.log(`[Whiteboard] Host disconnected for session ${sId}. Waiting 35s grace period for page refresh reconnect...`);

        if (pendingHostDisconnectTimeouts.has(sId)) {
          clearTimeout(pendingHostDisconnectTimeouts.get(sId));
        }

        const timeout = setTimeout(() => {
          pendingHostDisconnectTimeouts.delete(sId);
          activeWhiteboardShares.delete(sId);
          whiteboardChatHistory.delete(sId);
          io.to(`whiteboard-${sId}`).emit('whiteboard:ended', { sessionId: sId });
          console.log(`[Whiteboard] Host grace period expired, ended share session ${sId}`);
        }, 35000);

        pendingHostDisconnectTimeouts.set(sId, timeout);
      }
    }

    console.log('User disconnected:', socket.id);
  });
});

// Error handling middleware (must be last)
app.use(errorHandler);

// Start server
// Initialize cron jobs
const cronService = require('./services/cron.service');
cronService.setSocketIO(io);
cronService.initCronJobs();

const PORT = process.env.PORT || 5001;
server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📚 Lab Record Manager API ready`);
  console.log(`🔗 Health check: http://localhost:${PORT}/api/health`);
});

module.exports = { app, server, io };
